// Заправка с автосервисом: модель models/r_azs.glb (навес с колонками и автосервис, готовит tools/prep_azs.mjs), здесь — площадка,
// разметка, вывески, табло с ценами и свет. Начало координат — середина участка, дорога со стороны +z.
import { strip } from './fuel.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIVE } from './anim.js';
import { roadPad } from '../roadtex.js';
import { once } from '../mem.js';

const HP = Math.PI / 2, BLUE = 0x1254b0, WHITE = 0xe9ecef, KERB = 0xc9ccd0, DARK = 0x26292e;
// open — участок без забора и ворот; gate — где дорога: по ней берётся высота площадки
export const AZS = { hw: 33, hd: 20, h: () => 0, open: true, gate: { x: -16 }, doors: [], clear: [] };
const ISL = [[-18.1, -13.9, 17.2, 19.8], [4, 30, 18, 19.8]];   // островки между въездами

// все надписи — на одной картинке: один вызов рисования на заправку
let AT = null; const FONT = (px, w = 900) => `${w} ${px}px "Arial Narrow", Arial, "Helvetica Neue", sans-serif`;
const REG = { brand: [0, 0, 1024, 176], srv: [0, 180, 1024, 140], tyre: [0, 324, 660, 100], shop: [664, 324, 360, 100], price: [0, 430, 280, 594], n1: [300, 440, 120, 120], n2: [430, 440, 120, 120], n3: [560, 440, 120, 120], n4: [690, 440, 120, 120], n5: [820, 440, 120, 120], n6: [300, 570, 120, 120] };
function atlas() {
  if (AT) return AT; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), txt = (s, x, y, w, px, col, al = 'left', wt = 900) => { g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.font = FONT(px, wt); const k = Math.min(1, w / g.measureText(s).width); g.save(); g.translate(x, y); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); };
  // знак: две полосы и перестроение между ними
  const logo = (x, y, s, a, b) => { g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.fillStyle = a; g.beginPath(); g.arc(50, 50, 48, 0, 7); g.fill(); g.strokeStyle = b; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(30, 78); g.lineTo(30, 62); g.bezierCurveTo(30, 44, 68, 52, 68, 34); g.lineTo(68, 26); g.moveTo(54, 38); g.lineTo(68, 23); g.lineTo(82, 38); g.stroke(); g.restore(); };
  g.clearRect(0, 0, 1024, 1024); logo(6, 6, 164, '#fff', '#1254b0'); txt('МАНИЯ', 200, 96, 815, 200, '#fff'); for (const [k, s, px] of [['srv', 'АВТОСЕРВИС', 132], ['tyre', 'ШИНОМОНТАЖ', 92], ['shop', 'МАГАЗИН', 86]]) { const [a, b, w, h] = REG[k]; g.fillStyle = '#1254b0'; g.fillRect(a, b, w, h); txt(s, a + w / 2, b + h * 0.54, w * 0.9, px, '#fff', 'center'); }
  const [px, py, pw, ph] = REG.price; g.fillStyle = '#1254b0'; g.fillRect(px, py, pw, ph); logo(px + 85, py + 14, 110, '#fff', '#1254b0'); txt('МАНИЯ', px + pw / 2, py + 156, pw - 40, 62, '#fff', 'center');
  [['92', '10 400'], ['95', '12 700'], ['98', '14 900'], ['ДТ', '11 800']].forEach(([a, b], i) => { const y = py + 196 + i * 98; g.fillStyle = '#0b0e13'; g.fillRect(px + 12, y, pw - 24, 88); txt(a, px + 24, y + 47, 70, 60, '#fff'); txt(b, px + pw - 24, y + 47, 160, 62, '#ffd24a', 'right', 700); });
  for (let i = 1; i < 7; i++) { const [x, y] = REG['n' + i]; g.fillStyle = '#1254b0'; g.beginPath(); g.arc(x + 60, y + 60, 58, 0, 7); g.fill(); txt(String(i), x + 60, y + 66, 90, 92, '#fff', 'center'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; once(t); const m = AT = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12, roughness: 0.5, alphaTest: 0.5 }); LIVE.push((q, n) => { m.emissiveIntensity = 0.12 + n * 1.15; }); return m;
}
// вывеска из картинки: h — высота, ширина — по картинке; ry — куда смотрит, tilt — наклон вниз
const sign = (k, h, x, y, z, ry = 0, tilt = 0) => { const [a, b, w, q] = REG[k], g = new THREE.PlaneGeometry(h * w / q, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (a + 1 + u.getX(i) * (w - 2)) / 1024, 1 - (b + 1 + (1 - u.getY(i)) * (q - 2)) / 1024); return g.rotateX(tilt).rotateY(ry).translate(x, y, z); };
let PM = null; const glow = () => { if (PM) return PM; const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), r = q.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.55, '#8a8a8a'); r.addColorStop(1, '#000'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); const m = PM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xe6f0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); LIVE.push((t, n) => { m.opacity = n * 0.36; m.visible = n > 0.02; }); return m; };

