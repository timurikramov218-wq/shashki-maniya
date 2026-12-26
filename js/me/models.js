// Конструктор карты — 3D-модели. Здания — те же генераторы, что строят Сольмару (дом с магазинами, жилой дом, палаццо
// с двором, высотка, вилла, сельский дом, хутор, церковь, собор, крепость, площадь, фонарь): каждая модель собирается
// отдельно в своей системе координат (фасад — к +z) и кэшируется; на карте здания сливаются в участки 256 × 256 м
// по материалам. Природа (кипарис, олива, пальма, сосна, дуб, куст, камень, скала) — экземплярами: вблизи полные
// модели, вдали — картинки, как в игре.
import { slim } from '../mem.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pieces, lightTree, seen, turned, shadowOnly, setShadow, part } from './lod.js';
import { KIT, capture } from '../w/build.js';
import { cypressGeo, cypressMat, tinted, OLIVE } from '../w/flora.js';
import { fogHook } from '../sky.js';
import { PROP, PropLayer, raw, loadKit } from './props.js';
import { MODELS } from '../cars.js';
import { LOTS } from './villa.js';
import { plan } from './park.js';
import { FieldLayer } from './fields.js';
import { GX, GZ, GS, clamp } from './common.js';

const BAY = KIT.BAY;
const pal = (r, P, k = 1) => KIT.lin(r.pick(P), k);
const extra = r => ({ shut: KIT.lin(r.pick(KIT.P_SHUT)), roofC: KIT.lin(r.pick(KIT.P_ROOF)), ku: r() * 4 | 0, kv: r() * 4 | 0, rg: r() * 2 | 0 });
// w, d — ширина и глубина (в пролётах по 3.2 м, у высотки — по 3.5 м, у площади — по 4 м), f — этажи: [мин, макс, по умолчанию]
export const BLD = {
  shop: { name: 'Дом с магазинами', sub: 'витрины, маркизы, балконы', w: [3, 10, 5], d: [3, 7, 4], f: [2, 7, 3],
    make: (W, M, F, o, r, fd) => KIT.cityHouse(W, M, F, o.w * BAY, o.d * BAY, { base: 0, found: -fd, nf: o.f, gnd: true, det: true, roof: r() < 0.4 && o.f <= 5 ? 'hip' : 'flat', wall: pal(r, r() < 0.25 ? KIT.P_PASTEL : KIT.P_CITY, 0.94 + r() * 0.1), ...extra(r) }, r) },
  apt: { name: 'Жилой дом', sub: 'квартиры, балконы', w: [3, 12, 6], d: [3, 8, 4], f: [2, 10, 5],
    make: (W, M, F, o, r, fd) => KIT.cityHouse(W, M, F, o.w * BAY, o.d * BAY, { base: 0, found: -fd, nf: o.f, gnd: false, det: true, roof: r() < 0.45 && o.f <= 5 ? 'hip' : 'flat', wall: pal(r, r() < 0.2 ? KIT.P_PASTEL : KIT.P_CITY, 0.94 + r() * 0.1), ...extra(r) }, r) },
  palazzo: { name: 'Палаццо', sub: 'дом с внутренним двором', w: [9, 16, 12], d: [8, 14, 10], f: [2, 6, 4], trees: true,
    make: (W, M, F, o, r, fd) => KIT.palazzoModel(W, M, F, o.w, o.d, { base: 0, found: -fd, nf: o.f, pastel: r() < 0.25, lane: 0 }, r) },
  tower: { name: 'Высотка', sub: 'стекло и бетон', w: [4, 9, 6], f: [8, 34, 16], unit: 3.5,
    make: (W, M, F, o, r, fd) => KIT.tower(W, M, F, o.w * 3.5, o.w * 3.5, o.f, 0, -fd) },
  villa: { name: 'Вилла', sub: 'пастельная', w: [3, 6, 4], d: [2, 4, 3], f: [1, 3, 2],
    make: (W, M, F, o, r, fd) => KIT.vHouse(W, M, F, o.w * BAY, o.d * BAY, { base: 0, found: -fd, nfl: o.f, roof: r() < 0.55 ? 'hip' : 'flat', det: true, wall: pal(r, KIT.P_PASTEL, 0.93 + r() * 0.1), ...extra(r) }, r) },
  house: { name: 'Сельский дом', sub: 'черепица, ставни', w: [2, 4, 3], d: [2, 3, 2], f: [1, 3, 2],
    make: (W, M, F, o, r, fd) => KIT.vHouse(W, M, F, o.w * BAY, o.d * BAY, { base: 0, found: -fd, nfl: o.f, roof: r() < 0.55 ? 'gable' : 'hip', det: true, wall: pal(r, KIT.P_VIL, 0.93 + r() * 0.1), ...extra(r) }, r) },
  farm: { name: 'Хутор', sub: 'дом с пристройкой', w: [3, 5, 3], d: [2, 3, 2], f: [1, 2, 2], extraW: 2,
    make: (W, M, F, o, r, fd) => { const Wd = o.w * BAY, Dp = o.d * BAY, aw = 2 * BAY, A = KIT.sub(F, -aw / 2, 0, 0, 1);
      const q = { base: 0, found: -fd, nfl: o.f, roof: r() < 0.7 ? 'hip' : 'gable', det: true, wall: pal(r, KIT.P_FARM, 0.92 + r() * 0.12), ...extra(r) };
      KIT.vHouse(W, M, A, Wd, Dp, q, r); KIT.vHouse(W, M, KIT.sub(F, Wd / 2, -0.4, 0, 1), aw, Dp - 0.8, { ...q, nfl: 1, roof: 'gable', ku: r() * 4 | 0 }, r); } },
  church: { name: 'Церковь', sub: 'с колокольней', size: [14.4, 19.2], trees: true,
    make: (W, M, F, o, r, fd) => KIT.church(W, M, F, { Wn: 9.6, Dn: 19.2, Hn: 9.5, Hc: 20 + r() * 5, Cw: 4.2, off: 2.4, base: 0, found: -fd }, r) },
  cathedral: { name: 'Собор', sub: 'колокольня с часами', size: [23.2, 34], trees: true,
    make: (W, M, F, o, r, fd) => KIT.church(W, M, F, { Wn: 16, Dn: 34, Hn: 19, Hc: 40, Cw: 6.4, off: 3.6, base: 0, found: -fd }, r) },
  castle: { name: 'Крепость', sub: 'стены, башни, донжон', size: [128, 104], center: true, terrain: true, trees: true,
    make: (W, M, F, o, r) => KIT.castleModel(W, M, 0, 0, r) },
  plaza: { name: 'Площадь', sub: 'брусчатка', w: [2, 24, 6], d: [2, 24, 6], unit: 4, flat: true, terrain: true,
    make: (W, M, F, o) => KIT.paveRect(W, M, F, -o.w * 2, o.w * 2, -o.d * 2, o.d * 2, 0.14) },
  lamp: { name: 'Фонарь', sub: 'уличный', size: [0.6, 0.6],
    make: (W, M) => KIT.lampPost(M, 0, 0, 0, 0, 1) },
};
// природа: sc — [мин, макс, по умолчанию] (у кипариса — высота в м, у камней и скал — высота в м, у остальных — масштаб)
export const NAT = {
  cypress: { name: 'Кипарис', sc: [8, 18, 12], kinds: ['cypress'] },
  olive: { name: 'Олива', sc: [0.3, 0.65, 0.45], kinds: ['olive'], kit: 'trees' },
  palm: { name: 'Пальма', sc: [0.7, 1.3, 1], kinds: ['palm'], kit: 'palm' },
  datep: { name: 'Финиковая пальма', sc: [0.7, 1.35, 1], kinds: ['datep', 'datep2'] },
  pine: { name: 'Сосна', sc: [0.6, 1.3, 0.95], kinds: ['pineA', 'pineB', 'pineC'], kit: 'trees' },
  oak: { name: 'Дуб', sc: [0.55, 1.1, 0.8], kinds: ['oakA', 'oakB', 'ash'], kit: 'trees' },
  linden: { name: 'Липа', sc: [0.7, 1.3, 1], kinds: ['linden', 'lindenB'], kit: 'trees' },
  palmhi: { name: 'Высокая пальма', sc: [0.8, 1.25, 1], kinds: ['palmhi'], kit: 'palm' },
  birch: { name: 'Берёза', sc: [0.5, 1.15, 0.85], kinds: ['birch'], kit: 'trees' },
  sakura: { name: 'Цветущая вишня', sc: [0.3, 0.75, 0.5], kinds: ['sakura', 'sakuraB'], kit: 'trees' },
  autumn: { name: 'Осеннее дерево', sc: [0.55, 1.1, 0.8], kinds: ['oakA_a', 'birch_a', 'ash_a', 'oakB_a'], kit: 'trees' },
  snowpine: { name: 'Сосна в снегу', sc: [0.6, 1.3, 0.95], kinds: ['pineA_s', 'pineB_s', 'pineC_s'], kit: 'trees' },
  snowfir: { name: 'Ель в снегу', sc: [0.3, 1.3, 0.9], kinds: ['amfir', 'amspruce', 'ampine', 'amshrub'] },
  acacia: { name: 'Акация', sc: [0.5, 1.1, 0.8], kinds: ['acaciaA', 'acaciaB', 'acaciaC'], kit: 'savanna' },
  baobab: { name: 'Баобаб', sc: [0.6, 1.5, 1], kinds: ['baobabA', 'baobabB'], kit: 'savanna' },
  bush: { name: 'Куст', sc: [0.8, 2.6, 1.6], kinds: ['bush'], kit: 'trees' },
  rock: { name: 'Камень', sc: [0.8, 6, 2.2], kinds: ['namaqualand_boulder_05', 'namaqualand_boulder_02', 'coast_rocks_05', 'rock_moss_set_01'], kit: 'nature' },
  cliff: { name: 'Скала', sc: [4, 30, 12], kinds: ['rock_face_01', 'mountainside', 'namaqualand_cliff_01', 'rock_face_02'], kit: 'nature' },
};
// кисти «лес»: какие деревья и как часто
export const FOREST = {
  f_palm: { name: 'Пальмы', mix: [['palm', 1]], gap: 7.5 },
  f_pine: { name: 'Сосновый лес', mix: [['pine', 0.85], ['bush', 0.15]], gap: 6.5 },
  f_oak: { name: 'Лиственный лес', mix: [['oak', 0.7], ['bush', 0.2], ['olive', 0.1]], gap: 7 },
  f_birch: { name: 'Берёзовая роща', mix: [['birch', 0.88], ['bush', 0.12]], gap: 6 },
  f_aut: { name: 'Осенний лес', mix: [['autumn', 0.88], ['pine', 0.12]], gap: 7 },
  f_win: { name: 'Зимний лес', mix: [['snowpine', 1]], gap: 6.5 },
  f_sak: { name: 'Вишнёвая аллея', mix: [['sakura', 1]], gap: 6.5 },
  f_sav: { name: 'Саванна', mix: [['acacia', 0.62], ['baobab', 0.06], ['bush', 0.32]], gap: 11 },
  f_med: { name: 'Маквис', mix: [['olive', 0.32], ['cypress', 0.18], ['oak', 0.1], ['bush', 0.4]], gap: 5.5 },
  f_olive: { name: 'Оливковая роща', mix: [['olive', 1]], gap: 7.5 },
  f_bush: { name: 'Кусты и камни', mix: [['bush', 0.82], ['rock', 0.18]], gap: 3.6 },
};
// пятно постройки (половины ширины и глубины, м) — для высоты земли и выбора
let LAYER = null;
export function dims(o) {
  if (PROP[o.k]) return LAYER ? LAYER.dims(o) : [1, 1];
  const B = BLD[o.k]; if (!B) return [1, 1];
  if (B.size) return [B.size[0] / 2, B.size[1] / 2];
  const u = B.unit || BAY, w = (o.w + (B.extraW || 0)) * u / 2;
  return [w, (B.d ? o.d : o.w) * u / 2];
}
// 2 — поле, 1 — поле это обходит, 0 — не мешает
const blocks = o => { const P = PROP[o.k]; return P ? P.field ? 2 : (P.bld || P.pad) && !P.water ? 1 : 0 : BLD[o.k] && o.k !== 'lamp' ? 1 : 0; };
export const natKind = o => { const L = NAT[o.k].kinds; return L[(o.v || 0) % L.length]; };

