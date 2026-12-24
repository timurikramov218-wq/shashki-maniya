// Ташкент-Сити — площадь перед бизнес-центром Summit: два панорамных падел-корта вдоль улицы у северо-западного угла (место и поворот — по спутниковому снимку): гранитное основание, стекло 3 м, сетка и тёмная ткань до 5 м, жёлтые дуги с прожекторами
// и чаша с водой, где стоят светящиеся буквы названия. По фотографиям кортов клуба и площади перед башней.
import { H0, frame, frAt, bar, rect, box, tube, ball, flat, sweep, walls, fillet, off, area } from './kit.js';
import { def } from './mat.js';
import { q4 } from './mari.js';

def('mirW', 'plain', { r: 0.03, g: 0, f0: 0.06 });

def('turf', 'plain', { r: 0.95, g: 1.6 });
const Y = H0 + 0.46, BLUE = 0x2a3f9f, YEL = 0xc8b62a, BLK = 0x17181a, TEAL = 0x2f9e90;
const cw = R => (area(R) < 0 ? R.slice().reverse() : R), ccw = P => { let s = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s > 0 ? P : P.reverse(); };
// штрих буквы: ломаная толщиной w (число или функция от доли пути)
function stroke(P, w) { const n = P.length, A = [], B = []; for (let i = 0; i < n; i++) { const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], d = (x, y) => { const l = Math.hypot(y[0] - x[0], y[1] - x[1]) || 1; return [(y[0] - x[0]) / l, (y[1] - x[1]) / l]; }, u = i ? d(a, p) : d(p, b), v = i < n - 1 ? d(p, b) : u, nx = -u[1] - v[1], ny = u[0] + v[0], l2 = nx * nx + ny * ny, k = Math.min(2 / l2, 3.2) * (typeof w === 'function' ? w(i / (n - 1)) : w) / 2; A.push([p[0] + nx * k, p[1] + ny * k]); B.push([p[0] - nx * k, p[1] - ny * k]); } return ccw([...A, ...B.reverse()]); }
// SUMMIT: тонкие «S» и «U», три острых пика вместо «MM»
const WORD = (() => { const s = [], u = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = 0.35 + t * 8; if (t <= 0.5) s.push([0.27 + Math.cos(a) * 0.21, 0.735 + Math.sin(a) * 0.215]); } const m = s.map(([x, y]) => [0.52 - x, 1 - y]).reverse(); for (let i = 0; i <= 14; i++) { const a = Math.PI + Math.PI * i / 14; u.push([0.95 + Math.cos(a) * 0.2, 0.25 + Math.sin(a) * 0.21]); }
  const z = [[1.32, 0], [1.6, 0.97], [1.86, 0.1], [2.1, 0.94], [2.33, 0.08], [2.55, 0.92], [2.8, 0]], L = [stroke([...s, ...m], t => 0.05 + 0.06 * Math.sin(t * Math.PI) ** 2), stroke([[0.75, 1], ...u, [1.15, 1]], t => 0.075 + 0.035 * (1 - Math.min(1, t * 2.2))), stroke(z, 0.075), stroke([[2.97, 0], [2.97, 0.95]], 0.075), stroke([[3.25, 0], [3.25, 0.95]], 0.075), stroke([[3.08, 0.93], [3.42, 0.93]], 0.05)]; return L.map(r => ({ c: 0xc9cdd0, r: r.map(([x, y]) => [x - 1.74, y]) })); })();
