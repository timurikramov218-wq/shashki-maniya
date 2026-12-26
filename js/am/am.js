// Амирсой — горный курорт в Чаткальских горах: гора, снег, трассы, канатки, шале, гостиницы. Часть района (District.subs).
// План — OpenStreetMap (ODbL), рельеф — Terrain Tiles (SRTM), данные: maps/amirsoy.json (tools/am/gen.py). Здания — по фотографиям курорта.
import * as THREE from 'three';
import { Geo, inside, rng } from '../tc/kit.js';
import { facMat, glsMat } from '../tc/mat.js';
import { District } from '../tc/district.js';
import { Signs } from '../tc/sign.js';
import { loadKit, raw } from '../me/props.js';
import { turned } from '../me/lod.js';
import { EX, GX, GZ, NV, RES, clamp } from '../me/common.js';
import { bays, inAm } from './up.js';
import { village } from './houses.js';
import { lifts } from './lifts.js';
import { slopes } from './life.js';

const SLEEP = 700, LW = 1024, LX = 990, LZ = -3168, LS = 1240;   // карта света: квадрат LS метров — долина с посёлком
const un = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
export class Am {
  id = 'am'; hit(x, z) { return inAm(x, z); }
  constructor(ed, j) {
    this.ed = ed; this.j = j; this.group = new THREE.Group(); this.group.name = 'амирсой'; for (const k of ['near', 'fl', 'sets', 'thin', 'lights', 'circ', 'tickers', 'box', 'stand']) this[k] = [];
    this.signs = new Signs(); this.led = new Geo(4096); this.L = { uLM: { value: null }, uLMr: { value: new THREE.Vector4(LX, LZ, 1 / LS, 1 / LS) }, uLMh: { value: 1 } }; this.rings = [[[1000, -3160], [EX, -3160], [EX, -1000], [1000, -1000]]]; this.plz = un(j.plz); this.polys = [[this.plz, j.yP + 0.06], ...j.park.map(([r, y]) => [un(r), y + 0.06])].map(([R, y]) => { const b = R.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]); return { R, y, b }; }); ed.ter.U.uAk.value = 1;
    const { i0, j0, ni, nj, S } = j; ed.ter.snow = this.sn = { v: (i, k) => { i -= i0; k -= j0; return i < 0 || k < 0 || i >= ni || k >= nj ? 0 : S[k * ni + i]; }, at: (x, z) => this.sn.v(Math.round((x - GX) / RES), Math.round((z - GZ) / RES)) };
  }
  // мощёные места: площадь, стоянки, посадка на канатку
  pad(x, z) { for (const p of this.polys) if (x > p.b[0] && z > p.b[1] && x < p.b[2] && z < p.b[3] && inside(p.R, x, z)) return p; return null; }
  addPad(R, y) { const X = R.map(p => p[0]), Z = R.map(p => p[1]); this.polys.push({ R, y, b: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)] }); }
  cls(x, z) { return this.pad(x, z) ? 3 : 0; } y(x, z) { return this.pad(x, z)?.y; } sunk(x, z) { return !this.pad(x, z) ? false : [[4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5]].every(([a, b]) => this.pad(x + a, z + b)) || 2; }
  h(x, z) { return this.ed.ter.h(x, z); }
  // пятно света
  light(x, z, r = 8, c = '255,196,120', k = 0.6) { this.lights.push([x, z, r, c, k]); }
  // стены домов — прямоугольники с поворотом r (как у моделей), столбы — круги
  solid(x, z, w, d, r, y, h = 12) { this.box.push([x, z, w / 2, d / 2, r, y - 3, y + h]); }
  solids(put, circ) { for (const [x, z, hw, hd, r, y0, y1] of this.box) put({ x, z, hw, hd, c: Math.cos(r), n: Math.sin(r), y0, y1 }, Math.hypot(hw, hd)); for (const [x, z, r, y, h, p] of this.circ) circ(x, z, r, y, h, p); }
  // модель из набора: список мест [x, y, z, поворот, масштаб]
  kit(name, L, r, mat) { for (const [g, m] of raw('amkit', name) || []) { if (mat) mat(m); this.many(g, m, L, r); } }
  lightMap() {
    const w = LW, c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
    for (const [x, z, r, col, k] of this.lights) { const u = (x - LX) / LS * w, v = (z - LZ) / LS * w, R = r / LS * w, q = g.createRadialGradient(u, v, 0, u, v, R); for (const [s, a] of [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.1], [1, 0]]) q.addColorStop(s, `rgba(${col},${(a * k).toFixed(3)})`); g.fillStyle = q; g.fillRect(u - R, v - R, R * 2, R * 2); }
    const a = g.getImageData(0, 0, w, w).data, o = new Uint8Array(a.length), T = Array.from({ length: 256 }, (_, i) => { const l = i / 255; return 255 * l / (1 + 0.35 * l * l); }), st = 4; for (let k = 0; k < a.length; k += 4) for (let q = 0; q < 3; q++) o[k + q] = T[a[k + q]];
    for (let j = 0; j < w; j += st) for (let i = 0; i < w; i += st) { const y = clamp(Math.round(Math.max(0, this.h(LX + (i + 2) / w * LS, LZ + (j + 2) / w * LS)) * 2), 0, 255); for (let b = 0; b < st; b++) for (let e = 0; e < st; e++) o[((j + b) * w + i + e) * 4 + 3] = y; }
    const t = new THREE.DataTexture(o, w, w); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.L.uLM.value = t; this.lmT = t; const U = this.ed.ter.U; U.uAL.value = t; U.uALr.value.copy(this.L.uLMr.value); this.lights = [];
  }
  // хребты за краем карты: тот же материал, что у земли, сетка 60 м; к кромке карты пришиты лентой с точными высотами
  ridges() {
    const { x: X, z: Z, H } = this.j.far, n = X.length, T = this.ed.ter, P = [], N = [], C = [], E = [], I = [], D = T.D, at = (i, j) => { const x = X[i], t = clamp((x - 1050 - 80 * Math.sin(Z[j] / 130)) / 520, 0, 1); return (H[j * n + i] + 16) * t * t * (3 - 2 * t) - 16; }, put = (x, y, z, nx, ny, nz, r, s) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(r, 0, 0); E.push(0, s, 0); return P.length / 3 - 1; };
    const nrm = (i, j) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(Z.length - 1, j + 1), gx = (at(b, j) - at(a, j)) / (X[b] - X[a]), gz = (at(i, d) - at(i, c)) / (Z[d] - Z[c]), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
    const V = new Int32Array(n * Z.length).fill(-1), inn = (i, j) => X[i] < EX - 1 && Z[j] > GZ + 1, v = (i, j) => { const k = j * n + i; if (V[k] < 0) { const q = nrm(i, j), h = at(i, j); V[k] = put(X[i], h, Z[j], ...q, clamp((1 - q[1]) * 3.2 - 0.25, 0, 1), clamp(h / 12, 0, 0.5)); } return V[k]; };
    for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i + 1 < n; i++) { if (X[i] < EX - 1 && Z[j] > GZ - 61 || X[i] < EX + 1 && Z[j] > GZ - 61 || inn(i, j) || inn(i + 1, j + 1) && Z[j + 1] > GZ + 1 && X[i] < EX) continue; if (Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) < -3) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); I.push(a, c, b, b, c, d); }
    // лента: ряд вершин на кромке карты и ряд через 60 м
    const strip = (m, edge, out) => { let p = null; for (let k = 0; k <= m; k++) { const [x, z, q] = edge(k), [x1, z1, h1] = out(k), nx = T.geo.attributes.normal.array, h = D[q], a = put(x, h, z, nx[q * 3], nx[q * 3 + 1], nx[q * 3 + 2], T.P[q * 4] / 255, this.sn.v(q % NV, q / NV | 0) / 255), b = put(x1, h1, z1, 0, 1, 0, 0.1, clamp(h1 / 12, 0, 0.5)); if (p) I.push(...(x === x1 ? [b, p[0], a, b, p[1], p[0]] : [p[0], a, b, p[0], b, p[1]])); p = [a, b]; } };
    const lin = (A, v0) => { let i = 0; while (i + 2 < A.length && A[i + 1] <= v0) i++; return [i, clamp((v0 - A[i]) / (A[i + 1] - A[i]), 0, 1)]; }, iE = X.findIndex(x => x > EX + 1), jN = Z.findIndex(z => z >= GZ) - 1, j1 = Math.round((-300 - GZ) / RES);
    strip(j1, k => [EX, GZ + k * RES, k * NV + NV - 1], k => { const z = GZ + k * RES, [j, t] = lin(Z, z); return [X[iE], z, at(iE, j) * (1 - t) + at(iE, j + 1) * t]; });
    const i0 = Math.round((1040 - GX) / RES); strip(NV - 1 - i0, k => [GX + (i0 + k) * RES, GZ, i0 + k], k => { const x = GX + (i0 + k) * RES, [i, t] = lin(X, x); return [x, Z[jN], at(i, jN) * (1 - t) + at(i + 1, jN) * t]; });
    { const [i, j] = [iE, jN], a = put(EX, D[NV - 1], GZ, 0, 1, 0, 0, 0.5), iL = iE - 1; void iL; const xE = lin(X, EX), b = put(EX, at(xE[0], j) * (1 - xE[1]) + at(xE[0] + 1, j) * xE[1], Z[j], 0, 1, 0, 0, 0.5), zE = lin(Z, GZ), c = put(X[i], at(i, zE[0]) * (1 - zE[1]) + at(i, zE[0] + 1) * zE[1], GZ, 0, 1, 0, 0, 0.5); I.push(b, a, c, b, c, v(i, j)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aExt', new THREE.Float32BufferAttribute(E, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Float32Array.from({ length: P.length / 3 * 2 }, (_, i) => P[(i >> 1) * 3 + (i & 1) * 2] / 9), 2)); g.setIndex(I); g.computeBoundingSphere();
    const q = this.far0 = new THREE.Mesh(g, T.mat); q.name = 'хребты'; q.matrixAutoUpdate = false; q.renderOrder = 2; this.D.group.add(q);
  }
  async build(step) {
    this.fm = facMat(false, this.L); this.cm = facMat(true, this.L); this.gl = glsMat(); this.fm2 = facMat(false, this.L); this.fm2.side = THREE.DoubleSide; this.mats = [this.fm, this.cm, this.gl, this.fm2]; const go = async () => { this.flush(); await step('Строю Амирсой…'); };
    await loadKit('amkit').catch(() => {}); this.ridges(); await go(); for (const _ of village(this)) await go(); lifts(this); await go(); slopes(this); this.flush(); this.pack();
    this.ledM = this.mesh(this.led, this.fm, false); this.led = null; if (this.signs.G.m) this.mesh(this.signs.G, this.fm, false); for (const G of this.signs.C.values()) this.nearMesh(G, this.fm, 170, false); const sg = this.signs.build(); if (sg) this.group.add(sg); this.lightMap(); this.rest(); if (sg) this.nearG.add(sg); if (this.moving) this.group.add(this.moving); this.D.group.add(this.group); this.group.updateMatrixWorld(true);
  }
  get D() { return this.ed.tc; }
  refresh(E, cam, w, night, t) {
    const c = cam.position, far = this.gap(c) > SLEEP; if (far !== this.asleep) { this.asleep = this.far = far; this.nearG.visible = !far; this.ey = null; } if (this.ledM) this.ledM.visible = night > 0.03;
    if (!this.ey || Math.hypot(c.x - this.ey.x, c.y - this.ey.y, c.z - this.ey.z) > (far ? 40 : 3) || !far && turned(w, this.ew)) { this.ey = { x: c.x, y: c.y, z: c.z }; this.ew = w; if (!far) this.sift(c, w); this.thinOut(c); for (const [m, b, r] of far ? this.nearF : this.near) { const dx = Math.max(b.min.x - c.x, 0, c.x - b.max.x), dz = Math.max(b.min.z - c.z, 0, c.z - b.max.z), dy = Math.max(b.min.y - c.y, 0, c.y - b.max.y), d2 = dx * dx + dy * dy + dz * dz, q = m.visible ? r * 1.06 : r; m.visible = d2 < q * q; } }
    if (!far) for (const f of this.tickers) f(t, night, c, w); const mv = this.gap(c) < 1500; if (this.moving.visible !== mv) this.moving.visible = mv; if (mv && (!far || (this.fr = (this.fr || 0) + 1) % 3 === 0)) for (const f of this.movers) f(t, night, c, w);
  }
  // машины гостей: свободные места на стоянках
  extra(add) { const r = rng(37), K = ['m_suv', 'm_bmw4', 'm_octa', 'm_golf', 'm_cruze', 'm_ceed', 'm_wagon', 'm_maz3', 'm_free']; for (const [q] of this.j.park) { const O = [...this.ed.objs.list.values()].filter(o => o.k.startsWith('m_') && this.has(o.x, o.z)); for (const [x, z, a] of bays(q)) if (r() < 0.75 && !O.some(o => Math.hypot(o.x - x, o.z - z) < 2.3)) add({ k: K[r() * K.length | 0], x, z, r: a + (r() < 0.4 ? Math.PI : 0), s: 0, w: 0, d: 0, f: 0, sc: 1, v: r() * 5 | 0 }); } }
  has(x, z) { return this.rings.some(R => inside(R, x, z)); }
  dispose() { if (this.ed.ter.snow === this.sn) this.ed.ter.snow = null; this.ed.ter.U.uAk.value = 0; this.ed.ter.U.uAL.value = null; this.far0?.parent?.remove(this.far0); this.far0?.geometry.dispose(); this.group.parent?.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of this.mats || []) m.dispose(); this.signs.dispose(); this.lmT?.dispose(); this.near = []; }
}
for (const k of ['mesh', 'nearMesh', 'part', 'flush', 'many', 'hide1', 'sift', 'pack', 'gap', 'rest', 'thinOut']) Am.prototype[k] = District.prototype[k];
