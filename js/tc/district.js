// Ташкент-Сити — район целиком: земля (газоны, плитка, дорожки, стоянки), озеро, дома, свет ночью, столкновения.
// Данные — maps/tashkent.json (контуры из OpenStreetMap, см. tools/tashkent/gen.py), фасады и детали — свои.
import * as THREE from 'three';
import { H0, Geo, Part, clamp, clean, cen, area, path, inside, off } from './kit.js';
import { facMat, glsMat, gndMat, watMat, NT, TM, LM } from './mat.js';
import { TEX, PHOTO } from '../textures.js';
import { fogHook } from '../sky.js';
import { buildAll } from './build.js';
import { Signs } from './sign.js';
import { Flora, loadFlora } from './flora.js';
import { prefetchModel } from '../cars.js';
import { WIND } from '../road.js';
import { seen, turned } from '../me/lod.js';

const Q = 0.5, X0 = -565, Z0 = -615, NX = 2260, NZ = 2470, TILE = 150;
const CL = { grass: 1, flower: 2, pave: 3, asph: 4, cyc: 5, play: 6, court: 7, bld: 8, lake: 9, pool: 10, deck: 11 }, LIFT = [0, 0.17, 0.2, 0.12, 0.07, 0.12, 0.12, 0.12, 0.12, -6, -0.1, 0.36], KIND = { grass: 0, flower: 1, asph: 3, cyc: 4, play: 5, court: 6 };
export const LV = Object.fromEntries(Object.keys(CL).map(k => [k, H0 + LIFT[CL[k]]]));   // высоты покрытий
export const dec = (r, k = 100) => { const o = []; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; o.push([x / k, z / k]); } return o; };

