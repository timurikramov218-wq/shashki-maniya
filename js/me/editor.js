// Конструктор карты «Шашки Мания»: пустой макет 2 × 2 км с морем вокруг. Игрок ставит дороги (перекрёстки,
// светофоры, фонари, туннели), здания, знаки, таблички, машины и другие предметы, деревья и камни, поднимает горы, копает
// воду, раскрашивает землю. Камера свободная: два пальца — сдвиг, приближение, поворот; три пальца, инструмент «Камера»
// или джойстик слева — вращение и наклон; кнопка 2D — вид строго сверху. Отмена/повтор, автосохранение,
// файл и код макета — по нему потом строится открытый мир.
import * as THREE from 'three';
import { farmUp } from './farm.js';
import { resortDown, streetUp } from './street.js';
import { Clock, moonlight } from '../w/clock.js';
import { EdTerrain, TEMPLATES } from './terrain.js';
import { MODELS } from '../cars.js';
import { EdObjects, BLD, NAT, FOREST, dims, natKind } from './models.js';
import { EdRoads, RT } from './roads.js';
import { tick } from './anim.js';
import { BCATS, BWAS } from './houses.js';
import { still } from './villa.js';
import { parkAt, parkUp } from './park.js';
import { signsUp } from './roadsigns.js';
import { azsUp } from './azs.js';
import { lookUp } from './look.js';
import { PROP, CATS, kitOf, kitReady, kitErr, loadKit, prefetchKits } from './props.js';
import { signIcon } from './signs.js';
import { wedge } from './lod.js';
import { CityTraffic } from './traffic.js';
import { loadWalls } from '../textures.js';
import { loadGrass } from '../grass.js';
import { Vault, bundled, isAuthor } from './vault.js';
import { District } from '../tc/district.js';
import { tcUp, hasMini, held, joins, joinKey, mouths, crosses } from '../tc/join.js';
import { merge, mirUp } from '../tc/mirup.js';
import { pfUp, pfOpen } from '../pf/up.js';
import { Pf } from '../pf/pf.js';
import { duUp, duOpen } from '../du/up.js';
import { amUp, amOpen } from '../am/up.js';
import { Am } from '../am/am.js';
import { Du } from '../du/du.js';
import { bendUp, bendSouth, bendBack, isSouth } from '../tc/bends.js';
import { Share, core, TOKEN_URL, REPO_NAME } from './share.js';
import { BST, stepH } from './bridge.js';
import { GX, GZ, EX, EZ, NV, N2, NV1, NV2, GZ2, HM1, clamp, lerp, inMap } from './common.js';

