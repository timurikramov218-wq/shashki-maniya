// Ташкент-Сити — район целиком: земля (газоны, плитка, дорожки, стоянки), озеро, дома, свет ночью, столкновения.
// Данные — maps/tashkent.json (контуры из OpenStreetMap, см. tools/tashkent/gen.py), фасады и детали — свои.
import { decoded, slimmed, touch, warm } from '../mem.js';
import * as THREE from 'three';
import { H0, Geo, Part, clamp, clean, cen, area, path, inside, off } from './kit.js';
import { facMat, glsMat, gndMat, watMat, NT, TM, LM } from './mat.js';
import { TEX, PHOTO } from '../textures.js';
import { fogHook } from '../sky.js';
import { buildAll } from './build.js';
import { Pole, unlit } from '../me/poles.js';
import { Loose } from './loose.js';
import { Signs } from './sign.js';
import { Beds, plant } from './beds.js';
import { streetPlant } from './street.js';
import { Flora, loadFlora } from './flora.js';
import { prefetchModel, loadModels, MODELS } from '../cars.js';
import { WIND } from '../road.js';
import { Tufts } from '../grass.js';
import { Crowd } from './people.js';
import { LQ, seen, shut, turned, turn, PACE, caster, uncast, part as upd } from '../me/lod.js';
import { dist, mouths, joinKey } from './join.js';
import { Occl } from '../me/occl.js';
import OCC from './occdata.js';

const Q = 0.5, X0 = -780, Z0 = -615, NX = 2690, NZ = 2470, TILE = 150;
const CL = { grass: 1, flower: 2, pave: 3, asph: 4, cyc: 5, play: 6, court: 7, bld: 8, lake: 9, pool: 10, deck: 11 }, LIFT = [0, 0.17, 0.2, 0.12, 0.07, 0.12, 0.12, 0.12, 0.12, -6, -0.1, 0.36], KIND = { grass: 0, flower: 1, asph: 3, cyc: 4, play: 5, court: 6 };
export const LV = Object.fromEntries(Object.keys(CL).map(k => [k, H0 + LIFT[CL[k]]]));   // высоты покрытий
export const dec = (r, k = 100) => { const o = []; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; o.push([x / k, z / k]); } return o; };

// грани по толщине: сначала крупные, в конце — тонкие; T[k] — сколько индексов у граней не тоньше THIN[k − 1] (T[THIN.length] — все)
const THIN = [0.4, 0.2, 0.12, 0.08, 0.05, 0.035, 0.02], FARD = 36, SHT = 5;   // SHT: в тень — грани от 5 см
const SLEEP = 480;   // дальше этого от края района ближние вещи и люди не нужны, м
function thinSort(g) {
  if (g.userData.T) return g.userData.T; const I = g.index.array, P = g.attributes.position.array, n = I.length / 3, C = new Uint8Array(n), N = new Array(THIN.length + 1).fill(0), e = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
  for (let i = 0; i < n; i++) { const a = I[i * 3], b = I[i * 3 + 1], c = I[i * 3 + 2], x = e(a, b), y = e(b, c), z = e(c, a), s = (x + y + z) / 2, h = 2 * Math.sqrt(Math.max(0, s * (s - x) * (s - y) * (s - z))) / Math.max(x, y, z, 1e-6); let k = 0; while (k < THIN.length && h < THIN[k]) k++; C[i] = k; N[k]++; }
  const O = [0]; for (let k = 1; k <= THIN.length; k++) O[k] = O[k - 1] + N[k - 1]; const T = N.map((v, k) => (O[k] + v) * 3), J = new I.constructor(I.length); for (let i = 0; i < n; i++) { const o = O[C[i]]++ * 3; J[o] = I[i * 3]; J[o + 1] = I[i * 3 + 1]; J[o + 2] = I[i * 3 + 2]; } g.index.array.set(J); g.index.needsUpdate = true; return g.userData.T = T;
}
// в карту теней — без тонких граней
const lean = (m, T) => { const g = m.geometry; m.userData.n = T[THIN.length]; m.onBeforeShadow = () => g.setDrawRange(0, T[SHT - 1] || T[THIN.length]); m.onAfterShadow = () => g.setDrawRange(0, m.userData.n); };