export class District {
  static X = { fogHook, PHOTO, TEX, prefetchModel, WIND, seen, turned };
  constructor(ed, d) {
    this.ed = ed; this.d = d; this.group = new THREE.Group(); this.near = []; this.K = new Uint8Array(NX * NZ); this.S = new Uint8Array(NX * NZ); this.lights = []; this.circ = []; this.med = []; this.inst = []; this.tickers = []; this.signs = new Signs(); this.led = new Geo(512);
    const G = d.ground, F = (R, v, A = this.K) => this.fill(R.map(r => dec(r)), v, A);
    for (const k of ['pave', 'grass', 'flower', 'asph', 'cyc', 'play', 'court']) for (const q of G[k]) F(k === 'pave' ? q.slice(1) : q, CL[k]);
    this.B = new Map(); this.P = new Map(); const ring = r => clean(dec(r).reverse(), 1, 0.06);
    for (const [src, dst] of [[d.b, this.B], [d.part, this.P]]) for (const id in src) { const [R, t] = src[id], b = { id: +id, R: ring(R[0]), H: R.slice(1).map(ring), t, raw: R }; if (area(b.R) < 0) b.R.reverse(); b.c = cen(b.R); dst.set(+id, b); if (dst === this.B || t.solo) { if (t.b !== 'roof') { F(R, CL.bld); F(R, 1, this.S); } } }
    this.lake = dec(d.lake[0]).reverse(); F(d.lake, CL.lake); for (const p of d.pool) F(p, CL.pool);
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
  cls(x, z) { const i = Math.floor((x - X0) / Q), j = Math.floor((z - Z0) / Q); return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : this.K[j * NX + i]; }
  y(x, z) { const c = this.cls(x, z); return c === 11 ? this.dk.get(Math.floor((z - Z0) / Q) * NX + Math.floor((x - X0) / Q)) ?? H0 + 0.17 : c ? H0 + LIFT[c] : undefined; }
  // настил поверх газона: клетки помнят высоту, трава под ним не растёт
  pave(R, y) { const B = R.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]); for (let x = B[0]; x < B[2]; x += 0.25) for (let z = B[1]; z < B[3]; z += 0.25) if (inside(R, x, z)) { const k = Math.floor((z - Z0) / Q) * NX + Math.floor((x - X0) / Q); this.K[k] = CL.deck; this.dk.set(k, y); } }
  hard(x, z) { const c = this.cls(x, z); return c > 2 && c !== 9; }
  sunk(x, z) { return this.cls(x, z) > 0; }
  // твёрдое: стены домов — общая сетка, столбики и деревянная мелочь — круги
  solid(R, v = 1) { this.fill(R, v, this.S); }
  solids(put, circ) { put({ x: 0, z: 0, F: { G: this.S, q: Q, nx: NX, nz: NZ, x0: X0, z0: Z0, r: 780, h: 200 }, s: 1, c: 1, n: 0, y0: H0 - 2, y1: H0 + 60 }, 780); for (const [x, z, r, y, h] of this.circ) circ(x, z, r, y, h); }
  spawn() { const L = this.ed.traffic.lanes; let b = null, bd = 1e9; for (const l of L) { if (l.i !== l.n - 1 || l.len < 40) continue; for (let s = 10; s < l.len - 10; s += 10) { const q = l.pos(s, 0, {}), e = Math.hypot(q.x - this.start[0], q.z - this.start[1]) - (q.dx * this.start[2] + q.dz * this.start[3]) * 30; if (e < bd) { bd = e; b = { x: q.x, z: q.z, y: q.y, tx: q.dx, tz: q.dz }; } } } return b || { x: 0, z: 0, tx: 0, tz: 1 }; }
  start = [-70, 214, 1, 0.08];
  light(x, z, r = 9, c = '255,214,150', k = 0.5) { this.lights.push([x, z, r, c, k]); }

  // ---------- земля ----------
  tileOf(R) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of R) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return clamp(Math.floor(((a + b) / 2 + 600) / TILE), 0, 7) * 8 + clamp(Math.floor(((c + d) / 2 + 600) / TILE), 0, 7); }
  groundMeshes() {
    const T = new Map(), N = new Map(), buf = (M, k) => { let b = M.get(k); if (!b) M.set(k, b = new Geo(1024)); return b; }, G = this.d.ground, V = p => new THREE.Vector2(p[0], p[1]);
    for (const k in G) for (const q of G[k]) { const pv = k === 'pave', R = (pv ? q.slice(1) : q).map(r => dec(r)), b = buf(T, this.tileOf(R[0])), y = LV[k]; b.k = [pv ? 2 : KIND[k], pv ? q[0] : Math.abs(Math.round(R[0][0][0])) % 7, 0, 0]; let F; try { F = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))); } catch (e) { continue; } const A = R.flat(), i0 = b.n; for (const p of A) b.v(p[0], y, p[1], 0, 1, 0, 0, 0); for (const [i, j, m] of F) { const a = A[i], c = A[j], e = A[m], s = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]); s < 0 ? b.t(i0 + i, i0 + j, i0 + m) : b.t(i0 + i, i0 + m, i0 + j); } }
    // пол под домами: видно в нишах первых этажей и под навесами
    for (const o of this.B.values()) { if (o.t.b === 'roof') continue; const b = buf(T, this.tileOf(o.R)), i0 = b.n; b.k = [2, 3, 0, 0]; let F; const A = [o.R, ...o.H].flat(); try { F = THREE.ShapeUtils.triangulateShape(o.R.map(V), o.H.map(h => h.map(V))); } catch (e) { continue; } for (const p of A) b.v(p[0], H0 + 0.112, p[1], 0, 1, 0, 0, 0); for (const [i, j, m] of F) { const a = A[i], c = A[j], e = A[m], s = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]); s < 0 ? b.t(i0 + i, i0 + j, i0 + m) : b.t(i0 + i, i0 + m, i0 + j); } }
    // бордюры: узкая полоска с двумя боками
    for (const [kind, top, w] of [['g', H0 + 0.215, 0.06], ['a', H0 + 0.15, 0.07]]) for (const l of this.d.curbs[kind]) {
      const cl = l[0], P = dec(l.slice(1)); if (P.length < 2) continue; const b = buf(N, this.tileOf(P)), n = P.length, S = cl ? n : n - 1; b.k = [7, 0, 0, 0];
      // на плавном изломе бока сходятся на биссектрисе, на острой шпильке у каждого отрезка свой край — иначе полоска перекручивалась
      const dir = i => { const p = P[i], q = P[(i + 1) % n], x = q[0] - p[0], z = q[1] - p[1], m = Math.hypot(x, z) || 1; return [x / m, z / m]; }, mix = (d, e) => { if (!e || d[0] * e[0] + d[1] * e[1] < 0.1) return d; const x = d[0] + e[0], z = d[1] + e[1], m = Math.hypot(x, z); return [x / m, z / m]; };
      for (let i = 0; i < S; i++) { const d = dir(i), e0 = mix(d, i || cl ? dir((i + n - 1) % n) : null), e1 = mix(d, i + 1 < S || cl ? dir((i + 1) % n) : null), k = (v, e) => [v[0] - e[1] * w, v[1] + e[0] * w, v[0] + e[1] * w, v[1] - e[0] * w], p = k(P[i], e0), q = k(P[(i + 1) % n], e1), y0 = H0 + 0.02; b.q([p[0], top, p[1]], [q[0], top, q[1]], [q[2], top, q[3]], [p[2], top, p[3]], [0, 1, 0], 0, 0, 1, 1); b.q([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], top, q[1]], [p[0], top, p[1]], [-d[1], 0, d[0]], 0, 0, 1, 1); b.q([q[2], y0, q[3]], [p[2], y0, p[3]], [p[2], top, p[3]], [q[2], top, q[3]], [d[1], 0, -d[0]], 0, 0, 1, 1); }
    }
    // разметка стоянок
    const y = LV.asph + 0.012; for (const [x, z, r, per] of this.d.marks) { const b = buf(N, this.tileOf([[x, z]])), s = Math.sin(r), c = Math.cos(r); b.k = [8, 0, 0, 0]; const ln = (u, v, a, e) => { const P = (m, n) => [x + s * n + c * m, y, z + c * n - s * m]; b.q(P(u - a, v - e), P(u - a, v + e), P(u + a, v + e), P(u + a, v - e), [0, 1, 0], 0, 0, 1, 1); }; if (per) { ln(-1.3, 0, 0.05, 2.4); ln(1.3, 0, 0.05, 2.4); } else { ln(-1.05, 0, 0.05, 3.2); ln(0, 3.2, 1.05, 0.05); ln(0, -3.2, 1.05, 0.05); } }
    const m = this.gm = gndMat(); for (const b of T.values()) this.mesh(b, m, false); for (const b of N.values()) this.nearMesh(b, m, 170, false);
    // дальняя земля вокруг района — до горизонта
    const far = new THREE.Mesh(new THREE.RingGeometry(1010, 26000, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f7462, roughness: 1 })); far.position.y = 2.85; far.receiveShadow = false; this.group.add(far);
  }
  water() {
    const c = this.ed.ter.water.material.normalMap, m = this.wm = watMat(c), V = p => new THREE.Vector2(p[0], p[1]), P = [], N = [], W = [], I = [], add = (R, y, w) => { const F = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))), A = R.flat(), i0 = P.length / 3; A.forEach((p, i) => { P.push(p[0], y, p[1]); N.push(0, 1, 0); W.push(w(i, p), 0); }); for (const [a, b, e] of F) { const s = (A[b][0] - A[a][0]) * (A[e][1] - A[a][1]) - (A[b][1] - A[a][1]) * (A[e][0] - A[a][0]); s < 0 ? I.push(i0 + a, i0 + b, i0 + e) : I.push(i0 + a, i0 + e, i0 + b); } };
    const L = this.d.lake.map(r => dec(r)), In = (this.d.lakeIn || []).map(p => p.map(r => dec(r))), y = this.lakeY = H0 - 0.42, n = L.flat().length; add([...L, ...In.map(p => p[0])], y, i => i < n ? 0 : 6); for (const p of In) add(p, y, () => 6);
    for (const p of this.d.pool) add(p.map(r => dec(r)), H0 + 0.02, () => 0.8);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); const q = new THREE.Mesh(g, m); q.receiveShadow = true; q.matrixAutoUpdate = false; this.group.add(q);
  }
  // свет фонарей и витрин на земле и цоколях ночью: одна картинка на весь район
  lightMap() {
    const w = 1024, h = 1116, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), W = NX * Q, D = NZ * Q; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, col, k] of this.lights) { const u = (x - X0) / W * w, v = (z - Z0) / D * h, R = r / W * w, q = g.createRadialGradient(u, v, 0, u, v, R); for (const [s, a] of [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.1], [1, 0]]) q.addColorStop(s, `rgba(${col},${(a * k).toFixed(3)})`); g.fillStyle = q; g.fillRect(u - R, v - R, R * 2, R * 2); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; LM.uLM.value = t; LM.uLMr.value.set(X0, Z0, 1 / W, 1 / D); this.lmT = t;
  }

  // огни большого города за районом: ряды улиц и окна до горизонта, видны только ночью
  horizon() {
    let s = 404; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, P = [], C = []; for (let i = 0; i < 5200; i++) { const r = 640 + Math.pow(q(), 1.5) * 4600, a = q() * 6.2832; let x = Math.cos(a) * r, z = Math.sin(a) * r; if (q() < 0.62) { const g = 230; if (q() < 0.5) x = Math.round(x / g) * g + (q() - 0.5) * 12; else z = Math.round(z / g) * g + (q() - 0.5) * 12; } P.push(x, H0 + (q() < 0.68 ? 6 + q() * 5 : 9 + q() * 30), z); const t = q(), k = 0.45 + q() * 0.9; C.push(...(t < 0.72 ? [1, 0.55, 0.2] : t < 0.9 ? [0.85, 0.93, 1] : t < 0.95 ? [0.25, 1, 0.75] : t < 0.98 ? [1, 0.2, 0.15] : [0.4, 0.55, 1]).map(v => v * k)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const m = new THREE.ShaderMaterial({ uniforms: { uNt: NT, uTm: TM, uR: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color; uniform float uNt, uTm, uR; varying vec3 vC; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; float d = length(p.xyz); gl_PointSize = clamp(3400.0 / d, 1.4, 5.0) * uR; vC = color * uNt * (0.9 + 0.35 * sin(uTm * 3.0 + position.x)) * exp(-d / 5200.0) * 1.5; }', fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * exp(-r * r * 3.0), 1.0); }' });
    const o = this.hz = new THREE.Points(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 2; o.visible = false; this.group.add(o);
  }
  // ---------- сборка ----------
  mesh(G, m, shadow = true) { const g = G.geo ? G.geo() : G; if (!g) return null; const q = new THREE.Mesh(g, m); q.castShadow = shadow; q.receiveShadow = true; q.matrixAutoUpdate = false; this.group.add(q); return q; }
  nearMesh(G, m, r, shadow = true) { const q = this.mesh(G, m, shadow); if (q) { q.visible = false; this.near.push([q, q.geometry.boundingBox, r]); } return q; }
  part(name) { const p = new Part(name); (this.parts ||= []).push(p); return p; }
  flush(r = 230) { for (const p of this.parts || []) { const c = this.mesh(p.core, this.fm), n = this.nearMesh(p.near, this.fm, p.r || r), k = this.nearMesh(p.cut, this.cm, p.r || r, false), g = this.nearMesh(p.glass, this.gl, p.rg || 420, false); if (g) g.renderOrder = 1; for (const o of [c, n, k, g]) if (o) o.name = p.name; } this.parts = []; }
  // много одинаковых предметов: клетками по 150 м, дальше r не рисуются. L — [x, y, z, поворот, масштаб]
  many(geo, m, L, r = 220, shadow = true) {
    const T = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), g = geo.geo ? geo.geo() : geo; if (!g) return; for (const o of L) { const k = Math.floor((o[0] + 600) / TILE) * 100 + Math.floor((o[2] + 600) / TILE); let l = T.get(k); if (!l) T.set(k, l = []); l.push(o); }
    for (const l of T.values()) { const I = new THREE.InstancedMesh(g, m, l.length), b = new THREE.Box3(); l.forEach((o, i) => { M.compose(new THREE.Vector3(o[0], o[1], o[2]), q.setFromAxisAngle(Y, o[3] || 0), new THREE.Vector3().setScalar(o[4] || 1)); I.setMatrixAt(i, M); b.expandByPoint(new THREE.Vector3(o[0], o[1], o[2])); }); I.castShadow = shadow; I.receiveShadow = true; I.computeBoundingSphere(); I.matrixAutoUpdate = false; I.visible = false; this.group.add(I); this.near.push([I, b.expandByScalar(4), r]); }
  }
  // деревья: высота места, где стоит ствол, — по покрытию под ним
  async green() {
    const P = await loadFlora(prefetchModel), T = this.d.trees, L = this.trees = []; for (let i = 0; i < T.length; i += 5) { const n = this.d.sp[T[i]], x = T[i + 1] / 10, z = T[i + 2] / 10, h = T[i + 4] / 100, t = P.J.trees[n]; if (!t) continue; L.push([n, x, (this.y(x, z) ?? H0) - 0.02, z, T[i + 3] / 100, h]); this.circ.push([x, z, 0.08 + 0.014 * h, H0 - 1, h + 1]); }
    this.flora = new Flora(this, P, District.X, this.ed.renderer); this.flora.set(L); this.group.add(this.flora.group);
  }
  async build() {
    this.fm = facMat(); this.cm = facMat(true); this.gl = glsMat(); const t0 = performance.now(); let last = t0; const step = async (s) => { if (performance.now() - last > 60) { this.flush(); if (s) this.ed.busy(s); await new Promise(r => setTimeout(r, 0)); last = performance.now(); } };
    this.groundMeshes(); await step('Строю Ташкент-Сити: улицы и парк…'); this.water(); this.horizon(); await buildAll(this, step); this.flush(); this.ed.busy('Сажаю деревья…'); await this.green(); this.ledM = this.mesh(this.led, this.fm, false); if (this.ledM) this.ledM.name = 'led'; if (this.signs.G.m) this.mesh(this.signs.G, this.fm, false); const sg = this.signs.build(); if (sg) this.group.add(sg); this.lightMap(); this.ed.scene.add(this.group); this.ms = Math.round(performance.now() - t0);
  }
  refresh(E, cam, w, night, t) {
    this.flora?.frame(cam); this.flora?.refresh(cam, w, seen, turned);
    NT.value = night; TM.value = t; if (this.fount) this.fount.material.userData.sun.value = 0.35 + 0.65 * (1 - night); if (this.ledM) this.ledM.visible = night > 0.03; if (this.hz) { this.hz.visible = night > 0.03; this.hz.material.uniforms.uR.value = Math.max(1, (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, globalThis.devicePixelRatio || 1) / 900); } const c = cam.position; for (const [m, b, r] of this.near) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), d2 = dx * dx + dy * dy + dz * dz, q = m.visible ? r * 1.06 : r; m.visible = d2 < q * q; } for (const f of this.tickers) f(t, night, E);
  }
  dispose() { this.flora?.dispose(); if (this.ed.ter.over === this) this.ed.ter.over = null; this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of [this.fm, this.cm, this.gl, this.gm, this.wm, this.fount?.material]) m?.dispose(); this.signs.dispose(); this.lmT?.dispose(); LM.uLM.value = null; this.near = []; }
}