function court(D, p, cx, cz, a) {
  const G = p.core, N = p.near, C = p.cut, c = Math.cos(a), s = Math.sin(a), W = (u, v) => [cx + u * c + v * s, cz - u * s + v * c], L = 10, M = 5, y = Y + 0.05, R = cw([W(-L, -M), W(L, -M), W(L, M), W(-L, M)]), flatR = (u0, u1, v0, v1, yy) => q4(G, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const q = W(u, v); return [q[0], yy, q[1]]; }), [0, 1, 0], [[0, 0], [(u1 - u0), 0], [(u1 - u0), v1 - v0], [0, v1 - v0]]);
  const O = off(R, 0.55); G.s('stoneS', 0x3c3d42, 1.2, 0.5); sweep(G, O, [[0, H0 + 0.02], [0, Y], [-0.6, Y]]); G.s('smooth', BLK); for (let i = 0; i < 4; i++) { const F = frame(R[i], R[(i + 1) % 4], Y); bar(G, F, -0.1, F.len + 0.1, 0, 0.13, -0.06, 0.1, 'flrtk'); }
  G.s('turf', BLUE, 1, 1); flat(G, R, y + 0.02); G.s('plain', 0xf2f1ec); for (const [u0, u1, v0, v1] of [[-6.98, -6.93, -M, M], [6.93, 6.98, -M, M], [-7.15, 7.15, -0.025, 0.025]]) flatR(u0, u1, v0, v1, y + 0.05);
  // стороны: торцы целиком из стекла, по бокам стекло по 4 м от углов, посередине сетка и двери
  const Gl = p.glass, gl = (F, u0, u1) => { Gl.s('smooth', 0xa9cdd8).ao(0.17); rect(Gl, F, u0, u1, 0.13, 3, 0); rect(Gl, frame([F.p(F.len, 0, 0)[0], F.p(F.len, 0, 0)[2]], [F.p(0, 0, 0)[0], F.p(0, 0, 0)[2]], Y), F.len - u1, F.len - u0, 0.13, 3, 0); for (let u = u0; u < u1 + 0.01; u += 2) { N.s('metal', 0x9aa2a6); if (u > u0 && u < u1 - 0.01) { bar(N, F, u - 0.012, u + 0.012, 0.13, 3, -0.012, 0.012, 'fk'); for (const v of [1.5]) bar(N, F, u - 0.1, u + 0.1, v, v + 0.07, -0.03, 0.03, 'fktb'); } N.s('smooth', BLK); for (const e of [u + 0.5, u + 1.5]) if (e < u1) for (const v of [0.13, 2.93]) bar(N, F, e - 0.06, e + 0.06, v, v + 0.12, -0.05, 0.05, 'flrtbk'); } };
  // верх: метр сетки, над ним метр тёмной ткани от ветра
  const top = (F, u0, u1) => { G.s('smooth', BLK); for (const [v, h] of [[3, 0.08], [3.98, 0.05], [5.02, 0.06]]) bar(G, F, u0, u1, v, v + h, -0.045, 0.045, 'flrtbk'); const n = Math.round((u1 - u0) / 2) || 1; for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; bar(G, F, u - 0.035, u + 0.035, 3, 5.05, -0.04, 0.04, 'flrk'); } C.s('mesh', 0x1b1c1e, 1, 0.94); rect(C, F, u0, u1, 3.06, 4, 0, u1 - u0, 1); Gl.s('smooth', 0x2b2522).ao(0.7); rect(Gl, F, u0, u1, 4.02, 5.02, 0.01); rect(Gl, frame([F.p(F.len, 0, 0)[0], F.p(F.len, 0, 0)[2]], [F.p(0, 0, 0)[0], F.p(0, 0, 0)[2]], Y), F.len - u1, F.len - u0, 4.02, 5.02, 0.01); };
  for (let i = 0; i < 4; i++) {
    const F = frame(R[i], R[(i + 1) % 4], Y); if (F.len < 12) { gl(F, 0, 10); top(F, 0, 10); logo(D, N, F, 5, 0.75, 0.03, 1, 0x9aa19f); continue; }
    for (const [u0, u1] of [[0, 4], [16, 20]]) gl(F, u0, u1); top(F, 0, 2); top(F, 18, 20); for (const u of [1, 19]) board(D, G, F, u); G.s('smooth', BLK); for (const [u0, u1] of [[2, 9], [11, 18]]) bar(G, F, u0, u1, 3, 3.07, -0.045, 0.045, 'flrtbk');
    for (const u of [4, 5.75, 7.4, 9, 11, 12.6, 14.25, 16]) { bar(G, F, u - 0.045, u + 0.045, 0, 3.05, -0.06, 0.06, 'flrk'); N.s('smooth', BLK); q4(N, [F.p(u, 0, 0.42), F.p(u, 0, 0.05), F.p(u, 0.62, 0.05), F.p(u, 0.42, 0.2)], [F.tx, 0, F.tz]); q4(N, [F.p(u, 0, 0.42), F.p(u, 0, 0.05), F.p(u, 0.62, 0.05), F.p(u, 0.42, 0.2)], [-F.tx, 0, -F.tz]); }
    C.s('mesh', 0x1b1c1e, 1, 2.9); for (const [u0, u1] of [[4, 9], [11, 16]]) rect(C, F, u0, u1, 0.1, 3, 0, u1 - u0, 1); G.s('smooth', BLK); for (const u of [9.1, 10.9]) bar(G, F, u - 0.05, u + 0.05, 0.05, 2.25, -0.05, 0.05, 'flrk'); bar(G, F, 9.05, 10.95, 2.2, 2.3, -0.05, 0.05, 'flrtbk');
    // дуги с прожекторами
    for (const u of [4, 16]) { const P = Array.from({ length: 13 }, (_, k) => { const t = k / 12, e = t * Math.PI * 0.93; return F.p(u, 2.75 + t * 4, 0.08 + Math.sin(e) * 1.1); }), h = P[12]; G.s('smooth', YEL); tube(G, P, 0.055, 7, 0.045, true); bar(G, F, u - 0.06, u + 0.06, 2.7, 3.05, 0, 0.2, 'flrtb'); G.s('dark', 0x2a2d30); const a2 = Math.atan2(F.nx, F.nz); for (const k of [-0.24, 0.24]) { const q = F.p(u + k, 0, -0.12); box(G, q[0], h[1] - 0.03, q[2], 0.4, 0.07, 0.3, a2); } G.s('glow', 0xf4f8ff); for (const k of [-0.24, 0.24]) { const q = F.p(u + k, 0, -0.12); box(G, q[0], h[1] - 0.05, q[2], 0.34, 0.02, 0.24, a2, 'b'); } }
  }
  // сетка с белой лентой
  { const A = W(0, -M), Q = W(0, M); for (const [q, r] of [[A, Q], [Q, A]]) { const F = frame(q, r, y); C.s('mesh', 0x101112, 1, 0.78); rect(C, F, 0, F.len, 0.04, 0.82, 0.005, F.len, 1); N.s('cloth', 0xf3f2ee); rect(N, F, 0, F.len, 0.8, 0.92, 0.012); for (let k = 0; k < 6; k++) { D.signs.add('BEFIT', F, 0.95 + k * 1.62, 0.825, 0.02, 0.07, { c: '#23282b', ls: 0.02 }); N.s('smooth', TEAL); rect(N, F, 0.55 + k * 1.62, 0.7 + k * 1.62, 0.825, 0.895, 0.016); } } G.s('smooth', BLK); for (const q of [A, Q]) box(G, q[0], y, q[1], 0.09, 0.95, 0.09, a); }
  { const q = W(0, 0); (D.boxes ||= []).push([q[0], q[1], a, 21.1, 11.1, 5]); D.fill([O], 8); }
  for (const u of [-7.5, -2.5, 2.5, 7.5]) for (const v of [-3, 3]) { const q = W(u, v); D.light(q[0], q[1], 9, '226,238,255', 1.5); }
  for (const [u, v, r] of [[-7.4, -2.4, 1], [-6.6, 2.6, 1], [7.4, 2.4, -1], [6.8, -2.5, -1]]) { const q = W(u, v); (D.stand ||= []).push([q[0], y + 0.02, q[1], a + r * Math.PI / 2]); } N.s('smooth', 0xd9e84a); for (const [u, v] of [[-3, 1.4], [3.8, -3.1], [8.4, 4.1]]) { const q = W(u, v); ball(N, q[0], y + 0.055, q[1], 0.034, 7); }
}

