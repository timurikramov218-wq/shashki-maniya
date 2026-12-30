// Живые деревья и кусты «Ташкент-Сити». Файл models/flora.glb (собирает tools/flora) хранит скелеты деревьев и карточки веток,
// снятые с отсканированных листьев; здесь из них строятся сетки трёх уровней: вблизи — полная крона, дальше — облегчённая,
// вдали — картинки, снятые с тех же деревьев с восьми сторон (цвет и нормали, поэтому свет на них настоящий).
import { slim } from '../mem.js';
import * as THREE from 'three';
import { shut, turn, PACE } from '../me/lod.js';
import { NT, LM } from './mat.js';
import { Geo } from './kit.js';
import { gpuOnly } from '../mem.js';

const T0 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), P0 = new THREE.Vector3(), S0 = new THREE.Vector3(), YA = new THREE.Vector3(0, 1, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NAZ = 8, BC = 3.2, BF = 7;   // сколько сторон у дальней картинки; ширина плавной смены уровней, м
let PACK = null;
async function image(bytes) { const b = new Blob([bytes], { type: 'image/webp' }), u = URL.createObjectURL(b); try { const im = new Image(); im.src = u; await im.decode(); return im; } catch (e) { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } finally { setTimeout(() => URL.revokeObjectURL(u), 4000); } }
export async function loadFlora(get) {
  if (PACK) return PACK; const buf = await get('flora', 'models/flora.glb'), h = new DataView(buf), n = h.getUint32(4, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), o = 8 + n, raw = ([a, l]) => new Uint8Array(buf, o + a, l), i16 = ([a, l]) => new Int16Array(buf.slice(o + a, o + a + l));
  const im = {}; await Promise.all(Object.keys(J.img).map(async k => { im[k] = await image(raw(J.img[k])); }));
  const tex = (i, srgb) => { const t = new THREE.Texture(i); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
  // кора — слоями: каждый слой повторяется сам по себе, без швов
  const layers = (i, srgb) => { const w = i.width, d = Math.round(i.height / w), c = document.createElement('canvas'); c.width = w; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, w, i.height).data.buffer), w, w, d); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; c.width = 0; return gpuOnly(t); };
  PACK = { J, i16, raw, buf, im, c: tex(im.atlas_c, 1), n: tex(im.atlas_n), bc: layers(im.bark_c, 1), bn: layers(im.bark_n), im2c: im.clump_c && tex(im.clump_c, 1), im2n: im.clump_n && tex(im.clump_n), bedC: im.bed_c && layers(im.bed_c, 1), bedN: im.bed_n && layers(im.bed_n), cards: Object.values(J.cards).sort((a, b) => a[0] - b[0]) }; for (const k in im) delete im[k]; return PACK;
}

// ---------- сетки ----------
const CORE = { thuja: [0.02, 0.036, 0.013], spruce: [0.07, 0.108, 0.094], box: [0.014, 0.026, 0.008], barber: [0.03, 0.006, 0.009], privet: [0.045, 0.06, 0.008] };
class Buf { constructor(k) { this.k = k; this.a = {}; for (const q in k) this.a[q] = []; this.I = []; this.n = 0; }
  geo() { const g = new THREE.BufferGeometry(); for (const q in this.k) g.setAttribute(q, new THREE.BufferAttribute(new Float32Array(this.a[q]), this.k[q])); g.setIndex(this.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.I), 1) : new THREE.BufferAttribute(new Uint16Array(this.I), 1)); g.computeBoundingSphere(); return g; } }
