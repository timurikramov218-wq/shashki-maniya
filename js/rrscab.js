// Салон Range Rover Sport: материалы, рисованные экраны, живые приборы, ночная подсветка и вращение руля. Геометрия — tools/rrscab, лежит внутри models/rrs.glb.
// _AG у каждой вершины: r — простор (сколько света доходит), g — корень из отблеска светящихся полосок; оба посчитаны заранее лучами.
import * as THREE from 'three';
import { centre, cluster } from './rrscreens.js';
import { fogHook } from './sky.js';

export const AMB = { 'Лёд': [0.42, 0.72, 1], 'Белый': [1, 0.93, 0.82], 'Фиолетовый': [0.6, 0.25, 1], 'Красный': [1, 0.1, 0.07], 'Янтарь': [1, 0.5, 0.1], 'Изумруд': [0.12, 1, 0.5] };
export const uAmb = { value: new THREE.Color(0, 0, 0) }, uNight = { value: 0 }, T = {};
export const cv = (w, h, f, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const t = new THREE.CanvasTexture(c); t.flipY = !!o.flip; t.colorSpace = o.lin ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; if (o.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.rep, o.rep); } t.g = g; return t; };
const FONT = '"Avenir Next", "Helvetica Neue", Arial, sans-serif', PI = Math.PI;
export const txt = (g, s, x, y, px, col = '#fff', al = 'center', w = 500) => { g.fillStyle = col; g.font = `${w} ${px}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };

export function cabTextures() {
  if (T.leather) return; let R = 7; const rnd = () => (R = (R * 16807) % 2147483647) / 2147483647;
  // мелкое тиснение кожи и перфорация (карта высот)
  const grain = perf => (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 105 + rnd() * 46 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 3; for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) if (x + a > -9 && x + a < w + 9 && y + b > -9 && y + b < h + 9) { g.moveTo(x + a + r, y + b); g.ellipse(x + a, y + b, r, r * 0.8, i, 0, 7); } g.fill(); }
    if (perf) { const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = '#080808'; g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * s, (j + 0.5) * s, s * 0.15, 0, 7); g.fill(); } } };
  T.leather = cv(256, 256, grain(false), { lin: true, rep: 18 }); T.perf = cv(256, 256, grain(true), { lin: true, rep: 26 });
  T.perfC = cv(256, 256, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = '#5a5a5a'; g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * s, (j + 0.5) * s, s * 0.14, 0, 7); g.fill(); } }, { rep: 26 });
  const noise = (a, b) => (g, w, h) => { const D = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = a + rnd() * (b - a); D.data[i * 4] = D.data[i * 4 + 1] = D.data[i * 4 + 2] = v; D.data[i * 4 + 3] = 255; } g.putImageData(D, 0, 0); };
  T.cloth = cv(128, 128, noise(120, 255), { rep: 14 }); T.carpet = cv(128, 128, noise(90, 255), { rep: 9 });
  T.grl = cv(256, 256, (g, w) => { g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, w, w); g.fillStyle = '#020203'; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * 8, (j + 0.5) * 8, 2.5, 0, 7); g.fill(); } });
}
function textures() {
  cabTextures(); if (T.dec) return; T.dec = cv(1024, 1024, decals); T.scr = cv(1536, 900, centre); T.clu = cv(1536, 549, () => {});
}
// значки: аварийка, лючок, «старт», подрулевые, R N D, надпись на руле, кнопки руля, задний климат
function decals(g) {
  g.clearRect(0, 0, 1024, 1024); g.fillStyle = '#050506'; g.fillRect(0, 0, 1024, 1024); g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = '#ff3b30'; g.lineWidth = 8; for (const r of [46, 24]) { g.beginPath(); g.moveTo(64, 68 - r); g.lineTo(64 + r * 0.95, 64 + r * 0.62); g.lineTo(64 - r * 0.95, 64 + r * 0.62); g.closePath(); g.stroke(); }
  g.strokeStyle = '#dfe4ea'; g.lineWidth = 6; g.strokeRect(164, 34, 38, 62); g.strokeRect(172, 42, 22, 18); g.beginPath(); g.moveTo(202, 60); g.lineTo(216, 60); g.lineTo(216, 88); g.stroke();
  txt(g, 'START', 320, 50, 22, '#eef2f6', 'center', 700); txt(g, 'STOP', 320, 78, 22, '#eef2f6', 'center', 700); g.strokeStyle = '#8f959c'; g.lineWidth = 3; g.beginPath(); g.arc(320, 64, 56, 0, 7); g.stroke();
  for (let i = 0; i < 5; i++) { g.strokeStyle = '#c9d0d8'; g.lineWidth = 4; const x = 412 + i * 50; g.beginPath(); g.arc(x, 42, 11, 0.4, 5.9); g.stroke(); g.beginPath(); g.moveTo(x + 14, 32); g.lineTo(x + 24, 28); g.moveTo(x + 15, 42); g.lineTo(x + 26, 42); g.moveTo(x + 14, 52); g.lineTo(x + 24, 56); g.stroke(); }
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 128, 256, 205); ['R', 'N', 'D/S'].forEach((s, i) => txt(g, s, 66, 168 + i * 58, 40, i === 2 ? '#ffffff' : '#8a919a', 'center', 700)); g.strokeStyle = '#ff4136'; g.lineWidth = 5; g.beginPath(); g.roundRect(150, 196, 72, 72, 14); g.stroke(); txt(g, 'P', 186, 234, 46, '#ff4136', 'center', 700);
  { const q = g.createLinearGradient(0, 338, 0, 386); q.addColorStop(0, '#4a4e53'); q.addColorStop(0.5, '#8d9298'); q.addColorStop(1, '#5b5f64'); g.fillStyle = q; g.fillRect(0, 338, 512, 48); [...'RANGE ROVER'].forEach((c, i) => { txt(g, c, 37 + i * 44, 364, 35, '#2a2c2f', 'center', 600); txt(g, c, 36 + i * 44, 362, 35, '#eceff2', 'center', 600); }); }
  // кнопки руля: левый и правый блок, 512×380
  const W = '#e9eef3', L = (...a) => { g.beginPath(); a.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }, C = (x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
  for (const x0 of [0, 512]) { const q = g.createLinearGradient(x0, 640, x0 + 512, 1020); q.addColorStop(0, '#15181c'); q.addColorStop(0.5, '#07080a'); q.addColorStop(1, '#0d0f12'); g.fillStyle = q; g.fillRect(x0, 640, 512, 380); } g.strokeStyle = W; g.lineWidth = 6;
  g.save(); g.translate(62, 712); g.rotate(-0.5); g.lineWidth = 11; g.beginPath(); g.arc(0, 26, 34, -2.55, -0.6); g.stroke(); g.lineWidth = 17; L([-27, 4], [-27, 12]); L([27, 4], [27, 12]); g.restore();
  g.lineWidth = 6; L([250, 672], [268, 700], [250, 728], [232, 700], [250, 672]); C(352, 700, 27); g.strokeRect(342, 684, 20, 32); L([300, 678], [300, 722]); C(150, 832, 15); g.lineWidth = 7; for (const [x, d] of [[72, -1], [96, -1], [250, 1], [274, 1]]) L([x - d * 9, 940], [x + d * 9, 960], [x - d * 9, 980]); g.lineWidth = 5; C(372, 960, 9); for (const r of [22, 36]) C(372, 960, r, -0.8, 0.8); C(372, 960, 24, 2.4, 3.9);
  g.strokeStyle = '#5fd45a'; g.lineWidth = 8; L([632, 676], [612, 724]); L([668, 676], [688, 724]); g.setLineDash([9, 9]); L([650, 676], [650, 724]); g.setLineDash([]); g.strokeStyle = W; g.lineWidth = 6; for (const [y0, y1] of [[684, 744], [876, 960]]) { L([826, y0], [826, y1]); L([815, y0 + 12], [826, y0], [837, y0 + 12]); L([815, y1 - 12], [826, y1], [837, y1 - 12]); } txt(g, '+', 768, 764, 36, W, 'center', 600); txt(g, 'SET', 768, 818, 30, W, 'center', 700); txt(g, '−', 768, 868, 36, W, 'center', 600); txt(g, 'CAN', 640, 958, 32, W, 'center', 700); C(946, 694, 24, 2.3, 7.2); L([946, 696], [960, 680]); txt(g, 'LIM', 946, 748, 32, W, 'center', 700); C(940, 930, 26); L([916, 926], [964, 926]); L([940, 930], [940, 955]); for (const x of [922, 940, 958]) { g.beginPath(); g.moveTo(x, 966); g.quadraticCurveTo(x + 9, 975, x, 984); g.stroke(); }
  // надписи на рычагах, 512×70: слева свет, справа дворники
  for (const x0 of [0, 512]) { g.fillStyle = '#0b0b0c'; g.fillRect(x0, 560, 512, 72); } g.lineWidth = 3.5; g.strokeStyle = W;
  const lamp = (x, y, k = 1) => { g.beginPath(); g.arc(x, y, 9 * k, -PI / 2, PI / 2); g.closePath(); g.stroke(); for (const d of [-6, 0, 6]) L([x - 20 * k, y + d * k], [x - 7 * k, y + d * k]); };
  txt(g, 'AUTO', 122, 618, 17, W, 'center', 700); lamp(130, 594); C(78, 594, 7); for (let i = 0; i < 8; i++) { const a = i * PI / 4; L([78 + Math.cos(a) * 10, 594 + Math.sin(a) * 10], [78 + Math.cos(a) * 14, 594 + Math.sin(a) * 14]); } txt(g, 'OFF', 122, 571, 15, W, 'center', 700); for (const y of [571, 594, 617]) L([160, y], [172, y]); L([222, 594], [244, 594]); lamp(330, 588); txt(g, 'F', 354, 588, 20, W, 'center', 700); L([398, 588], [410, 588]); L([398, 588], [406, 580]); L([398, 588], [406, 596]);
  txt(g, 'OFF', 862, 573, 16, W, 'center', 700); txt(g, 'INT', 862, 595, 16, W, 'center', 700); txt(g, 'ON', 862, 617, 16, W, 'center', 700); L([800, 595], [820, 595]); for (const y of [573, 590]) L([752, y], [776, y]); txt(g, 'MAX', 742, 614, 19, W, 'center', 700); L([640, 604], [668, 604]); C(654, 604, 14, PI, 0); L([654, 604], [662, 586]); txt(g, 'AUTO', 566, 596, 17, W, 'center', 700); C(934, 596, 12); L([926, 588], [942, 604]);
  g.fillStyle = '#07090b'; g.fillRect(512, 128, 512, 151); txt(g, '21.5°', 612, 204, 50, '#e9f2ff'); txt(g, '21.5°', 924, 204, 50, '#e9f2ff'); txt(g, 'AUTO', 768, 186, 30, '#8fd0ff', 'center', 700); txt(g, 'REAR CLIMATE', 768, 228, 20, '#8a96a3');
}
// центральный экран: меню значков, как на фото, и карта с маршрутом
const P = { pd: [0.74, 0.75, 0.77, 0.3, 0.36], ld: [0.6, 0.605, 0.6, 0, 0.52], lp: [0.58, 0.585, 0.58, 0, 0.6], dk: [0.018, 0.0185, 0.02, 0, 0.55], pl: [0.012, 0.012, 0.013, 0, 0.62], gb: [0.004, 0.004, 0.005, 0, 0.07], sa: [0.55, 0.56, 0.575, 1, 0.3], ch: [0.8, 0.81, 0.83, 1, 0.1], al: [0.3, 0.31, 0.32, 1, 0.36], st: [0.36, 0.36, 0.36, 0, 0.8], cl: [0.045, 0.047, 0.05, 0, 0.95], cp: [0.022, 0.022, 0.024, 0, 1], grl: [1, 1, 1, 0.3, 0.5], dec: [1, 1, 1, 0, 0.3], scr: [0.01, 0.01, 0.01, 0, 0.09], clu: [0.01, 0.01, 0.01, 0, 0.12], amb: [0.5, 0.5, 0.5, 0, 0.4] };
// освещение салона: простор и отблеск из вершин, ночь и подсветка — общие значения для Рейнджа и GLE
export function cabHook(m, n) {
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uAmb = uAmb; sh.uniforms.uNight = uNight; if (n === 'amb') { sh.fragmentShader = 'uniform vec3 uAmb;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uAmb * 2.0;'); return; } if (/^(dec|dct|scr|clu)$/.test(n)) return;
    sh.vertexShader = 'attribute vec4 _ag; varying vec2 vAG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAG = _ag.xy;');
    // простор гасит рассеянный свет и отражения; отблеск полосок ложится на цвет материала, на металле — и на блеск
    sh.fragmentShader = 'uniform vec3 uAmb; uniform float uNight; varying vec2 vAG;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float g = vAG.y * vAG.y * 6.0; totalEmissiveRadiance += (diffuseColor.rgb + 0.02) * uAmb * min(g, 2.0) * 5.0; }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float a = (0.12 + 0.88 * smoothstep(0.0, 0.8, vAG.x)) * (1.0 - 0.72 * uNight); reflectedLight.directDiffuse *= 1.0 - 0.6 * uNight; reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a; reflectedLight.directSpecular *= smoothstep(0.02, 0.3, vAG.x); }'); };
  m.customProgramCacheKey = () => 'rrscab-' + (n === 'amb' ? 'a' : /^(dec|dct|scr|clu)$/.test(n) ? 's' : 'm'); return m;
}
const made = {};
export function cabMaterial(n) {
  n = n.replace('cab_', ''); if (made[n]) return made[n]; textures(); const p = P[n], m = made[n] = new THREE.MeshStandardMaterial({ color: new THREE.Color(p[0], p[1], p[2]), metalness: p[3], roughness: p[4], envMapIntensity: 1 }); m.name = 'cab_' + n;
  if (n === 'ld' || n === 'dk') { m.bumpMap = T.leather; m.bumpScale = 0.6; } if (n === 'lp') { m.bumpMap = T.perf; m.bumpScale = 1.4; m.map = T.perfC; } if (n === 'cl') m.map = T.cloth; if (n === 'cp') m.map = T.carpet; if (n === 'grl') m.map = T.grl;
  if (n === 'dec') { m.map = T.dec; m.emissiveMap = T.dec; m.emissive.setScalar(0.35); } if (n === 'scr' || n === 'clu') { m.emissiveMap = T[n]; m.emissive.setScalar(0.9); }
  return cabHook(m, n);
}
// каждый кадр: k — ночь и фары (0…1), look — вид «Салон»
let last = 0, key = '', on = 0, km = 0;
export function tickCab(car, dt, { k = 0, night = 0, look = false, color = 'Лёд', steer = 0, v = 0, rpm = 800, gear = 'P', fuel = 1 }) {
  const w = car?.userData.cabWheel; if (!w) return; const c = AMB[color]; on += ((c ? k : 0) - on) * (1 - Math.exp(-dt * 2.5)); const q = c || AMB['Лёд']; uAmb.value.setRGB(q[0], q[1], q[2]).convertSRGBToLinear().multiplyScalar(on);
  uNight.value = night; const lum = 0.95 - 0.55 * k; if (made.scr) made.scr.emissive.setScalar(lum); if (made.clu) made.clu.emissive.setScalar(lum); if (made.dec) made.dec.emissive.setScalar(0.5 - 0.2 * k);
  w.rotation.z = steer; km += v * dt / 3600; last -= dt; if (!look || last > 0) return; last = 0.12; const nk = [Math.round(v), Math.round(rpm / 50), gear, Math.round(fuel * 40), Math.round(km * 10), new Date().getMinutes()].join(); if (nk === key) return; key = nk; cluster(T.clu.g, 1536, 549, { v, rpm, gear, fuel, km, avg: 11.6 }); T.clu.needsUpdate = true;
}
// колесо руля крутится само по себе: внутри узла с наклоном — своя группа
export function rigCab(root) { const n = root.getObjectByName('cab_wheel'); if (!n) return null; const s = new THREE.Group(); for (const c of [...n.children]) s.add(c); n.add(s); if (T.clu) cluster(T.clu.g, 1536, 549, { rpm: 800 }), T.clu.needsUpdate = true; return s; }

// BMW M5 CS: центральный экран поверх чёрного стекла модели (точки сняты с самого стекла)
const M3 = ['#4fa8e0', '#1c4f9c', '#e22a2f'];
function mCentre(g, W, H) {
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); const b = g.createLinearGradient(0, 0, W, 0); b.addColorStop(0, '#0c1724'); b.addColorStop(1, '#06090d'); g.fillStyle = b; g.fillRect(14, 58, 640, H - 74);
  g.save(); g.beginPath(); g.rect(14, 58, 640, H - 74); g.clip(); g.strokeStyle = '#26384a'; g.lineWidth = 9; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(-20 + i * 105, 40); g.lineTo(40 + i * 92, H); g.stroke(); g.beginPath(); g.moveTo(0, 90 + i * 62); g.lineTo(670, 60 + i * 66); g.stroke(); }
  g.strokeStyle = '#3f9bff'; g.lineWidth = 13; g.lineJoin = 'round'; g.beginPath(); g.moveTo(330, H); g.lineTo(322, 276); g.lineTo(424, 268); g.lineTo(436, 40); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(325, 292); g.lineTo(347, 340); g.lineTo(325, 328); g.lineTo(303, 340); g.fill(); g.restore();
  txt(g, '14:02', 40, 30, 27, '#fff', 'left', 600); txt(g, '21°C', 980, 30, 24, '#c9d2d8', 'right');
  [['МУЗЫКА', 'Радио · 101.2'], ['РЕЖИМ', 'M1  SPORT PLUS'], ['ШИНЫ', '2.6   2.6   2.7   2.7']].forEach(([a, t], i) => { const y = 58 + i * ((H - 74) / 3), h = (H - 74) / 3 - 10; g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(668, y, 342, h); g.fillStyle = M3[i]; g.fillRect(668, y, 6, h); txt(g, a, 694, y + 32, 19, '#8fa0ad', 'left', 600); txt(g, t, 694, y + 72, 27, '#fff', 'left', 600); });
}
export function rigM5(g) {
  if (!T.mcen) { T.mcen = cv(1024, 410, mCentre); }
  g.updateMatrixWorld(true); let host = null; g.traverse(o => { if (!host && o.isMesh && /InteriorA/.test(o.material.name)) host = o; }); if (!host) return g;
  const inv = new THREE.Matrix4().copy(host.parent.matrixWorld).invert(), M = [];
  for (const [t, xl, xr, y0, y1, z] of [[T.mcen, 0.148, -0.14, 0.918, 1.028, (x, y) => 0.6077 + (y - 0.965) * 0.205 + x * 0.139]]) {
    const v = [[xl, y1], [xr, y1], [xl, y0], [xr, y0]].flatMap(([x, y]) => new THREE.Vector3(x, y, z(x, y) - 0.0025).applyMatrix4(inv).toArray()), q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); q.setIndex([0, 2, 3, 0, 3, 1]); q.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.35, metalness: 0, emissive: 0xffffff, emissiveMap: t, envMapIntensity: 0.4 }); m.name = 'm5screen'; const o = new THREE.Mesh(q, m); o.name = 'экран'; host.parent.add(o); M.push(m);
  }
  g.userData.m5scr = M; return g;
}
export function tickM5(car, dt, { night = 0 }) { for (const m of car.userData.m5scr) m.emissive.setScalar(0.95 - 0.5 * night); }
