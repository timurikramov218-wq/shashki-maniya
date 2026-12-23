// Трава для карт. Вдали — плитки, снятые сверху (газон и луг), рядом с камерой из земли растут пучки: снимки травинок, клевера,
// ромашек и одуванчиков (tools/flora/grass.py). Цвет пучка — как у земли под ним, поэтому граница между ними не видна.
// Пучки хранятся клетками 4 × 4 м по 8 байт на пучок; чем дальше клетка, тем меньше пучков из неё рисуется — плавно, без скачков.
import * as THREE from 'three';
import { fogHook } from './sky.js';
import { TEX, PHOTO } from './textures.js';
import { WIND } from './road.js';
import { seen, turned } from './me/lod.js';

const AVG = { lawn_d: '#4a5b29', meadow_d: '#4e5c29', lawn_n: '#8080ff', meadow_n: '#8080ff', tuft_d: '#000', gravel_d: '#7f7b72', gravel_n: '#8080ff' }; let load = null;
export const loadGrass = (aniso = 8) => load ||= Promise.all(Object.keys(AVG).map(async id => {
  const b64 = window.__TEX?.[id], c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = AVG[id]; g.fillRect(0, 0, 4, 4);
  const t = PHOTO[id] = new THREE.Texture(c); t.wrapS = t.wrapT = id === 'tuft_d' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = Math.min(id === 'tuft_d' ? 4 : 8, aniso); t.colorSpace = id.endsWith('_d') ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  const u = 'textures/' + id + '.webp', h = window.__H?.[u]; try { const q = await new THREE.ImageLoader().loadAsync(b64 ? 'data:image/webp;base64,' + b64 : u + (h ? '?h=' + h : '')); t.dispose(); t.image = q; t.needsUpdate = true; } catch (e) { console.warn('tex', id, e); }
}));

// тон травы по месту (p — метры): где-то зелень холоднее, где-то теплее, пятна выгоревшей
const TONE = `uniform sampler2D gMac; vec3 gTone(vec2 p) { float a = texture2D(gMac, p * 0.0043 + 0.5).r, b = texture2D(gMac, p * 0.027 + 0.21).r, c = texture2D(gMac, p * 0.0011 + 0.13).r;
  vec3 q = mix(vec3(0.76, 0.97, 0.9), vec3(1.1, 1.05, 0.88), smoothstep(0.3, 0.7, a)) * mix(0.8, 1.2, b) * mix(0.88, 1.14, c); return mix(q, q * vec3(1.42, 1.1, 0.8), smoothstep(0.5, 0.78, b * 0.55 + a * 0.45) * 0.5); }\n`;
// земля под травой: плитка в двух поворотах и масштабах — рисунок не повторяется; dx, dy — производные p (в ветвлениях обычная выборка нельзя)
const TILE = `vec3 gTile(sampler2D t, vec2 p, vec2 dx, vec2 dy, float W) { mat2 r = mat2(0.8, 0.6, -0.6, 0.8); float f = (0.25 + 0.4 * smoothstep(0.35, 0.65, textureLod(gMac, p * 0.021, 0.0).r)) * smoothstep(0.004, 0.018, min(length(dx), length(dy))), k = W * 2.37;   // крупный рисунок — только вдали
    return mix(textureGrad(t, p / W, dx / W, dy / W).rgb, textureGrad(t, r * p / k + 0.37, r * dx / k, r * dy / k).rgb, f); }
`, LAWN = TONE + TILE + 'uniform sampler2D gLd, gLn; vec3 gLawn(vec2 p) { return gTile(gLd, p, dFdx(p), dFdy(p), 1.24) * gTone(p); }\n';
// луг для общего шейдера рельефа: крупные пятна там уже есть (macro) — вторая такая же текстура не занимается (на iPad их не больше 16 на материал)
export const MEADOW = (TONE + TILE).replace('uniform sampler2D gMac;', '').replaceAll('gMac', 'macro') + 'uniform sampler2D gMd, gMn; vec3 gMead(vec2 p, vec2 dx, vec2 dy) { return gTile(gMd, p, dx, dy, 2.2) * gTone(p); }\n';
// сухая трава: зелень выгорает до соломы, кое-где остаётся живой
export const DRY = 'vec3 gDry(vec3 c, vec2 p) { float l = dot(c, vec3(0.32, 0.58, 0.1)); return mix(l * vec3(2.5, 1.98, 1.0), c * vec3(1.5, 1.15, 0.95), smoothstep(0.42, 0.7, 0.5 * (sin(p.x * 0.31 + sin(p.y * 0.23) * 1.7) * sin(p.y * 0.27 + 1.3) + 1.0)) * 0.35); }\n';
export const meadowUni = () => ({ gMd: { value: PHOTO.meadow_d }, gMn: { value: PHOTO.meadow_n } });