// ствол и ветви: трубки по цепочкам, чем тоньше ветка — тем меньше граней; min — самые тонкие не строятся
function barkGeo(P, name, lod) {
  const t = P.J.trees[name], A = P.i16(t.ch), b = new Buf({ position: 3, normal: 3, uv: 2, aB: 4 }), V = (p, n, u, v, c, l) => { b.a.position.push(p[0], p[1], p[2]); b.a.normal.push(n[0], n[1], n[2]); b.a.uv.push(u, v); b.a.aB.push(c[0], c[1], c[2], l); return b.n++; }, min = [0, 0.019, 0.032][lod]; let o = 0, first = true;
  while (o < A.length) { const n0 = A[o++], N = []; for (let i = 0; i < n0; i++, o += 5) if (!lod || i === 0 || i === n0 - 1 || (i % 2 === 0 && (A[o + 3] > 90 || i < 3))) N.push([A[o] / 1000, A[o + 1] / 1000, A[o + 2] / 1000, A[o + 3] / 1e4, A[o + 4] / 1000]); const n = N.length; const R = N[0][3]; if (R < min && !first) continue; const sd = lod === 2 ? (R > 0.06 ? 5 : 3) : lod ? (R > 0.07 ? 6 : R > 0.03 ? 4 : 3) : R > 0.1 ? 11 : R > 0.05 ? 8 : R > 0.022 ? 5 : R > 0.009 ? 4 : 3, turns = first ? Math.max(1, Math.round(6.283 * R / 0.62)) : clamp(6.283 * R / 0.62, 0.12, 1); first = false;
    // подвижная рамка вдоль ветки — трубка не перекручивается
    let u = null, L = null, s = 0; for (let i = 0; i < n; i++) { const p = N[i], q = N[Math.min(n - 1, i + 1)], r = N[Math.max(0, i - 1)]; let d = [q[0] - r[0], q[1] - r[1], q[2] - r[2]], l = Math.hypot(...d) || 1; d = d.map(v => v / l); if (!u) u = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = [u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]; l = Math.hypot(...u) || 1; u = u.map(v => v / l); const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; if (i) s += Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) * (i < n - 1 ? 1 : 1); const row = [], ao = 0.5 + 0.5 * p[4], c = [ao, ao, ao];
      for (let j = 0; j <= sd; j++) { const a = j / sd * 6.2832, x = Math.cos(a), y = Math.sin(a), m = [u[0] * x + w[0] * y, u[1] * x + w[1] * y, u[2] * x + w[2] * y]; row.push(V([p[0] + m[0] * p[3], p[1] + m[1] * p[3], p[2] + m[2] * p[3]], m, j / sd * turns, s / 0.62, c, t.bk)); } if (L) for (let j = 0; j < sd; j++) b.I.push(L[j], row[j + 1], L[j + 1], L[j], row[j], row[j + 1]); L = row; } }
  // тёмное ядро плотных крон: сквозь тую и самшит не видно неба
  if (t.core) { const C = t.core, col = CORE[Object.keys(CORE).find(k => name.startsWith(k))] || CORE.box, sd = lod ? 6 : 9; let L = null; for (const p of C) { const row = []; for (let j = 0; j <= sd; j++) { const a = j / sd * 6.2832, x = Math.cos(a), z = Math.sin(a); row.push(V([p[0] + x * p[3], p[1], p[2] + z * p[3]], [x * 0.94, 0.34, z * 0.94], 0, 0, col, 9)); } if (L) for (let j = 0; j < sd; j++) b.I.push(L[j], row[j + 1], L[j + 1], L[j], row[j], row[j + 1]); L = row; } }
  return b.n ? b.geo() : null;
}
// листва: каждая карточка — сложенный по середине лист (вблизи) или плоский четырёхугольник. keep — доля карточек, k — во сколько крупнее
function leafGeo(P, name, keep, k, fold) {
  const t = P.J.trees[name], A = P.i16(t.ca), W = 16, n = Math.max(6, Math.round(t.n * keep)), b = new Buf({ position: 3, normal: 3, aS: 3, aD: 3, uv: 2, aA: 4 }), ord = []; for (let i = 0; i < n; i++) { const o = i * W; ord.push([Math.hypot(A[o] + A[o + 3] * A[o + 12] / 65534, (A[o + 1] - t.H * 550) * 0.8, A[o + 2] + A[o + 5] * A[o + 12] / 65534), o]); } ord.sort((x, y) => y[0] - x[0]);   // снаружи внутрь: внутренние ветки чаще закрыты и не красятся зря
  for (const [, o] of ord) { const v = j => A[o + j], p = [v(0) / 1000, v(1) / 1000, v(2) / 1000], d = [v(3), v(4), v(5)].map(q => q / 32767), f = [v(6), v(7), v(8)].map(q => q / 32767), ln = [v(9), v(10), v(11)].map(q => q / 32767), s0 = v(12) / 1000, s = s0 * k, a0 = v(13) / 1000, a1 = v(14) / 1000, [ci, fx, fy, fq] = P.cards[v(15)], cx = ci % 4 / 4, cy = Math.floor(ci / 4) / 4, sd = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], ph = (o * 0.618) % 1, hue = (o * 0.7548) % 1, S = s / fq * 1.0, i0 = b.n, e = 0.012;
    const x0 = fx * S, y0 = fy * S - (s - s0) * 0.35, cols = fold ? [0, 0.5, 1] : [0, 1], dz = fold * s * 0.5;
    for (const v of [0, 1]) for (const u of cols) { const x = x0 + u * s, y = y0 + v * s, z = u === 0.5 ? dz : 0, ao = a0 + (a1 - a0) * v; for (let c = 0; c < 3; c++) b.a.position.push(p[c] + sd[c] * x + d[c] * y + f[c] * (z - dz * 0.5)); const sg = u === 0.5 ? 0 : u ? 1 : -1; b.a.normal.push(...[0, 1, 2].map(c => ln[c] + sd[c] * sg * 0.18 + d[c] * (v - 0.4) * 0.3)); b.a.aS.push(...sd); b.a.aD.push(...d); b.a.uv.push(cx + (e + u * (1 - 2 * e)) / 4, cy + (1 - e - v * (1 - 2 * e)) / 4); b.a.aA.push(ao, ph, v, hue); b.n++; }
    const m = cols.length; for (let j = 0; j < m - 1; j++) b.I.push(i0 + j, i0 + j + 1, i0 + m + j + 1, i0 + j, i0 + m + j + 1, i0 + m + j); }
  return b.geo();
}