export function azs({ Kit, mat, raw, H }) {
  const asph = () => { const m = mat('azsasph', {}); return m.userData.rp ? m : (m.userData.rp = 1, roadPad(m, 1.15)); };
  return {
    MAKE: { azs() {
      let M = raw('r_azs', 'azs'); if (!M) return null; M = strip(M); const K = new Kit(), G = [], S = [], P = []; K.B = []; const { hw, hd } = AZS, line = (w, d, x, z, c = WHITE, r = 0) => K.box(w, 0.012, d, x, 0.066, z, c, r);
      const A = new THREE.BoxGeometry(hw * 2, 0.5, hd * 2).translate(0, -0.19, 0), u = A.attributes.uv, p = A.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5);
      // бордюр по трём сторонам и островки у дороги
      K.box(hw * 2, 0.2, 0.3, 0, 0.1, -hd + 0.15, KERB); for (const q of [-1, 1]) K.box(0.3, 0.2, hd * 2 - 1, q * (hw - 0.15), 0.1, -0.5, KERB);
      for (const [a, b, c, d] of ISL) { K.box(b - a, 0.22, d - c, (a + b) / 2, 0.11, (c + d) / 2, KERB); K.box(b - a - 0.4, 0.06, d - c - 0.4, (a + b) / 2, 0.22, (c + d) / 2, 0x4f7a3c); }
      const [ia, ib, ic, id] = ISL[1]; for (let i = 0; i < 9; i++) H.bush(K, ia + 1.6 + i * (ib - ia - 3.2) / 8, 0.2, (ic + id) / 2, 0.5, 0.75, H.GREEN[i % 3], i); H.bed(K, -17.25, 18.5, 1, 1.7, 0.2, [0xf4f1ee, 0x4f86e0], 2); H.bed(K, -14.75, 18.5, 1, 1.7, 0.2, [0xf4f1ee, 0x4f86e0], 4);
      // живая изгородь сзади и слева
      for (let i = 0; i < 24; i++) H.bush(K, -31.6 + i * 1.45, 0.05, -19.1, 0.75, 1.5 + (i * 0.37 % 1) * 0.35, H.GREEN[i % 3], i); for (let i = 0; i < 9; i++) H.bush(K, -32.1, 0.05, -17 + i * 1.5, 0.7, 1.45 + (i * 0.53 % 1) * 0.35, H.GREEN[(i + 1) % 3], i + 30);
      // парковка за навесом, стрелки, край проезда
      for (let i = 0; i <= 11; i++) line(0.12, 5, -29.8 + i * 2.8, -15.6); line(31, 0.12, -14.4, -13.1); K.box(0.9, 0.09, 0.09, -28.4, 0.1, -17.6, KERB); for (let i = 1; i < 11; i++) K.box(1.7, 0.1, 0.16, -28.4 + i * 2.8, 0.11, -17.5, WHITE);
      const arrow = (x, z, r) => { const c = Math.cos(r), s = Math.sin(r), at = (a, b) => [x + a * c + b * s, z - a * s + b * c], put = (w, d, a, b, q) => { const [X, Z] = at(a, b); line(w, d, X, Z, WHITE, r + q); }; put(0.22, 2.2, 0, 0.2, 0); put(0.22, 1.15, 0.36, -0.75, 0.75); put(0.22, 1.15, -0.36, -0.75, -0.75); };
      arrow(-26, 16.4, 0); arrow(-6, 16.4, Math.PI); for (const x of [-19.8, -12.2]) { arrow(x, 12, 0); arrow(x, -4.6, 0); } arrow(-27.6, -8.6, HP); for (const x of [-23.6, -16, -8.4]) for (const q of [-1, 1]) line(0.1, 6.4, x + q * 1.15, 4, 0xf0c22e);
      // светильники под навесом
      for (const x of [-26.5, -19.8, -12.2, -5.5]) for (const z of [1.6, 6.4]) { K.box(1.3, 0.08, 1.3, x, 6.08, z, 0x9aa0a8); G.push(new THREE.BoxGeometry(1.1, 0.05, 1.1).translate(x, 6.02, z)); }
      const disc = (w, d, x, z) => P.push(new THREE.PlaneGeometry(w, d).rotateX(-HP).translate(x, 0.085, z)); disc(38, 20, -16, 4); disc(34, 13, 18, 14); disc(30, 14, -16, -13);
      // фонари на парковке
      for (const x of [-31.6, -16, 0]) { K.cyl(0.07, 0.05, 5.4, x, 0.05, -18.6, DARK, 10); K.box(0.3, 0.1, 1.3, x, 5.45, -18.1, DARK); G.push(new THREE.BoxGeometry(0.22, 0.04, 1).translate(x, 5.39, -18)); }
      // табло с ценами: видно с обеих сторон дороги
      const tx = -16, tz = 18.6; K.box(0.62, 7.4, 2.5, tx, 3.9, tz, BLUE); K.box(0.66, 0.5, 2.6, tx, 0.42, tz, DARK); for (const q of [-1, 1]) { const g = sign('price', 4.9, tx + q * 0.32, 5.05, tz, q * HP); S.push(g); }
      // вывески
      S.push(sign('brand', 1.15, -16, 7.13, 9.13), sign('brand', 1.15, -16, 7.13, -1.13, Math.PI), sign('brand', 0.95, -2.18, 7.1, 4, HP, 0.52), sign('brand', 0.95, -29.82, 7.1, 4, -HP, 0.52));
      S.push(sign('srv', 1.3, 22.2, 5.62, 9.44), sign('shop', 1.05, 8.6, 4.98, 13.14), sign('tyre', 1, 32.05, 4.2, 0, HP)); [-23.6, -16, -8.4].forEach((x, i) => { S.push(sign('n' + (i * 2 + 1), 0.62, x, 5.35, 5.72), sign('n' + (i * 2 + 2), 0.62, x, 5.35, 2.28, Math.PI)); });
      // мелочи у автосервиса: шины, баллон с воздухом, урны
      for (const [x, z, n] of [[30.6, 10.2, 4], [31.4, 10.4, 3], [30.9, 11.2, 2]]) for (let i = 0; i < n; i++) K.add(new THREE.TorusGeometry(0.27, 0.12, 8, 18).rotateX(HP).translate(x, 0.17 + i * 0.23, z), 0x17181a); K.box(0.7, 1.5, 0.5, 2.1, 0.8, 9.6, BLUE); K.box(0.5, 0.35, 0.03, 2.1, 1.25, 9.86, DARK); K.add(new THREE.TorusGeometry(0.2, 0.03, 6, 16).translate(2.1, 0.75, 9.88), DARK); for (const x of [3.2, -1]) { K.cyl(0.24, 0.27, 0.8, x, 0.05, x > 0 ? 14 : 9.9, DARK, 12); K.cyl(0.29, 0.29, 0.06, x, 0.85, x > 0 ? 14 : 9.9, BLUE, 12); }
      return [...M, [A, asph()], K.out(), [mergeGeometries(K.B), H.leaves()], [mergeGeometries(S), atlas()], [mergeGeometries(G), H.night('azslamp', 0xf2f6ff, 3)], [mergeGeometries(P), glow()]];
    } },
    PROPS: { e_azs: { n: 'Заправка с автосервисом', c: 'bld', make: 'azs', kit: 'r_azs', lot: 'azs', bld: true, full: true } },
  };
}

