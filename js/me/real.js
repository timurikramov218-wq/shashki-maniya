// Настоящие стены: фотоматериалы Poly Haven (штукатурка, кирпич, камень, черепица, доски) поверх готовых моделей домов.
// Развёртка не нужна: рисунок ложится по самой поверхности (вдоль стены и вверх, по скату крыши), в метрах, поэтому кирпич и черепица
// у всех домов одного размера. Сверху — потёки, пыль у земли, выцветшая краска; у стёкол — тёмное отражающее стекло.
import * as THREE from 'three';
import { PHOTO } from '../textures.js';
import { fogHook } from '../sky.js';

// размер плитки в метрах и средний цвет (линейный) — чтобы свой цвет дома не менялся
const SET = { wplas: [2, 0.434, 0.392, 0.332], wbrick: [1.4, 0.27, 0.136, 0.08], wstone: [3, 0.43, 0.328, 0.231], wroof: [4, 0.238, 0.174, 0.119], wslate: [1.5, 0.188, 0.195, 0.188], wwood: [1.8, 0.117, 0.07, 0.041] };
export const NOISE = `float rH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }
// m — место на стене (м), h — высота над землёй: потёки, пятна, пыль у цоколя
vec3 rDirt(vec3 c, vec2 m, float h, float k){
  float st = smoothstep(0.52, 0.95, rN(vec2(m.x * 2.6, m.y * 0.16))) * (0.4 + 0.6 * rN(vec2(m.x * 9.0, m.y * 0.5))), sp = rN(m * 0.33 + 7.3) * 0.65 + rN(m * 1.1) * 0.35;
  float gr = exp(-max(h, 0.0) * 1.7) * (0.55 + 0.45 * rN(vec2(m.x * 1.7, 3.1)));
  c *= mix(vec3(1.0), vec3(0.6, 0.55, 0.47), st * 0.4 * k); c *= 1.0 + (sp - 0.5) * 0.34 * k; return mix(c, c * vec3(0.5, 0.44, 0.36), gr * 0.75 * k); }
`;

// из чего сделана часть: по имени материала; крашеные части без картинки — штукатурка, а скаты у них — черепица
const kindOf = m => { const n = m.name || ''; if (/glass|window_pane|translucent|water|pond/i.test(n)) return 'glass'; if (/brick|cega|klinkier/i.test(n)) return 'wbrick'; if (/wood|plank|madeira|desk|drewno|brus|board|bark|siding|log/i.test(n)) return 'wwood'; if (/stone|pedra|block/i.test(n)) return 'wstone'; return 'wplas'; };

