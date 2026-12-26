// Трава города игрока: где она растёт. Дворы, парк и разделители проспектов — стриженый газон (по самой сетке газона),
// вдоль улиц — невысокая, за городом — луг с колосками, ромашками и одуванчиками. На дорогах, под домами и на песке травы нет.
import { Tufts } from '../grass.js';
import { BLD, dims } from './models.js';
import { PROP } from './props.js';
import { LOTS } from './villa.js';
import { RT } from './roads.js';
import { GX, GZ, GS, RES, NV, clamp, lerp } from './common.js';

const H8 = v => Math.floor((v + 3184) / 8), hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const lawn = r => (r < 0.46 ? 0 : r < 0.9 ? 1 : r < 0.975 ? 2 : 3) | (12 + ((r * 97) % 1) * 9 | 0) << 3;

// высоты газона модели по клеткам 0.4 м (NaN — газона нет): двор дома, парк
const MASK = new Map();
function mask(k) {
  let m = MASK.get(k.key); if (m) return m; const G = k.parts.filter(p => p[1].userData.lawn).map(p => p[0]); if (!G.length) return null; const q = 0.4; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const g of G) { g.computeBoundingBox(); const b = g.boundingBox; x0 = Math.min(x0, b.min.x); z0 = Math.min(z0, b.min.z); x1 = Math.max(x1, b.max.x); z1 = Math.max(z1, b.max.z); }
  const nx = Math.ceil((x1 - x0) / q), nz = Math.ceil((z1 - z0) / q), H = new Float32Array(nx * nz).fill(NaN);
  for (const g of G) { const P = g.attributes.position, I = g.index?.array, n = I ? I.length : P.count; for (let t = 0; t + 2 < n; t += 3) { const [a, b, c] = [0, 1, 2].map(e => I ? I[t + e] : t + e), ax = P.getX(a), az = P.getZ(a), bx = P.getX(b), bz = P.getZ(b), cx = P.getX(c), cz = P.getZ(c), D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-7) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / q - 0.5)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / q)), j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / q - 0.5)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz, cz) - z0) / q)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * q, z = z0 + (j + 0.5) * q, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; H[j * nx + i] = P.getY(a) * u + P.getY(b) * v + P.getY(c) * (1 - u - v); } } }
  const at = (x, z) => { const i = Math.floor((x - x0) / q), j = Math.floor((z - z0) / q); return i < 0 || j < 0 || i >= nx || j >= nz ? NaN : H[j * nx + i]; }; MASK.set(k.key, m = at); return m;
}

// точка над выемкой туннеля (m — запас)
export const over = ([ax, az, bx, bz, w], x, z, m) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(ax + dx * t - x, az + dz * t - z) < w + m; };

