// Ташкент-Сити — юг парка: гостиничная башня с волнистым узорным подиумом, конгресс-холл и оперный театр.
import { H0, clamp, lerp, frame, frAt, fillet, path, strip, ring, band, flat, off, obb, quad, box, cyl, bar, rect, prof, walls, tube, len2, area, clean } from './kit.js';
import { def } from './mat.js';
import { HILTON } from './brands.js';

def('hilG', 'glass', { mv: 0.05, mh: 0.05, sp: 1.05, f0: 0.34, tilt: 0.01, fr: 0x7d93a8, sc: 0x24425e, lit: 0.4, bl: 0.35, lc: 0xffd9a0, dk: 0.3 });
def('hilD', 'glass', { mv: 0.05, mh: 0.05, sp: 0.9, f0: 0.2, tilt: 0.008, fr: 0x39424c, sc: 0x141b22, lit: 0.12, dk: 0.6, lc: 0xffd9a0 });
def('lobby', 'glass', { mv: 0.09, mh: 0.09, sp: 0, tr: 3.4, f0: 0.11, tilt: 0.004, fr: 0x4a4540, sc: 0x4a4540, lit: 1, bl: 0, lc: 0xffcf8e, le: 1.5, dk: 0, int: 2, rd: 13 });
def('girW', 'lat', { pat: 2, w: 0.2, dep: 0.38, bk: 1, sc: 0x1d2328, gl: 0.35, lc: 0xffd08a, r: 0.42, f0: 0.1 });
def('girC', 'lat', { pat: 1, w: 0.17, dep: 0.42, bk: 1, sc: 0x23272b, gl: 0.75, lc: 0xffc063, r: 0.42, f0: 0.1 });
def('copper', 'panel', { j: 0.012, jd: 0.4, tv: 0.05, g: 0.05, r: 0.3, m: 0.75, bv: 0.2 });
def('finW', 'slat', { p: 0.55, gp: 0.62, dep: 0.45, sc: 0x20262b, r: 0.45, g: 0.1, gl: 0.12 });

const WHITE = 0xe9ebea, SILVER = 0xc3c9ce;
// волна по контуру: 1 у выбранных углов, 0 посередине сторон
const waves = (W, C, w) => { const S = C.map(c => { let b = 0, d = 1e9; W.P.forEach((p, i) => { const e = len2(p, c.p || c); if (e < d) { d = e; b = W.S[i]; } }); return [b, c.k ?? 1, c.w || w]; }); return W.S.map(s => { let m = 0; for (const [c, k, w] of S) { let d = Math.abs(s - c); d = Math.min(d, W.L - d); if (d < w) m = Math.max(m, k * (0.5 + 0.5 * Math.cos(Math.PI * d / w))); } return m; }); };

