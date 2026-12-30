// Живой асфальт для всех дорог: зерно щебня, пятна, колеи, трещины, битумные швы, заплатки, выбоины, люки, решётки, следы шин.
// Всё рисуется прямо в шейдере по координатам дороги, без единой лишней детали в сцене: один набор из четырёх слоёв (textures/road_*.webp, tools/roadtex.py).
// Рисунок нигде не повторяется: место, вид и размер каждой заплатки и люка выбираются по номеру клетки дороги.
import * as THREE from 'three';
import { TEX } from './textures.js';
import { PHONE, gpuOnly } from './mem.js';
import { fogHook } from './sky.js';

const blank = (() => { const d = new Uint8Array(16); d.set([128, 128, 128, 255, 0, 0, 0, 255, 128, 128, 128, 255, 60, 60, 60, 0]); const t = new THREE.DataArrayTexture(d, 1, 1, 4); t.needsUpdate = true; return t; })();
export const RD = { value: blank };   // пока картинки едут — ровный асфальт
// слой 0: R — яркость щебня, GB — его рельеф; 1: трещины, битум, резина; 2: снимок асфальта сверху 30 × 30 м; 3: люки и выбоины
export function buildRoad(imgs, aniso = 8) {
  const N = PHONE ? 512 : 1024, D = new Uint8Array(N * N * 4 * 4), c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  imgs.forEach((im, k) => { g.clearRect(0, 0, N, N); g.drawImage(im, 0, 0, N, N); D.set(g.getImageData(0, 0, N, N).data, N * N * 4 * k); });
  for (let y = 0, M = N - 1; y < N; y++) { const a = y * N, u = ((y + M) & M) * N, d = ((y + 1) & M) * N;
    for (let x = 0; x < N; x++) { const l = (x + M) & M, r = (x + 1) & M, i = (a + x) * 4; D[i + 1] = Math.max(0, Math.min(255, 128 + (D[(a + l) * 4] - D[(a + r) * 4]) * 0.75)); D[i + 2] = Math.max(0, Math.min(255, 128 + (D[(u + x) * 4] - D[(d + x) * 4]) * 0.75)); } }
  const t = new THREE.DataArrayTexture(D, N, N, 4); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, aniso); t.needsUpdate = true;
  c.width = 0; RD.value = gpuOnly(t); return t;
}

