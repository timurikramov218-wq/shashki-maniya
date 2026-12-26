// Дорожная разметка. Белая: полосы, сплошные перед перекрёстком, стоп-линии, стрелки, треугольники «уступи дорогу», зебры, цифры скорости.
// Жёлтая: линии у бордюра (остановка запрещена), «вафли» на перекрёстках, зигзаг на остановках, бело-жёлтые зебры; в городе игрока ещё осевая.
// Всё это — плоская геометрия в 12 мм над асфальтом, повторяет изгибы и уклоны дороги.
import { at, rib, RT } from './roads.js';
import { clamp } from './common.js';

const W = [255, 255, 255], Y = [240, 128, 6], H = 0.012, RANK = { hwy: 6, bul: 5, dbl: 4.5, avenue: 4, st4: 3.5, road: 3, street: 2, amr: 2, dirt: 1, drag: 0 };
export const lanesOf = R => R.dirt || R.drag ? 1 : Math.max(1, Math.round(R.cw / 3.6));
// отрезок пути; лишние точки на прямой выбрасываются
const cutP = (p, s0, s1) => { const o = [at(p, s0)]; let l = o[0]; for (const q of p) if (q.s > s0 + 0.05 && q.s < s1 - 0.05) { if (q.s - l.s < 12 && Math.abs(q.dx - l.dx) + Math.abs(q.dz - l.dz) < 8e-4 && Math.abs((q.dy || 0) - (l.dy || 0)) < 5e-4) continue; o.push(q); l = q; } o.push(at(p, s1)); for (const q of [o[0], o[o.length - 1]]) { const m = Math.hypot(q.dx, q.dz) || 1; q.dx /= m; q.dz /= m; } return o; };
const rad = (p, k) => { let a = k, b = k; while (a > 0 && p[k].s - p[a].s < 7) a--; while (b < p.length - 1 && p[b].s - p[k].s < 7) b++; const g = Math.abs(Math.atan2(p[a].dx * p[b].dz - p[a].dz * p[b].dx, p[a].dx * p[b].dx + p[a].dz * p[b].dz)); return g < 1e-3 ? 1e9 : (p[b].s - p[a].s) / g; };

// плоские фигуры в осях водителя: b — вправо, a — вперёд; f(b, a) → [x, y, z]
const poly = (M, f, P, c) => { const I = P.map(([b, a]) => { const v = f(b, a); return M.v(v[0], v[1], v[2], 0, 1, 0, 0, 0, c); }); for (let i = 1; i + 1 < I.length; i++) M.t(I[0], I[i], I[i + 1], 0, 1, 0); };
const G = { 0: [[0, 0, 0, 1, 6, 1, 6, 0, 0, 0]], 1: [[3, 0, 3, 1, 1, 0.8]], 2: [[0, 1, 6, 1, 6, 0.5, 0, 0.5, 0, 0, 6, 0]], 3: [[0, 1, 6, 1, 6, 0, 0, 0], [1, 0.5, 6, 0.5]], 4: [[0, 1, 0, 0.42, 6, 0.42], [6, 1, 6, 0]], 5: [[6, 1, 0, 1, 0, 0.52, 6, 0.52, 6, 0, 0, 0]], 6: [[6, 1, 0, 1, 0, 0, 6, 0, 6, 0.52, 0, 0.52]], 7: [[0, 1, 6, 1, 2.4, 0]], 8: [[0, 0, 0, 1, 6, 1, 6, 0, 0, 0], [0, 0.5, 6, 0.5]], 9: [[0, 0, 6, 0, 6, 1, 0, 1, 0, 0.48, 6, 0.48]],
  С: [[6, 1, 0, 1, 0, 0, 6, 0]], Т: [[0, 1, 6, 1], [3, 1, 3, 0]], О: [[0, 0, 0, 1, 6, 1, 6, 0, 0, 0]], П: [[0, 0, 0, 1, 6, 1, 6, 0]], А: [[0, 0, 3, 1, 6, 0], [1.2, 0.36, 4.8, 0.36]], Д: [[0, -0.12, 0, 0.02, 6, 0.02, 6, -0.12], [1, 0, 2.2, 1, 5, 1, 5, 0]], Е: [[6, 1, 0, 1, 0, 0, 6, 0], [0, 0.5, 5, 0.5]], И: [[0, 1, 0, 0, 6, 1, 6, 0]] };