// лента с узорной решёткой: сверху и снизу — белый профиль, снизу — медный подшив к стеклу
function lattice(D, p, R, o) {
  const G = p.core, W = path(R, o.st || 2.4), k = waves(W, o.C, o.w || 40), yT = k.map(v => lerp(o.t0, o.t1, v)), yB = k.map(v => lerp(o.b0, o.b1, v)), lean = o.lean || 0, dT = i => lean, inn = o.inn || 4.5, roof = Math.min(...yT) - 0.5;
  G.s(o.st1 || 'girW', o.col || WHITE, o.cell, o.cell, 3); strip(G, W, i => [0, yB[i]], i => [dT(i), yT[i]], { cw: o.cell, vy: H0 });
  // верхний и нижний профиль
  const E = o.e || 0.55; G.s('white', WHITE, 2.4, 1); strip(G, W, i => [dT(i) + 0.02, yT[i] - 0.15], i => [dT(i) + E, yT[i] + 0.05]); strip(G, W, i => [dT(i) + E, yT[i] + 0.05], i => [dT(i) + E, yT[i] + 0.45]); strip(G, W, i => [dT(i) + E, yT[i] + 0.45], i => [dT(i) - 0.9, yT[i] + 0.55]); strip(G, W, i => [dT(i) - 0.9, yT[i] + 0.55], i => [dT(i) - 0.9, roof], {});
  G.s('glow', 0xffd59a); strip(G, W, i => [dT(i) + E + 0.02, yT[i] + 0.12], i => [dT(i) + E + 0.02, yT[i] + 0.2]);
  G.s('white', WHITE, 2.4, 1); strip(G, W, i => [0.42, yB[i] - 0.32], i => [0.42, yB[i] + 0.12]); strip(G, W, i => [0.42, yB[i] + 0.12], i => [0, yB[i] + 0.2]);
  G.s('glow', 0xffcf90); strip(G, W, i => [0.44, yB[i] - 0.2], i => [0.44, yB[i] - 0.12]);
  G.s('copper', o.sof || 0xb98a5a, 1.8, 1.2).ao(0.75, 0.95); strip(G, W, i => [-inn, yB[i] + 0.7], i => [0.42, yB[i] - 0.32]); G.ao(1);
  // стекло первого этажа
  G.s('lobby', 0x9db4bd, 1.8, 6.5, 9); strip(G, W, i => [-inn, H0 + 0.1], i => [-inn, yB[i] + 0.72], { cw: 1.8, vy: H0 + 0.1 }); G.s('gravel', 0x9b9891, 1, 1); flat(G, ring(W, -0.95), roof + 0.02);
  // колонны под волной — белые, наклонные
  const N = p.near, r = ring(W, -1.6); G.s('white', 0xdfe0dd); for (let i = 0, s = 0; i < W.m - 1; i++) { if (W.S[i] < s) continue; s = W.S[i] + (o.col1 || 7.2); if (o.free?.(W.P[i])) continue; cyl(G, r[i][0], r[i][1], H0, yB[i] + 0.35, 0.24, 0.24, 8); if (!o.noCirc) D.circ.push([r[i][0], r[i][1], 0.26, H0 - 1, 5]); }
  D.solid([R.map(q => q)], 0); D.solid([ring(W, -inn)], 1); return { W, yT, yB, roof };
}

