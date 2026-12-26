import * as THREE from 'three';
import { HOODS } from './hoods.js';
import { DOORS } from './doors.js';
import { cutter, doorShells } from './doorcut.js';
import { MODELS, loadModels } from './cars.js';
import { seatCarbon } from './carbon.js';

// Тюнинг: капот снимается ровно по заводским швам модели (hoods.js), под ним — настоящий мотор машины.
// Мотор лежит отдельным файлом models/eng_ID.glb и грузится только здесь; перед заездом машина снова цельная.

export const ENGINES = new Set('b850 batur bentayga bmw cayenne defender e63 escalade f812 g63 ghost gle m4csl m5 m5cs m6 maybach porsche puro rrs sf90 sterrato urus vantage wraith'.split(' '));
const OWN = new Set(['x7', 'dbx', 'brabus', 'rover']);   // мотор уже есть в самой модели
export const hasEngine = id => ENGINES.has(id) || OWN.has(id);
const ENG = id => 'eng_' + id;
const bits = (s, n) => {   // длины «нет / да» по очереди
  const m = new Uint8Array(n); if (s === 1) return m.fill(1); if (!s) return m;
  let p = 0, v = 0, x = 0, sh = 0; for (const c of atob(s)) { const q = c.charCodeAt(0); x |= (q & 127) << sh; sh += 7; if (q & 128) continue; if (v) m.fill(1, p, p + x); p += x; v ^= 1; x = sh = 0; } return m;
};

