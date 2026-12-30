// Ташкент-Сити — набор для сборки: буфер геометрии, контуры и стены в метрах, профили (карнизы), трубы, крыши.
// Обозначения: стена смотрит наружу по n; t — вдоль стены слева направо, если смотреть снаружи; контур идёт по t,
// наружу — (−dz, dx). Рисунок стены (стекло, окна, камень, решётка) считает один шейдер по номеру стиля — см. mat.js.
import * as THREE from 'three';
import { SI } from './mat.js';

export const H0 = 3;                                       // уровень улиц района, м
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
export const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
export const mixc = (a, b, t) => { const A = rgb(a), B = rgb(b); return Math.round(lerp(A[0], B[0], t)) << 16 | Math.round(lerp(A[1], B[1], t)) << 8 | Math.round(lerp(A[2], B[2], t)); };

export class Geo {
  constructor(cap = 2048) { this.n = this.m = 0; this.cap = cap; this.ic = cap * 2; this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.U = new Float32Array(cap * 2); this.C = new Uint8Array(cap * 4); this.K = new Uint8Array(cap * 4); this.I = new Uint32Array(this.ic); this.c = [255, 255, 255]; this.k = [0, 20, 20, 0]; this.a0 = this.a1 = 1; }
  grow(k) { const g = (A, n) => { const o = new A.constructor(n); o.set(A); return o; }; if (this.n + k > this.cap) { this.cap = Math.max(this.cap * 2, this.n + k); this.P = g(this.P, this.cap * 3); this.N = g(this.N, this.cap * 4); this.U = g(this.U, this.cap * 2); this.C = g(this.C, this.cap * 4); this.K = g(this.K, this.cap * 4); } if (this.m + k * 6 > this.ic) { this.ic = Math.max(this.ic * 2, this.m + k * 6); this.I = g(this.I, this.ic); } }
  // стиль, цвет, размер ячейки рисунка (м), зерно случайности
  s(name, col, cw = 1, ch = 1, seed = 0) { const i = SI[name]; if (i === undefined) throw new Error('стиль ' + name); if (col !== undefined) this.c = rgb(col); this.k = [i, clamp(Math.round(cw * 20), 1, 255), clamp(Math.round(ch * 20), 1, 255), seed & 255]; return this; }
  ao(a, b = a) { this.a0 = a; this.a1 = b; return this; }
  v(x, y, z, nx, ny, nz, u, w, a = 1) { if (this.n + 1 > this.cap) this.grow(1); const i = this.n, p = i * 3, q = i * 4, c = this.c, k = this.k; this.P[p] = x; this.P[p + 1] = y; this.P[p + 2] = z; this.N[q] = nx * 127; this.N[q + 1] = ny * 127; this.N[q + 2] = nz * 127; this.U[i * 2] = u; this.U[i * 2 + 1] = w; this.C[q] = c[0]; this.C[q + 1] = c[1]; this.C[q + 2] = c[2]; this.C[q + 3] = a * 255; this.K[q] = k[0]; this.K[q + 1] = k[1]; this.K[q + 2] = k[2]; this.K[q + 3] = k[3]; return this.n++; }
  t(a, b, c) { if (this.m + 3 > this.ic) this.grow(64); this.I[this.m++] = a; this.I[this.m++] = b; this.I[this.m++] = c; }
  // четыре угла: лево-низ, право-низ, право-верх, лево-верх (если смотреть на лицо); нормаль одна на всех или своя у левых и правых
  q(a, b, c, d, n, u0, v0, u1, v1, n2 = n) { const i = this.v(...a, ...n, u0, v0, this.a0); this.v(...b, ...n2, u1, v0, this.a0); this.v(...c, ...n2, u1, v1, this.a1); this.v(...d, ...n, u0, v1, this.a1); this.t(i, i + 1, i + 2); this.t(i, i + 2, i + 3); }
  // то же с нормалью по самим точкам
  qn(a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], wx = c[0] - b[0], wy = c[1] - b[1], wz = c[2] - b[2], ax = Math.hypot(vx, vy, vz) > 1e-6 ? vx : wx, ay = Math.hypot(vx, vy, vz) > 1e-6 ? vy : wy, az = Math.hypot(vx, vy, vz) > 1e-6 ? vz : wz; let bx = ux, by = uy, bz = uz; if (Math.hypot(ux, uy, uz) < 1e-6) { bx = c[0] - d[0]; by = c[1] - d[1]; bz = c[2] - d[2]; } const nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax, l = Math.hypot(nx, ny, nz) || 1; this.q(a, b, c, d, [nx / l, ny / l, nz / l], u0, v0, u1, v1); }
  tri(a, b, c, uv = [0, 0, 1, 0, 0.5, 1]) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l], i = this.v(...a, ...n, uv[0], uv[1]); this.v(...b, ...n, uv[2], uv[3]); this.v(...c, ...n, uv[4], uv[5]); this.t(i, i + 1, i + 2); }
  geo() {
    if (!this.m) return null; const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2)); g.setAttribute('aC', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(this.K.slice(0, n * 4), 4, false));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.I.slice(0, this.m) : new Uint16Array(this.I.subarray(0, this.m)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.P = this.N = this.U = this.C = this.K = this.I = null; this.cap = this.ic = 0; return g;   // сетка готова — черновик отпускается: стены помнят свой черновик, и он висел бы в памяти до конца
  }
}

