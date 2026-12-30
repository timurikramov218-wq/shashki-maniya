// Прохожие «Ташкент-Сити». Люди идут по тротуарам и дорожкам парка, ждут зелёного и переходят по зебрам, сидят на скамейках и в кафе,
// стоят на остановках и у киосков, разговаривают, снимают на телефон. От машины игрока отбегают — задеть человека нельзя.
// Модели — Microsoft Rocketbox (MIT), собраны в models/people.glb (tools/people/pack.mjs). Скелет считает видеокарта: повороты костей по кадрам
// лежат в картинке, все люди одного уровня детализации рисуются одним вызовом. Каждый человек живёт всё время: вдали — только шаг по маршруту.
import { LQ } from '../me/lod.js';
import { PHONE, gpuOnly } from '../mem.js';
import * as THREE from 'three';
import { NT, LM } from './mat.js';
import { H0 } from './kit.js';
import { RT, sigState } from '../me/roads.js';
import { cel, clamp, lerp } from '../me/common.js';

// людей стало меньше: улицы живые, но не толпа; на телефоне — ещё реже
const few = () => globalThis.document?.documentElement?.classList.contains('phone') ? 0.4 : 0.6;
const P2 = Math.PI * 2, DS = 1.5, RB = 0.27, FW = 31, FAR = 235, L0 = 15, L1 = 44, SHD = 68, CAP = [48, 170, 520], SCAP = [70, 300], VW = 2048;
const wrap = a => a - Math.round(a / P2) * P2, rnd = Math.random, pick = L => L[rnd() * L.length | 0], pause = () => new Promise(r => setTimeout(r, 0));
const dec = (r, k) => { const o = []; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; o.push([x / k, z / k]); } return o; };
const O = {}, Q = {}, I = { lo: 0, hi: 0 };
// цвета верха: спокойные городские, яркие — редко
const TOP = [0xf2efe8, 0xf2efe8, 0xd9d4ca, 0x2b2d31, 0x1a1b1f, 0x25304a, 0x25304a, 0x41597a, 0x7f9ab5, 0xc8b391, 0xa57d55, 0x5e6349, 0x6b2832, 0x2f4a3d, 0xb0583a, 0xc49b45, 0xc9959c, 0x94b2c8, 0x8c8f94, 0x505358, 0x8f3434, 0x9d95b3].map(h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; });