const text = (M, f, s, w, h, c = W) => { const n = s.length, g = w * 0.42, x0 = -(n * w + (n - 1) * g) / 2, t = w * 0.115; [...s].forEach((ch, i) => { for (const L of G[ch] || []) for (let k = 0; k + 3 < L.length; k += 2) { const ax = L[k] / 6 * w, ay = L[k + 1] * w * 1.7, bx = L[k + 2] / 6 * w, by = L[k + 3] * w * 1.7, l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l * t, dy = (by - ay) / l * t, q = (x, y) => [x0 + i * (w + g) + x, y / (w * 1.7) * h]; poly(M, f, [q(ax - dx - dy, ay - dy + dx), q(ax - dx + dy, ay - dy - dx), q(bx + dx + dy, by + dy - dx), q(bx + dx - dy, by + dy + dx)], c); } }); };
// стрелка на полосе: прямо, налево, направо в любом сочетании
function arrow(M, f, S, L, R, k = 1) {
  const g = (b, a) => f(b * k, a * k), one = !!S + !!L + !!R === 1; if (S) { poly(M, g, [[-0.09, 0], [0.09, 0], [0.09, 3.3], [-0.09, 3.3]], W); poly(M, g, [[-0.4, 3.2], [0.4, 3.2], [0, 5.2]], W); } else poly(M, g, [[-0.09, 0], [0.09, 0], [0.09, one ? 2.5 : 1.9], [-0.09, one ? 2.5 : 1.9]], W);
  for (const [on, e] of [[L, -1], [R, 1]]) if (on) { const a = one ? 2.4 : S ? 1.15 : 1.8; poly(M, g, [[-0.09 * e, a], [0.09 * e, a - 0.1], [0.6 * e, a + 0.95], [0.6 * e, a + 1.4], [0.42 * e, a + 1.35]], W); poly(M, g, [[0.52 * e, a + 0.35], [1.28 * e, a + 1.3], [0.52 * e, a + 2.15]], W); }
}
// куда можно ехать с въезда l: [налево, прямо, направо]
const ways = (n, l) => { const o = [false, false, false]; for (const m of n.L) { if (m === l) continue; const g = Math.atan2(-l.dx * m.dz + l.dz * m.dx, -l.dx * m.dx - l.dz * m.dz); o[g > 0.55 ? 2 : g < -0.55 ? 0 : 1] = true; } return o; };
// главная дорога на перекрёстке без светофора — так же, как у знаков: самые важные и самые «прямые» две стороны
function mains(n) { const A = n.L, k = l => RANK[l.e.t] ?? 0, top = Math.max(...A.map(k)), T = A.filter(l => k(l) === top), Q = T.length > 1 ? T : A; let pr = null; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const d = Q[i].dx * Q[j].dx + Q[i].dz * Q[j].dz; if (!pr || d < pr[0]) pr = [d, Q[i], Q[j]]; } return pr ? [pr[1], pr[2]] : []; }

