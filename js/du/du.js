// Дубай — Даунтаун вокруг Бурдж-Халифы, бульвар, молл, Старый город и берег с отелем-парусом. Часть района (District.subs).
// План — OpenStreetMap (ODbL), данные: maps/dubai.json (tools/du/gen.py). Земля ровная, поэтому всё мощение — на одной высоте.
import * as THREE from 'three';
import { Geo, H0, area, cen, frame, inside, rng } from '../tc/kit.js';
import { NT, facMat, glsMat, gndMat, watMat } from '../tc/mat.js';
import { District } from '../tc/district.js';
import { Beds } from '../tc/beds.js';
import { Signs } from '../tc/sign.js';
import { loadKit } from '../me/props.js';
import { seen, turned } from '../me/lod.js';
import { GX, GZ, RES } from '../me/common.js';
import { NAMES, ringOf, towers } from './towers.js';
import { baa, burj, fountain, lake, mall, opera } from './marks.js';
import { life } from './life.js';
import { overLine, szrPlan, szrRoad } from './szr.js';
import { green, parking } from './green.js';
import { frameD, museum } from './future.js';

const Q = 1, QS = 0.5, X0 = -780, Z0 = -3170, NX = 1690, NZ = 2200, SLEEP = 620, LW = 1200, LH = 1562, BASE = 0.12, LAWN = 0.17;
const un = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
export class Du {
  id = 'du'; hit(x, z) { return z < -940 && x > -780 && x < 905; }
  constructor(ed, j) {
    this.ed = ed; this.j = j; const u = this.u = j.du; this.group = new THREE.Group(); this.group.name = 'дубай'; this.K = new Uint8Array(NX * NZ); this.S = new Uint8Array(NX * NZ / (QS * QS));
    for (const k of ['near', 'fl', 'sets', 'thin', 'lights', 'circ', 'tickers', 'tset', 'stand', 'crownL', 'shops']) this[k] = []; this.hideR = []; this.pads = []; this.signs = new Signs(); this.led = new Geo(4096); this.L = { uLM: { value: null }, uLMr: { value: new THREE.Vector4(X0, Z0, 1 / NX, 1 / NZ) }, uLMh: { value: 0 } };
    this.rings = [un(j.land)]; this.lakeR = ringOf(u.lake[0], 0.5); this.lakeY = H0 - 0.42; this.pools = u.pools.map(r => ringOf(r, 0.5));
    for (const [k, ...R] of u.g) if (k !== 3) this.fill(R.map(un), k === 9 ? 9 : 3); this.fill([this.lakeR], 8); for (const p of this.pools) this.fill([p], 8); for (const [k, ...R] of u.g) if (k === 3) this.fill(R.map(un), 3);
    this.B = u.b.map(([id, r, y, h, part, par, name, n, holes]) => { const R = ringOf(r); return { id, R, y, h, part, par, name, n, H: (holes || []).map(q => ringOf(q)), A: area(R), c: cen(R) }; }).filter(b => b.R.length > 2 && b.A > 5); for (const b of this.B) if (b.y === 0) { this.fill([b.R, ...b.H], 8); this.solid([b.R, ...b.H]); }
    { const [x, z] = u.isle, A = []; for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2, r = 74 + 13 * Math.cos(3 * (t - Math.PI / 2)); A.push([x + Math.cos(t) * r, z - 10 - Math.sin(t) * r * 0.92]); } this.isleR = area(A) < 0 ? A.reverse() : A; this.fill([this.isleR], 3); }
    this.solid([this.lakeR]); for (const [k, ...R] of u.g) if (k === 3) this.fill(R.map(un), 0, this.S, QS); this.sh = 0;
  }
  fill(R, v, A = this.K, q = Q) {
    const W = NX / q, H = NZ / q; let a = 1e9, b = -1e9; for (const r of R) for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } const j0 = Math.max(0, Math.floor((a - Z0) / q)), j1 = Math.min(H - 1, Math.ceil((b - Z0) / q)), X = [];
    for (let j = j0; j <= j1; j++) { const z = Z0 + (j + 0.5) * q; X.length = 0; for (const r of R) for (let i = 0, n = r.length, c = r[n - 1]; i < n; c = r[i++]) { const p = r[i]; if (p[1] > z !== c[1] > z) X.push(p[0] + (c[0] - p[0]) * (z - p[1]) / (c[1] - p[1])); } X.sort((m, n) => m - n); for (let i = 0; i + 1 < X.length; i += 2) { const i0 = Math.max(0, Math.ceil((X[i] - X0) / q - 0.5)), i1 = Math.min(W - 1, Math.floor((X[i + 1] - X0) / q - 0.5)); if (i1 >= i0) A.fill(v, j * W + i0, j * W + i1 + 1); } }
  }
  solid(R, v = 1) { this.fill(R, v, this.S, QS); } solidIf(R, v) { if (v) this.solid(R); }
  busy(x, z) { return this.S[Math.floor((z - Z0) / QS) * NX / QS + Math.floor((x - X0) / QS)] > 0; }
  cls(x, z) { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : this.K[j * NX + i]; }
  y(x, z) { const c = this.cls(x, z); return c === 3 ? H0 + BASE : c === 9 ? H0 + LAWN : c === 4 ? H0 + LAWN + 0.015 : undefined; }
  sunk(x, z) { const { i0, j0, ni, nj, M } = this.j, i = Math.round((x - GX) / RES) - i0, j = Math.round((z - GZ) / RES) - j0; return i >= 0 && j >= 0 && i < ni && j < nj && M[j * ni + i] === 1; }
  light(x, z, r = 8, c = '255,206,140', k = 0.5) { this.lights.push([x, z, r, c, k]); }
  solids(put, circ) { put({ x: X0 + NX / 2, z: Z0 + NZ / 2, F: { G: this.S, q: QS, nx: NX / QS, nz: NZ / QS, x0: -NX / 2, z0: -NZ / 2, r: 1390, h: 400 }, s: 1, c: 1, n: 0, y0: H0 - 4, y1: H0 + 300 }, 1390); for (const [x, z, r, y, h, p] of this.circ) circ(x, z, r, y, h, p); }
  strip(a, b, w) { const F = frame(a, b), k = (u, d) => { const q = F.p(u, 0, d); return [q[0], q[2]]; }; this.solid([[k(0, -w / 2), k(F.len, -w / 2), k(F.len, w / 2), k(0, w / 2)]]); }
  // вывеска магазина над витриной: названия выдуманные
  shop(F, u, w, h, d = 0.77) { const k = this.sh++, [t, c, bg] = NAMES[(k * 11 + (k >> 3)) % NAMES.length]; this.signs.add(t, F, u, h + 0.03, d, 0.46, { c, bg, pad: 0.35, w: w * 0.7, ls: 0.14 }); this.shops.push([F, u, w]); }
  cafe(F, u, w) { (this.cafes ||= []).push([F, u, w]); }
  // ---------- земля: треугольники одного квартала — одной сеткой ----------
  ground() {
    const N = new Map(), V = p => new THREE.Vector2(p[0], p[1]), TY = { 0: 2, 1: 1, 2: 4, 3: 8 }; for (const [k, ...r] of this.u.g) { const R = r.map(un), A = R.flat(), T = THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V))), c = cen(R[0]), g = Math.floor(c[0] / 420) + '_' + Math.floor(c[1] / 420); let G = N.get(g); if (!G) N.set(g, G = new Geo(1024)); G.k = k === 9 ? [0, 1, 0, 0] : [2, TY[k] ?? 4, 0, 0]; const y = H0 + (k === 9 ? LAWN : k === 3 ? BASE + 0.01 : BASE), i0 = G.n; for (const p of A) G.v(p[0], y, p[1], 0, 1, 0, 0, 0); for (const [a, b, e] of T) { const s = (A[b][0] - A[a][0]) * (A[e][1] - A[a][1]) - (A[b][1] - A[a][1]) * (A[e][0] - A[a][0]); s < 0 ? G.t(i0 + a, i0 + b, i0 + e) : G.t(i0 + a, i0 + e, i0 + b); }
      if (k === 9) { G.k = [7, 0, 0, 0]; for (const L of R) L.forEach((a, i) => { const b = L[(i + 1) % L.length], F = frame(a, b), l = F.len; if (l < 0.05) return; const s = area(L) > 0 === (L === R[0]) ? 1 : -1, o = F.p(l / 2, 0, 1.1 * s); if (this.cls(o[0], o[2]) === 9) return; const P = (u, d, v) => { const q = F.p(u, 0, d * s); return [q[0], H0 + v, q[2]]; }, A = [P(0, 0.08, LAWN + 0.02), P(l, 0.08, LAWN + 0.02), P(l, -0.12, LAWN + 0.02), P(0, -0.12, LAWN + 0.02)]; s > 0 ? G.qn(...A) : G.qn(A[1], A[0], A[3], A[2]); const B = [P(0, 0.08, BASE - 0.02), P(l, 0.08, BASE - 0.02), P(l, 0.08, LAWN + 0.02), P(0, 0.08, LAWN + 0.02)]; s > 0 ? G.qn(...B) : G.qn(B[1], B[0], B[3], B[2]); }); } }
    // площади на газоне: плиты с бордюром
    { let G = new Geo(1024); const y = H0 + LAWN + 0.015; for (const R of this.pads || []) { G.k = [2, 4, 0, 0]; const i0 = G.n; for (const p of R) G.v(p[0], y, p[1], 0, 1, 0, 0, 0); for (let i = 1; i + 1 < R.length; i++) G.t(i0, i0 + i, i0 + i + 1); G.k = [7, 0, 0, 0]; R.forEach((a, i) => { const F = frame(a, R[(i + 1) % R.length], y), l = F.len; G.qn(F.p(0, 0, 0.16), F.p(l, 0, 0.16), F.p(l, 0.012, -0.12), F.p(0, 0.012, -0.12)); }); } if (G.m) N.set('p', G); }
    for (const G of N.values()) { const q = this.mesh(G, this.gm, false); if (q) q.renderOrder = 1; }
  }
  waterMesh(L) {
    const P = [], N = [], W = [], I = [], V = p => new THREE.Vector2(p[0], p[1]); for (const [R, y, w] of L) { const T = THREE.ShapeUtils.triangulateShape(R.map(V), []), i0 = P.length / 3; R.forEach((p, i) => { P.push(p[0], y, p[1]); N.push(0, 1, 0); W.push(w(i), 0); }); for (const [a, b, e] of T) { const s = (R[b][0] - R[a][0]) * (R[e][1] - R[a][1]) - (R[b][1] - R[a][1]) * (R[e][0] - R[a][0]); s < 0 ? I.push(i0 + a, i0 + b, i0 + e) : I.push(i0 + a, i0 + e, i0 + b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(W, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); const q = new THREE.Mesh(g, this.wm); q.receiveShadow = true; q.matrixAutoUpdate = false; q.name = 'озеро'; this.group.add(q);
  }
  lightMap() {
    const w = LW, h = LH, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, col, k] of this.lights) { const u = (x - X0) / NX * w, v = (z - Z0) / NZ * h, R = r / NX * w, q = g.createRadialGradient(u, v, 0, u, v, R); for (const [s, a] of [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.1], [1, 0]]) q.addColorStop(s, `rgba(${col},${(a * k).toFixed(3)})`); g.fillStyle = q; g.fillRect(u - R, v - R, R * 2, R * 2); }
    const a = g.getImageData(0, 0, w, h).data, o = new Uint8Array(a.length), T = Array.from({ length: 256 }, (_, i) => { const l = i / 255; return 255 * l / (1 + 0.35 * l * l); }); for (let i = 0; i < a.length; i += 4) { o[i] = T[a[i]]; o[i + 1] = T[a[i + 1]]; o[i + 2] = T[a[i + 2]]; o[i + 3] = 255; } const t = new THREE.DataTexture(o, w, h); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.L.uLM.value = t; this.lmT = t; this.lights = [];
  }
  async build(step) {
    this.fm = facMat(false, this.L); this.cm = facMat(true, this.L); this.gl = glsMat(); this.gm = gndMat(this.L); this.fm2 = facMat(false, this.L); this.fm2.side = THREE.DoubleSide; this.wm = watMat(this.ed.ter.water.material.normalMap, this.L, { at: '0.03, 0.2, 0.2', dp: '0.012, 0.13, 0.145' }); this.mats = [this.fm, this.cm, this.gl, this.gm, this.fm2, this.wm]; const go = async () => { this.flush(); await step('Строю Дубай…'); };
    await loadKit('dukit').catch(() => {}); this.beds = new Beds(this, this.D.beds.P, District.X, { LM: this.L, y0: 1e4 }); museum(this); frameD(this); szrRoad(this); szrPlan(this); parking(this); await go(); this.ground(); await go(); burj(this); await go(); for (const _ of towers(this)) await go(); mall(this); await go(); opera(this); baa(this); await go(); lake(this); if (this.pool2) this.waterMesh(this.pool2.map(R => [R, H0 + 0.42, () => 1]));  fountain(this); await go(); green(this); life(this); await go(); this.beds.finish(); this.group.add(this.beds.group); this.flush(); this.pack(); this.looseM = this.group.children.filter(m => m.isMesh && !m.isInstancedMesh && m.geometry.userData.keep); this.looseM.push(...this.beds.group.children.filter(m => m.name === 'клумбы'));
    // ночные линии венцов
    const L = this.led; for (const [W, y] of this.crownL) { L.s('rib', 0xffe6c0); let p0 = -1; for (let i = 0; i < W.m; i++) { const p = W.P[i], n = W.N[i], a = L.v(p[0] + n[0] * 0.62, y - 0.16, p[1] + n[1] * 0.62, n[2], 0, n[3], 0, 0), b = L.v(p[0] + n[0] * 0.62, y + 0.16, p[1] + n[1] * 0.62, n[2], 0, n[3], 0, 1); if (p0 >= 0) { L.t(p0, a, b); L.t(p0, b, p0 + 1); } p0 = a; } }
    this.ledM = this.mesh(this.led, this.fm, false); this.led = null; if (this.signs.G.m) this.mesh(this.signs.G, this.fm, false); for (const G of this.signs.C.values()) this.nearMesh(G, this.fm, 170, false); const sg = this.signs.build(); if (sg) { this.nearSg = sg; this.group.add(sg); } this.lightMap(); this.rest(); if (sg) this.nearG.add(sg); if (this.fount) this.nearG.add(this.fount); this.D.group.add(this.group); this.group.updateMatrixWorld(true);
  }
  get D() { return this.ed.tc; }
  // деревья на месте новых зданий, виадука и площадей при поездке не показываются (в файле города остаются)
  cut(o) { if (o.tmp || !this.hit(o.x, o.z) || !/^(datep|olive|bush|palm|cypress)/.test(o.k)) return false; for (const R of [this.pads, this.hideR]) for (const r of R) if (inside(r, o.x, o.z)) return true; if (this.museum) { const m = this.museum, c = Math.cos(m.r), s = Math.sin(m.r), a = o.x - m.x, b = o.z - m.z; if (((a * c - b * s) / (m.RX + 3)) ** 2 + ((a * s + b * c) / (m.RZ + 3)) ** 2 < 1.05) return true; } return overLine(o.x, o.z); }
  // только на время игры: пальмы, машины на стоянках
  extra(add) { for (const o of this.palms || []) add({ s: 0, w: 0, d: 0, f: 0, ...o }); const r = rng(41), K = ['m_suv', 'm_bmw4', 'm_octa', 'm_golf', 'm_cruze', 'm_ceed', 'm_wagon', 'm_maz3', 'm_free']; for (const [x, z, a] of this.lots || []) if (r() < 0.78) add({ k: K[r() * K.length | 0], x, z, r: a + (r() < 0.4 ? Math.PI : 0), s: 0, w: 0, d: 0, f: 0, sc: 1, v: r() * 5 | 0 }); }
  refresh(E, cam, w, night, t) {
    const c = cam.position, far = this.gap(c) > SLEEP; if (far !== this.far) { this.far = far; this.nearG.visible = !far; if (this.beds?.L0) { this.beds.L0.m.visible = this.beds.L1.m.visible = false; this.beds.x = 1e9; } this.ey = null; } if (this.ledM) this.ledM.visible = night > 0.03;
    if (!this.ey || Math.hypot(c.x - this.ey.x, c.y - this.ey.y, c.z - this.ey.z) > (far ? 40 : 3) || !far && turned(w, this.ew)) { this.ey = { x: c.x, y: c.y, z: c.z }; this.ew = w; if (!far) this.sift(c, w); this.thinOut(c); for (const [m, b, r] of far ? this.nearF : this.near) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), d2 = dx * dx + dy * dy + dz * dz, q = m.visible ? r * 1.06 : r; m.visible = d2 < q * q; } }
    if (!far) this.beds?.refresh(cam, w, seen, turned); if (!far) for (const f of this.tickers) f(t, night, E);
  }
  dispose() { this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of this.mats || []) m.dispose(); this.fount?.material.dispose(); this.signs.dispose(); this.beds?.dispose(); this.lmT?.dispose(); this.cal?.dispose(); for (const t of this.tex || []) t.dispose(); this.near = []; }
}
for (const k of ['mesh', 'nearMesh', 'part', 'flush', 'many', 'hide1', 'sift', 'pack', 'gap', 'rest', 'thinOut', 'loose']) Du.prototype[k] = District.prototype[k];
void NT;
