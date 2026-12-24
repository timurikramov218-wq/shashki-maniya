// Дальние машины потока — все виды одним вызовом. Лёгкие копии кузовов лежат в одной таблице вершин, их раскраска — в одной картинке;
// у машины в списке — место, поворот и какой кусок таблицы рисовать. Собирается по одному виду за кадр, до этого вдали рисуются отдельные сетки.
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { blocky, tris, part } from './lod.js';

const TL = 192, NX = 6, VW = 1024, MAXT = 460;
export class Fleet {
  constructor(cap, group) { this.cap = cap; this.group = group; this.K = new Map(); this.V = []; this.n = 0; this.max = 0; this.A = new Uint8Array(TL * TL * NX * NX * 4); this.mesh = null; }
  get full() { return this.K.size >= NX * NX; }
  // один вид: сетка (кузов со стёклами и колёсами одной деталью) → не больше MAXT треугольников; картинка → плитка, в прозрачности — блеск стёкол
  add(key, g, m) {
    let q = g, cell = 0.17; while (tris(q) > MAXT && cell < 0.7) { q = blocky(g, cell); cell *= 1.22; } const P = q.attributes.position, N = q.attributes.normal, U = q.attributes.uv, I = q.index?.array, n = I ? I.length : P.count, id = this.K.size, tx = id % NX, ty = id / NX | 0, i0 = this.V.length / 4, h = v => Math.round(v * 2000) & 65535, b = v => Math.round(v * 127) & 255, uv = (v, t) => Math.round((t + Math.min(1 - 1 / TL, Math.max(1 / TL, v))) / NX * 65535);
    for (let j = 0; j < n; j++) { const i = I ? I[j] : j; this.V.push((h(P.getX(i)) | h(P.getY(i)) << 16) >>> 0, (h(P.getZ(i)) | uv(U.getX(i), tx) << 16) >>> 0, (uv(U.getY(i), ty) | b(N.getX(i)) << 16 | b(N.getY(i)) << 24) >>> 0, b(N.getZ(i))); }
    const c = this.cv ||= Object.assign(document.createElement('canvas'), { width: TL, height: TL }), x = this.cx ||= c.getContext('2d', { willReadFrequently: true }), px = t => { x.clearRect(0, 0, TL, TL); x.imageSmoothingQuality = 'high'; x.drawImage(t.image, 0, 0, TL, TL); return x.getImageData(0, 0, TL, TL).data; }, C = px(m.map), G = m.roughnessMap ? px(m.roughnessMap) : null, skin = m.customProgramCacheKey?.() === 'car-skin', W = TL * NX;
    for (let y = 0; y < TL; y++) { const v = m.map.flipY ? TL - 1 - y : y; for (let i = 0; i < TL; i++) { const s = (y * TL + i) * 4, d = ((ty * TL + v) * W + tx * TL + i) * 4, gm = G && skin ? G[s + 1] / 255 : 0, k = 1 - 0.75 * gm; for (let e = 0; e < 3; e++) this.A[d + e] = k === 1 ? C[s + e] : 255 * ((C[s + e] / 255) ** 2.2 * k) ** (1 / 2.2); this.A[d + 3] = 255 * (skin ? 0.36 + (0.07 - 0.36) * gm : G ? 0.36 * G[s + 1] / 255 : 0.36); } }
    this.K.set(key, [i0, n]); this.max = Math.max(this.max, n);
  }
  finish() {
    const h = Math.ceil(this.V.length / 4 / VW), D = new Uint32Array(VW * h * 4); D.set(this.V); this.V = null; const vt = this.vt = new THREE.DataTexture(D, VW, h, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); vt.internalFormat = 'RGBA32UI'; vt.needsUpdate = true;
    const W = TL * NX, t = this.map = new THREE.DataTexture(this.A, W, W, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry(), b = this.b = new THREE.InstancedInterleavedBuffer(new Float32Array(this.cap * 8), 8); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: this.max }, (_, i) => i), 1)); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = this.mat = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0.12 }); m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uFV = { value: vt };
      sh.vertexShader = `uniform highp usampler2D uFV; attribute vec4 iA, iB; vec3 pP, pN; vec2 pU;
void fleet() { pP = vec3(0.0, -9999.0, 0.0); pN = vec3(0.0, 1.0, 0.0); pU = vec2(0.0); if (position.x > iB.z - 0.5) return; int id = int(iB.y + position.x + 0.5); uvec4 a = texelFetch(uFV, ivec2(id % ${VW}, id / ${VW}), 0);
  vec3 p = vec3(ivec3(int(a.x << 16u) >> 16, int(a.x) >> 16, int(a.y << 16u) >> 16)) / 2000.0, n = vec3(ivec3(int(a.z << 8u) >> 24, int(a.z) >> 24, int(a.w << 24u) >> 24)) / 127.0; pU = vec2(float(a.y >> 16u), float(a.z & 65535u)) / 65535.0;
  float t = sin(iB.x), k = cos(iB.x); p.yz = vec2(p.y * k - p.z * t, p.y * t + p.z * k); n.yz = vec2(n.y * k - n.z * t, n.y * t + n.z * k); t = sin(iA.w); k = cos(iA.w); pP = vec3(p.x * k + p.z * t, p.y, p.z * k - p.x * t) + iA.xyz; pN = vec3(n.x * k + n.z * t, n.y, n.z * k - n.x * t); }
` + sh.vertexShader.replace('#include <uv_vertex>', 'fleet(); vMapUv = pU;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pN;').replace('#include <begin_vertex>', 'vec3 transformed = pP;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 ft = texture2D(map, vMapUv); diffuseColor.rgb *= ft.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ft.a;'); };
    m.customProgramCacheKey = () => 'fleet'; const q = this.mesh = new THREE.Mesh(g, m); q.name = 'дальние машины'; q.frustumCulled = false; q.matrixAutoUpdate = false; q.visible = false; this.group.add(q); this.cv = this.cx = null;
  }
  put(c) { const k = this.K.get(c.type); if (this.n >= this.cap) return; const a = this.b.array, o = this.n++ * 8; a[o] = c.x; a[o + 1] = c.y + 0.02; a[o + 2] = c.z; a[o + 3] = c.yaw; a[o + 4] = c.pit; a[o + 5] = k[0]; a[o + 6] = k[1]; }
  flush() { const q = this.mesh; if (!q) return; q.geometry.instanceCount = this.n; q.visible = this.n > 0; if (this.n) part(this.b, this.n * 8); this.n = 0; }
}