// ---------- вдоль дороги. o: na, nb — перекрёстки на концах (или null), la, lb — их въезды, yc — жёлтая осевая, pk — у обочин стоят машины ----------
export function chainMarks(M, p, R, o) {
  const len = p[p.length - 1].s, hw = R.hwC, md = R.med, n = lanesOf(R), lw = R.cw / n, C = o.yc ? Y : W, city = R.city, za = o.na ? 4.9 : 0, zb = o.nb ? 4.9 : 0, s0 = za, s1 = len - zb; if (len < 1) return;
  const line = (u, a, b, w = 0.15, c = W) => { a = Math.max(a, 0); b = Math.min(b, len); if (b - a > 0.4) rib(M, cutP(p, a, b), u - w / 2, H, u + w / 2, H, { f: 'u', c }); };
  const dash = (u, a, b, d, g, w = 0.15, c = W) => { const m = Math.floor((b - a + g) / (d + g)); if (m < 1) return; const e = (b - a - m * d) / Math.max(1, m), k = m > 1 ? (b - a - d) / (m - 1) : 0; for (let i = 0; i < m; i++) { const s = m > 1 ? a + i * k : a + e / 2; line(u, s, s + d, w, c); } };
  if (R.drag) { line(0, s0, s1, 0.22); for (const e of [-1, 1]) line(e * (hw - 0.25), s0, s1, 0.25); return; }
  const Z = Math.min(city ? (n > 1 ? 24 : 14) : 34, (s1 - s0) * 0.42), D = R.city ? [3, 6] : n > 1 ? [6, 12] : [4, 8], zA = o.na ? Z : 0, zB = o.nb ? Z : 0;
  // осевая: на прямой прерывистая, у перекрёстков и на крутых поворотах сплошная; четыре полосы без разделителя — двойная сплошная
  if (md === 0) {
    if (n > 1) for (const e of [-0.14, 0.14]) line(e, s0, s1, 0.12, C);
    else { const lim = city ? 24 : 75, K = p.map((q, k) => rad(p, k) < lim), S = []; if (zA) S.push([s0, s0 + zA]); let a = -1; for (let k = 0; k < p.length; k++) { if (K[k] && a < 0) a = p[k].s; if (a >= 0 && (!K[k] || k === p.length - 1)) { S.push([Math.max(s0, a - 8), Math.min(s1, p[k].s + 8)]); a = -1; } } if (zB) S.push([s1 - zB, s1]);
      const J = []; for (const q of S.sort((x, y) => x[0] - y[0])) { const l = J[J.length - 1]; if (l && q[0] - l[1] < 14) l[1] = Math.max(l[1], q[1]); else J.push(q); } let s = s0; for (const [x, y] of J) { if (x - s > D[0]) dash(0, s + 2, x - 2, ...D, 0.14, C); if (!city) { line(-0.13, x, y, 0.11, C); line(0.13, x, y, 0.11, C); } else line(0, x, y, 0.14, C); s = y; } if (s1 - s > D[0]) dash(0, s + 2, s1 - 1, ...D, 0.14, C); }
  } else for (const e of [-1, 1]) line(e * (md + 0.2), city ? s0 - 4 * !!o.na : s0, city ? s1 + 4 * !!o.nb : s1, city ? 0.12 : 0.18, C);
  for (const e of [-1, 1]) {
    const J = e > 0 ? o.nb : o.na, m = Math.max(1, n - (o.pk ? 1 : 0)), S = t => e > 0 ? len - t : t, seg = (t0, t1, u, w, c) => line(u, Math.min(S(t0), S(t1)), Math.max(S(t0), S(t1)), w, c), F = (t, uc) => (b, a) => { const q = at(p, S(t - a)), u = e * (uc + b), l = Math.hypot(q.dx, q.dz) || 1; return [q.x - q.dz / l * u, q.y + H, q.z + q.dx / l * u]; };
    // между полосами
    for (let i = 1; i < n; i++) { const u = e * (md + lw * i), a = e > 0 ? s0 : s0 + zA, b = e > 0 ? s1 - zB : s1; if (J) seg(4.9, 4.9 + Z, u, 0.15); dash(u, a + 1, b - 1, ...D); }
    // край: за городом белая сплошная, в городе жёлтая — у перекрёстков сплошная, на проспектах дальше прерывистая
    if (!city) line(e * (hw - 0.27), 0, len, 0.2);
    else { const u = e * (hw - 0.2), k = n > 1 ? 26 : 13, a = o.na ? Math.min(k, len / 2) : 0, b = o.nb ? Math.min(k, len / 2) : 0; if (a) line(u, 0, a, 0.13, Y); if (b) line(u, len - b, len, 0.13, Y); if (n > 1 && !o.pk && len - a - b > 8) { if (md > 0) dash(u, a + 1, len - b - 1, 1.6, 1.6, 0.13, Y); else line(u, a, len - b, 0.12); } }
    if (!J || len < 12) continue; const l = e > 0 ? o.lb : o.la, tl = J.tl, main = !tl && mains(J).includes(l);
    // зебра; на проспектах и у светофоров — бело-жёлтая
    if (city && !(e > 0 ? o.xb : o.xa)) { const yw = n > 1 || tl; for (const d of [-1, 1]) for (let u = md + 0.42; u + 0.5 < hw - 0.28; u += 1.05) { const x = d * e, u0 = x > 0 ? u : -u - 0.5; seg(0.8, 3.8, u0 + 0.25, 0.5, W); if (yw && u + 1.5 < hw - 0.28) seg(0.8, 3.8, x > 0 ? u + 0.775 : -u - 0.775, 0.55, Y); } }
    // стоп-линия у светофора, «уступи» — треугольники, на главной ничего не нужно
    if (tl) seg(4.35, 4.8, e * (md + 0.12 + (hw - 0.45 - md) / 2), hw - 0.6 - md, W); else if (!main) for (let b = Math.max(md, 0.15) + 0.3; b + 0.55 < hw - 0.2; b += 0.8) poly(M, F(5.1, 0), [[b, 0.7], [b + 0.55, 0.7], [b + 0.275, 0]], W);
    // стрелки по полосам — туда же, куда едет поток
    const w = ways(J, l), k = city ? 1 : 1.35; if (n > 1 || tl) for (const t of n > 1 ? [15, 43, city ? 0 : 78] : [13]) { if (!t || len < t * k + (city ? 8 : 14)) continue; for (let i = 0; i < m; i++) { let [L, T, Q] = [w[0] && i === 0, w[1], w[2] && i === m - 1]; if (!L && !T && !Q) [L, T, Q] = w; arrow(M, F(t * k, md + lw * (i + 0.5)), T, L, Q, k); } }
  }
}