// ---------- материалы ----------
const HASH = 'float hsh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';
// свет сквозь лист: солнце с обратной стороны и мягкий край
const LEAFLIGHT = `#include <lights_physical_pars_fragment>
void RE_Leaf(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
  RE_Direct_Physical(L, gp, gn, gv, gc, m, r); float nl = dot(gn, L.direction), b = max(dot(-gv, L.direction), 0.0), w = clamp((0.45 - nl) / 1.45, 0.0, 1.0); vec3 t = m.diffuseColor * vec3(1.55, 1.3, 0.42) + vec3(0.004, 0.006, 0.0);
  r.directDiffuse += L.color * RECIPROCAL_PI * t * (w * 0.42 + b * b * b * b * 0.8 * uThr);
}
#undef RE_Direct
#define RE_Direct RE_Leaf`;
const FADEV = `{ vec3 io = instanceMatrix[3].xyz; float k = length(instanceMatrix[0].xyz), d = distance(io.xz, uEye.xz); vec2 R = uLod * clamp(k, 0.35, 1.3);
 #if LODK == 0
 vFade = vec2(1.0, 1.0 - smoothstep(R.x, R.x + ${BC.toFixed(1)}, d));
 #elif LODK == 1
 vFade = vec2(smoothstep(R.x - ${BC.toFixed(1)}, R.x, d), 1.0 - smoothstep(R.y, R.y + ${BF.toFixed(1)}, d));
 #else
 vFade = vec2(smoothstep(R.y - ${BF.toFixed(1)}, R.y, d), 1.0);
 #endif
 }`;