// ---------- система координат стены ----------
// начало — левый нижний угол; p(u, v, d): u вдоль стены, v вверх, d наружу
export class Fr {
  constructor(x, z, tx, tz, len, y = 0) { this.x = x; this.z = z; this.tx = tx; this.tz = tz; this.nx = -tz; this.nz = tx; this.len = len; this.y = y; this.n = [this.nx, 0, this.nz]; }
  p(u, v, d = 0) { return [this.x + this.tx * u + this.nx * d, this.y + v, this.z + this.tz * u + this.nz * d]; }
  at(u, d = 0, len = this.len - u, y = this.y) { const q = this.p(u, 0, d); return new Fr(q[0], q[2], this.tx, this.tz, len, y); }
  // стена, перпендикулярная этой, в точке u: side = 1 — смотрит вправо, −1 — влево
  side(u, s, d0, d1) { const q = this.p(u, 0, s > 0 ? d1 : d0); return new Fr(q[0], q[2], -this.nx * s, -this.nz * s, d1 - d0, this.y); }
}
export const frame = (a, b, y = 0) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1e-6; return new Fr(a[0], a[1], dx / l, dz / l, l, y); };
export const frAt = (x, z, r, w = 0, y = 0) => { const c = Math.cos(r), s = Math.sin(r); return new Fr(x - c * w / 2, z + s * w / 2, c, -s, w, y); };   // r — поворот как у моделей: лицом к (sin r, cos r)