// у предметов из кода (userData.wear) свои потёртости: здесь их заменяет материал стены, вместе два шейдера не собираются
export function real(m, P = {}, tower) {
  if (!m.isMeshStandardMaterial || m.userData.real || m.alphaTest > 0 || !PHOTO.wplas_d) return m; m.userData.real = 1;
  const kind = P.wall || kindOf(m), tex = !!m.map;
  if (tower && (m.metalnessMap || m.emissiveMap || /glass|window|blind|emmi|parra|billb|light/i.test(m.name) || m.color.b > m.color.r * 1.6 && !tex)) { if (!tex) { const l = m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11; m.color.lerp(new THREE.Color(l, l, l), 0.7).multiplyScalar(0.45); m.roughness = 0.06; m.envMapIntensity = 1.2; } return m; }   // стёкла высоток остаются стёклами
  if (kind === 'glass' || m.transparent) { m.roughness = 0.05; m.metalness = 0; m.envMapIntensity = 1.35; if (!tex) m.color.multiplyScalar(0.35); m.opacity = Math.max(m.opacity, 0.72); return m; }
  const W = SET[kind], rk = P.roof || (m.color.b > m.color.r * 0.95 && !m.vertexColors ? 'wslate' : 'wroof'), R = SET[rk], wear = m.userData.wear, base = wear ? null : m.onBeforeCompile, key = wear ? 'vcr' : m.customProgramCacheKey?.call(m) || '', wd = tex ? (P.det ?? 0.42) : 0.95, nk = tex ? (P.det ?? 0.42) * 1.1 : 1;
  m.roughness = Math.max(m.roughness, 0.72); m.metalness = Math.min(m.metalness, 0.1); m.envMapIntensity = 0.6; if (m.normalMap) m.normalScale.multiplyScalar(1.25);
  const U = { uWd: { value: PHOTO[kind + '_d'] }, uWn: { value: PHOTO[kind + '_n'] }, uRd: { value: PHOTO[rk + '_d'] }, uRn: { value: PHOTO[rk + '_n'] }, uWs: { value: new THREE.Vector4(...W) }, uRs: { value: new THREE.Vector4(...R) }, uRk: { value: new THREE.Vector3(wd, nk, tower ? 0.5 : tex ? 0.75 : 1) } };   // числа — в uniform: шейдер один на все дома, собирается быстрее
  m.onBeforeCompile = (sh, rd) => {
    if (base) base.call(m, sh, rd); else fogHook(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vRp, vRn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRp = position; vRn = normal;
      #ifdef USE_INSTANCING
      vRp *= length(instanceMatrix[0].xyz);
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uWd, uWn, uRd, uRn; uniform vec4 uWs, uRs; uniform vec3 uRk; varying vec3 vRp, vRn; vec3 rNt = vec3(0.0, 0.0, 1.0); vec3 rTx = vec3(1.0, 0.0, 0.0), rTy = vec3(0.0, 1.0, 0.0); float rNk = 0.0;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vRn); vec2 hz = n.xz; float hl = length(hz); hz = hl > 0.02 ? hz / hl : vec2(0.0, 1.0);
        float an = floor((atan(hz.x, hz.y) + 0.41) / 0.7853982) * 0.7853982 + 0.3827; if (length(fwidth(vRn)) > 0.0004) hz = vec2(sin(an), cos(an));   // круглые башни и колонны: по граням, иначе рисунок тянется полосами
        vec2 ax = vec2(hz.y, -hz.x);
        float up = abs(n.y); bool roofK = ${tex ? 'false' : 'n.y > 0.22 && n.y < 0.985'};
        vec2 m2 = vec2(dot(vRp.xz, ax), up > 0.92 ? dot(vRp.xz, hz) : vRp.y / max(sqrt(1.0 - n.y * n.y), 0.3));
        vec2 wu = m2 / uWs.x, ru = m2 / uRs.x, wx = dFdx(wu), wy = dFdy(wu), rx = dFdx(ru), ry = dFdy(ru);
        rTx = vec3(ax.x, 0.0, ax.y); rTy = normalize(cross(n, rTx)); if (rTy.y < 0.0) rTy = -rTy;
        vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)), sat = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(max(c.r, max(c.g, c.b)), 0.02);
        c = mix(vec3(l), c, 1.0 - 0.45 * smoothstep(0.35, 0.9, sat)); c *= min(1.0, 0.55 / max(max(c.r, max(c.g, c.b)), 0.001) * 0.6 + 0.4);
        vec3 d; if (roofK) { d = textureGrad(uRd, ru, rx, ry).rgb / uRs.yzw; rNt = textureGrad(uRn, ru, rx, ry).xyz * 2.0 - 1.0; rNk = 1.2; c = c * mix(vec3(1.0), d, 0.95) * (0.82 + 0.36 * rN(m2 * 0.5)); }
        else { d = textureGrad(uWd, wu, wx, wy).rgb / uWs.yzw; rNt = textureGrad(uWn, wu, wx, wy).xyz * 2.0 - 1.0; rNk = uRk.y; float dl = dot(d, vec3(0.333)); c *= mix(vec3(1.0), ${tex ? 'vec3(dl)' : 'd'}, uRk.x); c = rDirt(c, m2, vRp.y, uRk.z * (1.0 - smoothstep(0.5, 0.9, up))); }
        diffuseColor.rgb = c; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 t = rTx, b = rTy; 
        t = vRt * t; b = vRt * b; normal = normalize(normal + (normalize(t) * rNt.x + normalize(b) * rNt.y) * rNk * faceDirection); }`);
    // оси поверхности → в систему камеры (дом стоит повёрнутым, поэтому нужна и матрица экземпляра)
    sh.vertexShader = 'varying mat3 vRt;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vRt = normalMatrix;
      #ifdef USE_INSTANCING
      vRt = normalMatrix * mat3(instanceMatrix) / length(instanceMatrix[0].xyz);
      #endif`);
    sh.fragmentShader = 'varying mat3 vRt;\n' + sh.fragmentShader;
  };
  m.customProgramCacheKey = () => key + '-real' + (tex ? 't' : ''); m.needsUpdate = true; return m;
}
