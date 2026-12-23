// Деревья для «Ташкент-Сити»: ветви растут к точкам внутри «облаков» листвы (space colonization), толщина — по сумме веток,
// на концы садятся карточки веток из twigs.js. Возвращает скелет (цепочки x, y, z, r) и карточки — игра сама строит из них сетки.
import { rng } from './rng.mjs';
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nor = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], UP = [0, 1, 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let R; const rr = (a, b) => a + (b - a) * R(), ball = () => { for (;;) { const v = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1], l = len(v); if (l < 1 && l > 0.05) return v; } }, rnd3 = () => nor(ball()), orth = (d, n) => nor(sub(d, mul(n, dot(d, n))));

// лиственное дерево. H — высота, y0 — голый ствол, Rx — радиус кроны, cy — центр, Ry — полувысота, K — число облаков, lr — их размер
function leafy(P) {
  const C = [P.lean?.[0] || 0, P.cy, P.lean?.[1] || 0], sh = P.shrink ?? 0.55, rx = P.Rx - sh, ry = P.Ry - sh * 0.8, L = [];
  for (let i = 0; i < P.K; i++) { const y = 1 - 2 * (i + 0.5) / P.K, r = Math.sqrt(1 - y * y), a = i * 2.39996 + rr(-0.35, 0.35), q = rr(P.q0 ?? 0.66, P.q1 ?? 0.86), yy = y + rr(-0.08, 0.08); if (yy < (P.cut ?? -0.8)) continue; const w = P.prof ? P.prof(yy) : 1; L.push({ c: [C[0] + Math.cos(a) * r * rx * q * w, C[1] + yy * ry * q, C[2] + Math.sin(a) * r * rx * q * w], r: P.lr * P.Rx * rr(0.8, 1.2) }); }
  for (let i = 0; i < (P.inn ?? 4); i++) L.push({ c: add(C, [rr(-0.3, 0.3) * rx, rr(-0.1, 0.45) * ry, rr(-0.3, 0.3) * rx]), r: P.lr * P.Rx * 1.1 });
  // точки, к которым тянутся ветви
  const A = []; for (const l of L) { const o = nor(sub(l.c, C)); for (let i = 0; i < (P.pts ?? 64); ) { const v = ball(); if (dot(v, o) < -0.35 && R() < 0.8) continue; A.push(add(l.c, v, l.r)); i++; } }
  const X = [], par = [], D = P.D ?? 0.17, node = (p, k) => { X.push(p); par.push(k); return X.length - 1; }, stems = P.stems || [[0, 0]];
  for (const [sx, sz] of stems) { let k = node([sx * 0.12, 0, sz * 0.12], -1); const top = P.y0 + (P.lead ?? 0.3) * 2 * P.Ry, n = Math.ceil(top / D); let wx = 0, wz = 0; for (let i = 1; i <= n; i++) { const t = i / n; wx += rr(-1, 1) * 0.012; wz += rr(-1, 1) * 0.012; k = node([sx * (0.12 + t * (P.vase ?? 0.6)) + wx * i ** 0.5 + C[0] * t * t, top * t, sz * (0.12 + t * (P.vase ?? 0.6)) + wz * i ** 0.5 + C[2] * t * t], k); } }
  const di = P.di ?? 2.6, dk = P.dk ?? 0.36, near = new Int32Array(A.length).fill(-1), nd = new Float64Array(A.length).fill(1e9), live = A.map((_, i) => i); let from = 0;
  for (let it = 0; it < 140 && live.length; it++) {
    for (const i of live) for (let k = from; k < X.length; k++) { if (X[k][1] < P.y0 * 0.92) continue; const d = (X[k][0] - A[i][0]) ** 2 + (X[k][1] - A[i][1]) ** 2 + (X[k][2] - A[i][2]) ** 2; if (d < nd[i]) { nd[i] = d; near[i] = k; } }
    from = X.length; for (let j = live.length - 1; j >= 0; j--) if (nd[live[j]] < dk * dk) live.splice(j, 1);
    const G = new Map(); for (const i of live) { if (nd[i] > di * di) continue; const k = near[i], v = nor(sub(A[i], X[k])), g = G.get(k); if (g) { g[0] += v[0]; g[1] += v[1]; g[2] += v[2]; } else G.set(k, v); } if (!G.size) break; let grew = 0;
    for (const [k, g] of G) { const pd = par[k] >= 0 ? nor(sub(X[k], X[par[k]])) : UP; if (len(g) < 0.05) continue; const d = nor(add(add(add(nor(g), pd, 0.45), UP, P.up ?? 0.12), rnd3(), 0.16)), q = add(X[k], d, D); let ok = true; for (let c = Math.max(0, X.length - 900); c < X.length; c++) if (par[c] === k && (X[c][0] - q[0]) ** 2 + (X[c][1] - q[1]) ** 2 + (X[c][2] - q[2]) ** 2 < (D * 0.45) ** 2) { ok = false; break; } if (ok) { node(q, k); grew++; } } if (!grew) break;
  }
  return finish(P, X, par, (tips, kids, rad) => {
    // карточки: на концах и вдоль тонких веток; лежат по поверхности «облака», часть торчит наружу
    const cards = []; const lobeOf = p => { let b = L[0], bd = 1e9; for (const l of L) { const d = len(sub(p, l.c)) / l.r; if (d < bd) { bd = d; b = l; } } return b; };
    const put = (k, dir) => { const p = X[k], l = lobeOf(p), out = nor(add(nor(sub(p, l.c)), nor(sub(p, C)), 0.9)), rad1 = R() < (P.radial ?? 0.34), n = rad1 ? nor(add(add(rnd3(), UP, 0.7), out, 0.2)) : nor(add(add(out, UP, P.face ?? 0.3), rnd3(), 0.6)), d0 = nor(add(add(add(dir, out, rad1 ? 0.9 : 0.1), rnd3(), rad1 ? 0.35 : 0.75), UP, rad1 ? (P.rise ?? 0.1) : (P.hang ?? -0.12))), d = orth(d0, n), s = P.card * rr(0.8, 1.15); cards.push({ p: add(p, d, -s * (rad1 ? 0.12 : 0.34)), d, n, s, k: P.cells[Math.floor(R() * P.cells.length)], l, node: k }); };
    for (let k = 0; k < X.length; k++) { if (par[k] < 0 || X[k][1] < P.y0 * 0.95 || rad[k] > (P.thin ?? 0.022)) continue; const d = nor(sub(X[k], X[par[k]])), tip = !kids[k].length; if (tip || R() < (P.fill ?? 0.16)) put(k, d); }
    return { cards, C, S: [P.Rx, P.Ry, P.Rx], L };
  });
}
// толщина веток, сглаживание, цепочки, карточки, затенение
function finish(P, X, par, mk) {
  const n = X.length, kids = X.map(() => []); for (let i = 0; i < n; i++) if (par[i] >= 0) kids[par[i]].push(i); const e = P.pipe ?? 2.35, r = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = 0; for (const c of kids[i]) s += r[c] ** e; r[i] = s ? s ** (1 / e) : (P.tip ?? 0.0045); }
  const roots = par.map((p, i) => p < 0 ? i : -1).filter(i => i >= 0), r0 = Math.max(...roots.map(i => r[i])), k0 = P.trunk / r0; for (let i = 0; i < n; i++) { const t = r[i] / r0; r[i] = Math.max(0.0035, r[i] * (1 + (k0 - 1) * t ** 0.35)); }
  for (let q = 0; q < 3; q++) { const Y = X.map(p => p.slice()); for (let i = 0; i < n; i++) { if (par[i] < 0 || !kids[i].length) continue; const m = kids[i].reduce((a, b) => r[a] > r[b] ? a : b); for (let c = 0; c < 3; c++) Y[i][c] = X[i][c] * 0.5 + (X[par[i]][c] + X[m][c]) * 0.25; } for (let i = 0; i < n; i++) X[i] = Y[i]; }
  const M = mk(null, kids, r), chains = [], st = roots.map(i => [i, -1]); while (st.length) { const [s, from] = st.pop(), c = from >= 0 ? [from] : []; let i = s; for (;;) { c.push(i); if (!kids[i].length) break; const m = kids[i].reduce((a, b) => r[a] > r[b] ? a : b); for (const q of kids[i]) if (q !== m) st.push([q, i]); i = m; }
    if (c.length < 3 && from >= 0 && r[s] < 0.006) continue; const Q = []; let last = -1; for (let j = 0; j < c.length; j++) { const p = X[c[j]], end = j === 0 || j === c.length - 1; if (!end) { const a = Q[last], b = X[c[Math.min(c.length - 1, j + 1)]], ab = sub(b, a), ap = sub(p, a), t = clamp(dot(ap, ab) / (dot(ab, ab) || 1), 0, 1), dv = len(sub(ap, mul(ab, t))); if (dv < Math.max(0.012, r[c[j]] * 0.22) && len(ap) < 0.75) continue; } const rad = from >= 0 && j === 0 ? Math.min(r[c[1]] * 1.15, r[from]) : r[c[j]]; Q.push([...p, rad]); last = Q.length - 1; }
    if (from < 0) { const a = Q[0], b = Q[1], ex = []; for (const y of [0.1, 0.24, 0.45]) if (y < b[1] - 0.05) { const t = (y - a[1]) / (b[1] - a[1]); ex.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]); } Q.splice(1, 0, ...ex); Q[0][1] = -0.12; for (const q of Q) q[3] *= 1 + (P.flare ?? 0.75) * Math.exp(-Math.max(0, q[1]) / 0.16); } chains.push(Q); }
  chains.sort((a, b) => b[0][3] * b.length - a[0][3] * a.length); return shade(P, { chains, ...M });
}
// затенение: плотность листвы по клеткам, лучи наружу — насколько карточка спрятана внутри кроны
function shade(P, T) {
  const g = P.cell ?? 0.28, M = new Map(), key = (x, y, z) => (x + 64) * 65536 + (y + 64) * 256 + z + 64, bw = 1; for (const c of T.cards) for (let i = 0; i < 5; i++) { const t = 0.15 + 0.7 * i / 4, side = cross(c.d, c.n); for (const u of [-0.28, 0, 0.28]) { const p = add(add(c.p, c.d, c.s * t), side, u * c.s), k = key(Math.floor(p[0] / g), Math.floor(p[1] / g), Math.floor(p[2] / g)); M.set(k, (M.get(k) || 0) + c.s * c.s / 15); } }
  const DR = []; for (let i = 0; i < 26; i++) { const y = 1 - 1.55 * (i + 0.5) / 26, q = Math.sqrt(1 - y * y), a = i * 2.39996; DR.push([Math.cos(a) * q, y, Math.sin(a) * q]); } const occ = (p, n) => { let s = 0, w = 0; for (const d of DR) { const k = 0.4 + 0.6 * Math.max(0, d[1]) + 0.35 * Math.max(0, dot(d, n)); let t = 0; for (let e = 1; e < 14; e++) { const q = add(p, d, e * g); t += M.get(key(Math.floor(q[0] / g), Math.floor(q[1] / g), Math.floor(q[2] / g))) || 0; } s += k * Math.exp(-t * (P.dens ?? 1.05)); w += k; } return s / w; };
  for (const c of T.cards) { const m = add(c.p, c.d, c.s * 0.5), o1 = nor(sub(m, c.l ? c.l.c : T.C)), o2 = nor([(m[0] - T.C[0]) / T.S[0], (m[1] - T.C[1]) / T.S[1], (m[2] - T.C[2]) / T.S[2]]); c.ln = nor(add(add(mul(o1, P.lob ?? 0.55), o2, 0.6), c.n, dot(c.n, o2) < 0 ? -0.2 : 0.2)); c.a0 = occ(add(c.p, c.d, c.s * 0.12), c.ln); c.a1 = occ(add(c.p, c.d, c.s * 0.8), c.ln); }
  const mx = T.cards.map(c => c.a1).sort((a, b) => a - b)[Math.floor(T.cards.length * 0.93)] || 1; for (const c of T.cards) { c.a0 = clamp(c.a0 / mx, 0, 1); c.a1 = clamp(c.a1 / mx, 0, 1); } T.oc = p => clamp(occ(p, UP) / mx, 0, 1);
  // порядок «от общего к частному»: первые n карточек равномерно покрывают крону — из них собирается дальняя копия
  const n = T.cards.length, ctr = T.cards.map(c => add(c.p, c.d, c.s * 0.5)), d = new Float64Array(n).fill(1e9), ord = []; let q = 0; for (let i = 0; i < n; i++) { ord.push(q); d[q] = -1; let b = -1, bd = -1; for (let j = 0; j < n; j++) { if (d[j] < 0) continue; const v = (ctr[j][0] - ctr[q][0]) ** 2 + (ctr[j][1] - ctr[q][1]) ** 2 + (ctr[j][2] - ctr[q][2]) ** 2; if (v < d[j]) d[j] = v; const w = d[j] * (0.5 + 0.5 * T.cards[j].a1); if (w > bd) { bd = w; b = j; } } q = b; } T.cards = ord.map(i => T.cards[i]);
  T.H = P.H; T.chains = T.chains.map(c => c.map(p => [...p, T.oc(p)])); return T;
}
// хвойные и кусты: карточки по поверхности формы, внутри — тёмное ядро
function cone(P) {
  const cards = [], C = [0, P.H * 0.4, 0], prof = t => P.R * Math.min(1, (1 - t) * 1.15) ** (P.pw ?? 0.82) * Math.min(1, 0.62 + t * 4.2), rows = Math.round(P.H / P.dy); for (let i = 0; i < rows; i++) { const t = (i + 0.3) / rows, y = P.yb + (P.H - P.yb - P.card * 0.55) * t, r = prof(t) - 0.1, n = Math.max(4, Math.round(6.283 * r / P.dx)); for (let j = 0; j < n; j++) { const a = (j + (i % 2) * 0.5 + rr(-0.3, 0.3)) / n * 6.283, q = rr(0.8, 1.02), o = [Math.cos(a), 0, Math.sin(a)], nn = nor(add(add(o, rnd3(), 0.55), UP, 0.15)), d = orth(nor(add(add(UP, o, rr(0.12, 0.5)), rnd3(), 0.25)), nn), s = P.card * rr(0.8, 1.15) * (1 - 0.25 * t); cards.push({ p: [o[0] * r * q, y - s * 0.25, o[2] * r * q], d, n: nn, s, k: P.cells[Math.floor(R() * P.cells.length)], l: { c: [0, y - 0.25, 0], r: 1 } }); } }
  for (let j = 0; j < 5; j++) { const a = j * 1.257, nn = [Math.cos(a), 0.1, Math.sin(a)]; cards.push({ p: [0, P.H - P.card * 0.95, 0], d: orth(nor([rr(-0.08, 0.08), 1, rr(-0.08, 0.08)]), nn), n: nn, s: P.card * 0.9, k: P.cells[0], l: { c: [0, P.H * 0.85, 0], r: 1 } }); }
  const core = []; for (let i = 0; i <= 7; i++) { const t = i / 7; core.push([0, P.yb + 0.05 + (P.H * 0.93 - P.yb) * t, 0, Math.max(0.02, prof(t) * 0.68)]); } return shade(P, { cards, C, S: [P.R, P.H * 0.6, P.R], L: [], chains: [[[0, -0.1, 0, P.trunk * 1.3], [0, P.yb + 0.3, 0, P.trunk]]], core });
}
function spruce(P) {
  const X = [[0, -0.1, 0, P.trunk * 1.5]], cards = [], chains = []; const n = 12; for (let i = 1; i <= n; i++) X.push([rr(-1, 1) * 0.015, P.H * 0.985 * i / n, rr(-1, 1) * 0.015, Math.max(0.008, P.trunk * (1 - i / n) ** 0.9)]); chains.push(X); let y = P.yb, w = 0;
  while (y < P.H - 0.25) { const t = (y - P.yb) / (P.H - P.yb), L = P.R * (1 - t) ** 0.85 * rr(0.92, 1.06) + 0.12, m = Math.max(4, Math.round(5 + 4 * (1 - t))), sl = -0.28 + 0.95 * t ** 1.3; w += 0.7; for (let j = 0; j < m; j++) { const a = w + (j + rr(-0.22, 0.22)) / m * 6.283, o = [Math.cos(a), 0, Math.sin(a)], l = L * rr(0.82, 1.08), y1 = y + rr(-0.12, 0.12), Q = []; for (let i = 0; i <= 4; i++) { const s = i / 4; Q.push([o[0] * l * s, y1 + sl * l * s - 0.16 * l * Math.sin(s * 2.6) * (1 - t) + 0.1 * l * s * s, o[2] * l * s, Math.max(0.004, 0.02 * (l / P.R) * (1 - s))]); } if (l > 0.5) chains.push(Q);
      const at = s => { const f = s * 4, i = Math.min(3, Math.floor(f)), g = f - i; return [0, 1, 2].map(c => Q[i][c] + (Q[i + 1][c] - Q[i][c]) * g); }; for (const [s, k, rl] of l > 1.1 ? [[0.62, 0.92, 0], [0.36, 0.95, 0.5], [0.3, 0.8, -0.55], [0.75, 0.62, 0.7]] : l > 0.55 ? [[0.45, 0.8, 0], [0.25, 0.75, 0.5]] : [[0.1, 0.62, 0]]) { const p = at(s), q = at(Math.min(1, s + 0.2)), d0 = nor(add(sub(q, p), o, 0.02)), side = nor(cross(d0, UP)), sd = rl ? Math.sign(rl) : 0, d = nor(add(add(d0, side, sd * 0.55), rnd3(), 0.08)), nn = orth(nor(add(add(UP, side, rr(-0.45, 0.45) + rl * 0.3), o, 0.25)), d), sz = P.card * k * clamp(l / P.R * 1.25, 0.45, 1); cards.push({ p, d: orth(d, nn), n: nn, s: sz, k: P.cells[Math.floor(R() * P.cells.length)], l: { c: [0, y - 0.55, 0], r: 1 } }); } }
    y += P.dy * (1 - 0.45 * t) * rr(0.85, 1.15); }
  for (let j = 0; j < 4; j++) { const a = j * 1.571, nn = [Math.cos(a), 0, Math.sin(a)]; cards.push({ p: [0, P.H - 0.62, 0], d: [0, 1, 0], n: nn, s: 0.62, k: P.cells[0], l: { c: [0, P.H - 0.8, 0], r: 1 } }); }
  const core = []; for (let i = 0; i <= 6; i++) { const t = i / 6; core.push([0, P.yb + 0.1 + (P.H * 0.86 - P.yb) * t, 0, Math.max(0.02, P.R * 0.36 * (1 - t) ** 0.9)]); } return shade(P, { cards, C: [0, P.H * 0.36, 0], S: [P.R, P.H * 0.6, P.R], L: [], chains, core });
}
function pine(P) {
  const X = [[0, -0.1, 0, P.trunk * 1.35]], cards = [], chains = [], n = 14, bx = rr(-1, 1) * 0.3, bz = rr(-1, 1) * 0.3, tr = t => [bx * Math.sin(t * 2.6) * t, P.H * 0.93 * t, bz * Math.sin(t * 2.2) * t]; for (let i = 1; i <= n; i++) { const t = i / n; X.push([...tr(t), Math.max(0.012, P.trunk * (1 - t) ** 0.75)]); } chains.push(X); let y = P.yb, w = R() * 6;
  while (y < P.H * 0.97) { const u = (y - P.yb) / (P.H - P.yb), L = P.R * Math.sin(Math.PI * clamp(0.2 + 0.72 * u, 0, 0.98)) ** 0.75 * rr(0.85, 1.1), m = u > 0.85 ? 3 : 4 + Math.round(R() * 2), b0 = tr(y / P.H / 0.93); w += 1.1; for (let j = 0; j < m; j++) { const a = w + (j + rr(-0.3, 0.3)) / m * 6.283, l = L * rr(0.65, 1.12), up = rr(0.05, 0.35) + u * 0.75, Q = []; let p = b0.slice(), d = nor([Math.cos(a), up, Math.sin(a)]); const ns = 6; Q.push([...p, 0.034 * (l / P.R) + 0.008]); for (let i = 1; i <= ns; i++) { d = nor(add(add(d, rnd3(), 0.14), UP, 0.07)); p = add(p, d, l / ns); Q.push([...p, Math.max(0.006, (0.034 * (l / P.R) + 0.008) * (1 - i / ns))]); } chains.push(Q);
      const tuft = (p, d, s) => { const out = nor(add(sub(p, [b0[0], p[1] - 0.6, b0[2]]), UP, 0.2)); for (let q = 0; q < 2; q++) { const dd = nor(add(add(d, UP, 0.45), rnd3(), 0.3)), nn = orth(rnd3(), dd); cards.push({ p: add(p, dd, -s * 0.2), d: dd, n: nn, s: s * rr(0.85, 1.15), k: P.cells[0], l: { c: sub(p, mul(out, 0.7)), r: 1 } }); } };
      tuft(Q[ns].slice(0, 3), d, P.card); for (let i = 2; i < ns; i++) for (const sd of [-1, 1]) { if (R() < 0.2) continue; const q = Q[i].slice(0, 3), dir = nor(sub(Q[i + 1], Q[i])), side = nor(cross(dir, UP)), e = nor(add(add(dir, side, sd * rr(0.7, 1.2)), UP, rr(0.1, 0.45))), ll = l * rr(0.18, 0.34), z = add(q, e, ll); chains.push([[...q, 0.009], [...add(add(q, e, ll * 0.5), UP, 0.02), 0.007], [...z, 0.004]]); tuft(z, e, P.card * 0.92); } }
    y += P.dy * rr(0.8, 1.2) * (1 - 0.35 * u); }
  return shade(P, { cards, C: [0, P.yb + (P.H - P.yb) * 0.45, 0], S: [P.R, (P.H - P.yb) * 0.55, P.R], L: [], chains });
}
// стриженый шар или купол из веточек
function bush(P) {
  const cards = [], n = P.n; for (let i = 0; i < n; i++) { const y = 1 - (1 - (P.low ?? -0.35)) * (i + 0.5) / n, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, o = [Math.cos(a) * q, y, Math.sin(a) * q], p = [o[0] * P.R * 0.7, P.cy + o[1] * P.Ry * 0.7, o[2] * P.R * 0.7], nn = nor(add(add(o, rnd3(), P.loose ? 0.8 : 0.5), UP, 0.1)), d = orth(nor(add(add(UP, o, P.loose ? 0.8 : 0.35), rnd3(), 0.5)), nn), s = P.card * rr(0.8, 1.15); cards.push({ p: add(p, d, -s * 0.3), d, n: nn, s, k: P.cells[Math.floor(R() * P.cells.length)], l: { c: [0, P.cy - 0.1, 0], r: 1 } }); if (P.loose) cards.push({ p: add(p, o, -0.1), d: nor(add(o, UP, 0.5)), n: orth(rnd3(), nor(add(o, UP, 0.5))), s: s * 0.9, k: P.cells[0], l: { c: [0, P.cy - 0.1, 0], r: 1 } }); }
  const core = []; for (let i = 0; i <= 6; i++) { const t = i / 6, y = -1 + 2 * t; core.push([0, Math.max(-0.02, P.cy + y * P.Ry * 0.66), 0, Math.max(0.01, Math.sqrt(1 - y * y * 0.98) * P.R * 0.66)]); } return shade(P, { cards, C: [0, P.cy, 0], S: [P.R, P.Ry, P.R], L: [], chains: [], core });
}
const hi = y => y > 0 ? 1 : 1 - 0.12 * y * y;
// bk — вид коры (слой), cells — какие карточки
export const SPEC = {
  lindenA: { f: leafy, bk: 0, H: 8.2, y0: 2.1, Rx: 2.75, Ry: 3.1, cy: 5.15, K: 30, lr: 0.34, card: 1.3, cells: ['lindenA', 'lindenB'], trunk: 0.13, lead: 0.42, prof: y => y > 0 ? 1 - 0.25 * y : 1 },
  lindenB: { f: leafy, bk: 0, H: 7.6, y0: 2.0, Rx: 2.6, Ry: 2.8, cy: 4.8, K: 26, lr: 0.36, card: 1.3, cells: ['lindenA', 'lindenB'], trunk: 0.125, lead: 0.36, lean: [0.15, -0.1] },
  elmA: { f: leafy, bk: 1, H: 7.4, y0: 2.2, Rx: 2.9, Ry: 2.6, cy: 4.85, K: 36, lr: 0.33, card: 1.25, cells: ['elmA', 'elmB'], trunk: 0.15, lead: 0.2, q0: 0.72, q1: 0.88, face: 0.35, pts: 70 },
  elmB: { f: leafy, bk: 1, H: 8.4, y0: 2.3, Rx: 3.0, Ry: 3.1, cy: 5.35, K: 30, lr: 0.35, card: 1.3, cells: ['elmB', 'elmA'], trunk: 0.16, lead: 0.24 },
  planeA: { f: leafy, bk: 2, H: 10.5, y0: 2.7, Rx: 3.5, Ry: 3.9, cy: 6.6, K: 30, lr: 0.33, card: 1.55, cells: ['mapleA', 'mapleB'], trunk: 0.18, lead: 0.42, hang: -0.3 },
  planeB: { f: leafy, bk: 2, H: 9.4, y0: 2.5, Rx: 3.4, Ry: 3.4, cy: 6.0, K: 26, lr: 0.34, card: 1.5, cells: ['mapleB', 'mapleA'], trunk: 0.17, lead: 0.32, lean: [-0.2, 0.15], hang: -0.3 },
  oakA: { f: leafy, bk: 3, H: 9.0, y0: 2.3, Rx: 3.7, Ry: 3.3, cy: 5.7, K: 32, lr: 0.32, card: 1.35, cells: ['oakA'], trunk: 0.2, lead: 0.22, up: 0.05, q0: 0.7, q1: 0.92 },
  oakB: { f: leafy, bk: 3, H: 9.6, y0: 2.5, Rx: 3.4, Ry: 3.6, cy: 6.1, K: 28, lr: 0.34, card: 1.35, cells: ['oakA'], trunk: 0.19, lead: 0.3, lean: [0.2, 0.1] },
  birchA: { f: leafy, bk: 4, H: 9.2, y0: 2.2, Rx: 2.0, Ry: 3.7, cy: 5.7, K: 26, lr: 0.36, card: 1.25, cells: ['birchA'], trunk: 0.095, lead: 0.85, up: 0.3, hang: -0.8, radial: 0.2, prof: y => y > -0.2 ? 1 - 0.45 * (y + 0.2) : 1, shrink: 0.45 },
  birchB: { f: leafy, bk: 4, H: 8.4, y0: 1.9, Rx: 1.9, Ry: 3.4, cy: 5.2, K: 22, lr: 0.38, card: 1.25, cells: ['birchA'], trunk: 0.085, lead: 0.85, up: 0.3, hang: -0.8, radial: 0.2, prof: y => y > -0.2 ? 1 - 0.4 * (y + 0.2) : 1, shrink: 0.45, stems: [[0, 0], [1, 0.4]], vase: 0.5 },
  plumA: { f: leafy, bk: 5, H: 5.4, y0: 1.35, Rx: 2.1, Ry: 2.05, cy: 3.45, K: 24, lr: 0.36, card: 1.1, cells: ['plumA'], trunk: 0.09, lead: 0.25, shrink: 0.45, D: 0.14 },
  blossomA: { f: leafy, bk: 5, H: 4.4, y0: 0.9, Rx: 1.75, Ry: 1.75, cy: 2.85, K: 22, lr: 0.38, card: 1.1, cells: ['blossom'], trunk: 0.06, lead: 0.3, shrink: 0.45, D: 0.13, stems: [[-1, 0.2], [0.8, 0.7], [0.4, -1], [-0.2, -0.3]], vase: 0.5, rise: 0.5 },
  globeA: { f: leafy, bk: 0, H: 3.7, y0: 1.95, Rx: 1.0, Ry: 0.95, cy: 2.8, K: 16, lr: 0.42, card: 0.8, cells: ['elmA'], trunk: 0.05, lead: 0.2, shrink: 0.32, D: 0.1, di: 1.6, dk: 0.2, pts: 40, flare: 0.3 },
  thujaA: { f: cone, bk: 6, H: 4.4, R: 0.82, yb: 0.12, dy: 0.27, dx: 0.3, card: 0.8, cells: ['thujaA'], trunk: 0.06, dens: 1.5 },
  thujaB: { f: cone, bk: 6, H: 3.6, R: 0.62, yb: 0.1, dy: 0.25, dx: 0.27, card: 0.72, cells: ['thujaA'], trunk: 0.05, dens: 1.5, pw: 0.6 },
  spruceA: { f: spruce, bk: 6, H: 8, R: 2.05, yb: 0.3, dy: 0.42, card: 1.25, cells: ['spruceA'], trunk: 0.13, dens: 1.2 },
  spruceB: { f: spruce, bk: 6, H: 6.2, R: 1.8, yb: 0.22, dy: 0.38, card: 1.15, cells: ['spruceA'], trunk: 0.11, dens: 1.2 },
  pineA: { f: pine, bk: 7, H: 8.2, R: 2.5, yb: 2.5, dy: 0.74, card: 1.05, cells: ['pineA'], trunk: 0.14, dens: 1.5 },
  pineB: { f: pine, bk: 7, H: 7, R: 2.3, yb: 1.7, dy: 0.7, card: 1.0, cells: ['pineA'], trunk: 0.13, dens: 1.5 },
  boxS: { f: bush, bk: 6, H: 0.95, R: 0.55, Ry: 0.52, cy: 0.45, n: 64, card: 0.42, cells: ['boxA'], dens: 5, cell: 0.1 },
  barberS: { f: bush, bk: 6, H: 1.1, R: 0.72, Ry: 0.62, cy: 0.42, n: 46, card: 0.62, cells: ['barberA'], dens: 4, cell: 0.12, loose: 1 },
  privetS: { f: bush, bk: 6, H: 1.1, R: 0.72, Ry: 0.62, cy: 0.42, n: 46, card: 0.6, cells: ['privetA'], dens: 4, cell: 0.12, loose: 1 },
};
export function grow(name, seed) { R = rng(seed); const P = SPEC[name], T = P.f(P); T.name = name; T.bk = P.bk; return T; }
