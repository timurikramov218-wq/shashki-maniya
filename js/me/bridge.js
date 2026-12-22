// Конструктор карты — мосты. Участок дороги с флагом «мост» поднимается над землёй, водой и другими дорогами (без
// перекрёстка с ними), с плавными пандусами на концах. Шесть видов: балочный, арочный, подвесной, вантовый, ферма,
// каменный. Опоры не встают на дороги, которые проходят внизу.
import * as THREE from 'three';
import { rib, at, box } from './roads.js';
import { clamp, lerp } from './common.js';

export const BST = { 1: 'Балочный', 2: 'Арочный', 3: 'Подвесной', 4: 'Вантовый', 5: 'Ферма', 6: 'Каменный' };
export const BH = [4, 60, 7];   // высота над землёй: мин, макс, обычная
export const stepH = (h, d) => clamp(h + d * (h + (d > 0 ? 0.1 : -0.1) < 12 ? 1 : h + (d > 0 ? 0.1 : -0.1) < 30 ? 2 : 5), BH[0], BH[1]);
export const BGAP = 6.8;        // от нижней дороги до верхней: проезд 5.4 м и толщина моста

// высоты моста: P — точки, y — профиль по рельефу, need — минимальная высота над дорогами внизу (или −∞)
export function rise(P, y, need, ya0, yb0) {
  const n = P.length;
  for (let a = 0; a < n; a++) {
    if (!P[a].bs) continue; let b = a; while (b + 1 < n && P[b + 1].bs) b++;
    const sa = P[a].s, L = P[b].s - sa; if (L < 6) { a = b; continue; }
    const ya = a === 0 && ya0 !== null ? ya0 : y[a], yb = b === n - 1 && yb0 !== null ? yb0 : y[b], ln = i => lerp(ya, yb, (P[i].s - sa) / L), t = []; let up = 0;
    for (let i = a; i <= b; i++) { const v = Math.max(ln(i), Math.max(y[i], 0) + P[i].bh, need[i]); t.push(v); up = Math.max(up, v - ln(i)); }
    const gr = clamp(2.7 * up / L, 0.06, 0.15) + Math.abs(yb - ya) / L;
    for (let i = 1; i < t.length; i++) t[i] = Math.max(t[i], t[i - 1] - gr * (P[a + i].s - P[a + i - 1].s));
    for (let i = t.length - 2; i >= 0; i--) t[i] = Math.max(t[i], t[i + 1] - gr * (P[a + i + 1].s - P[a + i].s));
    for (let i = a; i <= b; i++) y[i] = Math.min(t[i - a], ya + gr * (P[i].s - sa), yb + gr * (P[b].s - P[i].s));
    a = b;
  }
}

const lin = h => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
const WHT = lin(0xe3e6e8), RED = lin(0xb8432c), TEAL = lin(0x55757d), GREY = lin(0x8d9499), CAB = lin(0xc9ced2);
// брус между точками a и b; w — толщина вбок, h — вверх
function bar(B, a, b, w, h, c) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
  let s = [-d[2], 0, d[0]], q = Math.hypot(s[0], s[2]); if (q < 0.05) s = [1, 0, 0]; else { s[0] /= q; s[2] /= q; }
  const t = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]], P = (o, i, j) => [o[0] + s[0] * w / 2 * i + t[0] * h / 2 * j, o[1] + s[1] * w / 2 * i + t[1] * h / 2 * j, o[2] + s[2] * w / 2 * i + t[2] * h / 2 * j], uv = [0, 0, l, 0, l, 1, 0, 1];
  B.q(P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), P(a, 1, 1), s, uv, c); B.q(P(a, -1, -1), P(b, -1, -1), P(b, -1, 1), P(a, -1, 1), s.map(v => -v), uv, c);
  B.q(P(a, -1, 1), P(b, -1, 1), P(b, 1, 1), P(a, 1, 1), t, uv, c); B.q(P(a, -1, -1), P(b, -1, -1), P(b, 1, -1), P(a, 1, -1), t.map(v => -v), uv, c);
}

