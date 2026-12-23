// Ташкент-Сити — вывески: надписи рисуются на одной общей картинке, ночью светятся. Все названия вымышленные.
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { NT, def } from './mat.js';
import { Geo } from './kit.js';

def('logo', 'led', { md: 0, e: 1.5, dy: 0.3, dm: 0, r: 0.4 });
// эмблемы: контуры против часовой стрелки в квадрате 1 × 1 (x от −0.5 до 0.5, y от 0 до 1); c — цвет, z — насколько выступает вперёд. Все придуманы для игры.
const bez = (a, b, c, d, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / n, s = 1 - t; return [0, 1].map(k => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); }), mir = r => r.map(([x, y]) => [-x, y]).reverse(), pol = (n, r, a = 0, r2 = r) => Array.from({ length: n }, (_, i) => { const t = a + i / n * 6.28319, q = i % 2 ? r2 : r; return [Math.cos(t) * q, 0.5 + Math.sin(t) * q]; });
const petal = [...bez([0.03, 0.17], [0.34, 0.2], [0.5, 0.5], [0.44, 0.93]), ...bez([0.44, 0.93], [0.36, 0.72], [0.24, 0.56], [0.03, 0.5])], leaf = [...bez([0.02, 0], [0.16, 0.02], [0.3, 0.07], [0.36, 0.2]), ...bez([0.36, 0.2], [0.2, 0.17], [0.1, 0.14], [0.02, 0.11])];
export const TULIP = [{ c: 0x16b8a8, r: petal }, { c: 0x16b8a8, r: mir(petal) }, { c: 0x7be8da, z: 0.03, r: [...bez([0, 0.17], [0.17, 0.42], [0.17, 0.72], [0, 1]), ...bez([0, 1], [-0.17, 0.72], [-0.17, 0.42], [0, 0.17])] }, { c: 0x0f8f86, r: leaf }, { c: 0x0f8f86, r: mir(leaf) }];
const hx = pol(6, 0.5, Math.PI / 6), gp = (a, b, c, d) => { const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; return [a, b, c, d].map(p => [m[0] + (p[0] - m[0]) * 0.92, m[1] + (p[1] - m[1]) * 0.92]); }, o0 = [0, 0.5];
export const CUBE = [{ c: 0x7fc4ff, r: gp(o0, hx[0], hx[1], hx[2]) }, { c: 0x2f7df2, r: gp(o0, hx[2], hx[3], hx[4]) }, { c: 0x1746b8, r: gp(o0, hx[4], hx[5], hx[0]) }];
export const STAR = [{ c: 0xe3262e, r: pol(16, 0.5, 0, 0.383), hs: [pol(16, 0.3, 0, 0.23)] }, { c: 0xffffff, z: 0.02, r: pol(4, 0.17, 0) }];
export const RHOMB = [{ c: 0xb98a3a, r: pol(4, 0.5), hs: [pol(4, 0.35)] }, { c: 0x2a2622, z: 0.02, r: pol(4, 0.25) }];

