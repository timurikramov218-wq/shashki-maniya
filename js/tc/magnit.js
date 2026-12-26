// Ташкент-Сити — гастроном Magnit Premium: первый ряд «Бульвара», сторона парка. Две витрины в тёмном алюминии под чёрными вывесками,
// каменная решётка на простенке, раздвижная дверь, за стеклом — зал: шкафы красного дерева с соусами, холодная горка с фруктами в корзинах.
// Место — по карте магазина, вид — по его фотографиям.
import { H0, rng, frame, bar, rect, box, ball, flat, area, cyl, disc, tube } from './kit.js';
import { def } from './mat.js';
import { TAN, GF } from './clas.js';
import { wall, goods, BAYD, vien } from './mari.js';
import { site } from './shops.js';

def('gLat', 'lat', { pat: 1, w: 0.17, dep: 0.05, bk: 0, sc: 0x33343a, r: 0.6, g: 0.3 });
def('mah', 'panel', { j: 0.006, jd: 0.5, tv: 0.12, g: 0.4, r: 0.32, bv: 0.6 });
const Y = H0 + 0.1, AL = 0x23272d, INK = 0x15171a, MAH = 0x5e2116, CRM = 0xe9e0c9, T0 = 4.1, T1 = 5.0, DP = 7.2, FL = 0.06;
// знак: М с молнией в двойной рамке
const sq = (a, b) => [[a, a], [b, a], [b, b], [a, b]].map(([x, y]) => [x - 0.5, y]), P5 = P => P.map(([x, y]) => [x - 0.5, y]), INKS = [
  { c: INK, z: 0.012, r: sq(0.05, 0.95), hs: [sq(0.085, 0.915)] }, { c: INK, z: 0.012, r: P5([[0.2, 0.232], [0.304, 0.232], [0.304, 0.56], [0.425, 0.36], [0.475, 0.455], [0.27, 0.715], [0.2, 0.715]]) },
  { c: INK, z: 0.012, r: P5([[0.324, 0.11], [0.535, 0.375], [0.485, 0.4], [0.667, 0.61], [0.667, 0.266], [0.773, 0.266], [0.773, 0.8], [0.81, 0.9], [0.39, 0.42], [0.445, 0.385]]) },
  { c: INK, z: 0.012, r: P5([[0.667, 0.185], [0.785, 0.185], [0.785, 0.225], [0.667, 0.225]]) }, { c: INK, z: 0.012, r: P5([[0.2, 0.775], [0.225, 0.775], [0.225, 0.75], [0.25, 0.75], [0.25, 0.775], [0.275, 0.775], [0.275, 0.8], [0.25, 0.8], [0.25, 0.825], [0.225, 0.825], [0.225, 0.8], [0.2, 0.8]]) }];
const LOGO = [{ c: CRM, r: sq(0, 1) }, ...INKS];