// ---------- перекрёсток: «вафля», направляющие через перекрёсток, линии по скруглениям, островки перед разделителями ----------
const half = (P, nx, nz, d) => { const o = []; for (let i = 0, a = P[P.length - 1]; i < P.length; a = P[i++]) { const b = P[i], x = a[0] * nx + a[1] * nz - d, y = b[0] * nx + b[1] * nz - d; if (x <= 0) { if (y <= 0) o.push(b); else { const t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } else if (y <= 0) { const t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b); } } return o; };
export function junctionMarks(M, n, o) {
  const L = n.L, y = n.y + H, C = o.yc ? Y : W; if (L.length < 3 || L.every(l => l.R.dirt)) return; const f = (x, z) => [x, y, z], quad = (a, b, w, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) return; const u = -(b[1] - a[1]) / l * w / 2, v = (b[0] - a[0]) / l * w / 2; poly(M, f, [[a[0] + u, a[1] + v], [b[0] + u, b[1] + v], [b[0] - u, b[1] - v], [a[0] - u, a[1] - v]], c); };
  // линии вдоль бордюра по скруглениям
  for (const { q, out, city } of n.cr || []) { let a = null; q.forEach((v, j) => { const b = [v[0] - out[j][0] * (city ? 0.2 : 0.27), v[1] - out[j][1] * (city ? 0.2 : 0.27)]; if (a) quad(a, b, city ? 0.13 : 0.2, city ? Y : W); a = b; }); }
  // середина перекрёстка: многоугольник между продолжениями бордюров
  let P = n.poly; const tc = L.map(l => { let t = 0; for (const c of n.C) if (c.kind === 'in') { if (c.a === l) t = Math.max(t, c.t); if (c.b === l) t = Math.max(t, c.s); } return Math.min(t || l.T, l.T); }); L.forEach((l, i) => { if (P.length > 2) P = half(P, l.dx, l.dz, tc[i] + n.x * l.dx + n.z * l.dz); });
  let S = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; S += a[0] * b[1] - b[0] * a[1]; }); S /= 2; const big = L.filter(l => lanesOf(l.R) > 1).length, waffle = n.tl && P.length > 2 && Math.abs(S) > 60 && Math.abs(S) < 1300 && big > 0 && L.some(l => l.R.city);
  if (waffle) { const sg = Math.sign(S), E = P.map((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) return null; const x = (b[1] - a[1]) / l * sg, z = -(b[0] - a[0]) / l * sg; return [x, z, a[0] * x + a[1] * z - 0.45]; }).filter(Boolean); let Q = P; for (const e of E) if (Q.length > 2) Q = half(Q, ...e); if (Q.length > 2) { Q.forEach((a, i) => quad(a, Q[(i + 1) % Q.length], 0.2, Y)); const r = L.reduce((a, b) => (RANK[b.e.t] ?? 0) > (RANK[a.e.t] ?? 0) ? b : a), th = Math.atan2(r.dz, r.dx), R0 = Math.max(...Q.map(v => Math.hypot(v[0] - n.x, v[1] - n.z)));
      for (const a of [th + Math.PI / 4, th - Math.PI / 4]) { const dx = Math.cos(a), dz = Math.sin(a); for (let k = -Math.floor(R0 / 2.3); k <= R0 / 2.3; k++) { const x = n.x - dz * k * 2.3, z = n.z + dx * k * 2.3; let t0 = -R0, t1 = R0; for (const [nx, nz, d] of E) { const v = dx * nx + dz * nz, w = d - x * nx - z * nz; if (Math.abs(v) < 1e-6) { if (w < 0) t1 = -1e9; } else if (v > 0) t1 = Math.min(t1, w / v); else t0 = Math.max(t0, w / v); } if (t1 - t0 > 0.4) quad([x + dx * t0, z + dz * t0], [x + dx * t1, z + dz * t1], 0.15, Y); } } } }
  // направляющие штрихи: прямо через перекрёсток, на больших — и налево
  const curve = (a, da, b, db, c) => { const k = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.9, X = t => { const u = t * t, v = u * t, h = [2 * v - 3 * u + 1, v - 2 * u + t, 3 * u - 2 * v, v - u]; return [a[0] * h[0] + da[0] * k * h[1] + b[0] * h[2] + db[0] * k * h[3], a[1] * h[0] + da[1] * k * h[1] + b[1] * h[2] + db[1] * k * h[3]]; }, m = Math.max(3, Math.round(k * 1.1 / 2.6)); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, e = 0.5 / k; quad(X(clamp(t - e, 0, 1)), X(clamp(t + e, 0, 1)), 0.13, c); } }, pt = (l, u) => [n.x + l.dx * l.T + l.nx * u, n.z + l.dz * l.T + l.nz * u];
  for (const l of L) for (const m of L) { if (l === m || l.R.dirt || m.R.dirt) continue; const g = Math.atan2(-l.dx * m.dz + l.dz * m.dx, -l.dx * m.dx - l.dz * m.dz), a = lanesOf(l.R), b = lanesOf(m.R), wl = l.R.cw / a, wm = m.R.cw / b; if (Math.abs(g) <= 0.55 && !waffle) { for (let i = 0; i <= Math.min(a, b); i++) { if (i === 0 && l.R.med + m.R.med === 0 && l.e.id > m.e.id) continue; curve(pt(l, -(l.R.med + wl * i)), [-l.dx, -l.dz], pt(m, m.R.med + wm * i), [m.dx, m.dz], i ? W : C); } } else if (g < -0.55 && n.tl && !waffle && a > 1) curve(pt(l, -(l.R.med + wl)), [-l.dx, -l.dz], pt(m, m.R.med + wm), [m.dx, m.dz], W); }
  // заштрихованный островок перед концом разделителя
  L.forEach((l, i) => { const md = l.R.med; if (!md || l.R.dirt) return; const h = Math.min(l.R.city ? 5 : 10, l.T - tc[i] - 0.8); if (h < 1.5) return; const p = (t, u) => [n.x + l.dx * (l.T - t) + l.nx * u, n.z + l.dz * (l.T - t) + l.nz * u]; quad(p(0, md - 0.1), p(h, 0), 0.14, C); quad(p(0, -md + 0.1), p(h, 0), 0.14, C); quad(p(0, md - 0.05), p(0, -md + 0.05), 0.14, C); for (let t = 0.9; t < h * 0.75; t += 1.1) { const w = (md - 0.1) * (1 - t / h); quad(p(t, w), p(Math.min(h, t + w * 1.1), -w * 0.75), 0.18, C); } });
}