// знак клуба: треугольник с двумя прорезями, название, слово на бирюзовой плашке
const TRI = [[[0, 1], [0.98, 1], [0.86, 0.78], [0.12, 0.78]], [[0.17, 0.7], [0.82, 0.7], [0.7, 0.48], [0.29, 0.48]], [[0.34, 0.4], [0.66, 0.4], [0.5, 0.06]]];
function logo(D, N, F, u, v, d, k, c = 0xeef1f2) { const cs = '#' + c.toString(16); D.signs.logo(TRI.map(r => ({ c, r: ccw(r.map(([x, y]) => [x - 0.5, y])) })), F, u - 1.2 * k, v, d, 1.15 * k, { t: 0.004 }); N.s('smooth', TEAL); rect(N, F, u - 0.4 * k, u + 1.3 * k, v, v + 0.4 * k, d); D.signs.add('BEFIT', F, u + 0.5 * k, v + 0.46 * k, d + 0.005, 0.56 * k, { c: cs, ls: 0.02, w: 1.9 * k }); D.signs.add('sky', F, u + 0.45 * k, v + 0.06 * k, d + 0.01, 0.3 * k, { c: cs, ls: 0.12 }); }
function board(D, G, F, u) { G.s('smooth', TEAL); bar(G, F, u - 1, u + 1, 3.98, 5.08, 0.05, 0.09, 'flrtbk'); logo(D, G, F, u, 4.2, 0.095, 0.6); }