// ---------- капот отдельно от кузова ----------
const DN = ['doorFL', 'doorFR', 'doorRL', 'doorRR'];
function split(car, id) {
  const H = HOODS[id], D = DOORS[id], u = car.userData, body = u.body; if (!H && !D) return null;
  body.updateMatrixWorld(true);
  const pivot = new THREE.Group(); if (H) pivot.position.set(0, H.p[0], H.p[1]);
  const key = m => [m[0] + ':' + m[1], m], want = new Map((H?.m || []).map(key)), wd = new Map((D?.m || []).map(key)), cnt = {}, undo = [], under = [], list = []; let found = 0;
  body.traverse(o => { if (o.isMesh && !o.isSprite && !o.userData.cb) list.push(o); });
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  // двери: [левая, правая] передние, потом задние; петля — у переднего края (у Rolls-Royce и Purosangue часть дверей распахивается назад)
  const doors = [];
  if (D) D.d.forEach((q, i) => { for (const sx of [1, -1]) {
    const P = []; for (let k = 0; k < q.length; k += 3) P.push([q[k], q[k + 1], q[k + 2]]);
    const [a, b] = D.y[i], low = P.filter(p => p[1] < a + b * p[0] - 0.05), back = !!D.b[i], e = low.reduce((x, p) => (back ? p[0] < x[0] : p[0] > x[0]) ? p : x), g = new THREE.Group();
    g.position.set(sx * (e[2] - 0.035), 0, e[0] + (back ? 0.03 : -0.03)); doors.push({ name: DN[i * 2 + (sx < 0 ? 1 : 0)], i, sx, P, belt: [a, b], back, pivot: g, frame: D.d.length > 1 });
  } });
  const cut = D && cutter(doors), NB = 3 + doors.length;   // корзины: кузов, капот, «спрятать под мотор», двери
  for (const o of list) {
    const g = o.geometry, ix = g.index?.array, all = ix ? ix.length : g.attributes.position.count, grs = g.groups.length ? g.groups : [{ start: 0, count: all, materialIndex: 0 }], multi = Array.isArray(o.material);
    const A = Array.from({ length: NB }, () => []), G = A.map(() => []), M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); let hit = false, C = null;
    for (const q of grs) {
      const e = Math.min(all, q.start + q.count), n = (e - q.start) / 3, k = cnt[n] = (cnt[n] ?? -1) + 1, w = want.get(n + ':' + k), h = w && bits(w[2], n), x = w && bits(w[3], n), dw = wd.get(n + ':' + k), d = dw && bits(dw[2], n), df = dw && bits(dw[3], n), dr = dw?.[4] && bits(dw[4], n);
      if (w) found++; if (w || dw) hit = true; if (dw && !C) C = cut(g, M);
      const s0 = A.map(a => a.length);
      for (let t = 0; t < n; t++) {
        const i = q.start + t * 3, a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2;
        if (d?.[t] && !h?.[t]) C.tri(a, b, c, df[t] ? 1 : dr?.[t] ? 2 : 0, A); else A[h?.[t] ? 1 : x?.[t] ? 2 : 0].push(a, b, c);
      }
      A.forEach((a, j) => { if (a.length > s0[j]) G[j].push([s0[j], a.length - s0[j], q.materialIndex]); });
    }
    if (!hit) continue;
    const at = C ? C.attributes() : g.attributes;
    const mk = j => { const n = new THREE.BufferGeometry(); for (const k in at) n.setAttribute(k, at[k]); n.setIndex(A[j]); if (multi) for (const q of G[j]) n.addGroup(...q); n.boundingSphere = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere); n.boundingBox = g.boundingBox; return n; };
    const rest = mk(0); o.userData.g0 = g; undo.push(() => { o.geometry = g; delete o.userData.g0; rest.dispose(); }); o.geometry = rest;
    for (let j = 1; j < NB; j++) if (A[j].length) {
      const m = new THREE.Mesh(mk(j), o.material), to = j === 1 ? pivot : j === 2 ? body : doors[j - 3].pivot; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.frustumCulled = o.frustumCulled;
      (j === 2 ? M : new THREE.Matrix4().makeTranslation(-to.position.x, -to.position.y, -to.position.z).multiply(M)).decompose(m.position, m.quaternion, m.scale); to.add(m); if (j === 2) under.push(m); m.userData.own = true;
    }
  }
  if (H && found < H.m.length) console.warn('капот', id, found, 'из', H.m.length);
  // капот и двери видны изнутри — лак двусторонний
  for (const m of u.paints || []) if (m.side !== THREE.DoubleSide) { const s = m.side; m.side = THREE.DoubleSide; m.needsUpdate = true; undo.push(() => { m.side = s; m.needsUpdate = true; }); }
  const parts = {};
  if (pivot.children.length) {
    body.add(pivot); const back = !!H.r, sgn = (back ? 1 : -1) * (H.f ? -1 : 1);
    parts.engine = { name: 'engine', pivot, axis: 'x', ang: sgn * (H.f ? 0.95 : 1.02), hinge: [0, ...H.p], back, z: (H.b[2] + H.b[5]) / 2, y: H.b[4], z0: H.b[2], z1: H.b[5], hw: (H.b[3] - H.b[0]) / 2, fh: !back && !!H.f, side: back || H.f ? -1 : 1, t: 0, tgt: 0 };
  }
  const jambs = [];
  for (const d of doors) if (d.pivot.children.length) {
    const s = doorShells(d, u.paints?.[0], doors.find(q => q !== d && q.sx === d.sx)); d.pivot.add(s.door); body.add(s.jamb); jambs.push(s.jamb); undo.push(s.dispose); body.add(d.pivot);
    const z = d.P.map(p => p[0]); parts[d.name] = { name: d.name, door: true, pivot: d.pivot, axis: 'y', ang: (d.back ? 1 : -1) * d.sx * 1.12, sx: d.sx, back: d.back, z: (Math.min(...z) + Math.max(...z)) / 2, z0: Math.min(...z), z1: Math.max(...z), hw: Math.max(...d.P.map(p => p[2])), jamb: s.jamb, inner: s.door, t: 0, tgt: 0 };
  }
  if (!Object.keys(parts).length) { for (const f of undo.reverse()) f(); return null; }
  undo.push(() => { for (const k in parts) { const q = parts[k].pivot; body.remove(q); q.traverse(o => o.userData.own && o.geometry.dispose()); } for (const m of [...under, ...jambs]) { body.remove(m); if (m.geometry) m.geometry.dispose(); } });
  return { id, parts, under, bay: null, undo };
}

