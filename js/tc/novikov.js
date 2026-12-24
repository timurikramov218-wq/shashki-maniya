// Ташкент-Сити — двухэтажный ресторан между гостиницей и подъездной петлёй: белый камень, высокие арки в глубоких чёрных рамах, внизу зал за стеклом
// и чёрные маркизы, наверху открытая веранда со столами, сзади патио под белыми зонтами, перед входом сад с фигурными деревьями.
// Пропорции — по фотографиям с сайта ресторана, название — обычными буквами.
import { H0, Geo, frame, frAt, quad, rect, bar, box, cyl, tube, disc, flat, off, ball, len2 } from './kit.js';
import { def } from './mat.js';
import { chair, site } from './shops.js';

export const NOV = 99000001;
def('novG', 'glass', { mv: 0.045, mh: 0.03, sp: 0, f0: 0.12, tilt: 0.003, lit: 1, bl: 0, le: 1.5, dk: 0, rd: 8, fr: 0x141517, sc: 0x141517, int: 4, lc: 0xffc987 });
def('novU', 'glass', { mv: 0.04, mh: 0.03, sp: 0, f0: 0.3, tilt: 0.004, lit: 1, bl: 0.35, le: 1.1, dk: 0.2, rd: 6, fr: 0x141517, sc: 0x141517, int: 1, lc: 0xffd9a4 });
def('terra', 'panel', { j: 0.008, jd: 0.4, tv: 0.2, g: 0.4, r: 0.6, bv: 0.6 });
const T = [0.0792, -0.99686], N = [0.99686, 0.0792], LEN = 35.6, DEP = 21.5, S0 = [172.3, 311.9], Y = H0 + 0.12, TOP = 12.6, FL = 5.35, CEIL = 10.75, WH = 0xeceae4, BK = 0x17181a, VER = 7.6;
const at = (u, d) => [S0[0] + T[0] * u + N[0] * d, S0[1] + T[1] * u + N[1] * d];                       // u — с юга на север вдоль фасада, d — от фасада к петле
export const RING = [at(0, 0), at(LEN, 0), at(LEN, -DEP), at(0, -DEP)];
const FU = 'Futura, "Avenir Next", "Century Gothic", Montserrat, sans-serif', RED = 0xd0202c;
const W = 2.3, n = 1, APX = 9.7;                                                                      // широкая и узкая арка — полуширина; верх у всех один
// арка: [середина, полуширина, вид]: o — наверху открытая веранда, g — стекло; e — вход
const FRONT = [[4.1, W, 'o'], [9, n, 'o'], [12.6, n, 'o'], [17.55, 2.35, 'e'], [23.9, W, 'o'], [28.8, n, 'o'], [32.4, n, 'o']], BACK = [[3.85, W, 'g'], [8.75, n, 'g'], [12.35, n, 'g'], [17.8, W, 'g'], [23.25, n, 'g'], [26.85, n, 'g'], [31.75, W, 'g']];