// ---------- заправки в городе игрока: четыре, по разным краям карты ----------
const SITES = [[865.9, 797, -1.581], [420.5, -823, 3.016], [-858.9, 720.8, 1.612], [-854.5, -749.3, 2.69]];
// сначала их было семь, слишком близко друг к другу: лишние убираются, а деревья и мелочи с их мест возвращаются
const OFF = [[92.1, -894.3], [937.5, -279.9], [-391.9, 847], [512.9, 480.7]];
const BACK = [["palm",124.2,-912.2,6.238,0,0,0,0,0.88,2],["palm",116.8,-909.4,5.581,0,0,0,0,1,4],["palm",108.7,-895.1,3.011,0,0,0,0,0.99,3],["palm",91.9,-916.5,5.421,0,0,0,0,0.87,4],["palm",70.8,-902.5,4.994,0,0,0,0,1.01,4],["bush",67.5,-881.6,5.667,0,0,0,0,1.31,1],["palm",84.3,-882,4.47,0,0,0,0,0.88,1],["palm",122.7,-886.6,5.555,0,0,0,0,1.11,1],["palm",114.2,-918.7,5.987,0,0,0,0,1.13,3],["palm",56.7,-892.2,5.69,0,0,0,0,1.02,4],["palm",80.5,-901.9,5.245,0,0,0,0,0.86,1],["palm",96.9,-895.6,3.544,0,0,0,0,1.13,3],["palm",127.9,-896.5,4.307,0,0,0,0,0.96,2],["palm",102,-887.1,4.409,0,0,0,0,0.99,2],["oak",506.6,482.8,1.876,0,0,0,0,0.73,2],["pine",512.8,474.6,0.456,0,0,0,0,0.95,4],["pine",486.5,464.2,2.158,0,0,0,0,0.85,1],["pine",494.5,475.8,4.006,0,0,0,0,0.95,0],["pine",503.4,489.1,2.718,0,0,0,0,1.07,5],["pine",504.8,475.4,2.747,0,0,0,0,1.07,0],["bush",492.3,455,5.014,0,0,0,0,1.76,5],["pine",518.4,462.2,4.402,0,0,0,0,0.86,2],["pine",487.1,477.9,1.4,0,0,0,0,0.84,1],["pine",511.6,487.6,4.891,0,0,0,0,0.99,4],["pine",492.9,450.1,2.834,0,0,0,0,1.1,1],["pine",507.9,461.3,1.734,0,0,0,0,0.92,3],["pine",521.9,478.3,2.004,0,0,0,0,1.12,3],["pine",475.5,470.8,4.191,0,0,0,0,0.78,0],["pine",504.5,498.9,1.983,0,0,0,0,1.04,4],["pine",539.4,488.5,5.211,0,0,0,0,0.88,3],["bush",521.7,487.1,0.752,0,0,0,0,1.86,2],["pine",523.4,471.1,5.241,0,0,0,0,0.95,2],["pine",532.7,505.3,6.012,0,0,0,0,0.81,0],["pine",522.6,492.9,3.126,0,0,0,0,0.81,2],["pine",500.7,445.1,1.012,0,0,0,0,0.92,1],["pine",520.9,501,1.45,0,0,0,0,1.04,0],["pine",521.1,509.2,0.773,0,0,0,0,0.92,4],["oak",502.6,466.6,4.583,0,0,0,0,0.85,4],["olive",498.6,460.5,3.271,0,0,0,0,0.53,2],["oak",532.6,483.2,1.866,0,0,0,0,0.86,3],["olive",-404.2,854.4,1.498,0,0,0,0,0.39,2],["olive",-371.5,857.1,3.797,0,0,0,0,0.51,5],["olive",-371.1,869.1,1.281,0,0,0,0,0.52,4],["olive",-402.7,839.9,5.963,0,0,0,0,0.39,1],["olive",-371.5,835.8,5.011,0,0,0,0,0.56,5],["olive",-403.2,814.6,4.487,0,0,0,0,0.4,5],["olive",-420.3,834.2,2.806,0,0,0,0,0.52,3],["olive",-359.9,852.4,5.262,0,0,0,0,0.54,0],["olive",-381.2,859.1,0.526,0,0,0,0,0.45,2],["olive",-405.9,827.7,3.196,0,0,0,0,0.39,1],["olive",-392.1,868.3,0.47,0,0,0,0,0.41,0],["olive",-383.8,873.2,5.981,0,0,0,0,0.41,0],["olive",-361.8,844.3,5.434,0,0,0,0,0.39,1],["c_bike1",108.3,-877,-1.368,0,0,0,0,1,0],["c_bench2",97.1,-874.4,0.22,0,0,0,0,1,0],["c_dump2",83.9,-871.4,0.22,0,0,0,0,1,0],["c_meter",96.4,-871.4,0.22,0,0,0,0,1,0],["c_can",546.6,482.3,2.45,0,0,0,0,1,0],["c_mail2",535.3,473,2.45,0,0,0,0,1,0],["c_bike1",526.7,465.8,-2.404,0,0,0,0,1,0],["c_bench2",517,456.1,2.361,0,0,0,0,1,0],["pine",935.9,-269.7,1.254,0,0,0,0,0.95,2],["pine",923.9,-283.4,2.099,0,0,0,0,1.05,0],["pine",932.4,-253.3,2.107,0,0,0,0,0.83,2],["pine",934.4,-278,4.284,0,0,0,0,0.83,1],["pine",935.6,-292.1,5.642,0,0,0,0,1.12,5],["pine",930.8,-284.2,4.315,0,0,0,0,1,4],["pine",936.8,-301.1,0.238,0,0,0,0,1.03,0],["pine",946.2,-290.8,4.434,0,0,0,0,0.88,3],["bush",956.6,-282.6,3.988,0,0,0,0,1.31,4],["pine",946.3,-276.3,2.567,0,0,0,0,0.78,1],["pine",955.9,-272.6,4.463,0,0,0,0,0.9,1],["pine",955,-299.6,1.405,0,0,0,0,0.83,2],["pine",920.5,-268.1,0.367,0,0,0,0,1.04,4],["pine",927,-309,5.676,0,0,0,0,0.98,0],["pine",920.4,-310.7,0.121,0,0,0,0,0.88,4],["pine",925.9,-294.2,0.399,0,0,0,0,0.87,0],["pine",954,-256.5,1.508,0,0,0,0,1.11,4],["pine",949.3,-306.6,3.104,0,0,0,0,0.84,1],["pine",932.7,-261.7,4.139,0,0,0,0,0.94,2],["pine",936.9,-311.1,3.107,0,0,0,0,1.11,1],["pine",943,-255.4,1.782,0,0,0,0,0.95,4],["pine",947.7,-260.7,4.974,0,0,0,0,0.88,0],["s_deer",-416.1,851.4,0.876,0,0,0,0,1,0]];
// was — какая расстановка уже есть на карте: 0 — никакой, 1 — семь заправок
export function azsUp(ed, T, was = 0) {
  const W = ed.objs.list, all = () => [...W.values()], near = (o, [x, z], r) => Math.hypot(o.x - x, o.z - z) < r; let n = 0, sites = SITES; ed.push();
  if (was) {
    for (const p of OFF) for (const o of all()) if (o.k === 'e_azs' && near(o, p, 6)) { ed.objs.remove(o.i); n++; const H = all().filter(q => near(q, p, 90) && (T.BLD[q.k] || T.PROP[q.k]?.bld)); for (const [k, x, z, r, s, w, d, f, sc, v] of BACK) if (near({ x, z }, p, 60) && (T.NAT[k] || T.PROP[k]) && !H.some(q => near(q, [x, z], 12))) { if (T.PROP[k] && !T.kitReady(T.PROP[k])) ed.needKit(T.kitOf(T.PROP[k])); ed.objs.add({ i: ed.oid++, k, x, z, r, s, w, d, f, sc, v }); } }
    sites = SITES.slice(1, 2);
  } else for (const o of all()) if (o.k === 'b_gas') ed.objs.remove(o.i);
  for (const [x, z, r] of sites) {
    if (all().some(o => o.k === 'e_azs' && near(o, [x, z], 500))) continue;
    const c = Math.cos(r), s = Math.sin(r), loc = o => { const X = o.x - x, Z = o.z - z; return [X * c - Z * s, X * s + Z * c]; }, small = [], green = []; let ok = ed.ter.hr(x, z) > 0.4 && [-20, 0, 20].every(a => ed.roads.surf(x + a * c + (AZS.hd + 4) * s, z - a * s + (AZS.hd + 4) * c) != null);
    for (const o of all()) { if (Math.hypot(o.x - x, o.z - z) > 160) continue; const [a, b] = loc(o), P = T.PROP[o.k], d = T.dims(o), R = Math.hypot(d[0], d[1]); if (T.NAT[o.k] || P?.c === 'nat') { if (Math.abs(a) < AZS.hw + 2.5 && b > -AZS.hd - 2.5 && b < AZS.hd + 1) green.push(o); continue; }
      if (o.k === 'p_gantry' || o.k === 'p_led') continue; if (o.k === 'c_plant' && b > AZS.hd - 1.2 && (Math.abs(a) > AZS.hw - 0.5 || ISL.some(q => a > q[0] - 0.5 && a < q[1] + 0.5))) continue;   // клумбы вдоль дороги мешают только на въезде
      if (Math.abs(a) > AZS.hw + Math.min(R, 40) || Math.abs(b) > AZS.hd + Math.min(R, 40)) { if (Math.abs(a) < AZS.hw && b > 0 && b < AZS.hd + 5 && R < 2 && !ISL.some(q => a > q[0] && a < q[1])) small.push(o); continue; }
      if (T.BLD[o.k] || P?.bld || P?.field || R > 3) { ok = false; break; } small.push(o); }
    if (!ok) continue; for (const o of [...small, ...green]) ed.objs.remove(o.i); ed.objs.add({ i: ed.oid++, k: 'e_azs', x, z, r, s: 0, w: 0, d: 0, f: 0, sc: 1, v: 0 }); n++;
  }
  if (!T.kitReady(T.PROP.e_azs)) ed.needKit(T.kitOf(T.PROP.e_azs)); ed.objs.propsDirty = ed.objs.treesDirty = true; ed.changed(); return n;
}