// пятна света на картинке; где они сходятся, светлая стена не должна выгорать добела: яркие места прижимаю, слабый свет не меняется
function spots(g, L, w, h, W, D) { for (const [x, z, r, col, k] of L) { const u = (x - X0) / W * w, v = (z - Z0) / D * h, R = r / W * w, q = g.createRadialGradient(u, v, 0, u, v, R); for (const [s, a] of [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.1], [1, 0]]) q.addColorStop(s, `rgba(${col},${(a * k).toFixed(3)})`); g.fillStyle = q; g.fillRect(u - R, v - R, R * 2, R * 2); } }
function squash(g, w, h) { const im = g.getImageData(0, 0, w, h), a = im.data, T = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, q = l / (1 + 0.95 * l * l + 0.25 * l); T[i] = 255 * (q <= 0.0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - 0.055); } for (let i = 0; i < a.length; i += 4) { a[i] = T[a[i]]; a[i + 1] = T[a[i + 1]]; a[i + 2] = T[a[i + 2]]; } g.putImageData(im, 0, 0); }
export class District {
  static X = { fogHook, PHOTO, TEX, prefetchModel, WIND, seen, shut, turned, caster, uncast, upd, Tufts };
  constructor(ed, d) {
    this.ed = ed; this.d = this.d0 = d; this.group = new THREE.Group(); this.near = []; this.K = new Uint8Array(NX * NZ); this.S = new Uint8Array(NX * NZ); this.lights = []; this.circ = []; this.fl = []; this.sets = []; this.thin = []; this.med = []; this.pl = []; this.inst = []; this.tickers = []; this.grow = []; this.signs = new Signs(); this.led = new Geo(512);
    const G = d.ground, F = (R, v, A = this.K) => this.fill(R.map(r => dec(r)), v, A);
    for (const k of ['pave', 'grass', 'flower', 'asph', 'cyc', 'play', 'court']) for (const q of G[k]) F(k === 'pave' ? q.slice(1) : q, CL[k]);
    this.B = new Map(); this.P = new Map(); const ring = r => clean(dec(r).reverse(), 1, 0.06);
    for (const [src, dst] of [[d.b, this.B], [d.part, this.P]]) for (const id in src) { const [R, t] = src[id], b = { id: +id, R: ring(R[0]), H: R.slice(1).map(ring), t, raw: R }; if (area(b.R) < 0) b.R.reverse(); b.c = cen(b.R); dst.set(+id, b); if (dst === this.B || t.solo) { if (t.b !== 'roof') { F(R, CL.bld); F(R, 1, this.S); } } }
    this.lake = dec(d.lake[0]).reverse(); F(d.lake, CL.lake); for (const p of d.pool) F(p, CL.pool);
    { const n = this.mw = 1375, m = 1240, A = this.M = new Uint8Array(n * m); for (const S of this.rings = d.ring2 ? [d.ring, d.ring2] : [d.ring]) for (let j = 0; j < m; j++) { const z = Z0 - 5 + j + 0.5, X = []; for (let i = 0, q = S[S.length - 1]; i < S.length; q = S[i++]) { const p = S[i]; if (p[1] > z !== q[1] > z) X.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) A.fill(1, j * n + Math.max(0, Math.ceil(X[i] - X0 + 14.5)), j * n + Math.min(n, Math.floor(X[i + 1] - X0 + 14.5) + 1)); } }
    this.dk = new Map(); this.decks = d.bridge.map(b => this.deck(b)); this.extra = [];
    ed.ter.over = this;
  }
  // мост: по линии — с лёгкой аркой, по контуру — ровный настил. Клетки помнят свою высоту
  deck([id, rg, line, w]) {
    const set = (x, z, y) => { const i = Math.floor((x - X0) / Q), j = Math.floor((z - Z0) / Q), k = j * NX + i; this.K[k] = CL.deck; this.dk.set(k, y); };
    if (rg) { let R = (typeof rg[0][0] === 'number' ? rg : dec(rg[0])).map(p => p.slice()); if (Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) < 0.05) R.pop(); if (area(R) < 0) R.reverse(); const y0 = H0 + 0.17, B = R.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]); for (let x = B[0]; x < B[2]; x += 0.25) for (let z = B[1]; z < B[3]; z += 0.25) if (inside(R, x, z)) set(x, z, y0); const O = m => off(R, m); return { id, R, y0, near: (x, z, m = 0) => inside(m ? O(m) : R, x, z) }; }
    const P = line.map(p => p.slice()), n = P.length, ext = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / l * 1.3, a[1] + (a[1] - b[1]) / l * 1.3]; }; P.unshift(ext(P[0], P[1])); P.push(ext(P[n], P[n - 1])); const W = path(P, 1.6, false), A = Math.min(1.15, W.L * 0.014), h = s => H0 + 0.15 + A * Math.sin(Math.PI * clamp((s - 1.3) / (W.L - 2.6), 0, 1));
    for (let i = 0; i + 1 < W.m; i++) { const a = W.P[i], b = W.P[i + 1], k = Math.ceil((W.S[i + 1] - W.S[i]) / 0.2); for (let j = 0; j < k; j++) { const f = j / k, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, nx = W.N[i][0] + (W.N[i + 1][0] - W.N[i][0]) * f, nz = W.N[i][1] + (W.N[i + 1][1] - W.N[i][1]) * f, y = h(W.S[i] + (W.S[i + 1] - W.S[i]) * f); for (let e = -w / 2; e <= w / 2 + 0.01; e += 0.2) set(x + nx * e, z + nz * e, y); } }
    const near = (x, z, m = 0) => { for (let i = 0; i + 1 < W.m; i++) { const a = W.P[i], b = W.P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < w / 2 + m) return true; } return false; }; return { id, W, w, h, near };
  }
  // контур с дырами → клетки (правило чёт-нечет)
  fill(R, v, A = this.K) {
    let a = 1e9, b = -1e9; for (const r of R) for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } const j0 = Math.max(0, Math.floor((a - Z0) / Q)), j1 = Math.min(NZ - 1, Math.ceil((b - Z0) / Q)), X = [];
    for (let j = j0; j <= j1; j++) { const z = Z0 + (j + 0.5) * Q; X.length = 0; for (const r of R) for (let i = 0, n = r.length, q = r[n - 1]; i < n; q = r[i++]) { const p = r[i]; if (p[1] > z !== q[1] > z) X.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } if (X.length < 2) continue; X.sort((m, n) => m - n); for (let i = 0; i + 1 < X.length; i += 2) { const i0 = Math.max(0, Math.ceil((X[i] - X0) / Q - 0.5)), i1 = Math.min(NX - 1, Math.floor((X[i + 1] - X0) / Q - 0.5)); if (i1 >= i0) A.fill(v, j * NX + i0, j * NX + i1 + 1); } }
  }
  // соседние районы — Портофино, Дубай, Амирсой: у каждого своя часть карты (hit) и свои покрытия
  subs = []; get pf() { return this.subs.find(s => s.id === 'pf'); }
  sub(x, z) { for (const s of this.subs) if (s.hit(x, z)) return s; return null; }
  cls(x, z) { const s = this.sub(x, z); if (s) return s.cls(x, z); const i = Math.floor((x - X0) / Q), j = Math.floor((z - Z0) / Q); return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : this.K[j * NX + i]; }
  y(x, z) { const s = this.sub(x, z); if (s) return s.y(x, z); const c = this.cls(x, z); return c === 11 ? this.dk.get(Math.floor((z - Z0) / Q) * NX + Math.floor((x - X0) / Q)) ?? H0 + 0.17 : c ? H0 + LIFT[c] : undefined; }
  // внутри внешнего края кольцевых улиц (клетка 1 м)
  has(x, z) { const s = this.sub(x, z); return s ? s.cls(x, z) > 0 : this.has0(x, z); }
  has0(x, z) { const i = Math.floor(x - X0 + 15), j = Math.floor(z - Z0 + 5); return i >= 0 && j >= 0 && i < this.mw && j < 1240 && this.M[j * this.mw + i] === 1; }
  // настил поверх газона: клетки помнят высоту, трава под ним не растёт
  pave(R, y) { const B = R.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]); for (let x = B[0]; x < B[2]; x += 0.25) for (let z = B[1]; z < B[3]; z += 0.25) if (inside(R, x, z)) { const k = Math.floor((z - Z0) / Q) * NX + Math.floor((x - X0) / Q); this.K[k] = CL.deck; this.dk.set(k, y); } }
  hard(x, z) { const c = this.cls(x, z); return c > 2 && c !== 9; }
  sunk(x, z) { const s = this.sub(x, z); return s ? s.sunk(x, z) : this.cls(x, z) > 0; }
  // твёрдое: стены домов — общая сетка, столбики и деревянная мелочь — круги
  solid(R, v = 1) { this.fill(R, v, this.S); }
  cap(i, j) { for (const s of this.subs) { const v = s.cap?.(i, j); if (v !== undefined) return v; } return undefined; }
  solids(put, circ) { for (const s of this.subs) s.solids(put, circ); put({ x: 0, z: 0, F: { G: this.S, q: Q, nx: NX, nz: NZ, x0: X0, z0: Z0, r: 900, h: 200 }, s: 1, c: 1, n: 0, y0: H0 - 2, y1: H0 + 60 }, 900); for (const [x, z, r, y, h, p] of this.circ) circ(x, z, r, y, h, p); for (const [x, z, r, w, d, h, p] of this.boxes || []) put({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(r), n: Math.sin(r), y0: H0 - 1, y1: H0 + h }, Math.hypot(w, d) / 2, p); }
  start = [-70, 214, 1, 0.08];
  light(x, z, r = 9, c = '255,214,150', k = 0.5) { this.lights.push([x, z, r, c, k]); }

  // ---------- земля ----------
  tileOf(R, k = 1) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of R) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return clamp(Math.floor(((a + b) / 2 + 900) / (TILE * k)), 0, 9) * 8 + clamp(Math.floor(((c + d) / 2 + 600) / (TILE * k)), 0, 7); }
  groundMeshes() {
    const T = new Map(), N = new Map(), buf = (M, k) => { let b = M.get(k); if (!b) M.set(k, b = new Geo(1024)); return b; }, G = this.d.ground, V = p => new THREE.Vector2(p[0], p[1]);
    for (const k in G) for (const q of G[k]) { const pv = k === 'pave', R = (pv ? q.slice(1) : q).map(r => dec(r)), b = buf(T, this.tileOf(R[0], 2)), y = LV[k]; b.k = [pv ? 2 : KIND[k], pv ? q[0] : Math.abs(Math.round(R[0][0][0])) % 7, 0, 0]; let F; try { F = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))); } catch (e) { continue; } const A = R.flat(), i0 = b.n; for (const p of A) b.v(p[0], y, p[1], 0, 1, 0, 0, 0); for (const [i, j, m] of F) { const a = A[i], c = A[j], e = A[m], s = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]); s < 0 ? b.t(i0 + i, i0 + j, i0 + m) : b.t(i0 + i, i0 + m, i0 + j); } }
    // пол под домами: видно в нишах первых этажей и под навесами
    for (const o of this.B.values()) { if (o.t.b === 'roof') continue; const b = buf(T, this.tileOf(o.R, 2)), i0 = b.n; b.k = [2, 3, 0, 0]; let F; const A = [o.R, ...o.H].flat(); try { F = THREE.ShapeUtils.triangulateShape(o.R.map(V), o.H.map(h => h.map(V))); } catch (e) { continue; } for (const p of A) b.v(p[0], H0 + 0.112, p[1], 0, 1, 0, 0, 0); for (const [i, j, m] of F) { const a = A[i], c = A[j], e = A[m], s = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]); s < 0 ? b.t(i0 + i, i0 + j, i0 + m) : b.t(i0 + i, i0 + m, i0 + j); } }
    // бордюры: узкая полоска с двумя боками
    for (const [kind, top, w] of [['g', H0 + 0.215, 0.06], ['a', H0 + 0.15, 0.07]]) for (const l of this.d.curbs[kind]) {
      const cl = l[0], P = dec(l.slice(1)); if (P.length < 2) continue; const b = buf(N, this.tileOf(P)), n = P.length, S = cl ? n : n - 1; b.k = [7, 0, 0, 0];
      // на плавном изломе бока сходятся на биссектрисе, на острой шпильке у каждого отрезка свой край — иначе полоска перекручивалась
      const dir = i => { const p = P[i], q = P[(i + 1) % n], x = q[0] - p[0], z = q[1] - p[1], m = Math.hypot(x, z) || 1; return [x / m, z / m]; }, mix = (d, e) => { if (!e || d[0] * e[0] + d[1] * e[1] < 0.1) return d; const x = d[0] + e[0], z = d[1] + e[1], m = Math.hypot(x, z); return [x / m, z / m]; };
      for (let i = 0; i < S; i++) { const d = dir(i), e0 = mix(d, i || cl ? dir((i + n - 1) % n) : null), e1 = mix(d, i + 1 < S || cl ? dir((i + 1) % n) : null), k = (v, e) => [v[0] - e[1] * w, v[1] + e[0] * w, v[0] + e[1] * w, v[1] - e[0] * w], p = k(P[i], e0), q = k(P[(i + 1) % n], e1), y0 = H0 + 0.02; b.q([p[0], top, p[1]], [q[0], top, q[1]], [q[2], top, q[3]], [p[2], top, p[3]], [0, 1, 0], 0, 0, 1, 1); b.q([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], top, q[1]], [p[0], top, p[1]], [-d[1], 0, d[0]], 0, 0, 1, 1); b.q([q[2], y0, q[3]], [p[2], y0, p[3]], [p[2], top, p[3]], [q[2], top, q[3]], [d[1], 0, -d[0]], 0, 0, 1, 1); }
    }
    // разметка стоянок
    const y = LV.asph + 0.012; for (const [x, z, r, per] of this.d.marks) { const b = buf(N, this.tileOf([[x, z]])), s = Math.sin(r), c = Math.cos(r); b.k = [8, 0, 0, 0]; const ln = (u, v, a, e) => { const P = (m, n) => [x + s * n + c * m, y, z + c * n - s * m]; b.q(P(u - a, v - e), P(u - a, v + e), P(u + a, v + e), P(u + a, v - e), [0, 1, 0], 0, 0, 1, 1); }; if (per) { ln(-1.3, 0, 0.05, 2.4); ln(1.3, 0, 0.05, 2.4); } else { ln(-1.05, 0, 0.05, 3.2); ln(0, 3.2, 1.05, 0.05); ln(0, -3.2, 1.05, 0.05); } }
    const m = this.gm = gndMat(); for (const b of T.values()) { const q = this.mesh(b, m, false); if (q) q.renderOrder = 1; } for (const b of N.values()) this.nearMesh(b, m, 170, false);
  }
  water() {
    const c = this.ed.ter.water.material.normalMap, m = this.wm = watMat(c), V = p => new THREE.Vector2(p[0], p[1]), P = [], N = [], W = [], I = [], add = (R, y, w) => { const F = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))), A = R.flat(), i0 = P.length / 3; A.forEach((p, i) => { P.push(p[0], y, p[1]); N.push(0, 1, 0); W.push(w(i, p), 0); }); for (const [a, b, e] of F) { const s = (A[b][0] - A[a][0]) * (A[e][1] - A[a][1]) - (A[b][1] - A[a][1]) * (A[e][0] - A[a][0]); s < 0 ? I.push(i0 + a, i0 + b, i0 + e) : I.push(i0 + a, i0 + e, i0 + b); } };
    const L = this.d.lake.map(r => dec(r)), In = (this.d.lakeIn || []).map(p => p.map(r => dec(r))), y = this.lakeY = H0 - 0.42, n = L.flat().length; add([...L, ...In.map(p => p[0])], y, i => i < n ? 0 : 6); for (const p of In) add(p, y, () => 6);
    for (const p of this.d.pool) add(p.map(r => dec(r)), H0 + 0.02, () => 0.8);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); const q = new THREE.Mesh(g, m); q.receiveShadow = true; q.matrixAutoUpdate = false; this.group.add(q);
  }
  // свет фонарей и витрин на земле и цоколях ночью: одна картинка на весь район
  lightMap() {
    const w = 1220, h = 1116, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), W = NX * Q, D = NZ * Q; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    spots(g, this.lights, w, h, W, D); squash(g, w, h);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; LM.uLM.value = t; LM.uLMr.value.set(X0, Z0, 1 / W, 1 / D); this.lmT = t;
  }

  // ---------- сборка ----------
  mesh(G, m, shadow = true) { const g = G.geo ? G.geo() : G; if (!g) return null; const q = new THREE.Mesh(g, m); q.castShadow = shadow; q.receiveShadow = true; q.matrixAutoUpdate = false; this.group.add(q); return q; }
  nearMesh(G, m, r, shadow = true) { const q = this.mesh(G, m, shadow); if (q) { q.visible = false; this.near.push([q, q.geometry.boundingBox, r]); } return q; }
  part(name) { const p = new Part(name); (this.parts ||= []).push(p); return p; }
  flush(r = 230) { for (const p of this.parts || []) { const c = this.mesh(p.core, this.fm), n = this.nearMesh(p.near, this.fm, p.r || r), k = this.nearMesh(p.cut, this.cm, p.r || r, false), g = this.nearMesh(p.glass, this.gl, p.rg || 420, false); if (g) g.renderOrder = 1; if (p.keep) for (const o of [c, n]) if (o) o.geometry.userData.keep = 1; for (const [o, t, q] of [[c, 'c', 0], [n, 'n', p.r || r], [k, 'k', p.r || r], [g, 'g', p.rg || 420]]) if (o) { o.name = p.name; if (!p.solo) this.fl.push([o, t, q]); } } this.parts = []; }
  // много одинаковых предметов: у каждого вида один список — кто в кадре и ближе r; тень — отдельным списком, только рядом. L — [x, y, z, поворот, масштаб]
  many(geo, m, L, r = 220, shadow = true) {
    const g = geo.geo ? geo.geo() : geo, n = L.length; if (!g || !n) return; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3(), A = new Float32Array(n * 16); L.forEach((o, i) => M.compose(V.set(o[0], o[1], o[2]), q.setFromAxisAngle(Y, o[3] || 0), S.setScalar(o[4] || 1)).toArray(A, i * 16)); if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere;
    const im = (q = g) => { const I = new THREE.InstancedMesh(q, m, n); I.count = 0; I.visible = false; I.frustumCulled = false; I.matrixAutoUpdate = false; I.receiveShadow = true; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(I); return I; }, I = im(), C = shadow ? caster(im()) : null; let F = null; if (g.attributes.aK && g.index) { const T = thinSort(g); if (C) lean(C, T); const e = T[THIN.length], f = T[THIN.length - 1]; if (f > 30 && f < e * 0.8 && e * n > 6e4 && r > FARD) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.setDrawRange(0, f); q.boundingSphere = b; F = im(q); } } const s = { I, C, F, A, n, r, R: (b.radius + Math.hypot(b.center.x, b.center.z)) * 1.2, T: Math.max(0, b.center.y + b.radius) * 1.2, g, m }; this.sets.push(s); return s;
  }
  // предмет, который можно сбить (loose.js): c — его препятствие из circ или boxes
  loose(c, o) { const n = o.box ? 6 : 5; while (c.length < n) c.push(undefined); c[n] = new Loose(this, o); return c; }
  // один предмет из списка убрать с места или вернуть
  hide1(s, i, h) { const o = i * 16 + 13; if (h) { s.Y ||= new Map(); if (!s.Y.has(i)) { s.Y.set(i, s.A[o]); s.A[o] = -9999; } } else if (s.Y?.has(i)) { s.A[o] = s.Y.get(i); s.Y.delete(i); } this.ey = null; }
  // столбы списком: их можно сбить машиной. k — вид (poles.js), L — как в many; столб-препятствие берётся из circ или ставится новый
  poles(k, geo, L, r, shadow = true, rad = 0.12) {
    if (!L.length) return null; const s = this.many(geo, this.fm, L, r, shadow); if (!s) return null; const M = new Map(), key = (x, z) => Math.round(x * 20) + '|' + Math.round(z * 20); for (const c of this.circ) M.set(key(c[0], c[1]), c);
    L.forEach(([x, y, z, a], i) => { const p = new Pole(k, x, y, z, a || 0, () => [[unlit(s.g), s.m]], h => this.hide1(s, i, h), on => this.lightCut(x, z, on)), c = M.get(key(x, z)); if (c) c[5] = p; else this.circ.push([x, z, rad, H0 - 1, 4, p]); }); return s;
  }
  // огонь в этой точке погас или загорелся: пятно на карте света перерисовывается
  lightCut(x, z, on) {
    const t = this.lmT; if (!t) return; const c = t.image, w = c.width, h = c.height, W = NX * Q, D = NZ * Q; let R = 0; for (const l of this.lights) if (Math.hypot(l[0] - x, l[1] - z) < 0.45) { l.off = !on; R = Math.max(R, l[2]); } if (!R) return;
    const px = r => r / W * w, u0 = Math.max(0, Math.floor(px(x - R - X0))), v0 = Math.max(0, Math.floor((z - R - Z0) / D * h)), n = Math.min(w - u0, Math.ceil(px(R * 2)) + 2), m = Math.min(h - v0, Math.ceil(R * 2 / D * h) + 2), q = document.createElement('canvas'); if (n < 1 || m < 1) return; q.width = n; q.height = m; const g = q.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, m); g.globalCompositeOperation = 'lighter'; g.translate(-u0, -v0); spots(g, this.lights.filter(l => !l.off && Math.abs(l[0] - x) < R + l[2] && Math.abs(l[1] - z) < R + l[2]), w, h, W, D); squash(g, n, m); c.getContext('2d').drawImage(q, u0, v0); t.needsUpdate = true;
  }
  // дома и всё, что на них: сетка целиком за другими домами — в кадр не идёт (occl.js), тень от неё остаётся
  shutter(w, far) {
    const oc = this.oc, L = this.ocM ||= [...this.near.map(e => [e[0], e[1]]), ...this.group.children.filter(m => m.isMesh && !m.isInstancedMesh && m !== this.ledM && m.material === this.fm && m.geometry.boundingBox && !this.near.some(e => e[0] === m)).map(m => [m, m.geometry.boundingBox])], k = far || !w?.zn || !oc.on ? null : w.zn, m = !!w?.m;
    if (k === this.ocK && m === this.ocR && (!m || Math.abs(w.dx - this.ocX) + Math.abs(w.dz - this.ocZ) < 0.1)) return; this.ocK = k; this.ocR = m; if (m) { this.ocX = w.dx; this.ocZ = w.dz; }
    for (const [o, b] of L) oc.hide(o, !!k && !(m && Math.max((b.min.x - w.x) * w.dx, (b.max.x - w.x) * w.dx) + Math.max((b.min.z - w.z) * w.dz, (b.max.z - w.z) * w.dz) < 40) && (o.geometry.userData.bb ? o.geometry.userData.bb.every(q => oc.box(q)) : oc.box(b)));
  }
  // списки заново, когда камера сдвинулась или повернулась
  sift(p, w) {
    for (const s of this.sets) { const { A, n, r, R, T, I, C, F } = s, M = I.instanceMatrix.array, K = C?.instanceMatrix.array, H = F?.instanceMatrix.array, r2 = r * r * LQ.k * LQ.k, s2 = (68 + R) ** 2, f2 = H ? (FARD + R) ** 2 : 1e12; let a = 0, c = 0, f = 0; for (let i = 0; i < n; i++) { const o = i * 16, x = A[o + 12], z = A[o + 14], d = (x - p.x) ** 2 + (z - p.z) ** 2 + (A[o + 13] - p.y) ** 2; if (d > r2 && d > s2) continue; if (K && d < s2) { for (let k = 0; k < 16; k++) K[c * 16 + k] = A[o + k]; c++; } if (d < r2 && (d < 64 || seen(w, x, z, R + 1.5) && !shut(w, x, z, R, A[o + 13] + T))) { if (d > f2) { for (let k = 0; k < 16; k++) H[f * 16 + k] = A[o + k]; f++; } else { for (let k = 0; k < 16; k++) M[a * 16 + k] = A[o + k]; a++; } } }
      I.count = a; I.visible = a > 0; if (a) upd(I.instanceMatrix, a * 16); if (F) { F.count = f; F.visible = f > 0; if (f) upd(F.instanceMatrix, f * 16); } if (C) { C.count = c; C.userData.on = c > 0; if (c) upd(C.instanceMatrix, c * 16); } }
  }
  // небольшие дома одного квартала — одной сеткой: меньше вызовов отрисовки, картинка та же
  pack() {
    const K = new Map(), C = 110, gone = new Set(); for (const e of this.fl) { const [m, kind, r] = e, b = m.geometry.boundingBox; const w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), n = m.geometry.index.count; if (w > (n < 9000 ? 190 : 100) || n > 30000) continue; const c = n < 3000 && w < 190 ? C * 2 : w > 72 ? C * 2 : C, k = kind + r + '|' + c + '|' + Math.floor((b.min.x + b.max.x) / 2 / c) + '|' + Math.floor((b.min.z + b.max.z) / 2 / c); let L = K.get(k); if (!L) K.set(k, L = []); L.push(e); }
    for (const L of K.values()) { if (L.length < 2) continue; const G = L.map(e => e[0].geometry), n = G.reduce((a, g) => a + g.attributes.position.count, 0), g = new THREE.BufferGeometry(), I = new (n > 65535 ? Uint32Array : Uint16Array)(G.reduce((a, q) => a + q.index.count, 0));
      for (const k in G[0].attributes) { const a = G[0].attributes[k], A = new a.array.constructor(n * a.itemSize); let o = 0; for (const q of G) { A.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(A, a.itemSize, a.normalized)); } let o = 0, v = 0; for (const q of G) { const J = q.index.array; for (let i = 0; i < J.length; i++) I[o++] = J[i] + v; v += q.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
      const [m0, kind, r] = L[0], m = this.mesh(g, m0.material, m0.castShadow); m.renderOrder = m0.renderOrder; m.name = L.map(e => e[0].name).join(' '); g.userData.bb = G.map(q => q.boundingBox); if (kind !== 'c') { m.visible = false; this.near.push([m, g.boundingBox, r]); } for (const e of L) { gone.add(e[0]); this.group.remove(e[0]); e[0].geometry.dispose(); } }
    this.near = this.near.filter(e => !gone.has(e[0])); this.fl = [];
    // тонкие грани (переплёты, поручни, рамки) — в конце списка: вдали, где они тоньше пикселя, и в тени они не рисуются
    for (const m of this.group.children) { const g = m.geometry; if (!m.isMesh || m.isInstancedMesh || !g?.attributes.aK || g.index.count < 1500 || m.material !== this.fm || !g.boundingBox || m.matrix.elements[12] || m.matrix.elements[14] || m.name === 'post') continue; const T = thinSort(g); lean(m, T); this.thin.push([m, g.boundingBox, T]); }
  }
  // деревья: высота места, где стоит ствол, — по покрытию под ним
  async green() {
    // на самом перекрёстке и на островках у переходов деревьев нет
    const J = []; for (const n of this.ed.roads.nodes.values()) if (n.cr?.length) J.push([n, n.cr.flatMap(c => c.q)]); const isl = (P, md, x, z) => { for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, s = ((x - a.x) * dx + (z - a.z) * dz) / l; if (s > -0.3 && s < l + 0.3 && Math.abs((z - a.z) * dx - (x - a.x) * dz) / l < md) return true; } return false; }, bad = (x, z) => J.some(([n, q]) => Math.hypot(n.x - x, n.z - z) < 45 && inside(q, x, z)) || this.medP.some(([P, md]) => isl(P, md, x, z));
    const [P] = await Promise.all([loadFlora(prefetchModel), loadModels([['flowers', 'models/flowers.glb']])]), T = this.d.trees, L = this.trees = []; for (let i = 0; i < T.length; i += 5) { const n = this.d.sp[T[i]], x = T[i + 1] / 10, z = T[i + 2] / 10, h = T[i + 4] / 100, t = P.J.trees[n]; if (!t || bad(x, z)) continue; L.push([n, x, (this.y(x, z) ?? H0) - 0.02, z, T[i + 3] / 100, h]); this.circ.push([x, z, 0.08 + 0.014 * h, H0 - 1, h + 1]); }
    this.beds = new Beds(this, P, District.X, { fl: MODELS.get('flowers') }); plant(this, this.beds, L, dec, H0 + 0.12); streetPlant(this, this.beds, L, dec); this.beds.finish(); this.group.add(this.beds.group); this.flora = new Flora(this, P, District.X, this.ed.renderer); if (this.d.mir) (this.flora.uWh ||= { value: new THREE.Vector4() }).value.set(this.d.mir.c[0] + 80.6, this.d.mir.c[1], H0 + 0.1, 290);   // у главной дороги Мирабада стволы побелены
    this.flora.set(L); this.group.add(this.flora.group);
  }
  // у переходов цветник на разделителе обрывается: дальше до перекрёстка — плитка, там пешеходы ждут зелёного
  split() {
    const M = this.med0 = this.med; this.med = []; this.medP = []; const at = (P, s) => { let k = 0; while (k < P.length - 2 && P[k + 1].s < s) k++; const a = P[k], b = P[k + 1], f = clamp((s - a.s) / Math.max(1e-3, b.s - a.s), 0, 1), q = {}; for (const c of ['x', 'y', 'z', 'dx', 'dz', 's']) q[c] = a[c] + (b[c] - a[c]) * f; return q; }, cut = (P, a, b) => [at(P, a), ...P.filter(p => p.s > a + 0.05 && p.s < b - 0.05), at(P, b)];
    for (const [P, md, a, b] of M) { if (P.length < 2) continue; const s0 = P[0].s, s1 = P[P.length - 1].s, u = a ? s0 + 4.5 : s0, v = b ? s1 - 4.5 : s1; if (v - u < 4) { this.medP.push([P, md]); continue; } if (a) this.medP.push([cut(P, s0, u), md]); if (b) this.medP.push([cut(P, v, s1), md]); this.med.push([a || b ? cut(P, u, v) : P, md]); }
  }
  // где в крайнюю улицу входит дорога игрока, тротуар прерван: клумбы, деревья, скамейки и прочее с этого места убираются
  clip() {
    const R = this.ed.roads, d = this.d0; this.jk = joinKey(R); const f = this.jk && mouths(R); if (!f) return; const o = this.d = { ...d };
    for (const [k, r] of [['sbed', q => q[3] / 2], ['tpit', 1], ['pot', 0.6], ['clit', 1], ['stop', 3.5], ['kiosk', 2.6], ['bench', 1.1], ['lamp', 0.4], ['bins', 0.4], ['info', 0.8], ['rack', 1.8]]) if (d[k]) o[k] = d[k].filter(q => !f(q[0], q[1], typeof r === 'function' ? r(q) : r));
    o.rib = d.rib.filter(q => !dec(q[1]).some(p => f(p[0], p[1], 0.4))); o.trees = []; for (let i = 0; i < d.trees.length; i += 5) if (!f(d.trees[i + 1] / 10, d.trees[i + 2] / 10, 1)) o.trees.push(...d.trees.slice(i, i + 5));
  }
  // до края района: внутри — со знаком минус
  rim(x, z) { return this.sub(x, z) ? 30 : this.gap({ x, z }) > 30 ? 30 : Math.min(...this.rings.map(R => dist(R, x, z))); }
  async build() {
    this.clip(); this.split(); this.fm = facMat(); this.cm = facMat(true); this.gl = glsMat(); const t0 = performance.now(); let last = t0; const step = async (s) => { if (performance.now() - last > 60) { this.flush(); if (s) this.ed.busy(s); await new Promise(r => setTimeout(r, 0)); last = performance.now(); } };
    this.groundMeshes(); await step('Строю Ташкент-Сити: улицы и парк…'); this.water(); await buildAll(this, step); this.flush(); this.pack(); this.lend(); await this.sendAll(); this.ed.busy('Сажаю деревья…'); await this.green(); this.ledM = this.mesh(this.led, this.fm, false); if (this.ledM) this.ledM.name = 'led'; if (this.signs.G.m) this.mesh(this.signs.G, this.fm, false); for (const G of this.signs.C.values()) this.nearMesh(G, this.fm, 170, false); const sg = this.signs.build(); if (sg) this.group.add(sg); this.looseM = this.group.children.filter(m => m.isMesh && !m.isInstancedMesh && m.geometry.userData.keep); if (sg) this.looseM.push(sg); if (this.beds) this.looseM.push(...this.beds.group.children.filter(m => m.name === 'клумбы')); this.lightMap(); for (const s of this.subs) await s.build(step); this.crowd = new Crowd(this, District.X); this.oc = new Occl(OCC); this.rest(); if (!this.group.parent) this.ed.scene.add(this.group); this.ms = Math.round(performance.now() - t0);
  }
  // сколько от точки до края района (внутри — 0)
  gap(p) { const B = this.bb ||= this.rings.map(R => R.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [1e9, 1e9, -1e9, -1e9])); let g = 1e9; for (const b of B) g = Math.min(g, Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.z, 0, p.z - b[3]))); return g; }
  // всё, что видно только вблизи, — одной группой: издалека она выключена целиком. Сетки района стоят на месте — их положение не пересчитывается каждый кадр
  rest() {
    const G = this.nearG = new THREE.Group(); this.nearF = this.near.filter(e => e[2] >= SLEEP); for (const [m, , r] of this.near) if (r < SLEEP) G.add(m); for (const s of this.sets) { G.add(s.I); if (s.F) G.add(s.F); if (s.C) G.add(s.C); } if (this.beds) G.add(this.beds.group); this.group.add(G); this.group.updateMatrixWorld(true);
    this.group.traverse(o => { if (o.isMesh && o.name !== 'post' && !o.matrixAutoUpdate) o.matrixWorldAutoUpdate = false; });
  }
  // Всё, что понадобится у района, уходит в видеокарту заранее и по одной вещи за кадр, пока до него ещё ехать: сначала шейдеры (их видеокарта собирает
  // в фоне), потом картинки, потом сетки. На подъезде рывков нет, а копии сеток в обычной памяти больше не нужны (потеряна видеокарта — страница открывается заново)
  lend() {
    const off = function () { this.array = null; }, S = new Set([this.fm, this.cm, this.gl, this.gm, ...(this.subs || []).flatMap(s => s.mats || [])]), Q = this.preQ ||= [], D = this.lent ||= new WeakSet();
    this.group.traverse(o => { const g = o.geometry; if (!o.isMesh || o.isInstancedMesh || o.name === 'post' || !S.has(o.material) || D.has(g)) return; D.add(g); if (!g.boundingSphere) g.computeBoundingSphere(); if (!globalThis.__keep && !g.userData.keep) for (const a of [g.index, ...Object.values(g.attributes)]) if (a && !a.isInterleavedBufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(off); Q.push(g); });
  }
  prime(compile) {
    if (this.preF || this.preC) return; const M = new Set(); this.lend(); this.preT = null; this.preC = []; this.preF = compile; this.preN = 40;
    this.group.traverse(o => { if (!o.isMesh) return; const k = o.material.uuid + (o.isInstancedMesh ? 'i' : ''); if (!M.has(k)) { M.add(k); this.preC.push(o); } }); this.preM = this.preC.slice();
  }
  warm() {
    const rd = this.ed.renderer; if (this.preN-- > 0) return; if (this.preC.length) { this.preN = 2; const o = this.preC.pop(), L = o.children, k = o.visible; o.children = []; try { this.preF(o).catch(() => {}); } finally { o.children = L; o.visible = k; } return; }
    if (!this.preT) { const T = new Set(), F = this.subs.map(() => new Set()), at = o => { while (o) { const i = this.subs.findIndex(s => s.group === o); if (i >= 0) return i; o = o.parent; } return -1; }; for (const o of this.preM) { const U = rd.properties.get(o.material).uniforms, i = at(o), q = i >= 0 ? F[i] : T; if (U) for (const k in U) { const v = U[k]?.value; if (v?.isTexture && !v.isRenderTargetTexture && v.version > 0) q.add(v); } } for (const f of F) for (const v of T) f.delete(v); this.preT = [...T]; this.texL = [[...T], ...F.map(f => [...f])]; this.preM = null; return; }
    if (this.preT.length) { let x = null; for (let i = this.preT.length, n = 0; i-- && n < 9; n++) if (warm(this.preT[i]) || slimmed(this.preT[i])) { x = this.preT.splice(i, 1)[0]; break; } if (x && !warm(x)) rd.initTexture(x); return; }
    this.send();
  }
  // сетки района — в видеокарту, порцией; копии в обычной памяти при этом отпускаются. На экране загрузки уходят все сразу (sendAll)
  async sendAll() { while (this.preQ?.length) { this.send(); await new Promise(r => setTimeout(r, 0)); } }
  send() {
    const rd = this.ed.renderer, W = this.preS ||= { s: new THREE.Scene(), m: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false })), c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), t: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) }; if (!W.m.parent) { W.m.frustumCulled = false; W.s.add(W.m); }
    for (let n = 0; this.preQ.length && n < 4e5;) { const g = this.preQ.pop(), p = g.attributes.position; if (!p?.array) continue; n += p.array.byteLength * 3; const { start, count } = g.drawRange, old = rd.getRenderTarget(); g.setDrawRange(0, 3); W.m.geometry = g; rd.setRenderTarget(W.t); rd.render(W.s, W.c); rd.setRenderTarget(old); g.setDrawRange(start, count); }
    if (!this.preQ.length) { W.m.material.dispose(); W.t.dispose(); this.preS = null; if (this.preC && !this.preC.length && this.preT && !this.preT.length) this.preF = null; }
  }
  // картинки района, к которому подъезжаешь, возвращаются в видеокарту заранее, по одной за кадр; у района, что рядом, — не отпускаются (js/mem.js)
  texNear(E, t) {
    const q = this.texQ, x = q?.[q.length - 1]; if (x && (warm(x) || slimmed(x) && decoded(x))) { q.pop(); if (!warm(x)) this.ed.renderer.initTexture(x); } if (!this.texL || t - (this.texT || 0) < 0.5 && t >= this.texT) return; this.texT = t; this.texQ = [];
    const d = [this.gap(E), ...this.subs.map(s => s.gap(E))]; for (let i = 0; i < d.length; i++) if (d[i] < 420) for (const x of this.texL[i]) if (warm(x)) touch(x); else this.texQ.push(x);
  }
  // вдали тонкие грани не рисуются
  thinOut(c) { for (const [m, b, T] of this.thin) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), t = Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.00036 / LQ.k; let k = 0; while (k < THIN.length && THIN[k] >= t) k++; m.userData.n = T[k]; m.geometry.setDrawRange(0, T[k]); } }
  refresh(E, cam, w, night, t, P) {
    if (this.preF) this.warm(); this.texNear(E, t); const far = this.gap(cam.position) > SLEEP; if (far !== this.far) { this.far = far; this.nearG.visible = !far; this.ey = null; if (far) this.flora?.refresh(cam, w, seen, turned, true); }
    this.flora?.frame(cam); if (!far) { this.flora?.refresh(cam, w, seen, turned); this.beds?.refresh(cam, w, seen, turned, P); }
    this.crowd.group.visible = !far || this.subs.some(s => !s.far); NT.value = night; const oc = this.oc, hid = oc?.hid; TM.value = t; for (const s of this.subs) s.refresh(E, cam, w, night, t); if (this.fount) this.fount.material.userData.sun.value = 0.35 + 0.65 * (1 - night); if (this.ledM) this.ledM.visible = night > 0.03; const c = cam.position; if (!this.ey || (Math.hypot(c.x - this.ey.x, c.y - this.ey.y, c.z - this.ey.z) > (far ? 40 : PACE.reach(3, 5)) || !far && turned(w, this.ew)) && turn(this, w, this.ew)) { this.ey = { x: c.x, y: c.y, z: c.z }; this.ew = w; if (!far) this.sift(c, w); this.thinOut(c); } if (oc) this.shutter(w, far); for (const [m, b, r] of far ? this.nearF : this.near) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), d2 = dx * dx + dy * dy + dz * dz, v = hid?.has(m) ? m.userData.on !== false : m.visible, q = (v ? r * 1.06 : r) * LQ.k, on = d2 < q * q; if (hid?.has(m)) m.userData.on = on; else m.visible = on; } if (!far) for (const f of this.tickers) f(t, night, E);
  }
  dispose() { this.oc?.dispose(); for (const s of this.subs) s.dispose(); this.crowd?.dispose(); this.flora?.dispose(); this.beds?.dispose(); if (this.ed.ter.over === this) { this.ed.ter.over = null; this.ed.ter.cull(false); } this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of [this.fm, this.cm, this.gl, this.gm, this.wm, this.fount?.material]) m?.dispose(); this.signs.dispose(); this.printM?.userData.free(); this.lmT?.dispose(); LM.uLM.value = null; this.near = []; }
}