export function hilton(D) {
  // ---------- подиум ----------
  const b = D.B.get(791039194), t = D.B.get(663102409), p = D.part('hilton'), G = p.core, N = p.near, O = obb(b.R), Q = fillet(quad(O.x, O.z, O.c, O.s, O.w, O.h), i => 12, 8), C = quad(O.x, O.z, O.c, O.s, O.w - 6, O.h - 6);
  const L = lattice(D, p, Q, { C: [{ p: C[0], k: 0.55 }, { p: C[1], k: 0.75 }, { p: C[2], k: 1 }, { p: C[3], k: 0.9 }], w: 44, t0: H0 + 10.6, t1: H0 + 15.2, b0: H0 + 6.6, b1: H0 + 4.1, cell: 2.35, inn: 5 });
  // ---------- башня: 21 этаж, две широкие стороны с тёмной «талией» ----------
  const T = obb(t.R), F0 = L.roof, y0 = F0, n = 21, fh = 3.62, y1 = y0 + n * fh, top = y1 + 3.4, TQ = fillet(quad(T.x, T.z, T.c, T.s, T.w + 1.2, T.h + 0.6), 7.2, 9), W = path(TQ, 2.2);
  G.s('hilG', 0x5c93cc, 1.5, fh, 5); strip(G, W, () => [0, y0], () => [0, y1], { fit: 1, vy: y0 }); G.s('hilG', 0x7fa9cf, 1.5, 3.4, 9); strip(G, W, () => [0, y1], () => [0, top], { fit: 1, vy: y1 });
  // пояса-рёбра на каждом этаже; ночью горят цветами флага
  const flagC = f => f > 0.64 ? 0x2f7dff : f > 0.6 ? 0xff3b30 : f > 0.36 ? 0xf4f6ff : f > 0.32 ? 0xff3b30 : 0x2fe06a;
  for (let i = 0; i <= n; i++) { const y = y0 + i * fh; G.s('rib', flagC(i / n)); band(G, W, y + 1.02, 0.16, 0.26); band(G, W, y - 0.08, 0.16, 0.26); }
  G.s('white', 0xf0f2f2); band(G, W, top - 0.1, 0.55, 0.45, -0.9); strip(G, W, () => [-0.9, top + 0.45], () => [-0.9, top - 2.2]); G.s('gravel', 0x8f8d88); flat(G, ring(W, -0.8), top - 2.1);
  // талия: на северной и южной стороне. Тёмное стекло в глубине, по краям — белые изогнутые лопасти
  for (const s of [1, -1]) {
    const cx = T.x - T.s * s * (T.h + 0.6) / 2, cz = T.z + T.c * s * (T.h + 0.6) / 2, F = frame([cx - T.c * s * T.w / 2, cz - T.s * s * T.w / 2], [cx + T.c * s * T.w / 2, cz + T.s * s * T.w / 2], y0), M = F.len / 2, H = top - y0 + 0.4, m = 30;
    const l = v => M - lerp(5.2, 7.4, v) + 2.9 * Math.sin(Math.PI * Math.pow(v, 0.8)) - 3.6 * Math.pow(1 - v, 5), r = v => M + lerp(7.6, 4.6, v) - 3.4 * Math.sin(Math.PI * Math.pow(v, 1.1)) + 4.2 * Math.pow(1 - v, 4);
    G.s('hilD', 0x3b4d5e, 1.5, fh, 21); for (let j = 0; j < m; j++) { const a = j / m, c = (j + 1) / m; G.q(F.p(l(a), a * H, 0.33), F.p(r(a), a * H, 0.33), F.p(r(c), c * H, 0.33), F.p(l(c), c * H, 0.33), F.n, l(a) / 1.5, a * H / fh, r(a) / 1.5, c * H / fh);
      for (const [e, sd] of [[l, -1], [r, 1]]) { const u = e(a), w = e(c), d1 = 1.05, th = 0.55; G.s('rib', 0xfff0d8); G.q(F.p(Math.min(u, u + sd * th), a * H, d1), F.p(Math.max(u, u + sd * th), a * H, d1), F.p(Math.max(w, w + sd * th), c * H, d1), F.p(Math.min(w, w + sd * th), c * H, d1), F.n, 0, 0, 1, 1); G.s('white', 0xdfe3e6); const A = [F.p(u, a * H, 0.3), F.p(u, a * H, d1), F.p(w, c * H, d1), F.p(w, c * H, 0.3)], B = [F.p(u + sd * th, a * H, d1), F.p(u + sd * th, a * H, 0), F.p(w + sd * th, c * H, 0), F.p(w + sd * th, c * H, d1)]; if (sd < 0) { G.qn(A[1], A[0], A[3], A[2]); G.qn(B[1], B[0], B[3], B[2]); } else { G.qn(...A); G.qn(...B); } G.s('hilD', 0x3b4d5e, 1.5, fh, 21); } }
    D.signs.logo(HILTON, F, M - 1.15, H - 4.4, 0.95, 2.65, { t: 0.16 });
  }
  G.s('metal', 0x9aa2aa); box(G, T.x - 6, top - 2, T.z, 9, 3.2, 7, -Math.atan2(T.s, T.c)); box(G, T.x + 8, top - 2, T.z + 1, 6, 2.6, 6, -Math.atan2(T.s, T.c));
  // терраса на крыше подиума: перила, лежаки не видны снизу — только стекло
  const RQ = ring(L.W, -3); p.glass.s('smooth', 0xcfe3ea).ao(0.5); strip(p.glass, path(RQ, 6), () => [0, L.roof], () => [0, L.roof + 1.1]);
  // въезд: навес с севера (к улице) и вывеска
  const f = frame(C[2], C[3], H0), mid = f.len / 2; D.signs.logo(HILTON, frAt(...((q) => [q[0], q[2]])(f.p(mid, 0, 3.2)), Math.atan2(f.nx, f.nz), 0, 0), 0, L.yB[0] + 0.9, 0.2, 1.35, { t: 0.08 });
  for (const s of [-1, 0, 1]) { const q = f.p(mid + s * 22, 0, 1.5); D.light(q[0], q[2], 17, '255,205,140', 0.6); }
  const e = frame(C[0], C[1], H0); for (const s of [0.2, 0.5, 0.8]) { const q = e.p(e.len * s, 0, 1); D.light(q[0], q[2], 15, '255,205,140', 0.5); }
}

