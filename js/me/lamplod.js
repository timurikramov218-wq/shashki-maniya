// Лёгкие копии фонарей для дали. Модель фонаря — почти 5 тысяч треугольников, а стоят их сотни: издалека видны только столб, рука и плафон.
// Копии собраны заново по тем же размерам (tools/prep_lamp.mjs), поэтому силуэт и цвет те же. q: 0 — почти как настоящий, 1 — средний план, 2 — даль
import * as THREE from 'three';
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const spl = (L, n) => { const o = [], g = i => L[Math.max(0, Math.min(L.length - 1, i))]; for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < n; j++) { const t = j / n, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; o.push(a.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } o.push(L[L.length - 1]); return o; };
class LG {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; }
  v(x, y, z, a, b, c, col) { const l = Math.hypot(a, b, c) || 1; this.P.push(x, y, z); this.N.push(a / l, b / l, c / l); this.C.push(...col); return this.P.length / 3 - 1; }
  // столб: [[радиус, высота], …]
  pole(col, pr, n) { for (let i = 0; i + 1 < pr.length; i++) { const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], h = y1 - y0, dr = r0 - r1, k = this.P.length / 3; for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); this.v(s * r0, y0, c * r0, s * h, dr, c * h, col); this.v(s * r1, y1, c * r1, s * h, dr, c * h, col); } for (let j = 0; j < n; j++) { const a = k + j * 2; this.I.push(a, a + 2, a + 3, a, a + 3, a + 1); } } }
  // труба в плоскости руки: [[z, y], …]
  tube(col, L, r0, r1, n, x = 0) { const m = L.length, k = this.P.length / 3; L.forEach(([z, y], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(m - 1, i + 1)], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, r = r0 + (r1 - r0) * i / (m - 1); for (let j = 0; j < n; j++) { const q = j / n * Math.PI * 2, c = Math.cos(q), e = Math.sin(q); this.v(x + c * r, y + e * r * dz / l, z - e * r * dy / l, c, e * dz / l, -e * dy / l, col); } }); for (let i = 0; i + 1 < m; i++) for (let j = 0; j < n; j++) { const a = k + i * n + j, b = k + i * n + (j + 1) % n; this.I.push(a, b + n, b, a, a + n, b + n); } }
  // плоский овальный плафон
  head(z, y, L, W, H, tilt, n, col, rings) { const k = this.P.length / 3, ct = Math.cos(tilt), st = Math.sin(tilt); for (const [r, h] of rings) for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, q = Math.sin(a) * L / 2 * r, hh = h * H; this.v(Math.cos(a) * W / 2 * r, y + hh * ct + q * st, z + q * ct - hh * st, Math.cos(a) * r, h > 0.05 ? 1.3 - r : h < 0 ? -1 : 0.2, Math.sin(a) * r, col); } for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = k + i * n + j, b = k + i * n + (j + 1) % n; this.I.push(a, b, b + n, a, b + n, a + n); } }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.P], ['normal', this.N], ['color', this.C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const RG = [[[0, 1], [0.45, 0.94], [0.78, 0.68], [0.96, 0.28], [1, 0], [0.8, -0.12]], [[0, 1], [0.75, 0.7], [1, 0], [0.8, -0.12]], [[0, 0.95], [1, 0.1], [0, -0.1]]];
const ST = lin(0x9aa1a6), HD = lin(0xc3c8cb), GR = lin(0xa3a9ad), HM = lin(0x53585c), BS = lin(0x868d92), MEMO = new Map();
export function lampBody(kind, q) {
  const key = kind + q; if (MEMO.has(key)) return MEMO.get(key); const G = new LG(), n = [16, 8, 5][q], t = [10, 6, 4][q], s = [4, 2, 1][q], h = [24, 12, 6][q], R = RG[q];
  if (kind === 'd_lamp1') {
    if (q < 2) { G.pole(BS, [[0.2, 0], [0.2, 0.03], [0.115, 0.032], [0.108, 0.16], [0.094, 0.18]], n); G.pole(ST, [[0.093, 0.17], [0.09, 0.5], [0.066, 6.3]], n); G.pole(BS, [[0.066, 6.26], [0.078, 6.28], [0.078, 6.36], [0.046, 6.4]], n); G.pole(ST, [[0.044, 6.38], [0.04, 7.7]], n); } else { G.pole(ST, [[0.12, 0], [0.09, 0.4], [0.066, 6.3], [0.042, 7.75]], n); }
    G.tube(HD, spl([[-0.02, 7.56], [0.18, 7.68], [0.4, 7.86], [0.8, 8.14], [1.2, 8.33], [1.6, 8.41], [2.1, 8.44]], s), 0.034, 0.022, t, 0.013); G.head(2.4, 8.35, 0.86, 0.34, 0.16, -0.06, h, HD, R);
  } else {
    if (q < 2) G.pole(BS, [[0.24, 0], [0.24, 0.035], [0.15, 0.037], [0.15, 0.62], [0.118, 0.68]], n); G.pole(GR, q < 2 ? [[0.118, 0.6], [0.112, 1.2], [0.08, 5.55], [0.074, 5.62], [0, 5.64]] : [[0.16, 0], [0.13, 0.65], [0.08, 5.6]], n);
    const FR = spl([[0, 5.45], [0.12, 6.25], [0.42, 7.25], [0.95, 8.25], [1.65, 9.12], [2.35, 9.66]], s), UP = spl([[2.4, 9.72], [1.72, 9.38], [1.12, 8.75], [0.64, 8.02], [0.3, 7.52], [0, 7.3], [-0.42, 7.28], [-0.9, 7.4]], s), BK = spl([[0, 5.45], [-0.06, 6.2], [-0.26, 6.88], [-0.5, 7.283]], s);
    G.tube(GR, FR, 0.052, 0.032, t); G.tube(GR, UP, 0.03, 0.026, t); G.tube(GR, BK, 0.042, 0.024, t);
    if (q < 2) for (const [a, y, b, y2] of [[0.54, 7.55, 0.36, 7.62], [0.73, 7.9, 0.61, 7.97], [0.95, 8.25, 0.85, 8.32], [1.2, 8.6, 1.08, 8.67], [1.47, 8.92, 1.33, 8.99], [1.73, 9.2, 1.65, 9.27]]) G.tube(GR, [[a, y], [b, y2]], 0.014, 0.014, 4);
    G.head(2.62, 9.7, 0.78, 0.34, 0.1, 0.12, h, HM, R); G.head(-1.08, 7.41, 0.46, 0.22, 0.07, -0.1, h, HM, R); if (q < 2) for (const y of [3.08, 4.92]) { const k = G.P.length / 3; for (const x of [-0.76, 0.76]) for (let j = 0; j < 4; j++) { const a = j / 4 * Math.PI * 2; G.v(x, y + Math.cos(a) * 0.014, Math.sin(a) * 0.014, 0, Math.cos(a), Math.sin(a), GR); } for (let j = 0; j < 4; j++) { const a = k + j, b = k + (j + 1) % 4; G.I.push(a, b + 4, b, a, a + 4, b + 4); } }
  }
  const g = G.geo(); MEMO.set(key, g); return g;
}
export const isLamp = k => k === 'd_lamp1' || k === 'd_lampM';
export const lampLod = (kind, parts, q) => parts.map(([g, m]) => [/body/.test(m.name) ? lampBody(kind, q) : g, m]);