// ---------- настоящий мотор ----------
export async function loadBay(car, id) {
  const T = car.userData.tune; if (!T?.parts.engine || T.bay || !ENGINES.has(id)) return !!T?.bay;
  await loadModels([[ENG(id), 'models/' + ENG(id) + '.glb']]);
  if (car.userData.tune !== T || T.bay || !MODELS.has(ENG(id))) return !!T.bay;
  const paint = car.userData.paints?.[0], src = MODELS.get(ENG(id)), bay = new THREE.Group(), lid = new THREE.Group(), body = car.userData.body, P = T.parts.engine; src.updateMatrixWorld(true);
  src.traverse(o => {
    if (!o.isMesh) return;
    const nm = o.material.name || '', up = nm.endsWith('#lid'), m = new THREE.Mesh(o.geometry, nm.startsWith('PAINT') && paint ? paint : o.material);
    if (m.material === paint && !o.geometry.attributes.uv1) o.geometry.setAttribute('uv1', o.geometry.attributes.uv || new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));   // у краски бывают текстуры на второй развёртке — без неё шейдер кузова не собирается
    if (!o.material.userData.lit) { o.material.userData.lit = 1; o.material.envMapIntensity = 2.1; }   // под капотом темно — отражений побольше
    o.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.receiveShadow = true; m.castShadow = !up; (up ? lid : bay).add(m);
  });
  lid.position.set(0, -P.hinge[1], -P.hinge[2]); P.pivot.add(lid); bay.visible = lid.visible = false; body.add(bay);
  T.bay = bay; T.lid = lid; T.undo.push(() => { body.remove(bay); freeEngine(id); });
  return true;
}

// тюнинг закрыт, едем: мотор больше не нужен — освобождаем память
function freeEngine(id) {
  const src = MODELS.get(ENG(id)); if (!src) return; MODELS.delete(ENG(id));
  src.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const k in o.material) if (o.material[k]?.isTexture) o.material[k].dispose(); o.material.dispose(); });
}

