// Ташкент-Сити — вывески: надписи рисуются на одной общей картинке, ночью светятся. Все названия вымышленные.
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { NT } from './mat.js';

export class Signs {
  constructor() { this.L = []; }
  // F — стена, u — середина надписи вдоль неё, v — низ, d — вынос, h — высота букв; o: c — цвет, bg — фон, pad — поля, w — предел ширины, f — начертание
  add(t, F, u, v, d, h, o = {}) { this.L.push({ t, F, u, v, d, h, o }); }
  build() {
    if (!this.L.length) return null; const W = 2048, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), P = [], N = [], U = [], I = []; let x = 4, y = 4, row = 0; const D = new Map();
    for (const q of this.L) {
      const { t, F, h, o } = q, px = o.px || (h > 1.6 ? 84 : 52), font = `${o.f || '700'} ${px}px ${o.ff || 'Avenir Next, Montserrat, Segoe UI, Helvetica, Arial, sans-serif'}`, k = t + font + (o.c || '') + (o.bg || '') + (o.r || 0); let e = D.get(k);
      if (!e) { g.font = font; try { g.letterSpacing = (o.ls ?? 0.04) * px + 'px'; } catch (_) { } const pd = o.bg ? (o.pad ?? 0.4) * px : 4, w = Math.min(W - 8, Math.ceil(g.measureText(t).width + pd * 2)), hh = Math.ceil(px * 1.08 + pd * 1.2); if (x + w + 4 > W) { x = 4; y += row + 6; row = 0; } if (y + hh > H) continue; if (o.bg) { g.fillStyle = o.bg; g.beginPath(); g.roundRect(x, y, w, hh, (o.r || 0) * hh); g.fill(); } g.fillStyle = o.c || '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, x + w / 2, y + hh / 2 + px * 0.04, w - 4); e = { x, y, w, h: hh, px }; D.set(k, e); x += w + 6; row = Math.max(row, hh); }
      const s = h / (e.px * 0.72), w = e.w * s, hh = e.h * s, i = P.length / 3; for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(...F.p(q.u + a * w, q.v + b * hh, q.d)); N.push(...F.n); U.push((e.x + (a + 0.5) * e.w) / W, 1 - (e.y + (1 - b) * e.h) / H); } I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const t = this.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I);
    const m = this.mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uNt = NT; sh.fragmentShader = 'uniform float uNt;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * (0.04 + uNt * 1.5);'); }; m.customProgramCacheKey = () => 'tc-sign';
    const M = new THREE.Mesh(G, m); M.renderOrder = 2; M.matrixAutoUpdate = false; return M;
  }
  dispose() { this.tex?.dispose(); this.mat?.dispose(); }
}