export function congress(D) {
  const b = D.B.get(1076824766), p = D.part('congress'), S = [[24.5, 328.6], [139.4, 339.6], [126.4, 488.6], [104, 490], [88.8, 496], [66.8, 498], [43, 491.4], [28.4, 483], [5.6, 478]].reverse(); if (area(S) < 0) S.reverse();
  const Q = fillet(S, i => { const q = S[i]; return q[0] < 30 && q[1] > 470 || q[1] < 345 || q[0] > 120 ? 19 : 30; }, 7), cor = [[8, 474], [122, 485], [138, 343], [27, 332]];
  const L = lattice(D, p, Q, { C: [{ p: cor[0], k: 1, w: 58 }, { p: cor[1], k: 0.85, w: 50 }, { p: cor[2], k: 0.8, w: 52 }, { p: cor[3], k: 0.75, w: 52 }, { p: [67, 498], k: 0.12, w: 20 }], t0: H0 + 12.2, t1: H0 + 18.6, b0: H0 + 10.6, b1: H0 + 3.6, cell: 2.6, st1: 'girC', inn: 7.5, col1: 9.5, lean: 0.7, sof: 0xa87544, e: 0.75 });
  const G = p.core, N = p.near;
  // верхний объём — зал
  const h = D.P.get(1076824765), R = fillet(h.R, 6, 15), y = L.roof, t = y + 7.2; G.s('louver', 0x8a8f93, 3, 0.45); walls(G, R, y, t, { nv: 16 }); G.s('white', 0xd9dcdc); band(G, path(R), t, 0.4, 0.3, -0.5); G.s('gravel', 0x84827d); flat(G, off(R, -0.4), t + 0.05);
  G.s('metal', 0xa2a8ad); for (let i = 0; i < 5; i++) box(G, 48 + i * 14, t, 392 + i * 5, 7, 2.2, 4.5, -0.08);
  // «созвездие» огоньков на решётке
  N.s('glow', 0xffffff); L.W.P.forEach((q, i) => { if (i % 2) return; const n = L.W.N[i], v = L.yB[i] + (L.yT[i] - L.yB[i]) * (0.3 + 0.45 * Math.abs(Math.sin(i * 12.9))); if (L.yT[i] - L.yB[i] > 5) box(N, q[0] + n[0] * 0.35, v, q[1] + n[1] * 0.35, 0.14, 0.14, 0.14); });
  D.signs.add('CONGRESS HALL', frame([30, 492], [100, 492], 0), 30, L.roof - 8.2, 1.6, 0.01);
  for (const [x, z] of [[14, 440], [18, 400], [22, 360], [60, 503], [100, 500], [131, 450], [134, 400], [138, 370]]) D.light(x, z, 20, '255,196,120', 0.6);
  // переход к гостинице: узорный мост на уровне второго этажа
  const A = [83.5, 312.5], B = [80.85, 342.4], F = frame(A, B, 0), y0 = H0 + 5.6, y1 = H0 + 9.6, w = 7; for (const s of [1, -1]) { const c = F.side ? null : null, X = s > 0 ? frame([A[0] + F.nx * w / 2, A[1] + F.nz * w / 2], [B[0] + F.nx * w / 2, B[1] + F.nz * w / 2]) : frame([B[0] - F.nx * w / 2, B[1] - F.nz * w / 2], [A[0] - F.nx * w / 2, A[1] - F.nz * w / 2]); G.s('girW', WHITE, 2.35, 2.35); rect(G, X, 0, X.len, y0, y1); G.s('white', WHITE); bar(G, X, -0.4, X.len + 0.4, y1 - 0.05, y1 + 0.55, -1, 0.4); bar(G, X, -0.4, X.len + 0.4, y0 - 0.55, y0 + 0.05, -1, 0.4); }
  const P4 = [F.p(0, 0, w / 2), F.p(F.len, 0, w / 2), F.p(F.len, 0, -w / 2), F.p(0, 0, -w / 2)].map(q => [q[0], q[2]]); G.s('copper', 0xa87544, 1.8, 1.2); flat(G, P4, y0 - 0.4, false); G.s('gravel', 0x9b9891); flat(G, P4, y1 + 0.3); for (const u of [5, F.len - 5]) for (const s of [-1, 1]) { const q = F.p(u, 0, s * 2.6); G.s('white', 0xdfe0dd); cyl(G, q[0], q[2], H0, y0, 0.3, 0.3, 10); D.circ.push([q[0], q[2], 0.32, H0 - 1, 5]); } D.light(82.5, 324, 12, '255,196,120', 0.6);
}