// файл карты: прежний — сетка 513 × 513 вокруг нуля, нынешний — вся сетка (старые открытые страницы новый файл не понимают и не портят)
const APP1 = 'shashki-mania-map', APP2 = 'shashki-mania-map2', isMap = d => !!d && (d.app === APP1 || d.app === APP2);
const KEYS = { city: 'sm-map-v1', own: 'sm-own-v1' }, DBS = { city: 'sm-maps', own: 'sm-own' };
const KINDS = [...Object.keys(BLD), ...Object.keys(NAT), ...Object.keys(PROP)], KI = Object.fromEntries(KINDS.map((k, i) => [k, i]));
const BSIZE = { S: 14, M: 32, L: 70, XL: 150 };
const TER = [['up', 'Поднять'], ['down', 'Опустить'], ['flat', 'Выровнять'], ['smooth', 'Сгладить'], ['water', 'Вода'], ['sand', 'Песок'], ['rock', 'Камень'], ['dry', 'Сухая трава'], ['grass', 'Трава']];
const TIMES = [['День', 13.2], ['Вечер', 19.15], ['Ночь', 23.2], ['Утро', 7.4]];
const Q90 = Math.PI / 2, Q15 = Math.PI / 12, isB = k => !!BLD[k] || !!PROP[k]?.bld, isN = k => !!NAT[k] || PROP[k]?.c === 'nat';   // здание; растение или камень
const v0 = D => typeof D.d === 'number' ? D.d : 0;   // вид по умолчанию
const inCat = c => Object.entries(PROP).filter(([, p]) => p.c === c);
const FOV = 50, FOV2 = 7, TAN = Math.tan(FOV * Math.PI / 360), TOP = Math.PI / 2, PMIN = -0.35, DMIN = 7, DMAX = 4200;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const HINT = {
  select: 'Нажми на объект или дорогу — выбрать. Тяни выбранное — двигать. Два пальца — карта, три — вращать камеру.',
  cam: 'Веди пальцем — крутишь и наклоняешь камеру. Два пальца — сдвиг, приближение, поворот. 2D — вид сверху.',
  tun: 'Туннель: веди дорогу через гору или под рекой, другой дорогой, домами. На ровном месте длина от 200 м — на спуски.',
  brg: 'Мост: нажми один берег, потом другой. Над водой, оврагом или дорогой — внизу перекрёстка не будет. На ровном месте длина от 100 м.',
  props: 'Выбери предмет и нажми на карту. Рядом с дорогой он сам встанет как надо: знак — справа, машина — по полосе.',
  road: 'Нажимай точки — дорога идёт от точки к точке, на пересечениях сами появятся перекрёстки. «Готово» — закончить.',
  draw: 'Веди пальцем — рисуешь дорогу, повороты скругляются сами.',
  lights: 'Нажми на перекрёсток — поставить или убрать светофоры.',
  build: 'Выбери модель и нажми на карту. Рядом с дорогой дом сам встанет фасадом к ней.',
  nature: 'Выбери дерево или камень и нажми на карту. Лес — веди пальцем.',
  terrain: 'Веди пальцем по земле: горы, впадины, вода, раскраска. Двигать карту — двумя пальцами.',
  erase: 'Веди пальцем — кисть удаляет всё под собой: дома, дороги, мосты, предметы, деревья. Ошибся — нажми ↶.',
  erase_nat: 'Веди пальцем — кисть удаляет только деревья, кусты и камни.',
  erase_one: 'Нажми на здание, предмет, дерево или дорогу — удалится только это.',
};
const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- упаковка: deflate + base64 ----------
async function deflate(u8) { if (typeof CompressionStream === 'undefined') return null; return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }
async function inflate(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
async function pack(u8) { const z = await deflate(u8); return z ? 'z:' + b64(z) : 'r:' + b64(u8); }
async function unpack(s) { return s.startsWith('z:') ? inflate(unb64(s.slice(2))) : unb64(s.slice(2)); }
// рельеф и раскраска из файла. Прежняя сетка ложится на своё место внутри нынешней, вокруг неё — море
async function land(d) {
  const D = new Int16Array((await unpack(d.h)).buffer), Q = await unpack(d.p), old = D.length !== N2, n = Math.round(Math.sqrt(D.length)), i0 = n === NV1 ? (-HM1 - GX) / 4 : 0, j0 = n === NV1 ? (-HM1 - GZ) / 4 : n === NV2 ? (GZ2 - GZ) / 4 : 0, H = new Int16Array(N2), P = new Uint8Array(N2 * 4); if (old) H.fill(-100);
  for (let j = 0, q = 0; j < n; j++) { const k = (j + j0) * NV + i0; let h = 0; for (let i = 0; i < n; i++) { h = (h + D[q++]) << 16 >> 16; H[k + i] = h; } P.set(Q.subarray(j * n * 4, (j + 1) * n * 4), k * 4); } return { H, P };
}

// карта из файла — в том виде, в каком её ждут функции о дорогах
const flat = d => ({ nodes: new Map(d.nodes.map(([id, x, z]) => [id, { id, x, z }])), edges: new Map(d.edges.map(e => [e[0], { id: e[0], a: e[1], b: e[2], t: e[3], z: e[8] || 0 }])) });
// велопарковка района, на месте которой теперь падел-корт: в уже сохранённых городах эти 7 велосипедов не ставим
const COURT = new Set(['302.6:-157.8', '301.7:-157.9', '300.8:-158', '300.2:-158', '299.8:-158', '298.9:-158.1', '298.3:-158.1']);
export class MapEditor {
  constructor(o) {
    this.o = o; this.renderer = o.renderer; this.road = o.road; this.root = o.root; this.on = false;
    const S = this.scene = new THREE.Scene(); S.fog = new THREE.Fog(0xa9bccd, 3000, 12000);
    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 16000);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const sc = this.sun.shadow;
    sc.mapSize.set(2048, 2048); sc.bias = -0.0004; sc.normalBias = 0.6; sc.camera.near = 10; sc.camera.far = 5000;
    this.hemi = new THREE.HemisphereLight(0xbcd3e8, 0x6a6048, 1); S.add(this.sun, this.sun.target, this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0); this.clock = new Clock(); this.clock.lock = true; this.timeI = 0; this.clock.set(TIMES[0][1], 'clear');
    { const an = o.renderer.capabilities.getMaxAnisotropy(); this.walls = Promise.all([loadWalls(an), loadGrass(an)]); }   // фото стен и крыш
    this.ter = new EdTerrain(o.road); S.add(this.ter.group);
    this.objs = new EdObjects(this); S.add(this.objs.group, this.objs.selGroup);
    this.roads = new EdRoads(this); S.add(this.roads.group);
    this.traffic = new CityTraffic(this); S.add(this.traffic.group); this.graphDirty = true;   // машины города: ездят и здесь, и в поездке
    this.share = new Share(); this.share.on = () => this.shareSt(); this.slot = null; this.author = false;   // city — город игры, own — своя карта гостя
    // подсветки: выбранное, узлы дорог, рисуемая дорога
    const lm = c => new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95 });
    this.selLine = new THREE.LineLoop(new THREE.BufferGeometry(), lm(0xffd24a)); this.selLine.renderOrder = 20; this.selLine.frustumCulled = false; S.add(this.selLine);
    this.drawLine = new THREE.Line(new THREE.BufferGeometry(), lm(0xffffff)); this.drawLine.renderOrder = 20; this.drawLine.frustumCulled = false; S.add(this.drawLine);
    const ring = new THREE.RingGeometry(0.62, 1, 24).rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9, fog: false }), 1024); this.marks.count = 0; this.marks.renderOrder = 21; this.marks.frustumCulled = false; S.add(this.marks);
    // камера: точка, вокруг которой смотрим, расстояние, поворот, наклон
    this.cam = { x: 0, y: 3, z: 0, dist: 1500, yaw: 0, pitch: 0.95, top: false, k: 0, p3: 0.78 }; this.eye = { position: new THREE.Vector3() }; this.vel = { x: 0, z: 0, yaw: 0, t: 0 }; this.zoomHold = 0;
    this.rc = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.tool = 'select'; this.roadT = 'street'; this.roadMode = 'road'; this.item = 'apt'; this.bldCat = 'bld'; this.natItem = 'cypress'; this.propItem = 's_stop'; this.propCat = 'sign'; this.lastV = {}; this.tunOn = false; this.brgOn = false; this.erM = 'all'; this.bs = 1; this.bh = 7; this.thQ = []; this.kitW = {}; this.terOp = 'up'; this.bsz = 'M'; this.chain = null;
    this.sel = null; this.oid = 1; this.undoS = []; this.redoS = []; this.name = 'Мой город'; this.dirtyT = 0; this.saved = true;
    this.pts = new Map(); this.g = null;
    this.ui();
    this.ready = this.use(o.slot || 'city');
  }
  // какая карта открыта: у автора всегда город; у гостя город — только для поездок, а строит он на своей карте
  get locked() { return !this.author && this.slot === 'city'; }
  use(slot) { return this.ready = (this.ready || Promise.resolve()).then(async () => {
    this.author = await isAuthor(); if (this.author) slot = 'city'; if (this.slot === slot && !this.stale) return; this.stale = false; if (this.slot && !this.locked && !this.saved) await this.saveLocal();
    this.busy(slot === 'own' ? 'Открываю твою карту…' : 'Открываю город…'); if (this.tc) { this.tc.dispose(); this.tc = null; } try { this.slot = slot; this.vault = new Vault(DBS[slot] || DBS.own); await this.walls; await this.loadLocal(); } finally { this.busy(null); }
  }); }
  // ---------- вход и выход ----------
  open() {
    this.on = true; this.root.hidden = false; this.resize(); this.applyCam();
    if (!this.thumbsDone) { this.thumbsDone = true; this.busy('Готовлю модели…'); requestAnimationFrame(() => requestAnimationFrame(() => { try { this.thumbs(); } finally { this.busy(null); } })); }
    if (!this.preK) { this.preK = true; setTimeout(prefetchKits, 2500); }
    this.onResize = () => this.resize(); addEventListener('resize', this.onResize);
    this.onKey = e => this.key(e); addEventListener('keydown', this.onKey); this.keys = new Set(); this.onKeyU = e => this.keys.delete(e.key.toLowerCase()); addEventListener('keyup', this.onKeyU);
  }
  close() { this.on = false; this.root.hidden = true; if (!this.saved && !this.locked) this.saveLocal().then(() => this.author && this.vault.cloud(this.last)); removeEventListener('resize', this.onResize); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKeyU); this.pts.clear(); this.g = null; }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  // ---------- кадр ----------
  update(dt, t) {
    this.t = t;
    const rr = this.roads.dirty && (!this.dragging || t - (this.rbT || 0) > 0.09);
    if (rr) { this.rbT = t; const rect = this.roads.rebuild(); if (rect) this.terrainChanged(rect, true); this.roads.after(); this.graphDirty = true; this.selDraw(); this.marksUpd(); this.jkT = t + 0.5; if (this.tunChk && !this.dragging) this.tunCheck(); }
    if (this.mouthChk && !this.roads.dirty && !this.dragging) this.mouthClear();
    if (this.jkT && t > this.jkT && !this.dragging && !this.roads.dirty && !this.loading) { this.jkT = 0; if (this.tcOld) this.tcAgain(); }   // въезд появился или убран — деревья, клумбы и разделитель района сразу перестраиваются под него
    if (this.brushTick) this.brushTick();
    if (Math.abs(this.cam.dist - (this.mkD || 0)) > this.cam.dist * 0.05) { this.mkD = this.cam.dist; this.marksUpd(); }   // метки узлов — по размеру экрана
    this.camTick(dt); this.applyCam();
    const E = this.eye.position; this.objs.flush(); const vw = this.cam.k > 0.02 ? null : wedge(this.camera); this.traffic.w = vw; this.objs.trees.refresh(this.eye, false, vw); this.objs.props.refresh(E.x, E.y, E.z, vw); this.roads.signals(E, vw); this.objs.fields.refresh(E.x, E.y, E.z, t); tick(t, this.clock.L.night || 0, this.clock.h); if (this.tc?.ms) this.tc.refresh(E, this.camera, vw, this.clock.L.night || 0, t);
    if (MODELS.size !== this.modN) { this.modN = MODELS.size; if (this.objs.trees.build() && this.th) { this.objs.treesDirty = true; this.thumbs(Object.keys(NAT).filter(k => !this.th[k])); } }   // догрузились деревья или камни
    if (this.graphDirty && !this.dragging && !this.loading) { this.graphDirty = false; this.traffic.graph(); }
    this.traffic.update(Math.min(dt || 0, 0.1), E, null, this.clock.L.night || 0);
    if (this.thQ.length) this.thumbStep();
    // свет: время суток
    const L = this.clock.light(), el = THREE.MathUtils.degToRad(L.sunEl), az = THREE.MathUtils.degToRad(L.sunAz), c = this.cam;
    this.sunDir.setFromSphericalCoords(1, Math.PI / 2 - el, az);
    const lit = Math.max(0.05, Math.min(1, (L.sunEl + 4) / 10));
    const D = this.litDir ||= new THREE.Vector3(); this.sun.color.setHex(L.sunColor); this.sun.intensity = Math.max(L.sunI * lit, moonlight(L, this.sunDir, D, this.sun.color));
    const ext = clamp(c.dist * 0.75, 60, 900), sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix();
    this.sun.target.position.set(c.x, c.y, c.z); this.sun.position.set(c.x + D.x * 2000, c.y + Math.max(80, D.y * 2000), c.z + D.z * 2000);
    this.hemi.color.setHex(L.hemiSky); this.hemi.groundColor.setHex(L.hemiGround); this.hemi.intensity = L.hemiI;
    this.scene.fog.color.setHex(L.fogColor); const far = this.deff - c.dist; this.scene.fog.near = c.dist * 1.3 + 1800 + far; this.scene.fog.far = c.dist * 3 + 11000 + far;
    this.ter.WU.uT.value = t; this.ter.water.material.envMapIntensity = 1.1 - 0.95 * L.night; this.roads.SIGT.value = t;
    this.ter.U.uGridC.value.setScalar(lerp(1, 0.13, L.night));   // ночью сетка не светится
    for (const f of this.objs.W.anim) f();
    // кисть: круг под пальцем
    const B = this.ter.U.uBrush.value; B.w = (this.tool === 'terrain' || this.tool === 'nature' && FOREST[this.natItem]) && this.brushAt ? 1 : 0; this.erRing();
    if (this.brushAt) { B.x = this.brushAt.x; B.y = this.brushAt.z; B.z = this.brushR(); }
    this.ter.U.uBrushC.value.setHex(this.tool === 'nature' ? 0x9cf08a : 0xffffff);
    if (this.dirtyT && performance.now() - this.dirtyT > 2500) { this.dirtyT = 0; this.saveLocal(); }   // автосохранение через 2.5 с после правки
    return L;
  }
  // камера: направление — прямо из поворота и наклона (без «перекатов»), в 2D объектив длинный — почти без перспективы
  applyCam() {
    const c = this.cam, cam = this.camera, fov = lerp(FOV, FOV2, c.k), D = this.deff = c.dist * TAN / Math.tan(fov * Math.PI / 360);
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), sx = Math.sin(c.yaw) * cp, sz = Math.cos(c.yaw) * cp, up = (x, y, z) => Math.max(y, this.ter.surf(x, z) + 1.7);
    const px = c.x + sx * D, pz = c.z + sz * D; cam.position.set(px, up(px, c.y + sp * D, pz), pz);
    const ex = c.x + sx * c.dist, ez = c.z + sz * c.dist; this.eye.position.set(ex, up(ex, c.y + sp * c.dist, ez), ez);   // «глаз» для дальности прорисовки
    cam.rotation.order = 'YXZ'; cam.rotation.set(-c.pitch, c.yaw, 0);
    cam.fov = fov; cam.near = clamp(c.dist * 0.004, 0.25, 8) + (D - c.dist) * 0.6; cam.far = D + c.dist * 3 + 14000; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.needle && this.ndY !== c.yaw) { this.ndY = c.yaw; this.needle.style.transform = `rotate(${c.yaw}rad)`; }
  }
  // плавность: переход 2D ↔ 3D, доводка после жеста, удержание кнопок и клавиш
  camTick(dt) {
    const c = this.cam, busy = this.pts.size > 0 || this.padOn, A = this.anim, ty = Math.max(0, this.ter.h(c.x, c.z)); dt = Math.min(dt || 0.016, 0.1);
    c.y += (ty - c.y) * (1 - Math.exp(-dt * (busy ? 0.8 : 5)));
    if (A) { A.t = Math.min(1, A.t + dt / 0.45); const u = A.t * A.t * (3 - 2 * A.t); if (A.pitch) c.pitch = lerp(A.pitch[0], A.pitch[1], u); if (A.yaw) c.yaw = A.yaw[0] + A.yaw[1] * u; if (A.k) c.k = lerp(A.k[0], A.k[1], u); if (A.t >= 1) { c.yaw = wrap(c.yaw); this.anim = null; } }
    const v = this.vel; if (!busy && (v.x || v.z || v.yaw)) { this.pan(v.x * dt, v.z * dt); c.yaw += v.yaw * dt; const f = Math.exp(-dt * 5.5); v.x *= f; v.z *= f; v.yaw *= f; if (Math.hypot(v.x, v.z) < c.dist * 0.004) v.x = v.z = 0; if (Math.abs(v.yaw) < 0.01) v.yaw = 0; }
    if (this.zoomHold) { this.zoomTo(c.dist * Math.exp(this.zoomHold * dt * 1.7)); }
    if (this.keys?.size) { const K = this.keys, s = c.dist * 0.9 * dt, dx = (K.has('arrowright') ? 1 : 0) - (K.has('arrowleft') ? 1 : 0), dz = (K.has('arrowdown') ? 1 : 0) - (K.has('arrowup') ? 1 : 0); if (dx || dz) this.pan((Math.cos(c.yaw) * dx + Math.sin(c.yaw) * dz) * s, (-Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz) * s); }
  }
  pan(dx, dz) { const c = this.cam; c.x = clamp(c.x + dx, GX - 600, EX + 600); c.z = clamp(c.z + dz, GZ - 600, EZ + 600); }
  zoomTo(d) { this.cam.dist = clamp(d, DMIN, DMAX); }
  orbit(dx, dy) { const c = this.cam; this.anim = this.anim?.k ? this.anim : null; c.yaw = wrap(c.yaw - dx * 0.0062); if (!c.top && !this.anim) c.pitch = clamp(c.pitch + dy * 0.005, PMIN, TOP); this.velAdd(0, 0, -dx * 0.0062); }
  // скорость для доводки
  velAdd(dx, dz, dy) { const v = this.vel, n = performance.now(), dt = Math.max(8, n - v.t) / 1000; v.t = n; const f = 0.35; if (dt > 0.12) { v.x = v.z = v.yaw = 0; return; } v.x = lerp(v.x, dx / dt, f); v.z = lerp(v.z, dz / dt, f); v.yaw = lerp(v.yaw, dy / dt, f); }
  velEnd() { const v = this.vel, c = this.cam; if (performance.now() - v.t > 70) v.x = v.z = v.yaw = 0; const m = Math.hypot(v.x, v.z), M = c.dist * 2.5; if (m > M) { v.x *= M / m; v.z *= M / m; } v.yaw = clamp(v.yaw, -4, 4); }
  setTop(on) {
    const c = this.cam; if (c.top === on) return; if (on) c.p3 = this.anim?.pitch ? this.anim.pitch[1] : c.pitch; c.top = on; this.vel.yaw = 0;
    this.anim = { t: 0, pitch: [c.pitch, on ? TOP : clamp(c.p3 > 1.4 ? 0.78 : c.p3, 0.2, 1.4)], k: [c.k, on ? 1 : 0] }; this.viewBtn();
  }
  viewBtn() { for (const b of this.root.querySelectorAll('[data-v]')) b.classList.toggle('on', (b.dataset.v === '2') === this.cam.top); }
  north() { const c = this.cam; c.yaw = wrap(c.yaw); this.vel.yaw = 0; this.anim = { ...(this.anim || {}), t: this.anim ? this.anim.t : 0, yaw: [c.yaw, -c.yaw] }; }
  // сдвиг карты за точкой p (она остаётся под пальцем); у горизонта — просто по экрану
  drag(g, x, y, lx, ly) {
    const c = this.cam, s = 2 * c.dist * TAN / innerHeight, sp = Math.max(0.3, Math.abs(Math.sin(c.pitch))), ax = -(x - lx) * s, az = -(y - ly) * s / sp, A = Math.hypot(ax, az), x0 = c.x, z0 = c.z;
    let q = g.p && c.pitch > 0.3 ? this.onPlane(x, y, g.p.y) : null; if (q && Math.hypot(g.p.x - q.x, g.p.z - q.z) > A * 3 + s * 6) q = null;
    if (q) this.pan(g.p.x - q.x, g.p.z - q.z); else this.pan(Math.cos(c.yaw) * ax + Math.sin(c.yaw) * az, -Math.sin(c.yaw) * ax + Math.cos(c.yaw) * az);
    this.applyCam(); if (!q && g.p) g.p = this.onPlane(x, y, g.p.y) || g.p; this.velAdd(c.x - x0, c.z - z0, 0);
  }
  rayAt(x, y) { const r = this.renderer.domElement.getBoundingClientRect(); this.ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1); this.rc.setFromCamera(this.ndc, this.camera); return this.rc.ray; }
  // точка на земле (или воде) под пальцем: шагаем по лучу, затем уточняем делением пополам
  ground(x, y) {
    const r = this.rayAt(x, y), o = r.origin, d = r.direction, T = this.ter;
    let t = this.camera.near, prev = 0;
    for (let i = 0; i < 500 && t < 80000; i++) {
      const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t, gap = py - T.surf(px, pz);
      if (gap < 0.05) { let a = prev, b = t; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (o.y + d.y * m - T.surf(o.x + d.x * m, o.z + d.z * m) > 0) a = m; else b = m; } return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b); }
      prev = t; t += Math.max(0.4, gap * 0.55);
    }
    return null;
  }
  onPlane(x, y, h) { const r = this.rayAt(x, y); if (Math.abs(r.direction.y) < 1e-4) return null; const t = (h - r.origin.y) / r.direction.y; return t > 0 ? r.origin.clone().addScaledVector(r.direction, t) : null; }
  snapR() { return clamp(this.cam.dist * 0.022, 4, 40); }
  brushR() { return this.tool === 'erase' ? Math.max(6, BSIZE[this.bsz] * 0.4) : BSIZE[this.bsz]; }

  // ---------- интерфейс ----------
  ui() {
    const R = this.root;
    R.innerHTML = `<div class="me-touch"></div>
      <div class="me-top">
        <button class="me-btn" data-a="exit">‹ Меню</button>
        <div class="me-title"><b>Конструктор карты</b><span class="me-stat"></span></div>
        <div class="me-grow"></div>
        <button class="me-btn me-ic" data-a="undo" title="Отменить">↶</button><button class="me-btn me-ic" data-a="redo" title="Повторить">↷</button>
        <button class="me-btn me-go" data-a="drive">Поездить</button>
        <button class="me-btn" data-a="time">День</button>
        <button class="me-btn me-hi" data-a="file">Макет</button>
      </div>
      <div class="me-hint"></div>
      <div class="me-cam">
        <div class="me-seg"><button data-v="2" data-a="v:2">2D</button><button data-v="3" data-a="v:3">3D</button></div>
        <div class="me-pad" title="Тяни — крутить камеру, нажми — на север"><i class="me-ndl"><b>С</b></i><span></span></div>
        <div class="me-seg"><button data-z="-1" title="Ближе">+</button><button data-z="1" title="Дальше">−</button></div>
      </div>
      <div class="me-sel" hidden></div>
      <div class="me-panel"></div>
      <div class="me-tools">
        ${[['select', 'Выбор', '☝'], ['cam', 'Камера', '⟲'], ['road', 'Дороги', '⛙'], ['build', 'Здания', '⌂'], ['props', 'Предметы', '⚑'], ['nature', 'Природа', '♣'], ['terrain', 'Рельеф', '⛰'], ['erase', 'Удалить', '✕']].map(([k, n, i]) => `<button class="me-tool" data-tool="${k}"><i>${i}</i><span>${n}</span></button>`).join('')}
      </div>
      <div class="me-modal" hidden></div>
      <div class="me-busy" hidden><div class="me-spin"></div><span></span></div>`;
    this.$ = s => R.querySelector(s);
    R.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) this.act(b.dataset.a, b); const t = e.target.closest('[data-tool]'); if (t) this.setTool(t.dataset.tool); });
    const T = this.$('.me-touch');
    T.addEventListener('pointerdown', e => this.down(e)); T.addEventListener('pointermove', e => this.move(e)); T.addEventListener('pointerup', e => this.up(e)); T.addEventListener('pointercancel', e => this.up(e, true));
    T.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    T.addEventListener('contextmenu', e => e.preventDefault());
    // камера слева: круг — вращение, + и − — удержанием
    const P = this.$('.me-pad'); this.needle = this.$('.me-ndl'); let pd = null;
    P.addEventListener('pointerdown', e => { e.preventDefault(); P.setPointerCapture(e.pointerId); pd = { x: e.clientX, y: e.clientY, m: 0 }; this.padOn = true; this.vel.x = this.vel.z = this.vel.yaw = 0; });
    P.addEventListener('pointermove', e => { if (!pd) return; const dx = e.clientX - pd.x, dy = e.clientY - pd.y; pd.m += Math.hypot(dx, dy); pd.x = e.clientX; pd.y = e.clientY; if (pd.m > 5) this.orbit(dx * 1.5, dy * 1.5); });
    const pe = () => { if (!pd) return; if (pd.m <= 5) this.north(); else this.velEnd(); pd = null; this.padOn = false; }; P.addEventListener('pointerup', pe); P.addEventListener('pointercancel', pe);
    for (const b of R.querySelectorAll('[data-z]')) { const z = +b.dataset.z, off = () => { this.zoomHold = 0; this.marksUpd(); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.zoomTo(this.cam.dist * (z < 0 ? 0.92 : 1.09)); this.zoomHold = z; }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); }
    // подпись таблички
    const S = this.$('.me-sel'); S.addEventListener('focusin', e => { if (e.target.dataset.txt != null) this.push(); });
    S.addEventListener('input', e => { if (e.target.dataset.txt == null) return; const o = this.selObj(); if (!o) return; o.t = e.target.value; this.objs.touch(o); this.changed(); });
    S.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
    this.viewBtn();
    this.setTool('select');
  }
  busy(msg) { const b = this.$('.me-busy'); b.hidden = !msg; if (msg) b.querySelector('span').textContent = msg; }
  toast(m) { (this.o.toast || (() => {}))(m); }
  setTool(k) {
    if (this.chain != null && k !== 'road') this.endChain();
    this.tool = k; for (const b of this.root.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === k);
    if (k !== 'select' && k !== 'build' && k !== 'nature' && k !== 'props' && k !== 'cam') this.select(null);
    this.erShow(); this.panel(); this.hint(); this.marksUpd();
  }
  hint() { this.$('.me-hint').textContent = HINT[this.tool === 'road' ? (this.roadMode === 'lights' ? 'lights' : this.tunOn ? 'tun' : this.brgOn ? 'brg' : this.roadMode) : this.tool === 'erase' && this.erM !== 'all' ? 'erase_' + this.erM : this.tool] || ''; }
  panel() {
    const P = this.$('.me-panel'), k = this.tool; let h = '';
    const item = (v, n, on, a) => `<button class="me-item${on ? ' on' : ''}" data-a="${a}:${v}"><canvas data-th="${v}" width="112" height="84"></canvas><span>${n}</span></button>`, more = (c, cur, a) => inCat(c).map(([v, p]) => item(v, p.n, v === cur, a)).join('');
    const chips = (list, cur, a) => list.map(([v, n]) => `<button class="me-chip${v === cur ? ' on' : ''}" data-a="${a}:${v}">${n}</button>`).join('');
    if (k === 'road') h = `<div class="me-row">${chips(Object.entries(RT).filter(([, t]) => !t.hid).map(([v, t]) => [v, t.name]), this.roadT, 'rt')}</div>
      <div class="me-row">${chips([['road', 'По точкам'], ['draw', 'Рисовать'], ['lights', 'Светофоры']], this.roadMode, 'rm')}${this.roadMode === 'lights' ? '<button class="me-chip" data-a="tlall">Поставить везде</button>' : ''}<button class="me-chip${this.traffic?.on ? ' on' : ''}" data-a="cars">Машины</button><button class="me-chip me-tun${this.tunOn ? ' on' : ''}" data-a="tun"${this.roadMode === 'lights' ? ' disabled' : ''}>Туннель</button><button class="me-chip me-tun${this.brgOn ? ' on' : ''}" data-a="brg"${this.roadMode === 'lights' ? ' disabled' : ''}>Мост</button><button class="me-chip me-go" data-a="done"${this.chain == null ? ' disabled' : ''}>Готово</button></div>
      ${this.brgOn && this.roadMode !== 'lights' ? `<div class="me-row">${chips(Object.entries(BST), String(this.bs), 'bst')}<span class="me-lab">Высота ${this.bh} м</span><button class="me-chip" data-a="bht:-">−</button><button class="me-chip" data-a="bht:+">+</button></div>` : ''}`;
    else if (k === 'build') h = `<div class="me-row">${chips(BCATS, this.bldCat, 'bcat')}<button class="me-chip" data-a="square">⊞ Выровнять все</button></div><div class="me-pal">${Object.entries(BLD).filter(([v]) => (BWAS[v] || 'bld') === this.bldCat).map(([v, b]) => `<button class="me-item${v === this.item ? ' on' : ''}" data-a="item:${v}"><canvas data-th="${v}" width="112" height="84"></canvas><span>${b.name}</span></button>`).join('')}${more(this.bldCat, this.item, 'item')}</div>`;
    else if (k === 'props') h = `<div class="me-row">${chips(CATS, this.propCat, 'cat')}</div>${this.propCat === 'sign' || this.propCat === 'plate' ? '<div class="me-row"><button class="me-chip" data-a="signs">Расставить по всем дорогам</button></div>' : ''}<div class="me-pal">${more(this.propCat, this.propItem, 'prop')}</div>`;
    else if (k === 'nature') h = `<div class="me-row"><button class="me-chip" data-a="meds">Деревья между полосами проспектов</button></div><div class="me-pal">${Object.entries(NAT).map(([v, b]) => `<button class="me-item${v === this.natItem ? ' on' : ''}" data-a="nat:${v}"><canvas data-th="${v}" width="112" height="84"></canvas><span>${b.name}</span></button>`).join('')}${more('nat', this.natItem, 'nat')}
        ${Object.entries(FOREST).map(([v, b]) => `<button class="me-item me-forest${v === this.natItem ? ' on' : ''}" data-a="nat:${v}"><canvas data-th="${b.mix[0][0]}" width="112" height="84"></canvas><span>${b.name}</span><em>кисть</em></button>`).join('')}</div>
      ${FOREST[this.natItem] ? `<div class="me-row">${chips(Object.keys(BSIZE).map(s => [s, s]), this.bsz, 'bs')}</div>` : ''}`;
    else if (k === 'terrain') h = `<div class="me-row">${chips(TER, this.terOp, 'op')}</div><div class="me-row"><span class="me-lab">Кисть</span>${chips(Object.keys(BSIZE).map(s => [s, s]), this.bsz, 'bs')}</div>`;
    else if (k === 'erase') h = `<div class="me-row">${chips([['all', 'Удалять всё'], ['nat', 'Только природу'], ['one', 'По одному']], this.erM, 'erm')}</div>${this.erM === 'one' ? '' : `<div class="me-row"><span class="me-lab">Кисть</span>${chips(Object.keys(BSIZE).map(s => [s, s]), this.bsz, 'bs')}</div>`}`;
    const pal = P.querySelector('.me-pal'), key = k + (k === 'build' ? this.bldCat : this.propCat), sx = pal && this.palK === key ? pal.scrollLeft : 0; this.palK = key;   // прокрутка палитры не сбивается
    P.innerHTML = h; P.hidden = !h; if (sx) P.querySelector('.me-pal').scrollLeft = sx;
    this.paintThumbs();
  }
  act(a, btn) {
    const [k, v] = a.split(':');
    if (k === 'exit') { this.endChain(); this.o.onExit && this.o.onExit(); }
    else if (k === 'drive') { this.endChain(); this.o.onDrive && this.o.onDrive(); }
    else if (k === 'cars') { this.traffic.set(!this.traffic.on); this.panel(); this.toast(this.traffic.on ? 'Машины ездят по дорогам' : 'Машины убраны'); }
    else if (k === 'tlall') { this.push(); const n = this.roads.lightsAll(null, true); if (!n) this.undoS.pop(); this.marksUpd(); this.changed(); this.toast(n ? 'Поставлены светофоры: ' + n : 'Светофоры уже стоят на всех перекрёстках'); }
    else if (k === 'square') this.squareAll();
    else if (k === 'signs') { const n = signsUp(this, { PROP, NAT, BLD, kitReady, kitOf, dims }); this.toast(n ? 'Знаков и щитов поставлено: ' + n : 'На всех дорогах знаки уже есть'); }
    else if (k === 'meds') { const n = this.medianOaks(); this.toast(n ? 'Деревьев между дорог посажено: ' + n : 'На всех разделителях деревья уже есть'); }
    else if (k === 'undo') this.undo(); else if (k === 'redo') this.redo();
    else if (k === 'v') this.setTop(v === '2');
    else if (k === 'bcat') { this.bldCat = v; this.item = (Object.keys(BLD).find(q => (BWAS[q] || 'bld') === v)) || inCat(v)[0][0]; this.panel(); }
    else if (k === 'cat') { this.propCat = v; this.propItem = inCat(v)[0][0]; this.panel(); }
    else if (k === 'prop') { this.propItem = v; this.thBad?.delete(v); this.panel(); }
    else if (k === 'tun') { this.tunOn = !this.tunOn; this.brgOn = false; this.panel(); this.hint(); }
    else if (k === 'brg') { this.brgOn = !this.brgOn; this.tunOn = false; this.panel(); this.hint(); }
    else if (k === 'bst') { this.bs = +v; this.panel(); }
    else if (k === 'bht') { this.bh = stepH(this.bh, v === '+' ? 1 : -1); this.panel(); }
    else if (k === 'time') { this.timeI = (this.timeI + 1) % TIMES.length; this.clock.set(TIMES[this.timeI][1]); btn.textContent = TIMES[this.timeI][0]; }
    else if (k === 'file') this.fileUI();
    else if (k === 'rt') { this.roadT = v; if (this.sel?.edge && !this.roads.edges.get(this.sel.edge)?.z) { this.push(); const e = this.roads.edges.get(this.sel.edge); if (e) { e.t = v; e.lamps = RT[v].lamps; this.roads.dirty = true; this.changed(); } } this.panel(); this.selPanel(); }
    else if (k === 'rm') { this.endChain(); this.roadMode = v; this.panel(); this.hint(); }
    else if (k === 'done') { this.endChain(); this.panel(); }
    else if (k === 'item') { this.item = v; this.thBad?.delete(v); this.panel(); }
    else if (k === 'nat') { this.natItem = v; this.thBad?.delete(v); this.panel(); }
    else if (k === 'op') { this.terOp = v; this.panel(); }
    else if (k === 'bs') { this.bsz = v; this.panel(); }
    else if (k === 'erm') { this.erM = v; this.erShow(); this.panel(); this.hint(); }
    else if (k === 'sel') this.selAct(v);
    else if (k === 'm') this.modalAct(v, btn);
  }
  // ---------- выбор ----------
  select(s) {
    this.sel = s; this.objs.select(s?.obj ?? null); this.selPanel(); this.selDraw(); this.marksUpd();
  }
  selObj() { return this.sel?.obj != null ? this.objs.list.get(this.sel.obj) : null; }
  selDraw() {
    const o = this.selObj(), g = this.selLine.geometry; let pts = [];
    if (o) { const c = Math.cos(o.r), s = Math.sin(o.r), y = o.y + 0.4;
      if (PROP[o.k]?.field) { const [hw, hd] = dims(o), n = Math.ceil(hw / 4), m = Math.ceil(hd / 4), P = (a, b) => { const x = o.x + a * c + b * s, z = o.z - a * s + b * c; pts.push(x, Math.max(0, this.ter.h(x, z)) + 0.6, z); };   // контур поля — по рельефу
        for (let i = 0; i < n; i++) P(-hw + i * 2 * hw / n, -hd); for (let i = 0; i < m; i++) P(hw, -hd + i * 2 * hd / m); for (let i = 0; i < n; i++) P(hw - i * 2 * hw / n, hd); for (let i = 0; i < m; i++) P(-hw, hd - i * 2 * hd / m); }
      else if (PROP[o.k]) { const K = this.objs.props.get(o), k = PROP[o.k].sc ? o.sc || 1 : 1, b = K ? K.fb : { min: { x: -1, z: -1 }, max: { x: 1, z: 1 } }, m = clamp(this.cam.dist * 0.006, 0.25, 3), P = (lx, lz) => pts.push(o.x + lx * c + lz * s, y, o.z - lx * s + lz * c), x0 = b.min.x * k - m, x1 = b.max.x * k + m, z0 = b.min.z * k - m, z1 = b.max.z * k + m, xc = (x0 + x1) / 2, w = Math.min(2 * m, (x1 - x0) / 3); P(x0, z0); P(x1, z0); P(x1, z1); P(xc + w, z1); P(xc, z1 + w * 1.4); P(xc - w, z1); P(x0, z1); }
      else if (NAT[o.k]) { const r = this.objs.trees.bound(o)[0] + 0.6; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; pts.push(o.x + Math.cos(a) * r, this.ter.h(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r) + 0.4, o.z + Math.sin(a) * r); } }
      else { const [hw, hd] = dims(o), m = 0.8; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * (hw + m), lz = b * (hd + m); pts.push(o.x + lx * c + lz * s, y, o.z - lx * s + lz * c); }
        // фасад — стрелка
        const fx = o.x + s * (hd + m), fz = o.z + c * (hd + m); pts.splice(9, 0, fx + c * 2, y, fz - s * 2, fx + s * 3, y, fz + c * 3, fx - c * 2, y, fz + s * 2); } }
    else if (this.sel?.edge != null) { const e = this.roads.edges.get(this.sel.edge); if (e) { const A = this.roads.nodes.get(e.a), B = this.roads.nodes.get(e.b), w = RT[e.t].hwO + 1, dx = (B.x - A.x), dz = (B.z - A.z), l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w;
      const ya = Math.max(A.y ?? 0, e.tun ? this.ter.surf(A.x, A.z) : -99) + 0.5, yb = Math.max(B.y ?? 0, e.tun ? this.ter.surf(B.x, B.z) : -99) + 0.5; pts = [A.x + nx, ya, A.z + nz, B.x + nx, yb, B.z + nz, B.x - nx, yb, B.z - nz, A.x - nx, ya, A.z - nz]; } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setDrawRange(0, pts.length / 3); this.selLine.visible = pts.length > 0;
  }
  marksUpd() {
    const show = this.tool === 'road' || this.tool === 'select' || this.tool === 'erase', M = this.marks, m4 = new THREE.Matrix4(), col = new THREE.Color();
    let i = 0; const s = clamp(this.cam.dist * 0.007, 0.5, 14);
    if (show) for (const n of this.roads.nodes.values()) { if (i >= 1024) break; const sel = this.sel?.node === n.id || this.chain === n.id;
      m4.makeScale(s * (sel ? 1.5 : 1), 1, s * (sel ? 1.5 : 1)).setPosition(n.x, Math.max(n.y ?? -99, this.ter.h(n.x, n.z)) + 0.5, n.z); M.setMatrixAt(i, m4); M.setColorAt(i, col.setHex(sel ? 0xffd24a : n.tl ? 0x7dffa0 : 0xffffff)); i++; }
    M.count = i; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
    this.marksS = s;
  }
  selPanel() {
    const P = this.$('.me-sel'), o = this.selObj(), btn = (a, n, x = '') => `<button class="me-chip ${x}" data-a="sel:${a}">${n}</button>`;
    let h = '';
    if (o && PROP[o.k]) { const D = PROP[o.k], v = D.v ? (o.v || 0) % D.v : 0, sp = o.k === 's_speed', b = this.objs.props.get(o)?.box, lab = D.vals ? D.vals[v] + ' км/ч' : D.vn ? D.vn[v] : D.v > 1 ? 'вид ' + (v + 1) + ' из ' + D.v : '', size = D.field ? o.w * 4 + '×' + o.d * 4 + ' м' : b && (D.bld || D.pad) ? Math.round(b.max.x - b.min.x) + '×' + Math.round(b.max.z - b.min.z) + ' м, высота ' + Math.round(b.max.y) + ' м' : '';
      h = `<b>${esc(D.n)}</b><small>${[lab, size, D.w && !D.field ? (o.k === 'd_park' ? o.w + ' мест' : 'ширина ' + o.w + ' м') : ''].filter(Boolean).join(' · ') || 'тяни — двигай по карте'}</small>
        ${D.txt ? `<input class="me-in" data-txt value="${esc(o.t ?? D.txt)}" maxlength="80" enterkeyhint="done">${D.make === 'gantry' ? '<small>Несколько щитов — через знак |</small>' : ''}` : ''}
        ${sp ? `<div class="me-row"><span class="me-lab">Скорость</span>${btn('v-', '−')}${btn('v+', '+')}</div>` : ''}
        ${D.w ? `<div class="me-row"><span class="me-lab">${o.k === 'd_park' ? 'Места' : 'Ширина'}</span>${btn('w-', '−')}${btn('w+', '+')}</div>` : ''}
        ${D.field ? `<div class="me-row"><span class="me-lab">Глубина</span>${btn('d-', '−')}${btn('d+', '+')}</div>` : ''}
        ${D.sc ? `<div class="me-row"><span class="me-lab">Размер</span>${btn('s-', '−')}${btn('s+', '+')}</div>` : ''}
        <div class="me-row">${btn('rl', '⟲ 15°')}${btn('rr', '⟳ 15°')}${btn('r2', '180°')}${D.side || D.bld || D.field ? btn('face', 'К дороге') : ''}</div>
        <div class="me-row">${D.v > 1 && !sp ? btn('var', 'Другой вид') : ''}${btn('copy', 'Копия')}${btn('del', 'Удалить', 'me-red')}</div>`; }
    else if (o && BLD[o.k]) { const B = BLD[o.k], [hw, hd] = dims(o);
      h = `<b>${B.name}</b><small>${B.sub} · ${Math.round(hw * 2)}×${Math.round(hd * 2)} м${B.f ? ' · этажей ' + o.f : ''}</small>
        <div class="me-row">${btn('rl', '⟲ 15°')}${btn('rr', '⟳ 15°')}${btn('face', 'К дороге')}</div>
        ${B.f ? `<div class="me-row"><span class="me-lab">Этажи</span>${btn('f-', '−')}${btn('f+', '+')}</div>` : ''}
        ${B.w ? `<div class="me-row"><span class="me-lab">Ширина</span>${btn('w-', '−')}${btn('w+', '+')}</div>` : ''}
        ${B.d ? `<div class="me-row"><span class="me-lab">Глубина</span>${btn('d-', '−')}${btn('d+', '+')}</div>` : ''}
        <div class="me-row">${btn('seed', 'Другой вид')}${btn('copy', 'Копия рядом')}${btn('del', 'Удалить', 'me-red')}</div>`; }
    else if (o && NAT[o.k]) { const N = NAT[o.k];
      h = `<b>${N.name}</b><small>${N.kinds.length > 1 ? 'вид ' + ((o.v || 0) % N.kinds.length + 1) + ' из ' + N.kinds.length + ' · ' : ''}${o.k === 'rock' || o.k === 'cliff' || o.k === 'cypress' ? 'высота ' + o.sc.toFixed(1) + ' м' : 'размер ' + Math.round(o.sc * 100) + '%'}</small>
        <div class="me-row"><span class="me-lab">Размер</span>${btn('s-', '−')}${btn('s+', '+')}</div>
        <div class="me-row">${btn('rl', '⟲')}${btn('rr', '⟳')}${N.kinds.length > 1 ? btn('var', 'Другой вид') : ''}</div>
        <div class="me-row">${btn('copy', 'Копия')}${btn('del', 'Удалить', 'me-red')}</div>`; }
    else if (this.sel?.edge != null && this.roads.edges.get(this.sel.edge)?.z) h = '<b>Улица Ташкент-Сити</b><small>Она закреплена. Веди к ней свою дорогу инструментом «Дорога» — сама соединится</small>';
    else if (this.sel?.edge != null) { const e = this.roads.edges.get(this.sel.edge); if (e) { const A = this.roads.nodes.get(e.a), B = this.roads.nodes.get(e.b);
      h = `<b>${RT[e.t].name}</b><small>${Math.round(Math.hypot(B.x - A.x, B.z - A.z))} м${e.bs ? ' · мост ' + BST[e.bs].toLowerCase() + (e.up ? ', высота ' + Math.round(e.up) + ' м' : '') : e.br ? ' · есть мост' : ''}${e.tun ? e.cov ? ' · туннель' : ' · туннель короткий: мало места под землёй' : ''}</small>
        <div class="me-row">${Object.entries(RT).filter(([, t]) => !t.hid).map(([v, t]) => btn('t:' + v, t.name, v === e.t ? 'on' : '')).join('')}</div>
        <div class="me-row">${btn('brg', e.bs ? 'Мост: да' : 'Мост: нет', e.bs ? 'on' : '')}${btn('brgall', e.bs ? 'Вся дорога — на землю' : 'Вся дорога — мост')}</div>
        ${e.bs || e.br ? `<div class="me-row">${Object.entries(BST).map(([v, n]) => btn('bs' + v, n, +v === (e.bs || 1) ? 'on' : '')).join('')}</div>` : ''}
        ${e.bs ? `<div class="me-row"><span class="me-lab">Высота ${e.bh}</span>${btn('bh-', '−')}${btn('bh+', '+')}</div>` : ''}
        <div class="me-row">${btn('tun', e.tun ? 'Туннель: да' : 'Туннель: нет', e.tun ? 'on' : '')}${btn('tunall', e.tun ? 'Вся дорога — наверх' : 'Вся дорога — туннель')}</div>
        <div class="me-row">${btn('lamps', e.lamps ? 'Фонари: есть' : 'Фонари: нет', e.lamps ? 'on' : '')}${btn('del', 'Удалить', 'me-red')}</div>`; } }
    else if (this.sel?.node != null) { const n = this.roads.nodes.get(this.sel.node); if (n) { const k = this.roads.deg(n.id);
      if (held(this.roads, n.id)) { const own = joins(this.roads).some(j => j.a === n); h = `<b>${own ? 'Въезд в Ташкент-Сити' : 'Улица Ташкент-Сити'}</b><small>${own ? 'здесь твоя дорога входит в улицу района' : 'Она закреплена. Веди к ней свою дорогу инструментом «Дорога» — сама соединится'}</small>${own ? `<div class="me-row">${k >= 3 ? btn('tl', n.tl ? 'Светофоры: есть' : 'Светофоры: нет', n.tl ? 'on' : '') : ''}${btn('del', 'Убрать въезд', 'me-red')}</div>` : ''}`; P.innerHTML = h; P.hidden = false; return; }
      h = `<b>${k >= 3 ? 'Перекрёсток' : k === 2 ? 'Поворот' : 'Конец дороги'}</b><small>тяни точку — двигаешь дорогу</small>
        <div class="me-row">${k >= 3 ? btn('tl', n.tl ? 'Светофоры: есть' : 'Светофоры: нет', n.tl ? 'on' : '') : ''}${btn('del', 'Удалить', 'me-red')}</div>`; } }
    P.innerHTML = h; P.hidden = !h;
  }
  selAct(v) {
    const o = this.selObj();
    if (o) {
      const B = BLD[o.k], N = NAT[o.k], D = PROP[o.k];
      if (v === 'del') { this.push(); this.objs.remove(o.i); this.select(null); this.changed(); return; }
      if (v === 'copy') { this.push(); const q = { ...o, i: this.oid++ }; if (B) { const [hw] = dims(o); q.x += Math.cos(o.r) * hw * 2; q.z -= Math.sin(o.r) * hw * 2; } else if (D) { const [hw] = dims(o), g = D.bld || D.field ? 1 : D.side === 'along' ? 0 : D.side === 'car' ? 0.6 : Math.max(1, hw * 0.6); q.x += Math.cos(o.r) * (hw * 2 + g); q.z -= Math.sin(o.r) * (hw * 2 + g); } else { q.x += 6; q.z += 3; } this.objs.add(q); this.select({ obj: q.i }); this.changed(); return; }
      this.push();
      if (v === 'rl' || v === 'rr') { const s = v === 'rl' ? 1 : -1; if (isB(o.k) || D?.field) this.turn(o, s); else o.r += s * Q15; }
      else if (v === 'r2') o.r += Math.PI;
      else if (v === 'face') { if (D && !D.bld && !D.field) this.standAt(o, true); else this.faceRoad(o, true); }
      else if (v === 'seed') o.s = (Math.random() * 1e6 | 0) + 1;
      else if (v === 'var') { o.v = (o.v || 0) + 1; if (D) this.lastV[o.k] = o.v; }
      else if (D && (v === 'v-' || v === 'v+')) { o.v = clamp((o.v || 0) + (v === 'v+' ? 1 : -1), 0, D.v - 1); this.lastV[o.k] = o.v; }
      else if (v[1] === '-' || v[1] === '+') { const d = v[1] === '+' ? 1 : -1, f = v[0];
        if (D?.field) { if (f === 'w' || f === 'd') { const s = o[f], n = clamp(s + d * ((d > 0 ? s : s - 1) < 10 ? 1 : (d > 0 ? s : s - 1) < 24 ? 2 : 4), D[f][0], D[f][1]); if (f === 'd') { o.x -= Math.sin(o.r) * (n - s) * 2; o.z -= Math.cos(o.r) * (n - s) * 2; } o[f] = n; } }
        else if (D) { if (f === 'w') o.w = clamp(o.w + d * D.w[3], D.w[0], D.w[1]); else if (D.sc) o.sc = clamp(o.sc * (d > 0 ? 1.15 : 1 / 1.15), D.sc[0], D.sc[1]); }
        else if (N) o.sc = clamp(o.sc * (d > 0 ? 1.15 : 1 / 1.15), N.sc[0], N.sc[1]);
        else if (B[f]) { const hd0 = dims(o)[1]; o[f] = clamp(o[f] + d, B[f][0], B[f][1]); const dd = dims(o)[1] - hd0; if (f !== 'f' && !B.center) { o.x -= Math.sin(o.r) * dd; o.z -= Math.cos(o.r) * dd; } } }
      this.objs.place(o); this.objs.touch(o); this.selDraw(); this.selPanel(); this.changed(); return;
    }
    if (this.sel?.edge != null) { const e = this.roads.edges.get(this.sel.edge); if (!e) return; if (e.z) { this.heldMsg(); return; } this.push();
      if (v === 'del') { this.roads.removeEdge(e.id); this.select(null); }
      else if (v === 'lamps') e.lamps = !e.lamps;
      else if (v === 'brg') { e.bs = e.bs ? 0 : this.bs; e.tun = false; if (e.bs) { const n = this.brgRun(e).find(q => q !== e); if (n) { e.bs = n.bs; e.bh = n.bh; } this.tunChk = e.id; } }
      else if (v === 'brgall') { const on = !e.bs, c = this.roads.CH.find(c => c.edges.includes(e)); for (const q of c ? c.edges : [e]) { q.bs = on ? this.bs : 0; if (on) q.tun = false; } if (on) this.tunChk = e.id; }
      else if (/^bs\d$/.test(v)) { const n = +v[2]; this.bs = n; if (!e.bs) { e.bs = n; e.tun = false; } for (const q of this.brgRun(e)) q.bs = n; }
      else if (v === 'bh-' || v === 'bh+') { const h = stepH(e.bh, v === 'bh+' ? 1 : -1); for (const q of this.brgRun(e)) q.bh = h; this.tunChk = e.id; }
      else if (v === 'tun') { e.tun = !e.tun; e.bs = 0; if (e.tun) this.tunChk = e.id; }
      else if (v === 'tunall') { const on = !e.tun, c = this.roads.CH.find(c => c.edges.includes(e)); for (const q of c ? c.edges : [e]) { q.tun = on; if (on) q.bs = 0; } if (on) this.tunChk = e.id; }
      else if (v.startsWith('t:')) { e.t = v.slice(2); e.lamps = RT[e.t].lamps; }
      this.roads.dirty = true; this.selPanel(); this.selDraw(); this.changed(); return; }
    if (this.sel?.node != null) { const n = this.roads.nodes.get(this.sel.node); if (!n) return; if (v === 'del') { this.delNode(n.id); return; } this.push();
      if (v === 'tl') { n.tl = !n.tl; this.roads.dirty = true; }
      this.selPanel(); this.marksUpd(); this.changed(); }
  }
  // ---------- улицы Ташкент-Сити внутри города: закреплены, но к ним присоединяются свои дороги ----------
  heldMsg() { this.toast('Улицы Ташкент-Сити закреплены: к ним можно только присоединять свои дороги'); }
  // точка дороги удаляется вместе с участками; у въезда в район — только свои участки
  delNode(id) {
    if (!held(this.roads, id)) { this.push(); this.roads.removeNode(id); } else { const L = joins(this.roads).filter(j => j.a.id === id); if (!L.length) { this.heldMsg(); return false; } this.push(); for (const j of L) this.roads.edges.delete(j.e.id); this.roads.prune(); }
    this.select(null); this.marksUpd(); this.changed(); return true;
  }
  // после каждой своей дороги: через сам район вести нельзя (возвращаю как было), а въезд освобождаю от скамеек и машин
  roadDone() {
    const D = this.tc; if (!D) return true; if (crosses(this.roads, D)) { const s = this.undoS.pop(); if (s) this.restore(s); this.chain = null; this.changed(); this.toast('Внутри Ташкент-Сити и Mirabad Avenue улицы уже готовы. Доведи дорогу до крайней улицы — она сама соединится'); return false; }
    const k = joinKey(this.roads); if (k !== (this.jk ?? D.jk)) { if (k.length > (this.jk ?? D.jk).length) this.toast('Дорога соединена с Ташкент-Сити'); this.jk = k; this.mouthChk = true; } return true;
  }
  // скамейки, урны и припаркованные машины с места въезда — убрать
  mouthClear() { this.mouthChk = false; const D = this.tc, f = D && mouths(this.roads); if (!f) return; let n = 0; for (const o of [...this.objs.list.values()]) if (PROP[o.k] && D.has(o.x, o.z)) { const [a, b] = dims(o); if (f(o.x, o.z, Math.max(0.3, Math.min(2.6, Math.max(a, b))))) { this.objs.remove(o.i); n++; } } if (n) this.changed(); }
  // въезды поменялись — тротуары, клумбы и люди района строятся заново, уже с ними
  get tcOld() { return !!this.tc && this.tc.jk !== joinKey(this.roads); }
  tcAgain() { return this.tcP ||= this.tcMake().finally(() => { this.tcP = null; }); }
  async tcMake() {
    if (!this.tcOld) return; this.busy('Соединяю дороги с Ташкент-Сити…'); this.loading = true; await new Promise(r => setTimeout(r, 30));
    try { const d = this.tc.d0; this.tc.dispose(); this.tc = new District(this, d); if (this.hasPf) this.tc.subs.push(new Pf(this, await this.pfd())); if (this.hasDu) this.tc.subs.push(new Du(this, await this.dud())); if (this.hasAm) this.tc.subs.push(new Am(this, await this.amd())); this.roads.dirty = true; const r = this.roads.rebuild(); if (r) this.terrainChanged(r, true); this.roads.after(); if (!this.locked) this.mouthClear(); await this.tc.build(); this.jk = null; } finally { this.loading = false; this.graphDirty = true; this.busy(null); if (!this.saved) this.dirtyT = performance.now(); }
  }
  roadX() { return this.tunOn ? { tun: true } : this.brgOn ? { bs: this.bs, bh: this.bh } : undefined; }
  // соседние участки того же моста (вид и высота у них общие)
  brgRun(e) { const L = this.roads.CH.find(c => c.edges.includes(e))?.edges || [e], i = L.indexOf(e); let a = i, b = i; while (a > 0 && L[a - 1].bs) a--; while (b < L.length - 1 && L[b + 1].bs) b++; return L.slice(a, b + 1); }
  tunCheck() { { const e = this.roads.edges.get(this.tunChk); if (e?.bs) { this.tunChk = null; if (e.low) this.toast('Мосту мало места для подъёма: сделай его длиннее или ниже'); if (this.sel?.edge != null) this.selPanel(); return; } }
    const e = this.roads.edges.get(this.tunChk); this.tunChk = null; if (e?.tun && !e.cov) this.toast('Туннелю мало места: сделай участок длиннее (от 200 м на ровном) или веди через гору'); if (this.sel?.edge != null) this.selPanel(); }
  // предмет — как положено у дороги: знак справа лицом к водителям, машина по ходу полосы, отбойник вдоль, рамка поперёк
  standAt(o, force) {
    const D = PROP[o.k]; if (!D.side) return; const q = this.roads.near(o.x, o.z, force ? 120 : 60); if (!q) return;
    const R = q.R, a = Math.abs(q.u), s = q.u >= 0 ? 1 : -1, hx = q.dx * s, hz = q.dz * s, rx = -q.dz * s, rz = q.dx * s, side = D.side, to = d => { o.x = q.x + rx * d; o.z = q.z + rz * d; }, near = force || a < R.hwO + (side === 'sign' || side === 'face' ? 12 : 6); if (!near) return;   // (hx, hz) — ход движения на этой стороне, (rx, rz) — от оси к обочине
    const [hw, hd] = dims(o);
    if (side === 'sign') { o.r = Math.atan2(-hx, -hz); to((R.sw > 0 ? R.hwC + 0.55 : R.hwO + 0.5) + (D.off || 0) + (D.make ? Math.min(hw, 3) * (R.sw > 0 ? 0.5 : 1) : 0)); }
    else if (side === 'car') { o.r = Math.atan2(hx, hz); if (a < R.hwC) to(clamp(a, R.med + 1.2, Math.max(R.med + 1.2, R.hwC - hw - 0.15))); }
    else if (side === 'along') { o.r = Math.atan2(rz === 0 && rx === 0 ? 0 : -rx, -rz); if (a > R.hwC && a < R.hwO + 2.5) to(R.hwO + 0.25); }
    else if (side === 'cross') { o.r = Math.atan2(-hx, -hz); to(0); o.w = clamp(Math.round(R.hwC * 2), D.w[0], D.w[1]); }
    else if (side === 'cross1') o.r = Math.atan2(-hx, -hz);
    else if (side === 'over') { o.r = Math.atan2(-hx, -hz); to(0); o.w = clamp(Math.ceil(R.hwO + 0.4) * 2, D.w[0], D.w[1]); }
    else if (side === 'face') { o.r = Math.atan2(-rx, -rz); to(R.sw > 0 && hd < 0.9 ? R.hwO - hd - 0.25 : R.hwO + 0.4 + hd); }
  }
  // куда здесь «ровно»: вдоль ближайшей дороги (до 70 м), а если её нет — по сетке карты
  axis(o) { const q = this.roads.line(o.x, o.z, 70); return q ? Math.atan2(q.nx, q.nz) : 0; }
  skew(o) { const d = (o.r - this.axis(o)) / Q90; return Math.abs(d - Math.round(d)) * Q90; }
  square(o) { const a = this.axis(o); o.r = wrap(a + Math.round((o.r - a) / Q90) * Q90); }
  turn(o, s) { const a = this.axis(o), k = (o.r - a) / Q15, n = Math.round(k); o.r = wrap(a + (Math.abs(k - n) < 0.04 ? n + s : s > 0 ? Math.ceil(k) : Math.floor(k)) * Q15); }
  // дом — фасадом к ближайшей дороге, параллельно ей и вплотную к тротуару; дороги рядом нет — ровно по сетке
  faceRoad(o, force) {
    const [hw, hd] = dims(o), q = this.roads.line(o.x, o.z, Math.max(70, hd + 26), hw); if (!q) { this.square(o); return false; }
    o.r = Math.atan2(-q.nx, -q.nz); const R = q.R; if (q.d + R.hwC > R.hwO + hd + (force ? 26 : 22)) return false;
    const off = R.hwO + 0.6 + hd + q.out; o.x = q.x + q.nx * off; o.z = q.z + q.nz * off;
    const s = this.roads.slide(o.x, o.z, q.tx, q.tz, hw, hd); o.x += q.tx * s; o.z += q.tz * s; return true;
  }
  // все дома на карте — ровно: поворот до ближайшей стены, а кто после этого вылез на дорогу — отодвинуть
  squareAll() {
    const L = [...this.objs.list.values()].filter(o => isB(o.k) && this.skew(o) > 0.004); if (!L.length) { this.toast('Все дома уже стоят ровно'); return; } this.push();
    for (const o of L) { const [hw, hd] = dims(o), q = this.roads.line(o.x, o.z, 70, hw), ext = () => { const f = Math.abs(Math.sin(o.r) * q.nx + Math.cos(o.r) * q.nz); return f * hd + Math.sqrt(Math.max(0, 1 - f * f)) * hw; }, W = q && q.R.hwO + q.out, e0 = q && ext(); this.square(o); if (q && q.a >= W + e0 - 0.5) { const d = W + 0.4 + ext() - q.a; if (d > 0) { o.x += q.nx * d; o.z += q.nz * d; } } this.objs.place(o); }   // раньше на дорогу не заходил — и теперь не должен
    this.objs.touchAll(); this.objs.propsDirty = this.objs.fields.dirty = this.graphDirty = true; this.selDraw(); this.changed(); this.toast('Выровнено домов: ' + L.length);
  }
  // ---------- жесты ----------
  down(e) {
    const T = e.currentTarget; T.setPointerCapture(e.pointerId); const ae = document.activeElement; if (ae && ae.dataset?.txt != null) ae.blur();
    this.vel.x = this.vel.z = this.vel.yaw = 0; this.vel.t = performance.now();
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button });
    if (this.pts.size === 2) { this.end1(true); this.start2(); return; }
    if (this.pts.size > 2) { this.g = { two: true, three: true, ...this.mid() }; return; }
    if (e.button === 2 || e.button === 1) { this.g = { m: e.button === 2 ? 'orbit' : 'pan', x: e.clientX, y: e.clientY, p0: this.ground(e.clientX, e.clientY), x0: e.clientX, y0: e.clientY, moved: true, lx: e.clientX, ly: e.clientY }; this.g.p = this.g.p0; return; }
    this.start1(e.clientX, e.clientY);
  }
  move(e) {
    const p = this.pts.get(e.pointerId); if (!p) { if (this.tool === 'terrain' || this.erB() || (this.tool === 'nature' && FOREST[this.natItem])) this.brushAt = e.pointerType === 'mouse' ? (this.erB() ? this.under(e.clientX, e.clientY) : this.ground(e.clientX, e.clientY)) : this.erB() ? this.brushAt : null; return; }
    p.x = e.clientX; p.y = e.clientY;
    if (this.pts.size >= 2) { this.move2(); return; }
    const g = this.g; if (!g) return;
    if (g.m === 'orbit') { this.orbit(e.clientX - g.x, e.clientY - g.y); g.x = e.clientX; g.y = e.clientY; g.moved = true; return; }
    this.move1(e.clientX, e.clientY, p);
  }
  up(e, cancel) {
    const p = this.pts.get(e.pointerId); if (!p) return; this.pts.delete(e.pointerId);
    if (this.g && this.g.two) { if (this.pts.size === 2 && this.g.three) { this.g = { two: true, idle: true }; } if (this.pts.size === 0) { this.g = null; this.velEnd(); } else if (this.pts.size === 1) this.g.idle = true; return; }
    if (this.pts.size === 0) this.end1(cancel);
  }
  start1(x, y) {
    const gp = this.ground(x, y), tool = this.tool;
    this.g = { m: 'wait', x0: x, y0: y, lx: x, ly: y, x, y, p0: gp, p: gp, moved: false };
    if (tool === 'cam') { this.g.m = 'orbit'; return; }
    if (!gp) { this.g.m = 'pan'; return; }
    if (tool === 'select') {
      const hit = this.pick(x, y);
      if (hit?.obj && this.sel?.obj === hit.obj) { const o = this.objs.list.get(hit.obj); this.g.m = 'mobj'; this.g.off = [o.x - gp.x, o.z - gp.z]; this.g.hit = hit; }
      else if (hit?.node) { this.g.m = 'mnode'; this.g.hit = hit; }
      else this.g.hit = hit;
    } else if ((tool === 'build' || tool === 'props' || (tool === 'nature' && !FOREST[this.natItem])) && this.sel?.obj != null) {   // только что поставленное можно сразу двигать
      const hit = this.pick(x, y); if (hit?.obj === this.sel.obj) { const o = this.objs.list.get(hit.obj); this.g.m = 'mobj'; this.g.off = [o.x - gp.x, o.z - gp.z]; this.g.hit = hit; this.g.own = true; }
    } else if (tool === 'road' && this.roadMode === 'draw') { this.g.m = 'draw'; this.g.line = [[gp.x, gp.z]]; }
    else if (tool === 'terrain' || (tool === 'nature' && FOREST[this.natItem])) { this.g.m = 'brush'; this.brushStart(gp); }
    else if (this.erB()) { this.g.m = 'brush'; this.brushStart(this.under(x, y) || gp); }
  }
  move1(x, y) {
    const g = this.g, far = Math.hypot(x - g.x0, y - g.y0) > 9; if (far) g.moved = true;
    if (g.m === 'wait') { if (!far) return; g.m = 'pan'; }
    if (g.m === 'pan') { this.drag(g, x, y, g.lx, g.ly); g.lx = x; g.ly = y; return; }
    if (g.m === 'mobj' && far) { const o = this.objs.list.get(g.hit.obj), p = this.onPlane(x, y, g.p0.y); if (!o || !p) return; if (!g.pushed) { this.push(); g.pushed = true; this.dragging = true; g.sq = (isB(o.k) || PROP[o.k]?.field) && this.skew(o) < 0.004; }
      o.x = clamp(p.x + g.off[0], GX + 4, EX - 4); o.z = clamp(p.z + g.off[1], GZ + 4, EZ - 4); this.objs.place(o);
      if (PROP[o.k]) this.objs.touch(o); else if (NAT[o.k]) this.objs.treesDirty = true; else { this.objs.fields.dirty = true; this.objs.selGroup.position.set(o.x, o.y, o.z); }
      this.selDraw(); return; }
    if (g.m === 'mnode' && far && !g.pushed && held(this.roads, g.hit.node)) { this.heldMsg(); g.m = 'pan'; g.lx = x; g.ly = y; return; }
    if (g.m === 'mnode' && far) { const n = this.roads.nodes.get(g.hit.node), p = this.ground(x, y); if (!n || !p) return; if (!g.pushed) { this.push(); g.pushed = true; this.dragging = true; }
      n.x = clamp(p.x, GX + 10, EX - 10); n.z = clamp(p.z, GZ + 10, EZ - 10); this.roads.dirty = true; this.marksUpd(); return; }
    if (g.m === 'draw') { const p = this.ground(x, y); if (!p) return; g.last = [p.x, p.z]; const L = g.line, l = L[L.length - 1]; if (Math.hypot(p.x - l[0], p.z - l[1]) > clamp(this.cam.dist * 0.008, 4, 20)) { L.push([p.x, p.z]); this.lineShow(L); } return; }
    if (g.m === 'brush') { const p = this.erB() ? this.under(x, y) : this.ground(x, y); if (p) { this.brushAt = p; g.bp = p; } }
  }
  end1(cancel) {
    const g = this.g; this.g = null; if (!g) return;
    if (g.m === 'pan' || g.m === 'orbit') { if (cancel) this.vel.x = this.vel.z = this.vel.yaw = 0; else this.velEnd(); return; }
    if (g.m === 'brush') { if (this.erB() && !cancel && g.bp) this.eraseAll(g); this.brushEnd(g); if (this.pts.size === 0 && !this.erB()) this.brushAt = null; return; }
    if (g.m === 'draw') { this.lineShow(null); if (g.last && Math.hypot(g.last[0] - g.line[g.line.length - 1][0], g.last[1] - g.line[g.line.length - 1][1]) > 2) g.line.push(g.last); if (!cancel && g.line.length >= 2) { this.push(); const ids = this.roads.addRoad(g.line, this.roadT, this.snapR(), this.roadX()), last = ids && ids[ids.length - 1]; if ((this.tunOn || this.brgOn) && last) this.tunChk = last.id ?? last; this.changed(); this.roadDone(); } return; }
    if (g.m === 'mobj' || g.m === 'mnode') { this.dragging = false;
      if (g.m === 'mnode' && g.pushed) { const n = this.roads.nodes.get(g.hit.node), m = n && this.roads.nearestNode(n.x, n.z, this.snapR(), n.id); if (m) { this.roads.merge(n.id, m.id); this.select({ node: m.id }); } else if (n && this.roads.deg(n.id) === 1) this.dock(n); this.roads.dirty = true; }
      if (g.m === 'mobj' && g.pushed) { const o = this.objs.list.get(g.hit.obj); if (o) { if (g.sq) this.square(o); this.objs.place(o); this.objs.touch(o); this.selDraw(); } }
      if (g.pushed) { this.changed(); if (g.m === 'mnode') this.roadDone(); return; } }
    if (cancel || g.moved || g.own) return;
    this.tap(g.x0, g.y0, g.p0, g.hit);
  }
  // конец дороги, который притащили к другой дороге, соединяется с ней
  dock(n) {
    const R = this.roads, own = [...R.edges.values()].find(e => e.a === n.id || e.b === n.id), r = this.snapR() * 0.5; let b = null, bd = r; if (!own) return;
    for (const e of R.edges.values()) { if (e === own || e.tun || e.bs || e.a === own.a || e.b === own.a || e.a === own.b || e.b === own.b) continue; const A = R.nodes.get(e.a), B = R.nodes.get(e.b), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, t = clamp(((n.x - A.x) * dx + (n.z - A.z) * dz) / (l * l), 0, 1), x = A.x + dx * t, z = A.z + dz * t, d = Math.hypot(x - n.x, z - n.z) - RT[e.t].hwC; if (d < bd) { bd = d; b = { e, A, B, t, l, x, z }; } }
    if (!b) return; const m = b.t * b.l < 5 ? b.A : (1 - b.t) * b.l < 5 ? b.B : R.splitEdge(b.e, b.x, b.z); R.merge(n.id, m.id); this.select({ node: m.id }); R.lightsAll(q => q.id === m.id);
  }
  tap(x, y, p, hit) {
    const tool = this.tool;
    if (tool === 'select') { this.select(hit || null); return; }
    if (!p) return;
    if (tool === 'road' && this.roadMode === 'road') { this.push();
      const n = this.roads.snap(p.x, p.z, this.snapR());
      if (this.chain != null && this.roads.nodes.has(this.chain) && this.chain !== n.id) { const L = this.roads.link(this.chain, n.id, this.roadT, this.roadX()), l = L && L[L.length - 1]; if ((this.tunOn || this.brgOn) && l) this.tunLast = l.id ?? l; }
      this.chain = n.id; this.roads.dirty = true; this.marksUpd(); this.panel(); this.changed(); if (!this.roadDone()) this.panel(); return; }
    if (tool === 'road' && this.roadMode === 'lights') { const n = this.roads.nearestNode(p.x, p.z, this.snapR() * 2); if (n && this.roads.deg(n.id) >= 3 && held(this.roads, n.id) && !joins(this.roads).some(j => j.a === n)) { this.heldMsg(); return; } if (n && this.roads.deg(n.id) >= 3) { this.push(); n.tl = !n.tl; this.roads.dirty = true; this.marksUpd(); this.changed(); this.toast(n.tl ? 'Светофоры поставлены' : 'Светофоры убраны'); } else this.toast('Светофор ставится на перекрёсток (3 и больше дорог)'); return; }
    if (tool === 'props' || (tool === 'build' && PROP[this.item]) || (tool === 'nature' && PROP[this.natItem])) { const dk = tool === 'props' && this.deckHit(x, y); if (dk && dk.y > p.y + 1) p = dk; this.putProp(tool === 'props' ? this.propItem : tool === 'build' ? this.item : this.natItem, p); return; }
    if (tool === 'build') { if (p.y < 0.25 && this.ter.h(p.x, p.z) < 0.2) { this.toast('Здесь вода — строй на суше'); return; }
      this.push(); const B = BLD[this.item], o = { i: this.oid++, k: this.item, x: p.x, z: p.z, r: this.cam.yaw, s: (Math.random() * 1e6 | 0) + 1, w: B.w ? B.w[2] : 0, d: B.d ? B.d[2] : 0, f: B.f ? B.f[2] : 0, sc: 1, v: 0 };
      if (this.item !== 'castle' && this.item !== 'plaza') this.faceRoad(o); else this.square(o);
      this.objs.add(o); this.select({ obj: o.i }); this.changed(); return; }
    if (tool === 'nature' && NAT[this.natItem]) { if (this.ter.h(p.x, p.z) < 0.1) { this.toast('Здесь вода'); return; }
      this.push(); const N = NAT[this.natItem], o = { i: this.oid++, k: this.natItem, x: p.x, z: p.z, r: Math.random() * 6.283, s: 0, w: 0, d: 0, f: 0, sc: lerp(N.sc[0], N.sc[1], 0.35 + Math.random() * 0.3), v: Math.random() * 6 | 0 };
      this.objs.add(o); this.select({ obj: o.i }); this.changed(); return; }
    if (tool === 'erase') this.eraseAt(x, y, p);
  }
  propKeys() { return Object.entries(PROP); }
  putProp(k, p) {
    if (PROP[k].park) { const n = parkAt(this, { PROP, NAT, BLD, kitReady, kitOf, dims }, p.x, p.z, { max: 55, seek: 12 }); this.toast(n ? 'Парк готов: предметов ' + n : 'Для парка мало места: нужно около 60 метров без домов и дорог'); return; }
    const D = PROP[k]; if (!D.water && this.ter.h(p.x, p.z) < 0.1 && !(D.side && this.roads.near(p.x, p.z, 14))) { this.toast('Здесь вода'); return; }
    if (!inMap(p.x, p.z, 4)) return;
    this.push(); const sc = D.sc ? D.sc[2] * (D.rnd ? 0.8 + Math.random() * 0.4 : 1) : 1, o = { i: this.oid++, k, x: p.x, z: p.z, r: D.rnd ? Math.random() * 6.283 : this.cam.yaw, s: 0, w: D.w ? D.w[2] : 0, d: D.field ? D.d[2] : 0, f: 0, sc, v: D.rnd && D.v ? Math.random() * D.v | 0 : this.lastV[k] ?? v0(D) };
    if (!kitReady(D)) { o.wait = true; this.needKit(kitOf(D)); }
    if (D.bld || D.field) this.faceRoad(o); else { if (!D.rnd) this.square(o); this.standAt(o); }
    this.objs.add(o); this.select({ obj: o.i }); this.changed();
  }
  // большие наборы моделей: качаются один раз, когда открыли палитру с ними или загрузили карту, где они стоят
  kitsLeft() { for (const o of this.objs.list.values()) { const D = PROP[o.k]; if (D && !kitReady(D) && !this.kitX?.[kitOf(D)]) return true; } return false; }
  kitFor(k) { return kitOf(PROP[k] || NAT[k]); }
  needKit(k) {
    if (!k || this.kitW[k]) return; this.kitW[k] = true; delete (this.kitX ||= {})[k];
    loadKit(k).then(() => { for (const o of this.objs.list.values()) if (PROP[o.k] && kitOf(PROP[o.k]) === k) { if (o.wait) { delete o.wait; if (PROP[o.k].bld) this.faceRoad(o); else this.standAt(o); } this.objs.place(o); } this.objs.propsDirty = this.objs.fields.dirty = this.graphDirty = true; this.selDraw(); this.paintThumbs(); }, () => { this.kitW[k] = false; this.kitX[k] = true; this.paintThumbs(true); this.toast('Модель не загрузилась. Проверь интернет и нажми на неё ещё раз. (' + k + ': ' + kitErr(k).slice(0, 60) + ')'); });
  }
  // точка на полотне моста под пальцем (мост выше земли — луч до неё не доходит)
  deckHit(x, y) {
    const r = this.rayAt(x, y), o = r.origin, d = r.direction; let bt = 1e9, best = null; if (Math.abs(d.y) < 1e-3) return null;
    for (const c of this.roads.CH) { const w2 = (RT[c.t].hwO + 1) ** 2; for (const p of c.p) { if (!p.br) continue; const t = (p.y - o.y) / d.y; if (t <= 0 || t >= bt) continue; const x = o.x + d.x * t, z = o.z + d.z * t; if ((x - p.x) ** 2 + (z - p.z) ** 2 < w2) { bt = t; best = { x, y: p.y, z, t, c }; } } }
    return best;
  }
  pick(x, y) {
    const ray = this.rayAt(x, y), gp = this.ground(x, y), h = this.objs.pick(this.rayAt(x, y), null, this.cam.dist * 0.012, gp);
    if (gp) { const n = this.roads.nearestNode(gp.x, gp.z, this.marksS * 1.6 + 0.6); if (n && (!h || h.t > ray.origin.distanceTo(gp) - 1)) return { node: n.id }; }
    const dk = this.deckHit(x, y); if (dk && (!h || dk.t < h.t - 1) && (!gp || dk.t < ray.origin.distanceTo(gp))) { let b = null, bd = 1e9; for (const e of dk.c.edges) { const A = this.roads.nodes.get(e.a), B = this.roads.nodes.get(e.b), ex = B.x - A.x, ez = B.z - A.z, t = clamp(((dk.x - A.x) * ex + (dk.z - A.z) * ez) / (ex * ex + ez * ez || 1), 0, 1), q = Math.hypot(A.x + ex * t - dk.x, A.z + ez * t - dk.z); if (q < bd) { bd = q; b = e; } } if (b) return { edge: b.id }; }
    if (h && !PROP[h.o.k]?.field) return { obj: h.o.i };
    if (gp) { const q = this.roads.nearestEdge(gp.x, gp.z, 1.5); if (q) return { edge: q.e.id }; }
    return h ? { obj: h.o.i } : null;   // поле — если под пальцем больше ничего
  }
  eraseAt(x, y, p) {
    const h = this.pick(x, y);
    if (h?.obj) { this.push(); this.objs.remove(h.obj); this.changed(); return true; }
    if (h?.edge) { if (this.roads.edges.get(h.edge)?.z) { this.heldMsg(); return false; } this.push(); this.roads.removeEdge(h.edge); this.changed(); return true; }
    if (h?.node) return this.delNode(h.node);
    return false;
  }
  mid() { const P = [...this.pts.values()]; return { mx: P.reduce((a, p) => a + p.x, 0) / P.length, my: P.reduce((a, p) => a + p.y, 0) / P.length }; }
  start2() {
    const [a, b] = [...this.pts.values()], { mx, my } = this.mid();
    this.g = { two: true, d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), tw: 0, mx, my, p: this.ground(mx, my) || this.onPlane(mx, my, 0) };
  }
  // два пальца: сдвиг, приближение и поворот (точка под пальцами остаётся под ними); три пальца: вращение и наклон
  move2() {
    const g = this.g, c = this.cam; if (!g || !g.two || g.idle) return; const { mx, my } = this.mid();
    if (g.three) { if (this.pts.size < 3) return; this.orbit(mx - g.mx, my - g.my); g.mx = mx; g.my = my; return; }
    const [a, b] = [...this.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), da = wrap(ang - g.ang), lim = c.top ? 0.16 : 0.07;
    this.zoomTo(c.dist / (d / Math.max(1, g.d))); g.tw += da;
    if (g.rot) c.yaw = wrap(c.yaw + da); else if (Math.abs(g.tw) > lim) g.rot = true;   // случайный поворот пальцев не крутит карту
    this.applyCam(); this.drag(g, mx, my, g.mx, g.my); g.d = d; g.ang = ang; g.mx = mx; g.my = my;
  }
  zoomAt(x, y, k) { const p = this.ground(x, y); this.zoomTo(this.cam.dist * k); this.applyCam(); if (p) { const q = this.onPlane(x, y, p.y); if (q && Math.hypot(p.x - q.x, p.z - q.z) < this.cam.dist) { this.pan(p.x - q.x, p.z - q.z); this.applyCam(); } } }
  key(e) {
    if (!this.on || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (k === 'delete' || k === 'backspace') { if (this.sel) this.selAct('del'); }
    else if (k.startsWith('arrow')) { e.preventDefault(); this.keys.add(k); }
    else if (k === '2') this.setTop(true); else if (k === '3') this.setTop(false);
    else if (k === 'q') this.selAct('rl'); else if (k === 'e') this.selAct('rr');
    else if (k === 'escape') { this.endChain(); this.select(null); this.panel(); }
    else if (k === 'enter') { this.endChain(); this.panel(); }
  }
  lineShow(L) { const g = this.drawLine.geometry; if (!L) { this.drawLine.visible = false; return; } const pts = []; for (const [x, z] of L) pts.push(x, this.ter.surf(x, z) + 1.2, z); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); this.drawLine.visible = true; }
  endChain() { if (this.chain != null) { this.chain = null; if (this.tunLast) { this.tunChk = this.tunLast; this.tunLast = null; this.roads.dirty = true; } this.roads.prune(); this.marksUpd(); } }
  // ---------- кисти: рельеф, лес, ластик ----------
  brushStart(p) {
    this.brushAt = p; this.g.bp = p; this.g.t = this.g.t0 = performance.now(); this.g.ref = this.ter.hr(p.x, p.z);
    if (this.tool === 'terrain') { this.g.H0 = this.ter.H.slice(); this.g.P0 = this.ter.P.slice(); this.g.box = [NV, NV, -1, -1]; }
    else { this.g.added = 0; this.g.grid = this.natGrid(); }
    this.brushTick = () => this.brushStep();
  }
  brushStep() {
    const g = this.g; if (!g || g.m !== 'brush' || !g.bp) return;
    const now = performance.now(), dt = Math.min(0.06, (now - g.t) / 1000); g.t = now; const p = g.bp, R = this.brushR();
    if (!g.moved && now - g.t0 < 110) return;   // может, это начало жеста двумя пальцами
    if (this.tool === 'terrain') {
      const op = this.terOp, k = { up: 9, down: 9, flat: 6, smooth: 5, water: 25 }[op] ?? 2.2, rect = this.ter.brush(op, p.x, p.z, R, k * dt * (op === 'up' || op === 'down' ? clamp(R / 30, 0.6, 3) : 1), g.ref);
      if (rect) { const b = g.box; b[0] = Math.min(b[0], rect[0]); b[1] = Math.min(b[1], rect[1]); b[2] = Math.max(b[2], rect[2]); b[3] = Math.max(b[3], rect[3]); this.ter.derive(...rect); this.ter.refresh(...rect); }
    } else if (this.tool === 'nature') this.paintForest(p, R, dt);
    else if (this.tool === 'erase') this.eraseAll(g);
  }
  brushEnd(g) {
    this.brushTick = null; if (this.erB()) this.dragging = false;
    if (!g) return;
    if (this.tool === 'terrain' && g.box && g.box[2] >= 0) {
      const [i0, j0, i1, j1] = g.box, w = i1 - i0 + 1, Hb = new Float32Array(w * (j1 - j0 + 1)), Pb = new Uint8Array(w * (j1 - j0 + 1) * 4);
      for (let j = j0; j <= j1; j++) { Hb.set(g.H0.subarray(j * NV + i0, j * NV + i1 + 1), (j - j0) * w); Pb.set(g.P0.subarray((j * NV + i0) * 4, (j * NV + i1 + 1) * 4), (j - j0) * w * 4); }
      this.undoS.push({ ter: [i0, j0, i1, j1], H: Hb, P: Pb }); this.redoS.length = 0; if (this.undoS.length > 50) this.undoS.shift();
      const x0 = GX + i0 * 4, z0 = GZ + j0 * 4, x1 = GX + i1 * 4, z1 = GZ + j1 * 4;
      this.terrainChanged([x0, z0, x1, z1], false);
      // дороги в этом месте — заново по рельефу
      for (const e of this.roads.edges.values()) { const A = this.roads.nodes.get(e.a), B = this.roads.nodes.get(e.b), w2 = RT[e.t].hwO + 60; if (Math.max(A.x, B.x) + w2 > x0 && Math.min(A.x, B.x) - w2 < x1 && Math.max(A.z, B.z) + w2 > z0 && Math.min(A.z, B.z) - w2 < z1) { this.roads.dirty = true; break; } }
      this.changed();
    } else if (g.pushed) this.changed();
  }
  // рельеф поменялся в прямоугольнике (м): обновить землю (если нужно) и поставить заново всё, что на нём стоит
  terrainChanged(rect, derive) {
    const [x0, z0, x1, z1] = rect;
    if (derive) { const i0 = clamp(Math.floor((x0 - GX) / 4), 0, NV - 1), j0 = clamp(Math.floor((z0 - GZ) / 4), 0, NV - 1), i1 = clamp(Math.ceil((x1 - GX) / 4), 0, NV - 1), j1 = clamp(Math.ceil((z1 - GZ) / 4), 0, NV - 1); this.ter.derive(i0, j0, i1, j1); this.ter.refresh(i0, j0, i1, j1); }
    for (const o of this.objs.list.values()) { const R = BLD[o.k] || PROP[o.k] ? Math.hypot(...dims(o)) : 2; if (o.x + R < x0 || o.x - R > x1 || o.z + R < z0 || o.z - R > z1) continue; const y = o.y, fd = o.fd; this.objs.place(o); if (Math.abs(o.y - y) > 0.01 || o.fd !== fd || BLD[o.k]?.terrain) this.objs.touch(o); if (PROP[o.k]?.field) this.objs.fields.mark(o.i); }
    this.objs.treesDirty = true; this.selDraw(); this.marksUpd();
  }
  natGrid() { const G = new Map(); for (const o of this.objs.list.values()) if (isN(o.k)) { const k = Math.floor(o.x / 8) + ':' + Math.floor(o.z / 8); let L = G.get(k); if (!L) G.set(k, L = []); L.push(o); } return G; }
  freeAt(G, x, z, gap) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = G.get((Math.floor(x / 8) + a) + ':' + (Math.floor(z / 8) + b)); if (L) for (const o of L) if (Math.hypot(o.x - x, o.z - z) < gap * (o.k === 'bush' ? 0.6 : 1)) return false; } return true; }
  blocked(x, z, pad) {
    if (!inMap(x, z, 8) || this.ter.h(x, z) < 0.5) return true;
    const q = this.roads.nearestEdge(x, z, 60); if (q && q.d + RT[q.e.t].hwC < RT[q.e.t].hwO + pad) return true;
    for (const o of this.objs.list.values()) { if (!isB(o.k) && !PROP[o.k]?.pad && !PROP[o.k]?.field) continue; const [hw, hd] = dims(o), dx = x - o.x, dz = z - o.z; if (Math.abs(dx) > hw + hd + 10 && Math.abs(dz) > hw + hd + 10) continue; const c = Math.cos(o.r), s = Math.sin(o.r), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < hw + pad && Math.abs(lz) < hd + pad) return true; }
    return false;
  }
  paintForest(p, R, dt) {
    const F = FOREST[this.natItem], g = this.g, n = Math.ceil(R * R / (F.gap * F.gap) * dt * 1.6) + 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (!this.freeAt(g.grid, x, z, F.gap) || this.blocked(x, z, 2.5)) continue;
      let u = Math.random(), k = F.mix[0][0]; for (const [kk, w] of F.mix) { if (u < w) { k = kk; break; } u -= w; }
      const N = NAT[k], o = { i: this.oid++, k, x, z, r: Math.random() * 6.283, s: 0, w: 0, d: 0, f: 0, sc: lerp(N.sc[0], N.sc[1], 0.25 + Math.random() * 0.5), v: Math.random() * 6 | 0 };
      if (k === 'rock') o.sc = lerp(0.8, 2.6, Math.random());
      if (!g.pushed) { this.push(); g.pushed = true; }
      this.objs.add(o); const key = Math.floor(x / 8) + ':' + Math.floor(z / 8); let L = g.grid.get(key); if (!L) g.grid.set(key, L = []); L.push(o); g.added++;
    }
  }