// ---------- по знакам и предметам: скорость, «СТОП», «ДЕТИ», остановки, зебры между перекрёстками, места для парковки ----------
export function signMarks(M, roads, list, o) {
  const CH = roads.CH, CELL = 24, H0 = new Map(), key = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL); for (const c of CH) if (!RT[c.t].dirt) c.p.forEach(p => { if (p.tu === 2) return; const k = key(p.x, p.z); let L = H0.get(k); if (!L) H0.set(k, L = []); L.push([c, p]); });
  const near = (x, z, y, r) => { let b = null, bd = r * r; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [c, p] of H0.get(key(x + i * CELL, z + j * CELL)) || []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd && Math.abs(p.y - y) < 4) { bd = d; b = [c, p]; } } if (!b) return null; const [c, p] = b, l = Math.hypot(p.dx, p.dz) || 1, dx = p.dx / l, dz = p.dz / l; return { c, R: RT[c.t], s: clamp(p.s + (x - p.x) * dx + (z - p.z) * dz, 0, c.p[c.p.length - 1].s), u: -(x - p.x) * dz + (z - p.z) * dx, dx, dz }; };
  const fr = (q, e, s, uc) => (b, a) => { const v = at(q.c.p, s + e * a), u = e * (uc + b), l = Math.hypot(v.dx, v.dz) || 1; return [v.x - v.dz / l * u, v.y + H, v.z + v.dx / l * u]; }, L = q => q.c.p[q.c.p.length - 1].s, seg = (q, s0, s1, u, w, c) => { s0 = Math.max(0.2, s0); s1 = Math.min(L(q) - 0.2, s1); if (s1 - s0 > 0.4) rib(M, cutP(q.c.p, s0, s1), u - w / 2, H, u + w / 2, H, { f: 'u', c }); }, done = [], PK = new Map();
  const stop = (x, z, y) => { const q = near(x, z, y, 24); if (!q || !q.R.city && q.c.t !== 'road') return; const e = Math.sign(q.u) || 1, n = Math.max(3, Math.min(6, Math.floor((L(q) - 14) / 4))), h = 2.1, s0 = clamp(q.s - n * 2, 7, L(q) - 7 - n * 4), F = fr(q, 1, s0, 0), a = q.R.hwC - 0.45, b = a - h; if (L(q) < 28 || done.some(d => Math.hypot(d[0] - x, d[1] - z) < 20)) return; done.push([x, z]); const ln = (u0, t0, u1, t1) => { const l = Math.hypot(u1 - u0, t1 - t0), nx = -(t1 - t0) / l * 0.08, nz = (u1 - u0) / l * 0.08; poly(M, F, [[e * (u0 + nx), t0 + nz], [e * (u1 + nx), t1 + nz], [e * (u1 - nx), t1 - nz], [e * (u0 - nx), t0 - nz]], Y); }; seg(q, s0, s0 + n * 4, e * a, 0.14, Y); for (let i = 0; i < n; i++) { ln(a, i * 4, b, i * 4 + 2); ln(b, i * 4 + 2, a, i * 4 + 4); } };
  for (const b of list) {
    const k = b.k; if (k === 'c_stop') { stop(b.x, b.z, b.y ?? 0); continue; }
    if (k === 'car') { const q = near(b.x, b.z, b.y, 16); if (!q || Math.abs(q.u) > q.R.hwC || Math.abs(q.dx * Math.sin(b.r) + q.dz * Math.cos(b.r)) < 0.9 || q.s < 9 || q.s > L(q) - 9) continue; const id = q.c.id + ':' + Math.sign(q.u); let A = PK.get(id); if (!A) PK.set(id, A = []); A.push(q); continue; }
    const q = near(b.x, b.z, b.y ?? 0, 22); if (!q) continue; const e = -(Math.sin(b.r) * q.dx + Math.cos(b.r) * q.dz) > 0 ? 1 : -1, n = lanesOf(q.R), lw = q.R.cw / n, T = t => e > 0 ? L(q) - t : t, J = roads.isJ(e > 0 ? q.c.nb : q.c.na), rest = e > 0 ? L(q) - q.s : q.s;
    if (k === 's_speed') { if (rest < (J ? 66 : 16)) continue; for (let i = 0; i < n; i++) text(M, fr(q, e, q.s + e * 1.5, q.R.med + lw * (i + 0.5)), String(b.n), 0.52, q.R.city ? 2.4 : 3.6); }
    else if (k === 's_stop' || k === 's_kids') { if (rest < 14) continue; text(M, fr(q, e, k === 's_stop' ? T(13.5) : q.s, q.R.med + lw * (n - 0.5)), k === 's_stop' ? 'СТОП' : 'ДЕТИ', 0.42, 2.2); }
    else if (k === 's_zebra' || k === 's_bump') { if (q.s < 13 || q.s > L(q) - 13 || done.some(d => Math.hypot(d[0] - b.x, d[1] - b.z) < 26)) continue; done.push([b.x, b.z]); const s = q.s + e * 2.2, m = q.R.med; if (k === 's_bump') { for (let i = 0; i < 3; i++) for (let u = -q.R.hwC + 0.4, j = i; u + 0.5 < q.R.hwC; u += 0.5, j++) if (j % 2) seg(q, s + i * 0.5, s + i * 0.5 + 0.5, u + 0.25, 0.5, i === 1 ? Y : W); continue; } for (const d of [-1, 1]) { for (let u = m + 0.42; u + 0.5 < q.R.hwC - 0.28; u += 1.05) { seg(q, s - 1.5, s + 1.5, d * (u + 0.25), 0.5, W); if (u + 1.5 < q.R.hwC - 0.28) seg(q, s - 1.5, s + 1.5, d * (u + 0.775), 0.55, Y); } } for (const d of [-1, 1]) { const S = s + d * -2.6, w = q.R.hwC - 0.6 - m; seg(q, S - 0.2, S + 0.2, d * (m + 0.12 + w / 2 + 0.05), w, W); } }
  }
  for (const [x, z, y] of o.stops || []) stop(x, z, y);
  // места стоянки у обочины: у каждой машины своё, свободные промежутки между машинами — такие же места (кроме заездов во двор)
  for (const A of PK.values()) {
    A.sort((x, y) => x.s - y.s); const q = A[0], e = Math.sign(q.u), u1 = q.R.hwC - 0.16, u0 = q.R.hwC - 2.5, B = [], put = (x, y) => { const l = B[B.length - 1]; if (l && x - l[1] < 1.4) l[1] = x = (x + l[1]) / 2; B.push([x, y]); };
    A.forEach((c, i) => { const p = A[i - 1]; if (p) { const a = p.s + 3.1, g = c.s - 3.1 - a, n = Math.floor(g / 6); if (g < 46) for (let j = 0; j < n; j++) { const x = a + g * j / n, y = a + g * (j + 1) / n, v = at(q.c.p, (x + y) / 2), w = e * (q.R.hwO + 1.2), l = Math.hypot(v.dx, v.dz) || 1; if (!o.gate?.(v.x - v.dz / l * w, v.z + v.dx / l * w)) put(x, y); } } put(c.s - 3.1, c.s + 3.1); });
    B.forEach(([x, y], i) => { seg(q, x, y, e * u0, 0.12, W); for (const s of B[i + 1]?.[0] === y ? [x] : [x, y]) poly(M, fr(q, 1, s, 0), [[e * u0, -0.06], [e * u1, -0.06], [e * u1, 0.06], [e * u0, 0.06]], W); });
  }
}