// ---------- суппорты ----------
// суппорты: у каждой модели они названы по-своему. Берутся неподвижные части колеса, кроме дисков и наклеек с логотипом
const CALX = { gle: /Material_2125641720/, e63: /CAL.._2\|/, g63: /Brake1/, sf90: /SF90/, bmw: /mat_237_66/, brabus: /polySurface\d+_whee/ };
// суппорт и диск в одной детали: суппорт — крупные куски в стороне от оси колеса, они отделяются в свою сетку
function calSplit(w, o) {
  const G = o.geometry, A = G.attributes.position, I = G.index; if (!I) return o; const q = new THREE.Matrix4().copy(w.matrixWorld).invert().multiply(o.matrixWorld), v = new THREE.Vector3(), par = new Map(), key = [], C = new Map();
  const f = k => { let r = k; while (par.get(r) !== r) r = par.get(r); par.set(k, r); return r; };
  for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i); const k = [v.x, v.y, v.z].map(t => Math.round(t * 5000)).join(); key.push(k); par.set(k, k); } for (let i = 0; i < I.count; i += 3) { const a = f(key[I.getX(i)]); par.set(f(key[I.getX(i + 1)]), a); par.set(f(key[I.getX(i + 2)]), a); }
  key.forEach((k, i) => { const r = f(k), c = C.get(r) || C.set(r, { n: 0, b: new THREE.Box3() }).get(r); c.n++; c.b.expandByPoint(v.fromBufferAttribute(A, i).applyMatrix4(q)); });
  const X = [], Y = []; for (let i = 0; i < I.count; i += 3) { const c = C.get(f(key[I.getX(i)])); c.b.getCenter(v); (c.n > 20 && Math.hypot(v.y, v.z) > 0.09 ? X : Y).push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); } if (!X.length || !Y.length) return o;
  const g = new THREE.BufferGeometry(); for (const n in G.attributes) g.setAttribute(n, G.attributes[n]); g.setIndex(X); g.boundingSphere = G.boundingSphere; const N = new THREE.Mesh(g, o.material); N.name = o.name + '_cal'; N.castShadow = o.castShadow; N.receiveShadow = o.receiveShadow; N.position.copy(o.position); N.quaternion.copy(o.quaternion); N.scale.copy(o.scale); o.parent.add(N); const h = G.clone(); h.setIndex(Y); o.geometry = h; return N;
}
const CALNEW = { x7: { R: 0.406, x: 0.086, w: 0.09, r0: 0.36, r1: 0.62 }, rover: { R: 0.356, x: 0.06, w: 0.085, r0: 0.35, r1: 0.585 } };
function calGeo(r0, r1, w) {   // скоба над диском: дуга с фаской и двумя рёбрами на лицевой стороне; ось колеса — x, лицо — +x
  const arc = (a, b, p, q) => { const s = new THREE.Shape(); s.absarc(0, 0, q, -a, a, false); s.lineTo(p * Math.cos(b), p * Math.sin(b)); s.absarc(0, 0, p, b, -b, true); s.closePath(); return s; }, ex = (s, d, bv, z) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 20 }); g.translate(0, 0, z); return g; };
  const m = (r0 + r1) / 2, h = r1 - r0, L = [ex(arc(0.58, 0.5, r0 + 0.007, r1 - 0.007), w - 0.02, 0.007, 0.003 - w / 2), ex(arc(0.42, 0.42, m - h * 0.2, m + h * 0.27), 0.004, 0.003, w / 2 - 0.009)], n = L.reduce((k, g) => k + g.attributes.position.count, 0), g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const q = L[0].attributes[k].itemSize, A = new Float32Array(n * q); let i = 0; for (const x of L) { A.set(x.attributes[k].array, i); i += x.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(A, q)); } L.forEach(x => x.dispose());
  g.rotateY(Math.PI / 2); g.rotateX(-0.3); return g;   // лицом наружу, чуть выше оси
}
const CALN = /(^|_)CAL|calli|caliper/i;
function calFind(car) {
  const u = car.userData, re = CALX[u.id] || null, set = new Set(), R = { k: { value: 0 }, c: { value: new THREE.Color() }, n: 0, own: [] }, N = CALNEW[u.id];
  if (N) {   // в модели суппортов нет вовсе: ставим свои, видны только когда выбран цвет
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    for (const w of u.wheels || []) { const sd = Math.sign(w.m.position.x) || 1, R0 = N.R, o = new THREE.Mesh(calGeo(N.r0 * R0, N.r1 * R0, N.w), m); o.name = 'CAL_own'; o.position.x = sd * (N.x - N.w / 2); o.scale.set(sd, 1, w.m.position.z < 0 ? -1 : 1); o.visible = false; w.m.add(o); R.own.push(o); R.n++; }
    return R;
  }
  for (const w of u.id === 'bmw' ? [{ m: car }] : u.wheels || []) w.m.traverse(o => {
    if (!o.isMesh || o === w.blur || Array.isArray(o.material) || !o.material?.color) return; const m = o.material, n = o.name + '|' + m.name; if (m.transparent && m.name !== 'cal-new') return;
    for (let q = o; q && q !== w.m; q = q.parent) if (q === w.spin) return;
    if (re ? re.test(n) : CALN.test(n) && !/iron|disk|disc|rotor/i.test(n)) set.add(o);
  });
  if (u.id === 'defender') { car.updateMatrixWorld(true); for (const w of u.wheels) for (const o of [...set]) { let q = o; while (q && q !== w.m) q = q.parent; if (q) { set.delete(o); set.add(calSplit(w.m, o)); } } }
  const own = new Map(), used = new Map(); car.traverse(o => { if (o.isMesh && !set.has(o)) for (const m of Array.isArray(o.material) ? o.material : [o.material]) used.set(m, 1); });
  for (const o of set) { const m = o.material; let q = own.get(m); if (!q) { q = m; if (used.has(m)) { q = m.clone(); q.onBeforeCompile = m.onBeforeCompile; const key = m.customProgramCacheKey(); q.customProgramCacheKey = () => key; } calPaint(q, R); own.set(m, q); } o.material = q; R.n++; }
  return R;
}
// краска ложится поверх текстуры: сама текстура тёмная, и простое умножение цвета на ней не видно. Рельеф и надписи остаются
function calPaint(m, R) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey() + '|cal'; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = function (sh, r) {
    base.call(m, sh, r); sh.uniforms.uCk = R.k; sh.uniforms.uCc = R.c;
    sh.fragmentShader = 'uniform float uCk; uniform vec3 uCc;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float cl = 1.0;\n#ifdef USE_MAP\n cl = 0.62 + 0.38 * smoothstep(0.004, 0.10, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));\n#endif\n vec3 cc = uCc * cl;\n#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)\n cc /= max(vColor.rgb, vec3(0.02));\n#endif\n diffuseColor.rgb = mix(diffuseColor.rgb, cc, uCk); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.34, uCk);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.12, uCk);');
  }; m.needsUpdate = true;
}
export function applyLook(car, look = {}) {
  const u = car.userData;
  if (!u.cal && look.cal) u.cal = calFind(car);
  if (u.cal) { const C = CALS[look.cal || 0]; u.cal.k.value = C.c ? 1 : 0; if (C.c) u.cal.c.value.set(C.c); for (const o of u.cal.own) { o.visible = !!C.c; if (C.c) o.material.color.set(C.c); } }
}
export const CALS = [
  { n: 'Заводские' }, { n: 'Красные', c: '#d0101b' }, { n: 'Жёлтые', c: '#f2c200' }, { n: 'Синие', c: '#1f5fe0' },
  { n: 'Чёрные', c: '#1a1b1e' }, { n: 'Зелёные', c: '#1f9a4a' }, { n: 'Оранжевые', c: '#ff6a12' },
];
// откуда смотреть на карбоновые детали и номер: поворот, наклон, расстояние, точка
const VIEW = {
  c_hood: [-0.5, 0.5, 5.2, u => [0, 0.8, u.len * 0.25]], c_roof: [-0.7, 0.62, 5.6, u => [0, 1.1, -0.2]], c_mir: [-0.62, 0.22, 3.6, u => [-0.6, 0.95, 0.5]], c_sp: [Math.PI - 0.6, 0.34, 4.6, u => [0, 0.95, -u.len * 0.36]], c_sk: [Math.PI / 2 + 0.35, 0.12, 5, u => [0.5, 0.45, 0]], c_dif: [Math.PI - 0.38, 0.06, 4, u => [0, 0.5, -u.len * 0.42]],
  plate: [Math.PI, 0.1, 3.6, u => [0, 0.62, -u.len * 0.45]],
};
// ---------- режим тюнинга: камера, касания, анимация ----------
export function makeTuner({ canvas, camera, getCar, carId, onPick }) {
  const st = { on: false, yaw: 0.6, pitch: 0.25, dist: 7, tgt: new THREE.Vector3(0, 0.7, 0), want: null, focus: null, drag: null };
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pts = new Map(); let pinch = null, moved = 0;
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener('pointerdown', e => {
    if (!st.on) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
    if (pts.size === 2) { st.drag = null; pinch = { d: spread(), z: st.dist }; } else st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!st.on) return; const q = pts.get(e.pointerId); if (q) { q.x = e.clientX; q.y = e.clientY; }
    if (pinch && pts.size >= 2) { st.dist = Math.min(11, Math.max(2.2, pinch.z * pinch.d / spread())); moved = 99; return; }
    const d = st.drag; if (!d || d.id !== e.pointerId) return;
    st.yaw -= (e.clientX - d.x) * 0.008; st.pitch = Math.max(-0.05, Math.min(1.35, st.pitch + (e.clientY - d.y) * 0.005));
    d.x = e.clientX; d.y = e.clientY; moved = Math.max(moved, Math.hypot(e.clientX - d.x0, e.clientY - d.y0)); st.want = null;
  });
  const up = e => {
    if (!st.on) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    const d = st.drag; if (d && d.id === e.pointerId) { st.drag = null; if (moved < 8 && e.target === canvas) tap(e.clientX, e.clientY); }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = null; st.drag = null; });
  canvas.addEventListener('wheel', e => { if (!st.on) return; e.preventDefault(); st.dist = Math.min(11, Math.max(2.2, st.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

  const asp = () => canvas.clientWidth / Math.max(1, canvas.clientHeight), noView = () => { camera.aspect = asp(); camera.clearViewOffset(); };
  function tap(x, y) {
    const car = getCar(), r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, camera);
    const list = []; car.traverseVisible(o => { if (o.isMesh && !o.isSprite) { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m.isShaderMaterial && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < 0.3 && !m.userData.glass)) list.push(o); } });
    const h = rc.intersectObjects(list, false)[0]; if (!h) return onPick(null);
    let what = 'body';
    for (const w of car.userData.wheels) { let o = h.object; while (o) { if (o === w.m) { what = 'wheel'; st.wheel = w; break; } o = o.parent; } }
    const T = car.userData.tune;
    if (T) for (const k in T.parts) { let o = h.object; while (o) { if (o === T.parts[k].pivot) { what = k; break; } o = o.parent; } }
    if (what === 'body' && T) for (let o = h.object; o; o = o.parent) if (o === T.bay) what = 'engine';
    onPick(what, h);
  }
  function enter() { st.on = true; st.want = { yaw: getCar().rotation.y - 0.75, pitch: 0.26, dist: 7.2, at: [0, 0.65, 0] }; }
  function exit(snap) { st.on = false; const T = getCar()?.userData.tune; if (T) for (const k in T.parts) { T.parts[k].tgt = 0; if (snap) T.parts[k].t = 0; } if (snap) { st.kx = st.ky = 0; st.dm = 1; if (camera.view?.enabled) noView(); update(0); } }
  function toggle(k, v) { const T = getCar().userData.tune, P = T?.parts[k]; if (!P) return false; P.tgt = v ?? (P.tgt ? 0 : 1); return P.tgt > 0; }
  function focus(kind) {
    const car = getCar(), u = car.userData, T = u.tune, ry = car.rotation.y;
    const P = T?.parts[kind];
    if (kind === 'mech') { const E = T?.parts.engine; if (E) st.want = { yaw: ry + (E.fh ? 1.95 : (E.back ? Math.PI : 0) - 0.7), pitch: 0.42, dist: 4.4, at: [E.side * 0.3, E.y - 0.02, E.z] }; }
    else if (P?.door) st.want = { yaw: ry + P.sx * (P.back ? 1.15 : 1.98), pitch: 0.2, dist: 4.6, at: [P.sx * 0.35, 0.72, P.z + (P.back ? 0.1 : -0.1)] };
    else if (kind === 'all') st.want = { yaw: ry - 0.95, pitch: 0.42, dist: 7.6, at: [0, 0.75, 0] };
    else if (P) {
      const w = P.back ? Math.PI : 0, fh = !P.back && P.hinge[2] > P.z; st.want = { yaw: ry + (fh ? 1.95 : w - 0.42), pitch: fh ? 0.8 : 0.62, dist: 4.1, at: [0, P.y - 0.2, P.z] };
    } else if (kind === 'wheel' && st.wheel) { const w = st.wheel.m.position; st.want = { yaw: ry + Math.sign(w.x) * (Math.PI / 2 - Math.sign(w.z) * 0.35), pitch: 0.1, dist: 3, at: [w.x, 0.36, w.z] }; }
    else if (VIEW[kind]) { const [y, p, d, at] = VIEW[kind]; st.want = { yaw: ry + y, pitch: p, dist: d, at: at(u) }; }
    else st.want = { yaw: st.yaw, pitch: 0.26, dist: 7.2, at: [0, 0.65, 0] };
  }
  function update(dt) {
    const car = getCar(); if (!car) return;
    const T = car.userData.tune;
    if (T) {
      let open = false, any = false;
      for (const k in T.parts) {
        const P = T.parts[k]; const s1 = dt / (P.door ? 0.85 : 1.1); P.t += Math.max(-s1, Math.min(s1, P.tgt - P.t));   // ровно и мягко: разгон и торможение даёт сглаживание ниже
       
        const e = P.t * P.t * (3 - 2 * P.t); P.pivot.rotation.set(0, 0, 0); P.pivot.rotation[P.axis] = P.ang * e; if (P.t > 0.001) { any = true; if (k === 'engine') open = true; }
        if (P.door) P.jamb.visible = P.inner.visible = P.t > 0.001;
      }
      if (T.bay) { T.bay.visible = T.lid.visible = open; for (const m of T.under) m.visible = !open; }
      st.anyOpen = any;
    }
    // открыта панель справа — сдвигаем кадр, чтобы машина была левее и не пряталась под панелью
    const [sx, sy] = st.on && st.shift ? st.shift : [0, 0], f = Math.min(1, dt * 4);
    st.kx = (st.kx || 0) + (sx - (st.kx || 0)) * f; st.ky = (st.ky || 0) + (sy - (st.ky || 0)) * f;
    if (Math.abs(st.kx) + Math.abs(st.ky) > 0.002) camera.setViewOffset(asp() * 1000, 1000, st.kx * asp() * 1000, st.ky * 1000, asp() * 1000, 1000);   // setViewOffset меняет camera.aspect — даём настоящие пропорции экрана
    else if (camera.view?.enabled) { st.kx = st.ky = 0; noView(); }
    if (!st.on) return;
    if (st.want) {
      const W = st.want; W.age = (W.age || 0) + dt; const k = 1 - Math.exp(-dt * 3.2 * Math.min(1, W.age / 0.7));   // трогается плавно, без рывка
      let dy = W.yaw - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); st.yaw += dy * k;
      st.pitch += (W.pitch - st.pitch) * k; st.dist += (W.dist - st.dist) * k;
      car.updateMatrixWorld(); st.tgt.lerp(car.localToWorld(new THREE.Vector3().fromArray(W.at)), k);
      if (Math.abs(dy) < 0.01 && Math.abs(W.dist - st.dist) < 0.02) st.want = null;
    }
    const cp = Math.cos(st.pitch);
    st.dm = (st.dm || 1) + ((st.dmul || 1) - (st.dm || 1)) * Math.min(1, dt * 4); const D = st.dist * st.dm;
    camera.position.set(st.tgt.x + Math.sin(st.yaw) * D * cp, Math.max(0.25, st.tgt.y + Math.sin(st.pitch) * D), st.tgt.z + Math.cos(st.yaw) * D * cp);
    camera.lookAt(st.tgt); if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  }
  return { st, enter, exit, toggle, focus, update };
}