export class CityGrass {
  constructor(city) { this.city = city; this.ed = city.ed; this.o = {}; }
  enter() {
    const e = this.ed; this.T ||= new Tufts({ x0: GX, z0: GZ, size: GS, dry: true, open: (x, z) => this.open(x, z), get Y() { return Y; } }); this.city.scene.add(this.T.group); this.index();
  }
  // участки (дворы, парк, заправки) выравниваются уже после въезда в город — тогда пятна собираются заново, иначе трава растёт сквозь асфальт
  index() {
    const e = this.ed; this.T.clear(); this.pm = e.objs.padM; this.sig = this.sign(this.pm);
    // пятна домов, площадок и полей; дворы и парк — отдельно
    const F = this.F = new Map(), L = this.L = new Map(), put = (M, v, x, z, r) => { for (let j = H8(z - r); j <= H8(z + r); j++) for (let i = H8(x - r); i <= H8(x + r); i++) { const k = j * 1024 + i; let q = M.get(k); if (!q) M.set(k, q = []); q.push(v); } };
    for (const o of e.objs.list.values()) { const P = PROP[o.k], B = BLD[o.k]; if (e.objs.hid?.has(o.i) || !(B ? o.k !== 'lamp' : P && (P.bld || P.pad || P.field || P.lot || P.park))) continue; const c = Math.cos(o.r), s = Math.sin(o.r);
      if (P?.lot || P?.park) { const p = e.objs.padM?.get(o.i); if (p) put(L, { x: o.x, z: o.z, c: P.park ? 1 : c, s: P.park ? 0 : s, hw: p.hw, hd: p.hd, L: p.L, o, y: o.y }, o.x, o.z, Math.hypot(p.hw, p.hd)); continue; }
      const [hw, hd] = dims(o); put(F, { x: o.x, z: o.z, c, s, hw: hw + 0.12, hd: hd + 0.12 }, o.x, o.z, Math.hypot(hw, hd)); }
    const M = this.M = new Map(); for (const [p, md] of e.roads.medL || []) for (let k = 0; k + 1 < p.length; k++) { const a = p[k], b = p[k + 1]; put(M, { a, b, md: md - 0.16 }, (a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2 + md); }
  }
  sign(M) { let n = 0; for (const [i, p] of M || []) n = (n * 31 + i * 7 + p.x * 3 + p.z * 5 + p.y * 11 + p.hw) % 1e9; return n; }
  leave() { this.T?.group.parent?.remove(this.T.group); }
  fresh() { this.T?.clear(); }
  open(x0, z0) {
    const { ter: T, roads, tc: D } = this.ed, city = this.city, cx = x0 + 2, cz = z0 + 2, dc = D ? [[0, 0], [4, 0], [0, 4], [4, 4]].reduce((n, [a, b]) => n + D.has(x0 + a, z0 + b), 0) : 0; if (dc > 3 || T.snow?.at(cx, cz) > 20) return null;   // в районе Ташкент-Сити трава своя
    const key = H8(cz) * 1024 + H8(cx), F = this.F.get(key), L = this.L.get(key), M = this.M.get(key), i0 = clamp(Math.round((x0 - GX) / RES), 0, NV - 2), j0 = clamp(Math.round((z0 - GZ) / RES), 0, NV - 2);
    let bd = 1e9, hi = -1e9, gr = 0; for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const k = clamp(j0 + j, 0, NV - 1) * NV + clamp(i0 + i, 0, NV - 1); bd = Math.min(bd, T.Bd[k]); if (i >= 0 && j >= 0 && i < 2 && j < 2) { hi = Math.max(hi, T.D[k]); gr = Math.max(gr, 255 - Math.max(T.P[k * 4], T.P[k * 4 + 3])); } }
    if (!L && !M && (hi < 1.2 || gr < 60 || bd < -5)) return null; const q = roads.nearestEdge(cx, cz, 34), town = q && RT[q.e.t].city, o = this.o, near = bd < 6, W = (x, z, c) => { const fx = clamp((x - GX) / RES, 0, NV - 1.001), fz = clamp((z - GZ) / RES, 0, NV - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * NV + i) * 4 + c, A = T.P; return ((A[k] * (1 - u) + A[k + 4] * u) * (1 - v) + (A[k + NV * 4] * (1 - u) + A[k + NV * 4 + 4] * u) * v) / 255; };
    const pit = (roads.tun.pits || []).filter(p => over(p, cx, cz, 4));
    return (x, z, r) => {
      if (pit.length && pit.some(p => over(p, x, z, 0))) return -1;   // над выемкой у въезда в туннель земли нет
      if (dc && D.has(x, z)) return -1; if (L) for (const e of L) { const dx = x - e.x, dz = z - e.z, a = dx * e.c - dz * e.s, b = dx * e.s + dz * e.c; if (Math.abs(a) > e.hw + 0.3 || Math.abs(b) > e.hd + 0.3 || e.L && !e.L.inside(a, b)) continue; const rm = LOTS[PROP[e.o.k]?.lot]?.room; if (rm && a > rm[0] - 0.2 && a < rm[2] + 0.2 && b > rm[1] - 0.2 && b < rm[3] + 0.3) return -1;   // в гараже травы нет
        const k = this.ed.objs.props.get(e.o), m = k && mask(k); if (!m) return -1; const h = m(a, b); if (!(h === h && m(a + 0.28, b) === m(a + 0.28, b) && m(a - 0.28, b) === m(a - 0.28, b) && m(a, b + 0.28) === m(a, b + 0.28) && m(a, b - 0.28) === m(a, b - 0.28))) return -1; Y = e.y + h; return lawn(r) & ~8; }
      if (M) for (const { a, b, md } of M) { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = ((x - a.x) * dx + (z - a.z) * dz) / l2; if (t < 0 || t > 1 || Math.abs((x - a.x) * -dz + (z - a.z) * dx) > md * Math.sqrt(l2)) continue; Y = a.y + (b.y - a.y) * t + 0.15; return lawn(r) & ~8; }
      const g = city.ground0(x, z); if (g < 0.9) return -1; let d = 1e9; if (near) { d = T.sample(T.Bd, x, z); if (d < 5 && city.road(x, z, undefined, o) && !(o.br && o.y > g + 3)) return -1; }
      if (F) for (const e of F) { const dx = x - e.x, dz = z - e.z; if (Math.abs(dx * e.c - dz * e.s) < e.hw && Math.abs(dx * e.s + dz * e.c) < e.hd) return -1; }
      const bare = Math.max(W(x, z, 0) * 1.2, W(x, z, 1) * 0.55, W(x, z, 2) * 0.3, W(x, z, 3) * 1.6); if (r < bare) return -1; const dr = W(x, z, 2), dry = dr > 0.02 && (r * 411.3) % 1 < dr * 1.25 ? 8 : 0, H = k => k & ~8 | dry;   // младший бит высоты — сухой пучок
      Y = g; const r2 = (r * 71.3) % 1, r3 = (r * 193.7) % 1; if (town && (q.d < 13 || r2 < clamp((24 - q.d) / 14, 0, 1))) return H(lawn(r2));
      const n = noise(x * 0.055 + 3.1, z * 0.055), f = noise(x * 0.09 - 8.2, z * 0.09 + 4.4); if (r2 > 0.36 + 0.24 * n) return r3 < 0.5 ? -1 : H((r3 < 0.9 ? r3 * 9 & 1 : 2) | (26 + r3 * 16 | 0) << 3);
      return H((f > 0.62 ? r3 < 0.22 ? 6 : r3 < 0.42 ? 7 : r3 < 0.7 ? 4 : 5 : r3 < 0.62 ? 4 : r3 < 0.93 ? 5 : r3 < 0.965 ? 6 : 7) | clamp(12 + n * 26 + r3 * 8 | 0, 0, 63) << 3);
    };
  }
  refresh(p, w, P) { const M = this.ed.objs.padM; if (M !== this.pm) { if (this.sign(M) !== this.sig) this.index(); else this.pm = M; } this.T.refresh(p, p.y - Math.max(0, this.city.ground0(p.x, p.z)), w, P && { x: -P.u, z: P.s, s: Math.sin(P.psi), c: Math.cos(P.psi) }); }
}
let Y = 0;