const FADEF = 'if (vFade.x < 0.999 || vFade.y < 0.999) { float g = ign(gl_FragCoord.xy); if (g > vFade.x || g > vFade.y) discard; }';   // уровни сменяют друг друга через «зерно»: сначала поверх старой кроны проступает новая, потом исчезает старая — дыр нет
const TINT = 'float th = hsh(floor(instanceMatrix[3].xz * 7.0)), t2 = hsh(floor(instanceMatrix[3].zx * 5.0) + 17.0);';
// тень дерева: листва (по прозрачности картинки) и ветки (развёртка сдвинута на 5 — сплошные) одной сеткой
function shGeo(l, b) {
  const g = new THREE.BufferGeometry(), a = l.attributes, B = b?.attributes, n = a.position.count, m = B ? B.position.count : 0, P = new Float32Array((n + m) * 3), U = new Float32Array((n + m) * 2), J = b ? b.index.array : [], I = new (n + m > 65535 ? Uint32Array : Uint16Array)(l.index.count + J.length); P.set(a.position.array.subarray(0, n * 3)); U.set(a.uv.array.subarray(0, n * 2)); I.set(l.index.array); if (B) { P.set(B.position.array.subarray(0, m * 3), n * 3); U.fill(5, n * 2); for (let i = 0, o = l.index.count; i < J.length; i++) I[o++] = J[i] + n; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
function shMat(map) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = vMapUv.x > 2.0 ? 1.0 : texture2D(map, vMapUv).a;'); }; m.customProgramCacheKey = () => 'flora-sh'; return m; }
export class Flora {
  constructor(D, P, X, rd) {
    this.D = D; this.P = P; this.X = X; this.rd = rd; this.group = new THREE.Group(); this.U = { uWind: X.WIND, uNr: { value: P.n }, uEye: { value: new THREE.Vector3(1e6, 0, 0) }, uBC: { value: P.bc }, uBN: { value: P.bn }, uNt: NT, ...LM }; this.V = {}; this.x = 1e9; this.w = null; this.geos = []; this.mats = [];
  }
  leafMat(lod, uLod) {
    const m = new THREE.MeshStandardMaterial({ map: this.P.c, roughness: 0.58, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: 0.75 }), U = { ...this.U, uLod }; this.mats.push(m); m.defines = { ...m.defines, LODK: lod };
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform float uWind; uniform vec3 uEye; uniform vec2 uLod; attribute vec3 aS, aD; attribute vec4 aA; varying vec3 vS, vD, vTn; varying vec4 vA; varying vec2 vFade; varying vec3 vWp;\n' + HASH + sh.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vS = normalize(normalMatrix * (mat3(instanceMatrix) * aS)); vD = normalize(normalMatrix * (mat3(instanceMatrix) * aD));')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17, hh = max(position.y - 1.0, 0.0), gs = 0.6 + 0.4 * sin(uWind * 0.37 + ph * 0.3);
          transformed.x += (sin(uWind * 1.3 + ph) * 0.0075 + sin(uWind * 2.9 + ph * 2.0 + position.y * 0.6) * 0.003) * hh * gs; transformed.z += cos(uWind * 1.1 + ph) * hh * 0.006 * gs;
          transformed += (aS * sin(uWind * 3.3 + aA.y * 6.28 + ph) + vec3(0.0, 1.0, 0.0) * sin(uWind * 2.6 + aA.y * 9.0)) * aA.z * 0.022 * gs;
          vA = aA; ${TINT} vTn = mix(vec3(0.9, 0.93, 0.92), vec3(1.12, 1.07, 0.96), th) * (1.2 + 0.2 * t2) * mix(vec3(0.94, 0.96, 0.98), vec3(1.07, 1.04, 0.95), aA.w); ${FADEV} vWp = (instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform sampler2D uNr; uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; varying vec3 vS, vD, vTn; varying vec4 vA; varying vec2 vFade; varying vec3 vWp; float uThr = 1.0;\n' + HASH + sh.fragmentShader.replace('#include <map_fragment>', `
          ${FADEF} vec4 tx = texture2D(map, vMapUv); vec2 dx = dFdx(vMapUv) * 2048.0, dy = dFdy(vMapUv) * 2048.0; float lv = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))), al = tx.a * (1.0 + lv * 0.2); al = clamp((al - 0.42) / max(fwidth(al), 0.02) + 0.5, 0.0, 1.0); vec3 gf = cross(dFdx(vViewPosition), dFdy(vViewPosition)); al *= smoothstep(0.08, 0.36, abs(dot(gf, normalize(vViewPosition))) / max(length(gf), 1e-9)); if (al < 0.04) discard; diffuseColor.rgb = tx.rgb * vTn; diffuseColor.a = al;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 mN = texture2D(uNr, vMapUv).xyz * 2.0 - 1.0; vec3 normal = normalize(normalize(vNormal) + (normalize(vS) * mN.x + normalize(vD) * mN.y) * (LODK == 0 ? 1.35 : 1.0)); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_pars_fragment>', LEAFLIGHT)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao = vA.x; reflectedLight.indirectDiffuse *= (0.3 + 0.8 * ao) * (1.0 + 0.35 * uNt); reflectedLight.indirectSpecular *= ao * ao * 0.6; reflectedLight.directDiffuse *= (0.48 + 0.52 * ao) * (1.0 - 0.45 * uNt); reflectedLight.directSpecular *= ao * 0.7;
          { vec3 lm = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 1.5 * exp(-max(vWp.y - 4.2, 0.0) * 0.3) * (0.3 + 0.7 * ao); }`); };
    m.customProgramCacheKey = () => 'flora-leaf' + lod; return m;
  }
  barkMat(lod, uLod) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.88, envMapIntensity: 0.6 }), U = { ...this.U, uLod, uWh: this.uWh ||= { value: new THREE.Vector4() } }; this.mats.push(m); m.defines = { ...m.defines, LODK: lod };
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform float uWind; uniform vec3 uEye; uniform vec2 uLod; attribute vec4 aB; varying vec4 vB; varying vec2 vBu; varying vec2 vFade; varying vec3 vWp;\n' + HASH + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17, hh = max(position.y - 1.0, 0.0), gs = 0.6 + 0.4 * sin(uWind * 0.37 + ph * 0.3); transformed.x += (sin(uWind * 1.3 + ph) * 0.0075 + sin(uWind * 2.9 + ph * 2.0 + position.y * 0.6) * 0.003) * hh * gs; transformed.z += cos(uWind * 1.1 + ph) * hh * 0.006 * gs;
          vB = aB; vBu = uv; ${TINT} vB.rgb *= 1.25 + 0.35 * th; ${FADEV} vWp = (instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray uBC, uBN; uniform float uNt; uniform vec4 uWh; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; varying vec4 vB; varying vec2 vBu; varying vec2 vFade; varying vec3 vWp;\n' + HASH + sh.fragmentShader.replace('#include <map_fragment>', `${FADEF} float cr = step(8.5, vB.w); diffuseColor.rgb = vB.rgb * mix(texture(uBC, vec3(vBu, vB.w)).rgb, vec3(1.0), cr); float gr = exp(-max(vWp.y - 3.2, 0.0) * 5.0) * (1.0 - cr); diffuseColor.rgb *= 1.0 - 0.45 * gr; if (uWh.w > 0.0 && abs(vWp.x - uWh.x) < 1.5 && abs(vWp.z - uWh.y) < uWh.w) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.74, 0.71) * (0.55 + 0.45 * smoothstep(0.1, 0.5, diffuseColor.g * 3.0)), smoothstep(0.03, 0.0, vWp.y - uWh.z - 1.25 - 0.05 * sin(vWp.x * 31.0 + vWp.z * 23.0)));`)
        .replace('#include <normal_fragment_maps>', `if (cr < 0.5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vBu), s1 = dFdy(vBu); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float dt = max(dot(T, T), dot(B, B)); if (dt > 0.0) { vec3 q = texture(uBN, vec3(vBu, vB.w)).xyz * 2.0 - 1.0; float iv = inversesqrt(dt); normal = normalize(T * iv * q.x * 1.1 + B * iv * q.y * 1.1 + normal * max(q.z, 0.2)); } }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float ao = clamp(vB.r, 0.0, 1.0); ao = mix(ao, 0.6, cr); reflectedLight.indirectDiffuse *= ao * (1.0 - 0.52 * uNt); reflectedLight.directDiffuse *= 1.0 - 0.45 * uNt; reflectedLight.indirectSpecular *= ao * 0.7; vec3 lm = texture2D(uLM, (vWp.xz + normal.xz * 0.4 - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 1.7 * exp(-max(vWp.y - 4.2, 0.0) * 0.3); }`); };
    m.customProgramCacheKey = () => 'flora-bark' + lod; return m;
  }
  // дальние деревья: картинка, повёрнутая к камере; сторона — по углу обзора и повороту дерева
  farMat() {
    const m = new THREE.MeshStandardMaterial({ map: this.rtC.texture, roughness: 0.7, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: 0.6 }), U = { ...this.U, uFn: { value: this.rtN.texture }, uGrid: { value: new THREE.Vector4(this.gx, this.gy, this.tw, this.th) } }; this.mats.push(m); m.defines = { ...m.defines, LODK: 2 };
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform vec3 uEye; uniform vec4 uGrid; attribute vec4 aI; varying vec3 vR, vF, vTn; varying vec2 vFade; varying vec4 vT; varying vec2 vQ; varying float vMx;\n' + HASH + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = uv;').replace('#include <begin_vertex>', `
          vec3 io = instanceMatrix[3].xyz; float ks = length(instanceMatrix[0].xyz); vec2 dv = cameraPosition.xz - io.xz; float dl = max(length(dv), 0.01); dv /= dl; vec2 uLod = aI.zw; vec3 rt = vec3(dv.y, 0.0, -dv.x);
          float an = atan(dv.x, dv.y) - aI.y, st = an / 6.2831853 * ${NAZ}.0; st = st - floor(st / ${NAZ}.0) * ${NAZ}.0; float a0 = floor(st); vMx = st - a0; float a1 = mod(a0 + 1.0, ${NAZ}.0), id0 = aI.x * ${NAZ}.0 + a0, id1 = aI.x * ${NAZ}.0 + a1; vT = vec4(mod(id0, uGrid.x), floor(id0 / uGrid.x), mod(id1, uGrid.x), floor(id1 / uGrid.x)); vQ = uv;
          float sz = instanceMatrix[1].y; vec3 transformed = rt * position.x * sz * uGrid.z / uGrid.w + vec3(0.0, position.y * sz, 0.0); vR = normalize((viewMatrix * vec4(rt, 0.0)).xyz); vF = normalize((viewMatrix * vec4(dv.x, 0.0, dv.y, 0.0)).xyz); ${TINT} vTn = mix(vec3(0.9, 0.93, 0.92), vec3(1.12, 1.07, 0.96), th) * (1.2 + 0.2 * t2);
          { float k = ks, d = distance(io.xz, uEye.xz); vec2 R = uLod * clamp(k, 0.35, 1.3); vFade = vec2(smoothstep(R.y - ${BF.toFixed(1)}, R.y, d), 1.0); }`)
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(io + transformed, 1.0); gl_Position = projectionMatrix * mvPosition; if (vFade.x < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);').replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n vec4 worldPosition = vec4(io + transformed, 1.0);\n#endif');
      sh.fragmentShader = 'uniform sampler2D uFn; uniform vec4 uGrid; uniform float uNt; varying vec3 vR, vF, vTn; varying vec2 vFade; varying vec4 vT; varying vec2 vQ; varying float vMx; float uThr = 1.0;\n' + HASH + sh.fragmentShader.replace('#include <map_fragment>', `
          ${FADEF} vec2 tl = ign(gl_FragCoord.xy + 31.0) < smoothstep(0.3, 0.7, vMx) ? vT.zw : vT.xy, q = clamp(vQ, 0.01, 0.99), fu = (tl + q) / uGrid.xy; vec2 dx = dFdx(vQ / uGrid.xy), dy = dFdy(vQ / uGrid.xy); vec4 tx = textureGrad(map, fu, dx, dy); vec2 sz = uGrid.xy * uGrid.zw; float lv = max(0.0, 0.5 * log2(max(dot(dx * sz, dx * sz), dot(dy * sz, dy * sz)))), al = tx.a * (1.0 + lv * 0.25); if (al < 0.05) discard; vec3 cl = tx.rgb / max(tx.a, 0.05); al = clamp((al - 0.4) * 2.2 + 0.5, 0.0, 1.0); if (al < 0.05) discard; diffuseColor.rgb = cl * cl * vTn; diffuseColor.a = al; vec4 nn = textureGrad(uFn, fu, dx, dy); vec3 fn = nn.xyz / max(nn.a, 0.05) * 2.0 - 1.0; float fao = nn.a > 0.05 ? 1.0 : 1.0;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 uy = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 normal = normalize(vR * fn.x + uy * fn.y + vF * fn.z); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_pars_fragment>', LEAFLIGHT)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 0.86 * (1.0 + 0.35 * uNt); reflectedLight.indirectSpecular *= 0.3; reflectedLight.directDiffuse *= 0.9 * (1.0 - 0.45 * uNt); reflectedLight.directSpecular *= 0.4;'); };
    m.customProgramCacheKey = () => 'flora-far'; return m;
  }
  // вид дерева: сетки обоих уровней и тень
  variant(name) {
    if (this.V[name]) return this.V[name]; const P = this.P, t = P.J.trees[name]; if (!t) return null; const small = t.H < 1.6, tall = clamp(t.H / 8, 0.32, 1.15), R = new THREE.Vector2(small ? 16 : 34 * tall, small ? 38 : Math.max(42, 74 * tall)), uLod = { value: R }, L0 = leafGeo(P, name, small ? 1 : 0.8, small ? 1 : 1.06, 0.3), L1 = leafGeo(P, name, small ? 0.45 : 0.34, small ? 1.4 : 1.36, 0), B0 = barkGeo(P, name, 0), B1 = barkGeo(P, name, 1), B2 = barkGeo(P, name, 2); this.geos.push(L0, L1, B0, B1, B2);
    const v = this.V[name] = { name, t, R, uLod, items: [], id: Object.keys(this.V).length, L: [[L0, this.leafMat(0, uLod)], [L1, this.leafMat(1, uLod)]], B: [[B0, this.barkMat(0, uLod)], [B1, this.barkMat(1, uLod)]], B2, r: 0 }; L0.computeBoundingBox(); const b = L0.boundingBox; v.r = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z); v.top = b.max.y; return v;
  }
  im(g, m, cap, sh = false) { const i = new THREE.InstancedMesh(g, m, cap); i.count = 0; i.visible = false; i.frustumCulled = false; i.matrixAutoUpdate = false; i.castShadow = false; i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(i); return i; }
  // список деревьев: [вид, x, y, z, поворот, высота]
  set(L) {
    for (const [name, x, y, z, r, h] of L) { const v = this.variant(name); if (!v) continue; const s = h / v.t.H; v.items.push({ x, y, z, r, s }); }
    for (const v of Object.values(this.V)) { const n = v.items.length; if (!n) continue; const c0 = Math.min(n, 72), c1 = Math.min(n, 520), cs = Math.min(n, 110); v.M = [v.L[0], v.L[1]].map(([g, m], i) => this.im(g, m, i ? c1 : c0)); v.N = v.B.map(([g, m], i) => g && this.im(g, m, i ? c1 : c0)); const dm = new THREE.MeshBasicMaterial({ map: this.P.c, alphaTest: 0.42, side: THREE.DoubleSide }); this.mats.push(dm); const sg = shGeo(v.L[1][0], v.B2), sm = this.X.caster(this.im(sg, dm, cs)); sm.customDepthMaterial = this.shMat ||= shMat(this.P.c); this.geos.push(sg); v.S = [sm];
      for (const it of v.items) { it.m = new Float32Array(16); T0.compose(P0.set(it.x, it.y, it.z), Q0.setFromAxisAngle(YA, it.r), S0.setScalar(it.s)).toArray(it.m); } }
    this.bake(); this.far();
  }
  // снимки деревьев с восьми сторон: цвет (корень из линейного) и нормали в осях камеры
  bake() {
    const rd = this.rd, V = Object.values(this.V), n = V.length * NAZ; this.tw = 96; this.th = 128; this.gx = 16; this.gy = Math.ceil(n / this.gx); const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 }; this.rtC = new THREE.WebGLRenderTarget(this.gx * this.tw, this.gy * this.th, o); this.rtN = new THREE.WebGLRenderTarget(this.gx * this.tw, this.gy * this.th, o); for (const r of [this.rtC, this.rtN]) r.texture.anisotropy = 2;
    const VS = 'attribute vec4 aA; attribute vec4 aB; varying vec2 vU; varying vec3 vN; varying vec4 vC; void main(){ vU = uv; vN = normalMatrix * normal; vC = LEAF > 0 ? aA : aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', FS = 'precision highp sampler2DArray; uniform sampler2D map; uniform sampler2DArray bark; uniform float md; varying vec2 vU; varying vec3 vN; varying vec4 vC; void main(){ vec3 c; if (LEAF > 0) { vec4 t = texture2D(map, vU); if (t.a < 0.4) discard; c = t.rgb * (0.16 + 0.84 * vC.x); } else { c = vC.rgb * (vC.w > 8.5 ? vec3(0.6) : texture(bark, vec3(vU, vC.w)).rgb); } vec3 n = normalize(vN); if (n.z < 0.0) n.z *= 0.35; n = normalize(n); gl_FragColor = md < 0.5 ? vec4(sqrt(c), 1.0) : vec4(n * 0.5 + 0.5, 1.0); }', md = { value: 0 }, mk = leaf => new THREE.ShaderMaterial({ defines: { LEAF: leaf }, uniforms: { map: { value: this.P.c }, bark: { value: this.P.bc }, md }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, glslVersion: null }), mL = mk(1), mB = mk(0);
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80), old = rd.getRenderTarget(), oc = rd.getClearColor(new THREE.Color()), oa = rd.getClearAlpha(), ac = rd.autoClear, tm = rd.toneMapping; rd.autoClear = false; rd.toneMapping = THREE.NoToneMapping; const A = this.tw / this.th;
    for (const v of V) { const e = v.top * 1.02 + 0.05, w = v.r * 2.04; v.fh = Math.max(e, w / A); }
    for (const k of [0, 1]) { md.value = k; const rt = k ? this.rtN : this.rtC; rd.setRenderTarget(rt); rd.setClearColor(0, 0); rd.clear(); for (const v of V) { const g = [new THREE.Mesh(v.L[0][0], mL)]; if (v.B[0][0]) g.push(new THREE.Mesh(v.B[0][0], mB)); for (const q of g) { q.frustumCulled = false; sc.add(q); } cam.left = -v.fh * A / 2; cam.right = v.fh * A / 2; cam.top = v.fh; cam.bottom = 0; cam.updateProjectionMatrix();
        for (let i = 0; i < NAZ; i++) { const a = i / NAZ * 6.2831853, id = v.id * NAZ + i, x = id % this.gx, y = Math.floor(id / this.gx); cam.position.set(Math.sin(a) * 30, 0, Math.cos(a) * 30); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rt.viewport.set(x * this.tw, y * this.th, this.tw, this.th); rt.scissor.set(x * this.tw + 1, y * this.th + 1, this.tw - 2, this.th - 2); rt.scissorTest = true; rd.setRenderTarget(rt); rd.render(sc, cam); } for (const q of g) sc.remove(q); } rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); }
    rd.setRenderTarget(old); slim(rd, this.rtC); slim(rd, this.rtN); rd.setClearColor(oc, oa); rd.autoClear = ac; rd.toneMapping = tm; mL.dispose(); mB.dispose();
  }
  far() {
    const V = Object.values(this.V), n = V.reduce((a, v) => a + v.items.length, 0), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k]); g.setIndex(q.index); const I = new Float32Array(n * 4), m = this.fm = new THREE.InstancedMesh(g, this.farMat(), n); let i = 0; const b = new THREE.Box3();
    for (const v of V) for (const it of v.items) { T0.compose(P0.set(it.x, it.y, it.z), Q0.identity(), S0.set(it.s, it.s * v.fh, it.s)); m.setMatrixAt(i, T0); I.set([v.id, it.r, v.R.x, v.R.y], i * 4); b.expandByPoint(P0); i++; } g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 4)); m.boundingBox = b.expandByScalar(12); m.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.name = 'флора вдали'; this.group.add(m); this.geos.push(g);
  }
  // ближние деревья: списки заново, когда камера сдвинулась или повернулась
  refresh(cam, w, seen, turned, force) {
    const p = cam.position; if (!force && Math.hypot(p.x - this.x, p.z - this.z) < PACE.reach(2.5, 4) && !turned(w, this.w)) return; if (!force && !turn(this, w, this.w)) return; this.x = p.x; this.z = p.z; this.w = w;
    for (const v of Object.values(this.V)) { if (!v.M) continue; let n0 = 0, n1 = 0, ns = 0; const A0 = v.M[0].instanceMatrix, A1 = v.M[1].instanceMatrix, AS = v.S[0].instanceMatrix, c0 = v.M[0].instanceMatrix.count, c1 = v.M[1].instanceMatrix.count, cs = AS.count;
      for (const it of v.items) { const dx = it.x - p.x, dz = it.z - p.z, d2 = dx * dx + dz * dz, k = clamp(it.s, 0.35, 1.3), r1 = v.R.y * k + BF + 3; if (d2 > r1 * r1) continue; const d = Math.sqrt(d2); if (d < 66 && ns < cs) { AS.array.set(it.m, ns * 16); ns++; } if (d > 9 && (!seen(w, it.x, it.z, v.r * it.s + 1.5) || shut(w, it.x, it.z, v.r * it.s * 1.42, it.y + v.top * it.s))) continue; const r0 = v.R.x * k; if (d < r0 + BC + 3 && n0 < c0) { A0.array.set(it.m, n0 * 16); n0++; } if (d > r0 - BC - 3 && n1 < c1) { A1.array.set(it.m, n1 * 16); n1++; } }
      const put = (L, n, sh) => { for (const m of L) { if (!m) continue; m.count = n; if (sh) m.userData.on = n > 0; else m.visible = n > 0; if (n) { const a = m.instanceMatrix; if (a !== L[0].instanceMatrix) a.array.set(L[0].instanceMatrix.array.subarray(0, n * 16)); this.X.upd(a, n * 16); } } }; put([v.M[0], v.N[0]], n0); put([v.M[1], v.N[1]], n1); put(v.S, ns, true); }
  }
  frame(cam) { this.U.uEye.value.copy(cam.position); }
  dispose() { this.shMat?.dispose(); this.group.parent?.remove(this.group); for (const g of this.geos) g?.dispose(); for (const m of this.mats) m.dispose(); this.rtC?.dispose(); this.rtN?.dispose(); this.group.traverse(o => o.isInstancedMesh && o.dispose()); this.V = {}; }
}
