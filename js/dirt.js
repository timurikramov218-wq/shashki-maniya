// Грязь на машине: пыль и брызги копятся от езды (на грунте и траве — быстро, на асфальте — медленно) и ложатся как в жизни:
// больше всего на порогах, за колёсами и на корме, немного — на крыше и капоте. На мойке смывается сверху вниз.
import * as THREE from 'three';
import { DENT_FN, DENT_VERT, DENT_NORM, DENT_PAINT, DENT_GLASS, dentUniforms } from './dent.js';
const DN = `
  float dh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float dn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(dh(i), dh(i + e.yxx), f.x), mix(dh(i + e.xyx), dh(i + e.yyx), f.x), f.y), mix(mix(dh(i + e.xxy), dh(i + e.yxy), f.x), mix(dh(i + e.xyy), dh(i + e.yyy), f.x), f.y), f.z); }`;
const NOISE = `
  // k: x — сколько грязи, y — сколько из неё глины, z — докуда уже смыто (высота), w — половина длины машины
  float dirtAt(vec3 p, vec3 n, float wheel, out float mud) {
    mud = 0.0; if (uDk.x < 0.004 || abs(p.x) > 1.6 || abs(p.z) > uDk.w + 0.6 || p.y > 2.8) return 0.0;
    float a = dn(p * 2.3 + 3.0), b = dn(p * vec3(11.0, 5.0, 13.0)), c = dn(p * vec3(47.0, 26.0, 47.0)), e = dn(p * 130.0), nn = a * 0.34 + b * 0.27 + c * 0.24 + e * 0.15;
    float out_ = wheel > 0.5 ? 1.0 : smoothstep(-0.05, 0.3, dot(n, normalize(vec3(p.x * 1.4, (p.y - 0.75) * 0.6, p.z * 0.42))));
    float low = smoothstep(1.02, 0.28, p.y + (a - 0.5) * 0.55), zf = p.z / uDk.w, rear = smoothstep(-0.8, -1.0, zf) * smoothstep(1.75, 0.5, p.y) * 0.75, nose = smoothstep(0.82, 1.0, zf) * 0.3;
    float arch = 0.0; for (int i = 0; i < 2; i++) { vec2 q = vec2(p.z - uDw[i], p.y - 0.36); arch = max(arch, smoothstep(0.95, 0.4, length(q * vec2(q.x > 0.0 ? 1.7 : 0.75, 1.0)))); }
    float k = uDk.x, dust = 0.2 + 0.18 * smoothstep(0.5, 1.0, n.y), m = max(max(low * 0.9, arch * 1.05), max(rear, max(dust, nose))); if (wheel > 0.5) m = 0.62;
    m = smoothstep(1.0 - k * 1.0, 1.72 - k * 0.8, m * 0.98 + nn * 0.62) * min(1.0, 0.55 + k * 0.5) * (0.72 + 0.56 * (c * 0.6 + e * 0.4));
    float drops = smoothstep(0.74, 0.8, dn(p * vec3(26.0, 30.0, 19.0))) * smoothstep(1.5, 0.35, p.y) * smoothstep(0.25, 0.6, k) * uDk.y; m = max(m, drops * 0.9);
    m *= out_ * (1.0 - smoothstep(uDk.z - 0.22, uDk.z + 0.1, p.y + (b - 0.5) * 0.3)); mud = uDk.y * smoothstep(0.35, 0.8, m + low * 0.3); return clamp(m, 0.0, 0.94); }`;