// прямоугольник на стене; nu, nv — сколько ячеек рисунка
export function rect(G, F, u0, u1, v0, v1, d = 0, nu, nv, o = 0, ov = 0) { G.q(F.p(u0, v0, d), F.p(u1, v0, d), F.p(u1, v1, d), F.p(u0, v1, d), F.n, o, ov, o + (nu ?? (u1 - u0) / (G.k[1] / 20)), ov + (nv ?? (v1 - v0) / (G.k[2] / 20))); }
// брус на стене: сколько граней — по строке: f перед, l r бока, t верх, b низ, k зад (сам появляется у того, что от стены отставлено)
export function bar(G, F, u0, u1, v0, v1, d0, d1, f = d0 ? 'flrtbk' : 'flrtb') {
  const cw = G.k[1] / 20, ch = G.k[2] / 20, w = u1 - u0, h = v1 - v0, e = d1 - d0, n = F.n, t = [F.tx, 0, F.tz], m = [-F.tx, 0, -F.tz];
  if (f.includes('f')) G.q(F.p(u0, v0, d1), F.p(u1, v0, d1), F.p(u1, v1, d1), F.p(u0, v1, d1), n, 0, 0, w / cw, h / ch);
  if (f.includes('k')) G.q(F.p(u1, v0, d0), F.p(u0, v0, d0), F.p(u0, v1, d0), F.p(u1, v1, d0), [-n[0], 0, -n[2]], 0, 0, w / cw, h / ch);
  if (f.includes('l')) G.q(F.p(u0, v0, d0), F.p(u0, v0, d1), F.p(u0, v1, d1), F.p(u0, v1, d0), m, 0, 0, e / cw, h / ch);
  if (f.includes('r')) G.q(F.p(u1, v0, d1), F.p(u1, v0, d0), F.p(u1, v1, d0), F.p(u1, v1, d1), t, 0, 0, e / cw, h / ch);
  if (f.includes('t')) G.q(F.p(u0, v1, d1), F.p(u1, v1, d1), F.p(u1, v1, d0), F.p(u0, v1, d0), [0, 1, 0], 0, 0, w / cw, e / ch);
  if (f.includes('b')) G.q(F.p(u0, v0, d0), F.p(u1, v0, d0), F.p(u1, v0, d1), F.p(u0, v0, d1), [0, -1, 0], 0, 0, w / cw, e / ch);
}
// брус в свободном месте: центр, размеры, поворот
export function box(G, x, y, z, w, h, d, r = 0, f = 'flrtbk') { bar(G, frAt(x, z, r, w, y), 0, w, 0, h, -d / 2, d / 2, f); }
// профиль, протянутый вдоль стены: pr — [[d, v], …] снизу вверх наружу; e — торцы
export function prof(G, F, u0, u1, pr, e = true) {
  const w = (u1 - u0) / (G.k[1] / 20); let s = 0;
  for (let i = 0; i + 1 < pr.length; i++) { const [d0, v0] = pr[i], [d1, v1] = pr[i + 1], dd = d1 - d0, dv = v1 - v0, l = Math.hypot(dd, dv); if (l < 1e-5) continue; const n = [F.nx * dv / l, -dd / l, F.nz * dv / l]; G.q(F.p(u0, v0, d0), F.p(u1, v0, d0), F.p(u1, v1, d1), F.p(u0, v1, d1), n, 0, s, w, s + l); s += l; }
  if (e) { const z = pr[pr.length - 1], c = z[0] ? pr[0][1] : z[1], A = F.p(u0, c, 0), B = F.p(u1, c, 0); for (let i = 0; i + 1 < pr.length; i++) { const [d0, v0] = pr[i], [d1, v1] = pr[i + 1]; fan(G, [A, F.p(u0, v0, d0), F.p(u0, v1, d1)], [-F.tx, 0, -F.tz]); fan(G, [B, F.p(u1, v0, d0), F.p(u1, v1, d1)], [F.tx, 0, F.tz]); } }
}
// выпуклый многоугольник веером, лицом к n
export function fan(G, P, n) { const i = G.n; for (const p of P) G.v(...p, ...n, p[0], p[2]); const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], s = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; for (let k = 1; k + 1 < P.length; k++) s > 0 ? G.t(i, i + k, i + k + 1) : G.t(i, i + k + 1, i + k); }

