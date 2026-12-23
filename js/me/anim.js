// Всё, что движется на карте само: материал получает короткую вставку в вершинный шейдер, и движение считает видеокарта —
// сколько бы копий ни стояло, процессору это ничего не стоит. У каждой копии своя фаза (от места на карте).
import * as THREE from 'three';
export const SPIN_T = { value: 0 }, DAY = { value: 13 };
export const LIVE = [];   // (t, night) => … — огни, которые мигают и загораются ночью
export const tick = (t, night, hour) => { SPIN_T.value = t; DAY.value = hour; for (const f of LIVE) f(t, night); };

const HEAD = `uniform float uSpT, uDay; uniform vec3 uSpP; uniform vec4 uSpA; attribute float aHand;
  float spPh() {\n#ifdef USE_INSTANCING\n return fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071) * 6.2832;\n#else\n return 0.0;\n#endif\n }
  mat2 spR(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n`;
const V = 'transformed', MODE = {
  // лодка на волне: вверх-вниз, крен и дифферент; uSpA — высота, угол
  bob: `float a = uSpT * 0.9 + spPh(); ${V}.xy = spR(sin(a * 0.83) * uSpA.y) * ${V}.xy; ${V}.yz = spR(sin(a * 0.61 + 1.0) * uSpA.y * 0.5) * ${V}.yz; ${V}.y += sin(a) * uSpA.x;`,
  // качание вокруг точки: угол, скорость, сдвиг фазы для второй половины (вторые качели)
  swayX: `float a = sin(uSpT * uSpA.y + spPh() + step(0.0, ${V}.x) * uSpA.z) * uSpA.x; ${V}.yz = spR(a) * (${V}.yz - uSpP.yz) + uSpP.yz;`,
  swayY: `float a = sin(uSpT * uSpA.y + spPh()) * uSpA.x; ${V}.xz = spR(a) * (${V}.xz - uSpP.xz) + uSpP.xz;`,
  // ходит по кругу радиуса uSpA.x, носом по ходу
  roam: `float a = uSpT * uSpA.y + spPh(); ${V}.y += sin(uSpT * 2.3 + spPh()) * uSpA.z; ${V}.xz = spR(a) * (${V}.xz + vec2(uSpA.x, 0.0));`,
  // тележка крана ходит вдоль стрелы: размах, скорость; груз (y ниже uSpP.y) опускается и поднимается
  slide: `float a = uSpT * uSpA.y + spPh(); ${V}.z += (sin(a) * 0.5 - 0.5) * uSpA.x; if (${V}.y < uSpP.y) ${V}.y += sin(a * 2.3) * uSpA.z;`,
  flag: `float k = clamp(${V}.x, 0.0, 1.0), a = uSpT * 5.0 + spPh(); ${V}.z += (sin(${V}.x * 2.6 - a) * 0.17 + sin(${V}.x * 4.1 - a * 1.3 + ${V}.y) * 0.05) * k; ${V}.y -= ${V}.x * ${V}.x * 0.018;`,
  // шар: плавно поднимается и опускается, ветер водит его по кругу
  fly: `float a = uSpT * uSpA.y + spPh(); ${V}.y += (0.5 - 0.5 * cos(a)) * uSpA.x; ${V}.x += sin(a * 0.7) * uSpA.x * 0.35 * (0.5 - 0.5 * cos(a)); ${V}.z += (0.5 - 0.5 * cos(a)) * uSpA.x * 0.3 * sin(a * 0.45);`,
  jet: `float a = uSpT * 11.0; ${V}.y += (sin(a + ${V}.x * 7.0 + ${V}.y * 5.0) + sin(a * 1.7 + ${V}.z * 9.0)) * 0.035; ${V}.x += sin(a * 1.3 + ${V}.y * 8.0) * 0.02;`,
  // стрелки часов: aHand — оборотов за сутки
  hand: `${V}.xy = spR(-uDay / 24.0 * 6.2832 * aHand) * (${V}.xy - uSpP.xy) + uSpP.xy;`,
};
function hook(m, mode, piv, A) {
  const uP = { value: new THREE.Vector3(...piv) }, uA = { value: new THREE.Vector4(...A, 0, 0, 0, 0).set(A[0] || 0, A[1] || 0, A[2] || 0, A[3] || 0) }; if (mode === 'roam') m.userData.roam = uA.value;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uSpT: SPIN_T, uDay: DAY, uSpP: uP, uSpA: uA }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (mode === 'hand' ? HEAD : HEAD.replace('attribute float aHand;', ''))).replace('#include <begin_vertex>', '#include <begin_vertex>\n { ' + MODE[mode] + ' }'); };
  const pre = m.onBeforeCompile; if (mode === 'roam' || mode === 'swayY') m.onBeforeCompile = sh => { pre(sh); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n { float a = ' + (mode === 'roam' ? 'uSpT * uSpA.y + spPh()' : 'sin(uSpT * uSpA.y + spPh()) * uSpA.x') + '; objectNormal.xz = spR(a) * objectNormal.xz; }'); };
  m.customProgramCacheKey = () => 'live-' + mode; return m;
}
// оживить материал (и его тень); повторный вызов ничего не меняет
export function live(m, mode, piv = [0, 0, 0], A = []) { if (m.userData.live) return m; m.userData.live = mode; hook(m, mode, piv, A); m.userData.depth = hook(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.alphaTest > 0 ? m.map : null, alphaTest: m.alphaTest }), mode, piv, A); return m; }

// вращение вокруг оси z или y через точку piv; cab — части едут по кругу, но не наклоняются (кабинки)
export function spinHook(m, axis, piv, sp, cab) {
  const uP = { value: new THREE.Vector3(...piv) }, uS = { value: sp }, S = axis === 'y' ? 'xz' : 'xy';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uSpT: SPIN_T, uSpP: uP, uSpS: uS });
    const f = `uniform float uSpT, uSpS; uniform vec3 uSpP; ${cab ? 'attribute vec2 aCab;' : ''}
      mat2 spM() { float a = uSpT * uSpS;\n#ifdef USE_INSTANCING\n a += fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071) * 6.2832;\n#endif\n float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + f).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (cab ? `transformed.${S} += spM() * aCab - aCab;` : `transformed.${S} = spM() * (transformed.${S} - uSpP.${S}) + uSpP.${S};`));
    if (!cab) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n objectNormal.${S} = spM() * objectNormal.${S};`); };
  m.customProgramCacheKey = () => 'spin-' + axis + (cab ? 'c' : ''); return m;
}
export function spun(m, axis, piv, sp, cab) { if (!m.userData.depth) { spinHook(m, axis, piv, sp, cab); m.userData.depth = spinHook(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), axis, piv, sp, cab); } return m; }
// ночью светится собственной раскраской (лампочки на колесе, окна отеля)
export function glow(m, k, blink = 0) { if (m.userData.glow) return m; m.userData.glow = 1; m.emissive = new THREE.Color(0xffffff); if (m.map) m.emissiveMap = m.map; else m.emissive.set(0x554433); m.emissiveIntensity = 0; LIVE.push((t, n) => { m.emissiveIntensity = n * k * (1 - blink * (0.5 + 0.5 * Math.sin(t * 5))); }); return m; }
