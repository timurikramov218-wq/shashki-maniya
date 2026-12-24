// Живая зелень для предметов города: клумбы, вазоны, изгороди. Кусты — те же снимки настоящих листьев и цветов, что в «Ташкент-Сити»
// (models/flora.glb, tools/flora): купол с видом сверху и карточки с видом сбоку. Вся зелень предмета — одна сетка с одним материалом.
import * as THREE from 'three';
import { loadFlora } from '../tc/flora.js';
import { prefetchModel } from '../cars.js';
import { fogHook } from '../sky.js';
import { WIND } from '../road.js';

// ячейка картинки, размер куста (м), яркость лепестков на снимке (0 — красить весь куст), оттенок
const K = { petunia: [0, 0.302, 0.1959], daisy: [1, 0.302, 0], aster: [2, 0.302, 0.1289], salvia: [3, 0.291, 0.1538], shrub: [4, 0.347, 0, [0.36, 0.62, 0.62]], dark: [4, 0.347, 0, [0.24, 0.42, 0.42]], juniper: [5, 0.403, 0] };
export const PETAL = { pink: [0.8, 0.16, 0.42], white: [0.6, 0.585, 0.55], violet: [0.27, 0.06, 0.5], red: [0.7, 0.02, 0.035], coral: [0.85, 0.2, 0.12], lilac: [0.52, 0.36, 0.78] };
let MAT = null;
export function leafMat() {
  if (MAT) return MAT; const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  const m = MAT = new THREE.MeshStandardMaterial({ map: t, roughness: 0.72, side: THREE.DoubleSide, alphaTest: 0.42, envMapIntensity: 0.5 }); m.name = 'зелень';
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uWind = WIND;
    sh.vertexShader = 'attribute vec3 aT; attribute vec2 aL; uniform float uWind; varying vec3 vT; varying vec2 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vL = aL; transformed.x += sin(uWind * 2.1 + position.x * 3.0 + position.z * 2.0) * 0.025 * aL.y;');
    sh.fragmentShader = 'varying vec3 vT; varying vec2 vL;\n' + sh.fragmentShader.replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); vec2 dx = dFdx(vMapUv) * 1280.0, dy = dFdy(vMapUv) * 1280.0; tx.a *= 1.0 + 0.22 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-9));
        vec3 pc = tx.rgb; if (vL.x < 0.001) pc *= vT; else { float mx = max(pc.r, pc.b), pm = smoothstep(0.03, 0.2, (mx - pc.g) / (mx + pc.g + 1e-4)); pc = mix(pc, vT * clamp(dot(pc, vec3(0.3, 0.45, 0.25)) / vL.x, 0.0, 1.9) * 0.92, pm); }
        diffuseColor.rgb = min(pc * 1.3, vec3(0.72)) * (0.5 + 0.5 * vL.y); diffuseColor.a = tx.a;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => 'leaf';
  loadFlora(prefetchModel).then(P => { if (P?.im2c) { m.map = P.im2c; t.dispose(); } }).catch(e => console.warn('leaf', e)); return m;
}
// L: [x, y, z, размер, вид, цвет лепестков] — y низа куста; cards — сколько видов сбоку
export function leaves(L, cards = 3) {
  const P = [], N = [], U = [], T = [], A = [], I = [];
  L.forEach(([x, y, z, s, k, c = [1, 1, 1]], n) => {
    const [ki, d0, lum, tint] = K[k], d = d0 * s, h = d * 0.8, ry = n * 2.4 + x * 7, cr = Math.cos(ry), sr = Math.sin(ry), t = tint ? c.map((v, i) => v * tint[i]) : c, f = 0.9 + (n * 0.618 % 1) * 0.22;
    const put = (lx, ly, lz, nx, ny, nz, cell, u, v) => { P.push(x + cr * lx + sr * lz, y + ly, z - sr * lx + cr * lz); const l = Math.hypot(nx, ny, nz); N.push((cr * nx + sr * nz) / l, ny / l, (cr * nz - sr * nx) / l); U.push(((cell % 4) + Math.min(0.994, Math.max(0.006, u))) / 4, (Math.floor(cell / 4) + Math.min(0.994, Math.max(0.006, v))) / 4); T.push(t[0] * f, t[1] * f, t[2] * f); A.push(lum, Math.min(1, ly / d)); return P.length / 3 - 1; };
    let R = null; for (const [r, q, m] of [[0, 1, 1], [0.55, 0.8, 6], [0.98, 0.24, 12]]) { const row = []; for (let i = 0; i < m; i++) { const a = i / m * 6.2832, X = Math.cos(a) * r, Z = Math.sin(a) * r; row.push(put(X * d, q * h, Z * d, X * 0.8, 1, Z * 0.8, ki * 2, X * 0.5 + 0.5, Z * 0.5 + 0.5)); }
      if (R) { if (R.length === 1) for (let i = 0; i < m; i++) I.push(R[0], row[(i + 1) % m], row[i]); else for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; I.push(R[i], row[i * 2 + 1], row[i * 2], R[i], row[(i * 2 + 2) % 12], row[i * 2 + 1], R[i], R[j], row[(i * 2 + 2) % 12]); } } R = row; }
    for (let i = 0; i < cards; i++) { const a = i / cards * Math.PI + 0.3, C = Math.cos(a), S = Math.sin(a), q = i % 2, b = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([w, v]) => put(w * d * C, v * d, w * d * S, w * C * 1.6, 0.5, w * S * 1.6, ki * 2 + 1, w * 0.5 + 0.5, (1 - v + q) * 0.5)); I.push(b[0], b[1], b[2], b[0], b[2], b[3]); }
  });
  const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aT', T, 3], ['aL', A, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(I); return [g, leafMat()];
}
