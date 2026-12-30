// Ночной свет города. Лампы всех фонарей собраны в одну карту сверху (сила света на земле и высота столба), и её читают все материалы:
// асфальт, тротуар, газон, стены, деревья и машины освещены одним и тем же круглым мягким пятном, край которого не обрывается у бордюра.
// Плюс сами огни: круглое мягкое сияние вокруг каждой лампы — видно и рядом, и до самого горизонта.
import * as THREE from 'three';
import { CLM } from '../sky.js';
import { GX, GZ, GS } from './common.js';

const N = 1536, PX = GS / N, HB = 60, HK = 440;   // точек на карту, метров в точке; высота хранится как (y + 60) / 440
// лампа над землёй на высоте h: сила света по земле на расстоянии d (у края сходит на нет)
const fall = (d2, h2, R2) => { const q = d2 + h2, k = 1 - d2 / R2; return h2 * Math.sqrt(h2) / (q * Math.sqrt(q)) * k * k; };

export class CityLight {
  constructor() { this.E = new Float32Array(N * N); this.Y = new Float32Array(N * N); this.data = new Uint8Array(N * N * 2);
    const t = this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 2;
    this.pts = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uH: { value: 800 }, uFar: { value: 3000 } },
      // сияние придвинуто к глазу, чтобы не резалось о плафон; чем дальше, тем слабее, но точка не пропадает
      vertexShader: 'attribute float aS; uniform float uH, uFar; varying vec2 vF; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); float d = length(p.xyz); p.xyz *= max(0.0, 1.0 - 0.7 / d); gl_Position = projectionMatrix * p; float s = aS * uH * projectionMatrix[1][1] / d; gl_PointSize = clamp(s, 3.0, 420.0); vF = vec2(min(1.0, s / 3.0), exp(-d / uFar)); }',
      fragmentShader: 'uniform float uK; varying vec2 vF; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float e = 1.0 - r, g = e * e * e * 0.16 + exp(-r * r * 90.0) * 1.5; gl_FragColor = vec4(vec3(1.0, 0.76, 0.46) * g * uK * vF.x * vF.y, 1.0); }' }));
    this.pts.frustumCulled = false; this.pts.matrixAutoUpdate = false; this.pts.renderOrder = 3; this.pts.visible = false; this.pts.name = 'огни'; }
  // L: [x, y земли, z, высота лампы, сила, радиус, размер сияния]
  set(L) {
    this.L = L; const { E, Y, data } = this; E.fill(0); Y.fill(0); const P = [], S = [];
    for (const [x, y, z, h, k, R, s] of L) {
      const u = (x - GX) / PX - 0.5, v = (z - GZ) / PX - 0.5, r = R / PX, h2 = h * h, R2 = R * R; P.push(x, y + h, z); S.push(s);
      for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(N - 1, v + r); j++) for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(N - 1, u + r); i++) { const d2 = ((i - u) ** 2 + (j - v) ** 2) * PX * PX; if (d2 >= R2) continue; const e = k * fall(d2, h2, R2), q = j * N + i; E[q] += e; Y[q] += e * y; } }
    for (let q = 0; q < N * N; q++) { const e = E[q]; data[q * 2] = Math.min(255, Math.sqrt(e / 3) * 255); if (e > 0) Y[q] /= e; }
    // высота нужна и рядом с пятном: иначе на его краю она тянулась бы к нулю
    for (let q = 0; q < N * N; q++) { let y = Y[q]; if (E[q] === 0) { const a = q > 0 && E[q - 1] > 0 ? Y[q - 1] : q + 1 < N * N && E[q + 1] > 0 ? Y[q + 1] : q >= N && E[q - N] > 0 ? Y[q - N] : q + N < N * N && E[q + N] > 0 ? Y[q + N] : 0; y = a; } data[q * 2 + 1] = Math.max(0, Math.min(255, (y + HB) / HK * 255)); }
    this.tex.needsUpdate = true; const g = this.pts.geometry; g.dispose(); const n = this.pts.geometry = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); n.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); this.n = L.length;
  }
  // лампы вокруг точки погасли или загорелись снова: пересчитывается только их пятно
  cut(x, z, R, on) {
    const { E, Y, data, L } = this; if (!L) return; let x0 = N, z0 = N, x1 = -1, z1 = -1; const S = this.pts.geometry.attributes.aS; L.forEach((l, i) => { if (Math.hypot(l[0] - x, l[2] - z) > R) return; l.off = !on; S.setX(i, on ? l[6] : 0); const u = (l[0] - GX) / PX - 0.5, v = (l[2] - GZ) / PX - 0.5, r = l[5] / PX; x0 = Math.min(x0, Math.max(0, Math.ceil(u - r))); x1 = Math.max(x1, Math.min(N - 1, Math.floor(u + r))); z0 = Math.min(z0, Math.max(0, Math.ceil(v - r))); z1 = Math.max(z1, Math.min(N - 1, Math.floor(v + r))); }); if (x1 < x0) return; S.needsUpdate = true;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) E[j * N + i] = Y[j * N + i] = 0;
    for (const l of L) { if (l.off) continue; const u = (l[0] - GX) / PX - 0.5, v = (l[2] - GZ) / PX - 0.5, r = l[5] / PX, h2 = l[3] * l[3], R2 = l[5] * l[5]; for (let j = Math.max(z0, Math.ceil(v - r)); j <= Math.min(z1, v + r); j++) for (let i = Math.max(x0, Math.ceil(u - r)); i <= Math.min(x1, u + r); i++) { const d2 = ((i - u) ** 2 + (j - v) ** 2) * PX * PX; if (d2 >= R2) continue; const e = l[4] * fall(d2, h2, R2), q = j * N + i; E[q] += e; Y[q] += e * l[1]; } }
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const q = j * N + i, e = E[q]; data[q * 2] = Math.min(255, Math.sqrt(e / 3) * 255); if (e > 0) { Y[q] /= e; data[q * 2 + 1] = Math.max(0, Math.min(255, (Y[q] + HB) / HK * 255)); } } this.tex.needsUpdate = true;
  }
  // каждый кадр: ночь 0…1, высота экрана в точках
  tick(night, H, fogFar) { CLM.tex.value = this.tex; CLM.rect.value.set(GX, GZ, 1 / GS, this.n ? night * 1.45 : 0); const U = this.pts.material.uniforms; U.uK.value = night * 1.35; U.uH.value = H * 0.5; U.uFar.value = Math.max(300, fogFar * 0.55); this.pts.visible = night > 0.01 && !!this.n; }
  off() { CLM.rect.value.w = 0; this.pts.visible = false; }
  dispose() { this.off(); this.tex.dispose(); this.pts.geometry.dispose(); this.pts.material.dispose(); this.pts.parent?.remove(this.pts); if (CLM.tex.value === this.tex) CLM.tex.value = null; }
}