export function opera(D) {
  const b = D.B.get(1330692190), p = D.part('opera'), G = p.core, N = p.near, O = obb(b.R), Q = fillet(quad(O.x, O.z, O.c, O.s, O.w, O.h), 9, 9), W = path(Q, 1.8), C = quad(O.x, O.z, O.c, O.s, O.w - 8, O.h - 8);
  // верх: светлая плита с волнистым нижним краем: у углов опускается, над входами поднимается
  const k = waves(W, C.map((c, i) => ({ p: c, k: 1 - i * 0.08 })), 27), top = H0 + 12.4, yB = k.map(v => lerp(H0 + 8.6, H0 + 4.4, v)); G.s('finW', 0xe6dccb, 1.1, 1, 2); strip(G, W, i => [0, yB[i]], () => [0, top - 1.3], { cw: 1.1, vy: H0 });
  G.s('white', 0xf1f1ee, 2.4, 1); strip(G, W, () => [0.05, top - 1.35], () => [1.5, top - 0.5]); strip(G, W, () => [1.5, top - 0.5], () => [1.5, top]); strip(G, W, () => [1.5, top], () => [-0.6, top + 0.25]); G.s('glow', 0xffd9a0); strip(G, W, () => [0.4, top - 1.16], () => [0.55, top - 1.08]);
  G.s('white', 0xf1f1ee, 2.4, 1); strip(G, W, i => [0.9, yB[i] - 0.25], i => [0.9, yB[i] + 0.35]); strip(G, W, i => [0.9, yB[i] + 0.35], i => [0, yB[i] + 0.6]); G.s('gold', 0xc9985c, 1.5, 1).ao(0.7, 1); strip(G, W, i => [-4, yB[i] + 1], i => [0.9, yB[i] - 0.25]); G.ao(1);
  G.s('lobby', 0x9fb6bd, 1.8, 6, 4); strip(G, W, () => [-4, H0 + 0.1], i => [-4, yB[i] + 1.02], { cw: 1.8, vy: H0 + 0.1 }); G.s('seam', 0xd8d9d6, 1, 1); flat(G, ring(W, -0.55), top + 0.24);
  const bx = quad(O.x, O.z, O.c, O.s, O.w * 0.52, O.h * 0.5); G.s('louver', 0x3b3f43, 2, 0.4); walls(G, bx, top, top + 3.4, { nv: 9 }); G.s('gravel', 0x55585a); flat(G, bx, top + 3.4); G.s('white', 0xd6d8d7); band(G, path(bx), top + 3.3, 0.3, 0.15, -0.3);
  const r = ring(W, -1.4); G.s('white', 0xe7e4dc); for (let i = 0, s = 0; i < W.m - 1; i++) { if (W.S[i] < s) continue; s = W.S[i] + 6.4; cyl(G, r[i][0], r[i][1], H0, yB[i] + 0.4, 0.27, 0.27, 10); D.circ.push([r[i][0], r[i][1], 0.3, H0 - 1, 5]); }
  D.solid([Q], 0); D.solid([ring(W, -4)], 1); const F = frame(quad(O.x, O.z, O.c, O.s, O.w, O.h)[0], quad(O.x, O.z, O.c, O.s, O.w, O.h)[1]); for (const f of [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, c]) => frame(quad(O.x, O.z, O.c, O.s, O.w, O.h)[a], quad(O.x, O.z, O.c, O.s, O.w, O.h)[c], 0))) { const q = f.p(f.len / 2, 0, 3); D.light(q[0], q[2], 20, '255,200,130', 0.6); if (f.len > 50) D.signs.add('OPERA', f, f.len / 2, top - 0.05 - 1.9, 1.62, 0.95, { c: '#7a5a30', ls: 0.3 }); }
}