// контур без лишних точек: отклонение не больше t (в долях высоты эмблемы)
const SL = new WeakMap();
function slim(R, t) {
  if (R.length < 9) return R; let M = SL.get(R); if (!M) SL.set(R, M = new Map()); if (M.has(t)) return M.get(t); const run = (a, b, o) => { const p = R[a], q = R[b % R.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1e-9; let k = -1, m = t; for (let i = a + 1; i < b; i++) { const v = R[i], e = l < 1e-6 ? Math.hypot(v[0] - p[0], v[1] - p[1]) : Math.abs((v[0] - p[0]) * dy - (v[1] - p[1]) * dx) / l; if (e > m) { m = e; k = i; } } if (k < 0) o.push(p); else { run(a, k, o); run(k, b, o); } };
  let f = 0, fd = 0; R.forEach((v, i) => { const e = Math.hypot(v[0] - R[0][0], v[1] - R[0][1]); if (e > fd) { fd = e; f = i; } }); const o = []; run(0, f, o); run(f, R.length, o); const r = o.length > 2 ? o : R; M.set(t, r); return r;
}

export class Signs {
  constructor() { this.L = []; this.G = new Geo(1024); this.C = new Map(); }
  // мелкие эмблемы — по кварталам: вдали они не видны и не рисуются
  cell(x, z) { const k = Math.floor(x / 70) * 1000 + Math.floor(z / 70); let g = this.C.get(k); if (!g) this.C.set(k, g = new Geo(512)); return g; }
  // эмблема E на стене F: u — середина, v — низ, d — вынос, h — высота; t — толщина
  logo(E, F, u, v, d, h, o = {}) {
    const q0 = F.p(u, v, d), G = h > 2 ? this.G : this.cell(q0[0], q0[2]), t = o.t ?? h * 0.05, tl = h > 2 ? 0.0025 : 0.007; for (const { c, r: r0, hs: h0 = [], z = 0 } of E) {
      const r = slim(r0, tl), hs = h0.map(k => slim(k, tl));
      const e = d + t + z * h, all = [r, ...hs].flat(), V = p => new THREE.Vector2(p[0], p[1]), P = (p, q) => F.p(u + p[0] * h, v + p[1] * h, q), T = THREE.ShapeUtils.triangulateShape(r.map(V), hs.map(k => k.map(V))); G.s('logo', c); const i0 = G.n; for (const p of all) G.v(...P(p, e), ...F.n, p[0], p[1]);
      for (const [a, b, q] of T) { const A = all[a], B = all[b], C = all[q]; (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? G.t(i0 + a, i0 + b, i0 + q) : G.t(i0 + a, i0 + q, i0 + b); }
      G.s('metal', 0xc9ced2); r.forEach((a, i) => { const b = r[(i + 1) % r.length]; G.qn(P(a, d - 0.05), P(b, d - 0.05), P(b, e), P(a, e)); }); for (const k of hs) k.forEach((a, i) => { const b = k[(i + 1) % k.length]; G.qn(P(b, d - 0.05), P(a, d - 0.05), P(a, e), P(b, e)); });
    }
  }
  // F — стена, u — середина надписи вдоль неё, v — низ, d — вынос, h — высота букв; o: c — цвет, bg — фон, pad — поля, w — предел ширины (м), f — начертание, ff — шрифт
  add(t, F, u, v, d, h, o = {}) { this.L.push({ t, F, u, v, d, h, o }); }
  build() {
    if (!this.L.length) return null; const W = 2048, c = document.createElement('canvas'), g = c.getContext('2d'), P = [], N = [], U = [], I = [], D = new Map(), E = [];
    // сначала меряем надписи и раскладываем строками по высоте, потом рисуем: картинка нужной высоты, ничего не теряется
    for (const q of this.L) {
      const { t, h, o } = q, px = o.px || (h > 1.6 ? 84 : h > 0.34 ? 50 : h > 0.15 ? 40 : 28), font = `${o.f || '700'} ${px}px ${o.ff || 'Avenir Next, Montserrat, Segoe UI, Helvetica, Arial, sans-serif'}`, k = t + font + (o.c || '') + (o.bg || '') + (o.r || 0) + (o.ls ?? ''); let e = D.get(k);
      if (!e) { g.font = font; const ls = (o.ls ?? 0.04) * px + 'px'; try { g.letterSpacing = ls; } catch (_) { } const pd = o.bg ? (o.pad ?? 0.4) * px : 4; e = { t, o, px, font, ls, w: Math.min(W - 8, Math.ceil(g.measureText(t).width + pd * 2)), h: Math.ceil(px * 1.08 + pd * 1.2) }; D.set(k, e); E.push(e); } q.e = e;
    }
    let x = 4, y = 4, row = 0; for (const e of E.sort((a, b) => b.h - a.h || b.w - a.w)) { if (x + e.w + 4 > W) { x = 4; y += row + 6; row = 0; } e.x = x; e.y = y; x += e.w + 6; row = Math.max(row, e.h); } const H = y + row + 4 > 2048 ? 4096 : 2048; c.width = W; c.height = H; this.fill = (y + row) / H; if (this.fill > 1) console.warn('вывески не поместились', y + row);
    for (const { t, o, px, font, ls, x, y, w, h } of E) { g.font = font; try { g.letterSpacing = ls; } catch (_) { } if (o.bg) { g.fillStyle = o.bg; g.beginPath(); g.roundRect(x, y, w, h, (o.r || 0) * h); g.fill(); } g.fillStyle = o.c || '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, x + w / 2, y + h / 2 + px * 0.04, w - 4); }
    for (const q of this.L) { const { F, h, o, e } = q; let s = h / (e.px * 0.72); if (o.w) s = Math.min(s, o.w / e.w); const w = e.w * s, hh = e.h * s, up = o.w ? (h / (e.px * 0.72) - s) * e.h / 2 : 0, i = P.length / 3; for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(...F.p(q.u + a * w, q.v + up + b * hh, q.d)); N.push(...F.n); U.push((e.x + (a + 0.5) * e.w) / W, 1 - (e.y + (1 - b) * e.h) / H); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    const t = this.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I);
    const m = this.mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uNt = NT; sh.fragmentShader = 'uniform float uNt;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * (0.04 + uNt * 1.5);'); }; m.customProgramCacheKey = () => 'tc-sign';
    const M = new THREE.Mesh(G, m); M.renderOrder = 2; M.matrixAutoUpdate = false; return M;
  }
  dispose() { this.tex?.dispose(); this.mat?.dispose(); }
}
