// Готовые предметы Портофино (набор models/pfkit.glb, собран tools/pf/kits/kit.mjs): цветы, горшки, клумбы, кресла, фонари, сумки, платья.
// Каждый вид — списки экземпляров: вблизи полная модель, дальше упрощённая, потом совсем лёгкая, ещё дальше не рисуется. Авторы моделей — в подвале index.html.
import * as THREE from 'three';
import { raw, loadKit } from '../me/props.js';
import { lighter, blocky, leaves, tris, seen, caster, part } from '../me/lod.js';
import { fogHook } from '../sky.js';
import { NT } from '../tc/mat.js';

// r1 — до какого расстояния полная модель, r2 — до какого упрощённая; lod — доля треугольников и погрешность; sh — тень (sr — до какого расстояния, sc и sl — огрубление формы для тени); tint — какие краски красить цветом экземпляра
const K = {
  ger: { r1: 9, r2: 80, lod: [0.22, 0.12], sl: 0.4, sc: 0.09, r3: 38 }, hyd: { r1: 14, r2: 85, leaf: 0.4, sh: 1, sl: 0.4, sr: 34 }, cyp: { r1: 8, r2: 110, leaf: 0.17, bark: 0.3, sh: 1, sl: 0.5, sc: 0.6, sr: 40 }, clay: { r1: 7, r2: 110, cell: 0.065, sh: 1, sc: 0.1, sr: 34 }, pot2: { r1: 14, r2: 110, lod: [0.25, 0.04], sh: 1 }, urn: { r1: 24, r2: 150, lod: [0.25, 0.03], sh: 1 }, trough: { r1: 24, r2: 170, lod: [0.35, 0.03], sh: 1 },
  rattan: { r1: 13, r2: 100, lod: [0.16, 0.05], sh: 1, sc: 0.07, sr: 45 }, lamp: { r1: 30, r2: 260, lod: [0.2, 0.02], sh: 1 }, balc: { r1: 24, r2: 170, cell: 0.05, sh: 1 }, door: { r1: 20, r2: 200, cell: 0.07 },
  bag: { r1: 7, r2: 42, cell: 0.035 }, lvcase: { r1: 12, r2: 45, lod: [0.4, 0.03] }, torso: { r1: 9, r2: 50, lod: [0.25, 0.03] }, sweater: { r1: 10, r2: 55, lod: [0.25, 0.04] }, dress: { r1: 9, r2: 45, cell: 0.05 }, fold: { r1: 9, r2: 42, lod: [0.4, 0.05] },
};
const TINT = /^(bag0_Texture_[1-5]|bag1|sweater|dress|fold)/, C = new THREE.Color();
export const kitLoad = () => loadKit('pfkit').then(() => true, () => false);
export class PfKit {
  constructor(D) { this.D = D; this.L = new Map(); this.S = []; this.mats = []; this.geos = []; this.group = new THREE.Group(); }
  // n — имя, x y z — основание, a — поворот, s — размер, col — краска, sx — растяжение в ширину
  put(n, x, y, z, a = 0, s = 1, col = 0xffffff, sx = 1) { let L = this.L.get(n); if (!L) this.L.set(n, L = []); L.push([x, y, z, a, s, col, sx]); }
  // место в кадре стены: лицом наружу
  at(n, F, u, v, d, a = 0, s = 1, col, sx) { const q = F.p(u, v, d); this.put(n, q[0], q[1], q[2], Math.atan2(F.nx, F.nz) + a, s, col, sx); }
  mat(m, tint) {
    const c = m.clone(), U = { uNt: NT, ...this.D.L }, gl = /glass/i.test(m.name) && /^lamp/.test(m.name); c.userData = {}; c.envMapIntensity = 0.6; if (tint) { c.color.setHex(0xffffff); if (!/bag0/.test(m.name)) c.userData.gray = 1; } if (gl) { c.transparent = false; c.depthWrite = true; c.color.setHex(0x9aa2a0); c.roughness = 0.12; } if (c.alphaTest) c.side = THREE.DoubleSide; const gray = c.userData.gray;
    c.onBeforeCompile = sh => { fogHook(sh); Object.assign(sh.uniforms, U); sh.vertexShader = 'varying vec3 vPw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec4 q = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vPw = (modelMatrix * q).xyz; }');
      sh.fragmentShader = 'uniform sampler2D uLM; uniform vec4 uLMr; uniform float uNt; varying vec3 vPw;\n#define NO_CLM\n' + sh.fragmentShader
        .replace('#include <map_fragment>', gray ? '#ifdef USE_MAP\n { vec4 t = texture2D(map, vMapUv); float l = dot(t.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb *= clamp(l / GRAY, 0.35, 1.7); diffuseColor.a *= t.a; }\n#endif' : '#include <map_fragment>')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n { vec3 lm = texture2D(uLM, (vPw.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 1.9; }${gl ? '\n totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNt * 2.6;' : ''}`);
      if (gray) sh.fragmentShader = sh.fragmentShader.replace(/GRAY/g, /sweater/.test(m.name) ? '0.1' : /bag1/.test(m.name) ? '0.03' : '0.4'); };
    c.customProgramCacheKey = () => 'pfk' + (gray ? m.name : '') + gl; this.mats.push(c); return c;
  }
  build() {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
    for (const [n, L] of this.L) {
      const P = raw('pfkit', n), o = K[n.replace(/\d$/, '')]; if (!P || !o) { console.warn('набор: нет ' + n); continue; } const N = L.length, A = new Float32Array(N * 16), H = new Float32Array(N * 3); L.forEach(([x, y, z, a, s, col, sx], i) => { M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, a), S.set(s * sx, s, s)).toArray(A, i * 16); C.setHex(col).toArray(H, i * 3); });
      const im = (g, m, tint) => { const I = new THREE.InstancedMesh(g, m, N); I.count = 0; I.visible = false; I.frustumCulled = false; I.matrixAutoUpdate = false; I.receiveShadow = true; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) I.setColorAt(0, C); this.group.add(I); return I; }, near = [], far = [], tiny = [], sh = []; let R = 0;
      for (const [g, m] of P) { g.computeBoundingSphere(); R = Math.max(R, g.boundingSphere.radius + g.boundingSphere.center.length()); const tint = TINT.test(m.name), q = this.mat(m, tint), l = tris(g) < 150 ? g : o.bark && !m.alphaTest ? blocky(g, o.bark) : o.leaf ? leaves(g, o.leaf) : o.cell ? blocky(g, o.cell) : lighter(g, ...o.lod); this.geos.push(g, l); near.push(im(g, q, tint)); far.push(im(l, q, tint)); const z = o.sc && !m.alphaTest ? blocky(l, o.sc) : o.sl && m.alphaTest ? leaves(l, o.sl) : l; if (z !== l) this.geos.push(z); if (o.sc || o.sl) tiny.push(im(z, q, tint)); if (o.sh) { const c = im(z, q, false); sh.push(caster(c)); } }
      const s = Math.max(...L.map(q => q[4] * Math.max(1, q[6]))); this.S.push({ o, A, H, N, R: R * s, near, far, tiny, sh });
    }
    this.L.clear(); return this.group;
  }
  sift(p, w) {
    for (const { o, A, H, N, R, near, far, tiny, sh } of this.S) { const a = o.r1 ** 2, e = tiny.length ? (o.r3 || 32) ** 2 : 1e9, b = o.r2 ** 2, t = (o.sr || 62) ** 2; let i1 = 0, i2 = 0, i3 = 0, i4 = 0;
      for (let i = 0; i < N; i++) { const k = i * 16, x = A[k + 12], z = A[k + 14], d = (x - p.x) ** 2 + (z - p.z) ** 2 + (A[k + 13] - p.y) ** 2; if (d > b) continue; if (sh.length && d < t) { for (const I of sh) I.instanceMatrix.array.set(A.subarray(k, k + 16), i3 * 16); i3++; } if (d > 30 && !seen(w, x, z, R + 0.6)) continue; const T = d < a ? near : d < e ? far : tiny, j = d < a ? i1++ : d < e ? i2++ : i4++; for (const I of T) { I.instanceMatrix.array.set(A.subarray(k, k + 16), j * 16); if (I.instanceColor) { const q = I.instanceColor.array, h = i * 3; q[j * 3] = H[h]; q[j * 3 + 1] = H[h + 1]; q[j * 3 + 2] = H[h + 2]; } } }
      for (const [T, n] of [[near, i1], [far, i2], [tiny, i4]]) for (const I of T) { I.count = n; I.visible = n > 0; if (n) { part(I.instanceMatrix, n * 16); if (I.instanceColor) part(I.instanceColor, n * 3); } } for (const I of sh) { I.count = i3; I.userData.on = i3 > 0; if (i3) part(I.instanceMatrix, i3 * 16); } }
  }
  dispose() { for (const s of this.S) for (const I of [...s.near, ...s.far, ...s.tiny, ...s.sh]) I.dispose(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); this.S = []; }
}