// ---------- картинка: скелет и вершины берутся из текстур ----------
const VERT = `uniform highp sampler2D uBT; uniform highp usampler2D uVT, uIT; attribute vec4 iA, iB, iC, iD; vec4 b0, b1, b2; vec3 pP, pN; vec2 pU; float pQ;
void bn(float fr, int b, float w) { int f = int(fr); float k = fr - float(f), q = w * (1.0 - k), r = w * k; ivec2 c = ivec2((f % ${FW}) * 66 + b * 3, f / ${FW}), e = ivec2(((f + 1) % ${FW}) * 66 + b * 3, (f + 1) / ${FW});
  b0 += texelFetch(uBT, c, 0) * q + texelFetch(uBT, e, 0) * r; c.x++; e.x++; b1 += texelFetch(uBT, c, 0) * q + texelFetch(uBT, e, 0) * r; c.x++; e.x++; b2 += texelFetch(uBT, c, 0) * q + texelFetch(uBT, e, 0) * r; }
void bf(int f, int b, float w) { ivec2 c = ivec2((f % ${FW}) * 66 + b * 3, f / ${FW}); b0 += texelFetch(uBT, c, 0) * w; c.x++; b1 += texelFetch(uBT, c, 0) * w; c.x++; b2 += texelFetch(uBT, c, 0) * w; }
void person() {
  pP = vec3(0.0, -9999.0, 0.0); pN = vec3(0.0, 1.0, 0.0); pU = vec2(0.0); pQ = 0.0; if (position.x > iC.y - 0.5) return;
  int id = int(iC.x + position.x + 0.5), v = int(texelFetch(uIT, ivec2(id % ${VW}, id / ${VW}), 0).r); ivec2 c = ivec2((v % ${VW / 2}) * 2, v / ${VW / 2}); uvec4 a = texelFetch(uVT, c, 0), d = texelFetch(uVT, c + ivec2(1, 0), 0);
  vec4 p = vec4(vec3(ivec3(int(a.x << 16u) >> 16, int(a.x) >> 16, int(a.y << 16u) >> 16)) / 15000.0, 1.0); vec3 n = vec3(ivec3(int(a.w << 24u) >> 24, int(a.w << 16u) >> 24, int(a.w << 8u) >> 24)) / 127.0; pU = vec2(float(a.y >> 16u), float(a.z & 65535u)) / 65535.0; pQ = float(a.w >> 24u);
  b0 = b1 = b2 = vec4(0.0); float m = iB.z; if (iB.y < -0.5) { float w0 = float(d.y & 255u), w1 = float((d.y >> 8u) & 255u), k = 1.0 / max(w0 + w1, 1.0); int f = int(iB.x + 0.5); bf(f, int(d.x & 255u), w0 * k); if (w1 > 2.0) bf(f, int((d.x >> 8u) & 255u), w1 * k); } else for (int i = 0; i < 3; i++) { uint h = uint(i * 8); float w = float((d.y >> h) & 255u) / 255.0; if (w < 0.01) continue; int b = int((d.x >> h) & 255u); if (m < 0.999) bn(iB.x, b, w * (1.0 - m)); if (m > 0.001) bn(iB.y, b, w * m); }
  vec3 q = vec3(dot(b0, p), dot(b1, p), dot(b2, p)) * iB.w; n = normalize(vec3(dot(b0.xyz, n), dot(b1.xyz, n), dot(b2.xyz, n))); float s = sin(iA.w), k = cos(iA.w); pP = vec3(q.x * k + q.z * s, q.y, q.z * k - q.x * s) + iA.xyz; pN = vec3(n.x * k + n.z * s, n.y, n.z * k - n.x * s); }
`;
const FRAG = `precision highp sampler2DArray; uniform sampler2DArray uPC, uPM; uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; varying vec3 vWp, vNw; varying vec2 vPu; flat varying vec4 vPk, vPt; float pHd = 0.0, pHr = 0.0;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

export class Crowd {
  constructor(D, X) {
    this.D = D; this.X = X; this.group = new THREE.Group(); this.group.name = 'люди'; this.all = []; this.act = []; this.E = []; this.xs = []; this.cur = 0; this.now = 0; this.vis = 0; this.gone = false; D.group.add(this.group);
    this.load().catch(e => console.warn('люди', e));
  }
  dispose() { this.gone = true; for (const m of this.sh || []) this.X.uncast?.(m); const gl = this.D.ed.renderer.getContext(); for (const t of this.gt || []) gl.deleteTexture(t); for (const t of this.tx || []) t.dispose(); this.mat?.dispose(); this.dm?.dispose(); if (this.D.ed.traffic) for (const L of this.D.ed.traffic.lanes) L.xw = null; }

  // ---------- загрузка: в фоне, понемногу за кадр ----------
  async load() {
    let buf; for (let i = 0; !buf; i++) try { buf = await this.X.prefetchModel('people', 'models/people.glb', i); } catch (e) { if (i > 1 || this.gone) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }   // связь замерла — ещё две попытки
    if (this.gone) return; const n = new DataView(buf).getUint32(4, true), J = this.J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), o = 8 + n;
    await this.bones(J, buf, o); if (this.gone) return; this.verts(J, buf, o); await pause(); this.meshes(); await this.skins(J, buf, o); this.ready = !this.gone; this.tx.forEach(gpuOnly);
  }
  // кости: для каждого скелета и движения — матрицы 3 × 4 по кадрам
  async bones(J, buf, o) {
    const NB = J.bones.length, KID = new Set(['walk0', 'walk1', 'stroll', 'run', 'sprint', 'idle0', 'idle1', 'look', 'listen', 'talk0', 'sit0', 'sit1']); this.K = []; let F = 0;
    J.sk.forEach((s, i) => { const kid = i > 1 || !/^a\d/.test(s.key), K = this.K[i] = {}; s.kid = kid; for (const k in J.clips[s.g]) { if (kid && !KID.has(k)) continue; const [r, n, D, v] = J.clips[s.g][k]; K[k] = { o: F, n, D, v, r, k }; F += n + 1; } });
    const H = Math.ceil(F / FW), A = new Float32Array(FW * 66 * H * 4), q = new Float64Array(NB * 4), p = new Float64Array(NB * 3); let last = performance.now();
    for (let i = 0; i < J.sk.length; i++) { const s = J.sk[i], ad = J.sk.find(a => a.g === s.g && !a.kid), leg = s.kid ? s.p[0][1] / ad.p[0][1] : 1; s.leg = leg;
      for (const k in this.K[i]) { const c = this.K[i][k], R = new Int16Array(buf, o + c.r[0], c.r[1] / 2), W = NB * 4 + 3; c.v *= leg; let low = 1e9;
        for (let f = 0; f <= c.n; f++) { let e = (f % c.n) * W; const pe = e + NB * 4;
          for (let b = 0; b < NB; b++, e += 4) { let x = R[e], y = R[e + 1], z = R[e + 2], w = R[e + 3]; const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l; const a = J.par[b];
            if (a < 0) { for (let j = 0; j < 3; j++) p[j] = R[pe + j] / 1e4 * leg; q[0] = x; q[1] = y; q[2] = z; q[3] = w; }
            else { const X = q[a * 4], Y = q[a * 4 + 1], Z = q[a * 4 + 2], V = q[a * 4 + 3], v = s.of[b], tx = 2 * (Y * v[2] - Z * v[1]), ty = 2 * (Z * v[0] - X * v[2]), tz = 2 * (X * v[1] - Y * v[0]); p[b * 3] = p[a * 3] + v[0] + V * tx + Y * tz - Z * ty; p[b * 3 + 1] = p[a * 3 + 1] + v[1] + V * ty + Z * tx - X * tz; p[b * 3 + 2] = p[a * 3 + 2] + v[2] + V * tz + X * ty - Y * tx;
              q[b * 4] = V * x + X * w + Y * z - Z * y; q[b * 4 + 1] = V * y - X * z + Y * w + Z * x; q[b * 4 + 2] = V * z + X * y - Y * x + Z * w; q[b * 4 + 3] = V * w - X * x - Y * y - Z * z; }
            // поворот относительно исходной позы
            if (b === 16 || b === 20) low = Math.min(low, p[b * 3 + 1] - s.p[b][1]); const r = s.q[b], X = q[b * 4], Y = q[b * 4 + 1], Z = q[b * 4 + 2], V = q[b * 4 + 3], a0 = -r[0], a1 = -r[1], a2 = -r[2], a3 = r[3], qx = V * a0 + X * a3 + Y * a2 - Z * a1, qy = V * a1 - X * a2 + Y * a3 + Z * a0, qz = V * a2 + X * a1 - Y * a0 + Z * a3, qw = V * a3 - X * a0 - Y * a1 - Z * a2;
            const m = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)], t = s.p[b], g = c.o + f, d = (Math.floor(g / FW) * FW * 66 + (g % FW) * 66 + b * 3) * 4;
            for (let j = 0; j < 3; j++) { A[d + j * 4] = m[j * 3]; A[d + j * 4 + 1] = m[j * 3 + 1]; A[d + j * 4 + 2] = m[j * 3 + 2]; A[d + j * 4 + 3] = p[b * 3 + j] - m[j * 3] * t[0] - m[j * 3 + 1] * t[1] - m[j * 3 + 2] * t[2]; } } }
        if (s.kid) for (let f = 0; f <= c.n; f++) for (let b = 0; b < NB; b++) { const g = c.o + f; A[(Math.floor(g / FW) * FW * 66 + (g % FW) * 66 + b * 3) * 4 + 7] -= low; }   // детские ноги короче: подошвы — ровно на земле
        if (performance.now() - last > 7) { await pause(); last = performance.now(); } } }
    const t = this.bt = new THREE.DataTexture(A, FW * 66, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; (this.tx ||= []).push(t);
  }
  // вершины всех людей и уровней — в одной картинке, список треугольников — в другой
  verts(J, buf, o) {
    const PH = this.phones(J); let nv = PH.length * 24, ni = PH.length * 36; for (const w of J.who) for (const l of w.lod) { nv += l[0]; ni += l[1]; } const V = new Uint32Array(Math.ceil(nv * 2 / VW) * VW * 4), IX = new Uint32Array(Math.ceil(ni / VW) * VW); let v0 = 0, i0 = 0; this.max = [0, 0, 0];
    for (const w of J.who) w.L = w.lod.map(([c, n, a, b, e, f, g, h], k) => { const P = new Int16Array(buf, o + a[0], c * 3), N = new Uint8Array(buf, o + b[0], c * 4), U = new Uint16Array(buf, o + e[0], c * 2), B = new Uint8Array(buf, o + f[0], c * 4), W = new Uint8Array(buf, o + g[0], c * 4), T = new Uint16Array(buf, o + h[0], n), at = i0;
      for (let i = 0; i < c; i++) { const d = (v0 + i) * 8, i3 = i * 3, i4 = i * 4, i2 = i * 2; V[d] = (P[i3] & 65535) | (P[i3 + 1] << 16); V[d + 1] = (P[i3 + 2] & 65535) | (U[i2] << 16); V[d + 2] = U[i2 + 1]; V[d + 3] = N[i4] | N[i4 + 1] << 8 | N[i4 + 2] << 16 | N[i4 + 3] << 24; V[d + 4] = B[i4] | B[i4 + 1] << 8 | B[i4 + 2] << 16; V[d + 5] = W[i4] | W[i4 + 1] << 8 | W[i4 + 2] << 16; }
      for (let i = 0; i < n; i++) IX[i0 + i] = T[i] + v0; v0 += c; i0 += n; this.max[k] = Math.max(this.max[k], n); return [at, n]; });
    for (const q of PH) { for (let i = 0; i < 24; i++) { const d = (v0 + i) * 8, { p, n, u, k } = q.v[i], h = a => Math.round(a * 15000) & 65535, m = a => Math.round(a * 127) & 255; V[d] = h(p[0]) | h(p[1]) << 16; V[d + 1] = h(p[2]) | u[0] * 65535 << 16; V[d + 2] = u[1] * 65535; V[d + 3] = m(n[0]) | m(n[1]) << 8 | m(n[2]) << 16 | k << 24; V[d + 4] = q.b; V[d + 5] = 255; } for (let f = 0; f < 6; f++) [0, 1, 2, 0, 2, 3].forEach((a, j) => { IX[i0 + f * 6 + j] = v0 + f * 4 + a; }); q.c.ph = [i0, 36]; v0 += 24; i0 += 36; }
    const t = (A, f, ifmt) => { const h = A.length / VW / (f === THREE.RGBAIntegerFormat ? 4 : 1), q = new THREE.DataTexture(A, VW, h, f, THREE.UnsignedIntType); q.internalFormat = ifmt; q.needsUpdate = true; this.tx.push(q); return q; }; this.vt = t(V, THREE.RGBAIntegerFormat, 'RGBA32UI'); this.it = t(IX, THREE.RedIntegerFormat, 'R32UI');
  }
  // телефон — коробочка, привязанная к руке; его место в руке считается по самому движению: экран к глазам, при звонке — у уха, при съёмке — между ладонями
  phones(J) {
    const D = this.bt.image.data, R = []; for (const i of [0, 1]) { const s = J.sk[i]; if (s.kid) continue; for (const k of ['text', 'wtext', 'call', 'wcall', 'photo']) { const c = this.K[i][k]; if (!c) continue; const g = c.o + (c.n >> 1), at = b => (Math.floor(g / FW) * FW * 66 + (g % FW) * 66 + b * 3) * 4, M = (b, v) => [0, 4, 8].map(j => D[at(b) + j] * v[0] + D[at(b) + j + 1] * v[1] + D[at(b) + j + 2] * v[2] + D[at(b) + j + 3]), add = (a, b, k = 1) => a.map((x, j) => x + b[j] * k), sub = (a, b) => add(a, b, -1), un = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const palm = b => M(b, add(s.p[b], un(sub(s.p[b], s.p[b - 1])), 0.085)), L = palm(9), Rr = palm(13), b = L[1] > Rr[1] ? 9 : 13, h = b === 9 ? L : Rr, hd = s.p[5], eye = M(5, add(hd, [0, 0.09, 0.1])); let N, U, C;
      if (k === 'photo') { C = add(L, sub(Rr, L), 0.5); N = un(sub(eye, C)); U = un(sub(L, Rr)); U = un(add(U, N, -dot(U, N))); C = add(C, U, 0.0); }
      else if (/call/.test(k)) { const sd = Math.sign(s.p[b][0]), ear = M(5, add(hd, [sd * 0.088, 0.055, 0.02])), mo = M(5, add(hd, [sd * 0.06, -0.02, 0.105])); U = un(sub(ear, mo)); N = un(sub(M(5, add(hd, [0, 0.04, 0.03])), M(5, add(hd, [sd * 0.1, 0.04, 0.03])))); N = un(add(N, U, -dot(N, U))); C = add(add(ear, mo, 1).map(x => x / 2), N, -0.012); }
      else { N = un(sub(eye, h)); U = un(add([0, 1, 0], N, -N[1])); C = add(add(h, N, 0.022), U, 0.015); }
      const W = crs(U, N), o = at(b), inv = v => { const x = v[0] - D[o + 3], y = v[1] - D[o + 7], z = v[2] - D[o + 11]; return [0, 1, 2].map(j => D[o + j] * x + D[o + 4 + j] * y + D[o + 8 + j] * z); }, dir = v => [0, 1, 2].map(j => D[o + j] * v[0] + D[o + 4 + j] * v[1] + D[o + 8 + j] * v[2]), v = [];
      for (const [n, a, e, hn, ha, he, scr] of [[N, W, U, 0.0045, 0.037, 0.077, 1], [N.map(x => -x), W.map(x => -x), U, 0.0045, 0.037, 0.077], [W, N.map(x => -x), U, 0.037, 0.0045, 0.077], [W.map(x => -x), N, U, 0.037, 0.0045, 0.077], [U, W, N.map(x => -x), 0.077, 0.037, 0.0045], [U.map(x => -x), W, N, 0.077, 0.037, 0.0045]]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push({ p: inv(add(add(add(C, n, hn), a, x * ha), e, y * he)), n: dir(n), u: [(x + 1) / 2, (y + 1) / 2], k: scr ? 4 : 3 }); R.push({ c, b, v }); } } return R;
  }
  meshes() {
    const U = this.U = { uBT: { value: this.bt }, uVT: { value: this.vt }, uIT: { value: this.it }, uPC: { value: null }, uPM: { value: null }, uNt: NT, ...LM }, geo = (n, cap) => { const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 16), 16); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0; g.userData.b = b; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
    const m = this.mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: 0.75 });
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vWp, vNw; varying vec2 vPu; flat varying vec4 vPk, vPt;\n' + VERT + sh.vertexShader.replace('#include <beginnormal_vertex>', 'person(); vec3 objectNormal = pN;').replace('#include <begin_vertex>', 'vec3 transformed = pP; vWp = pP; vNw = pN; vPu = pU; vPk = vec4(iC.z, iA.y, iC.w, pQ); vPt = iD;');
      sh.fragmentShader = FRAG + sh.fragmentShader.replace('#include <map_fragment>', `
          vec3 pu = vec3(vPu, vPk.x); vec3 pc = texture(uPC, pu).rgb; float mk = texture(uPM, pu).r, fw = max(fwidth(mk), 0.04); if (vPk.z < 0.999 && ign(gl_FragCoord.xy) > vPk.z) discard;
          pHd = step(0.6667, vPu.y); pHr = pHd * step(0.5, vPu.x); float al = mix(1.0, clamp((mk - 0.42) / fw + 0.5, 0.0, 1.0), pHr); if (al < 0.05 && vPk.w < 2.5) discard;
          if (vPk.w > 2.5) { pHd = pHr = 0.0; al = 1.0; mk = 0.0; pc = vPt.rgb; if (vPk.w > 3.5) { vec2 q = vPu; float ln = step(0.35, fract(q.y * 9.0)) * step(q.x, 0.55 + 0.35 * fract(floor(q.y * 9.0) * 0.37)) * step(0.08, q.x); pc = mix(vec3(0.72, 0.78, 0.85), vec3(0.16, 0.3, 0.46), max(ln, step(0.88, q.y))) * step(abs(q.x - 0.5), 0.47) * step(abs(q.y - 0.5), 0.48); totalEmissiveRadiance += pc * (0.12 + 0.4 * uNt); pc *= 0.35; } }
          else if (pHd < 0.5) pc = mix(pc, vPt.rgb * dot(pc, vec3(0.2126, 0.7152, 0.0722)), mk * vPt.w); diffuseColor = vec4(pc, al);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPk.w > 2.5 ? 0.3 : mix(0.86, mix(0.55, 0.5, pHr), pHd);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float hy = vWp.y - vPk.y, ao = (0.55 + 0.45 * smoothstep(-0.05, 0.9, hy)) * (0.8 + 0.2 * vNw.y); reflectedLight.indirectDiffuse *= ao * (1.0 - 0.35 * uNt); reflectedLight.indirectSpecular *= ao * 0.7; reflectedLight.directDiffuse *= 1.0 - 0.45 * uNt;
            vec3 lm = texture2D(uLM, (vWp.xz + vNw.xz * 0.5 - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 1.55 * (0.62 + 0.38 * vNw.y) * ao; }`); };
    m.customProgramCacheKey = () => 'ppl'; const d = this.dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', 'person(); vec3 transformed = pP;'); }; d.customProgramCacheKey = () => 'ppl-sh';
    const mesh = (n, cap, name) => { const q = new THREE.Mesh(geo(n, cap), m); q.name = name; q.frustumCulled = false; q.matrixAutoUpdate = false; q.receiveShadow = true; q.visible = false; q.userData.cap = cap; this.group.add(q); return q; };
    this.M = CAP.map((c, i) => mesh(this.max[i], c, 'люди' + i)); this.mp = mesh(36, 90, 'телефоны'); this.sh = SCAP.map((c, i) => { const q = mesh(this.max[i + 1], c, 'тени людей' + i); q.customDepthMaterial = d; q.userData.on = false; return this.X.caster(q); });
  }
  // лица и одежда: слой за слоем, по одному за кадр
  async skins(J, buf, o) {
    const rd = this.D.ed.renderer, gl = rd.getContext(), st = rd.state, n = J.who.length, T = gl.TEXTURE_2D_ARRAY, mk = (w, h, f) => { const t = gl.createTexture(), L = Math.floor(Math.log2(Math.max(w, h))) + 1; st.activeTexture(gl.TEXTURE0); st.bindTexture(T, t); gl.texStorage3D(T, L, f, w, h, n); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const x = rd.extensions.get('EXT_texture_filter_anisotropic'); if (x) gl.texParameteri(T, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, rd.capabilities.getMaxAnisotropy())); (this.gt ||= []).push(t); const q = new THREE.DataArrayTexture(null, w, h, n), p = rd.properties.get(q); p.__webglTexture = t; p.__webglInit = true; return [q, t]; };
    const K = PHONE ? 2 : 1, SW = 512 / K, SH = 768 / K, MW = 256 / K, MH = 384 / K, [qc, tc] = mk(SW, SH, gl.SRGB8_ALPHA8), [qm, tm] = mk(MW, MH, gl.R8), img = async ([a, l], w, h) => { const b = new Blob([new Uint8Array(buf, o + a, l)], { type: 'image/webp' }); const Z = PHONE ? { resizeWidth: w, resizeHeight: h } : {}; try { const q = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...Z }); if (q.width === w) return q; } catch {} const u = URL.createObjectURL(b), i = new Image(); i.src = u; await i.decode(); setTimeout(() => URL.revokeObjectURL(u), 4000); if (i.naturalWidth === w) return i; const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return c; };
    const put = (t, k, i, w, h, f) => { st.activeTexture(gl.TEXTURE0); st.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texSubImage3D(T, 0, 0, 0, k, w, h, 1, f, gl.UNSIGNED_BYTE, i); i.close?.(); };
    let last = performance.now(); for (let g = 0; g < n; g += 9) { const B = await Promise.all(J.who.slice(g, g + 9).map(w => Promise.all([img(w.c, SW, SH), img(w.m, MW, MH)]))); if (this.gone) return; for (let j = 0; j < B.length; j++) { put(tc, g + j, B[j][0], SW, SH, gl.RGBA); put(tm, g + j, B[j][1], MW, MH, gl.RED); if (performance.now() - last > 8) { await pause(); if (this.gone) return; last = performance.now(); } } }
    for (const t of [tc, tm]) { st.activeTexture(gl.TEXTURE0); st.bindTexture(T, t); gl.generateMipmap(T); } st.unbindTexture(); this.U.uPC.value = qc; this.U.uPM.value = qm;
  }

  // ---------- где можно идти ----------
  // твёрдое рядом с точкой: дома, столбы, скамейки, клумбы
  around(C, x, z, r) { const L = []; for (let j = cel(z - r); j <= cel(z + r); j++) for (let i = cel(x - r); i <= cel(x + r); i++) for (const s of C.S.get(j * 1000 + i) || []) if (!L.includes(s) && s.y1 > H0 + 0.35 && s.y0 < H0 + 1.7 && Math.hypot(s.x - x, s.z - z) < (s.F ? s.F.r * s.s : s.r || Math.hypot(s.hw, s.hd)) + r + 0.5) L.push(s); return L; }
  hard(L, x, z, r) {
    for (const s of L) { const dx = x - s.x, dz = z - s.z; if (s.r) { if (dx * dx + dz * dz < (s.r + r) * (s.r + r)) return true; continue; } const lx = dx * s.c - dz * s.n, lz = dx * s.n + dz * s.c;
      if (!s.F) { if (Math.abs(lx) < s.hw + r && Math.abs(lz) < s.hd + r) return true; continue; } const F = s.F, q = F.q * s.s, gx = lx - F.x0 * s.s, gz = lz - F.z0 * s.s, i0 = Math.max(0, Math.floor((gx - r) / q)), i1 = Math.min(F.nx - 1, Math.floor((gx + r) / q)), j1 = Math.min(F.nz - 1, Math.floor((gz + r) / q)); for (let j = Math.max(0, Math.floor((gz - r) / q)); j <= j1; j++) for (let i = i0; i <= i1; i++) if (F.G[j * F.nx + i]) return true; } return false;
  }
  ground(C, x, z, asph) { const k = this.D.cls(x, z); if (k === 3 || k === 11 || k === 5 || k === 6) return true; if (k === 4) return asph; if (k) return false; return !C.onLane(x, z, H0, 0.28) && C.road(x, z, H0, O); }
  // свободные промежутки поперёк дорожки в одной точке
  scan(C, x, z, nx, nz, W, asph) {
    const L = this.around(C, x, z, W + 0.4), V = []; let a = null; const k0 = this.D.cls(x, z) === 4; for (let u = -W; u <= W + 1e-4; u += 0.25) { const px = x + nx * u, pz = z + nz * u, tx = nz * 0.5, tz = -nx * 0.5; if (this.ground(C, px, pz, asph || k0) && !this.hard(L, px, pz, RB) && !this.hard(L, px + tx, pz + tz, RB) && !this.hard(L, px - tx, pz - tz, RB)) { if (a === null) a = u; } else if (a !== null) { V.push([a, u - 0.25]); a = null; } } if (a !== null) V.push([a, W]); return V;
  }
  // ломаная → точки через равный шаг, острые углы скруглены
  smooth(P, k = 3) {
    const S = [0]; let L = 0; for (let i = 1; i < P.length; i++) S.push(L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const n = Math.max(1, Math.round(L / DS)), X = [], Z = []; let j = 0; for (let i = 0; i <= n; i++) { const s = L * i / n; while (j < P.length - 2 && S[j + 1] < s) j++; const f = (s - S[j]) / Math.max(1e-6, S[j + 1] - S[j]); X.push(lerp(P[j][0], P[j + 1][0], f)); Z.push(lerp(P[j][1], P[j + 1][1], f)); }
    for (let q = 0; q < k; q++) { let a = X[0], b = Z[0]; for (let i = 1; i < n; i++) { const x = X[i], z = Z[i]; X[i] = (a + 2 * x + X[i + 1]) / 4; Z[i] = (b + 2 * z + Z[i + 1]) / 4; a = x; b = z; } } return [X, Z];
  }
  norm(X, Z) { const n = X.length, A = [], B = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z) || 1; A.push(-z / l); B.push(x / l); } return [A, B]; }
  // дорожка целиком: где сквозного прохода нет, она разрывается
  carve(C, na, nb, P, t, W, asph = false) {
    const [X, Z] = this.smooth(P), [NX, NZ] = this.norm(X, Z), n = X.length - 1, V = X.map((x, i) => this.scan(C, x, Z[i], NX[i], NZ[i], W, asph)), link = (A, B) => B.filter(b => A.some(a => a[0] <= b[1] + 0.26 && b[0] <= a[1] + 0.26)), R = []; let a = -1;
    for (let i = 0; i <= n; i++) { if (!V[i].length) { if (a >= 0) R.push([a, i - 1]); a = -1; continue; } if (a < 0) { a = i; continue; } const r = link(V[i - 1], V[i]); if (r.length) V[i] = r; else { R.push([a, i - 1]); a = i; } } if (a >= 0) R.push([a, n]);
    for (const [i0, i1] of R) { if (i1 === i0 && n > 0) continue; for (let i = i1 - 1; i >= i0; i--) V[i] = link(V[i + 1], V[i]); const s = (A) => A.slice(i0, i1 + 1); this.E.push({ t, a: i0 === 0 ? na : this.node(X[i0], Z[i0]), b: i1 === n ? nb : this.node(X[i1], Z[i1]), x: s(X), z: s(Z), nx: s(NX), nz: s(NZ), V: s(V) }); }
  }
  node(x, z, key) { if (key !== undefined) { const o = this.nk.get(key); if (o) return o; } const n = { x, z, L: [], id: this.N.length }; this.N.push(n); if (key !== undefined) this.nk.set(key, n); return n; }

  // сеть: тротуары вдоль улиц, углы, переходы, дорожки парка. Генератор — работает по несколько миллисекунд за кадр
  *net(C) {
    const D = this.D, R = D.ed.roads, city = RT, ends = []; this.N = []; this.nk = new Map(); this.E = []; const at = (c, s) => { const p = c.p; let k = 0; while (k < p.length - 2 && p[k + 1].s < s) k++; const a = p[k], b = p[k + 1], f = clamp((s - a.s) / Math.max(1e-3, b.s - a.s), 0, 1), dx = lerp(a.dx, b.dx, f), dz = lerp(a.dz, b.dz, f), l = Math.hypot(dx, dz) || 1; return [lerp(a.x, b.x, f), lerp(a.z, b.z, f), dx / l, dz / l]; };
    for (const c of R.CH) { const T = city[c.t], len = c.p[c.p.length - 1].s; if (!c.z || !(T?.sw > 0) || len < 1.5) continue; const u0 = T.hwC + T.sw / 2 + 0.25, m = Math.min(2.3, len * 0.42), off = (s, u) => { const [x, z, dx, dz] = at(c, s); return [x - dz * u, z + dx * u]; };
      for (const g of [1, -1]) { const P = []; for (let s = m; ; s += 3) { const q = Math.min(s, len - m); P.push(off(q, g * u0)); if (q >= len - m) break; } const A = this.node(...P[0], c.id + '|0|' + g), B = this.node(...P[P.length - 1], c.id + '|1|' + g); this.carve(C, A, B, P, 's', 3.4, true); yield; }
      // концы улицы: угловые точки бордюра и переход
      for (const e of [0, 1]) { const J = R.nodes.get(e ? c.nb : c.na); if (!J) continue; const s = e ? len - m : m, kerb = g => off(e ? len : 0, g * T.hwC); for (const g of [1, -1]) ends.push({ c, e, g, k: kerb(g), n: this.nk.get(c.id + '|' + e + '|' + g), T, J });
        if (J.kind === 'junc' && J.L.length >= 3 && len >= 12) { const l = J.L.find(l => l.e === (e ? c.edges[c.edges.length - 1] : c.edges[0])) || J.L[0], X = { c, e, s, T, J, l, tl: !!J.tl, id: this.xs.length }; this.xs.push(X); const A = this.nk.get(c.id + '|' + e + '|1'), B = this.nk.get(c.id + '|' + e + '|-1'), k = u0 - T.hwC;
          const mk = (a, b, ua, ub, r0, r1) => { const p = off(s, ua), q = off(s, ub), L = Math.abs(ua - ub), n = Math.max(2, Math.round(L / DS)), x = [], z = []; for (let i = 0; i <= n; i++) { x.push(lerp(p[0], q[0], i / n)); z.push(lerp(p[1], q[1], i / n)); } const [nx, nz] = this.norm(x, z), E = { t: 'x', a, b, x, z, nx, nz, V: x.map((v, i) => { const W = this.scanX(C, v, z[i], nx[i], nz[i]); return W.length ? W : [[-0.4, 0.4]]; }), X, r0, r1, ua, ub, P: [] }; this.E.push(E); return E; };
          if (T.med > 1.5) { const M = this.node(...off(s, 0)); X.E = [mk(A, M, u0, 0, k, u0 - T.med), mk(M, B, 0, -u0, T.med, u0 - k)]; } else X.E = [mk(A, B, u0, -u0, k, 2 * u0 - k)]; } } yield; }
    // углы перекрёстков: по дуге бордюра от одной улицы до другой
    for (const n of R.nodes.values()) for (const { q, out, city: ct } of n.cr || []) { if (!ct) continue; const f = p => { let b = null, bd = 1.2; for (const e of ends) { if (e.J !== n) continue; const d = Math.hypot(e.k[0] - p[0], e.k[1] - p[1]); if (d < bd) { bd = d; b = e; } } return b; }, a = f(q[0]), b = f(q[q.length - 1]); if (!a?.n || !b?.n || a === b) continue; const m = q.length, w = i => lerp(a.T.sw, b.T.sw, i / (m - 1)) / 2 + 0.25, P = [[a.n.x, a.n.z]]; q.forEach((v, i) => P.push([v[0] + out[i][0] * w(i), v[1] + out[i][1] * w(i)])); P.push([b.n.x, b.n.z]); this.carve(C, a.n, b.n, P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.05), 'c', 2.2, true); yield; }
    // дорожки парка и дворов
    let i = 0; for (const r of D.d.fw || []) { const P = dec(r, 10), k = p => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10), a = P[0], b = P[P.length - 1]; this.carve(C, this.node(...a, k(a)), this.node(...b, k(b)), P, 'f', 3.4); if (++i % 3 === 0) yield; }
    yield* this.join(C); this.finish();
  }
  scanX(C, x, z, nx, nz) { const L = this.around(C, x, z, 1.8), V = []; let a = null; for (let u = -1.25; u <= 1.26; u += 0.25) { if (!this.hard(L, x + nx * u, z + nz * u, 0.22)) { if (a === null) a = u; } else if (a !== null) { V.push([a, u - 0.25]); a = null; } } if (a !== null) V.push([a, 1.25]); return V; }
  // свободные концы дорожек соединяются с ближайшим тротуаром или дорожкой
  *join(C) {
    const deg = new Map(), H = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8); for (const e of this.E) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); if (e.t !== 'x') e.x.forEach((x, i) => { const k = key(x, e.z[i]); let L = H.get(k); if (!L) H.set(k, L = []); L.push([e, i]); }); }
    const cuts = new Map(), add = []; let n = 0; for (const [v, d] of deg) { if (d !== 1) continue; const own = this.E.find(e => e.a === v || e.b === v), c = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [e, m] of H.get(key(v.x + i * 8, v.z + j * 8)) || []) if (e !== own) { const q = Math.hypot(e.x[m] - v.x, e.z[m] - v.z); if (q < 8) c.push([q, e, m]); } c.sort((a, b) => a[0] - b[0]);
      for (const [q, e, m] of c.slice(0, 5)) { let ok = true; for (let s = 0.4; s < q - 0.2 && ok; s += 0.4) { const x = lerp(v.x, e.x[m], s / q), z = lerp(v.z, e.z[m], s / q); ok = this.ground(C, x, z, true) && !this.hard(this.around(C, x, z, 0.5), x, z, 0.22); } if (!ok) continue; let L = cuts.get(e); if (!L) cuts.set(e, L = new Map()); let w = L.get(m); if (!w) L.set(m, w = m === 0 ? e.a : m === e.x.length - 1 ? e.b : this.node(e.x[m], e.z[m])); if (w !== v) add.push([v, w, q]); break; } if (++n % 12 === 0) yield; }
    for (const [e, L] of cuts) { const M = [...L].filter(([m]) => m > 0 && m < e.x.length - 1).sort((a, b) => a[0] - b[0]); if (!M.length) continue; this.E.splice(this.E.indexOf(e), 1); let i0 = 0, a = e.a; for (const [m, w] of [...M, [e.x.length - 1, e.b]]) { const s = A => A.slice(i0, m + 1); this.E.push({ ...e, a, b: w, x: s(e.x), z: s(e.z), nx: s(e.nx), nz: s(e.nz), V: s(e.V) }); i0 = m; a = w; } } yield;
    for (const [v, w, q] of add) { const m = Math.max(1, Math.round(q / DS)), x = [], z = []; for (let i = 0; i <= m; i++) { x.push(lerp(v.x, w.x, i / m)); z.push(lerp(v.z, w.z, i / m)); } const [nx, nz] = q > 0.05 ? this.norm(x, z) : [x.map(() => 1), x.map(() => 0)]; this.E.push({ t: 'j', a: v, b: w, x, z, nx, nz, V: x.map(() => [[-0.3, 0.3]]) }); }
  }
  finish() {
    // оторванные кусочки не нужны
    const r = new Map(), f = n => { while (r.get(n) !== n) { r.set(n, r.get(r.get(n))); n = r.get(n); } return n; }; for (const e of this.E) for (const n of [e.a, e.b]) if (!r.has(n)) r.set(n, n); for (const e of this.E) r.set(f(e.a), f(e.b)); const sum = new Map(), len = e => { let l = 0; for (let i = 1; i < e.x.length; i++) l += Math.hypot(e.x[i] - e.x[i - 1], e.z[i] - e.z[i - 1]); return l; }; for (const e of this.E) { e.len = len(e); const k = f(e.a); sum.set(k, (sum.get(k) || 0) + e.len); }
    this.E = this.E.filter(e => sum.get(f(e.a)) > 90 && e.len > 0.05); for (const n of this.N) n.L = []; this.E.forEach((e, i) => { e.id = i; e.n = e.x.length - 1; e.st = e.len / e.n; const o = new Uint32Array(e.n + 2), v = []; e.V.forEach((L, k) => { o[k] = v.length / 2; for (const [a, b] of L) v.push(a, b); }); o[e.n + 1] = v.length / 2; e.o = o; e.v = Float32Array.from(v); const W = e.V.map(L => L.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a))), md = (k, q) => W.map(w => w[k]).sort((a, b) => a - b)[Math.min(e.n, Math.floor(q * (e.n + 1)))]; e.m0 = md(0, 0.6); e.m1 = md(1, 0.4); if (e.m1 < e.m0) e.m0 = e.m1 = (e.m0 + e.m1) / 2; e.V = null; for (const k of ['x', 'z', 'nx', 'nz']) e[k] = Float32Array.from(e[k]); e.a.L.push([e, 1]); e.b.L.push([e, -1]); });
    this.nk = null; this.len = this.E.reduce((a, e) => a + e.len, 0);
  }

  // ---------- кто и где ----------
  // near — кто уже стоит рядом: одинаковых по соседству быть не должно
  person(g, kid, near) {
    const W = this.J.who, L = this.by ||= [0, 1, 2].map(k => W.map((w, i) => [w, i]).filter(([w]) => (w.kid ? 2 : w.g) === k).map(q => q[1])), A = L[kid ? 2 : g], Z = (this.last ||= [[], [], []])[kid ? 2 : g]; let i = pick(A); for (let q = 0; q < 14 && !kid && (Z.includes(i) || near?.some(o => o.i === i) || rnd() > (/Business|Adult_06/.test(W[i].n) ? 0.5 : 1)); q++) i = pick(A); Z.push(i); if (Z.length > 6) Z.shift(); const w = W[i], K = this.K[w.sk], c = pick(TOP), on = w.lum > 0 && rnd() < 0.78, k = 1 / Math.max(0.012, w.lum);
    return { i, w, K, g: w.g, kid: !!w.kid, sc: w.kid ? 0.93 + rnd() * 0.12 : 0.955 + rnd() * 0.085, r: c[0] * k, gr: c[1] * k, bl: c[2] * k, on: on ? 1 : 0, x: 0, y: H0 + 0.12, z: 0, yaw: 0, a: K.idle0, ta: rnd(), ra: 1, b: null, tb: 0, m: 0, fd: 0.25, near: false, d: 1e9, tl: 0, mode: 0, e: null, s: 0, u: 0, dir: 1, f: 0.55 + rnd() * 0.4, up: 0, uv: 0, bias: 0, nx: null, sw: 0, v: 1.3, vc: 0, wk: K.walk0, id: K.idle0, on2: false, q: rnd(), hold: 0, lead: null, ox: 0, oz: 0, side: 1, home: null, set: null, ct: 0, ft: 0, fs: 0, ly: 0, grp: null, wx: 0, wz: 0 };
  }
  gait(p, st) { const K = p.K, r = rnd(), g = p.g; p.wk = p.kid ? (rnd() < 0.5 ? K.walk0 : K.walk1) : st ? K.stroll : r < 0.08 ? K.wtext : r < 0.13 ? K.wcall : r < 0.5 ? K.walk0 : r < 0.68 ? K.walk1 : r < 0.9 ? K.walk2 : K.walk3; p.v = p.wk.v * p.sc * (0.93 + rnd() * 0.15); p.id = pick(p.kid ? [K.idle0, K.idle1, K.look] : p.wk === K.wtext ? [K.text] : p.wk === K.wcall ? [K.call] : [K.idle0, K.idle1, K.wait, K.look, K.text]); void g; }
  add(p) { p.near = false; p.wt = 0; p.no = p.lead ? p.lead.no : this.all.length; this.all.push(p); return p; }
  still(g, x, y, z, yaw, set, mode = 1, kid = false) { const p = this.person(g, kid, this.st.filter(q => Math.abs(q.x - x) + Math.abs(q.z - z) < 24)); this.st.push(p); p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.mode = mode; p.home = [x, z, yaw, y]; p.set = set.map(k => p.K[k]).filter(Boolean); p.a = pick(p.set); p.ct = 4 + rnd() * 14; return this.add(p); }
  walker(e, s, dir, st) { const p = this.person(rnd() < 0.52 ? 1 : 0); this.gait(p, st); p.a = p.wk; p.dir = dir; p.vc = p.v; p.e = e; p.s = s; this.lane(p); p.u = p.up; this.place(p, 1); p.yaw = Math.atan2(p.wx, p.wz); return this.add(p); }
  lane(p) { const e = p.e, w = e.m1 - e.m0; p.up = p.dir > 0 ? e.m0 + w * p.f : e.m1 - w * p.f; }
  mate(l, p, ox, oz) { p.lead = l; p.ox = ox; p.oz = oz; p.v = l.v; p.wk = p.kid ? p.K.walk0 : l.g === p.g && l.wk.k !== 'wtext' && l.wk.k !== 'wcall' ? p.K[l.wk.k] || p.K.walk0 : p.K.walk0; p.id = p.K.idle0; p.a = p.wk; p.vc = l.v; p.x = l.x; p.z = l.z; p.yaw = l.yaw; p.y = l.y; return this.add(p); }
  *seed(C) {
    this.st = []; const D = this.D, d = D.d, y3 = H0 + 0.12, free = (x, z, r = 0.3) => !this.hard(this.around(C, x, z, r + 0.2), x, z, r);
    // идущие: чем длиннее дорожка, тем больше людей; вдоль улиц гуще, чем во дворах
    const F = few(), W = this.E.filter(e => e.t !== 'x' && e.len > 3), den = e => (e.t === 'f' ? 1 / 18 : 1 / 10.5) * F, sum = W.reduce((a, e) => a + e.len * den(e), 0); let k = 0;
    for (const e of W) { let n = e.len * den(e); n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0); for (let i = 0; i < n; i++) { const st = e.t === 'f' && rnd() < 0.35, l = this.walker(e, rnd() * e.len, rnd() < 0.5 ? 1 : -1, st), r = rnd(); if (r < 0.26) this.mate(l, this.person(rnd() < 0.6 ? 1 - l.g : l.g), (rnd() < 0.5 ? -1 : 1) * 0.64, 0.04 - rnd() * 0.12); else if (r < 0.31) { const s = rnd() < 0.5 ? -1 : 1; this.mate(l, this.person(0, true), s * 0.52, -0.06); if (rnd() < 0.55) this.mate(l, this.person(1 - l.g), -s * 0.64, 0); } } if (++k % 30 === 0) yield; }
    this.nw = this.all.length; void sum;
    // на скамейках: сиденье на высоте 0,42 м, люди чуть ниже, чем на стуле
    for (const [x, z, r, u = 0] of d.bench) { if (rnd() > 0.17) continue; const y = D.y(x, z) ?? y3 + u * 0.03, two = rnd() < 0.45, s0 = rnd() < 0.5 ? -1 : 1, g0 = rnd() < 0.5 ? 1 : 0; for (let j = 0; j < (two ? 2 : 1); j++) { const s = (j ? -s0 : s0) * (0.36 + rnd() * 0.05), q = -0.05; this.still(j ? 1 - g0 : g0, x + Math.cos(r) * s + Math.sin(r) * q, y - 0.045, z - Math.sin(r) * s + Math.cos(r) * q, r + (two ? s * 0.35 : (rnd() - 0.5) * 0.2), ['sit0', 'sit1', 'sit2'], 2); } if (++k % 60 === 0) yield; }
    // в кафе
    for (const t of [...(D.tset || []), ...(D.tsin || [])]) { if (rnd() > 0.42) continue; const n = 1 + (rnd() * 2.6 | 0), a0 = rnd() * 4 | 0, y = t[1]; for (let j = 0; j < n; j++) { const a = (t[3] || 0) + (a0 + (n === 2 ? j * 2 : j)) % 4 * Math.PI / 2; this.still(rnd() < 0.55 ? 1 : 0, t[0] + Math.sin(a) * 0.82, y - ([0.035][t[5]] || 0), t[2] + Math.cos(a) * 0.82, a + Math.PI, ['sit0', 'sit1', 'sit2'], 2); } D.circ.push([t[0], t[2], 1.05, H0 - 1, 1.3]); C.addCirc?.(t[0], t[2], 1.05, H0 - 1, 1.3); if (++k % 40 === 0) yield; }
    for (const t of D.subs.flatMap(s => s.tset || [])) { if (rnd() > 0.5) continue; const n = 1 + (rnd() * 2.6 | 0), a0 = rnd() * 4 | 0; for (let j = 0; j < n; j++) { const a = (t[3] || 0) + (a0 + (n === 2 ? j * 2 : j)) % 4 * Math.PI / 2; this.still(rnd() < 0.55 ? 1 : 0, t[0] + Math.sin(a) * 0.82, t[1], t[2] + Math.cos(a) * 0.82, a + Math.PI, ['sit0', 'sit1', 'sit2'], 2); } if (++k % 60 === 0) yield; }
    for (const [x, y, z, r, s] of D.subs.flatMap(s => s.stand || [])) { this.still(rnd() < 0.55 ? 1 : 0, x, y, z, r, s || ['wait', 'idle0', 'look', 'idle1', 'text', 'photo'], 1); if (++k % 60 === 0) yield; }
    for (const [x, y, z, r] of D.stand || []) this.still(rnd() < 0.55 ? 0 : 1, x, y, z, r, ['wait', 'idle0', 'look', 'idle1']);
    // остановки: кто-то сидит под навесом, кто-то стоит и ждёт
    const G = rnd() < 0.5 ? 0 : 1; for (const [x, z, r] of d.stop || []) { const t = [Math.cos(r), -Math.sin(r)], n = [Math.sin(r), Math.cos(r)], at = (u, v) => [x + t[0] * (u - 2.3) + n[0] * v, z + t[1] * (u - 2.3) + n[1] * v]; for (const u of [0.95, 1.6, 2.3]) if (rnd() < 0.55) { const [a, b] = at(u, -0.27); this.still(rnd() < 0.5 ? G : 1 - G, a, H0 + 0.15 - 0.0, b, r + (rnd() - 0.5) * 0.3, ['sit0', 'sit1', 'sit2'], 2); } for (let i = 0; i < 5; i++) { const [a, b] = at(-1.6 + rnd() * 7.6, 0.75 + rnd() * 0.8); if (!free(a, b) || this.all.some(p => Math.hypot(p.x - a, p.z - b) < 0.75) || !this.ground(C, a, b, false)) continue; this.still(rnd() < 0.5 ? 1 : 0, a, H0 + 0.15, b, r + (rnd() - 0.5) * 1.2, ['wait', 'idle0', 'idle1', 'text', 'look', 'call']); } } yield;
    for (const [x, z, r] of d.kiosk || []) { const s = Math.sin(r), c = Math.cos(r), n = 1 + (rnd() * 2.7 | 0); for (let i = 0; i < n; i++) { const v = 1.95 + i * 0.85, u = (rnd() - 0.5) * 0.7 + i * 0.25, a = x + s * v + c * u, b = z + c * v - s * u; if (free(a, b)) this.still(rnd() < 0.5 ? 1 : 0, a, D.y(a, b) ?? y3, b, r + Math.PI + (rnd() - 0.5) * 0.3, i ? ['wait', 'idle0', 'text', 'look'] : ['idle0', 'idle1', 'wait']); } }
    // стоят и разговаривают, смотрят в телефон, снимают — у края дорожки, чтобы не мешать идущим
    const S = W.filter(e => e.m1 - e.m0 > 2.2 && e.len > 8); let got = 0; for (let q = 0; q < 4000 && got < 210; q++) { const e = pick(S), i = 1 + (rnd() * (e.n - 1) | 0); if (rnd() > e.len / 60) continue; let lo = 0, hi = 0; for (let j = e.o[i]; j < e.o[i + 1]; j++) if (e.v[j * 2 + 1] - e.v[j * 2] > hi - lo) { lo = e.v[j * 2]; hi = e.v[j * 2 + 1]; } if (hi - lo < 2.4) continue; const sd = rnd() < 0.5 ? 1 : -1, u = sd > 0 ? hi - 0.5 : lo + 0.5, x = e.x[i] + e.nx[i] * u, z = e.z[i] + e.nz[i] * u; if (this.all.some(p => p.mode && Math.hypot(p.x - x, p.z - z) < 7) || !free(x, z, 0.75)) continue; got++; const y = D.y(x, z) ?? H0 + 0.15, face = Math.atan2(-e.nx[i] * sd, -e.nz[i] * sd), r = rnd();
      if (r < 0.52) { const n = rnd() < 0.3 ? 3 : 2, R = n === 3 ? 0.62 : 0.5, a0 = rnd() * P2, grp = { L: [], t: 0 }; for (let j = 0; j < n; j++) { const a = a0 + j * P2 / n, X = x + Math.sin(a) * R, Z = z + Math.cos(a) * R; const p = this.still(rnd() < 0.5 ? 1 : 0, X, y, Z, a + Math.PI, ['listen', 'idle0'], 1); p.grp = grp; grp.L.push(p); } }
      else if (r < 0.86) this.still(rnd() < 0.5 ? 1 : 0, x, y, z, face + (rnd() - 0.5) * 1.6, pick([['text'], ['text', 'look'], ['call'], ['idle0', 'look', 'idle1'], ['wait', 'look']])); else { this.still(rnd() < 0.5 ? 1 : 0, x, y, z, face, ['photo', 'idle0', 'text']); const X = x + Math.sin(face) * 2.1, Z = z + Math.cos(face) * 2.1; if (this.ground(C, X, Z) && free(X, Z)) this.still(1, X, D.y(X, Z) ?? y, Z, face + Math.PI, ['idle0', 'idle1']); } if (q % 60 === 0) yield; }
    this.st = null; this.on = true;
  }

  // ---------- движения: плавная смена ----------
  play(p, c, f = 0.25) { if (!c) return; if (p.b) { if (p.b === c) return; if (p.a === c) { p.a = p.b; p.b = c; const t = p.ta; p.ta = p.tb; p.tb = t; p.m = 1 - p.m; p.fd = f; return; } if (p.m > 0.5) { p.a = p.b; p.ta = p.tb; } } else if (p.a === c) return; p.b = c; p.tb = c.v && p.a.v ? p.ta : rnd(); p.m = 0; p.fd = f; }
  tick(p, dt) { const a = p.a, r = c => (c.v ? clamp(p.vc / (c.v * p.sc), 0.55, 2) : 1); p.ta = (p.ta + dt * r(a) / a.D) % 1; if (p.b) { p.tb = (p.tb + dt * r(p.b) / p.b.D) % 1; p.m += dt / p.fd; if (p.m >= 1) { p.a = p.b; p.ta = p.tb; p.b = null; p.m = 0; } } }

  // ---------- шаг ----------
  at(e, s, u, o) { const g = s / e.st; let i = Math.floor(g); i = i < 0 ? 0 : i >= e.n ? e.n - 1 : i; const f = g - i, h = f < 0 ? 0 : f > 1 ? 1 : f, nx = e.nx[i] + (e.nx[i + 1] - e.nx[i]) * h, nz = e.nz[i] + (e.nz[i + 1] - e.nz[i]) * h; o.x = e.x[i] + (e.x[i + 1] - e.x[i]) * f + nx * u; o.z = e.z[i] + (e.z[i + 1] - e.z[i]) * f + nz * u; o.nx = nx; o.nz = nz; return o; }
  // свободный промежуток в точке i, ближайший к u и связанный с прошлым
  lim(e, i, u, a, b) { let bd = 1e9; for (let j = e.o[i]; j < e.o[i + 1]; j++) { const lo = e.v[j * 2], hi = e.v[j * 2 + 1]; let d = u < lo ? lo - u : u > hi ? u - hi : 0; if (lo > b + 0.3 || hi < a - 0.3) d += 50; if (d < bd) { bd = d; I.lo = lo; I.hi = hi; } } return I; }
  next(p) { const e = p.e, n = p.dir > 0 ? e.b : e.a, i = p.dir > 0 ? e.n : 0, dx = e.nz[i] * p.dir, dz = -e.nx[i] * p.dir; let s = 0; const W = []; for (const [q, d] of n.L) { if (q === e) continue; const j = d > 0 ? 0 : q.n, a = q.nz[j] * d * dx - q.nx[j] * d * dz, w = (q.t === 'x' ? 0.6 : 1) * (q.t === 'j' ? 0.5 : 1) * (0.32 + Math.max(0, a)); W.push(w); s += w; } if (!W.length) return p.nx = [e, -p.dir]; let r = rnd() * s, k = 0; for (const q of n.L) { if (q[0] === e) continue; if ((r -= W[k++]) <= 0) return p.nx = q; } return p.nx = n.L.find(q => q[0] !== e); }
  // насколько раньше конца дорожки сворачивать, чтобы идти по дуге, а не по углу
  turnAt(p) { const e = p.e, i = p.dir > 0 ? e.n : 0, [q, d] = p.nx, j = d > 0 ? 0 : q.n, ax = e.nz[i] * p.dir, az = -e.nx[i] * p.dir, bx = q.nz[j] * d, bz = -q.nx[j] * d, t = Math.atan2(ax * bz - az * bx, ax * bx + az * bz); return p.sw = q === e ? 0.6 : clamp(p.u * p.dir * Math.tan(clamp(t / 2, -0.95, 0.95)), -2, Math.min(2.4, e.len * 0.45)); }
  leaveX(p) { if (p.on2) { p.on2 = false; const L = p.e.P, i = L ? L.indexOf(p) : -1; if (i >= 0) L.splice(i, 1); } }
  // можно ли выходить на дорогу: машинам с этой улицы красный до конца перехода, поворачивающие далеко
  go(p, e) {
    const X = e.X, T = (e.r1 - e.r0) / p.v + 0.6; if (X.tl) { const t = this.D.ed.roads.SIGT.value, g = X.l.grp || 0; for (let k = 0; k <= T; k += 1.2) if (sigState(t + k, g, X.J.sid ?? X.J.id) !== 0) return false; }
    if (e.ct !== undefined && this.now - e.ct < 0.2 && this.now >= e.ct) return e.cv; e.ct = this.now; return e.cv = this.clear(e, X);
  }
  clear(e, X) {
    const [mx, mz] = [(e.x[0] + e.x[e.n]) / 2, (e.z[0] + e.z[e.n]) / 2]; for (const c of this.D.ed.traffic.cars) { if (Math.abs(c.x - mx) + Math.abs(c.z - mz) > 52) continue; let D = -c.s; const h = c.len / 2; for (let k = 0; k < c.route.length && D < 42; k++) { const L = c.route[k]; if (L.xw) for (const w of L.xw) { if (w.e !== e) continue; const g = D + w.s - h; if (g < -c.len - 1.6 || g > 40) continue; if (g < 1.4) return false; if (c.pw > 4) return false; if (X.tl && k === 0 && L.c === X.c && w.s > L.len / 2) continue; if (c.v > 1.2 && g < c.v * 3 + 3) return false; } D += L.len; } } return true;
  }
  // на самом переходе: перед носом стоит или проезжает машина — подождать, а не идти сквозь неё
  stand(p, e) {
    if (e.cq !== this.now) { e.cq = this.now; const L = e.cs ||= [], mx = (e.x[0] + e.x[e.n]) / 2, mz = (e.z[0] + e.z[e.n]) / 2, r = e.len / 2 + 9; L.length = 0; for (const c of this.D.ed.traffic.cars) if (Math.abs(c.x - mx) < r && Math.abs(c.z - mz) < r) L.push(c); }
    const dx = e.nz[0] * p.dir, dz = -e.nx[0] * p.dir; for (const c of e.cs) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), h = c.len / 2 + 0.45, w = 1.32, f = h + c.v * 0.8, i = (q, g) => { const x = p.x + dx * q - c.x, z = p.z + dz * q - c.z, l = x * s + z * k; return l > -h && l < g && Math.abs(x * k - z * s) < w; }; if ((i(0.45, f) || i(0.9, f)) && !i(0, h) && !(c.v > 0.5 && i(0, f))) return true; } return false;
  }
  walk(p, dt, near, C) {
    let e = p.e; const o = p.dir; let v = p.v; if (p.hold > 0) { p.hold -= dt; v = 0; }
    // переход: у бордюра ждём, потом идём чуть быстрее
    if (e.X) { const g = o > 0 ? p.s : e.len - p.s, r0 = o > 0 ? e.r0 : e.len - e.r1, r1 = o > 0 ? e.r1 : e.len - e.r0; if (!p.on2) { if (g < r0 && g >= r0 - 0.42 - p.q * 0.9) { if (this.go(p, e)) { p.on2 = true; e.P.push(p); } else v = 0; } } else { v *= 1.12; if (g > r1 + 0.15) this.leaveX(p); else if (near && this.stand(p, e, g)) v = 0; } }
    p.vc += (v - p.vc) * Math.min(1, dt * 5); if (p.vc < 0.04 && !v) p.vc = 0;
    // место поперёк дорожки: своя сторона, промежуток между скамейками и клумбами впереди
    const i = clamp(Math.round(p.s / e.st), 0, e.n), j = clamp(i + o, 0, e.n), k = clamp(i + 2 * o, 0, e.n); let t = p.up + p.bias * o, fr = false; const a = this.lim(e, i, p.u, p.u, p.u), a0 = a.lo, a1 = a.hi, b = this.lim(e, j, t, a0, a1), b0 = b.lo, b1 = b.hi, c = this.lim(e, k, t, b0, b1), c0 = c.lo, c1 = c.hi, d = this.lim(e, clamp(i + 3 * o, 0, e.n), t, c0, c1); t = clamp(clamp(clamp(clamp(t, d.lo, d.hi), c0, c1), b0, b1), a0, a1);
    let vl = 0.5 * p.vc + 0.08; const gap = p.u < b0 ? b0 - p.u : p.u - b1; if (gap > 0.03) vl = Math.max(vl, Math.min(1.5, gap * p.vc / Math.max(0.35, Math.abs(j * e.st - p.s) - 0.3)));   // предмет близко — отойти в сторону успеть
    if (near && C) { const r = this.skirt(p, C, t, a0, a1); if (r) { t = r[0]; fr = true; vl = Math.max(vl, 0.75); if (r[1]) p.vc = 0; } } void fr;
    p.uv += (clamp((t - p.u) * (gap > 0.03 ? 3 : 1.5), -vl, vl) - p.uv) * Math.min(1, dt * 5); p.u += p.uv * dt; p.s += o * p.vc * dt; p.bias *= Math.exp(-dt * 1.1);
    // дальше по маршруту
    for (let q = 0; q < 4; q++) { if (!p.nx) { this.next(p); p.sw = 99; } e = p.e; const rem = p.dir > 0 ? e.len - p.s : p.s; if (rem > 3.2) break; if (p.sw === 99 || rem > 0.8) this.turnAt(p); if (rem > p.sw) break; const [n, d] = p.nx; this.at(e, p.s, p.u, O); this.leaveX(p); if (n === e) { p.dir = -p.dir; p.nx = null; if (near && rnd() < 0.8) p.hold = 2 + rnd() * 5; this.lane(p); break; } const w = d > 0 ? 0 : n.n, ex = n.nz[w] * d, ez = -n.nx[w] * d, rx = O.x - n.x[w], rz = O.z - n.z[w], g = rx * ex + rz * ez, u = rx * n.nx[w] + rz * n.nz[w]; p.e = n; p.dir = d; p.s = d > 0 ? g : n.len - g; p.u = u; p.uv *= 0.5; p.nx = null; p.sw = 0; this.lane(p); }
    this.place(p, dt);
  }
  // координаты по пути; высота — по покрытию, у бордюров плавно
  place(p, dt) { const e = p.e; this.at(e, p.s, p.u, O); p.wx = O.x - p.x; p.wz = O.z - p.z; p.x = O.x; p.z = O.z; if (dt >= 1) { p.wx = O.nz * p.dir; p.wz = -O.nx * p.dir; p.y = this.gy(p); } }
  gy(p) { const e = p.e; if (e?.X && p.mode === 0) { const g = p.s; if (g > e.r0 - 0.05 && g < e.r1 + 0.05) return H0 + 0.015; const md = e.X.T.med > 1.5 && (e.ub === 0 ? g > e.r1 : g < e.r0); return H0 + (md ? 0.165 : 0.15); } return this.D.y(p.x, p.z) ?? H0 + 0.15; }
  // машина игрока стоит на пути: обойти с той стороны, где есть место
  skirt(p, C, t, lo, hi) {
    if (Math.abs(C.v) > 3 || Math.abs(C.x - p.x) + Math.abs(C.z - p.z) > 9) return null; const e = p.e; this.at(e, p.s, 0, Q); const tx = Q.nz * p.dir, tz = -Q.nx * p.dir; let a = 1e9, b = -1e9, u0 = 1e9, u1 = -1e9; for (const f of [1, -1]) for (const g of [1, -1]) { const x = C.x + C.fx * f * C.len / 2 - C.fz * g * C.wid / 2 - Q.x, z = C.z + C.fz * f * C.len / 2 + C.fx * g * C.wid / 2 - Q.z, s = x * tx + z * tz, u = x * Q.nx + z * Q.nz; a = Math.min(a, s); b = Math.max(b, s); u0 = Math.min(u0, u); u1 = Math.max(u1, u); } if (b < -0.35 || a > 4.2) return null; u0 -= 0.42; u1 += 0.42; if ((t < u0 || t > u1) && (p.u < u0 || p.u > u1) && (t < u0) === (p.u < u0)) return null;
    let q = null; const c = [u0, u1].sort((m, n) => Math.abs(m - p.u) - Math.abs(n - p.u)); for (const m of c) if (m >= lo - 0.05 && m <= hi + 0.05) { q = m; break; } if (q === null) for (const m of c) { const x = Q.x + Q.nx * m, z = Q.z + Q.nz * m; if (this.D.cls(x, z) !== 8 && !this.car(this.C, x, z) && !this.hard(this.around(this.C, x, z, 0.4), x, z, 0.25)) { q = m; break; } } if (q === null) return [p.u, true]; return [q, a < 0.75 && p.u > u0 + 0.12 && p.u < u1 - 0.12];
  }
  // спутник: рядом с ведущим, на узком месте — следом
  follow(p, dt) {
    const l = p.lead, s = Math.sin(l.yaw), c = Math.cos(l.yaw); let ox = p.ox, oz = p.oz; if (l.e && l.mode === 0 && !l.e.X) { const e = l.e, i = clamp(Math.round(l.s / e.st), 0, e.n), q = this.lim(e, i, l.u, l.u, l.u), r = l.dir > 0 ? q.hi - l.u : l.u - q.lo, f = l.dir > 0 ? l.u - q.lo : q.hi - l.u, need = Math.abs(ox); if ((ox > 0 ? r : f) < need - 0.12) { if ((ox > 0 ? f : r) >= need) ox = -ox; else { ox = 0; oz = -0.95 * Math.sign(p.ox || 1) * (p.ox > 0 ? 1 : -1.7); if (oz > 0) oz = -oz; } } }
    p.sx = (p.sx ?? ox) + (ox - (p.sx ?? ox)) * Math.min(1, dt * 1.6); p.sz = (p.sz ?? oz) + (oz - (p.sz ?? oz)) * Math.min(1, dt * 1.6); const tx = l.x - c * p.sx + s * p.sz, tz = l.z + s * p.sx + c * p.sz, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 9) { p.x = tx; p.z = tz; p.yaw = l.yaw; p.y = l.y; return; }
    const v = Math.min(d * 3.4, Math.max(l.vc * 1.7, 2.1)), k = d > 1e-4 ? Math.min(1, v * dt / d) : 0; p.wx = dx * k; p.wz = dz * k; p.x += p.wx; p.z += p.wz; if (p.dd < 4900) this.C.near(p.x, p.z, 0.24, H0 + 0.3, (nx, nz, q) => { p.x += nx * q; p.z += nz * q; }); const w = Math.hypot(p.wx, p.wz) / Math.max(dt, 1e-4); p.vc += (w - p.vc) * Math.min(1, dt * 6); p.mv = p.vc > (p.mv ? 0.22 : 0.42);
  }
  turn(p, y, dt, k = 6) { p.yaw = wrap(p.yaw + wrap(y - p.yaw) * Math.min(1, dt * k)); }

  // ---------- машина игрока ----------
  danger(p, C) { const a = Math.abs(C.v); if (a < 2.2) return 0; const g = C.v < 0 ? -1 : 1, rx = p.x - C.x, rz = p.z - C.z, l = (rx * C.fx + rz * C.fz) * g; // прохожий отскакивает, только когда машина уже рядом и катит прямо на него: полсекунды до удара. На дороге (переход) — чуть раньше.
    // Учитывается и руль: в повороте машина не едет прямо на тротуар, пугаться нечего
    const on = p.fs || this.car(this.C, p.x, p.z, 0), h = C.len / 2; if (l < -h || l > h + 0.9 + a * (on ? 0.75 : 0.5)) return 0; const s = -rx * C.fz + rz * C.fx - (C.k || 0) * l * l * 0.5, w = C.wid / 2 + (on ? 0.6 : 0.42); return Math.abs(s) < w ? (s || 1e-3) : 0; }
  // проезжая часть улицы (тротуар, трава и дворы — нет)
  car(C, x, z, m = 0.25) { return this.D.cls(x, z) === 0 && C.onLane(x, z, H0, m); }
  // куда отбежать: от дороги, мимо препятствий и так, чтобы уйти с пути машины. С дороги (переход) — к ближайшему тротуару
  away(p, C, city) {
    const X = p.x, Z = p.z, v = Math.abs(C.v), g = C.v < 0 ? -1 : 1, hx = C.fx * g, hz = C.fz * g, l = (X - C.x) * hx + (Z - C.z) * hz, s = -(X - C.x) * hz + (Z - C.z) * hx, w = C.wid / 2 + 0.75, on = this.car(city, X, Z, 0), L = this.around(city, X, Z, 6), T = Math.max(0, l - C.len / 2) / Math.max(v, 1);
    let rx = 0, rz = 0; if (!on) for (let i = 0; i < 16; i++) { const a = i * P2 / 16, x = Math.sin(a), z = Math.cos(a); for (let d = 0.5; d <= 9; d += 0.5) if (this.car(city, X + x * d, Z + z * d)) { const k = 1 / (d + 0.5); rx += x * k; rz += z * k; break; } } const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;   // где дорога
    let best = -1e9, bx = 0, bz = 0; for (let i = -9; i <= 9; i++) {
      const a = i * Math.PI / 12, c = Math.cos(a), n = Math.sin(a), x = hx * c - hz * n, z = hz * c + hx * n; let d = 0, r = 0; for (let q = 0.4; q <= (on ? 12 : 5.6); q += 0.4) { const px = X + x * q, pz = Z + z * q, k = this.D.cls(px, pz); if (k > 6 && k < 11 || q < 6 && this.hard(L, px, pz, 0.24)) break; if (this.car(city, px, pz)) { if (!on || r < q - 0.5) break; r = q; } d = q; }
      const sn = n < 0 ? -1 : 1, need = Math.max(0, w - s * sn), can = d * Math.abs(n), t = need / (4.1 * Math.max(0.05, Math.abs(n))) + 0.12, cross = s * sn < 0; let e = can >= need ? 10 - 1.5 * Math.min(4, t) : 5 * can / need; if (cross && t > T) e -= 9; e += Math.min(d, 4) * 0.4 - (x * rx + z * rz) * 6; if (on) e -= r * 0.7; if (p.fs) e += (x * p.fx + z * p.fz) * 1.2; if (d < 0.4) e -= 12;
      if (e > best) { best = e; bx = x; bz = z; } } p.fx = bx; p.fz = bz; p.fs = 1; p.fr = 0.22;
  }
  flee(p, dt, C, city) {
    const s = C ? this.danger(p, C) : 0; p.ft += dt; p.fr -= dt; if (s && (!p.fs || p.fr <= 0)) { if (!p.fs) p.ft = 0; this.away(p, C, city); }
    if (s) p.ft = Math.min(p.ft, 0.15); let run = p.ft < 0.4; if (p.fx === undefined) { p.fx = 0; p.fz = 0; }
    if (run && !this.car(city, p.x, p.z, 0) && this.car(city, p.x + p.fx * 0.4, p.z + p.fz * 0.4)) { if (s) this.away(p, C, city); if (this.car(city, p.x + p.fx * 0.4, p.z + p.fz * 0.4)) { run = false; p.vc = 0; } }   // у бордюра — стоп
    const v = run ? 5.2 : 0; p.vc += (v - p.vc) * Math.min(1, dt * (run ? 16 : 7)); p.x += p.fx * p.vc * dt; p.z += p.fz * p.vc * dt; city.near(p.x, p.z, 0.26, H0 + 0.2, (nx, nz, d) => { p.x += nx * d; p.z += nz * d; });
    if (run) this.turn(p, Math.atan2(p.fx, p.fz), dt, 13); else if (C) this.turn(p, Math.atan2(C.x - p.x, C.z - p.z), dt, 4); this.play(p, run ? p.K.run : p.vc > 0.5 ? p.K.walk0 : p.id === p.K.text || p.id === p.K.call ? p.K.look : p.id, run ? 0.12 : 0.3);
    if (p.ft > 1.7 + p.q * 2.2) { p.fs = 0; p.mode = p.home ? 5 : 0; if (p.e) { const e = p.e; let b = 0, bd = 1e9; for (let i = 0; i <= e.n; i++) { const d = (e.x[i] - p.x) ** 2 + (e.z[i] - p.z) ** 2; if (d < bd) { bd = d; b = i; } } const tx = e.nz[b], tz = -e.nx[b], g = (p.x - e.x[b]) * tx + (p.z - e.z[b]) * tz; p.s = b * e.st + g; p.u = (p.x - e.x[b]) * e.nx[b] + (p.z - e.z[b]) * e.nz[b]; p.uv = 0; p.nx = null; } p.vc = 0; }
  }
  // вернуться на своё место
  back(p, dt, city) { const [x, z, yaw] = p.home, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.06) { p.vc = 0; this.turn(p, yaw, dt, 4); if (Math.abs(wrap(p.yaw - yaw)) < 0.1) p.mode = 1; this.play(p, p.set[0], 0.4); return; } p.vc += (Math.min(1.3, d * 1.5 + 0.25) - p.vc) * Math.min(1, dt * 5); const k = Math.min(1, p.vc * dt / d); p.x += dx * k; p.z += dz * k; if (d > 0.7) city.near(p.x, p.z, 0.24, H0 + 0.2, (nx, nz, q) => { p.x += nx * q; p.z += nz * q; }); this.turn(p, Math.atan2(dx, dz), dt, 6); this.play(p, p.K.walk0, 0.25); }
  step(p, dt, near, C, city) {
    if (p.mode === 2) { if (near) { if ((p.ct -= dt) < 0) { p.ct = 6 + rnd() * 14; this.play(p, pick(p.set), 0.8); } this.tick(p, dt); } return; }
    if (near && C && p.mode !== 3 && this.danger(p, C)) { p.mode = 3; p.fs = 0; p.ft = 0; }
    if (p.mode === 3) this.flee(p, dt, near ? C : null, city);
    else if (p.mode === 5) this.back(p, dt, city);
    else if (p.mode === 1) { if (near) { const G = p.grp; if (G) { if (G.L[0] === p && (G.t -= dt) < 0) { G.t = 3 + rnd() * 6; G.k = rnd() * G.L.length | 0; } this.play(p, G.L[G.k] === p ? p.K[['talk0', 'talk1', 'talk2'][p.i % 3]] : p.K.listen, 0.5); } else if ((p.ct -= dt) < 0) { p.ct = 6 + rnd() * 16; this.play(p, pick(p.set), 0.5); } } }
    else if (p.lead) { this.follow(p, dt); const l = p.lead; if (near) { if (p.mv) this.turn(p, Math.atan2(p.wx, p.wz), dt); else this.turn(p, l.yaw + clamp(-p.ox, -0.5, 0.5) * 0.8, dt, 2.5); this.play(p, p.mv ? p.vc > 2.1 ? p.K.run : p.wk : p.id, 0.25); } else p.yaw = l.yaw; }
    else { this.walk(p, dt, near, C); const m = p.vc > 0.22; if (near) { if (m) this.turn(p, Math.atan2(p.wx, p.wz), dt); else if (p.e.X) this.turn(p, Math.atan2(p.e.nz[0] * p.dir, -p.e.nx[0] * p.dir), dt, 3); this.play(p, m ? p.wk : p.id, 0.28); } else if (m) p.yaw = Math.atan2(p.wx, p.wz); }
    if (near && C && Math.abs(C.x - p.x) + Math.abs(C.z - p.z) < 8) { const rx = p.x - C.x, rz = p.z - C.z, l = rx * C.fx + rz * C.fz, s = -rx * C.fz + rz * C.fx, h = C.len / 2 + 0.3, w = C.wid / 2 + 0.34; if (Math.abs(l) < h && Math.abs(s) < w) { const d = Math.min(w - Math.abs(s), 14 * dt + Math.abs(C.v) * dt) * (s < 0 ? -1 : 1); p.x -= C.fz * d; p.z += C.fx * d; if (p.mode === 0 && p.e && !p.lead) { this.at(p.e, p.s, p.u, O); p.u += (p.x - O.x) * O.nx + (p.z - O.z) * O.nz; } } }
    if (near) { const y = p.mode === 1 ? p.home[3] : p.lead || p.mode ? this.D.y(p.x, p.z) ?? H0 + 0.02 + (this.C.onLane(p.x, p.z, H0, 0) ? 0 : 0.13) : this.gy(p); p.y += (y - p.y) * Math.min(1, dt * 9); this.tick(p, dt); }
  }
  // идущие навстречу расходятся, догнавшие обходят
  avoid(L) {
    for (let i = 0; i < L.length; i++) { const p = L[i]; for (let j = i + 1; j < L.length; j++) { const q = L[j], x = q.x - p.x, z = q.z - p.z, d2 = x * x + z * z; if (d2 > 7.5 || p.lead === q || q.lead === p || p.lead && p.lead === q.lead) continue; const wp = p.mode === 0 && p.e && !p.lead, wq = q.mode === 0 && q.e && !q.lead; if (!wp && !wq) continue;
      const px = Math.sin(p.yaw) * p.vc, pz = Math.cos(p.yaw) * p.vc, qx = Math.sin(q.yaw) * q.vc, qz = Math.cos(q.yaw) * q.vc, vx = qx - px, vz = qz - pz, vv = vx * vx + vz * vz, t = vv > 0.02 ? clamp(-(x * vx + z * vz) / vv, 0, 2.2) : 0, cx = x + vx * t, cz = z + vz * t, m = Math.hypot(cx, cz); if (m > 0.66 || t === 0 && d2 > 0.4) continue; const w = 0.82 - m;
      if (wp) { const s = cx * -Math.cos(p.yaw) + cz * Math.sin(p.yaw); p.bias = clamp(p.bias + (s > 0.12 ? -1 : 1) * w * 0.35, -1, 1); } if (wq) { const s = -cx * -Math.cos(q.yaw) - cz * Math.sin(q.yaw); q.bias = clamp(q.bias + (s > 0.12 ? -1 : 1) * w * 0.35, -1, 1); }
      const d = Math.sqrt(d2); if (d < 0.5 && d > 1e-3) { const k = (0.5 - d) * 0.12 / d; for (const [a, g] of [[p, -1], [q, 1]]) { const f = a === p ? wp : wq; if (!f) continue; const e = a.e, n = clamp(Math.round(a.s / e.st), 0, e.n); a.u += (x * e.nx[n] + z * e.nz[n]) * k * g; } } } }
  }

  // ---------- связь с машинами: на каждой полосе — где зебра ----------
  attach(T) { this.lr = T.lanes; for (const L of T.lanes) L.xw = null; for (const X of this.xs) for (const e of X.E || []) for (const L of T.lanes) { if (L.c !== X.c) continue; const u = L.dir * L.off; if ((u - e.ua) * (u - e.ub) > 0) continue; (L.xw ||= []).push({ s: L.dir > 0 ? X.s : L.len - X.s, e, u }); } }

  begin(city) { if (city === this.gc) return; this.gc = city; this.all.length = 0; this.xs = []; this.gen = (function* (c) { yield* c.net(city); c.attach(c.D.ed.traffic); while (!c.ready) yield 1; yield* c.seed(city); })(this); }
  // люди расставляются заранее, пока закрыт экран загрузки
  async warmUp(city, stop = 2500) { if (this.gone || this.on) return; const t0 = performance.now(); this.C = city; this.begin(city); while (!this.on && performance.now() - t0 < stop) { const t = performance.now(); while (performance.now() - t < 50) { const r = this.gen.next(); if (r.done || r.value === 1 && performance.now() - t0 > 900) return; if (r.value === 1) break; } await new Promise(r => setTimeout(r)); } }
  // ---------- кадр ----------
  // E — где игрок, w — клин обзора, P — машина игрока { x, z, fx, fz, v, len, wid } или null
  update(dt, city, cam, w, E, P) {
    if (!this.ready || this.gone || this.D.far && !this.D.subs.some(s => s.far === false)) return; this.C = city; this.now += dt; if (!this.on) { const t = performance.now(); this.begin(city); while (performance.now() - t < 2) if (this.gen.next().done) break; if (!this.on) return; this.vis = 0; }
    if (this.D.ed.traffic.lanes !== this.lr) this.attach(this.D.ed.traffic); const c = cam.position, A = this.all, act = this.act, k = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1) / 0.4663; if (P) { P.len ??= 4.7; P.wid ??= 1.95; const q = this.hd; if (q && dt > 0 && Math.abs(P.v) > 1) { const k = clamp((q[0] * P.fz - q[1] * P.fx) / dt / Math.abs(P.v), -0.2, 0.2); this.kv = (this.kv || 0) + (k - (this.kv || 0)) * Math.min(1, dt * 8); } else this.kv = 0; this.hd = [P.fx, P.fz]; P.k = this.kv * (P.v < 0 ? -1 : 1); }
    // вдали люди двигаются по очереди, рядом — каждый кадр
    const jump = !this.ec || Math.hypot(c.x - this.ec[0], c.z - this.ec[1]) > 30, FK = FAR * LQ.k, R2 = FK * FK; if (jump) for (const p of act) p.near = false, p.wt = 0, p.tl = this.now; if (jump) { act.length = 0; for (const p of A) if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < R2) { p.near = true; act.push(p); } } this.ec = [c.x, c.z];
    if (dt > 0) { const n = Math.min(A.length, Math.ceil(A.length / 26)); for (let i = 0; i < n; i++) { const p = A[this.cur = (this.cur + 1) % A.length]; if (p.near) continue; const T = Math.min(1.6, this.now - p.tl); p.tl = this.now; if (T > 0) this.step(p, T, false, null, city); if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < R2) { p.near = true; act.push(p); } }
      const N = this.nr ||= []; N.length = 0; const f = this.fr = ((this.fr || 0) + 1) % 6; for (const p of act) { p.wt += dt; const m = p.dd > 10800 ? 3 : p.dd > 3000 ? 2 : 1; if (m > 1 && (p.no + f) % m) continue; const t = p.wt; p.wt = 0; this.step(p, t, true, P, city); if (p.dd < 46 * 46 && p.mode < 2) N.push(p); } if (N.length > 160) N.length = 160; this.avoid(N); }
    // кто в кадре
    this.vis = Math.min(1, this.vis + dt * 1.2); const M = this.M, S = this.sh, n = [0, 0, 0], h = [0, 0]; let np = 0; const out = (m, i, p, l, f) => { const a = m.geometry.userData.b.array, o = i * 16, L = p.w.L[l], A0 = p.a, B0 = p.b; a[o] = p.x; a[o + 1] = p.y; a[o + 2] = p.z; a[o + 3] = p.yaw; a[o + 4] = A0.o + p.ta * A0.n; a[o + 5] = B0 ? B0.o + p.tb * B0.n : 0; a[o + 6] = B0 ? p.m * p.m * (3 - 2 * p.m) : 0; if (l === 2) { if (B0 && p.m > 0.5) a[o + 4] = a[o + 5]; a[o + 5] = -1; } a[o + 7] = p.sc; a[o + 8] = L[0]; a[o + 9] = L[1]; a[o + 10] = p.i; a[o + 11] = f; a[o + 12] = p.r; a[o + 13] = p.gr; a[o + 14] = p.bl; a[o + 15] = p.on; };
    for (let i = act.length - 1; i >= 0; i--) { const p = act[i], x = p.x - c.x, z = p.z - c.z, d2 = p.dd = x * x + z * z; if (d2 > R2 * 1.1) { p.near = false; p.wt = 0; p.tl = this.now; act[i] = act[act.length - 1]; act.pop(); continue; } const y = p.y + 0.9 - c.y, d = Math.sqrt(d2 + y * y), f = Math.min(this.vis, clamp((FK - d) / 25, 0, 1)); if (f <= 0) continue;
      const g = d * k; if (this.X.seen(w, p.x, p.z, 1.3) && !this.X.shut(w, p.x, p.z, 0.9, p.y + 2.2)) { let l = g < L0 ? 0 : g < L1 ? 1 : 2; while (l < 2 && n[l] >= CAP[l]) l++; if (n[l] < CAP[l]) out(M[l], n[l]++, p, l, f); const t = p.b && p.m > 0.5 ? p.b : p.a; if (t.ph && g < 42 && np < 90) { const m = this.mp, a = m.geometry.userData.b.array, o = np * 16; out(m, np++, p, 1, f); a[o + 8] = t.ph[0]; a[o + 9] = 36; const c = p.i % 3 ? 0.012 : 0.62; a[o + 12] = c; a[o + 13] = c; a[o + 14] = c * 1.05; a[o + 15] = 0; } } const q = Math.hypot(p.x - E.x, p.z - E.z); if (q < SHD && this.X.seen(w, p.x, p.z, 9)) { let l = q < 20 && h[0] < SCAP[0] ? 0 : 1; if (h[l] < SCAP[l]) out(S[l], h[l]++, p, l + 1, 1); } }
    [...M, this.mp].forEach((m, i) => { const g = m.geometry, q = i < 3 ? n[i] : np; g.instanceCount = q; m.visible = q > 0; if (q) this.X.upd(g.userData.b, q * 16); }); S.forEach((m, i) => { const g = m.geometry; g.instanceCount = h[i]; m.userData.on = h[i] > 0; if (h[i]) this.X.upd(g.userData.b, h[i] * 16); }); this.cnt = [n, h, act.length];
  }
}