// буфер генератора → геометрия
export function bufGeo(B) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(B.P.slice(0, B.n * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(B.N.slice(0, B.n * 3), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(B.U.slice(0, B.n * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(B.Cl.slice(0, B.n * 3), 3, true));
  g.setAttribute('aShut', new THREE.BufferAttribute(B.S.slice(0, B.n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(B.I.slice(0, B.ni), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
// слияние копий моделей (поворот вокруг вертикали + сдвиг) в одну геометрию
function mergeXf(list) {
  let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), U = new Float32Array(nv * 2), C = new Uint8Array(nv * 3), S = new Uint8Array(nv * 4), I = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const [g, o] of list) {
    const A = g.attributes, p = A.position.array, n = A.normal.array, ix = g.index.array, cnt = A.position.count, cs = Math.cos(o.r), sn = Math.sin(o.r);
    for (let v = 0; v < cnt; v++) { const v3 = v * 3, q = (ov + v) * 3, x = p[v3], z = p[v3 + 2], nx = n[v3], nz = n[v3 + 2];
      P[q] = o.x + x * cs + z * sn; P[q + 1] = o.y + p[v3 + 1]; P[q + 2] = o.z - x * sn + z * cs;
      N[q] = Math.round(nx * cs + nz * sn); N[q + 1] = n[v3 + 1]; N[q + 2] = Math.round(-nx * sn + nz * cs); }
    U.set(A.uv.array, ov * 2); C.set(A.color.array, ov * 3); S.set(A.aShut.array, ov * 4);
    for (let k = 0; k < ix.length; k++) I[oi + k] = ix[k] + ov;
    ov += cnt; oi += ix.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('aShut', new THREE.BufferAttribute(S, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere(); return g;
}
const rngS = seed => { let s = (seed * 2654435761 >>> 0) % 2147483647; if (s <= 0) s += 2147483646; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); r.pick = a => a[Math.floor(r() * a.length) % a.length]; return r; };

const CH = 256, NC = Math.ceil(GS / CH);   // размер участка слияния, м
export class EdObjects {
  constructor(ed) {
    this.ed = ed; this.list = new Map(); this.group = new THREE.Group(); this.selGroup = new THREE.Group();
    this.chunks = new Map(); this.dirty = new Set(); this.cache = new Map(); this.selId = null;
    this.W = { flat: 0, facing: (F, w) => w.nb === 1, bld: [], extraTrees: [], road: ed.road, renderer: ed.renderer, anim: [] };
    this.M = KIT.makeMats(this.W);
    this.trees = new TreeLayer(ed); this.group.add(this.trees.group); this.treesDirty = false; this.tT = 0;
    this.props = LAYER = new PropLayer(ed); this.group.add(this.props.group); this.propsDirty = false;
    ed.fieldProp = k => PROP[k]; this.fields = new FieldLayer(ed, dims, blocks); this.group.add(this.fields.group);
  }
  // высота основания: самая высокая точка под пятном (ниже — каменный цоколь до самой низкой)
  place(o) {
    const T = this.ed.ter;
    if (PROP[o.k]?.park) { o.y = this.parkY0(o); o.fd = 0; return; }
    if (this.parks?.length && !PROP[o.k]?.bld && !PROP[o.k]?.field) { const p = this.parkAt(o.x, o.z); if (p) { o.y = p.y + (PROP[o.k]?.water ? -0.12 : NAT[o.k] ? 0 : 0.06); o.fd = 0; return; } }
    if (NAT[o.k]) { o.y = T.h(o.x, o.z); return; }
    const P = PROP[o.k]; if (P?.field) { o.y = T.h(o.x, o.z); return; }
    if (P?.lot) { o.y = this.lotY(o); o.fd = 0.2; return; }   // земля под участком выравнивается: pads()
    // предметы: на дороге и тротуаре — на их высоте, на воде — на воде; дома-модели и площадки — по самой высокой точке пятна
    if (P && !P.bld && !P.pad) { const h = this.ed.roads.surf(o.x, o.z) ?? T.h(o.x, o.z); o.y = P.water ? Math.max(h, P.deck ? -P.deck + 0.6 : 0) : h; return; }
    const B = BLD[o.k] || P, [hw, hd] = dims(o), c = Math.cos(o.r), s = Math.sin(o.r);
    if (B.center) { o.y = Math.max(T.h(o.x, o.z), 0.3); o.fd = 3; return; }
    let mn = 1e9, mx = -1e9;
    for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) { const lx = a * hw, lz = b * hd, h = T.h(o.x + lx * c + lz * s, o.z - lx * s + lz * c); mn = Math.min(mn, h); mx = Math.max(mx, h); }
    if (P) { o.y = Math.max(mx, P.water ? 0 : 0.3) + (P.pad ? 0.02 : 0); o.fd = clamp(o.y - mn, 0, 30); return; }
    o.y = Math.max(mx, 0.3) + (B.flat ? -0.08 : 0.04);
    o.fd = clamp(Math.ceil((o.y - mn + 0.6) * 2) / 2, 0.5, 14);
  }
  // парк: общий уровень — по дорогам вокруг; кто стоит внутри — на его уровне
  parkY0(o) {
    const L = plan(o.t), S = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = L.at(a) + 3; const y = this.ed.roads?.surf(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r); if (y != null) S.push(y); }
    if (S.length > 2) { S.sort((a, b) => a - b); return Math.max(0.4, S[S.length >> 1] - 0.04); } let h = 0, n = 0; for (let i = 0; i < 16; i++) for (const f of [0.3, 0.7]) { const a = i / 16 * Math.PI * 2, r = L.at(a) * f; h += this.ed.ter.hr(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r); n++; } return Math.max(0.4, h / n);
  }
  parkAt(x, z) { for (const p of this.parks || []) if (Math.abs(x - p.x) < p.hw + 6 && Math.abs(z - p.z) < p.hw + 6 && (p.L.inside(x - p.x, z - p.z) || p.L.apron(x - p.x, z - p.z))) return p; return null; }
  // уровень двора: по дороге у ворот, без дороги — средняя высота места
  lotY(o) {
    const L = LOTS[PROP[o.k].lot], T = this.ed.ter, c = Math.cos(o.r), s = Math.sin(o.r), at = (a, b) => [o.x + a * c + b * s, o.z - a * s + b * c];
    for (const b of [1, 2.5, 4, 6, 8]) { const y = this.ed.roads?.surf(...at(L.gate.x, L.hd + b)); if (y != null) return Math.max(y - 0.04, 0.3); }
    let h = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) h += T.hr(...at(a * L.hw, b * L.hd)); return Math.max(h / 9, 0.4);
  }
  // площадки под участками: своя карта высот не меняется — убрал дом, и земля прежняя
  pads() {
    const T = this.ed.ter; this.padC = T.corr; const N = new Map(); for (const o of this.list.values()) { const l = PROP[o.k]?.lot; if (l && !this.hid?.has(o.i)) N.set(o.i, { x: o.x, z: o.z, c: Math.cos(o.r), s: Math.sin(o.r), hw: LOTS[l].hw, hd: LOTS[l].hd, y: this.lotY(o), ...(LOTS[l].deck != null ? { dk: LOTS[l].deck, dr: LOTS[l].drop } : {}) }); else if (PROP[o.k]?.park && !this.hid?.has(o.i)) { const L = plan(o.t); N.set(o.i, { x: o.x, z: o.z, c: 1, s: 0, hw: L.max, hd: L.max, y: this.parkY0(o), L }); } }
    const O = this.padM || new Map(); if (!N.size && !O.size) return; const R = [1e9, 1e9, -1e9, -1e9], add = p => { const r = Math.hypot(p.hw, p.hd) + 46; R[0] = Math.min(R[0], p.x - r); R[1] = Math.min(R[1], p.z - r); R[2] = Math.max(R[2], p.x + r); R[3] = Math.max(R[3], p.z + r); }, eq = (a, b) => a && b && Object.keys(a).every(k => a[k] === b[k] || Math.abs(a[k] - b[k]) < 1e-3);
    for (const [i, p] of N) if (!eq(p, O.get(i))) { add(p); if (O.has(i)) add(O.get(i)); } for (const [i, p] of O) if (!N.has(i)) add(p);
    this.padM = N; T.pads = [...N.values()]; this.parks = T.pads.filter(p => p.L); if (R[0] < R[2]) this.ed.terrainChanged(R, true);
  }
  key(o) { return clamp(Math.floor((o.x - GX) / CH), 0, NC - 1) + NC * clamp(Math.floor((o.z - GZ) / CH), 0, NC - 1); }
  // модель здания (кэш по виду, размерам, этажам, зерну и глубине цоколя; крепость и площадь повторяют рельеф — для них ещё и место)
  geom(o) {
    const B = BLD[o.k], fd = o.fd ?? 1;
    const key = B.terrain ? [o.k, o.w, o.d, o.s, o.x.toFixed(1), o.z.toFixed(1), o.r.toFixed(3), o.y.toFixed(2)].join('|') : [o.k, o.w, o.d, o.f, o.s, fd].join('|');
    let G = this.cache.get(key); if (G) return G;
    const W = this.W, M = this.M, r = rngS(o.s || 1), F = KIT.frame(0, 0, 0, 1);
    if (B.terrain) { const T = this.ed.ter, c = Math.cos(o.r), s = Math.sin(o.r), y0 = o.y; W.flat = (x, z) => T.h(o.x + x * c + z * s, o.z - x * s + z * c) - y0; } else W.flat = 0;
    W.bld.length = 0; W.extraTrees.length = 0;
    const bufs = capture(W, () => B.make(W, M, F, o, r, fd));
    const trees = W.extraTrees.map(t => ({ k: t.k, x: t.x, z: t.z, s: t.s })); W.flat = 0; W.bld.length = 0; W.extraTrees.length = 0;
    const parts = [], box = new THREE.Box3();
    for (const Bf of bufs.values()) { if (!Bf.n) continue; const g = bufGeo(Bf); parts.push({ geo: g, mat: Bf.mat, shadow: Bf.shadow !== false && Bf.mat !== M.lamp }); box.union(g.boundingBox); }
    G = { parts, box, trees, key }; this.cache.set(key, G);
    return G;
  }
  add(o) { this.list.set(o.i, o); this.place(o); this.touch(o); return o; }
  remove(id) { const o = this.list.get(id); if (!o) return; if (this.selId === id) this.select(null); this.list.delete(id); this.touch(o); }
  touch(o) { if (blocks(o)) this.fields.dirty = true; if (PROP[o.k]) { if (!PROP[o.k].field) this.propsDirty = true; return; } if (NAT[o.k] || BLD[o.k].trees) this.treesDirty = true; if (!NAT[o.k]) { this.dirty.add(this.key(o)); if (o.i === this.selId) this.selShow(o); } }
  touchAll() { for (let k = 0; k < NC * NC; k++) this.dirty.add(k); this.treesDirty = this.propsDirty = this.fields.dirty = true; const o = this.list.get(this.selId); if (o && BLD[o.k]) this.selShow(o); }
  // выбранное здание рисуется отдельно: его можно двигать и крутить без пересборки участка
  select(id) {
    const prev = this.selId; if (prev === id) return; this.selId = id;
    this.selClear();
    const p = prev != null ? this.list.get(prev) : null; if (p && BLD[p.k]) this.dirty.add(this.key(p));
    const o = id != null ? this.list.get(id) : null;
    if (o && BLD[o.k]) { this.dirty.add(this.key(o)); this.selShow(o); }
  }
  selClear() { for (const m of this.selGroup.children.slice()) this.selGroup.remove(m); }
  selShow(o) {
    this.selClear(); const G = this.geom(o);
    for (const p of G.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = p.shadow; m.receiveShadow = true; this.selGroup.add(m); }
    this.selGroup.position.set(o.x, o.y, o.z); this.selGroup.rotation.y = o.r;
  }
  flush(force) {
    if (this.propsDirty || this.padM?.size && this.padC !== this.ed.ter.corr) this.pads();
    for (const k of this.dirty) this.rebuildChunk(k);
    this.dirty.clear();
    if (this.propsDirty) { this.propsDirty = false; const L = []; for (const o of this.list.values()) if (PROP[o.k] && !this.hid?.has(o.i)) L.push(o); this.props.set(L); this.ed.roads && (this.ed.roads.sigDirty = this.ed.roads.markDirty = true); }
    this.fields.flush(this.list, force);
    const now = performance.now();
    if (this.treesDirty && (force || now - this.tT > 110)) { this.treesDirty = false; this.tT = now; this.trees.set(this.treeItems()); }
    if (this.cache.size > 200) this.sweep();
  }
  treeItems() {
    const out = [], T = this.ed.ter;
    for (const o of this.list.values()) {
      if (this.hid?.has(o.i)) continue;   // при поездке: то, что оказалось на асфальте
      if (NAT[o.k]) { out.push({ kind: natKind(o), x: o.x, y: o.y, z: o.z, r: o.r, sc: o.sc }); continue; }
      if (!BLD[o.k]?.trees) continue;
      const G = this.geom(o), c = Math.cos(o.r), s = Math.sin(o.r);
      G.trees.forEach((t, i) => { const x = o.x + t.x * c + t.z * s, z = o.z - t.x * s + t.z * c, y = T.h(x, z); if (y > 0.2) out.push({ kind: t.k, x, y, z, r: (i * 2.39 + o.s) % 6.28, sc: t.s }); });
    }
    return out.concat(this.fields.trees());
  }
  rebuildChunk(k) {
    const old = this.chunks.get(k); if (old) for (const m of old) { this.group.remove(m); m.geometry.dispose(); }
    const by = new Map();
    for (const o of this.list.values()) { if (!BLD[o.k] || o.i === this.selId || this.key(o) !== k) continue;
      for (const p of this.geom(o).parts) { let L = by.get(p.mat.uuid); if (!L) by.set(p.mat.uuid, L = { mat: p.mat, shadow: p.shadow, list: [] }); L.list.push([p.geo, o]); } }
    const out = [];
    for (const L of by.values()) { const m = new THREE.Mesh(mergeXf(L.list), L.mat); m.castShadow = L.shadow; m.receiveShadow = true; this.group.add(m); out.push(m); }
    this.chunks.set(k, out);
  }
  // кэш моделей: выкидываем те, что больше не стоят на карте
  sweep() {
    const used = new Set(); for (const o of this.list.values()) if (BLD[o.k]) used.add(this.geom(o).key);
    for (const [k, G] of this.cache) if (!used.has(k)) { for (const p of G.parts) p.geo.dispose(); this.cache.delete(k); }
  }
  clear(keepCache) { this.select(null); for (const L of this.chunks.values()) for (const m of L) { this.group.remove(m); m.geometry.dispose(); } this.chunks.clear(); this.list.clear(); this.dirty.clear(); this.trees.set([]); this.props.set([]); this.propsDirty = false; this.fields.dirty = true; if (!keepCache) this.sweep(); }
  // луч → объект: здания — повёрнутый ящик модели, деревья и камни — ящик по размеру модели
  pick(ray, filter, fat = 0, gp = null) {
    let best = null, bt = 1e9; const lo = new THREE.Vector3(), ld = new THREE.Vector3(), bx = new THREE.Box3(), hit = new THREE.Vector3(), rr = new THREE.Ray();
    for (const o of this.list.values()) {
      if (PROP[o.k]?.field || filter && !filter(o)) continue;
      const dx = ray.origin.x - o.x, dz = ray.origin.z - o.z, c = Math.cos(o.r), s = Math.sin(o.r);
      lo.set(dx * c - dz * s, ray.origin.y - o.y, dx * s + dz * c); ld.set(ray.direction.x * c - ray.direction.z * s, ray.direction.y, ray.direction.x * s + ray.direction.z * c);
      if (NAT[o.k]) { const b = this.trees.bound(o); bx.min.set(-b[0], -0.5, -b[0]); bx.max.set(b[0], b[1], b[0]); }
      else if (PROP[o.k]) { const k = this.props.get(o), s = PROP[o.k].sc ? o.sc || 1 : 1; if (k) { bx.copy(k.fb); bx.min.multiplyScalar(s); bx.max.multiplyScalar(s); } else { bx.min.set(-1.5, 0, -1.5); bx.max.set(1.5, 2.5, 1.5); }
        const gx = Math.max(0, fat - (bx.max.x - bx.min.x) / 2), gz = Math.max(0, fat - (bx.max.z - bx.min.z) / 2); bx.min.x -= gx; bx.max.x += gx; bx.min.z -= gz; bx.max.z += gz; }
      else if (o.k === 'lamp') { bx.min.set(-0.7, 0, -0.7); bx.max.set(0.7, 6, 1.6); }
      else if (BLD[o.k].flat) { const [hw, hd] = dims(o); bx.min.set(-hw, -1, -hd); bx.max.set(hw, 0.6, hd); }
      else { bx.copy(this.geom(o).box); bx.min.y = Math.max(bx.min.y, -1); }
      rr.set(lo, ld); if (!rr.intersectBox(bx, hit)) continue;
      const t = hit.distanceTo(lo); if (t < bt) { bt = t; best = o; }
    }
    // поле — последним: то, что стоит на нём, выбирается раньше
    if (!best && gp) for (const o of this.list.values()) { if (!PROP[o.k]?.field || filter && !filter(o)) continue; const [hw, hd] = dims(o), dx = gp.x - o.x, dz = gp.z - o.z, c = Math.cos(o.r), s = Math.sin(o.r); if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hd) { bt = ray.origin.distanceTo(gp) + 0.5; best = o; } }
    return best ? { o: best, t: bt } : null;
  }
}

// ---------- деревья и камни: экземпляры; вблизи — модели, дальше — картинки сбоку и сверху ----------
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), SV = new THREE.Vector3(), M4 = new THREE.Matrix4(), CC = new THREE.Color();
// снимок кроны сверху (на горизонтальную плоскость на высоте кроны): в виде сверху лес не пропадает
function bakeTop(parts, rd) {
  if (!rd) return null;
  const box = new THREE.Box3(); for (const [g] of parts) { if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox); }
  const sc = new THREE.Scene(), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, S = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 1.02;
  for (const [g, m] of parts) sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: m.map || null, color: m.color, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: !!m.vertexColors, fog: false })));
  const rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 0.1, 1000); cam.up.set(0, 0, -1); cam.position.set(cx, box.max.y + 40, cz); cam.lookAt(cx, box.min.y, cz);
  const old = rd.getRenderTarget(), oc = rd.getClearColor(new THREE.Color()), oa = rd.getClearAlpha();
  rd.setRenderTarget(rt); rd.setClearColor(0x34401f, 0); rd.clear(); rd.render(sc, cam); rd.setRenderTarget(old); slim(rd, rt); rd.setClearColor(oc, oa);
  for (const o of sc.children) o.material.dispose();
  const g = new THREE.PlaneGeometry(S, S); g.rotateX(-Math.PI / 2); g.translate(cx, box.min.y + (box.max.y - box.min.y) * 0.74, cz); g.computeBoundingSphere();
  return [g, new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.5, roughness: 0.9, envMapIntensity: 0.35 })];
}
const pink = (a, b) => `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); if (diffuseColor.g > diffuseColor.r * 0.95) diffuseColor.rgb = mix(${a}, ${b}, smoothstep(0.03, 0.22, l)) * (0.55 + 2.0 * min(l, 0.24)); }`;
const PINK = pink('vec3(0.78, 0.3, 0.46)', 'vec3(1.0, 0.72, 0.82)'), PINK2 = pink('vec3(0.8, 0.52, 0.62)', 'vec3(1.0, 0.9, 0.94)');
// липа для аллей: ровный ствол, первые ветки выше машин, плотная круглая крона. Листва — те же ветки с листьями, что у дуба,
// но собранные в компактный шар (сами листья не сжимаются), нормали — от центра кроны, поэтому свет ложится мягко, пушисто
function linden([[bg, bm], [lg, lm]]) {
  lg.computeBoundingBox(); const B = lg.boundingBox, C = B.getCenter(new THREE.Vector3()), S = B.getSize(new THREE.Vector3()).multiplyScalar(0.5), y0 = B.min.y, Y = 6.5, RX = 2.35, RY = 3.1, bot = 3.9;
  const f = r => Math.min(1.02, r ** 0.72), D = new THREE.Vector3(), g = lg.clone(), P = g.attributes.position, N = g.attributes.normal, done = new Uint8Array(P.count);
  for (const T of pieces(lg)) { const V = [...new Set(T)]; let x = 0, y = 0, z = 0; for (const i of V) { x += P.getX(i); y += P.getY(i); z += P.getZ(i); } x /= V.length; y /= V.length; z /= V.length; D.set((x - C.x) / S.x, (y - C.y) / S.y, (z - C.z) / S.z); const r = D.length() || 1e-3, k = f(r) / r; const nx = D.x * k * RX, ny = Y + D.y * k * RY, nz = D.z * k * RX;
    for (const i of V) { if (done[i]) continue; done[i] = 1; const px = nx + (P.getX(i) - x) * 0.92, py = ny + (P.getY(i) - y) * 0.92, pz = nz + (P.getZ(i) - z) * 0.92; P.setXYZ(i, px, Math.max(py, 3.05), pz); D.set(px / RX, (py - Y + 0.8) / RY, pz / RX).normalize(); N.setXYZ(i, D.x * 0.8 + N.getX(i) * 0.2, D.y * 0.8 + N.getY(i) * 0.2, D.z * 0.8 + N.getZ(i) * 0.2); } }
  g.normalizeNormals(); g.boundingBox = null; g.computeBoundingSphere();
  // ствол и ветки: до кроны — вытянуты вверх, внутри кроны — поджаты под её размер
  const b = bg.clone(), Q = b.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), t = Math.min(1, y / y0), u = Math.max(0, (y - y0) / (B.max.y - y0)), w = 0.62 - 0.27 * Math.min(1, u * 3), rr = Math.hypot(x, z) * w, lim = 0.35 + 1.75 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)), q = rr > lim ? w * lim / rr : w; Q.setXYZ(i, x * q, t * bot + u * (Y + RY * 0.86 - bot), z * q); }
  b.computeVertexNormals(); b.boundingBox = null; b.computeBoundingSphere(); return [[b, bm], [g, lm]];
}
class TreeLayer {
  constructor(ed) {
    this.ed = ed; this.group = new THREE.Group(); this.K = {}; this.cx = 1e9; this.cy = 0; this.cz = 0; this.build();
  }
  // виды деревьев и камней; вызывается снова, когда догрузилась недостающая модель, — добавляет только новые
  build() {
    const ed = this.ed, n0 = Object.keys(this.K).length, R = ed.road, rd = ed.renderer, H = this.K, TK = (!H.oakA || !H.acaciaA) && R.treeKit(), PK = !H.palm && R.palmKit(), RK = !H.rock_face_01 && R.rockKit();
    const kind = (name, tiers, far, o = {}) => H[name] || (this.K[name] = { name, tiers, far: far.filter(Boolean), items: [], tierM: null, farM: [], farCap: 0, hide: null, ...o });
    if (TK) {
      for (const n of ['oakA', 'oakB', 'ash', 'birch', 'pineA', 'pineB', 'pineC', 'acaciaA', 'acaciaB', 'acaciaC', 'baobabA', 'baobabB']) { const T = TK[n]; if (!T || H[n]) continue; const pine = n.startsWith('pine');
        kind(n, [[[T.bark, T.leaf], 150, pine ? 48 : 36]], [T.imp, bakeTop([T.bark, T.leaf], rd)]);
        // осенние, заснеженные и цветущие — те же деревья с другой листвой
        const top = H[n].far[1], tint = (id, leaf, imp, glsl, key) => kind(n + id, [[[T.bark, [T.leaf[0], leaf]], 150, pine ? 48 : 36]], [[T.imp[0], imp], top && [top[0], tinted(top[1], glsl, key)]]);
        if (pine) tint('_s', T.leafS, T.impS, 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.95), 0.62);', 'snow-top');
        else if (!/^(aca|bao)/.test(n)) tint('_a', T.leafA, T.impA, '{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = l * vec3(2.3, 1.2, 0.27); }', 'aut-top');
        if (n === 'oakA' || n === 'oakB') { const q = n === 'oakA' ? 'sakura' : 'sakuraB', p = i => tinted(i, n === 'oakA' ? PINK : PINK2, q); kind(q, [[[T.bark, [T.leaf[0], p(T.leaf[1])]], 150, 48]], [[T.imp[0], p(T.imp[1])], top && [top[0], p(top[1])]]); } }
      const B = !H.bush && TK.bush; if (B) kind('bush', [[[B.bark, B.leaf], 110, 140]], [B.imp, bakeTop([B.bark, B.leaf], rd)]);
      const T = !H.olive && TK.oakA; if (T) { const top = H.oakA.far[1];
        kind('olive', [[[T.bark, [T.leaf[0], tinted(T.leaf[1], OLIVE, 'olive')]], 150, 48]], [[T.imp[0], tinted(T.imp[1], OLIVE + ' diffuseColor.rgb *= vec3(0.85, 1.0, 1.1);', 'olive-imp')], top && [top[0], tinted(top[1], OLIVE, 'olive-top')]]); }
    }
    for (const [n, q] of [['linden', 'oakA'], ['lindenB', 'ash']]) if (!H[n] && TK?.[q]) { const T = TK[q], P = linden([T.bark, T.leaf]), I = R.bakePalm(P); kind(n, [[P, 150, 48]], [I, bakeTop(P, rd)]); }
    if (PK) { const P = PK.map(([g, m]) => { const o = g.clone(), a = o.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + 2.6 * Math.min(1, a.getY(i) / 3)); o.boundingBox = null; o.computeBoundingSphere(); return [o, m]; }); kind('palmhi', [[P, 170, 48]], [R.bakePalm(P), bakeTop(P, rd)]); }
    if (PK) kind('palm', [[PK, 170, 48]], [R.palmImp, bakeTop(PK, rd)]);
    // кипарис — скачанная модель (набор pfkit); пока набор грузится, этих деревьев нет, если не загрузился — прежние
    if (!H.cypress && MODELS.has('pfkit')) { const L = raw('pfkit', 'cyp'), G = new Map(); for (const [g, m] of L || []) { const k = m.map?.uuid || m.name; if (!G.has(k)) G.set(k, [[], m]); G.get(k)[0].push(g.clone().scale(0.1, 0.1, 0.1)); } const P = [...G.values()].map(([a, m]) => { const g = a.length > 1 ? mergeGeometries(a) : a[0]; if (m.alphaTest) { m = m.clone(); m.color.multiply(new THREE.Color(1.05, 0.95, 0.5)); const N = g.attributes.normal, Q = g.attributes.position; for (let i = 0; i < N.count; i++) { V.set(Q.getX(i) * 6, 0.35 + N.getY(i) * 0.4, Q.getZ(i) * 6).normalize(); N.setXYZ(i, V.x, V.y, V.z); } } g.computeBoundingSphere(); return [g, m]; }); if (P.length) kind('cypress', [[P, 150, 48]], [R.bakePalm(P), bakeTop(P, rd)]); }
    else if (!H.cypress && !this.cypErr) loadKit('pfkit').catch(() => { this.cypErr = true; this.ed.modN = -1; });
    if (!H.cypress && this.cypErr) { const m = cypressMat(); kind('cypress', [[[[cypressGeo(10, 12, 7), m]], 320, 400]], [[cypressGeo(5, 4, 9), m]], { cyp: true }); }
    // финиковые пальмы Дубая — из набора dukit; не загрузился — вместо них обычные высокие
    if (!H.datep && MODELS.has('dukit')) for (const n of ['datep', 'datep2']) { const P = (raw('dukit', n) || []).map(([g, m]) => { g.computeBoundingSphere(); if (!m.userData.du) { m.userData.du = 1; m.color.setRGB(0.62, 0.78, 0.5); } return [g, m]; }); if (P.length) kind(n, [[P, 150, 48]], [R.bakePalm(P), bakeTop(P, rd)]); }
    else if (!H.datep && !this.dateErr) loadKit('dukit').catch(() => { this.dateErr = true; this.ed.modN = -1; });
    if (!H.datep && this.dateErr && H.palmhi) for (const n of ['datep', 'datep2']) kind(n, H.palmhi.tiers, H.palmhi.far);
    // деревья Амирсоя в снегу — из набора amkit: снег лежит на ветках сверху
    const SN = 'float up = dot(normalize(vNormal), viewMatrix[1].xyz), lu = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.92, 1.0, 0.86) * lu, 0.6), vec3(0.4, 0.43, 0.475), clamp(0.2 + smoothstep(0.0, 0.8, up) * 0.62 + smoothstep(0.03, 0.18, lu) * 0.26, 0.0, 0.9));', SF = '{ float lu = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.43, 0.475), 0.12 + 0.36 * smoothstep(0.03, 0.2, lu)); }';
    if (!H.amfir && MODELS.has('amkit')) for (const [n, k] of [['fir', 'amfir'], ['spruce', 'amspruce'], ['pine', 'ampine']]) { const P0 = raw('amkit', n) || []; for (const [g] of P0) g.computeBoundingSphere(); if (!P0.length) continue; const s = m => { const q = tinted(m, '{ ' + SN + (m.alphaTest ? ' vec2 ts = vMapUv * vec2(textureSize(map, 0)), tx = dFdx(ts), ty = dFdy(ts); diffuseColor.a *= 1.0 + 0.55 * max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty))));' : '') + ' }', m.alphaTest ? 'am-snow-n' : 'am-snow'); if (m.alphaTest) q.alphaTest = 0.3; return q; }, P = P0.map(([g, m]) => [g, s(m)]), I = R.bakePalm(P0), top = bakeTop(P0, rd); kind(k, [[P, 120, 48]], [I && [I[0], tinted(I[1], SF, 'am-far')], top && [top[0], tinted(top[1], SF, 'am-top')]]); }
    else if (!H.amfir && !this.amErr) loadKit('amkit').catch(() => { this.amErr = true; this.ed.modN = -1; });
    if (!H.amfir && this.amErr && H.pineA_s) for (const k of ['amfir', 'amspruce', 'ampine']) kind(k, H.pineA_s.tiers, H.pineA_s.far);
    if (!H.amshrub && TK?.bush) { const B = TK.bush, g = '{ float lu = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(0.16, 0.14, 0.13), vec3(0.42, 0.45, 0.49), 0.12 + 0.5 * smoothstep(0.0, 0.16, lu)); }', T = bakeTop([B.bark, B.leaf], rd); kind('amshrub', [[[B.bark, [B.leaf[0], tinted(B.leaf[1], g, 'am-frost')]], 100, 90]], [[B.imp[0], tinted(B.imp[1], g, 'am-frost-i')], T && [T[0], tinted(T[1], g, 'am-frost-t')]]); }
    if (RK) for (const n of ['namaqualand_boulder_05', 'namaqualand_boulder_02', 'coast_rocks_05', 'rock_moss_set_01', 'rock_face_01', 'mountainside', 'namaqualand_cliff_01', 'rock_face_02']) if (RK[n]) kind(n, [[RK[n].hi, 160, 40], [RK[n].lo, 2600, 400]], [], { rk: RK[n] });
    for (const k of Object.values(this.K)) { if (k.box) continue; const b = new THREE.Box3(); for (const [g] of k.tiers[0][0]) { if (!g.boundingBox) g.computeBoundingBox(); b.union(g.boundingBox); } k.box = b; }
    return Object.keys(this.K).length > n0;
  }
  has(name) { return !!this.K[name]; }
  // полуширина и высота (для выбора пальцем)
  bound(o) { const k = this.K[natKind(o)]; if (!k) return [1, 3]; const s = k.rk ? o.sc / k.rk.size.y : o.sc, b = k.box;
    return [Math.max(0.9, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * s * (k.cyp ? 0.9 : k.rk ? 0.5 : 0.3)), Math.max(1.2, (b.max.y - b.min.y) * s)]; }
  hideMat(k, m) {
    const c = m.clone(), base = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '', U = k.hide;
    c.onBeforeCompile = (sh, rd) => { if (base) base.call(c, sh, rd); else fogHook(sh); sh.uniforms.uHide3 = U;
      sh.vertexShader = 'uniform vec4 uHide3;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n if (distance(instanceMatrix[3].xyz, uHide3.xyz) < uHide3.w) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);\n#endif'); };
    c.customProgramCacheKey = () => key + '-medhide'; return c;
  }
  mat4(k, it) { const s = it.s; return M4.compose(V.set(it.x, it.y, it.z), Q.setFromEuler(E.set(0, it.r, 0)), k.cyp ? SV.set(s * 0.9, s, s * 0.9) : SV.setScalar(s)); }
  set(items) {
    for (const k of Object.values(this.K)) k.items.length = 0;
    for (const t of items) { const k = this.K[t.kind]; if (!k) continue; const s = k.rk ? t.sc / k.rk.size.y : t.sc; k.items.push({ x: t.x, y: t.y - (k.rk ? 0.25 * s : 0.08), z: t.z, r: t.r, s }); }
    for (const k of Object.values(this.K)) {
      const n = k.items.length;
      if (n && !k.tierM) { const lite = k.tiers.length > 1 ? k.tiers[1][0] : lightTree(k.tiers[0][0]); if (k.tiers.length < 2 && !k.cyp) k.tiers = [[k.tiers[0][0], 42, 14], [lite, k.tiers[0][1], k.tiers[0][2]]];
        k.shM = lite.map(([g, m]) => { const im = shadowOnly(g, m, 90); this.group.add(im); return im; }); k.tierM = k.tiers.map(([parts, , cap], ti) => parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); return im; })); }
      if (!k.far.length || (!n && !k.farCap)) continue;
      if (!k.hide) k.hide = { value: new THREE.Vector4(0, 0, 0, -1) };
      if (n > k.farCap) { const cap = Math.max(64, 2 ** Math.ceil(Math.log2(n)));
        for (const im of k.farM) { this.group.remove(im); im.dispose(); }
        k.farM = k.far.map(([g, m]) => { const im = new THREE.InstancedMesh(g, this.hideMat(k, m), cap); im.castShadow = false; im.receiveShadow = true; this.group.add(im); return im; }); k.farCap = cap; }
      for (const im of k.farM) {
        for (let i = 0; i < n; i++) { const it = k.items[i]; im.setMatrixAt(i, this.mat4(k, it)); const h = ((Math.sin(it.x * 12.9898 + it.z * 78.233) * 43758.5453) % 1 + 1) % 1; im.setColorAt(i, CC.setRGB(0.8 + h * 0.24, 0.82 + h * 0.2, 0.76 + h * 0.2)); }
        im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
      }
    }
    this.cx = 1e9;
  }
  // ближние модели вокруг камеры (по расстоянию в пространстве); картинки прячутся там, где стоят модели
  refresh(cam, force, w = null) {
    const p = cam.position; if (!force && Math.hypot(p.x - this.cx, p.y - this.cy, p.z - this.cz) < 5 && !turned(w, this.w)) return; this.w = w;
    this.cx = p.x; this.cy = p.y; this.cz = p.z;
    for (const k of Object.values(this.K)) {
      if (!k.tierM) continue;
      const n = k.items.length, T = k.tiers, cnt = T.map(() => 0), RH = T[T.length - 1][1], cand = [];
      for (let i = 0; i < n; i++) { const it = k.items[i], d2 = (it.x - p.x) ** 2 + (it.y - p.y) ** 2 + (it.z - p.z) ** 2; if (d2 < RH * RH) cand.push(d2, i); }
      const ord = []; for (let c = 0; c < cand.length; c += 2) ord.push(c); ord.sort((a, b) => cand[a] - cand[b]);
      let cover = RH, ns = 0;
      for (const c of ord) { const d2 = cand[c], it = k.items[cand[c + 1]], m = ns < 90 && d2 < 8100; if (m) { this.mat4(k, it); for (const im of k.shM) im.setMatrixAt(ns, M4); ns++; }
        if (d2 > 900 && !seen(w, it.x, it.z, k.rk ? 9 : 7)) continue;   // за спиной не рисуем
        let ti = 0; while (ti < T.length - 1 && (d2 > T[ti][1] ** 2 || cnt[ti] >= T[ti][2])) ti++;
        if (cnt[ti] >= T[ti][2] || d2 > T[ti][1] ** 2) { if (cover === RH) cover = Math.sqrt(d2); continue; }
        this.mat4(k, it); for (const im of k.tierM[ti]) im.setMatrixAt(cnt[ti], M4); cnt[ti]++; }
      k.tierM.forEach((L, ti) => { for (const im of L) { im.count = cnt[ti]; im.visible = cnt[ti] > 0; if (cnt[ti]) part(im.instanceMatrix, cnt[ti] * 16); } });
      for (const im of k.shM) setShadow(im, ns);
      if (k.hide) k.hide.value.set(p.x, p.y, p.z, cover - 0.3);
    }
  }
}