// многоугольник на стене: рисунок привязан к метрам стены
const poly = (G, F, P, d, u0 = 0, v0 = 0, back = false) => { const cw = G.k[1] / 20, ch = G.k[2] / 20, i = G.n, m = back ? F.n.map(v => -v) : F.n; for (const [u, v] of P) G.v(...F.p(u, v, d), ...m, (u - u0) / cw, (v - v0) / ch, 1); for (let k = 1; k + 1 < P.length; k++) back ? G.t(i, i + k + 1, i + k) : G.t(i, i + k, i + k + 1); };
// контур арки слева направо: низ, дуга, низ
const arc = (c, r, v0, k = r > 1.5 ? 20 : 12) => [[c - r, v0], ...Array.from({ length: k + 1 }, (_, i) => { const a = Math.PI * (1 - i / k); return [c + Math.cos(a) * r, APX - r + Math.sin(a) * r]; }), [c + r, v0]];
// стена с арками от v0 до v1; back — изнанка (внутри веранды)
function wall(G, F, L, A, v0, v1, d, back) {
  let u = 0; const e = back ? 0.025 : 0.06; for (const [c, r0] of [...A, [L + 1e3, 0]]) { const r = r0 + e; const a = Math.min(L, c - r); if (a - u > 0.01) poly(G, F, [[u, v0], [a, v0], [a, v1], [u, v1]], d, 0, 0, back); if (c > L) break; const P = arc(c, r, v0); for (let i = 1; i + 2 < P.length; i++) poly(G, F, [P[i], P[i + 1], [P[i + 1][0], v1], [P[i][0], v1]], d, 0, 0, back); u = c + r; }
}
// чёрная рама: выступает наружу на 0,3 и уходит внутрь на глубину стены
function hoop(G, F, c, r, v0) {
  const A = arc(c, r, v0), P = A.map(([u, v], i) => { const t = i === 0 ? [-1, 0] : i === A.length - 1 ? [1, 0] : [(u - c) / r, (v - (APX - r)) / r]; return [u - t[0] * 0.015, v - t[1] * 0.015]; }), Q = A.map(([u, v], i) => { const s = i === 0 || i === P.length - 1 ? [i ? 1 : -1, 0] : [(u - c) / r, (v - (APX - r)) / r]; return [u + s[0] * 0.13, v + s[1] * 0.13, s[0], s[1]]; }); G.s('smooth', BK);
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], e = Q[i], f = Q[i + 1], nn = (q, s) => [F.tx * q[2] * s, q[3] * s, F.tz * q[2] * s]; G.q(F.p(a[0], a[1], 0.3), F.p(b[0], b[1], 0.3), F.p(f[0], f[1], 0.3), F.p(e[0], e[1], 0.3), F.n, 0, 0, 1, 1); G.q(F.p(a[0], a[1], -0.62), F.p(b[0], b[1], -0.62), F.p(b[0], b[1], 0.3), F.p(a[0], a[1], 0.3), nn(e, -1), 0, 0, 1, 1, nn(f, -1)); G.q(F.p(e[0], e[1], 0.3), F.p(f[0], f[1], 0.3), F.p(f[0], f[1], -0.02), F.p(e[0], e[1], -0.02), nn(e, 1), 0, 0, 1, 1, nn(f, 1)); }
}
// «Cafe» — росчерк в три линии: точки в долях высоты букв названия, начало — низ середины слова; между точками плавная кривая
const HAND = [[[-0.27,0.68],[-0.77,0.62],[-1.5,0.29],[-2.15,-0.18],[-2.66,-0.73],[-2.71,-0.99],[-2.48,-1.07],[-1.93,-0.84],[-1.46,-0.58]],[[-1.15,-0.34],[-1.46,-0.46],[-1.64,-0.61],[-1.51,-0.77],[-1.28,-0.71],[-1.14,-0.46],[-1.09,-0.55],[-0.77,-0.53],[-0.36,-0.55],[0.12,-0.49],[0.51,-0.3],[0.34,-0.18],[-0.04,-0.33],[-0.27,-0.53],[-0.09,-0.68],[0.55,-0.58],[1.5,-0.27]],[[-0.09,0.27],[-0.4,-0.18],[-0.77,-0.8],[-1.17,-1.46],[-1.45,-1.79],[-1.53,-1.69]]];
const cafe = (G, F, u, v, d, h, k = 4) => { G.s('logo', RED); for (const H of HAND) { const L = [], n = H.length; for (let i = 0; i + 1 < n; i++) { const a = H[Math.max(0, i - 1)], b = H[i], c = H[i + 1], e = H[Math.min(n - 1, i + 2)]; for (let j = 0; j < k; j++) { const t = j / k, q = m => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - e[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + e[m]) * t * t * t); L.push(F.p(u + q(0) * h, v + q(1) * h, d)); } } const e = H[n - 1]; L.push(F.p(u + e[0] * h, v + e[1] * h, d)); tube(G, L, h * 0.075, k > 3 ? 6 : 4, h * 0.075, true); } };
const name = (D, N, F, u, v, d, h, c = '#ffffff') => { D.signs.add('NOVIKOV', F, u, v, d, h, { c, ls: 0.3, f: '500', ff: FU }); cafe(N, F, u, v + h * 0.1, d + h * 0.08, h, h > 0.2 ? 4 : 2); };
// чёрная маркиза с названием на юбке
function hood(D, G, N, F, c, r) {
  const a = c - r - 0.12, b = c + r + 0.12, y1 = 4.35, y0 = 3.62, d0 = 0.32, d1 = 1.5, e = 0.3, P = F.p.bind(F); G.s('cloth', 0x1b1c1e); G.qn(P(a, y0, d1), P(b, y0, d1), P(b, y1, d0), P(a, y1, d0)); G.qn(P(b, y0 - 0.02, d1), P(a, y0 - 0.02, d1), P(a, y1 - 0.02, d0), P(b, y1 - 0.02, d0)); G.qn(P(a, y0 - e, d1), P(b, y0 - e, d1), P(b, y0, d1), P(a, y0, d1)); G.qn(P(b, y0 - e, d1 - 0.01), P(a, y0 - e, d1 - 0.01), P(a, y0, d1 - 0.01), P(b, y0, d1 - 0.01));
  for (const u of [a, b]) { G.tri(P(u, y0, d1), P(u, y1, d0), P(u, y0, d0)); G.tri(P(u, y0, d1), P(u, y0, d0), P(u, y1, d0)); } N.s('dark', 0x202224); for (const u of [a + 0.08, b - 0.08]) tube(N, [P(u, y0 - 0.03, d0), P(u, y0 - 0.03, d1 - 0.03)], 0.02, 5); name(D, N, F, c, y0 - 0.17, d1 + 0.012, 0.1);
}
// низ арки: зал за стеклом; верх: открытая веранда с перилами или окно
function fill(D, p, F, [c, r, k], i) {
  const G = p.core, N = p.near, a = c - r, b = c + r, w = b - a, m = r > 1.5 ? 3 : 1;
  if (k !== 'e') {
    G.s('stoneS', 0x2a2b2d, 1, 0.3); bar(G, F, a, b, 0, 0.16, -0.5, -0.2, 'ft'); G.s('novG', 0x9fa8a4, w / m, 3.9, i * 13 + 3); rect(G, F, a, b, 0.16, 4.06, -0.42, m, 1); G.s('smooth', BK); bar(G, F, a, b, 2.72, 2.8, -0.42, -0.34, 'ftb'); for (let j = 1; j < m; j++) { const u = a + w * j / m; bar(G, F, u - 0.045, u + 0.045, 0.16, 4.06, -0.42, -0.32, 'flr'); }
    // диваны у окна
    N.s('cloth', i % 2 ? 0x2f5148 : 0x6b2228); bar(N, F, a + 0.1, b - 0.1, 0.16, 0.86, -0.72, -0.5, 'flrt'); hood(D, G, N, F, c, r);
  } else {
    // вход: белая ниша, двойная стеклянная дверь, бра, самшит в кадках
    const d = -2.1, h = 4.06; G.s('stoneS', WH, 1.2, 0.6); for (const [u, s] of [[a, 1], [b, -1]]) { const S = F.side(u, s, d, -0.6); rect(G, S, 0, S.len, 0, h, 0); } G.s('smooth', 0x1d1e20); G.q(F.p(a, h, d), F.p(b, h, d), F.p(b, h, 0), F.p(a, h, 0), [0, -1, 0], 0, 0, 1, 1); G.s('novG', 0x9fa8a4, w / 4, 4, 77); rect(G, F, a, b, 0.05, h, d, 4, 1); G.s('smooth', BK); for (const u of [a, c - 1.15, c, c + 1.15, b]) bar(G, F, u - 0.06, u + 0.06, 0, h, d, d + 0.13, 'flr'); bar(G, F, a, b, 2.62, 2.74, d, d + 0.13, 'ftb'); bar(G, F, a, b, 0, 0.1, d, d + 0.13, 'ft');
    N.s('gold', 0xb98a3a); for (const s of [-1, 1]) tube(N, [F.p(c + s * 0.14, 0.7, d + 0.24), F.p(c + s * 0.14, 1.9, d + 0.24)], 0.02, 6, 0.02, true); G.s('stoneS', 0x8f8a80, 0.6, 0.6); G.q(F.p(a, 0.03, 0.3), F.p(b, 0.03, 0.3), F.p(b, 0.03, d), F.p(a, 0.03, d), [0, 1, 0], 0, 0, 8, 4); G.s('warm', 0xffdf9e); for (const u of [a + 0.7, c, b - 0.7]) box(G, ...(q => [q[0], q[1], q[2]])(F.p(u, h - 0.04, -1.2)), 0.24, 0.03, 0.24);
    for (const s of [-1, 1]) for (const [e, f] of [[1.75, -1.2], [1.8, 0.1]]) { const q = F.p(c + s * e, 0, f); D.pots.push([q[0], Y, q[2], Math.atan2(F.nx, F.nz), 1, 0]); } name(D, G, F, c, 4.88, -0.045, 0.34);
    // табличка и бра на простенке
    G.s('smooth', BK); bar(G, F, a - 1.35, a - 0.2, 1.75, 2.25, 0.02, 0.07); name(D, N, F, a - 0.78, 2.03, 0.085, 0.12); for (const u of [a - 0.78, b + 0.78]) { G.s('metal', 0xd8d9d6); bar(G, F, u - 0.1, u + 0.1, 4.75, 5.15, 0, 0.2, 'flrtb'); G.s('warm', 0xffe2ae); bar(G, F, u - 0.07, u + 0.07, 5.15, 5.17, 0.03, 0.17, 't'); }
  }
  // чёрный пояс между этажами
  G.s('smooth', 0x1c1d1f); bar(G, F, a, b, 4.06, FL, -0.42, -0.06, 'ftb');
  if (k === 'g') { G.s('novU', 0xbcd0dd, w / m, APX - FL, i * 7 + 40); poly(G, F, arc(c, r, FL).reverse(), -0.3, a, FL); G.s('smooth', BK); for (let j = 1; j < m; j++) { const u = a + w * j / m, t = APX - r + Math.sqrt(r * r - (u - c) ** 2); bar(G, F, u - 0.04, u + 0.04, FL, t, -0.3, -0.2, 'flr'); } bar(G, F, a, b, 7.1, 7.2, -0.3, -0.2, 'ftb'); return; }
  p.glass.s('smooth', 0xcfe3ea).ao(0.42); rect(p.glass, F, a, b, FL + 0.05, FL + 1.12, -0.14); G.s('smooth', BK); bar(G, F, a, b, FL + 1.12, FL + 1.17, -0.18, -0.1, 'ftbk');
}
// круглый стол под белой скатертью и четыре кресла
function table(k) { const G = new Geo(1024); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; chair(G, Math.sin(a) * 0.95, Math.cos(a) * 0.95, a + Math.PI, k); } G.s('cloth', 0xf5f3ee); cyl(G, 0, 0, 0.3, 0.75, 0.62, 0.56, 20); disc(G, 0, 0.75, 0, 0.56, 20); G.s('dark', 0x232425); cyl(G, 0, 0, 0, 0.32, 0.2, 0.1, 10); G.s('white', 0xffffff); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; disc(G, Math.sin(a) * 0.36, 0.765, Math.cos(a) * 0.36, 0.13, 12); } G.s('smooth', 0xd9e8ea); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.95; cyl(G, Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.75, 0.9, 0.03, 0.038, 7); } G.s('warm', 0xffd596); cyl(G, 0, 0, 0.76, 0.93, 0.04, 0.04, 8, 't'); return G; }
// белый зонт с фестонами и красным кантом
function parasol() {
  const G = new Geo(1024), R = 1.75, y0 = 2.5, y1 = 3.2, m = 8, P = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]; G.s('wood', 0x7a5636); cyl(G, 0, 0, 0, 3.3, 0.035, 0.035, 8, 't'); G.s('stoneS', 0xd8d4ca); cyl(G, 0, 0, 0, 0.14, 0.42, 0.38, 16, 't');
  for (let i = 0; i < m; i++) { const a = i / m * 6.2832, b = (i + 1) / m * 6.2832; G.s('cloth', 0xf6f1e6); G.tri(P(a, R, y0), P(b, R, y0), [0, y1, 0]); G.tri(P(b, R, y0 - 0.015), P(a, R, y0 - 0.015), [0, y1 - 0.03, 0]); G.tri(P(a, 0.5, y1 - 0.06), P(b, 0.5, y1 - 0.06), [0, y1 + 0.2, 0]); const A = P(a, R, 0), C = P(b, R, 0), L = t => [A[0] + (C[0] - A[0]) * t, A[2] + (C[2] - A[2]) * t], e = t => 0.15 + 0.1 * Math.sqrt(Math.max(0, 1 - (2 * (t * 4 % 1) - 1) ** 2)), q = (p, y) => [p[0], y, p[1]]; for (let j = 0; j < 24; j++) { const f = j / 24, g = (j + 1) / 24, u = L(f), w = L(g), x = e(f), y = e(j % 6 === 5 ? 0 : g); G.s('cloth', 0xf6f1e6); G.qn(q(u, y0 - x), q(w, y0 - y), q(w, y0), q(u, y0)); G.qn(q(w, y0 - y), q(u, y0 - x), q(u, y0), q(w, y0)); G.s('cloth', 0xb3252c); G.qn(q(u, y0 - x - 0.025), q(w, y0 - y - 0.025), q(w, y0 - y), q(u, y0 - x)); G.qn(q(w, y0 - y - 0.025), q(u, y0 - x - 0.025), q(u, y0 - x), q(w, y0 - y)); } } return G;
}

