// Портофино: мощёные улочки и пьяцетта на склоне, причалы, дома, свет ночью, столкновения. Часть района (District.pf) — всё, что западнее PX.
// План — OpenStreetMap (ODbL), высоты — Terrain Tiles; фасады и мелочь — свои. Данные: maps/portofino.json (tools/pf/gen.py).
import * as THREE from 'three';
import { Geo, bar, box, cyl, clamp, frame, frAt, inside, tube } from '../tc/kit.js';
import { facMat, glsMat, gndMat } from '../tc/mat.js';
import { District } from '../tc/district.js';
import { Signs } from '../tc/sign.js';
import { turned } from '../me/lod.js';
import { PHOTO } from '../textures.js';
import { RT } from '../me/roads.js';
import { GX, GZ, RES } from '../me/common.js';
import { houses } from './houses.js';
import { church, sangio, castle } from './marks.js';
import { life } from './life.js';
import { Beds } from '../tc/beds.js';
import { PfKit, kitLoad } from './kit.js';
import { seen } from '../me/lod.js';

const Q = 0.5, X0 = -1964, Z0 = -90, NX = 2110, NZ = 2100, SLEEP = 420, LW = 1024, LX = -1790, LZ = 200, LS = 620;   // карта света: квадрат LS метров
export class Pf {
  id = 'pf'; hit(x, z) { return x < -885 && z > -300; }
  constructor(ed, j) {
    const p = this.p = j.pf; this.ed = ed; this.j = j; this.group = new THREE.Group(); this.group.name = 'портофино'; this.K = new Uint8Array(NX * NZ); this.S = new Uint8Array(NX * NZ);
    for (const k of ['near', 'fl', 'sets', 'thin', 'lights', 'circ', 'tickers', 'tset', 'stand']) this[k] = []; this.signs = new Signs(); this.led = new Geo(512); this.L = { uLM: { value: null }, uLMr: { value: new THREE.Vector4(LX, LZ, 1 / LS, 1 / LS) }, uLMh: { value: 1 }, uDt: { value: PHOTO.pfw_d }, uDn: { value: PHOTO.pfw_n }, uRf: { value: PHOTO.pfr_d } };
    const un = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; }; this.pave = p.pave.map(([k, ...R]) => [k, R.map(un)]); for (const [, R] of this.pave) this.fill(R, 3);
    this.B = p.b.map(([id, R, y, yb, n, c, k, e, sp, d]) => ({ id, R, y, yb, n, c, k, e, sp, d })); for (const b of this.B) { this.fill([b.R], 8); this.fill([b.R], 1, this.S); }
    const xs = p.land.map(q => q[0] ?? 0), L = Array.isArray(p.land[0]) ? p.land : un(p.land); void xs; this.rings = [L];
  }
  fill(R, v, A = this.K) {
    let a = 1e9, b = -1e9; for (const r of R) for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } const j0 = Math.max(0, Math.floor((a - Z0) / Q)), j1 = Math.min(NZ - 1, Math.ceil((b - Z0) / Q)), X = [];
    for (let j = j0; j <= j1; j++) { const z = Z0 + (j + 0.5) * Q; X.length = 0; for (const r of R) for (let i = 0, n = r.length, q = r[n - 1]; i < n; q = r[i++]) { const p = r[i]; if (p[1] > z !== q[1] > z) X.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } X.sort((m, n) => m - n); for (let i = 0; i + 1 < X.length; i += 2) { const i0 = Math.max(0, Math.ceil((X[i] - X0) / Q - 0.5)), i1 = Math.min(NX - 1, Math.floor((X[i + 1] - X0) / Q - 0.5)); if (i1 >= i0) A.fill(v, j * NX + i0, j * NX + i1 + 1); } }
  }
  cls(x, z) { const i = Math.floor((x - X0) / Q), j = Math.floor((z - Z0) / Q); return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : this.K[j * NX + i]; }
  // высота мощения: сетка 2 м
  sg(x, z) { const [x0, z0, n, m] = this.p.sg, A = this.p.SG, u = clamp((x - x0) / 2, 0, n - 1.001), v = clamp((z - z0) / 2, 0, m - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i; return ((A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b) / 100; }
  y(x, z) { return this.cls(x, z) === 3 ? this.sg(x, z) : undefined; }
  // под мощением рельеф опущен: какие узлы — отмечено в данных
  sunk(x, z) { const { i0, j0, ni, nj, M } = this.j, i = Math.round((x - GX) / RES) - i0, j = Math.round((z - GZ) / RES) - j0; if (i < 0 || j < 0 || i >= ni || j >= nj) return false; const k = j * ni + i; return (M[k >> 3] >> (7 - (k & 7)) & 1) === 1; }
  // узлы рельефа вплотную к мощению не выше него: склон начинается за краем
  cap(i, j) {
    const { i0, j0, ni, nj } = this.j; if (!this.cp) { const A = this.cp = new Float32Array(ni * nj).fill(1e9); for (let b = 0; b < nj; b++) for (let a = 0; a < ni; a++) { const x = GX + (i0 + a) * RES, z = GZ + (j0 + b) * RES; let m = 1e9; for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) if (this.cls(x + u, z + v) === 3) m = Math.min(m, this.sg(x + u, z + v)); if (m < 1e8) A[b * ni + a] = m - 0.35; } }
    i -= i0; j -= j0; if (i < 0 || j < 0 || i >= ni || j >= nj) return undefined; const v = this.cp[j * ni + i]; return v < 1e8 ? v : undefined;
  }
  light(x, z, r = 8, c = '255,206,140', k = 0.5) { this.lights.push([x, z, r, c, k]); }
  solids(put, circ) { put({ x: X0 + NX * Q / 2, z: Z0 + NZ * Q / 2, F: { G: this.S, q: Q, nx: NX, nz: NZ, x0: -NX * Q / 2, z0: -NZ * Q / 2, r: 760, h: 300 }, s: 1, c: 1, n: 0, y0: -6, y1: 260 }, 760); for (const [x, z, r, y, h, p] of this.circ) circ(x, z, r, y, h, p); }
  strip(a, b, w) { const F = frame(a, b), k = (u, d) => { const q = F.p(u, 0, d); return [q[0], q[2]]; }; this.fill([[k(0, -w / 2), k(F.len, -w / 2), k(F.len, w / 2), k(0, w / 2)]], 1, this.S); }

  // ---------- мощение: треугольники дробятся до трёх метров и ложатся на склон ----------
  ground() {
    const N = new Map(), V = p => new THREE.Vector2(p[0], p[1]); for (const [k, R] of this.pave) {
      const A = R.flat(), T = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))); let G = null, C = null; const get = p => { const key = p[0].toFixed(2) + ',' + p[1].toFixed(2); let i = C.get(key); if (i === undefined) { const e = 1, sx = (this.sg(p[0] + e, p[1]) - this.sg(p[0] - e, p[1])) / 2, sz = (this.sg(p[0], p[1] + e) - this.sg(p[0], p[1] - e)) / 2, l = Math.hypot(sx, 1, sz); C.set(key, i = G.v(p[0], this.sg(p[0], p[1]), p[1], -sx / l, 1 / l, -sz / l, 0, 0)); } return i; };
      const cut = (a, b, c) => { const ab = Math.hypot(a[0] - b[0], a[1] - b[1]), bc = Math.hypot(b[0] - c[0], b[1] - c[1]), ca = Math.hypot(c[0] - a[0], c[1] - a[1]), m = Math.max(ab, bc, ca); if (m < 3) { G.t(get(a), get(b), get(c)); return; } const h = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (m === ab) { const e = h(a, b); cut(a, e, c); cut(e, b, c); } else if (m === bc) { const e = h(b, c); cut(a, b, e); cut(a, e, c); } else { const e = h(c, a); cut(a, b, e); cut(e, b, c); } };
      for (const [i, j, m] of T) { const a = A[i], b = A[j], c = A[m], s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(s) < 1e-4) continue; const g = Math.floor((a[0] + b[0] + c[0]) / 240) + '_' + Math.floor((a[1] + b[1] + c[1]) / 240); let e = N.get(g); if (!e) N.set(g, e = [new Geo(1024), new Map()]); G = e[0]; const kk = 'k' + k; C = e[1].get(kk); if (!C) e[1].set(kk, C = new Map()); G.k = [2, k, 0, 0]; s < 0 ? cut(a, b, c) : cut(a, c, b); }
    }
    for (const [G] of N.values()) { const q = this.mesh(G, this.gm, false); if (q) q.renderOrder = 1; }
  }
  // ---------- причалы и подпорные стены ----------
  walls() {
    const wall = (G, a, b, ya, yb, za, zb, t, o) => { const F = frame(a, b), P = (u, y, d) => { const q = F.p(u, 0, d); return [q[0], y, q[2]]; }, l = F.len, w = l / (G.k[1] / 20), ch = G.k[2] / 20; for (const d of [t / 2, -t / 2]) { const L = d > 0 ? [P(0, za, d), P(l, zb, d), P(l, yb, d), P(0, ya, d)] : [P(l, zb, d), P(0, za, d), P(0, ya, d), P(l, yb, d)], n = d > 0 ? F.n : F.n.map(v => -v); d > 0 ? G.q(...L, n, o / (G.k[1] / 20), za / ch, o / (G.k[1] / 20) + w, ya / ch) : G.q(...L, n, 0, zb / ch, w, yb / ch); } };
    const cap = (G, a, b, ya, yb, t, h) => { const F = frame(a, b), P = (u, y, d) => { const q = F.p(u, 0, d); return [q[0], y, q[2]]; }, e = t / 2, l = F.len, w = l / (G.k[1] / 20); G.qn(P(0, ya + h, e), P(l, yb + h, e), P(l, yb + h, -e), P(0, ya + h, -e), 0, 0, w, 1); G.qn(P(0, ya, e), P(l, yb, e), P(l, yb + h, e), P(0, ya + h, e), 0, 0, w, 0.4); G.qn(P(l, yb, -e), P(0, ya, -e), P(0, ya + h, -e), P(l, yb + h, -e), 0, 0, w, 0.4); };
    this.p.quay.forEach((L, i) => { const p = this.part('q' + i), G = p.core, N = p.near; let s = 0, nb = 4; for (let k = 0; k + 1 < L.length; k++) { const a = L[k], b = L[k + 1], A = [a[0], a[2] !== undefined ? a[1] : a[1]], B = [b[0], b[1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 0.05) continue; G.s('stone', 0x9a948a, 0.9, 0.45, i); wall(G, A, B, a[2], b[2], -5, -5, 0.3, s); G.s('stoneS', 0xb9b3a7, 1.2, 0.5); cap(G, A, B, a[2] - 0.02, b[2] - 0.02, 0.62, 0.1); if (k + 2 < L.length) { cyl(G, B[0], B[1], b[2] - 0.02, b[2] + 0.08, 0.31, 0.31, 14, 't'); G.s('stone', 0x9a948a, 0.9, 0.45, i); cyl(G, B[0], B[1], -5, b[2], 0.151, 0.151, 10, ''); }
      const F = frame(A, B); for (; nb < s + l; nb += 9) { const u = nb - s, q = F.p(u, 0, 0), y = a[2] + (b[2] - a[2]) * u / l + 0.08; N.s('dark', 0x24282a); cyl(N, q[0], q[2], y, y + 0.34, 0.11, 0.09, 10); cyl(N, q[0], q[2], y + 0.34, y + 0.44, 0.16, 0.14, 10, 't'); this.circ.push([q[0], q[2], 0.14, y - 1, 1.5]); } s += l; } });
    // стены с карты: у самой дороги не ставятся (там свой бортик), иначе заходят на проезжую часть
    const RP = this.ed.roads.CH.filter(c => c.t === 'pfr' || c.t === 'pfl').flatMap(c => c.p.map(q => [q.x, q.z, RT[c.t].hwO + 1.9])), onR = (x, z) => RP.some(q => Math.abs(q[0] - x) < q[2] && Math.abs(q[1] - z) < q[2] && Math.hypot(q[0] - x, q[1] - z) < q[2]);
    const WL = this.p.walls.flatMap(([par, L]) => { const out = []; let run = []; const end = () => { if (run.length > 1) out.push([par, run]); run = []; }; for (let k = 0; k + 1 < L.length; k++) { const a = L[k], b = L[k + 1], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)), at = t => a.map((v, j) => v + (b[j] - v) * t); let clear = true; for (let i = 0; i <= m; i++) if (onR(...at(i / m))) { clear = false; break; } if (clear) { if (!run.length) run.push(a); run.push(b); continue; } for (let i = 0; i <= m; i++) { const q = at(i / m); if (onR(q[0], q[1])) end(); else if (i || !run.length) run.push(q); } } end(); return out; });
    WL.forEach(([par, L], i) => { const p = this.part('w' + (i / 3 | 0)), G = p.core; let s = 0; for (let k = 0; k + 1 < L.length; k++) { const a = L[k], b = L[k + 1], h = par ? 0.85 : 0.12, A = [a[0], a[1]], B = [b[0], b[1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 0.05) continue; G.s('stone', 0xa59c8b, 0.55, 0.3, i); wall(G, A, B, a[2] + h, b[2] + h, a[3] - 0.8, b[3] - 0.8, 0.36, s); G.s('stoneS', 0xb5ab99, 1, 0.5); cap(G, A, B, a[2] + h, b[2] + h, 0.46, 0.09); if (par) this.strip(A, B, 0.6); s += l; } });
    // дорога над обрывом: каменный бортик там, где склон уходит вниз
    const R = this.ed.roads, T = this.ed.ter, gl = p => { const p2 = this.part(p); p2.r = 260; return p2; }; R.CH.forEach((c, ci) => { if (c.t !== 'pfr' && c.t !== 'pfl') return; const P = c.p, w = RT[c.t].hwO, n = P.length; for (const sd of [1, -1]) { let run = [], len = 0; const end = () => { if (run.length > 3) { const G = gl('r' + ci + (run[0][0] / 90 | 0)).core; for (let i = 0; i + 1 < run.length; i++) { const a = run[i], b = run[i + 1], A = [a[0], a[2]], B = [b[0], b[2]]; if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.05) continue; G.s('stone', 0xaaa192, 0.5, 0.28, ci); wall(G, A, B, a[1] + 0.55, b[1] + 0.55, a[1] - 1.6, b[1] - 1.6, 0.34, 0); G.s('stoneS', 0xbab09d, 1, 0.5); cap(G, A, B, a[1] + 0.55, b[1] + 0.55, 0.42, 0.08); if (run.md === 2) this.strip(A, B, 0.55); } } run = []; }; let last = -9;
      for (let i = 0; i < n; i++) { const q = P[i]; if (q.s - last < 2.6 && i < n - 1) continue; last = q.s; const nx = -q.dz * sd, nz = q.dx * sd, x = q.x + nx * (w + 0.45), z = q.z + nz * (w + 0.45), at = d => [q.x + nx * d, q.z + nz * d], drop = Math.max(...[7, 10].map(d => q.y - T.h(...at(w + d)))), low = this.cls(x, z) || this.cls(...at(w + 1.5)), busy = q.br || q.s < 7 || c.t && P[n - 1].s - q.s < 7 || [...R.nodes.values()].some(m => Math.abs(m.x - x) < 11 && Math.abs(m.z - z) < 11 && (m.cr?.length || 0) > 0); const m = busy || R.CH.some(o => o !== c && (o.t === 'pfr' || o.t === 'pfl') && o.p.some(e => Math.abs(e.x - x) < 5 && Math.hypot(e.x - x, e.z - z) < RT[o.t].hwO + 0.7)) || drop <= 1.1 && !low ? 0 : low ? 1 : 2; if (run.md && run.md !== m) end(); if (m && !(this.cls(x, z) === 8)) { run.md = m; run.push([x, q.y - (m === 1 ? 0.5 : 0), z]); } else end(); } end(); void len; } });
    this.edges(wall, cap);
  }
  // край мощения над склоном — парапет, под склоном — подпорная стена
  edges(wall, cap) {
    const T = this.ed.ter, C = [...this.ed.roads.CH].filter(c => c.t === 'pfr' || c.t === 'pfl').flatMap(c => c.p), Q0 = this.p.quay.flat(), road = (x, z) => C.some(q => Math.abs(q.x - x) < 5 && Math.abs(q.z - z) < 5), quay = (x, z) => { for (const L of this.p.quay) for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 1.4) return true; } return false; }; void Q0; let n = 0;
    for (const [, R] of this.pave) for (const L of R) { let run = [], md = 0; const end = () => { if (run.length > 1) { const p = this.part('e' + (n++ >> 3)), G = p.core; p.r = 230; for (let i = 0; i + 1 < run.length; i++) { const [a, ya, ta, ba] = run[i], [b, yb, tb, bb] = run[i + 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) continue; G.s('stone', 0xa69d8c, 0.5, 0.28, n); wall(G, a, b, ta, tb, ba, bb, 0.36, 0); G.s('stoneS', 0xb8ae9b, 1, 0.5); cap(G, a, b, ta, tb, 0.44, 0.08); if (run.md < 3) this.strip(a, b, 0.55); void ya; void yb; } } run = []; md = 0; };
      for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 2.4)); if (l < 0.02) continue; for (let k = 0; k < m; k++) { const x = a[0] + (b[0] - a[0]) * (k + 0.5) / m, z = a[1] + (b[1] - a[1]) * (k + 0.5) / m; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (this.cls(x + nx * 0.8, z + nz * 0.8) === 3) { nx = -nx; nz = -nz; } const o = d => [x + nx * d, z + nz * d], y = this.sg(x, z), g = T.h(...o(5)), t = this.cls(...o(0.7)) || this.cls(...o(1.6)) || quay(x, z) ? 0 : this.cls(...o(3.2)) || road(x, z) ? 3 : g < y - 1 && g > -8 ? 1 : g > y + 0.7 ? 2 : 3; if (t !== md) end(); if (t) { md = t; const e = (f, w) => { const px = a[0] + (b[0] - a[0]) * f, pz = a[1] + (b[1] - a[1]) * f, py = this.sg(px, pz), h = t === 3 ? py + 0.02 : t === 1 ? py + 0.82 : py + clamp(w - py + 0.25, 0.5, 5); return [[px, pz], py, h, Math.min(py, g) - 2]; }; if (!run.length) { run.md = t; run.push(e(k / m, g)); } run.push(e((k + 1) / m, g)); } } } end(); }
  }
  // свет вывесок и фонарей ночью; в прозрачности — высота земли (шаг полметра): стены на склоне светятся у своего основания
  lightMap() {
    const w = LW, c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, col, k] of this.lights) { const u = (x - LX) / LS * w, v = (z - LZ) / LS * w, R = r / LS * w, q = g.createRadialGradient(u, v, 0, u, v, R); for (const [s, a] of [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.1], [1, 0]]) q.addColorStop(s, `rgba(${col},${(a * k).toFixed(3)})`); g.fillStyle = q; g.fillRect(u - R, v - R, R * 2, R * 2); }
    const a = g.getImageData(0, 0, w, w).data, o = new Uint8Array(a.length), T = this.ed.ter; for (let i = 0; i < 256; i++) { const l = i / 255; this.sq ||= []; this.sq[i] = 255 * l / (1 + 0.35 * l * l); } for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; for (let q = 0; q < 3; q++) o[k + q] = this.sq[a[k + q]]; } const st = 4; for (let j = 0; j < w; j += st) for (let i = 0; i < w; i += st) { const x = LX + (i + 2) / w * LS, z = LZ + (j + 2) / w * LS, y = clamp(Math.round((this.y(x, z) ?? Math.max(0, T.h(x, z))) * 2), 0, 255); for (let b = 0; b < st; b++) for (let e = 0; e < st; e++) o[((j + b) * w + i + e) * 4 + 3] = y; }
    const t = new THREE.DataTexture(o, w, w); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.L.uLM.value = t; this.lmT = t;
  }
  async build(step) {
    this.ed.ter.U.uFor.value = 1; this.ed.ter.WU.uHar.value.set(-1430, 470, 430);   // лесная подстилка на склонах и тихая вода в гавани
    this.fm = facMat(false, this.L); this.cm = facMat(true, this.L); this.gl = glsMat(); this.gm = gndMat(this.L); this.mats = [this.fm, this.cm, this.gl, this.gm]; const go = async () => { this.flush(); await step('Строю Портофино…'); };
    await kitLoad(); this.kit = new PfKit(this); this.beds = new Beds(this, this.D.beds.P, District.X, { LM: this.L, y0: 1e4 }); this.ground(); await go(); this.walls(); await go(); for (const f of houses(this)) await go(); church(this); sangio(this); castle(this); await go(); life(this); await go(); this.beds.finish(); this.group.add(this.beds.group); this.kitG = this.kit.build();  this.flush(); this.pack();
    this.ledM = this.mesh(this.led, this.fm, false); if (this.signs.G.m) this.mesh(this.signs.G, this.fm, false); for (const G of this.signs.C.values()) this.nearMesh(G, this.fm, 170, false); const sg = this.signs.build(); if (sg) this.group.add(sg); this.lightMap(); this.rest(); this.nearG.add(this.kitG); this.kitG.updateMatrixWorld(true); this.D.group.add(this.group); this.group.updateMatrixWorld(true);
  }
  set D(d) { this._d = d; } get D() { return this._d || this.ed.tc; }
  refresh(E, cam, w, night, t) {
    const c = cam.position, far = this.gap(c) > SLEEP; if (far !== this.far) { this.far = far; this.nearG.visible = !far; if (this.beds) { this.beds.L0.m.visible = this.beds.L1.m.visible = false; this.beds.x = 1e9; } this.ey = null; }
    if (this.ledM) this.ledM.visible = night > 0.03;
    if (!this.ey || Math.hypot(c.x - this.ey.x, c.y - this.ey.y, c.z - this.ey.z) > (far ? 40 : 3) || !far && turned(w, this.ew)) { this.ey = { x: c.x, y: c.y, z: c.z }; this.ew = w; if (!far) { this.sift(c, w); this.kit?.sift(c, w); } this.thinOut(c); for (const [m, b, r] of far ? this.nearF : this.near) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), d2 = dx * dx + dy * dy + dz * dz, q = m.visible ? r * 1.06 : r; m.visible = d2 < q * q; } }
    if (!far) this.beds?.refresh(cam, w, seen, turned); if (!far) for (const f of this.tickers) f(t, night, E);
  }
  dispose() { this.ed.ter.U.uFor.value = 0; this.ed.ter.WU.uHar.value.z = 0; this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of this.mats || []) m.dispose(); this.signs.dispose(); this.beds?.dispose(); this.kit?.dispose(); this.lmT?.dispose(); this.near = []; }
}
for (const k of ['mesh', 'nearMesh', 'part', 'flush', 'many', 'hide1', 'sift', 'pack', 'gap', 'rest', 'thinOut']) Pf.prototype[k] = District.prototype[k];
export { bar, box, frAt, inside, tube };