// газон: дворы, парк, разделительные полосы
let lawnM = null;
export function lawnMat() {
  if (lawnM) return lawnM; const m = lawnM = new THREE.MeshStandardMaterial({ roughness: 0.94 }), U = { gMac: { value: TEX.macro }, gLd: { value: PHOTO.lawn_d }, gLn: { value: PHOTO.lawn_n } }; m.userData.nl = m.userData.lawn = 1;
  m.onBeforeCompile = sh => { fogHook(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vGp;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vGp = (modelMatrix * q).xyz; }');
    sh.fragmentShader = 'varying vec3 vGp;\n' + LAWN + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = gLawn(vGp.xz);')
      .replace('#include <normal_fragment_maps>', '{ vec3 n = texture2D(gLn, vGp.xz / 1.24).xyz * 2.0 - 1.0; normal = normalize((viewMatrix * vec4(normalize(vec3(n.x * 0.9, 1.0, n.y * 0.9)), 0.0)).xyz); }'); };
  m.customProgramCacheKey = () => 'grass-lawn'; return m;
}

// ---------- пучки у камеры ----------
const C = 4, N = 384, RL = 26, RM = 48, YS = 0.0125, hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const dens = d => Math.min(1, (7 / Math.max(d, 0.1)) ** 1.1);
// o: x0, z0, size — область карты; open(x, z) → для клетки с этим углом функция (x, z, случайное) → вид + 8 · высота (0…63) или −1, высоту земли кладёт в o.Y; null — травы нет.
// tone — GLSL: vec3 gBase(vec2 p) — цвет земли; uniforms; end — добавка к свету
export class Tufts {
  constructor(o) {
    this.o = o; this.M = new Map(); this.x = 1e9; this.z = 0; this.w = null; this.miss = false; this.group = new THREE.Group(); this.n = 0;
    this.U = { uWind: WIND, uEye: { value: new THREE.Vector3() }, uCar: { value: new THREE.Vector4(1e6, 0, 0, 1) }, uBox: { value: new THREE.Vector4(o.x0, o.z0, o.size / 65536, -40) }, gTf: { value: PHOTO.tuft_d }, gMac: { value: TEX.macro }, ...o.uniforms };
    this.buf = new Uint16Array(N * 4); this.S = [this.set(3, 7000, this.mat()), this.set(1, 14000)];   // вблизи пучок из трёх, дальше — один
  }
  set(k, cap, mat = this.S0) {
    this.S0 = mat; const g = new THREE.InstancedBufferGeometry(), P = [], U = [], I = []; for (let q = 0; q < k * 2; q++) { for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, q); U.push(x * 0.5 + 0.5, y); } const i = q * 4; I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const B = new THREE.InstancedInterleavedBuffer(new Uint16Array(cap * 4), 4); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', new THREE.InterleavedBufferAttribute(B, 4, 0)); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.visible = false; m.name = 'трава'; this.group.add(m); return { g, B, m, cap, n: 0 };
  }
  mat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.94, side: THREE.DoubleSide, alphaToCoverage: true }), o = this.o;
    m.onBeforeCompile = sh => { fogHook(sh); Object.assign(sh.uniforms, this.U);
      sh.vertexShader = `uniform float uWind; uniform vec3 uEye; uniform vec4 uBox, uCar; attribute vec4 aI; varying vec4 vA; varying vec3 vT, vWp; varying vec2 vGu;\n${o.tone || TONE + 'vec3 gBase(vec2 p) { return gTone(p) * vec3(0.074, 0.108, 0.023); }\n' + (o.dry ? DRY : '')}
        float gh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n` + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
          vec3 gO = vec3(uBox.x + aI.x * uBox.z, uBox.w + aI.y * ${YS}, uBox.y + aI.z * uBox.z); float gK = mod(aI.w, 8.0), gHt = mod(floor(aI.w / 8.0), 64.0) / 63.0, gR = floor(aI.w / 512.0) / 127.0, h1 = gh(aI.xz * 0.37), h2 = fract(h1 * 57.31), h3 = fract(h1 * 131.7), h4 = fract(h1 * 293.1), dE = distance(gO, uEye), ti = floor(position.z * 0.5), cr = position.z - ti * 2.0; bool gL = gK < 3.5;
          if (ti > 0.5) { float a = h1 * 6.2832 + ti * 2.2; gO.xz += vec2(cos(a), sin(a)) * (gL ? 0.1 : 0.15) * (0.75 + 0.5 * h2); h3 = fract(h3 + ti * 0.37); h4 = fract(h4 + ti * 0.61); h1 = fract(h1 + ti * 0.29); h2 = fract(h2 + ti * 0.43); gK = (gL ? 0.0 : 4.0) + step(0.5, h4); }   // соседи пучка — простая трава
          float gS = clamp((min(1.0, pow(7.0 / max(dE, 0.1), 1.1)) * (1.0 - smoothstep(gL ? 14.0 : 32.0, gL ? ${RL.toFixed(1)} : ${RM.toFixed(1)}, dE)) - gR) * 7.0, 0.0, 1.0) * smoothstep(0.45, 1.1, dE) * (ti > 0.5 ? 1.0 - smoothstep(5.0, 8.4, dE) : 1.0);
          vGu = vec2((mod(gK, 4.0) + clamp(h2 > 0.5 ? uv.x : 1.0 - uv.x, 0.01, 0.99)) / 4.0, 1.0 - (floor(gK / 4.0) + 1.0 - clamp(uv.y, 0.01, 0.99)) / 4.0);`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3((h3 - 0.5) * 0.5, 1.0, (h4 - 0.5) * 0.5));')
        .replace('#include <begin_vertex>', `
          { vec2 d = gO.xz - uCar.xy; float u = abs(d.x * uCar.w - d.y * uCar.z), v = abs(d.x * uCar.z + d.y * uCar.w); gS *= 1.0 - 0.85 * (1.0 - smoothstep(0.85, 1.2, u)) * (1.0 - smoothstep(2.2, 2.7, v)); }   // под машиной трава примята
          float ga = h1 * 6.2832 + cr * 1.5708, gs = gS * (0.3 + gHt) * (0.8 + 0.4 * h3); if (cr > 0.5 && dE > 15.0) gs = 0.0; vec2 cw = gL ? vec2(0.085, 0.17) : vec2(0.22, 0.44); float y = position.y * cw.y * gs, wx = position.x * cw.x * gs * (1.0 + min(dE, 48.0) / 26.0);
          float sw = (sin(uWind * 1.9 + gO.x * 0.35 + gO.z * 0.22) + 0.5 * sin(uWind * 4.1 + gO.x * 1.7 + gO.z)) * 0.13; vec3 transformed = gO + vec3(cos(ga) * wx + ((h3 - 0.5) * 0.7 + sw) * y, y - 0.008, sin(ga) * wx + ((h4 - 0.5) * 0.7 + sw * 0.5) * y);
          vA = vec4(position.y, h2, gL ? 1.0 : 0.0, dE); vT = gBase(gO.xz);${o.dry ? ' if (mod(floor(aI.w / 8.0), 2.0) > 0.5) vT = gDry(vT, gO.xz);' : ''} vWp = transformed;`);
      sh.fragmentShader = `uniform sampler2D gTf; varying vec4 vA; varying vec3 vT, vWp; varying vec2 vGu;\n${o.head || ''}\n` + sh.fragmentShader.replace('#include <map_fragment>', `
          float al = texture2D(gTf, vGu - vec2(0.0, 0.5)).g; { vec2 dx = dFdx(vGu) * 1024.0, dy = dFdy(vGu) * 1024.0; al *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-9)); al = clamp((al - 0.4) / max(fwidth(al), 0.02) + 0.5, 0.0, 1.0); } if (al < 0.04) discard;
          vec3 tx = texture2D(gTf, vGu).rgb; float fl = smoothstep(0.3, 0.45, max(tx.r, tx.g)); vec3 gc = vT * min(tx / vec3(0.094, 0.143, 0.03), vec3(2.6)) * mix(0.8, 1.16, smoothstep(0.0, 0.7, vA.x)) * mix(vec3(0.95, 0.99, 0.95), vec3(1.1, 1.04, 0.96), vA.y);
          diffuseColor = vec4(mix(gc, min(tx * 1.12, vec3(0.78)), fl), al);   // цветы и колоски — своего цвета, зелень — в тон земле`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao = 0.66 + 0.34 * smoothstep(0.0, 0.5, vA.x); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= 0.25; reflectedLight.directSpecular *= 0.25; reflectedLight.directDiffuse *= 0.8 + 0.2 * ao;
          #if NUM_DIR_LIGHTS > 0
          { float b = max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction)); reflectedLight.directDiffuse *= 1.0 + 1.2 * b * b * b * vA.x; }   // против солнца травинки просвечивают
          #endif
          ${o.end || ''}`); };
    m.customProgramCacheKey = () => 'grass-tufts' + (o.key || '') + (o.dry ? 'd' : ''); return m;
  }
  clear() { this.M.clear(); this.x = 1e9; }
  // пучки клетки: места по равномерной последовательности — любая первая часть списка покрывает клетку ровно
  cell(i, j) {
    const o = this.o, x0 = o.x0 + i * C, z0 = o.z0 + j * C, F = o.open(x0, z0); if (!F) return null; const A = this.buf, a = hash(x0, z0), b = hash(z0 + 7.3, x0), ks = 65536 / o.size; let n = 0, hi = 0;
    for (let c = 0; c < N; c++) { const u = (a + c * 0.7548776662) % 1, v = (b + c * 0.569840291) % 1, r = hash(c + a * 91, b * 57), x = x0 + clamp01(u + (r - 0.5) * 0.03) * C, z = z0 + clamp01(v + ((r * 7.13) % 1 - 0.5) * 0.03) * C, k = F(x, z, (r * 31.7) % 1); if (k < 0) continue; const q = n++ * 4; A[q] = (x - o.x0) * ks; A[q + 1] = Math.max(0, (o.Y + 40) / YS); A[q + 2] = (z - o.z0) * ks; A[q + 3] = k | (c * 127 / N | 0) << 9; if ((k & 7) > 3) hi = 1; }
    return n ? { a: A.slice(0, n * 4), n, hi } : null;
  }
  // p — камера, up — её высота над землёй, w — клин обзора, car — {x, z, s, c}; ms — сколько времени можно потратить на новые клетки
  refresh(p, up, w, car, ms = 1.3) {
    const U = this.U, S = this.S; U.uEye.value.copy(p); if (car) U.uCar.value.set(car.x, car.z, car.s, car.c); else U.uCar.value.set(1e6, 0, 0, 1);
    if (up > 14 || !PHOTO.tuft_d) { for (const s of S) s.m.visible = false; this.x = 1e9; return; } if (!this.miss && Math.hypot(p.x - this.x, p.z - this.z) < 1.5 && !turned(w, this.w)) return; this.x = p.x; this.z = p.z; this.w = w; this.miss = false;
    const o = this.o, px = p.x - o.x0, pz = p.z - o.z0, L = [], m1 = Math.floor(o.size / C); for (let j = Math.max(0, Math.floor((pz - RM) / C)); j <= Math.min(m1, Math.floor((pz + RM) / C)); j++) for (let i = Math.max(0, Math.floor((px - RM) / C)); i <= Math.min(m1, Math.floor((px + RM) / C)); i++) { const x = (i + 0.5) * C, z = (j + 0.5) * C, d = Math.hypot(x - px, z - pz); if (d > RM + 2 || d > 5 && !seen(w, x + o.x0, z + o.z0, 3)) continue; L.push([d, i * 4096 + j]); } L.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now(); for (const s of S) s.n = 0; for (const [d, k] of L) { let c = this.M.get(k); if (c === undefined) { if (performance.now() - t0 > ms) { this.miss = true; continue; } c = this.cell(k >> 12, k & 4095); if (this.M.size > 2600) this.M.clear(); this.M.set(k, c); } if (!c || d > RL + 2 && !c.hi) continue;
      const e = Math.min(127, Math.ceil(dens(d - 2.9) * 127)); let a = 0, b = c.n; while (a < b) { const q = a + b >> 1; if (c.a[q * 4 + 3] >> 9 > e) b = q; else a = q + 1; } const s = S[d < 11.3 && S[0].n + a <= S[0].cap ? 0 : 1]; if (s.n + a > s.cap) break; s.B.array.set(a === c.n ? c.a : c.a.subarray(0, a * 4), s.n * 4); s.n += a; }
    for (const s of S) { s.g.instanceCount = s.n; s.m.visible = s.n > 0; if (s.n) { s.B.clearUpdateRanges(); s.B.addUpdateRange(0, s.n * 4); s.B.needsUpdate = true; } }
  }
  dispose() { this.group.parent?.remove(this.group); for (const s of this.S) s.g.dispose(); this.S0.dispose(); this.M.clear(); }
}
const clamp01 = v => v < 0 ? 0 : v > 0.9999 ? 0.9999 : v;