export function novikov(D) {
  if (!D.B.get(NOV)) return; const p = D.part('novikov'), G = p.core, V = p.near; p.r = 190; p.rg = 300;
  site(D); const F = frame(RING[0], RING[1], Y), B = frame(RING[2], RING[3], Y), R = frame(RING[1], RING[2], Y), L = frame(RING[3], RING[0], Y), RB = [[3.7, W, 'o'], [9.6, n, 'g'], [13.2, n, 'g'], [17.6, W, 'g']], LB = RB.map(([c, r, k]) => [DEP - c, r, k]).reverse();
  let i = 0; for (const [f, A] of [[F, FRONT], [B, BACK], [R, RB], [L, LB]]) {
    G.s('stoneS', WH, 1.25, 0.62); wall(G, f, f.len, A, 0, TOP, 0); for (const a of A) { hoop(G, f, a[0], a[1], 0); fill(D, p, f, a, i++); }
    // чёрные швы: вертикальные над простенками, горизонтальный между арками; карниз
    G.s('smooth', 0x26282a); let u = 0; A.forEach((a, j) => { const l = a[0] - a[1] - 0.14; rect(G, f, u, l, 4.98, 5.02, 0.012); u = a[0] + a[1] + 0.14; const e = A[j + 1]; if (e) { const m = (u + e[0] - e[1] - 0.14) / 2; rect(G, f, m - 0.018, m + 0.018, APX - 0.5, TOP, 0.012); } }); rect(G, f, u, f.len, 4.98, 5.02, 0.012); G.s('smooth', BK); bar(G, f, -0.08, f.len + 0.08, TOP, TOP + 0.12, -0.45, 0.08, 'ftbk'); G.s('stoneS', WH, 1.25, 0.62); poly(G, f, [[0.4, 11.6], [f.len - 0.4, 11.6], [f.len - 0.4, TOP], [0.4, TOP]], -0.4, 0, 0, true);
  }
  G.s('gravel', 0x8f8c86); flat(G, off(RING, -0.38), Y + 11.65); G.s('louver', 0xa9aeb0, 1.4, 0.24); for (const [u, d, w] of [[8, -14, 4.2], [15, -15.5, 3], [24, -13.5, 5], [29.5, -16, 2.6]]) { const q = at(u, d); box(G, q[0], Y + 11.65, q[1], w, 1.5, 2.2, Math.atan2(N[0], N[1])); }
  // вывески: спереди слева и сзади у угла; тёмные буквы с тёплой подсветкой
  for (const [f, u] of [[F, 8], [B, 7.4], [L, 5.6], [R, DEP - 5.6]]) { D.signs.add('NOVIKOV', f, u + 0.03, 11.18, 0.05, 0.64, { c: '#c9893a', ls: 0.3, f: '600', ff: FU }); D.signs.add('NOVIKOV', f, u, 11.23, 0.075, 0.62, { c: '#17181a', ls: 0.3, f: '600', ff: FU }); cafe(G, f, u, 11.29, 0.15, 0.62, 5); }
  // ---------- веранда второго этажа ----------
  const v0 = -0.5, ve = [at(0.5, v0), at(LEN - 0.5, v0), at(LEN - 0.5, -VER), at(0.5, -VER)], In = frame(at(0.5, -VER), at(LEN - 0.5, -VER), Y); G.s('plank', 0x4b3122, 2, 2); flat(G, ve, Y + FL); G.s('slatW', 0xd8d3c8, 2, 2); flat(G, ve, Y + CEIL, false);
  // изнанка стен со стороны веранды
  G.s('slatW', 0xc9c6be, 2.4, 2.4); wall(G, F, F.len, FRONT, FL, CEIL, v0, true); { const cut = (A, a, b) => A.filter(q => q[0] > a && q[0] < b); wall(G, R, VER, cut(RB, 0, VER), FL, CEIL, v0, true); const L2 = L.at(DEP - VER, 0, VER); wall(G, L2, VER, cut(LB, DEP - VER, DEP).map(q => [q[0] - DEP + VER, q[1], q[2]]), FL, CEIL, v0, true); }
  // задняя стена: терракотовое панно с названием, по бокам стеклянные двери зала
  const l = In.len; G.s('terra', 0xa8502a, 0.3, 0.3); rect(G, In, 9, 19, FL, CEIL, 0.06); G.s('novG', 0x9fa8a4, 1.5, 4.4, 9); rect(G, In, 0, 9, FL, CEIL - 0.6, 0, 6, 1); rect(G, In, 19, l, FL, CEIL - 0.6, 0, Math.round((l - 19) / 1.5), 1); G.s('smooth', 0x1d1e20); bar(G, In, 0, l, CEIL - 0.6, CEIL, 0, 0.1, 'fb'); D.signs.add('NOVIKOV', In, 14, FL + 2.7, 0.09, 0.8, { c: '#f3efe6', ls: 0.3, f: '600', ff: FU }); cafe(G, In, 14, FL + 2.78, 0.15, 0.8, 5);
  // чёрные балки и стойки, светильники
  G.s('smooth', 0x202123); for (let u = 2.2; u < LEN; u += 5.2) { const a = at(u, v0), b = at(u, -VER), f = frame(b, a, Y); bar(G, f, 0, f.len, CEIL - 0.42, CEIL, -0.11, 0.11, 'fkb'); } bar(G, In, 0, l, CEIL - 0.5, CEIL, 3.3, 3.52, 'fkb'); G.s('warm', 0xffdca2); for (let u = 4.8; u < LEN - 1; u += 2.6) for (const d of [-2.3, -5.6]) { const q = at(u, d); cyl(G, q[0], q[1], Y + CEIL - 0.85, Y + CEIL - 0.6, 0.2, 0.16, 10, 'b'); }
  const up = [], dn = [], um = [], A0 = Math.atan2(N[0], N[1]); for (let k = 0; k < 11; k++) for (const d of [-1.75, -4.9]) { const u = 2.2 + k * 3.1, q = at(u, d); if (u > LEN - 1.4) continue; up.push([q[0], Y + FL, q[1], A0 + (k % 3) * 0.21, 1]); }
  // пальмы и оливы в тёмных кадках наверху — в green()
  const tub = (x, y, z, r, h) => { G.s('smooth', 0x2b2d30); cyl(G, x, z, y, y + h, r * 0.7, r, 14); G.s('hedge', 0x2f2a20); disc(G, x, y + h - 0.04, z, r * 0.95, 14); }, high = []; for (const u of [6.9, 14.7, 20.7, 26.5, 34.4]) { const q = at(u, -1.25); tub(q[0], Y + FL, q[1], 0.38, 0.62); high.push(q); }
  // ---------- патио ----------
  const P = [at(0.8, -DEP), at(LEN - 4.6, -DEP), at(LEN - 4.6, -DEP - 9.2), at(0.8, -DEP - 9.2)], PY = Y + 0.1; D.pave(P, PY); G.s('plank', 0x6d4730, 2, 2); flat(G, P, PY); G.s('stoneS', 0x3a3532, 1, 0.2); for (let j = 1; j < 4; j++) { const f = frame(P[j], P[(j + 1) % 4], Y); rect(G, f, 0, f.len, -0.02, 0.1, 0.001); const g = frame(P[(j + 1) % 4], P[j], Y); rect(G, g, 0, g.len, -0.02, 0.1, 0.001); }
  for (let k = 0; k < 7; k++) for (const [j, d] of [[0, 2.7], [1, 6.9]]) { const u = 5.6 + k * 4; if (u > LEN - 6) continue; const q = at(u, -DEP - d); dn.push([q[0], PY, q[1], A0 + k * 0.4, 1]); const e = at(u + 0.95, -DEP - d - 0.95); um.push([e[0], PY, e[1], A0, 1]); D.circ.push([q[0], q[1], 0.8, H0 - 1, 1.3], [e[0], e[1], 0.12, H0 - 1, 3]); if (k % 2 === j) D.light(q[0], q[1], 7, '255,204,130', 0.4); }
  D.many(table(0), D.fm, up, 150); D.many(table(2), D.fm, dn, 150); D.many(parasol(), D.fm, um, 200);
  // экран в конце патио и напольные фонари
  { const f = frame(at(0.9, -DEP - 1.2), at(0.9, -DEP - 8.4), Y), g = frame(at(0.9, -DEP - 8.4), at(0.9, -DEP - 1.2), Y); void f; const h = [g, f].find(q => q.nx * T[0] + q.nz * T[1] > 0); G.s('smooth', BK); bar(G, h, 0, h.len, 0.9, 5, -0.25, 0); for (const u of [0.3, h.len - 0.5]) bar(G, h, u, u + 0.2, 0, 0.9, -0.2, -0.05, 'flrk'); G.s('cosm', 0x2b6fd8, 1.8, 1.8); rect(G, h, 0.12, h.len - 0.12, 1.02, 4.88, 0.012); const q = h.p(h.len / 2, 0, 3); D.light(q[0], q[2], 9, '120,160,255', 0.35); }
  for (const u of [2.2, 10, 18, 26]) { const q = at(u, -DEP - 0.8); V.s('dark', 0x202224); box(V, q[0], PY, q[1], 0.34, 0.03, 0.34); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(V, [[q[0] + a * 0.15, PY, q[1] + b * 0.15], [q[0] + a * 0.12, PY + 1.25, q[1] + b * 0.12]], 0.01, 4); G.s('warm', 0xffd596); cyl(G, q[0], q[1], PY + 0.55, PY + 1.15, 0.11, 0.09, 10, 't'); }
  // ---------- сад перед входом ----------
  const e0 = 17.55, pw = 2.1, pd = at(e0, 1.4), path = [at(e0 - pw, 1.2), at(e0 + pw, 1.2), at(e0 + pw, 19.1), at(e0 - pw, 19.1)].map(q => q); { let d = 2; while (d < 24 && D.cls(...at(e0, d)) !== 4) d += 0.25; const S = [at(e0 - pw, 0.6), at(e0 + pw, 0.6), at(e0 + pw, d + 0.1), at(e0 - pw, d + 0.1)]; path.d = d; D.pave(S, Y + 0.09); G.s('stoneS', 0xb9b1a3, 1.2, 0.6); flat(G, [S[1], S[2], S[3], S[0]], Y + 0.09); G.s('stoneS', 0x9a9388, 1, 0.2); for (const [a, b] of [[0, 3], [3, 0], [1, 2], [2, 1]]) { const f = frame(S[a], S[b], Y); rect(G, f, 0, f.len, -0.05, 0.09, 0.001); } } void pd;
  const beds = []; for (const [a, b] of [[1.2, e0 - pw - 0.25], [e0 + pw + 0.25, LEN - 0.8]]) beds.push([at(a, 1.9), at(b, 1.9), at(b, 4.4), at(a, 4.4)]); for (const s of [-1, 1]) { const a = e0 + s * (pw + 0.25), b = e0 + s * (pw + 2), Q = [at(Math.min(a, b), 4.7), at(Math.max(a, b), 4.7), at(Math.max(a, b), path.d - 1.4), at(Math.min(a, b), path.d - 1.4)]; beds.push(Q); }
  for (const Q of beds) { D.fill([Q], 2); G.s('stoneS', 0x5a5652, 1, 0.2); Q.forEach((a, j) => { const b = Q[(j + 1) % 4], f = frame(a, b, Y); bar(G, f, 0, f.len, 0, 0.14, -0.05, 0.05, 'fkt'); }); }
  // низкие светильники у дорожки
  for (let d = 5; d < path.d - 1; d += 3) for (const s of [-1, 1]) { const q = at(e0 + s * (pw + 0.12), d); V.s('dark', 0x202224); cyl(V, q[0], q[1], Y, Y + 0.62, 0.05, 0.05, 8); G.s('warm', 0xffdca2); cyl(G, q[0], q[1], Y + 0.62, Y + 0.72, 0.055, 0.055, 8, 't'); D.light(q[0], q[1], 3.4, '255,206,140', 0.35); }
  for (const [c, , k] of FRONT) { const q = at(c, 1.5); D.light(q[0], q[1], k === 'e' ? 9 : 6, '255,200,128', k === 'e' ? 0.8 : 0.5); } for (const [c] of BACK) { const q = at(LEN - c, -DEP - 1.5); D.light(q[0], q[1], 6.5, '255,200,128', 0.45); }
  // «облачные» деревья: гнутый ствол и шапки самшита на ветках
  const cloud = [[at(6.2, 7), 3.4], [at(10.6, 5.9), 3], [at(13.2, 7.6), 2.5], [at(22.4, 5.9), 3.3], [at(27.8, 7), 2.7], [at(33.6, 6), 3.1]], pads = []; cloud.forEach(([q, h], j) => { const a0 = j * 1.9, X = t => [q[0] + Math.sin(a0 + t * 3) * 0.22 * t, Y + h * t, q[1] + Math.cos(a0 + t * 3) * 0.22 * t]; G.s('wood', 0x5b4a3a, 0.4, 0.4); tube(G, Array.from({ length: 9 }, (_, k) => X(k / 8)), 0.1, 7, 0.05); for (let k = 0; k < 6; k++) { const t = k === 5 ? 1 : 0.36 + k * 0.125, a = a0 + k * 2.4, r = k === 5 ? 0 : 1.05 - k * 0.1, s = X(t), e = [s[0] + Math.sin(a) * r, s[1] + 0.22, s[2] + Math.cos(a) * r]; if (r) tube(G, [s, [(s[0] + e[0]) / 2, s[1] + 0.06, (s[2] + e[2]) / 2], e], 0.045, 5, 0.03); pads.push([e[0], e[1] - 0.12, e[2], 1.02 - k * 0.07]); } D.circ.push([q[0], q[1], 0.16, H0 - 1, h]); });
  D.grow.push((B2, sh) => {
    for (const [x, y, z, h] of pads) sh('boxS', x, y, z, h);
    beds.forEach((Q, j) => { const K = [['aster', [0.42, 0.3, 0.75]], ['dark', [1.25, 1.2, 1.3]], ['juniper', [1, 1, 1]], ['green', [0.9, 0.9, 1.1]]]; B2.bed(Q, Y + 0.02, (x, z, d) => { const u = Math.sin(x * 0.9 + z * 0.7 + j) + 0.5 * Math.sin(z * 1.7 - x); return d < 0.5 ? K[1] : u > 0.55 ? K[0] : u > -0.35 ? K[2] : K[3]; }, 900 + j); const a = Q[0], b = Q[1], c = Q[3], m = Math.max(len2(a, b), len2(a, c)), v = len2(a, b) > len2(a, c) ? b : c, o = v === b ? c : b; for (let s = 1.1, k = 0; s < m - 0.8; s += 1.75, k++) { const t = s / m, w = k % 2 ? 0.34 : 0.66, x = a[0] + (v[0] - a[0]) * t + (o[0] - a[0]) * w, z = a[1] + (v[1] - a[1]) * t + (o[1] - a[1]) * w; if (k % 3 === 2) for (let g = 0; g < 3; g++) B2.clump(x + Math.sin(g * 2.1) * 0.35, Y + 0.08, z + Math.cos(g * 2.1) * 0.35, g * 2 + k, 1.05, 'fountain'); else sh(k % 6 === 1 ? 'privetS' : 'boxS', x, Y + 0.1, z, 0.95 + (k % 4) * 0.12); } });
    // зелень на веранде и живая изгородь патио
    high.forEach((q, k) => sh('boxS', q[0], Y + FL + 0.55, q[1], 0.8 + (k % 2) * 0.12)); for (let u = 1.4; u < LEN - 5; u += 0.95) { const q = at(u, -DEP - 9); sh('boxS', q[0], PY + 0.42, q[1], 1.05); }
  });
  { const f = frame(at(1, -DEP - 9.3), at(LEN - 4.8, -DEP - 9.3), Y); G.s('conc', 0x3d3f41, 1, 0.5); bar(G, f, 0, f.len, 0.05, 0.56, -0.3, 0.32, 'flrtk'); (D.boxes ||= []).push([(at(1, 0)[0] + at(LEN - 4.8, 0)[0]) / 2 - N[0] * (DEP + 9.3), (at(1, 0)[1] + at(LEN - 4.8, 0)[1]) / 2 - N[1] * (DEP + 9.3), Math.atan2(T[1] * -1, T[0]), f.len, 0.7, 1.2]); }
}