// roadA(w, q, l): w — место в мире (x, z); q = (вдоль, вбок) от оси; l = (начало полос от оси, ширина полосы, число полос, город 0/1). Ширина 0 — площадка без полос.
// Итог: rdC — цвет, rdR — шероховатость, rdN — наклон в осях мира, rdW — насколько вытерта краска поверх
export const ROADG = `
uniform highp sampler2DArray rdT; uniform sampler2D rdM; vec3 rdC; float rdR, rdW; vec2 rdN;
float rh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 rh4(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.103, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
void roadA(vec2 w, vec2 q, vec4 l){
  vec2 wx = dFdx(w), wy = dFdy(w), qx = dFdx(q), qy = dFdy(q); float f = max(length(wx), length(wy)), nr = 1.0 - smoothstep(0.05, 0.16, f); bool lane = l.y > 0.0;
  vec2 r = vec2(w.x * 0.83 + w.y * 0.56, w.y * 0.83 - w.x * 0.56), rx = vec2(wx.x * 0.83 + wx.y * 0.56, wx.y * 0.83 - wx.x * 0.56), ry = vec2(wy.x * 0.83 + wy.y * 0.56, wy.y * 0.83 - wy.x * 0.56);
  vec3 M1 = texture2D(rdM, r * 0.013).rgb; float m0 = M1.g, m1 = M1.r, m2 = texture2D(rdM, w * 0.11 + 0.6).r;
  vec4 g = textureGrad(rdT, vec3(w / 1.9, 0.0), wx / 2.9, wy / 2.9), G = vec4(0.5); if (f < 0.07) G = textureGrad(rdT, vec3(r / 6.3, 0.0), rx / 9.0, ry / 9.0); float a = textureGrad(rdT, vec3(r / 29.0, 2.0), rx / 29.0, ry / 29.0).r - 0.5; a *= 0.75;
  float gr = (g.r - 0.5) * 1.15 + (G.r - 0.5) * 0.75; rdN = (g.gb - 0.5) * 1.7 * (1.0 - smoothstep(0.006, 0.05, f)); rdR = 0.9; rdW = 0.0;
  // тон: старый серый асфальт и более свежий тёмный, крупные и мелкие пятна
  float old = smoothstep(0.3, 0.72, m0 * 0.6 + m1 * 0.45); float t = mix(0.72, 1.36, old) * mix(0.82, 1.18, m2) * (1.0 + a * (lane ? 1.1 : 1.5)) * (1.0 + gr * 0.95);
  vec3 tint = mix(vec3(0.97, 0.99, 1.04), vec3(1.05, 1.01, 0.95), old * 0.8 + m2 * 0.2); float dark = 0.0, tar = 0.0; vec4 dcl = vec4(0.0);
  float u = abs(q.y), hw = l.x + l.y * l.z, ed = 1e3, lu = 0.0, li = 0.0;
  if (lane) { ed = hw - u; li = clamp(floor((u - l.x) / l.y), 0.0, l.z - 1.0); lu = u - l.x - (li + 0.5) * l.y; float in0 = step(l.x, u);
    float wt = exp(-pow((abs(lu + (m2 - 0.5) * 0.3) - 0.82) / 0.3, 2.0)) * in0, oil = exp(-pow((lu + (m1 - 0.5) * 0.5) / 0.26, 2.0)) * in0, st; vec3 Q = texture2D(rdM, vec2(q.x * 0.013, q.y * 0.4 + li * 0.31)).rgb; st = Q.r;
    t *= 1.0 - wt * mix(0.14, 0.34, st); rdR -= wt * 0.08; rdN *= 1.0 - wt * 0.45; dark += oil * smoothstep(0.38, 0.75, st) * 0.42; rdW += wt * 0.28;
    // шов укладки на границе полос и у оси: тонкий, рваный, местами залит
    float j = abs(abs(lu) - l.y * 0.5) + (m2 - 0.5) * 0.03, js = Q.b; dark += (1.0 - smoothstep(0.008, 0.02 + f, j)) * smoothstep(0.42, 0.6, js) * 0.6 * min(1.0, 0.035 / max(f, 0.035)); }
  // трещины, битумные швы и следы торможения — участками
  { vec2 c = lane ? vec2(q.x, q.y + 2.7) : r, cx = lane ? qx : rx, cy = lane ? qy : ry; vec3 k = textureGrad(rdT, vec3(c / 15.0, 1.0), cx / 15.0, cy / 15.0).rgb;
    vec3 A = texture2D(rdM, c * vec2(0.0073, 0.018) + 0.11).rgb; float a1 = smoothstep(0.46, 0.62, A.r), a2 = smoothstep(0.44, 0.58, A.g), a3 = smoothstep(0.42, 0.62, A.b);
    float cr = smoothstep(0.22, 0.75, k.r) * a1; tar = smoothstep(0.35, 0.75, k.g) * a2; dark += cr * 0.72 + k.b * a3 * 0.62; rdW += cr * 0.8 + tar * 0.7; rdR -= k.b * a3 * 0.05; }
  if (f < 0.35) {
    float aa = f * 0.8 + 0.006, wob = (m2 - 0.5) * 0.12 + gr * 0.03;
    // поперечная траншея через всю дорогу: раскопали, закопали, закатали
    if (lane) { float s = q.x / 57.0, i = floor(s); vec4 h = rh4(vec2(i, 7.3 + l.x)); if (h.x < 0.34 + 0.2 * l.w) { float d = (fract(s) - 0.15 - h.y * 0.7) * 57.0 + q.y * (h.z - 0.5) * 0.35, hh = 0.3 + h.w * 0.55, e = abs(d) - hh + wob * 0.5, in1 = 1.0 - smoothstep(-aa, aa, e); t = mix(t, (h.z < 0.6 ? 0.62 : 1.24) * (1.0 + gr * 0.8) * mix(0.92, 1.08, m2), in1 * 0.85); dark *= 1.0 - in1 * 0.7; tar = max(tar * (1.0 - in1), (1.0 - smoothstep(0.025, 0.03 + aa, abs(e))) * 0.85); } }
    // клетка: полоса × 11 м (на площадке 9 × 9 м) — заплатка, выбоина, облупившийся верх, люк
    vec2 sz = lane ? vec2(11.0, l.y) : vec2(9.0), c = lane ? vec2(q.x, u - l.x) : r, id = floor(c / sz), p = c - (id + 0.5) * sz; id += lane ? vec2(0.0, 31.0 * step(0.0, q.y) + l.z * 5.0) : vec2(71.0); vec4 h = rh4(id), h2 = rh4(id + 113.7); vec2 cx = lane ? vec2(qx.x, qx.y * sign(q.y)) : rx, cy = lane ? vec2(qy.x, qy.y * sign(q.y)) : ry;
    if (!lane || (u > l.x && u < hw)) {
      if (h.x < 0.25) { // заплатка
        vec2 b = vec2(0.7 + h.y * 2.6, min(0.45 + h.z * 1.25, sz.y * 0.5 - 0.08)), o = vec2((h.w - 0.5) * (sz.x - b.x * 2.0 - 0.4), (h2.x - 0.5) * max(0.0, sz.y - b.y * 2.0 - 0.12)), d = abs(p - o + wob * 0.4) - b; float e = max(d.x, d.y), in1 = 1.0 - smoothstep(-aa, aa, e), v = h2.y < 0.62 ? 0.56 + h2.z * 0.18 : 1.2 + h2.z * 0.2;
        t = mix(t, v * (1.0 + gr * 1.1) * (1.0 + a * 0.4) * mix(0.9, 1.1, m2), in1 * 0.9); dark *= 1.0 - in1 * 0.75; tar = max(tar * (1.0 - in1), (1.0 - smoothstep(0.02, 0.03 + aa, abs(e + 0.01))) * step(0.3, h2.w) * smoothstep(0.32, 0.52, m2 + gr * 0.25) * 0.9); rdW += in1 * 0.12; }
      float k = h2.x, ty = -1.0; vec2 s = vec2(0.36), o = vec2((h.w - 0.5) * 7.0, 0.0); vec4 bx = vec4(0.0, 0.0, 0.25, 0.25);
      if (l.w > 0.5 && h.x > 0.86) { ty = 0.0; bx.x = floor(h.y * 2.99) * 0.25; o.y = lane ? (h.z < 0.5 ? 0.0 : (h.z - 0.75) * 1.6) : (h.z - 0.5) * 5.0; }                                                       // люк
      else if (h.x > 0.25 && h.x < (l.w > 0.5 ? 0.31 : 0.29)) { ty = 1.0; bx.xy = vec2(floor(h.y * 3.99) * 0.25, 0.25); s = vec2(0.28 + h.z * 0.2); o.y = (h2.y - 0.5) * (sz.y - 1.1); }                                  // выбоина
      else if (h.x > 0.31 && h.x < 0.41) { ty = 2.0; bx = vec4(0.0, h.y < 0.5 ? 0.5 : 0.75, 1.0, 0.25); s = vec2(1.5 + h.z, 0.3 + h.z * 0.12); o.y = (h2.y < 0.5 ? -1.0 : 1.0) * (lane ? 0.82 : 2.0); }                 // облупился верхний слой
      if (ty < 0.0 && l.w > 0.5 && lane && li > l.z - 1.5) { float i = floor(q.x / 34.0); vec2 e = vec2(q.x - (i + 0.3 + rh(vec2(i, 3.0)) * 0.4) * 34.0, ed - 0.27); if (abs(e.x) < 0.4) { ty = 3.0; p = e; o = vec2(0.0); s = vec2(0.38, 0.27); bx = vec4(0.75, 0.0, 0.25, 0.25); } }   // решётка у бордюра
      if (ty >= 0.0) { vec2 v = (p - o) / s; if (max(abs(v.x), abs(v.y)) < 1.0) { vec2 kf = 0.5 / s * bx.zw; vec4 d = textureGrad(rdT, vec3(bx.xy + (v * 0.5 + 0.5) * bx.zw, 3.0), cx * kf, cy * kf); vec3 dc = d.rgb * d.rgb; float al = d.a;
          if (ty == 0.0 || ty == 3.0) { rdR = mix(rdR, 0.5, al); dc *= 0.85; } dcl = vec4(dc * (ty == 1.0 ? 0.75 : 0.9) * mix(0.8, 1.1, m2), al); rdN *= 1.0 - al * 0.6; rdW += ty > 0.5 ? al * 0.6 : al; } }
      if (l.w > 0.5 && h.x > 0.86) { float rr = length(p - o); float ring = smoothstep(0.35, 0.37, rr) * (1.0 - smoothstep(0.5, 0.62 + wob, rr)); t *= 1.0 - ring * 0.32; }   // вокруг люка асфальт темнее: ставили заново
    }
    // край: пыль, песок, мелкие камни; у бордюра ещё и темная кромка от воды
    if (lane) { float du = (1.0 - smoothstep(0.05, 0.75 + m1 * 0.7, ed)) * smoothstep(0.32, 0.62, m2 * 0.6 + m1 * 0.45); tint = mix(tint, vec3(1.75, 1.58, 1.3) * (0.9 + gr * 1.4) / max(t, 0.4), du * 0.5); dark += (1.0 - smoothstep(0.0, 0.16, ed)) * 0.3 * l.w; }
  }
  rdC = vec3(0.069, 0.0695, 0.071) * tint * t * (1.0 - clamp(dark, 0.0, 0.85)); rdC = mix(rdC, vec3(0.0085, 0.0085, 0.009), tar * 0.88); rdR = mix(rdR, 0.82, tar); rdN *= 1.0 - tar * 0.8; rdC = mix(rdC, dcl.rgb, dcl.a); rdW = clamp(rdW, 0.0, 1.0);
}`;
export const roadU = sh => { sh.uniforms.rdT = RD; sh.uniforms.rdM = { value: TEX.macro }; };
// обычный материал (площадка АЗС, парковка, двор) превращается в живой асфальт: место берётся из мировых координат, k — яркость
export function roadPad(m, k = 1, city = 1) {
  m.map = null; m.normalMap = null;
  m.onBeforeCompile = sh => { fogHook(sh); roadU(sh);
    sh.vertexShader = 'varying vec3 vRw;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vRw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vRw = (modelMatrix * vec4(position, 1.0)).xyz;
      #endif`);
    sh.fragmentShader = ROADG + '\nvarying vec3 vRw;\n' + sh.fragmentShader.replace('#include <map_fragment>', `roadA(vRw.xz, vRw.xz, vec4(0.0, 0.0, 0.0, ${city.toFixed(1)})); diffuseColor.rgb = rdC * ${k.toFixed(2)};`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rdR;').replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rdN.x, 0.0, rdN.y, 0.0)).xyz);'); };
  m.customProgramCacheKey = () => 'roadpad-' + k + city; return m;
}