const SKIP = /cab|seat|leather|carpet|interior|screen|dash|steer|glow|shadow|decal|plate/i;
const vert = (sh, d) => { sh.vertexShader = 'uniform mat4 uDm; varying vec3 vDp, vDn;\n' + (d ? 'uniform float uDw[2];' + DN + DENT_FN : '') + '\n' + sh.vertexShader.replace('#include <project_vertex>', `{ mat4 q = uDm * modelMatrix; vDp = (q * vec4(transformed, 1.0)).xyz; vDn = mat3(q) * normal; ${d} }\n#include <project_vertex>`); };
const dentU = (sh, D) => { const E = D.e; sh.uniforms.uDe = E.n; sh.uniforms.uDa = E.a; sh.uniforms.uDb = E.b; sh.uniforms.uDs = E.s; sh.uniforms.uDr = E.r; };
// номер, эмблемы, салон: только сдвигаются вместе с кузовом (иначе обшивка вылезет сквозь вмятину)
function dentMat(m, D) {
  if (m.userData.dirt) return; m.userData = { ...m.userData, dirt: 1 }; const base = m.onBeforeCompile, key = m.customProgramCacheKey() + '|dent'; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = function (sh, r) { base.call(m, sh, r); sh.uniforms.uDm = D.m; sh.uniforms.uDw = D.w; dentU(sh, D); vert(sh, DENT_VERT); }; m.needsUpdate = true;
}
// грязь на одном материале (кузов, карбоновые детали)
export function dirtMat(m, D, wheel) {
  if (m.userData.dirt) return; const glass = m.transparent && m.opacity < 0.95 || m.transmission > 0; m.userData = { ...m.userData, dirt: 1 }; D.n++;
  const base = m.onBeforeCompile, key = m.customProgramCacheKey() + '|dirt' + wheel + (glass ? 'g' : ''); m.customProgramCacheKey = () => key;
  m.onBeforeCompile = function (sh, r) { base.call(m, sh, r); sh.uniforms.uDk = D.k; sh.uniforms.uDw = D.w; sh.uniforms.uDm = D.m; dentU(sh, D);
    vert(sh, wheel ? '' : DENT_VERT);
    let f = 'uniform vec4 uDk; uniform float uDw[2]; varying vec3 vDp, vDn;' + DN + NOISE + (wheel ? '' : 'uniform mat3 uDr;' + DENT_FN) + '\n' + sh.fragmentShader;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${wheel ? '' : glass ? DENT_GLASS : DENT_PAINT}\nfloat dMud, dM = dirtAt(vDp, normalize(vDn), ${wheel}.0, dMud); { vec3 dc = mix(vec3(0.225, 0.165, 0.1), vec3(0.1, 0.058, 0.028), dMud) * (0.75 + 0.5 * dn(vDp * 21.0)); ${glass ? 'dM *= 0.42; diffuseColor.a = mix(diffuseColor.a, 1.0, dM * 0.8);' : ''} diffuseColor.rgb = mix(diffuseColor.rgb, dc, dM); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (wheel || glass ? '' : 'roughnessFactor = mix(roughnessFactor, 0.5, dSc);') + 'roughnessFactor = mix(roughnessFactor, 0.94, dM);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - dM;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - 0.4 * dM;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - dM;\n' + (wheel || glass ? '' : 'material.clearcoat *= 1.0 - dSc;\n') + '#endif');
    if (!wheel) f = f.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + DENT_NORM);
    sh.fragmentShader = f; };
  m.needsUpdate = true;
}
export function dirtRig(car, id) {
  const u = car.userData; if (u.dirt) return u.dirt; const len = u.len || 4.7, D = u.dirt = { k: { value: new THREE.Vector4(0, 0, 9, len / 2) }, w: { value: [len * 0.29, -len * 0.3] }, m: { value: new THREE.Matrix4() }, e: dentUniforms(), n: 0 }, seen = new Set(), W = new Set();
  // где оси: по самим колёсам, если их видно
  const zs = []; for (const g of u.wheels || []) { const o = g.isObject3D ? g : g?.m; if (!o?.isObject3D) continue; o.traverse(c => W.add(c)); let z = 0, p = o; while (p && p !== car) { z += p.position.z; p = p.parent; } zs.push(z); } if (zs.length > 1) { const a = Math.max(...zs), b = Math.min(...zs); if (a - b > 1.8 && a - b < 4.4) D.w.value = [a, b]; }
  car.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.fx) return; const wheel = W.has(o) || /wheel|tyre|tire|rim/i.test(o.name) ? 1 : 0;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || seen.has(m) || !m.isMeshStandardMaterial || SKIP.test(m.name) || m.blending !== THREE.NormalBlending || m.visible === false) continue; seen.add(m); dirtMat(m, D, wheel);
    }
  });
  car.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || W.has(o)) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !seen.has(m) && (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && m.visible !== false && !o.userData.fx) { seen.add(m); dentMat(m, D); } });
  return D;
}
// счётчик: сколько проехали и по чему; k — грязь 0…1, m — доля глины
export class Dirt {
  constructor(get, put) { this.get = get; this.put = put; this.t = 0; this.s = 0; this.o = {}; }
  load(id) { this.id = id; const v = this.get(id) || [0, 0]; this.k = v[0]; this.m = v[1]; this.cut = 9; }
  save() { this.put(this.id, this.k > 0.01 ? [+this.k.toFixed(3), +this.m.toFixed(2)] : null); }
  drive(dt, d, off, wet) {   // d — метры за шаг
    if (d <= 0 || d > 20) return; const lim = off ? 1 : 0.62, len = off ? (wet ? 640 : 1700) : wet ? 8000 : 21000; if (this.k < lim) this.k += (lim - this.k) * (1 - Math.exp(-d / len)); this.m += ((off ? 1 : wet ? 0.45 : 0.12) - this.m) * (1 - Math.exp(-d / (off ? 1200 : 36000)));
    if ((this.s += dt) > 5) { this.s = 0; this.save(); }
  }
  rinse(u) { this.cut = 2.3 - u * 2.7; }                       // смывается сверху вниз
  clean(u = 1) { this.k *= 1 - u; if (u >= 1) this.k = this.m = 0; this.cut = 9; this.save(); }
  apply(car, on = true) { const D = car.userData.dirt; if (!D) return; D.k.value.set(on ? this.k : 0, this.m, this.cut, D.k.value.w); if (on && this.k > 0.003) { const b = car.userData.body || car; b.updateWorldMatrix(true, false); D.m.value.copy(b.matrixWorld).invert(); } }
}