// ---------- контуры ----------
export const len2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const area = R => { let s = 0; for (let i = 0, n = R.length; i < n; i++) { const a = R[i], b = R[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return -s / 2; };   // > 0 — обход «наружу слева направо»
export const cen = R => { let x = 0, z = 0; for (const p of R) { x += p[0]; z += p[1]; } return [x / R.length, z / R.length]; };
export const inside = (R, x, z) => { let r = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
// отступ контура наружу (d > 0) или внутрь; mx — предел выноса на острых углах
export function off(R, d, mx = 2.5) {
  const n = R.length; return R.map((p, i) => { const a = R[(i + n - 1) % n], b = R[(i + 1) % n]; let ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1]; const ul = Math.hypot(ux, uz) || 1, vl = Math.hypot(vx, vz) || 1; ux /= ul; uz /= ul; vx /= vl; vz /= vl; const nx = -uz - vz, nz = ux + vx, l2 = nx * nx + nz * nz; if (l2 < 1e-6) return [p[0] - uz * d, p[1] + ux * d]; const k = Math.min(2 / l2, mx); return [p[0] + nx * k * d, p[1] + nz * k * d]; });
}
// отступ, у каждой стороны свой: d[i] — для стороны i → i + 1; на прямой, где отступ меняется, получается ступенька
export function offE(R, d) {
  const n = R.length, o = []; for (let i = 0; i < n; i++) { const p = R[i], F = frame(R[(i + n - 1) % n], p), E = frame(p, R[(i + 1) % n]), d0 = d[(i + n - 1) % n], d1 = d[i], k = F.tx * E.tz - F.tz * E.tx, ax = p[0] + F.nx * d0, az = p[1] + F.nz * d0, bx = p[0] + E.nx * d1, bz = p[1] + E.nz * d1; if (Math.abs(k) < (Math.abs(d0 - d1) > 0.5 ? 0.35 : 0.03)) { o.push([ax, az]); if (Math.abs(d0 - d1) > 1e-3) o.push([bx, bz]); continue; } const t = ((bx - ax) * E.tz - (bz - az) * E.tx) / k; o.push([ax + F.tx * t, az + F.tz * t]); } return o;
}
// убрать лишние точки на прямых (dg — градусы)
export function clean(R, dg = 1.5, mn = 0.05) { let Q = R.filter((p, i) => len2(p, R[(i + 1) % R.length]) > mn); const k = Math.sin(dg * Math.PI / 180); return Q.filter((p, i) => { const a = Q[(i + Q.length - 1) % Q.length], b = Q[(i + 1) % Q.length], ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1]; return Math.abs(ux * vz - uz * vx) > k * Math.hypot(ux, uz) * Math.hypot(vx, vz); }); }
// самый маленький прямоугольник вокруг: центр, направление длинной стороны, размеры
export function obb(R) { let best = null; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = len2(a, b); if (l < 0.3) continue; const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const w = u1 - u0, h = v1 - v0, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, x = um * c - vm * s, z = um * s + vm * c; best = w >= h ? { A, x, z, c, s, w, h } : { A, x, z, c: -s, s: c, w: h, h: w }; } } return best; }
// прямоугольник: центр, оси, размеры → контур
export const quad = (x, z, c, s, w, h) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [x + c * a * w / 2 - s * b * h / 2, z + s * a * w / 2 + c * b * h / 2]);
// стороны контура группами: гладкие изломы (< dg градусов) считаются одной кривой стеной
export function runs(R, dg = 33) {
  const n = R.length, cut = [], k = Math.cos(dg * Math.PI / 180), dir = i => { const a = R[i % n], b = R[(i + 1) % n], l = len2(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (let i = 0; i < n; i++) { const a = dir(i + n - 1), b = dir(i); if (a[0] * b[0] + a[1] * b[1] < k) cut.push(i); }
  const mk = (i, m, loop) => { const p = [], nr = []; for (let j = 0; j <= m; j++) p.push(R[(i + j) % n]); for (let j = 0; j <= m; j++) { const A = j > 0 || loop ? dir(i + (j > 0 ? j - 1 : m - 1)) : null, B = j < m || loop ? dir(i + (j < m ? j : 0)) : null, x = (A?.[0] || 0) + (B?.[0] || 0), z = (A?.[1] || 0) + (B?.[1] || 0), l = Math.hypot(x, z) || 1; nr.push([-z / l, 0, x / l]); } let L = 0; const s = [0]; for (let j = 0; j < m; j++) s.push(L += len2(p[j], p[j + 1])); return { p, n: nr, s, len: L, loop }; };
  if (!cut.length) return [mk(0, n, true)]; return cut.map((i, q) => mk(i, ((cut[(q + 1) % cut.length] - i + n) % n) || n, false));
}
// стены по контуру. o: cw — желаемая ширина ячейки (подгоняется, чтобы ровно легла в стену), nv — ячеек по высоте, ch — их высота, dg, n(run) — своё число ячеек, skip(run) — пропустить
export function walls(G, R, y0, y1, o = {}) {
  const k = G.k.slice(), cw = o.cw || k[1] / 20, ch = o.ch || k[2] / 20, nv = o.nv ?? (y1 - y0) / ch; G.k[2] = clamp(Math.round((y1 - y0) / nv * 20), 1, 255);
  for (const r of o.runs || runs(R, o.dg)) { if (o.skip?.(r)) continue; const n = o.n ? o.n(r) : Math.max(1, Math.round(r.len / cw)); G.k[1] = clamp(Math.round(r.len / n * 20), 1, 255); for (let j = 0; j + 1 < r.p.length; j++) { const a = r.p[j], b = r.p[j + 1]; G.q([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], r.n[j], r.s[j] / r.len * n, o.v0 || 0, r.s[j + 1] / r.len * n, (o.v0 || 0) + nv, r.n[j + 1]); } }
  G.k = k;
}
// тот же профиль по всему контуру: pr — [[d, y], …] от нижней внешней точки вверх
export function sweep(G, R, pr, o = {}) {
  const k = G.k.slice(), L = pr.map(p => off(R, p[0], o.mx)), dg = o.dg ?? 33, co = Math.cos(dg * Math.PI / 180), n = R.length, dir = i => { const a = R[(i + n) % n], b = R[(i + 1) % n], l = len2(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }; let s = 0;
  for (let j = 0; j + 1 < pr.length; j++) { const dd = pr[j + 1][0] - pr[j][0], dv = pr[j + 1][1] - pr[j][1], l = Math.hypot(dd, dv); if (l < 1e-5) continue; const cv = dv / l, sv = -dd / l; let u = 0;
    for (let i = 0; i < n; i++) { const d = dir(i), a = dir(i - 1), b = dir(i + 1), sm = q => { if (d[0] * q[0] + d[1] * q[1] < co) return d; const x = d[0] + q[0], z = d[1] + q[1], m = Math.hypot(x, z) || 1; return [x / m, z / m]; }, A = sm(a), B = sm(b), e = (i + 1) % n, w = len2(R[i], R[e]) / (k[1] / 20); if (o.only && !o.only(i)) { u += w; continue; }
      G.q([L[j][i][0], pr[j][1], L[j][i][1]], [L[j][e][0], pr[j][1], L[j][e][1]], [L[j + 1][e][0], pr[j + 1][1], L[j + 1][e][1]], [L[j + 1][i][0], pr[j + 1][1], L[j + 1][i][1]], [-A[1] * cv, sv, A[0] * cv], u, s, u + w, s + l / (k[2] / 20), [-B[1] * cv, sv, B[0] * cv]); u += w; }
    s += l / (k[2] / 20); }
}
const V2 = p => new THREE.Vector2(p[0], p[1]);
// горизонтальная плоскость по контуру (с дырами); up = false — потолок. Рисунок — в метрах карты
export function flat(G, R, y, up = true, holes = [], uv = null) {
  const all = [R, ...holes].flat(), T = THREE.ShapeUtils.triangulateShape(R.map(V2), holes.map(h => h.map(V2))), i0 = G.n, cw = G.k[1] / 20, ch = G.k[2] / 20, n = up ? 1 : -1; for (const p of all) { const q = uv ? uv(p) : [p[0] / cw, -p[1] / ch]; G.v(p[0], y, p[1], 0, n, 0, q[0], q[1], G.a0); }
  for (const [a, b, c] of T) { const A = all[a], B = all[b], C = all[c], s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); (s < 0) === up ? G.t(i0 + a, i0 + b, i0 + c) : G.t(i0 + a, i0 + c, i0 + b); }
}
// плита с бортом: стены, верх, низ
export function slab(G, R, y0, y1, f = 'wtb', holes = []) { if (f.includes('w')) { walls(G, R, y0, y1, { nv: (y1 - y0) / (G.k[2] / 20) }); for (const h of holes) walls(G, h, y0, y1, { nv: (y1 - y0) / (G.k[2] / 20) }); } if (f.includes('t')) flat(G, R, y1, true, holes); if (f.includes('b')) flat(G, R, y0, false, holes); }
// парапет: верх крыши с бортиком h толщиной t
export function parapet(G, R, y, h, t = 0.3) { const I = off(R, -t); sweep(G, R, [[0, y], [0, y + h], [-t, y + h]], { dg: 33 }); walls(G, I.slice().reverse(), y - 0.02, y + h, { nv: h / (G.k[2] / 20) }); return I; }

// ---------- круглое ----------
// столб или конус; seg граней, гладкие нормали
export function cyl(G, x, z, y0, y1, r0, r1 = r0, seg = 10, cap = '', a0 = 0, a1 = Math.PI * 2) {
  const cw = G.k[1] / 20, ch = G.k[2] / 20, sl = (r0 - r1) / (y1 - y0 || 1), m = Math.hypot(1, sl), full = a1 - a0 > 6.28; const i0 = G.n, vv = (y1 - y0) / ch, per = Math.max(r0, r1) * (a1 - a0) / cw, nu = full ? Math.max(1, Math.round(per)) : per;
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a); G.v(x + c * r0, y0, z - s * r0, c / m, sl / m, -s / m, i / seg * nu, 0, G.a0); G.v(x + c * r1, y1, z - s * r1, c / m, sl / m, -s / m, i / seg * nu, vv, G.a1); }
  for (let i = 0; i < seg; i++) { const q = i0 + i * 2; G.t(q, q + 2, q + 3); G.t(q, q + 3, q + 1); }
  if (cap.includes('t')) disc(G, x, y1, z, r1, seg, true); if (cap.includes('b')) disc(G, x, y0, z, r0, seg, false);
}
export function disc(G, x, y, z, r, seg = 12, up = true) { const P = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; P.push([x + Math.cos(a) * r, y, z - Math.sin(a) * r]); } fan(G, P, [0, up ? 1 : -1, 0]); }
export const circ = (x, z, r, n = 24, a = 0) => Array.from({ length: n }, (_, i) => { const t = a + i / n * Math.PI * 2; return [x + Math.cos(t) * r, z - Math.sin(t) * r]; });
// тело вращения: pr — [[r, y], …] снизу вверх
export function lathe(G, x, z, pr, seg = 16) { for (let j = 0; j + 1 < pr.length; j++) { const [r0, y0] = pr[j], [r1, y1] = pr[j + 1]; if (Math.abs(y1 - y0) < 1e-4) { if (Math.abs(r0 - r1) < 1e-4) continue; const up = r1 < r0, i0 = G.n; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); G.v(x + c * r0, y0, z - s * r0, 0, up ? 1 : -1, 0, c * r0, s * r0); G.v(x + c * r1, y1, z - s * r1, 0, up ? 1 : -1, 0, c * r1, s * r1); } for (let i = 0; i < seg; i++) { const q = i0 + i * 2; G.t(q, q + 2, q + 3); G.t(q, q + 3, q + 1); } } else { const fl = y1 < y0; if (fl) { const i0 = G.n, dy = y1 - y0, dr = r1 - r0, l = Math.hypot(dy, dr); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nr = dy / l, ny = -dr / l; G.v(x + c * r0, y0, z - s * r0, c * nr, ny, -s * nr, i / seg, 0); G.v(x + c * r1, y1, z - s * r1, c * nr, ny, -s * nr, i / seg, 1); } for (let i = 0; i < seg; i++) { const q = i0 + i * 2; G.t(q, q + 2, q + 3); G.t(q, q + 3, q + 1); } } else cyl(G, x, z, y0, y1, r0, r1, seg); } } }
// труба по точкам [[x, y, z], …]; cap — закрыть торцы
export function tube(G, P, r, seg = 6, r1 = r, cap = false) {
  if (cap) { const e = (a, b, q) => { const t = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(...t) || 1, n = t.map(v => v / l), h = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d = h[0] * n[0] + h[1] * n[1] + h[2] * n[2], u = h.map((v, i) => v - n[i] * d), m = Math.hypot(...u), U = u.map(v => v / m), V = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]]; fan(G, Array.from({ length: seg }, (_, k) => { const f = k / seg * Math.PI * 2, c = Math.cos(f) * q, s = Math.sin(f) * q; return a.map((v, i) => v + U[i] * c + V[i] * s); }), n); }, k = P.length - 1; e(P[0], P[1], r); e(P[k], P[k - 1], r1); }
  const n = P.length, cw = G.k[1] / 20, i0 = G.n; let ux = 0, uy = 1, uz = 0, L = 0;
  for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; if (i === 0 && Math.abs(ty) > 0.9) { ux = 1; uy = 0; } const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, R = lerp(r, r1, i / Math.max(1, n - 1)); if (i) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
    for (let k = 0; k <= seg; k++) { const f = k / seg * Math.PI * 2, c = Math.cos(f), s = Math.sin(f), nx = ux * c + vx * s, ny = uy * c + vy * s, nz = uz * c + vz * s; G.v(P[i][0] + nx * R, P[i][1] + ny * R, P[i][2] + nz * R, nx, ny, nz, k / seg, L / cw); } }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seg; k++) { const a = i0 + i * (seg + 1) + k, b = a + seg + 1; G.t(a, a + 1, b + 1); G.t(a, b + 1, b); }
}
// сфера (верхняя доля h: 1 — вся, 0.5 — купол)
export function ball(G, x, y, z, r, seg = 12, sy = 1, h = 1) { const m = Math.max(3, Math.round(seg * h / 2 * 1.2)), i0 = G.n; for (let j = 0; j <= m; j++) { const f = Math.PI * h * j / m, sf = Math.sin(f), cf = Math.cos(f); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, nx = Math.cos(a) * sf, nz = -Math.sin(a) * sf; const l = Math.hypot(nx, cf / sy, nz) || 1; G.v(x + nx * r, y + cf * r * sy, z + nz * r, nx / l, cf / sy / l, nz / l, i / seg * 8, j / m * 4); } } for (let j = 0; j < m; j++) for (let i = 0; i < seg; i++) { const a = i0 + j * (seg + 1) + i, b = a + seg + 1; G.t(a, b, b + 1); G.t(a, b + 1, a + 1); } }
// вальмовая крыша над прямоугольником (центр, оси, размеры): e — свес, h — высота конька
export function hip(G, x, z, c, s, w, d, y, h, e = 0.8) {
  const W = w / 2 + e, D = d / 2 + e, r = Math.max(0, W - D), P = (a, b, v) => [x + c * a - s * b, v, z + s * a + c * b], A = P(-W, D, y), B = P(W, D, y), C = P(W, -D, y), E = P(-W, -D, y), R = P(r, 0, y + h), L = P(-r, 0, y + h), sl = Math.hypot(D, h), cw = G.k[1] / 20, ch = G.k[2] / 20, u = W * 2 / cw, v = sl / ch, r0 = (W - r) / cw;
  const tr = (a, b, q, t, uv) => { if (t) { const n = nrm(a, b, q); const i = G.v(...a, ...n, uv[0], uv[1]); G.v(...b, ...n, uv[2], uv[3]); G.v(...q, ...n, uv[4], uv[5]); G.v(...t, ...n, uv[6], uv[7]); G.t(i, i + 1, i + 2); G.t(i, i + 2, i + 3); } else G.tri(a, b, q, uv); };
  tr(A, B, R, L, [0, 0, u, 0, u - r0, v, r0, v]); tr(C, E, L, R, [0, 0, u, 0, u - r0, v, r0, v]); const q = D * 2 / cw; tr(B, C, R, null, [0, 0, q, 0, q / 2, v]); tr(E, A, L, null, [0, 0, q, 0, q / 2, v]);
}
const nrm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
// кусок здания: core виден всегда, near — вблизи, glass — прозрачное
export class Part { constructor(name) { this.name = name; this.core = new Geo(); this.near = new Geo(512); this.glass = new Geo(64); this.cut = new Geo(64); } }