// бутылка соуса: корпус, горлышко, крышка, этикетка
const SAUCE = [0x8e1f16, 0xc4581c, 0xd9a52c, 0xe8dcae, 0x4b6b2a, 0x3a1d12, 0xb5301f, 0xe07f2a, 0x6d2f4a, 0xf0ead8], CAP = [0x1a1a1a, 0xc42222, 0xe9e9e9, 0x2a6b3a, 0x2f5fb0, 0xd8b23a];
function bottles(G, F, a, b, y, d, h, seed) { const r = rng(seed); let u = a; while (u < b - 0.08) { const n = 2 + (r() * 4 | 0), w = 0.062 + r() * 0.03, H = h * (0.55 + r() * 0.35), c = SAUCE[r() * 10 | 0], k = CAP[r() * 6 | 0], l = r() < 0.7 ? 0xf2efe4 : SAUCE[r() * 10 | 0]; for (let i = 0; i < n && u + w < b; i++, u += w + 0.014) { G.s('smooth', c); bar(G, F, u, u + w, y, y + H * 0.66, d - 0.07, d, 'flr'); bar(G, F, u + w * 0.3, u + w * 0.7, y + H * 0.66, y + H * 0.88, d - 0.05, d - 0.02, 'flr'); G.s('smooth', k); bar(G, F, u + w * 0.24, u + w * 0.76, y + H * 0.88, y + H, d - 0.055, d - 0.015, 'flrt'); G.s('smooth', l); rect(G, F, u + 0.006, u + w - 0.006, y + H * 0.16, y + H * 0.5, d + 0.003); } u += 0.02; } }
// шкаф красного дерева: карниз с завитком, колонки, светлые ценники на кромках полок
function cabinet(p, F, a, b, seed, gd) {
  const G = p.core, N = p.near, y1 = 2.75, D0 = 0.46; G.s('mah', MAH, 0.7, 2.6); bar(G, F, a, a + 0.12, FL, y1, 0, D0, 'flrt'); bar(G, F, b - 0.12, b, FL, y1, 0, D0, 'flrt'); G.s('smooth', 0x24100b); rect(G, F, a + 0.12, b - 0.12, FL, y1, 0.03); G.s('mah', MAH, 1.4, 0.4); bar(G, F, a, b, FL, 0.42, 0, D0, 'ft'); bar(G, F, a, b, y1 - 0.16, y1, 0, D0, 'fb'); bar(G, F, a - 0.05, b + 0.05, y1, y1 + 0.07, 0, D0 + 0.07, 'flrtb'); bar(G, F, a - 0.02, b + 0.02, y1 + 0.07, y1 + 0.16, 0, D0 + 0.03, 'flrt');
  // фронтон волной
  const c = (a + b) / 2, w = (b - a) / 2, n = 14; for (let i = 0; i < n; i++) { const x0 = c - w + 2 * w * i / n, x1 = c - w + 2 * w * (i + 1) / n, h = x => 0.16 + 0.3 * Math.max(0, Math.cos((x - c) / w * Math.PI / 2)) ** 1.6; const A = F.p(x0, y1 + 0.1, D0 - 0.06), B = F.p(x1, y1 + 0.1, D0 - 0.06); N.s('mah', MAH, 1, 0.5); N.qn(A, B, F.p(x1, y1 + h(x1), D0 - 0.06), F.p(x0, y1 + h(x0), D0 - 0.06)); N.s('mah', 0x74301f, 1, 0.5); N.qn(F.p(x0, y1 + h(x0) - 0.05, D0), F.p(x1, y1 + h(x1) - 0.05, D0), F.p(x1, y1 + h(x1), D0), F.p(x0, y1 + h(x0), D0)); }
  const m = 5; for (let i = 0; i < m; i++) { const v = 0.46 + i * 0.43; G.s('mah', MAH, 1.4, 0.4); bar(G, F, a + 0.12, b - 0.12, v - 0.035, v, 0.03, 0.4, 'ft'); G.s('white', 0xf4f3ee); bar(G, F, a + 0.13, b - 0.13, v - 0.055, v + 0.005, 0.4, 0.415, 'f'); G.s('warm', 0xffe9c4); bar(G, F, a + 0.14, b - 0.14, v + 0.375, v + 0.388, 0.33, 0.37, 'fb'); (gd ? goods : bottles)(N, F, a + 0.15, b - 0.15, v + 0.002, 0.35, 0.33, seed + i * 13); }
}
// холодная горка: наклонные белые полки, корзины с фруктами
const FRUIT = [0xc22a1e, 0xe58a1f, 0xe9c22c, 0x5f8f2a, 0x7a1f33, 0xd9531e, 0x8fae2c, 0xb3202c];
function produce(p, F, a, b) {
  const G = p.core, N = p.near, r = rng(77); G.s('white', 0xeeeeea); rect(G, F, a, b, FL, 2.45, 0.02); G.s('dark', 0x1d2126); bar(G, F, a, b, FL, 0.3, 0, 0.95, 'flrt'); bar(G, F, a, b, 2.3, 2.5, 0, 0.8, 'flrtb'); bar(G, F, a - 0.05, a, FL, 2.5, 0, 0.9, 'flrt'); bar(G, F, b, b + 0.05, FL, 2.5, 0, 0.9, 'flrt'); G.s('warm', 0xfff3dc); bar(G, F, a + 0.05, b - 0.05, 2.27, 2.3, 0.6, 0.7, 'fb');
  for (let i = 0; i < 4; i++) { const v = 0.36 + i * 0.5, d1 = 0.88 - i * 0.09, d0 = 0.06; G.s('white', 0xf6f6f2); bar(G, F, a, b, v - 0.04, v, d0, d1, 'ftb'); G.s('smooth', 0x2f5f98); bar(G, F, a, b, v - 0.055, v + 0.03, d1, d1 + 0.012, 'f'); G.s('white', 0xf8f8f4); for (let u = a + 0.12; u < b - 0.2; u += 0.42) bar(N, F, u, u + 0.12, v - 0.045, v + 0.02, d1 + 0.012, d1 + 0.016, 'f');
    for (let u = a + 0.06; u < b - 0.4; u += 0.5) { N.s('mWv', 0xa9783c, 0.09, 0.05); bar(N, F, u, u + 0.46, v, v + 0.13, d0 + 0.12, d1 - 0.04, 'flrk'); const c = FRUIT[r() * 8 | 0], q = 0.042 + r() * 0.014; N.s('smooth', c); for (let x = u + 0.05; x < u + 0.43; x += q * 2.05) for (let d = d0 + 0.2; d < d1 - 0.05; d += q * 2.05) { const e = F.p(x, v + 0.1 + r() * 0.035, d); ball(N, e[0], e[1], e[2], q, 5); } } }
}