// ---------- кисть «удалить» ----------
  erB() { return this.tool === 'erase' && this.erM !== 'one'; }
  // точка под пальцем: полотно моста или земля
  under(x, y) {
    const g = this.ground(x, y), k = this.erM === 'nat' ? null : this.deckHit(x, y), ray = this.rayAt(x, y), h = this.objs.pick(ray, this.erM === 'nat' ? o => isN(o.k) : null), tg = g ? ray.origin.distanceTo(g) : 1e9;
    if (h && h.t < tg && (!k || h.t < k.t)) { const q = ray.direction, c = h.o, d = dims(c), r = isN(c.k) ? 0 : Math.min(...d); let X = ray.origin.x + q.x * h.t, Z = ray.origin.z + q.z * h.t; if (r < this.brushR()) { X = c.x; Z = c.z; } return { x: X, y: c.y, z: Z }; }   // дом или дерево под пальцем
    return k && (!g || k.y > g.y + 1) ? { x: k.x, y: k.y, z: k.z, deck: true } : g;
  }
  // кисть видна сразу, как выбрали «Удалить»: в середине экрана
  erShow() { if (this.tool === 'erase') this.brushAt = this.erB() ? this.under(innerWidth / 2, innerHeight / 2) : null; else if (!this.g) this.brushAt = null; }
  // стереть всё от прошлого места кисти до нынешнего (быстрое движение не оставляет пропусков)
  eraseAll(g) {
    const p = g.bp, q = g.ep || p, R = this.brushR(), n = Math.min(40, Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / (R * 0.7)))); if (g.ep && g.ep.x === p.x && g.ep.z === p.z) return; g.ep = p; this.dragging = true;
    const all = this.erM === 'all', before = () => { if (!g.pushed) { this.push(); g.pushed = true; } };
    for (let i = 1; i <= n; i++) { const x = lerp(q.x, p.x, i / n), z = lerp(q.z, p.z, i / n);
      for (const o of [...this.objs.list.values()]) { const nat = isN(o.k); if (!all && !nat) continue; let d = Math.hypot(o.x - x, o.z - z); if (d > R + 200) continue;
        if (!nat && d >= R) { const [hw, hd] = dims(o), c = Math.cos(o.r), s = Math.sin(o.r), dx = x - o.x, dz = z - o.z; d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - hw), Math.max(0, Math.abs(dx * s + dz * c) - hd)); }
        if (d < R) { before(); this.objs.remove(o.i); } }
      if (all) this.roads.eraseCircle(x, z, R, before); }
  }
  // красный круг кисти: лежит на земле, виден поверх дорог и домов
  erRing() {
    const p = this.erB() && this.brushAt, N = 72; let M = this.erMesh; if (!p) { if (M) M.visible = false; return; }
    if (!M) { const mk = (op) => new THREE.MeshBasicMaterial({ color: 0xff4a38, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), I = [], J = []; for (let i = 0; i < N; i++) { const j = (i + 1) % N; I.push(i, j, N + i, j, N + j, N + i); J.push(i, j, 2 * N); }
      const at = new THREE.BufferAttribute(new Float32Array((2 * N + 1) * 3), 3), a = new THREE.BufferGeometry(), b = new THREE.BufferGeometry(); a.setAttribute('position', at); a.setIndex(I); b.setAttribute('position', at); b.setIndex(J);
      M = this.erMesh = new THREE.Group(); M.add(new THREE.Mesh(b, mk(0.2)), new THREE.Mesh(a, mk(0.95))); for (const m of M.children) { m.frustumCulled = false; m.renderOrder = 50; } this.marks.parent.add(M); }
    M.visible = true; const R = this.brushR(), w = clamp(this.cam.dist * 0.005, 0.15, R * 0.3), A = M.children[0].geometry.attributes.position, y = (x, z) => p.deck ? p.y + 0.3 : Math.max(0, this.ter.h(x, z)) + 0.3;
    for (let i = 0; i < N; i++) { const c = Math.cos(i / N * 2 * Math.PI), s = Math.sin(i / N * 2 * Math.PI), h = y(p.x + c * R, p.z + s * R); A.setXYZ(i, p.x + c * (R - w), h, p.z + s * (R - w)); A.setXYZ(N + i, p.x + c * R, h, p.z + s * R); } A.setXYZ(2 * N, p.x, y(p.x, p.z), p.z); A.needsUpdate = true;
  }

  // ---------- отмена и повтор ----------
  // снимок для отмены: объекты — плотным массивом чисел (лес из тысяч деревьев не съедает память)
  state() { const L = [...this.objs.list.values()], A = new Float32Array(L.length * 11);
    L.forEach((o, n) => { const q = n * 11; A[q] = o.i; A[q + 1] = KI[o.k]; A[q + 2] = o.x; A[q + 3] = o.z; A[q + 4] = o.r; A[q + 5] = o.s; A[q + 6] = o.w; A[q + 7] = o.d; A[q + 8] = o.f; A[q + 9] = o.sc; A[q + 10] = o.v || 0; });
    return { objs: A, txt: L.filter(o => o.t != null).map(o => [o.i, o.t]), roads: this.roads.pack() }; }
  push() { this.undoS.push(this.state()); if (this.undoS.length > 50) this.undoS.shift(); this.redoS.length = 0; }
  restore(s) {
    this.objs.clear(true); const A = s.objs, X = new Map(s.txt);
    for (let q = 0; q < A.length; q += 11) { const o = { i: A[q], k: KINDS[A[q + 1]], x: A[q + 2], z: A[q + 3], r: A[q + 4], s: A[q + 5], w: A[q + 6], d: A[q + 7], f: A[q + 8], sc: A[q + 9], v: A[q + 10] }; if (X.has(o.i)) o.t = X.get(o.i); this.objs.add(o); this.oid = Math.max(this.oid, o.i + 1); }
    this.roads.unpack(s.roads); this.roads.dirty = true; this.select(null); this.marksUpd();
  }
  terSwap(e) {
    const [i0, j0, i1, j1] = e.ter, w = i1 - i0 + 1, H = new Float32Array(e.H.length), P = new Uint8Array(e.P.length), T = this.ter;
    for (let j = j0; j <= j1; j++) { H.set(T.H.subarray(j * NV + i0, j * NV + i1 + 1), (j - j0) * w); P.set(T.P.subarray((j * NV + i0) * 4, (j * NV + i1 + 1) * 4), (j - j0) * w * 4);
      T.H.set(e.H.subarray((j - j0) * w, (j - j0 + 1) * w), j * NV + i0); T.P.set(e.P.subarray((j - j0) * w * 4, (j - j0 + 1) * w * 4), (j * NV + i0) * 4); }
    T.derive(i0, j0, i1, j1); T.refresh(i0, j0, i1, j1); this.roads.dirty = true;
    this.terrainChanged([GX + i0 * 4, GZ + j0 * 4, GX + i1 * 4, GZ + j1 * 4], false);
    return { ter: e.ter, H, P };
  }
  undo() { const e = this.undoS.pop(); if (!e) { this.toast('Отменять нечего'); return; } if (e.ter) this.redoS.push(this.terSwap(e)); else { this.redoS.push(this.state()); this.restore(e); } this.changed(); }
  redo() { const e = this.redoS.pop(); if (!e) return; if (e.ter) this.undoS.push(this.terSwap(e)); else { this.undoS.push(this.state()); this.restore(e); } this.changed(); }
  changed() {
    this.dirtyT = performance.now(); this.saved = false;
    let b = 0, n = 0, p = 0; for (const o of this.objs.list.values()) if (isB(o.k)) b++; else if (isN(o.k)) n++; else p++;
    this.$('.me-stat').textContent = ` · дорог ${this.roads.edges.size} · зданий ${b} · предметов ${p} · деревьев и камней ${n}`;
  }
  // ---------- миниатюры моделей (рисуются в общем холсте и копируются в кнопки) ----------
  thumbs(only) {
    const rd = this.renderer, pr = rd.getPixelRatio(), W = 112, H = 84, cv = rd.domElement, out = this.th || (this.th = {});
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 2000), sun = new THREE.DirectionalLight(0xfff2e0, 3.2), hemi = new THREE.HemisphereLight(0xcfe2f5, 0x7a6a50, 1.3);
    sun.position.set(-0.6, 1, 0.9); sc.add(sun, hemi); sc.environment = this.scene.environment || null;
    const exp = rd.toneMappingExposure, vp = rd.getViewport(new THREE.Vector4()), sci = rd.getScissor(new THREE.Vector4()), sct = rd.getScissorTest(), cc = rd.getClearColor(new THREE.Color()), ca = rd.getClearAlpha(), rt0 = rd.getRenderTarget(); rd.toneMappingExposure = 1;
    const shoot = (key, objs, box) => {
      if (PROP[key]?.pad) box.min.y = Math.max(box.min.y, -0.6);   // подушка под площадкой уходит в землю — в кадр не нужна
      { const w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.3); if (PROP[key] && !PROP[key].bld && box.max.y - box.min.y > w * 3) box.min.y = box.max.y - w * 2.6; }   // тонкое и высокое — крупно верхнюю часть
      for (const m of objs) sc.add(m);
      const c = box.getCenter(V), s = box.getSize(V2), R = Math.max(s.x, s.y * 1.25, s.z) * 0.5;
      const d = R / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05; cam.position.set(c.x + d * 0.62, c.y + d * 0.42, c.z + d * 0.66); cam.lookAt(c.x, c.y - s.y * 0.04, c.z); cam.near = d * 0.05; cam.far = d * 4; cam.updateProjectionMatrix();
      rd.setRenderTarget(null); rd.setViewport(0, 0, W, H); rd.setScissor(0, 0, W, H); rd.setScissorTest(true); rd.setClearColor(0x232a33, 1); const at = new Map(); for (const o of objs) if (o.material.alphaTest > 0) { at.set(o.material, o.material.alphaTest); o.material.alphaTest = 0.12; }   // в мелкой картинке хвоя и листья не пропадают
      rd.clear(); rd.render(sc, cam); for (const [m, v] of at) m.alphaTest = v;
      const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; c2.getContext('2d').drawImage(cv, 0, cv.height - H * pr, W * pr, H * pr, 0, 0, W, H); out[key] = c2;
      for (const m of objs) sc.remove(m);
    };
    try {
      if (only) for (const k of only) if (PROP[k]) try { const D = PROP[k], K = this.objs.props.get({ k, v: v0(D), w: D.w ? D.w[2] : 0 }); const Z = D.live?.[0] === 'roam' && !D.reach ? K?.parts.map(p => p[1].userData.roam).filter(Boolean) : [], R = (Z || []).map(v => v.x); for (const v of Z || []) v.x = 0;   // уткам для портрета — стоять на месте
        if (K) shoot(k, [...K.parts, ...(D.lot ? still(D.lot) : [])].map(([g, m]) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; return q; }), K.box.clone()); (Z || []).forEach((v, i) => { v.x = R[i]; }); } catch (e) { console.warn('thumbs', k, e); }
      if (!only) for (const k of Object.keys(BLD)) { const B = BLD[k], o = { k, x: 0, z: 0, y: 0, r: 0, s: 7, w: B.w ? B.w[2] : 0, d: B.d ? B.d[2] : 0, f: B.f ? Math.min(B.f[2], 8) : 0, fd: 0.5 }; const saveFlat = this.ter;
        if (B.terrain) { this.ter = { h: () => 0 }; }
        const G = this.objs.geom(o); this.ter = saveFlat; shoot(k, G.parts.map(p => new THREE.Mesh(p.geo, p.mat)), G.box.clone()); if (B.terrain) { this.objs.cache.delete(G.key); for (const p of G.parts) p.geo.dispose(); } }
      const TK = this.objs.trees.K;
      for (const [k, N] of Object.entries(NAT)) { if (only && !only.includes(k)) continue; const kind = TK[N.kinds[k === 'pine' ? 1 : 0]]; if (!kind) continue; const s = kind.rk ? N.sc[2] / kind.rk.size.y : N.sc[2], ms = [];
        for (const [g, m] of kind.tiers[0][0]) { const me = new THREE.Mesh(g, m); me.scale.set(kind.cyp ? s * 0.9 : s, s, kind.cyp ? s * 0.9 : s); ms.push(me); }
        const box = kind.box.clone(); box.min.multiplyScalar(s); box.max.multiplyScalar(s); shoot(k, ms, box); }
    } catch (e) { console.warn('thumbs', e); }
    rd.setRenderTarget(rt0); rd.setViewport(vp); rd.setScissor(sci); rd.setScissorTest(sct); rd.setClearColor(cc, ca); rd.toneMappingExposure = exp;
    this.paintThumbs();
  }
  // картинки предметов рисуются по мере надобности: знаки — сразу с холста, модели — по две за кадр
  paintThumbs(fail) {
    if (!this.th) return; this.thQ.length = 0; const far = [];
    for (const c of this.root.querySelectorAll('canvas[data-th]')) { const k = c.dataset.th, D = PROP[k] || NAT[k], g = c.getContext('2d'); let t = this.th[k];
      if (!t && D?.sign) { t = this.th[k] = document.createElement('canvas'); t.width = 112; t.height = 84; signIcon(k, t.getContext('2d'), 112, 84); }
      if (t) { g.clearRect(0, 0, 112, 84); g.drawImage(t, 0, 0); continue; } if (!D) continue;
      const q = kitOf(D), bad = this.thBad?.has(k);
      if (!bad) { if (kitReady(D)) { const b = c.getBoundingClientRect(); (b.right > 0 && b.left < innerWidth ? this.thQ : far).push(k); } else if (!fail) this.needKit(q); }   // сначала те, что видно на экране
      g.clearRect(0, 0, 112, 84); g.textAlign = 'center'; g.fillStyle = '#9fb0bf'; g.font = '600 13px sans-serif'; g.fillText(bad || this.kitX?.[q] ? '↻ ещё раз' : 'загрузка…', 56, 46); }
    this.thQ.push(...far);
  }
  thumbStep() { const L = this.thQ.splice(0, 2), rest = this.thQ.slice(); this.thumbs(L); for (const k of L) if (!this.th[k]) (this.thBad || (this.thBad = new Set())).add(k); this.thQ = rest; }

  // ---------- макет: сохранение, файл, код, отправка ----------
  stats() {
    const cnt = {}; for (const o of this.objs.list.values()) cnt[o.k] = (cnt[o.k] || 0) + 1;
    const rl = {}; for (const e of this.roads.edges.values()) { const A = this.roads.nodes.get(e.a), B = this.roads.nodes.get(e.b); rl[e.t] = Math.round((rl[e.t] || 0) + Math.hypot(B.x - A.x, B.z - A.z)); }
    let hi = -1e9, lo = 1e9, wat = 0; for (let k = 0; k < N2; k += 7) { const h = this.ter.H[k]; hi = Math.max(hi, h); lo = Math.min(lo, h); if (h < 0) wat++; }
    const lights = [...this.roads.nodes.values()].filter(n => n.tl).length;
    return { objects: cnt, roadsM: rl, junctionsWithLights: lights, maxHeight: Math.round(hi), minHeight: Math.round(lo), waterShare: +(wat / (N2 / 7)).toFixed(3) };
  }
  async serialize() {
    const T = this.ter, H = T.packH(), D = new Int16Array(N2);
    for (let j = 0; j < NV; j++) { let prev = 0; for (let i = 0; i < NV; i++) { const k = j * NV + i; D[k] = H[k] - prev; prev = H[k]; } }   // разности по строкам — сжимаются лучше
    const objs = [...this.objs.list.values()].filter(o => !o.tmp).map(o => [o.i, o.k, Math.round(o.x * 10) / 10, Math.round(o.z * 10) / 10, Math.round(o.r * 1000) / 1000, o.s, o.w, o.d, o.f, Math.round(o.sc * 100) / 100, o.v || 0, ...(o.t != null ? [o.t] : [])]);
    return { v: 2, app: APP2, name: this.name, saved: new Date().toISOString(), map: { size: (NV - 1) * 4, grid: 4, n: NV, x0: GX, z0: GZ, water: 0, heightUnit: 0.1, h: 'deflate-raw int16, row deltas', p: 'deflate-raw uint8 x4: rock, grassrock, dry, sand' },
      legend: { objs: '[id, kind, x, z, rotY, seed, w, d, floors, scale, variant, text?]; fields (kinds a_*): w, d — full size in units of 4 m', nodes: '[id, x, z, trafficLight]', edges: '[id, nodeA, nodeB, type, lamps, tunnel?, bridgeStyle? (1 beam, 2 arch, 3 suspension, 4 cable-stayed, 5 truss, 6 stone viaduct), bridgeHeight?]', kinds: Object.fromEntries([...Object.entries(BLD).map(([k, b]) => [k, b.name]), ...Object.entries(NAT).map(([k, b]) => [k, b.name]), ...Object.entries(PROP).map(([k, b]) => [k, b.n]), ...Object.entries(RT).map(([k, b]) => [k, b.name])]) },
      stats: this.stats(), cam: [Math.round(this.cam.x), Math.round(this.cam.z), Math.round(this.cam.dist), +this.cam.yaw.toFixed(2), +this.cam.pitch.toFixed(2), this.cam.top ? 1 : 0, +this.cam.p3.toFixed(2)],
      lights: 1, oaks: 2, farm: 1, resort: 2, street: 1, park: 1, signs: 3, gas: 2, look: 1, ...(this.hasTc ? { tc: 1, mir: 2, ...(this.hasPf ? { pf: 1 } : {}), ...(this.hasDu ? { du: 1 } : {}), ...(this.hasAm ? { am: 1 } : {}) } : {}), ...this.roads.pack(), objs, h: await pack(new Uint8Array(D.buffer)), p: await pack(T.P) };
  }
  async apply(d) {
    if (!isMap(d)) throw new Error('не тот файл');
    this.loading = true; try {
      const [q, g] = await this.norm(d); this.tc?.dispose(); this.tc = null; this.hasTc = this.slot === 'city' && !!q.tc; this.hasPf = this.hasTc && !!q.pf; this.hasDu = this.hasTc && !!q.du; this.hasAm = this.hasTc && !!q.am; if (this.hasTc) this.tc = new District(this, (await this.tash()).tc); if (this.hasPf) this.tc.subs.push(new Pf(this, await this.pfd())); if (this.hasDu) this.tc.subs.push(new Du(this, await this.dud())); if (this.hasAm) this.tc.subs.push(new Am(this, await this.amd()));
      await this.apply0(q, g); if (!!q.tc !== !!d.tc || !!q.mir !== !!d.mir || !!q.pf !== !!d.pf || !!q.du !== !!d.du || !!q.am !== !!d.am) this.tcN = d.tc ? 2 : 1; if (this.hasTc) { await this.tc.build(); this.zoneSigns(); } return q;
    } finally { this.loading = false; this.graphDirty = true; }
  }
  // данные района Ташкент-Сити: одни и те же для отдельной карты и для города
  tash() { return this.tj ||= (async () => { for (let k = 0; ; k++) try { const [a, b] = await Promise.all([bundled('tashkent'), bundled('mirabad')]); return merge(JSON.parse(a), JSON.parse(b)); } catch (e) { if (k > 1) { this.tj = null; e.net = true; throw e; } await new Promise(r => setTimeout(r, 800)); } })(); }
  // город из прежнего файла: на месте мини-города встаёт Ташкент-Сити, город переезжает на большую карту. Совсем старый файл сначала доводится до последней версии
  // знаки в районах
  zoneSigns() { try { const T = this.tc, zone = c => { if (c.z || c.t === 'dbl' || c.t === 'amr') return true; const p = c.p[c.p.length >> 1], s = T.sub(p.x, p.z); return !!s && s.id !== 'pf'; }; signsUp(this, { PROP, NAT, BLD, kitReady, kitOf, dims }, zone); const add = o => { if (PROP[o.k] && !kitReady(PROP[o.k])) this.needKit(kitOf(PROP[o.k])); this.objs.add({ i: this.oid++, tmp: 1, ...o }); }; for (const s of T.subs) s.extra?.(add); } catch (e) { console.warn('знаки', e); } }
  async norm(d) { let [q, g] = await this.norm1(d); if (this.slot !== 'city' || !q.tc) return [q, g]; if (!q.pf) [q, g] = pfUp(q, g || await land(q), await this.pfd()); if (!q.du) [q, g] = duUp(q, g || await land(q), await this.dud()); if (!q.am) [q, g] = amUp(q, g || await land(q), await this.amd()); return [q, g]; }   // на месте двух островов встаёт Портофино, на северо-востоке — Дубай
  pfd() { return this.pj ||= (async () => { for (let k = 0; ; k++) try { return await pfOpen(JSON.parse(await bundled('portofino'))); } catch (e) { if (k > 1) { this.pj = null; e.net = true; throw e; } await new Promise(r => setTimeout(r, 800)); } })(); }
  dud() { return this.dj ||= (async () => { for (let k = 0; ; k++) try { return await duOpen(JSON.parse(await bundled('dubai'))); } catch (e) { if (k > 1) { this.dj = null; e.net = true; throw e; } await new Promise(r => setTimeout(r, 800)); } })(); }
  amd() { return this.aj ||= (async () => { for (let k = 0; ; k++) try { return await amOpen(JSON.parse(await bundled('amirsoy'))); } catch (e) { if (k > 1) { this.aj = null; e.net = true; throw e; } await new Promise(r => setTimeout(r, 800)); } })(); }
  async norm1(d) {
    const [q, g] = await this.norm0(d); if (this.slot !== 'city' || !q.tc) return [q, g]; const l = g || await land(q); let b = bendUp(q, l), back = false;
    if (!b && isSouth(q)) { const [r, h] = await this.norm0(JSON.parse(await bundled())), one = bendUp(r, h || await land(r)), two = one && bendSouth(...one); b = two && bendBack(q, l, [one, two]); back = !!b; }   // поворот у вантового моста возвращается прежним
    if (!b) return [q, g]; this.upN = back ? 2 : 1; return b;
  }
  async norm0(d) {
    if (this.slot === 'city' && d.tc && !d.mir) return mirUp(d, await land(d), await this.tash());   // рядом с Ташкент-Сити строится Mirabad Avenue
    if (this.slot !== 'city' || d.app !== APP1 || !hasMini(d)) return [d, null]; const t = await this.tash();
    if (!(d.lights && d.oaks > 1 && d.farm && d.resort > 1 && d.street && d.park && d.signs > 2 && d.gas > 1)) { this.tc?.dispose(); this.tc = null; this.hasTc = false; await this.apply0(d); this.litN = this.oakN = this.farmN = this.resN = this.strN = this.medN = this.parkN = this.sgnN = this.chvN = this.azsN = 0; d = await this.serialize(); }
    return mirUp(...tcUp(d, await land(d), t), t);
  }
  async apply0(d, g) {
    const T = this.ter, { H, P } = g || await land(d); T.unpackH(H); T.P.set(P);
    this.roads.unpack(d); this.litN = d.lights ? 0 : this.roads.lightsAll(); this.roads.corr = new Map(); T.corr = [];
    this.objs.clear(); this.objs.fields.reset(); this.oid = 1;
    for (const [i, k, x, z, r, s, w, dd, f, sc, v, t] of d.objs || []) { if (!BLD[k] && !NAT[k] && !PROP[k] || k === 'c_bike1' && COURT.has(x + ':' + z)) continue; { const D = PROP[k] || NAT[k]; if (D && !kitReady(D)) this.needKit(kitOf(D)); } this.objs.add({ i, k, x, z, r, s, w, d: dd, f, sc, v, ...(t != null ? { t } : {}) }); this.oid = Math.max(this.oid, i + 1); }
    this.roads.dirty = true; this.roads.rebuild(); T.rebuildAll(); this.roads.after();
    for (const o of this.objs.list.values()) this.objs.place(o); this.objs.touchAll();
    this.name = d.name || this.name; if (d.cam) { const c = this.cam; [c.x, c.z, c.dist, c.yaw, c.pitch] = d.cam; c.top = !!d.cam[5]; c.k = c.top ? 1 : 0; c.p3 = d.cam[6] ?? 0.78; if (c.top) c.pitch = TOP; c.y = Math.max(0, T.h(c.x, c.z)); this.anim = null; this.viewBtn(); }
    this.undoS.length = 0; this.redoS.length = 0; this.select(null); this.marksUpd(); this.changed(); this.saved = true; this.dirtyT = 0;
    this.oakN = d.oaks > 1 ? 0 : d.oaks ? this.medianSwap() : this.medianOaks(); this.farmN = d.farm ? 0 : farmUp(this, { PROP, NAT, kitReady, kitOf, dims });
    const K = { PROP, NAT, BLD, kitReady, kitOf, dims }; this.resN = d.resort === 1 ? resortDown(this, K) : 0; if (this.resN && this.roads.dirty) { const r = this.roads.rebuild(); if (r) this.terrainChanged(r, true); this.roads.after(); } const gas = !(d.gas > 1) && this.slot === 'city'; if (!d.street || !d.park || !d.signs || gas) await this.sizes();
    this.strN = d.street ? 0 : streetUp(this, K); this.medN = d.park ? 0 : this.medianOaks(true); this.parkN = d.park ? 0 : parkUp(this, K); this.sgnN = d.signs ? 0 : signsUp(this, K); this.chvN = d.signs && d.signs < 3 && this.slot === 'city' ? this.noChev() : 0; this.azsN = gas ? azsUp(this, K, d.gas) : 0;
    if (this.slot === 'city' && this.hasTc && !d.look) this.lookN = lookUp(this, K);   // смотровая на вершине серпантина
    if (this.hasTc && !(d.mir > 1) && this.medianOaks(true, [-680, 60, 480])) this.upN = 1;   // липы между полосами у подъездов к Mirabad Avenue
  }
  // размеры домов известны только по загруженной модели: прежде чем что-то пристраивать рядом, ждём их (не дольше полуминуты)
  async sizes() { const S = new Set(); for (const o of this.objs.list.values()) { const P = PROP[o.k]; if (P?.bld && !kitReady(P)) S.add(kitOf(P)); } if (!S.size) return; for (const k of S) this.needKit(k); const t = performance.now(), wait = () => [...S].some(k => !this.kitX?.[k] && !MODELS.has(k)); while (wait() && performance.now() - t < 30000) await new Promise(r => setTimeout(r, 60)); }
  // какое дерево посадить на газоне между полосами: среди песка — высокая пальма, в зелёных кварталах — липа (крона выше машин)
  alley(x, z, dx, dz, w) { const T = this.ter; let n = 0, s = 0; for (const a of [-14, 0, 14]) for (const b of [-w - 9, -w - 4, w + 4, w + 9]) { const i = Math.round((x + dx * a - dz * b - GX) / 4), j = Math.round((z + dz * a + dx * b - GZ) / 4); if (i < 0 || j < 0 || i >= NV || j >= NV) continue; n++; if (T.P[(j * NV + i) * 4 + 3] > 120) s++; } return n && s / n > 0.34 ? 'palmhi' : 'linden'; }
  // щиты со стрелками на поворотах игра больше не ставит; те, что она успела расставить по городу, убираются
  noChev() { const L = [...this.objs.list.values()].filter(o => o.k === 'p_chev'); for (const o of L) this.objs.remove(o.i); if (L.length) this.changed(); return L.length; }
  // карта, где игра уже посадила дубы: они заменяются на месте, посаженное руками остаётся
  medianSwap() {
    const S = []; for (const c of this.roads.CH) { const R = RT[c.t]; if (R.city && R.med > 0) for (let i = 0; i + 1 < c.p.length; i++) S.push([c.p[i], c.p[i + 1], R]); } const L = [];
    for (const o of this.objs.list.values()) { if (o.k !== 'oak' || o.sc < 0.9 || (o.v | 0) > 1) continue; for (const [a, b, R] of S) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / l; if (t < -1 || t > l + 1 || Math.abs((o.x - a.x) * -dz + (o.z - a.z) * dx) / l > 0.4) continue; L.push([o, this.alley(o.x, o.z, dx / l, dz / l, R.hwO)]); break; } }
    if (!L.length) return 0; this.push(); for (const [o, k] of L) { this.objs.remove(o.i); this.objs.add({ ...o, k, sc: 0.95 + (o.sc - 0.92) }); if (!kitReady(NAT[k])) this.needKit(kitOf(NAT[k])); } this.changed(); return L.length;
  }
  // деревья на газоне посреди проспектов — один раз для карты; где уже растут деревья или кусты, места остаются как есть (можно отменить кнопкой «назад»)
  medianOaks(fresh, at) {
    const near = new Map(), key = (x, z) => Math.round(x / 8) + ':' + Math.round(z / 8), put = (x, z, r) => { const k = key(x, z); let L = near.get(k); if (!L) near.set(k, L = []); L.push([x, z, r]); }, busy = (x, z) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const [p, q, r] of near.get(key(x + a * 8, z + b * 8)) || []) if ((p - x) ** 2 + (q - z) ** 2 < r * r) return true; return false; };
    for (const o of this.objs.list.values()) if (NAT[o.k]) put(o.x, o.z, 7); else if (PROP[o.k] && !PROP[o.k].field) put(o.x, o.z, 3);
    const add = [], CH = this.roads.CH; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const c of CH) { const R = RT[c.t], p = c.p; if (c.z || !R.city || !(R.med > 0) || p.length < 2 || at && !p.some(q => (q.x - at[0]) ** 2 + (q.z - at[1]) ** 2 < at[2] ** 2)) continue; const len = p[p.length - 1].s, m = at ? 5 : 13, a = this.roads.isJ(c.na) ? m : 5, b = len - (this.roads.isJ(c.nb) ? m : 5); if (b < a) continue; const n = Math.max(1, Math.round((b - a) / (at ? 8 : 12))), a0 = add.length; let i = 0;
      for (let k = 0; k <= n; k++) { const s = a + (b - a) * k / n; while (i + 2 < p.length && p[i + 1].s < s) i++; const A = p[i], B = p[i + 1]; if (A.tu || B.tu || A.br || B.br) continue; const f = clamp((s - A.s) / (B.s - A.s || 1), 0, 1), x = lerp(A.x, B.x, f), z = lerp(A.z, B.z, f), y = lerp(A.y, B.y, f);
        if (busy(x, z) || CH.some(q => q !== c && q.p.some(t => Math.abs(t.y - y) > 2.5 && (t.x - x) ** 2 + (t.z - z) ** 2 < 260))) continue;   // под мостом и на мосту не сажаем
        { const l = Math.hypot(B.x - A.x, B.z - A.z) || 1; add.push([x, z, fresh ? 'linden' : this.alley(x, z, (B.x - A.x) / l, (B.z - A.z) / l, R.hwO)]); } put(x, z, 7); }
      if (fresh && add.length - a0 < n * (at ? 0.2 : 0.55)) add.length = a0; }   // fresh — только новые дороги, где деревьев ещё нет
    if (!add.length) return 0; this.push(); for (const k of new Set(add.map(a => a[2]))) if (!kitReady(NAT[k])) this.needKit(kitOf(NAT[k]));
    for (const [x, z, k] of add) this.objs.add({ i: this.oid++, k, x, z, r: rnd() * 6.283, s: 0, w: 0, d: 0, f: 0, sc: 0.92 + rnd() * 0.14, v: rnd() < 0.5 ? 0 : 1 });
    this.changed(); return add.length;
  }
  // автосохранение: в хранилище браузера (последняя карта и прошлые версии) и, если влезает, ещё и в localStorage
  async saveLocal(keep) {
    if (this.loading || this.locked || !this.slot) return; const d = await this.serialize(), s = this.last = JSON.stringify(d); let a = false, b = false;
    try { localStorage.setItem(KEYS[this.slot], s); a = true; } catch (e) { console.warn('save', e); }
    b = await this.vault.save(s, { name: this.name, n: this.objs.list.size, r: this.roads.edges.size }, keep);
    if (this.author) this.share.queue(s); if (a || b) this.saved = true; else if (!this.saveWarned) { this.saveWarned = true; this.toast('Автосохранение не влезло в память браузера — скачай файл макета (кнопка «Макет»)'); }
  }
  // при запуске: самая свежая из копий на устройстве; если их нет — копия из облака страницы; если и её нет — город из игры
  async loadLocal() {
    if (this.locked) { try { let s = null; try { s = await this.share.pull(); } catch (e) { console.warn('share', e.message); } s ||= this.share.text; try { if (!s) throw 0; this.shown = await this.apply(JSON.parse(s)); } catch (e) { this.shown = await this.apply(JSON.parse(await bundled())); } } catch (e) { console.warn('load', e); this.toast('Город не загрузился — проверь интернет'); this.slot = null; } this.tcN = this.parkN = this.medN = this.sgnN = this.resN = this.strN = this.farmN = this.oakN = this.litN = 0; this.saved = true; this.dirtyT = 0; return; }
    let s = null; try { s = localStorage.getItem(KEYS[this.slot]); } catch (e) {}
    const L = []; if (s) try { L.push(JSON.parse(s)); } catch (e) {}
    const v = await this.vault.last(); if (v) try { L.push(JSON.parse(v)); } catch (e) {}
    L.sort((a, b) => (a.saved < b.saved ? 1 : -1));
    // город правили на другом устройстве автора позже, чем здесь: здешний уходит в «Сохранённые версии», открывается свежий
    if (this.author && this.share.token) try { const q = await this.share.pull(), d = q && JSON.parse(q), c = L[0]; if (d && (!c || d.saved > c.saved && core(q) !== core(JSON.stringify(c)))) { if (c) await this.vault.save(JSON.stringify(c), { name: c.name, n: c.objs.length, r: c.edges.length }, true); L.unshift(d); if (c) setTimeout(() => this.toast('Открыт свежий город с другого твоего устройства'), 1500); } } catch (e) { console.warn('share', e.message); }
    // нет связи — район не загрузить: карту не трогаем и ничего не сохраняем, следующее открытие попробует снова
    const net = e => { if (!e.net) return false; this.toast('Город не загрузился — проверь интернет'); this.slot = null; this.saved = true; this.dirtyT = 0; return true; };
    for (const d of L) try { const q = await this.apply(d); if (q !== d) await new Vault('sm-before-tc').save(JSON.stringify(d), { name: d.name, n: d.objs.length, r: d.edges.length }, true); this.lit(); if (this.author && q === d) this.share.queue(JSON.stringify(d)); return; } catch (e) { console.warn('load', e); if (net(e)) return; }
    if (this.slot === 'own') {   // первая своя карта: ровная земля; то, что гость раньше поменял в городе, лежит в «Сохранённых версиях»
      const old = await new Vault(DBS.city).last(); if (old) await this.vault.save(old, { name: 'Прошлая карта', n: (old.match(/\],\[/g) || []).length, r: 0 }, true);
      await this.newMap('plain', true); this.name = 'Мой город'; await this.saveLocal(); this.toast('Это твоя карта — строй что хочешь. Острова и горы: «Макет» → «Новая карта»'); return; }
    for (const get of [() => this.vault.fromCloud(), bundled]) try { const q = await get(); if (q) { await this.apply(JSON.parse(q)); this.lit(); return; } } catch (e) { console.warn('load', e); if (net(e)) return; }
    this.changed(); this.saved = true; this.dirtyT = 0;
  }
  // ---------- общий город ----------
  // гость едет по городу, а автор его поменял: новое встаёт на место без перезагрузки. true — что-то изменилось
  async live() {
    if (!this.locked || this.slot !== 'city' || this.liveB || !this.shown) return false; this.liveB = true;
    try {
      const s = await this.share.pull(); if (!s) return false; const d0 = JSON.parse(s); if (!isMap(d0) || d0.app === APP1 && d0.gas !== 2) return false; const [d, g] = await this.norm(d0), o = this.shown; if (!!d.tc !== !!o.tc || (d.mir > 1) !== (o.mir > 1) || !!d.pf !== !!o.pf || !!d.du !== !!o.du || !!d.am !== !!o.am) { this.stale = true; return false; } if (d.tc && joinKey(flat(d)) !== joinKey(flat(o))) { this.stale = true; return false; } const T = this.ter, ground = d.h !== o.h || d.p !== o.p, road = JSON.stringify([d.nodes, d.edges]) !== JSON.stringify([o.nodes, o.edges]);
      const add = [], id = new Map(o.objs.map(q => [q[0], JSON.stringify(q)])); for (const q of d.objs) { if (id.get(q[0]) === JSON.stringify(q)) id.delete(q[0]); else if (BLD[q[1]] || NAT[q[1]] || PROP[q[1]]) add.push(q); }
      for (const q of add) { const D = PROP[q[1]] || NAT[q[1]]; if (D && !kitReady(D)) this.needKit(kitOf(D)); }
      this.loading = true;
      for (const i of id.keys()) this.objs.remove(i);
      if (ground) { const { H, P } = g || await land(d); T.unpackH(H); T.P.set(P); }
      if (road) this.roads.unpack(d);
      for (const [i, k, x, z, r, s, w, dd, f, sc, v, t] of add) this.objs.add({ i, k, x, z, r, s, w, d: dd, f, sc, v, ...(t != null ? { t } : {}) });
      if (ground || road) { this.roads.dirty = true; const r = this.roads.rebuild(); if (ground) { T.rebuildAll(); for (const o of this.objs.list.values()) this.objs.place(o); this.objs.touchAll(); } else if (r) this.terrainChanged(r, true); this.roads.after(); this.traffic.graph(); }
      this.shown = d; this.saved = true; this.dirtyT = 0; return true;
    } catch (e) { console.warn('live', e.message); return false; } finally { this.loading = this.liveB = false; }
  }
  shareUI() {
    const S = this.share; if (!this.author) return ''; if (S.token) return `<span class="me-lab">Город для всех</span><small class="me-sh"></small><div class="me-row"><button class="me-chip" data-a="m:shnow">Отправить сейчас</button><button class="me-chip" data-a="m:shoff">Отключить</button></div><div class="me-sep"></div>`;
    return `<span class="me-lab">Показать город всем</span><small>Один раз подключи ключ GitHub — и все твои правки сами будут появляться у других игроков.<br>1. Нажми «Создать ключ» и войди в GitHub.<br>2. Repository access → Only select repositories → <b>${REPO_NAME}</b>.<br>3. Проверь: Contents — Read and write. Нажми Generate token и скопируй ключ.<br>4. Вставь его сюда. Ключ останется только на этом устройстве, никому его не показывай.</small>
      <div class="me-row"><a class="me-chip" href="${TOKEN_URL}" target="_blank" rel="noopener">Создать ключ</a></div><input class="me-in me-tok" type="password" autocomplete="off" placeholder="github_pat_…"><button class="me-big" data-a="m:shon">Подключить</button><small class="me-sh"></small><div class="me-sep"></div>`;
  }
  shareSt(m) { const e = this.$('.me-sh'), S = this.share; if (e) e.textContent = m || (!S.token ? '' : S.err ? 'Пока не отправилось: ' + S.err + '. Попробую ещё раз через минуту' : S.busy || S.next ? 'Отправляю…' : S.at ? 'Все видят твой город. Отправлен в ' + new Date(S.at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) : 'Подключено: правки отправляются сами'); if (S.err && !this.shWarn) { this.shWarn = true; this.toast('Правки пока не видны другим: ' + S.err); } if (!S.err) this.shWarn = false; }
  lit() { if (this.lookN) { this.lookN = 0; this.toast('На вершине серпантина появилась смотровая — теперь можно стартовать оттуда'); this.saveLocal(true); } if (this.upN) { this.toast(this.upN > 1 ? 'Поворот у вантового моста снова прежний' : 'Крутые повороты у вантового моста стали плавными, у Mirabad Avenue посажены липы'); this.upN = 0; this.saveLocal(!this.tcN); } if (this.tcN) { this.toast(this.tcN > 1 ? 'Рядом с Ташкент-Сити построен квартал Mirabad Avenue с мойкой Black Star' : 'Вместо мини-города теперь стоит Ташкент-Сити. Веди к нему свои дороги — они соединятся сами'); this.tcN = 0; this.saveLocal(true); } if (this.azsN) { this.toast('Заправки расставлены по-новому: четыре, далеко друг от друга'); this.azsN = 0; this.saveLocal(); } if (this.chvN) { this.chvN = 0; this.saveLocal(); } if (this.parkN || this.medN || this.sgnN) { this.toast((this.parkN ? 'Парк построен между новыми проспектами. ' : '') + (this.medN ? 'Деревьев между дорог посажено: ' + this.medN + '. ' : '') + (this.sgnN ? 'Знаков и щитов на дорогах: ' + this.sgnN : '')); this.parkN = this.medN = this.sgnN = 0; this.saveLocal(); }
    if (this.resN || this.strN) { this.toast((this.resN ? 'Курорт на восточном берегу убран. ' : '') + (this.strN ? 'На улицах новые скамейки, гидранты и другие мелочи' : '')); this.resN = this.strN = this.farmN = 0; this.saveLocal(); return; }
    if (this.farmN) { this.toast('Ферма на острове достроена: дорожки, двор, ровные поля'); this.farmN = 0; this.saveLocal(); }
    if (this.oakN) { this.toast('Липы и пальмы между дорог посажены: ' + this.oakN); this.oakN = 0; this.saveLocal(); }
    if (this.litN) { this.toast('Светофоры добавлены на перекрёстки: ' + this.litN); this.litN = 0; this.saveLocal(); } }
  async newMap(kind, quiet) {
    if (!quiet) { this.push(); await this.saveLocal(true); }   // старая карта остаётся в «Сохранённых версиях»
    this.tc?.dispose(); this.tc = null; this.hasTc = false; this.objs.clear(); this.roads.clear(); this.roads.corr = new Map(); this.ter.corr = []; this.ter.template(kind); this.ter.rebuildAll(); this.roads.dirty = true;
    this.undoS.length = 0; this.redoS.length = 0; this.select(null); Object.assign(this.cam, { x: 0, z: 0, dist: 1500, yaw: 0 }); this.changed();
  }
  async code() { const d = await this.serialize(), u = new TextEncoder().encode(JSON.stringify(d)), z = await deflate(u); return 'SM1:' + b64(z || u) + (z ? '' : ':raw'); }
  async fromCode(s) { s = s.trim(); if (s.startsWith('{')) return this.apply(JSON.parse(s)); if (!s.startsWith('SM1:')) throw new Error('это не код макета'); const raw = s.endsWith(':raw'), body = s.slice(4, raw ? -4 : undefined), u = unb64(body), j = raw ? u : await inflate(u); return this.apply(JSON.parse(new TextDecoder().decode(j))); }
  fileUI() {
    const M = this.$('.me-modal'), hasDb = !!(window.claude && window.claude.use);
    M.innerHTML = `<div class="me-card">
      <div class="me-card-h"><b>Макет</b><button class="me-btn me-ic" data-a="m:close">✕</button></div>
      <label class="me-lab">Название<input class="me-in" value="${esc(this.name)}" maxlength="60"></label>
      ${hasDb ? `<button class="me-big me-hi" data-a="m:send">Отправить Claude</button><small>Макет сохранится в этой странице — потом напиши в чат «макет готов».</small>` : ''}
      <button class="me-big${hasDb ? '' : ' me-hi'}" data-a="m:dl">Скачать файл макета</button>
      <button class="me-big" data-a="m:copy">Скопировать код макета</button>
      <small>${hasDb ? 'Или пришли файл (или код) в чат.' : 'Пришли этот файл (или код) в чат Claude — по нему я построю открытый мир.'}</small>
      <div class="me-sep"></div>
      ${this.shareUI()}
      <div class="me-row"><button class="me-chip" data-a="m:open">Открыть файл</button><button class="me-chip" data-a="m:paste">Вставить код</button></div>
      <textarea class="me-in me-code" placeholder="Вставь сюда код макета (SM1:…)" hidden></textarea>
      <div class="me-sep"></div>
      <span class="me-lab">Сохранённые версии</span>
      <div class="me-vers"><small>Смотрю…</small></div>
      <div class="me-sep"></div>
      <span class="me-lab">Новая карта</span>
      <div class="me-row">${Object.entries(TEMPLATES).map(([k, n]) => `<button class="me-chip" data-a="m:new-${k}">${n}</button>`).join('')}</div>
      <small class="me-msg"></small>
      <input type="file" accept=".json,application/json,text/plain" hidden>
    </div>`;
    M.hidden = false; this.versions(); this.shareSt();
    const inp = M.querySelector('.me-in'); inp.onchange = () => { this.name = inp.value.trim() || 'Мой город'; this.changed(); };
    M.querySelector('input[type=file]').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const q = await f.text(); await this.saveLocal(true); await this.fromCode(q); this.litN = 0; await this.saveLocal(); this.msg('Макет открыт'); M.hidden = true; } catch (err) { this.msg('Не получилось открыть: ' + err.message); } };
    const ta = M.querySelector('.me-code'); ta.oninput = async () => { const s = ta.value.trim(); if (s.length < 20) return; try { await this.saveLocal(true); await this.fromCode(s); this.litN = 0; await this.saveLocal(); this.msg('Макет открыт'); M.hidden = true; } catch (err) { this.msg('Код не подходит: ' + err.message); } };
  }
  // список копий: можно вернуть любую
  async versions() {
    const L = await this.vault.list(), e = this.$('.me-vers'); if (!e) return; const dt = t => new Date(t).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    e.innerHTML = L.map(v => `<button class="me-ver" data-a="m:ver-${v.k}"><b>${esc(v.name)}</b><span>${dt(v.t)} · дорог ${v.r}, предметов ${v.n}</span></button>`).join('') + (this.author ? '<button class="me-ver" data-a="m:ver-game"><b>Мой город</b><span>копия внутри игры, от 22 декабря</span></button>' : '');
  }
  msg(m) { const e = this.$('.me-msg'); if (e) e.textContent = m; this.toast(m); }
  async modalAct(v) {
    const M = this.$('.me-modal');
    if (v === 'close') { M.hidden = true; return; }
    if (v === 'shon') { const q = M.querySelector('.me-tok').value.trim(); if (!q) { this.shareSt('Сначала вставь ключ'); return; } this.shareSt('Проверяю ключ…'); try { await this.share.connect(q); } catch (e) { this.shareSt('Не получилось: ' + e.message); return; } this.share.next = JSON.stringify(await this.serialize()); this.fileUI(); await this.share.flush(); if (!this.share.err) this.toast('Готово: твой город видят все'); return; }
    if (v === 'shnow') { this.share.next = JSON.stringify(await this.serialize()); this.shareSt('Отправляю…'); await this.share.flush(); return; }
    if (v === 'shoff') { this.share.forget(); this.fileUI(); return; }
    if (v === 'open') { M.querySelector('input[type=file]').click(); return; }
    if (v === 'paste') { const ta = M.querySelector('.me-code'); ta.hidden = false; ta.focus(); return; }
    if (v === 'ver-game' && !this.author) return;
    if (v.startsWith('ver-')) { const b = M.querySelector(`[data-a="m:${v}"]`); if (this.armed !== v) { this.armed = v; const s = b.querySelector('span'), old = s.textContent; s.textContent = 'Нажми ещё раз — открою эту версию'; clearTimeout(this.armT); this.armT = setTimeout(() => { this.armed = null; s.textContent = old; }, 4000); return; }
      this.armed = null; try { const s = v === 'ver-game' ? await bundled() : await this.vault.get(+v.slice(4)); if (!s) throw new Error('копия не нашлась'); await this.saveLocal(true); await this.apply(JSON.parse(s)); this.litN = 0; await this.saveLocal(); M.hidden = true; this.toast('Версия открыта'); } catch (e) { this.msg('Не получилось: ' + e.message); } return; }
    if (v.startsWith('new-')) { const b = M.querySelector(`[data-a="m:${v}"]`);
      if (this.armed !== v) { this.armed = v; clearTimeout(this.armT); this.armT = setTimeout(() => { this.armed = null; if (b) b.textContent = TEMPLATES[v.slice(4)]; }, 4000); if (b) b.textContent = 'Точно? Ещё раз'; this.msg('Текущая карта останется в «Сохранённых версиях». Нажми ещё раз, чтобы начать новую.'); return; }
      this.armed = null; await this.newMap(v.slice(4)); M.hidden = true; this.toast('Новая карта'); return; }
    try {
      if (v === 'send') { this.msg('Отправляю…'); const db = await window.claude.use('db'); if (!db) throw new Error('хранилище недоступно');
        const s = JSON.stringify(await this.serialize()), parts = []; for (let i = 0; i < s.length; i += 180000) parts.push(s.slice(i, i + 180000));
        for (let i = 0; i < parts.length; i++) await db.doc('maps/p' + i).set({ i, d: parts[i] });
        await db.doc('maps/main').set({ name: this.name, saved: new Date().toISOString(), parts: parts.length, bytes: s.length, stats: this.stats() });
        this.msg('Готово! Макет у Claude — напиши в чат «макет готов».'); return; }
      if (v === 'dl') { const s = JSON.stringify(await this.serialize()), name = (this.name.replace(/[^\wа-яё -]/gi, '').trim() || 'map') + '.json';
        const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
        if (dl) { await dl.save({ filename: name, data: new Blob([s], { type: 'application/json' }) }); this.msg('Файл сохранён'); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); this.msg('Файл скачан — пришли его в чат'); return; }
      if (v === 'copy') { const c = await this.code(); try { await navigator.clipboard.writeText(c); this.msg('Код скопирован (' + Math.round(c.length / 1024) + ' КБ) — вставь его в чат'); }
        catch (e) { const ta = M.querySelector('.me-code'); ta.hidden = false; ta.value = c; ta.select(); this.msg('Выдели код в поле и скопируй'); } return; }
    } catch (e) { this.msg('Не получилось: ' + (e.message || e.code || e)); }
  }
}