// ---------- плавные контуры ----------
// скруглить углы: r — радиус (число или функция от номера), a — шаг в градусах
export function fillet(R, r, a = 9) {
  const o = [], n = R.length; for (let i = 0; i < n; i++) { const p = R[i], A = R[(i + n - 1) % n], B = R[(i + 1) % n], la = len2(p, A), lb = len2(p, B), ux = (A[0] - p[0]) / la, uz = (A[1] - p[1]) / la, vx = (B[0] - p[0]) / lb, vz = (B[1] - p[1]) / lb, th = Math.acos(clamp(ux * vx + uz * vz, -1, 1)), q = typeof r === 'function' ? r(i) : r; if (!q || th > 3.1) { o.push(p); continue; }
    const t = Math.min(q / Math.tan(th / 2), la * 0.49, lb * 0.49), rr = t * Math.tan(th / 2), bx = ux + vx, bz = uz + vz, bl = Math.hypot(bx, bz) || 1, h = rr / Math.sin(th / 2), cx = p[0] + bx / bl * h, cz = p[1] + bz / bl * h, a0 = Math.atan2(p[1] + uz * t - cz, p[0] + ux * t - cx); let da = Math.atan2(p[1] + vz * t - cz, p[0] + vx * t - cx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const k = Math.max(1, Math.ceil(Math.abs(da) * 57.3 / a)); for (let j = 0; j <= k; j++) { const f = a0 + da * j / k; o.push([cx + Math.cos(f) * rr, cz + Math.sin(f) * rr]); } }
  return o.filter((p, i) => len2(p, o[(i + 1) % o.length]) > 0.02);
}
// путь по контуру: точки не реже чем через st, у каждой нормаль наружу и расстояние от начала
export function path(R, st = 1e9, closed = true) {
  const P = [], n = R.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = R[i], b = R[(i + 1) % n], k = Math.max(1, Math.ceil(len2(a, b) / st)); for (let j = 0; j < k; j++) P.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]); } P.push(closed ? P[0].slice() : R[n - 1].slice());
  const m = P.length, N = [], S = [0]; for (let i = 1; i < m; i++) S.push(S[i - 1] + len2(P[i - 1], P[i])); for (let i = 0; i < m; i++) { const a = i ? P[i - 1] : closed ? P[m - 2] : null, b = i < m - 1 ? P[i + 1] : closed ? P[1] : null, p = P[i]; let x = 0, z = 0; if (a) { const l = len2(a, p) || 1; x += (p[0] - a[0]) / l; z += (p[1] - a[1]) / l; } if (b) { const l = len2(p, b) || 1; x += (b[0] - p[0]) / l; z += (b[1] - p[1]) / l; } const l = Math.hypot(x, z) || 1, c = a && b ? Math.max(l / 2, 0.5) : 1; N.push([-z / l / c, x / l / c, -z / l, x / l]); }
  return { P, N, S, L: S[m - 1], m, closed };
}
// лента вдоль пути от линии a к линии b: a(i), b(i) → [вынос наружу, высота]. Лицом наружу, если b выше. vy — рисунок привязан к высоте (y − vy) / шаг
export function strip(G, W, a, b, o = {}) {
  const cw = o.cw || G.k[1] / 20, ch = G.k[2] / 20, n = o.fit ? Math.max(1, Math.round(W.L / cw)) / W.L : 1 / cw; let p0 = null; if (o.fit) G.k[1] = clamp(Math.round(20 / n), 1, 255);
  for (let i = o.i0 || 0; i <= (o.i1 ?? W.m - 1); i++) { const p = W.P[i], N = W.N[i], A = a(i), B = b(i), dd = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dd, dy) || 1, s = o.flip ? -1 : 1, nx = N[2] * dy / l * s, ny = -dd / l * s, nz = N[3] * dy / l * s, u = W.S[i] * n * (o.flip ? -1 : 1), v0 = o.vy !== undefined ? (A[1] - o.vy) / ch : 0, v1 = o.vy !== undefined ? (B[1] - o.vy) / ch : l / ch; const q0 = G.v(p[0] + N[0] * A[0], A[1], p[1] + N[1] * A[0], nx, ny, nz, u, v0, G.a0), q1 = G.v(p[0] + N[0] * B[0], B[1], p[1] + N[1] * B[0], nx, ny, nz, u, v1, G.a1); if (p0 !== null) { if (o.flip) { G.t(q0, p0, p0 + 1); G.t(q0, p0 + 1, q1); } else { G.t(p0, q0, q1); G.t(p0, q1, p0 + 1); } } p0 = q0; }
}
// контур пути со сдвигом
export const ring = (W, d) => W.P.slice(0, W.closed ? -1 : undefined).map((p, i) => [p[0] + W.N[i][0] * d, p[1] + W.N[i][1] * d]);
// рёбра-пояса по контуру: y — низ, h — высота, d — вынос
export function band(G, W, y, h, d, d0 = 0, f = 'otb') { if (f.includes('o')) strip(G, W, () => [d, y], () => [d, y + h]); if (f.includes('t')) strip(G, W, () => [d, y + h], () => [d0, y + h]); if (f.includes('b')) strip(G, W, () => [d0, y], () => [d, y]); }