// столик на улице, как на фото магазина: белая круглая столешница на чёрной литой ножке, чёрные стулья; k = 0 — доска с сырами, медом и лимонадом, 1 — кофе
export function gastroSet(G, k) {
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; vien(G, Math.sin(a) * 0.82, Math.cos(a) * 0.82, a + Math.PI, 0x141517, 0xe6dfd0); }
  G.s('smooth', 0x101113); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; tube(G, [[0, 0.16, 0], [Math.sin(a) * 0.14, 0.1, Math.cos(a) * 0.14], [Math.sin(a) * 0.29, 0.02, Math.cos(a) * 0.29]], 0.018, 6); ball(G, Math.sin(a) * 0.29, 0.02, Math.cos(a) * 0.29, 0.024, 6); }
  cyl(G, 0, 0, 0.1, 0.22, 0.05, 0.04, 10); cyl(G, 0, 0, 0.22, 0.6, 0.026, 0.026, 10); cyl(G, 0, 0, 0.6, 0.71, 0.03, 0.11, 10); G.s('white', 0xf4f3f0); cyl(G, 0, 0, 0.71, 0.738, 0.42, 0.425, 32); disc(G, 0, 0.738, 0, 0.425, 32);
  const y = 0.74, jar = (x, z, r, h, c, m) => { G.s('smooth', c); cyl(G, x, z, y, y + h, r, r, 12); G.s('gold', m); cyl(G, x, z, y + h, y + h + 0.014, r * 1.03, r * 1.03, 12, 't'); }, bot = (x, z, c) => { G.s('smooth', c); cyl(G, x, z, y, y + 0.13, 0.03, 0.03, 12); cyl(G, x, z, y + 0.13, y + 0.17, 0.03, 0.012, 12); cyl(G, x, z, y + 0.17, y + 0.225, 0.012, 0.012, 8); G.s('white', 0xf3f1ec); cyl(G, x, z, y + 0.035, y + 0.1, 0.031, 0.031, 12); cyl(G, x, z, y + 0.225, y + 0.236, 0.015, 0.015, 8, 't'); };
  if (k) { for (const [x, z] of [[0.21, 0.08], [-0.2, -0.1]]) { G.s('white', 0xfbfaf6); disc(G, x, y + 0.006, z, 0.075, 16); cyl(G, x, z, y, y + 0.006, 0.06, 0.075, 16); cyl(G, x, z, y + 0.006, y + 0.062, 0.024, 0.039, 14); G.s('smooth', 0xc89a6a); disc(G, x, y + 0.057, z, 0.036, 12); } G.s('smooth', 0x17181a); disc(G, 0.02, y + 0.002, 0.2, 0.07, 4); jar(0.02, -0.2, 0.03, 0.05, 0xb8742a, 0xc9a24a); return; }
  G.s('wood', 0x5b341e); cyl(G, 0.02, 0.06, y, y + 0.018, 0.165, 0.17, 24); disc(G, 0.02, y + 0.018, 0.06, 0.17, 24); const t = y + 0.018, r = rng(9); G.s('smooth', 0xefc45a); for (let i = 0; i < 9; i++) box(G, 0.04 + (r() - 0.5) * 0.12, t, 0.02 + (r() - 0.5) * 0.07, 0.02, 0.018, 0.02, r() * 3, 'flrkt'); G.s('white', 0xf7f1df); for (let i = 0; i < 5; i++) box(G, 0.09 + (r() - 0.5) * 0.06, t, 0.1 + (r() - 0.5) * 0.06, 0.036, 0.022, 0.022, r() * 3, 'flrkt'); G.s('smooth', 0xd9a65a); for (let i = 0; i < 4; i++) box(G, -0.05 + i * 0.022, t + i * 0.004, 0.15 - i * 0.006, 0.05, 0.006, 0.05, 0.4 + i * 0.2, 'flrkt'); G.s('smooth', 0x5a1a30); for (let i = 0; i < 11; i++) ball(G, -0.09 + r() * 0.06, t + 0.012 + (i > 7 ? 0.018 : 0), 0.0 + r() * 0.07, 0.013, 6); G.s('smooth', 0xf08a1e); for (let i = 0; i < 5; i++) ball(G, 0.1 + r() * 0.03, t + 0.012, -0.02 + r() * 0.03, 0.013, 6);
  jar(0, -0.09, 0.036, 0.075, 0xd98a1c, 0xd8b25a); jar(0.24, 0.17, 0.034, 0.045, 0x8a4a1c, 0xd8b25a); jar(0.06, -0.24, 0.032, 0.05, 0x9a5a24, 0xd8b25a); bot(0.2, -0.2, 0x2fb8b0); bot(-0.24, -0.12, 0xb01c3c); G.s('smooth', 0xf07fa0); cyl(G, -0.17, -0.02, y, y + 0.05, 0.034, 0.036, 12, 't');
}
// терраса: восемь столиков, вокруг — ящики из светлого известняка с лавандой; напротив двери проход
function terrace(D, p, F, L) {
  site(D); const N = p.near, G = p.core, ry = Math.atan2(F.nx, F.nz), LAV = [], free = (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([i, j]) => D.cls(x + i, z + j) === 3) && !D.circ.some(c => Math.hypot(c[0] - x, c[1] - z) < c[2] + r) && !D.wood.near(x, z, r + 0.35);
  const LP = D.part('клумбы магнит'), LG = LP.near; LP.keep = LP.solo = 1; LP.r = 160; const E = 6.45, U0 = -0.25, U1 = L + 0.45, GAP = [6.0, 7.75], box1 = (a, b, d, side) => { // ящик вдоль фасада (side = 0) или поперёк
    const m = (a + b) / 2, q = side ? F.p(d, 0, m) : F.p(m, 0, d), l = b - a - 0.1, K = side ? F.side(d, 1, a + 0.05, b - 0.05) : F.at(a + 0.05, d, l); if (![-0.35, 0, 0.35].every(k => { const v = side ? F.p(d, 0, m + k * l) : F.p(m + k * l, 0, d); return D.cls(v[0], v[2]) === 3 && !D.wood.near(v[0], v[2], 0.5); })) return;
    LG.s('stoneS', 0xdccfae, 0.9, 0.55); bar(LG, K, 0, K.len, 0, 0.56, -0.27, 0.27, 'flrk'); for (const [x0, x1, y0, y1] of [[0, K.len, 0.215, 0.27], [0, K.len, -0.27, -0.215], [0, 0.055, -0.215, 0.215], [K.len - 0.055, K.len, -0.215, 0.215]]) bar(LG, K, x0, x1, 0.5, 0.56, y0, y1, 'flrkt'); LG.s('dark', 0x17181a); for (const s of [-1, 1]) bar(LG, K, 0.05, K.len - 0.05, 0.52, 0.575, s * 0.215 - 0.008, s * 0.215 + 0.008, 'fkt'); LG.s('hedge', 0x2b2118); bar(LG, K, 0.05, K.len - 0.05, 0.5, 0.53, -0.21, 0.21, 't');
    for (let u = 0.2; u < K.len - 0.1; u += 0.27) for (const w of [-0.09, 0.09]) LAV.push(K.p(u + w * 0.6, 0.5, w)); (D.boxes ||= []).push(D.loose([q[0], q[2], side ? ry + Math.PI / 2 : ry, K.len, 0.54, 1.1], { box: 1, x: q[0], y: Y, z: q[2], r: side ? ry + Math.PI / 2 : ry, w: K.len, h: 0.58, d: 0.56, m: 130, v: 2.6 }));
  }, run = (a, b, d, side) => { const n = Math.max(1, Math.round((b - a) / 1.7)); for (let i = 0; i < n; i++) box1(a + (b - a) * i / n, a + (b - a) * (i + 1) / n, d, side); };
  let j = 0; for (const d of [2.45, 4.85]) for (const u of [1.05, 3.05, 5.05, 8.55]) { const q = F.p(u + (u < 6 && d > 3 ? -0.05 : 0), 0, d); if (!free(q[0], q[2], 0.95)) continue; D.tset.push([q[0], Y, q[2], ry + (j % 2 ? 0.75 : 0.02), 1, 4 + (j * 2 + (d > 3 ? 1 : 0)) % 3 % 2, 0]); j++; D.circ.push([q[0], q[2], 0.6, H0 - 1, 1.1]); if (j % 2) D.light(q[0], q[2], 5, '255,220,165', 0.3); }
  run(U0, GAP[0], E, 0); run(GAP[1], U1, E, 0); run(1.35, E - 0.3, U0, 1); run(1.35, E - 0.3, U1, 1);
  D.grow.push(B2 => { const r = rng(31); LAV.forEach((v, i) => { if (i % 2) B2.clump(v[0], v[1], v[2], r() * 6.28, 0.5 + r() * 0.16, 'fountain', [0.46, 0.66, 0.6]); B2.clump(v[0], v[1] + (i % 3 ? 0.03 : 0.13), v[2], r() * 6.28, 0.8 + r() * 0.24, 'salvia', i % 4 ? [0.27, 0.13, 0.62] : [0.42, 0.28, 0.72]); }); });
}
export function magnit(D) {
  const F = D.mari?.m; if (!F) return; const p = D.part('magnit'), G = p.core, N = p.near, k = F.len / Math.round(F.len / 4.4), L = k * BAYD, IN = 0.4; p.r = 190; p.rg = 200;
  const X = [[0.98, k - 0.56], [k + 0.56, 2 * k - 0.56]], O = X.map(([a, b]) => [a, b, 0, T1]); G.s('stoneS', TAN, 1.6, 0.6); wall(G, F, L, O, GF - 0.9); G.s('stoneS', TAN, 1.6, 0.6); rect(G, F, 0, L, GF - 0.9, GF);
  for (const [a, b] of X) { // откосы и ступенчатый каменный наличник
    G.s('stoneS', TAN, 1.6, 0.6); rect(G, F.side(a, 1, -IN, 0), 0, IN, 0, T1); rect(G, F.side(b, -1, -IN, 0), 0, IN, 0, T1); bar(G, F, a, b, T1, T1 + 0.01, -IN, 0, 'b'); G.s('stoneS', 0xd4c3a4, 1.6, 0.6); for (const [e, d] of [[0.14, 0.07], [0.07, 0.12]]) { bar(G, F, a - e, a, 0, T1 + e, 0, d, 'flr'); bar(G, F, b, b + e, 0, T1 + e, 0, d, 'flr'); bar(G, F, a, b, T1, T1 + e, 0, d, 'ftb'); } G.s('stoneS', 0x55524d, 1.6, 0.3); bar(G, F, a, b, 0, FL, -IN, 0.3, 'ft');
  }
  // филёнки на пилястрах; справа — высокая каменная решётка, слева — столбик узорных плиток
  N.s('stoneS', 0xd9c9ab, 1.6, 0.6); { const u = k; for (const [a, b, v0, v1] of [[u - 0.32, u - 0.27, 0.75, 5.1], [u + 0.27, u + 0.32, 0.75, 5.1], [u - 0.27, u + 0.27, 0.75, 0.8], [u - 0.27, u + 0.27, 5.05, 5.1]]) bar(N, F, a, b, v0, v1, 0.26, 0.29, 'flrtb'); }
  G.s('gLat', 0xd2cdc4, 0.24, 0.24); rect(G, F, L - 0.36, L + 0.36, 0.62, 5.3, 0.275); G.s('stoneS', 0xd9c9ab, 1.6, 0.6); for (const [a, b, v0, v1] of [[L - 0.41, L - 0.35, 0.56, 5.36], [L + 0.35, L + 0.41, 0.56, 5.36], [L - 0.35, L + 0.35, 0.56, 0.63], [L - 0.35, L + 0.35, 5.29, 5.36]]) bar(G, F, a, b, v0, v1, 0.26, 0.32, 'flrtb'); N.s('gLat', 0xd8d4cb, 0.14, 0.14); for (const v of [1.15, 1.95, 2.33, 3.2, 3.58]) rect(N, F, 0.28, 0.56, v, v + 0.28, 0.268);
  // витрины: рама, вывеска, верхние стёкла, раздвижная дверь
  X.forEach(([a, b], j) => {
    const w = b - a, m0 = a + w * (j ? 0.2 : 0.25), m1 = a + w * 0.79, B = (u0, u1, v0, v1, d0 = -0.27, d1 = -0.16, g = G) => bar(g, F, u0, u1, v0, v1, d0, d1, 'flrtbk'), gl = (u0, u1, v0, v1, d = -0.215) => { p.glass.s('smooth', 0x9fb2b8).ao(0.15); rect(p.glass, F, u0, u1, v0, v1, d); };
    G.s('dark', AL); B(a, a + 0.07, 0, T0); B(b - 0.07, b, 0, T0); for (const u of [m0, m1]) B(u - 0.035, u + 0.035, 0, T0); B(a, b, 2.72, 2.84, -0.29, -0.14); B(a, b, FL, FL + 0.08); B(a, b, T0 - 0.06, T0);
    G.s('smooth', 0x1b1e23); bar(G, F, a, b, T0, T1, -0.3, -0.06, 'fb'); G.s('dark', 0x0f1114); bar(G, F, a, b, T0, T0 + 0.03, -0.06, -0.045, 'ftb'); gl(a, b, 2.84, T0); gl(a, m0, FL, 2.72); gl(m1, b, FL, 2.72);
    // створки: в правой витрине раздвинуты, в левой закрыты
    const c = (m0 + m1) / 2, h = (m1 - m0) / 2, s = j ? h * 0.72 : 0; for (const [u0, u1] of [[m0 - s, c - s], [c + s, m1 + s]]) { G.s('dark', AL); for (const [x0, x1, y0, y1] of [[u0, u0 + 0.05, FL, 2.7], [u1 - 0.05, u1, FL, 2.7], [u0, u1, FL, 0.16], [u0, u1, 2.64, 2.7]]) bar(G, F, x0, x1, y0, y1, -0.36, -0.31, 'flrtbk'); gl(u0, u1, 0.16, 2.64, -0.335); } N.s('smooth', 0x0d0f11); bar(N, F, c - 0.09, c + 0.09, 2.74, 2.81, -0.14, -0.1, 'flrtb');
    const H = 0.74, v = T0 + 0.08, Q = { t: 0.03 }; D.signs.logo(LOGO, F, a + 0.13 + H / 2, v, -0.055, H, Q); const st = { c: '#f5f0e2', f: '600', ff: '"Avenir Next", Futura, Montserrat, "Century Gothic", sans-serif' };
    if (j) D.signs.add('MAGNIT', F, a + H + 0.3 + (w - H - 0.42) / 2, T0 + 0.09, -0.045, 0.48, { ...st, ls: 0.05, w: w - H - 0.42 }); else { D.signs.add('SELECTED PREMIUM', F, a + H + 0.24 + (w - H - 0.36) / 2, T0 + 0.46, -0.045, 0.19, { ...st, f: '700', ls: 0.12, w: w - H - 0.36 }); D.signs.add('PRODUCTS', F, a + H + 0.24 + (w - H - 0.36) / 2, T0 + 0.16, -0.045, 0.19, { ...st, f: '700', ls: 0.12 }); }
    const q = F.p((a + b) / 2, 0, 1.6); D.light(q[0], q[2], 6, '255,226,180', 0.6);
  });
  // камера наблюдения над левой витриной
  { const q = F.p(0.62, 5.15, 0.36); N.s('white', 0xf0f0ee); box(N, q[0], q[1], q[2], 0.09, 0.08, 0.2, Math.atan2(F.nx, F.nz)); N.s('dark', 0x15171a); const e = F.p(0.62, 5.19, 0.47); ball(N, e[0], e[1], e[2], 0.035, 6); }
  // ---------- зал ----------
  const u0 = 0.3, u1 = L - 0.3, d0 = -IN, TOP = 4.6, K = F.at(u0, -DP, u1 - u0), Qd = [[u0, d0], [u1, d0], [u1, -DP], [u0, -DP]].map(([u, d]) => { const q = F.p(u, 0, d); return [q[0], q[2]]; }), R = area(Qd) < 0 ? Qd.reverse() : Qd; G.s('stoneS', 0xcfc6b6, 1.2, 1.2); flat(G, R, Y + FL); G.s('white', 0xf2eee4); flat(G, R, Y + TOP, false);
  G.s('white', 0xe8dcc4); rect(G, K, 0, K.len, FL, TOP); const S0 = F.side(u0, 1, -DP, d0), S1 = F.side(u1, -1, -DP, d0); for (const s of [S0, S1]) rect(G, s, 0, s.len, FL, TOP); { const q = F.p(u1, 0, d0), e = F.p(u0, 0, d0), I = frame([q[0], q[2]], [e[0], e[2]], F.y); wall(G, I, I.len, X.map(([a, b]) => [u1 - b, u1 - a, 0, T1]).reverse().map(x => [x[0], x[1], 0, TOP]), TOP, 0, 0); }
  G.s('white', 0xf7f3ea); for (const s of [K, S0, S1]) { bar(G, s, 0, s.len, TOP - 0.22, TOP, 0, 0.1, 'fb'); bar(G, s, 0, s.len, TOP - 0.12, TOP, 0, 0.2, 'fb'); }
  G.s('warm', 0xffe8c2); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const q = F.p(u0 + (u1 - u0) * (i + 0.5) / 4, 0, d0 - 1.2 - j * 2.1); box(G, q[0], Y + TOP - 0.02, q[2], 0.16, 0.02, 0.16, 0, 'b'); } for (const j of [1, 3, 5]) for (const u of [2.2, 6.6]) { const q = F.p(u, 0, d0 - j); D.light(q[0], q[2], 4.5, '255,224,176', 0.8); }
  const n = 4, w = K.len / n; for (let i = 0; i < n; i++) cabinet(p, K, i * w + 0.1, (i + 1) * w - 0.1, 300 + i * 71, i % 2); { const s = S1; cabinet(p, s, 0.6, 2.5, 911, 1); cabinet(p, s, 2.7, 4.6, 957, 0); } produce(p, S0, 0.7, 5.6);
  // шкаф напротив двери, остров с орехами и касса
  { const c = (X[1][0] + X[1][1]) / 2 + 0.1, C = F.at(c - 0.95, -3.1, 1.9); cabinet(p, C, 0, 1.9, 515, 1); G.s('mah', MAH, 0.7, 2.6); bar(G, C, 0, 1.9, FL, 2.9, -0.04, 0, 'k'); }
  { const c = (X[0][0] + X[0][1]) / 2, C = F.at(c - 0.9, -2.9, 1.8); G.s('mah', 0x6b3a22, 0.6, 1); bar(G, C, 0, 1.8, FL, 0.92, 0, 0.8, 'flrk'); G.s('stoneS', 0xe6e0d4, 2, 1); bar(G, C, -0.04, 1.84, 0.92, 0.97, -0.04, 0.84, 'flrtk'); const r = rng(5); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { N.s('smooth', [0xd9b47a, 0x7a3a2a, 0xc98f4f, 0xe8d3a0][r() * 4 | 0]); bar(N, C, 0.08 + i * 0.19, 0.22 + i * 0.19, 0.97, 1.16, 0.12 + j * 0.34, 0.2 + j * 0.34, 'flrt'); N.s('white', 0xeeeae2); bar(N, C, 0.08 + i * 0.19, 0.22 + i * 0.19, 1.1, 1.18, 0.115 + j * 0.34, 0.205 + j * 0.34, 'flrt'); } }
  // кадки с зеленью у витрин
  const P = [[X[0][0] + 0.45, 0.62], [X[1][0] - 0.05, 0.62], [X[1][1] + 0.05, 0.62]]; for (const [u, d] of P) { const q = F.p(u, 0, d); G.s('smooth', 0x2a2d31); bar(G, F, u - 0.28, u + 0.28, 0, 0.42, d - 0.24, d + 0.24, 'flrtk'); D.circ.push([q[0], q[2], 0.36, H0 - 1, 1.6]); } D.grow.push((B2, sh) => { for (const [u, d] of P) { const q = F.p(u, 0, d); sh('boxS', q[0], Y + 0.36, q[2], 0.62); } }); terrace(D, p, F, L);
}