export function padel(D) {
  const p = D.part('padel'); p.r = 240; p.rg = 300; court(D, p, 306.5, -156.6, -0.085); court(D, p, 339, -153.9, -0.085);
  // ---------- чаша с водой и буквы ----------
  const s = D.part('summit'), K = s.core, a0 = Math.PI - 0.085, pc = [426, -148.4], pq = (u, v) => { const F = frAt(pc[0], pc[1], a0, 0, 0), q = F.p(u, 0, v); return [q[0], q[2]]; }, bowl = fillet(cw([pq(-10, -4.2), pq(10, -4.2), pq(10, 4.2), pq(-10, 4.2)]), () => 2.2, 7), inn = off(bowl, -0.42), yb = H0 + 0.1; s.r = 260;
  K.s('stoneS', 0x3b3a3d, 1.2, 0.5); sweep(K, bowl, [[0, yb], [0, yb + 0.42], [-0.42, yb + 0.42]]); walls(K, inn.slice().reverse(), yb + 0.2, yb + 0.42, { nv: 1 }); K.s('mirW', 0x0d1a20); flat(K, inn, yb + 0.33); { const c = frAt(...pc, a0, 0, 0); D.boxes.push([pc[0], pc[1], Math.atan2(c.nx, c.nz), 20, 8.4, 0.5]); D.fill([bowl], 8); }
  { const F = frAt(...pc, a0, 0, yb + 0.33); D.signs.logo(WORD, F, 0, 0.12, 0.9, 3, { t: 0.42 }); K.s('stoneS', 0x4a494c, 1.2, 0.5); bar(K, F, -5.8, 5.8, 0, 0.12, 0.78, 1.5, 'flrtk'); for (const u of [-6, 0, 6]) { const q = F.p(u, 0, 3.4); D.light(q[0], q[2], 6, '235,244,255', 0.7); } }
}
// название на башне
export const summit = (D, F, u, v, d, h, t) => D.signs.logo(WORD, F, u, v, d, h, { t });
