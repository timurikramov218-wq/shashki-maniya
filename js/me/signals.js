// Светофоры: модель игрока (стойка со стрелой, секции на стойке и над полосами, пешеходная секция). Горят по-настоящему:
// красный, жёлтый, зелёный по общему времени — по тем же сигналам едет поток. Вдали — простая копия, все одним вызовом.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fogHook } from '../sky.js';
import { lighter, seen, turned, part } from './lod.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const COL = 'vec3 sc = li < 0.5 ? vec3(1.0, 0.02, 0.012) : (li < 1.5 ? vec3(1.0, 0.4, 0.01) : vec3(0.06, 1.0, 0.42));';
const PHASE = 'float t = mod(uSigT + vSo * 14.0, 28.0), st = t < 10.5 ? 2.0 : (t < 13.2 ? 1.0 : 0.0);';

export class Signals {
  constructor(ed, time) { this.ed = ed; this.T = time; this.group = new THREE.Group(); this.items = []; this.w = null; this.e = { x: 1e9, y: 0, z: 0 }; }
  hook(m, key, vs, fs) {
    m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uSigT = this.T; sh.vertexShader = 'attribute float aSo; varying float vSo; varying vec3 vLP;\n' + vs[0] + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSo = aSo; vLP = position;' + vs[1]);
      sh.fragmentShader = 'uniform float uSigT; varying float vSo; varying vec3 vLP;\n' + fs[0] + sh.fragmentShader.replace('#include <emissivemap_fragment>', fs[1]); }; m.customProgramCacheKey = () => key; return m;
  }
  build() {
    const src = this.ed.road.propKit()?.tlight; if (this.near || !src) return !!this.near;
    const g = mergeGeometries(src.parts.map(([q]) => { const o = q.clone(); for (const k in o.attributes) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; })), m = src.parts[0][1].clone();
    // секции одинаковой высоты: на стойке с 2.85 м, над полосами с 5.40 м; ниже — пешеходная
    this.hook(m, 'sig-near', ['', ''], ['', `{ ${PHASE} vec3 em = texture2D(emissiveMap, vEmissiveMapUv).rgb; float E = smoothstep(0.12, 0.45, max(em.r, max(em.g, em.b))), li, want = st, y = vLP.y;
      if (y < 2.86) { li = y > 2.52 ? 0.0 : 2.0; want = st < 0.5 ? 2.0 : 0.0; } else { y = y > 5.0 ? y - 2.55 : y; li = y > 3.685 ? 0.0 : (y > 3.365 ? 1.0 : 2.0); }
      float on = 1.0 - step(0.5, abs(li - want)), hi = step(5.0, vLP.y), mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
      // над полосами: стрелка из текстуры и круглая линза рядом с ней (в текстуре она погашена) — горят вместе
      float cy = li < 0.5 ? 3.812 : (li < 1.5 ? 3.494 : 3.181), disc = hi * (1.0 - smoothstep(0.092, 0.108, length(vec2(vLP.x - 4.606, y - cy))));
      float off = max(E, smoothstep(0.06, 0.2, mx - mn) * step(2.1, vLP.y)), g = max(em.r, max(em.g, em.b)); E = max(E, disc); g = max(g, disc * (0.55 + 0.45 * smoothstep(0.02, 0.2, mx))); ${COL} diffuseColor.rgb *= mix(1.0, 0.06, off); totalEmissiveRadiance = sc * E * (on * (1.4 + 2.2 * g) + 0.012); }`]);
    this.near = [g, m]; this.mid = [lighter(g, 0.28, 0.05), m]; return true;
  }
  far() {
    if (this.farP) return this.farP; const P = [], N = [], C = [], L = [], box = (w, h, d, x, y, z, c) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z); P.push(...b.attributes.position.array); N.push(...b.attributes.normal.array); for (let i = 0; i < b.attributes.position.count; i++) { C.push(...c); L.push(-1); } }, lens = (x, y, z, f, i) => { const r = 0.12, q = [[-r, -r], [r, -r], [r, r], [-r, -r], [r, r], [-r, r]]; for (const [a, b] of q) { P.push(x + a * f, y + b, z); N.push(0, 0, f); C.push(0, 0, 0); L.push(i); } };
    const G = [0.23, 0.27, 0.34], K = [0.02, 0.025, 0.05]; box(0.14, 6.9, 0.14, 0, 3.45, 0, G); box(4.8, 0.1, 0.1, 2.4, 6.7, 0, G); for (const [x, y, w] of [[0, 3.5, 0.6], [4.76, 6.05, 0.95]]) for (const f of [1, -1]) { box(w, 1.25, 0.16, x, y, f * 0.26, K); for (const dx of w > 0.7 ? [-0.24, 0.24] : [0]) for (let i = 0; i < 3; i++) lens(x + dx, y + 0.34 - i * 0.33, f * 0.35, f, i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aLi', new THREE.Float32BufferAttribute(L, 1));
    const m = this.hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), 'sig-far', ['attribute float aLi; varying float vLi;\n', ' vLi = aLi;'], ['varying float vLi;\n', `if (vLi > -0.5) { float li = floor(vLi + 0.5); ${PHASE} ${COL} totalEmissiveRadiance = sc * ((1.0 - step(0.5, abs(li - st))) * 3.6 + 0.02); }`]);
    return this.farP = [g, m];
  }
  mesh(i, [g0, m], cap) { const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); if (g0.index) g.setIndex(g0.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('aSo', a); const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.castShadow = i === 1; im.receiveShadow = true; im.userData.so = a; this.group.add(im); return im; }
  // сбитый светофор: погасшая модель; с места убирается по координатам
  fallen() { return this.near ? [[this.near[0], this.offM ||= new THREE.MeshStandardMaterial({ map: this.near[1].map, normalMap: this.near[1].normalMap, roughness: 0.6, metalness: 0.2 })]] : null; }
  hide(x, z, h) { for (const o of this.items) if (Math.hypot(o.x - x, o.z - z) < 0.2) o.off = h; this.e.x = 1e9; }
  // items: { x, y, z, r, so }
  set(items) { this.items = items; this.e.x = 1e9; }
  refresh(e, w) {
    const kit = this.build(); if (kit !== this.kit) { this.kit = kit; this.cap = 0; } else if (Math.hypot(e.x - this.e.x, e.y - this.e.y, e.z - this.e.z) < 5 && !turned(w, this.w)) return; this.e = { x: e.x, y: e.y, z: e.z }; this.w = w;
    const n = this.items.length; if (n > (this.cap || 0) || !this.ims) { for (const im of this.ims || []) if (im) { this.group.remove(im); im.dispose(); } this.cap = Math.max(16, 2 ** Math.ceil(Math.log2(n + 1))); this.ims = [kit && this.near, kit && this.mid, this.far()].map((p, i) => p ? this.mesh(i, p, this.cap) : null); }
    const c = [0, 0, 0]; for (const o of this.items) { if (o.off) continue; const d = Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z); if (d > 1500 || d > 60 && !seen(w, o.x, o.z, 8)) continue; const i = !kit ? 2 : d < 38 ? 0 : d < 130 ? 1 : 2, im = this.ims[i]; M4.compose(V.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.r), ONE); im.setMatrixAt(c[i], M4); im.userData.so.setX(c[i]++, o.so); }
    this.ims.forEach((im, i) => { if (!im) return; im.count = c[i]; im.visible = c[i] > 0; if (c[i]) { part(im.instanceMatrix, c[i] * 16); part(im.userData.so, c[i]); } if (i === 0) im.castShadow = true; });
  }
}