// мост на участке k0…k1 дороги p. X: ground(x, z), hit(x, z, y, r) — внизу дорога, top — уровень тротуара
export function buildBridge(G, p, k0, k1, R, st, X) {
  const s0 = p[k0].s, s1 = p[k1].s, L = s1 - s0, ho = R.hwO, top = X.top, C = G.conc, S = G.steel;
  const T = (s, u, h) => { const q = at(p, s), l = Math.hypot(q.dx, q.dz) || 1; return [q.x - q.dz / l * u, q.y + h, q.z + q.dx / l * u]; };
  const dirAt = s => { const q = at(p, s), l = Math.hypot(q.dx, q.dz) || 1; return [q.dx / l, q.dz / l]; };
  const gnd = (s, u) => { const q = T(s, u, 0); return X.ground(q[0], q[2]); }, clear = s => T(s, 0, 0)[1] - Math.min(gnd(s, 0), gnd(s, ho), gnd(s, -ho));
  const ok = (s, us, r) => us.every(u => { const q = T(s, u, 0); return !X.hit(q[0], q[2], q[1], r); });
  const free = (s, us, r, lim) => { for (const d of [0, 3, -3, 6, -6, 9, -9, 12, -12, 16, -16, 20, -20]) if (Math.abs(d) <= lim && s + d > s0 + 1 && s + d < s1 - 1 && ok(s + d, us, r)) return s + d; return null; };
  const blk = (s, u, ha, hb, y0, y1, B = C, c) => { if (y1 - y0 < 0.1) return; const q = T(s, u, 0), [dx, dz] = dirAt(s); box(B, q[0], (y0 + y1) / 2, q[2], -dz, dx, ha, (y1 - y0) / 2, hb, c); };   // ha — поперёк, hb — вдоль
  // полотно: борта, низ
  for (const sd of [-1, 1]) {
    const u = sd * ho, w = st === 1 || st === 6 ? 1.0 : 0.35, o = { k0, k1 };
    rib(C, p, u, top + w, u, -1.4, { ...o, vy: true, f: sd }); rib(C, p, sd * (ho - 0.3), top + w, u, top + w, { ...o, f: 'u' }); rib(C, p, sd * (ho - 0.3), top, sd * (ho - 0.3), top + w, { ...o, vy: true, f: -sd });
    if (w < 1) { const c = st === 3 ? RED : st === 5 ? TEAL : WHT, m = sd * (ho - 0.15); for (const y of [0.68, 1.02]) for (const f of [1, -1]) rib(S, p, m, top + y, m, top + y + 0.08, { ...o, vy: true, f, c }); rib(S, p, m - 0.05, top + 1.11, m + 0.05, top + 1.11, { ...o, f: 'u', c });
      for (let s = s0 + 1.5; s < s1; s += 3) { const q = T(s, m, 0); blk(s, m, 0.04, 0.05, q[1] + top + 0.3, q[1] + top + 1.05, S, c); } }
  }
  rib(C, p, -ho, -1.4, ho, -1.4, { k0, k1, f: 'd' });
  // опоры и устои
  const pier = s => { const y = T(s, 0, 0)[1] - 1.4, w = Math.min(ho - 0.4, 9); if (y - gnd(s, 0) < 0.6) return; blk(s, 0, w, 1, y - 1, y);
    if (ho < 5.6) blk(s, 0, Math.min(w - 1, 2.2), 0.65, gnd(s, 0) - 1.2, y - 1); else for (const u of [-1, 1]) blk(s, u * w * 0.62, 0.9, 0.75, gnd(s, u * w * 0.62) - 1.2, y - 1); };
  const pu = [-ho * 0.7, 0, ho * 0.7], piers = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); for (let i = 1; i < n; i++) { const s = free(a + (b - a) * i / n, pu, 1.6, step * 0.45); if (s !== null) pier(s); } };
  if (st !== 6) for (const s of [s0 + 0.7, s1 - 0.7]) { const y = T(s, 0, 0)[1] - 1.4; if (ok(s, pu, 1)) blk(s, 0, ho - 0.05, 0.7, Math.min(gnd(s, 0), gnd(s, ho), gnd(s, -ho)) - 1.5, y + 0.05); }

  if (st === 1) piers(s0, s1, clear((s0 + s1) / 2) > 24 ? 38 : 25);
  else if (st === 2) {
    const deep = [0.35, 0.5, 0.65].every(f => clear(s0 + L * f) > 13), n = Math.max(1, Math.ceil(L / (deep ? 170 : 130))), J = [s0]; for (let i = 1; i < n; i++) { const s = free(s0 + L * i / n, pu, 1.6, 20); if (s !== null) { J.push(s); pier(s); } } J.push(s1);
    for (let j = 0; j + 1 < J.length; j++) { const a = J[j], w = J[j + 1] - a, m = Math.max(10, Math.round(w / 6)), f = t => 4 * t * (1 - t);
      if (deep) { const d = Math.min(w * 0.36, clear(a + w / 2) - 3.5), y = t => -2 - d * (1 - f(t));   // арка под дорогой, на ней стойки
        for (const u of [-1, 1].map(v => v * (ho - 1.1))) for (let i = 0; i < m; i++) { const A = T(a + w * i / m, u, y(i / m)), B = T(a + w * (i + 1) / m, u, y((i + 1) / m)); bar(C, A, B, 1.5, 1.5); if (i && y(i / m) < -2.6) bar(C, A, T(a + w * i / m, u, -1.4), 0.7, 0.7); }
        for (let i = 1; i < m; i++) if (y(i / m) < -3) bar(C, T(a + w * i / m, -(ho - 1.1), y(i / m)), T(a + w * i / m, ho - 1.1, y(i / m)), 0.6, 0.6); continue; }
      const rs = clamp(w * 0.2, 7, 32), U = ho + 0.6, y = t => -0.7 + rs * f(t);   // арки над дорогой, полотно на подвесках
      for (const sd of [-1, 1]) for (let i = 0; i < m; i++) { const A = T(a + w * i / m, sd * U, y(i / m)), B = T(a + w * (i + 1) / m, sd * U, y((i + 1) / m)); bar(S, A, B, 0.9, 1.1, WHT); if (i) { bar(S, A, T(a + w * i / m, sd * U, -0.6), 0.13, 0.13, CAB); } }
      for (const sd of [-1, 1]) rib(S, p, sd * (ho + 1.05), -0.2, sd * (ho + 1.05), -1.2, { k0, k1, vy: true, f: sd, c: WHT }), rib(S, p, sd * ho, -0.2, sd * (ho + 1.05), -0.2, { k0, k1, f: 'u', c: WHT }), rib(S, p, sd * ho, -1.2, sd * (ho + 1.05), -1.2, { k0, k1, f: 'd', c: WHT });
      for (let i = 1; i < m; i++) if (y(i / m) > 6.6) bar(S, T(a + w * i / m, -U, y(i / m)), T(a + w * i / m, U, y(i / m)), 0.45, 0.5, WHT); }
  } else if (st === 3) {
    const U = ho + 1.1, us = [-U, U], a = free(s0 + L * 0.22, us, 1.8, L * 0.12) ?? s0 + L * 0.22, b = free(s0 + L * 0.78, us, 1.8, L * 0.12) ?? s0 + L * 0.78, w = b - a, sag = Math.max(w / 9, 5.5), H = sag + 2;
    const cy = s => s < a ? lerp(-0.4, H, ((s - s0) / (a - s0)) ** 1.35) : s > b ? lerp(-0.4, H, ((s1 - s) / (s1 - b)) ** 1.35) : 2 + sag * (2 * (s - a) / w - 1) ** 2, n = Math.max(8, Math.round(L / 6));
    const xs = [...Array.from({ length: n + 1 }, (_, i) => s0 + L * i / n), a, b].sort((x, y) => x - y);
    for (const u of us) { for (let i = 0; i + 1 < xs.length; i++) if (xs[i + 1] - xs[i] > 0.05) bar(S, T(xs[i], u, cy(xs[i])), T(xs[i + 1], u, cy(xs[i + 1])), 0.38, 0.38, RED); for (const s of xs) if (cy(s) > 0.6 && Math.abs(s - a) > 1.5 && Math.abs(s - b) > 1.5) bar(S, T(s, u, cy(s)), T(s, u, -0.8), 0.11, 0.11, CAB); }
    for (const s of [a, b]) { const y = T(s, 0, 0)[1]; for (const u of us) { blk(s, u, 0.75, 1.05, y - 3, y + H + 1.2, S, RED); blk(s, u, 1.2, 1.7, gnd(s, u) - 1.5, y - 3); }
      blk(s, 0, U, 0.8, y - 3.1, y - 1.4, S, RED); blk(s, 0, U, 0.6, y + H - 0.6, y + H + 0.7, S, RED); if (H > 13) blk(s, 0, U, 0.55, y + H * 0.58, y + H * 0.58 + 1.1, S, RED); }
    for (const sd of [-1, 1]) rib(S, p, sd * (U + 0.2), -0.6, sd * (U + 0.2), -1.4, { k0, k1, vy: true, f: sd, c: RED }), rib(S, p, sd * ho, -0.6, sd * (U + 0.2), -0.6, { k0, k1, f: 'u', c: RED }), rib(S, p, sd * ho, -1.4, sd * (U + 0.2), -1.4, { k0, k1, f: 'd', c: RED });
  } else if (st === 4) {
    const U = ho + 1.3, us = [-U, U], F = L < 210 ? [0.5] : [0.26, 0.74], Q = F.map(f => free(s0 + L * f, us, 1.8, L * 0.12) ?? s0 + L * f);
    Q.forEach((s, i) => { const lo = i ? (Q[i - 1] + s) / 2 : s0, hi = i + 1 < Q.length ? (Q[i + 1] + s) / 2 : s1, H = clamp(Math.max(s - lo, hi - s) * 0.42, 15, 62), y = T(s, 0, 0)[1], lu = h => lerp(U, 0.7, clamp(h / H, 0, 1) ** 1.1);
      for (const sd of [-1, 1]) { blk(s, sd * U, 1, 1.5, gnd(s, sd * U) - 1.5, y - 1.2); const m = 6; for (let k = 0; k < m; k++) bar(C, T(s, sd * lu(H * k / m), -1.4 + (H + 1.4) * k / m), T(s, sd * lu(H * (k + 1) / m), -1.4 + (H + 1.4) * (k + 1) / m), 1.7, 1.7);
        for (const [e, dr] of [[lo, -1], [hi, 1]]) { const D = Math.abs(e - s) - 2, k = Math.max(3, Math.round(D / 9)); for (let q = 1; q <= k; q++) { const h = H * lerp(0.6, 0.97, q / k); bar(S, T(s, sd * lu(h), h), T(s + dr * (4 + (D - 4) * q / k), sd * (ho + 0.35), -0.4), 0.16, 0.16, WHT); } } }
      blk(s, 0, U, 1, y - 2.8, y - 1.4); blk(s, 0, 1.3, 1.1, y + H - 0.4, y + H + 3); });
    for (const sd of [-1, 1]) rib(C, p, sd * (ho + 0.6), -0.3, sd * (ho + 0.6), -1.4, { k0, k1, vy: true, f: sd }), rib(C, p, sd * ho, -0.3, sd * (ho + 0.6), -0.3, { k0, k1, f: 'u' }), rib(C, p, sd * ho, -1.4, sd * (ho + 0.6), -1.4, { k0, k1, f: 'd' });
  } else if (st === 5) {
    const n = Math.max(2, Math.round(L / 6.5)), U = ho + 0.45, H = 7, s = i => s0 + L * i / n, b = (i, u, h, j, v, k, w = 0.36) => bar(S, T(s(i), u, h), T(s(j), v, k), w, w, TEAL);
    for (const u of [-U, U]) for (let i = 0; i < n; i++) { b(i, u, -0.5, i + 1, u, -0.5, 0.5); if (i > 0 && i < n - 1) b(i, u, H, i + 1, u, H, 0.5); if (i > 0) b(i, u, -0.5, i, u, H, 0.3); const up = i < n / 2; if (i === 0) b(0, u, -0.5, 1, u, H, 0.5); else if (i === n - 1) b(n, u, -0.5, n - 1, u, H, 0.5); else if (up) b(i, u, H, i + 1, u, -0.5, 0.28); else b(i, u, -0.5, i + 1, u, H, 0.28); }
    for (let i = 1; i < n; i++) { b(i, -U, H, i, U, H, 0.32); if (i < n - 1) { b(i, -U, H, i + 1, U, H, 0.18); b(i, U, H, i + 1, -U, H, 0.18); } }
    piers(s0, s1, 46);
  } else if (st === 6) {
    // каменный виадук: пролёты с арками между быками
    const hm = clear((s0 + s1) / 2), step = clamp(hm * 1.25, 10, 22), n = Math.max(1, Math.round(L / step)), Q = [s0]; for (let i = 1; i < n; i++) { const s = free(s0 + L * i / n, [-ho, -ho / 2, 0, ho / 2, ho], 1.8, step * 0.45); if (s !== null && s - Q[Q.length - 1] > 5) Q.push(s); } Q.push(s1);
    const B = G.stone, us = 5, W = ho - 0.02, face = (a, ya, b, yb) => { for (const sd of [-1, 1]) { const A = T(a, sd * W, 0), D = T(b, sd * W, 0), [dx, dz] = dirAt((a + b) / 2), nr = [-dz * sd, 0, dx * sd]; B.q([A[0], ya, A[2]], [D[0], yb, D[2]], [D[0], D[1] - 0.9, D[2]], [A[0], A[1] - 0.9, A[2]], nr, [a / us, ya / us, b / us, yb / us, b / us, D[1] / us, a / us, A[1] / us]); } };
    const across = (a, ya, b, yb, nr) => { const A = T(a, -W, 0), E = T(a, W, 0), D = T(b, -W, 0), F = T(b, W, 0), v = Math.hypot(b - a, yb - ya) / us; B.q([A[0], ya, A[2]], [E[0], ya, E[2]], [F[0], yb, F[2]], [D[0], yb, D[2]], nr, [0, 0, 2 * W / us, 0, 2 * W / us, v, 0, v]); };
    for (let j = 0; j + 1 < Q.length; j++) { const a = Q[j] + (j ? 1.1 : 1.6), b = Q[j + 1] - (j + 2 < Q.length ? 1.1 : 1.6), w = b - a, lo = s => Math.min(gnd(s, 0), gnd(s, W), gnd(s, -W)) - 1.5, gm = Math.min(lo(a), lo((a + b) / 2), lo(b)) + 1.5, cr = Math.min(T(a, 0, 0)[1], T(b, 0, 0)[1], T((a + b) / 2, 0, 0)[1]) - 2.1, r = Math.min(w / 2, Math.max(0.5, (cr - gm) * 0.85)), sp = cr - r;
      face(Q[j], lo(Q[j]), a, lo(a)); face(b, lo(b), Q[j + 1], lo(Q[j + 1])); const [dx, dz] = dirAt(a), [ex, ez] = dirAt(b); if (sp > lo(a)) across(a, lo(a), a + 0.001, sp, [dx, 0, dz]); if (sp > lo(b)) across(b, lo(b), b + 0.001, sp, [-ex, 0, -ez]);
      const m = 12, f = i => { const t = -Math.cos(i / m * Math.PI); return [a + w * (t + 1) / 2, sp + r * Math.sqrt(Math.max(0, 1 - t * t)), t]; }; for (let i = 0; i < m; i++) { const [x0, y0, t0] = f(i), [x1, y1, t1] = f(i + 1), t = (t0 + t1) / 2, c = Math.sqrt(1 - t * t); face(x0, y0, x1, y1); across(x0, y0, x1, y1, [-dx * t, -c, -dz * t]); } }
    for (const [s, k] of [[s0, -1], [s1, 1]]) { const [dx, dz] = dirAt(s), y = T(s, 0, 0)[1]; across(s, Math.min(gnd(s, 0), gnd(s, W), gnd(s, -W)) - 1.5, s + 0.001, y - 1, [dx * k, 0, dz * k]); }
    for (const sd of [-1, 1]) rib(C, p, sd * (ho + 0.25), -0.75, sd * (ho + 0.25), -1.15, { k0, k1, vy: true, f: sd }), rib(C, p, sd * ho, -0.75, sd * (ho + 0.25), -0.75, { k0, k1, f: 'u' }), rib(C, p, sd * ho, -1.15, sd * (ho + 0.25), -1.15, { k0, k1, f: 'd' });
  }
}