// капот отделяется при входе в тюнинг и возвращается на место перед заездом (untune)
export function prepTune(car, id) { const T = prep(car, id); seatCarbon(car); return T; }
function prep(car, id) {
  const u = car.userData; if (u.tune) return u.tune; if (!u.model) return (u.tune = null);
  try { u.tune = split(car, id); } catch (e) { console.warn('tune split', e); u.tune = null; }
  return u.tune;
}
export function untune(car) { const T = car?.userData.tune; if (!T) return; car.userData.tune = null; seatCarbon(car); for (const f of T.undo.reverse()) f(); }

// ---------- мини-макет: эта же машина, снятая сверху ----------
// Настоящий кузов в своём цвете; двери и капот — как открыты сейчас. Снимок делается один раз на каждое изменение.
let MV = null;
export function miniShot(renderer, scene, car, cv, H = 6) {
  const LAY = 5; if (!MV) {
    const V3 = THREE.Vector3; void V3; MV = { cam: new THREE.PerspectiveCamera(15, 1, 5, 60), q: new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'attribute vec3 position; attribute vec2 uv; varying vec2 v; void main() { v = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp float; uniform sampler2D t; varying vec2 v; void main() { vec4 c = texture2D(t, v); float a = clamp(c.a, 0.0, 1.0); vec3 x = min(max(c.rgb, vec3(0.0)), vec3(40.0)) / max(a, 0.001) * 0.85; x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); x = mix(x * 12.92, 1.055 * pow(max(x, vec3(0.0001)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), x)); gl_FragColor = vec4(x, a); }' })), c2: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    MV.q.frustumCulled = false; MV.cam.layers.set(LAY);
  }
  const w = cv.width, h = cv.height; if (MV.w !== w || MV.h !== h) { MV.a?.dispose(); MV.b?.dispose(); MV.a = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); MV.b = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); MV.w = w; MV.h = h; }
  const T = car.userData.tune, pose = (k, open) => { const P = T.parts[k]; P.pivot.rotation[P.axis] = open ? P.ang : 0; if (P.door) P.jamb.visible = P.inner.visible = open; if (k === 'engine') { if (T.bay) T.bay.visible = T.lid.visible = open; for (const m of T.under) m.visible = !open; } };
  if (T) for (const k in T.parts) pose(k, T.parts[k].tgt > 0);
  scene.traverse(o => { if (o.isLight) o.layers.enable(LAY); }); car.traverse(o => { const m = o.isMesh && [].concat(o.material)[0]; if (m && !o.isSprite && m.blending !== THREE.AdditiveBlending && !m.isShaderMaterial) o.layers.enable(LAY); else o.layers.disable(LAY); });
  car.updateMatrixWorld(true); const C = MV.cam, D = H / 2 / Math.tan(C.fov * Math.PI / 360) + 0.8, ry = car.rotation.y; C.aspect = w / h; C.updateProjectionMatrix(); C.up.set(Math.sin(ry), 0, Math.cos(ry)); C.position.set(car.position.x, car.position.y + D, car.position.z); C.lookAt(car.position); C.updateMatrixWorld(true);
  const old = renderer.getRenderTarget(), bg = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate, fog = scene.fog; scene.background = null; renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0, 0); renderer.setRenderTarget(MV.a); renderer.clear(); renderer.render(scene, C); MV.q.material.uniforms.t.value = MV.a.texture; renderer.setRenderTarget(MV.b); renderer.clear(); renderer.render(MV.q, MV.c2);
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(MV.b, 0, 0, w, h, px); renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); scene.background = bg; scene.fog = fog; renderer.shadowMap.autoUpdate = sh;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0); MV.a.dispose(); MV.b.dispose();   // видеопамять — только на время снимка
}
export function miniFree() { if (!MV) return; MV.a?.dispose(); MV.b?.dispose(); MV.a = MV.b = null; MV.w = 0; }
