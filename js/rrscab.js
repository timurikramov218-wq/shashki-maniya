// Салон Range Rover Sport: материалы, рисованные экраны, живые приборы, ночная подсветка и вращение руля. Геометрия — tools/rrscab, лежит внутри models/rrs.glb.
// _AG у каждой вершины: r — простор (сколько света доходит), g — корень из отблеска светящихся полосок; оба посчитаны заранее лучами.
import * as THREE from 'three';
import { fogHook } from './sky.js';

export const AMB = { 'Лёд': [0.42, 0.72, 1], 'Белый': [1, 0.93, 0.82], 'Фиолетовый': [0.6, 0.25, 1], 'Красный': [1, 0.1, 0.07], 'Янтарь': [1, 0.5, 0.1], 'Изумруд': [0.12, 1, 0.5] };
const uAmb = { value: new THREE.Color(0, 0, 0) }, uNight = { value: 0 }, T = {};
const cv = (w, h, f, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const t = new THREE.CanvasTexture(c); t.flipY = !!o.flip; t.colorSpace = o.lin ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; if (o.rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.rep, o.rep); } t.g = g; return t; };
const FONT = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';
const txt = (g, s, x, y, px, col = '#fff', al = 'center', w = 500) => { g.fillStyle = col; g.font = `${w} ${px}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };

function textures() {
  if (T.leather) return; let R = 7; const rnd = () => (R = (R * 16807) % 2147483647) / 2147483647;
  // мелкое тиснение кожи и перфорация (карта высот)
  const grain = perf => (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 105 + rnd() * 46 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 3; for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) if (x + a > -9 && x + a < w + 9 && y + b > -9 && y + b < h + 9) { g.moveTo(x + a + r, y + b); g.ellipse(x + a, y + b, r, r * 0.8, i, 0, 7); } g.fill(); }
    if (perf) { const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = '#080808'; g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * s, (j + 0.5) * s, s * 0.15, 0, 7); g.fill(); } } };
  T.leather = cv(256, 256, grain(false), { lin: true, rep: 18 }); T.perf = cv(256, 256, grain(true), { lin: true, rep: 26 });
  T.perfC = cv(256, 256, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = '#5a5a5a'; g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * s, (j + 0.5) * s, s * 0.14, 0, 7); g.fill(); } }, { rep: 26 });
  const noise = (a, b) => (g, w, h) => { const D = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = a + rnd() * (b - a); D.data[i * 4] = D.data[i * 4 + 1] = D.data[i * 4 + 2] = v; D.data[i * 4 + 3] = 255; } g.putImageData(D, 0, 0); };
  T.cloth = cv(128, 128, noise(120, 255), { rep: 14 }); T.carpet = cv(128, 128, noise(90, 255), { rep: 9 });
  T.grl = cv(256, 256, (g, w) => { g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, w, w); g.fillStyle = '#020203'; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { g.beginPath(); g.arc((i + (j % 2 ? 0.75 : 0.25)) * 8, (j + 0.5) * 8, 2.5, 0, 7); g.fill(); } });
  T.dec = cv(1024, 1024, decals); T.scr = cv(1024, 600, centre); T.clu = cv(1024, 366, () => {});
}
// значки: аварийка, лючок, «старт», подрулевые, R N D, надпись на руле, кнопки руля, задний климат
function decals(g) {
  g.clearRect(0, 0, 1024, 1024); g.fillStyle = '#050506'; g.fillRect(0, 0, 1024, 1024); g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = '#ff3b30'; g.lineWidth = 8; for (const r of [46, 24]) { g.beginPath(); g.moveTo(64, 68 - r); g.lineTo(64 + r * 0.95, 64 + r * 0.62); g.lineTo(64 - r * 0.95, 64 + r * 0.62); g.closePath(); g.stroke(); }
  g.strokeStyle = '#dfe4ea'; g.lineWidth = 6; g.strokeRect(164, 34, 38, 62); g.strokeRect(172, 42, 22, 18); g.beginPath(); g.moveTo(202, 60); g.lineTo(216, 60); g.lineTo(216, 88); g.stroke();
  txt(g, 'START', 320, 50, 22, '#eef2f6', 'center', 700); txt(g, 'STOP', 320, 78, 22, '#eef2f6', 'center', 700); g.strokeStyle = '#8f959c'; g.lineWidth = 3; g.beginPath(); g.arc(320, 64, 56, 0, 7); g.stroke();
  for (let i = 0; i < 5; i++) { g.strokeStyle = '#c9d0d8'; g.lineWidth = 4; const x = 412 + i * 50; g.beginPath(); g.arc(x, 42, 11, 0.4, 5.9); g.stroke(); g.beginPath(); g.moveTo(x + 14, 32); g.lineTo(x + 24, 28); g.moveTo(x + 15, 42); g.lineTo(x + 26, 42); g.moveTo(x + 14, 52); g.lineTo(x + 24, 56); g.stroke(); }
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 128, 256, 205); ['R', 'N', 'D/S'].forEach((s, i) => txt(g, s, 66, 168 + i * 58, 40, i === 2 ? '#ffffff' : '#8a919a', 'center', 700)); g.strokeStyle = '#ff4136'; g.lineWidth = 5; g.beginPath(); g.roundRect(150, 196, 72, 72, 14); g.stroke(); txt(g, 'P', 186, 234, 46, '#ff4136', 'center', 700);
  g.fillStyle = '#b9bdc2'; g.fillRect(0, 338, 512, 48); g.save(); g.fillStyle = '#17181a'; g.font = `700 31px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'RANGE ROVER'].forEach((c, i) => g.fillText(c, 36 + i * 44, 363)); g.restore();
  const B = (x0, L) => { g.fillStyle = '#060708'; g.fillRect(x0, 399, 256, 159); for (const [s, x, y, p] of L) txt(g, s, x0 + x, 399 + y, p, '#e9eef3', 'center', 600); };
  B(0, [['✆', 40, 34, 34], ['◇', 128, 30, 26], ['⊙', 190, 30, 28], ['‹‹', 52, 124, 34], ['››', 196, 124, 34], ['♪', 214, 78, 28]]); B(256, [['▲', 128, 26, 20], ['▼', 128, 134, 20], ['LIM', 214, 52, 22], ['SET', 62, 78, 22], ['CAN', 62, 124, 20], ['♨', 210, 118, 30]]);
  g.fillStyle = '#07090b'; g.fillRect(512, 128, 512, 151); txt(g, '21.5°', 612, 204, 50, '#e9f2ff'); txt(g, '21.5°', 924, 204, 50, '#e9f2ff'); txt(g, 'AUTO', 768, 186, 30, '#8fd0ff', 'center', 700); txt(g, 'REAR CLIMATE', 768, 228, 20, '#8a96a3');
}
// центральный экран: меню значков, как на фото, и карта с маршрутом
function centre(g, W, H) {
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0a1512'); bg.addColorStop(0.55, '#10201b'); bg.addColorStop(1, '#1d3a33'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  txt(g, '14:02', 70, 34, 26, '#f3f7f5', 'center', 600); txt(g, '21°', 1024 - 175, 34, 24, '#cfdad5'); txt(g, '5G ▮▮▮', 170, 35, 18, '#a9b8b2');
  const I = { 'Медиа': c => { c.beginPath(); c.arc(-9, 14, 8, 0, 7); c.moveTo(-1, 14); c.lineTo(-1, -20); c.lineTo(16, -14); c.stroke(); }, 'Навигация': c => { c.beginPath(); c.moveTo(0, 22); c.bezierCurveTo(-22, -4, -12, -22, 0, -22); c.bezierCurveTo(12, -22, 22, -4, 0, 22); c.stroke(); c.beginPath(); c.arc(0, -6, 5, 0, 7); c.stroke(); }, 'Телефон': c => { c.beginPath(); c.roundRect(-11, -20, 22, 40, 5); c.moveTo(-3, 13); c.lineTo(3, 13); c.stroke(); }, 'Камеры': c => { c.beginPath(); c.roundRect(-20, -12, 28, 24, 5); c.moveTo(8, -3); c.lineTo(20, -10); c.lineTo(20, 10); c.lineTo(8, 3); c.stroke(); },
    'Подсветка': c => { c.beginPath(); c.arc(0, -4, 11, 0.8, 2.35, true); c.lineTo(-6, 12); c.lineTo(6, 12); c.closePath(); for (let k = 0; k < 5; k++) { const a = Math.PI * (1 + k / 4); c.moveTo(Math.cos(a) * 17, -4 + Math.sin(a) * 17); c.lineTo(Math.cos(a) * 23, -4 + Math.sin(a) * 23); } c.stroke(); }, 'Парковка': c => { c.beginPath(); c.arc(0, 0, 19, 0, 7); c.stroke(); txt(c, 'P', 0, 1, 24, c.strokeStyle, 'center', 700); }, 'Подвеска': c => { car(c, 0, -4); c.beginPath(); c.moveTo(-20, 18); c.lineTo(20, 18); c.stroke(); }, 'Terrain': c => { car(c, 0, -4); c.beginPath(); c.moveTo(-23, 18); c.lineTo(-10, 12); c.lineTo(2, 20); c.lineTo(12, 13); c.lineTo(23, 18); c.stroke(); },
    'Климат': c => { for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-20, -12 + k * 12); c.bezierCurveTo(-8, -20 + k * 12, 6, -2 + k * 12, 20, -12 + k * 12); c.stroke(); } }, 'Ассистент': c => { c.beginPath(); c.arc(0, 0, 18, 0, 7); c.moveTo(18, 0); c.lineTo(-18, 0); c.moveTo(0, 0); c.lineTo(0, 18); c.stroke(); }, 'Прицеп': c => { c.beginPath(); c.roundRect(-20, -14, 28, 22, 3); c.moveTo(8, 6); c.lineTo(22, 6); c.moveTo(1, 13); c.arc(-6, 13, 7, 0, 7); c.stroke(); }, 'Погода': c => { c.beginPath(); c.arc(8, -8, 8, 0, 7); c.moveTo(-14, 14); c.arc(-10, 6, 9, 2, 5); c.arc(3, 3, 10, 3.6, 6.3); c.arc(12, 8, 6, 5, 8); c.closePath(); c.stroke(); } };
  function car(c, x, y) { c.beginPath(); c.moveTo(x - 20, y + 8); c.lineTo(x - 20, y); c.lineTo(x - 12, y - 1); c.lineTo(x - 7, y - 11); c.lineTo(x + 9, y - 11); c.lineTo(x + 15, y - 1); c.lineTo(x + 21, y + 2); c.lineTo(x + 21, y + 8); c.closePath(); c.moveTo(x - 7, y + 9); c.arc(x - 11, y + 9, 4, 0, 7); c.moveTo(x + 16, y + 9); c.arc(x + 12, y + 9, 4, 0, 7); c.stroke(); }
  Object.entries(I).forEach(([n, f], i) => { const x = 120 + (i % 4) * 178, y = 130 + (i / 4 | 0) * 150; g.save(); g.translate(x, y); g.lineWidth = 2.6; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ['Навигация', 'Подсветка'].includes(n) ? '#7fd4ff' : n === 'Terrain' ? '#ffb25e' : '#eef5f2'; f(g); g.restore(); txt(g, n.toUpperCase(), x, y + 52, 17, '#c8d4cf', 'center', 500); });
  g.fillStyle = 'rgba(160,205,190,.16)'; g.fillRect(862, 0, 162, H); g.strokeStyle = '#9fb5ad'; g.lineWidth = 4; g.beginPath(); g.moveTo(820, 80); g.lineTo(820, 500); g.stroke(); g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(820, 80); g.lineTo(820, 260); g.stroke(); txt(g, '22.0', 943, 100, 40, '#fff', 'center', 400); txt(g, 'AUTO', 943, 144, 18, '#9fe3cc', 'center', 700); ['❄', '♨', '≋', '☰'].forEach((s, i) => txt(g, s, 943, 220 + i * 82, 40, '#e4efea'));
  g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 566, 862, 1.5); txt(g, 'RANGE ROVER SPORT', 430, 584, 15, '#7f918a', 'center', 600);
}
// приборы: скорость и обороты живые
function cluster(g, W, H, v, rpm, gear, fuel, col) {
  g.fillStyle = '#04070a'; g.fillRect(0, 0, W, H); const gl = g.createLinearGradient(0, 0, 0, H); gl.addColorStop(0, 'rgba(26,52,46,.9)'); gl.addColorStop(1, 'rgba(6,12,12,.9)'); g.fillStyle = gl; g.beginPath(); g.roundRect(330, 26, 364, 268, 18); g.fill();
  const D = (cx, f, L, red, big, sub) => { const cy = 172, r = 142, A = 2.35, B = 6.05 + 1.03, a = A + (B - A) * Math.max(0, Math.min(1, f)); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(cx, cy, r, A, B); g.stroke(); if (red < 1) { g.strokeStyle = '#e8342b'; g.beginPath(); g.arc(cx, cy, r, A + (B - A) * red, B); g.stroke(); } g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.beginPath(); g.arc(cx, cy, r, A, a); g.stroke(); g.shadowBlur = 0;
    L.forEach((s, i) => { const q = A + (B - A) * i / (L.length - 1); g.strokeStyle = '#dfe9ee'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx + Math.cos(q) * (r - 9), cy + Math.sin(q) * (r - 9)); g.lineTo(cx + Math.cos(q) * (r - 20), cy + Math.sin(q) * (r - 20)); g.stroke(); txt(g, s, cx + Math.cos(q) * (r - 38), cy + Math.sin(q) * (r - 38), 18, '#c4d0d6'); });
    g.fillStyle = '#05080b'; g.beginPath(); g.arc(cx, cy, 74, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke(); g.save(); g.translate(cx, cy); g.rotate(a); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(78, 0); g.lineTo(r - 4, 0); g.stroke(); g.restore(); txt(g, big, cx, cy - 6, 66, '#fff', 'center', 500); txt(g, sub, cx, cy + 40, 19, '#9fb0b8'); };
  D(176, v / 260, ['0', '40', '80', '120', '160', '200', '260'], 1, String(Math.round(v)), 'км/ч'); D(848, rpm / 8000, ['0', '1', '2', '3', '4', '5', '6', '7', '8'], 0.81, gear, 'об/мин ×1000');
  // дорога и машина в центре
  g.strokeStyle = 'rgba(220,240,235,.5)'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(512 + s * 96, 280); g.lineTo(512 + s * 22, 118); g.stroke(); } g.fillStyle = '#e7eef0'; g.beginPath(); g.roundRect(480, 196, 64, 48, 12); g.fill(); g.fillStyle = '#12181b'; g.beginPath(); g.roundRect(488, 203, 48, 17, 6); g.fill(); g.fillStyle = '#ff3a30'; g.fillRect(482, 226, 12, 5); g.fillRect(530, 226, 12, 5); txt(g, 'RANGE ROVER SPORT', 512, 58, 20, '#dce6e4', 'center', 600); txt(g, '14:02     21°C', 512, 90, 18, '#9aaba8');
  g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(400, 318, 224, 8); g.fillStyle = fuel < 0.15 ? '#ff5a3c' : '#e6edf0'; g.fillRect(400, 318, 224 * fuel, 8); txt(g, '⛽', 376, 322, 22, '#c9d4d8');
}

// материал по имени (n без «cab_»); всё в салоне затеняется своим _AG и ловит отблеск подсветки
const P = { ld: [0.6, 0.605, 0.6, 0, 0.52], lp: [0.58, 0.585, 0.58, 0, 0.6], dk: [0.018, 0.0185, 0.02, 0, 0.55], pl: [0.012, 0.012, 0.013, 0, 0.62], gb: [0.004, 0.004, 0.005, 0, 0.07], sa: [0.55, 0.56, 0.575, 1, 0.3], ch: [0.8, 0.81, 0.83, 1, 0.1], al: [0.3, 0.31, 0.32, 1, 0.36], st: [0.36, 0.36, 0.36, 0, 0.8], cl: [0.045, 0.047, 0.05, 0, 0.95], cp: [0.022, 0.022, 0.024, 0, 1], grl: [1, 1, 1, 0.3, 0.5], dec: [1, 1, 1, 0, 0.3], scr: [0.01, 0.01, 0.01, 0, 0.09], clu: [0.01, 0.01, 0.01, 0, 0.12], amb: [0.5, 0.5, 0.5, 0, 0.4] };
const made = {};
export function cabMaterial(n) {
  n = n.replace('cab_', ''); if (made[n]) return made[n]; textures(); const p = P[n], m = made[n] = new THREE.MeshStandardMaterial({ color: new THREE.Color(p[0], p[1], p[2]), metalness: p[3], roughness: p[4], envMapIntensity: 1 }); m.name = 'cab_' + n;
  if (n === 'ld' || n === 'dk') { m.bumpMap = T.leather; m.bumpScale = 0.6; } if (n === 'lp') { m.bumpMap = T.perf; m.bumpScale = 1.4; m.map = T.perfC; } if (n === 'cl') m.map = T.cloth; if (n === 'cp') m.map = T.carpet; if (n === 'grl') m.map = T.grl;
  if (n === 'dec') { m.map = T.dec; m.emissiveMap = T.dec; m.emissive.setScalar(0.35); } if (n === 'scr' || n === 'clu') { m.emissiveMap = T[n]; m.emissive.setScalar(0.9); }
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uAmb = uAmb; sh.uniforms.uNight = uNight; if (n === 'amb') { sh.fragmentShader = 'uniform vec3 uAmb;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uAmb * 2.0;'); return; } if (/^(dec|scr|clu)$/.test(n)) return;
    sh.vertexShader = 'attribute vec4 _ag; varying vec2 vAG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAG = _ag.xy;');
    // простор гасит рассеянный свет и отражения; отблеск полосок ложится на цвет материала, на металле — и на блеск
    sh.fragmentShader = 'uniform vec3 uAmb; uniform float uNight; varying vec2 vAG;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float g = vAG.y * vAG.y * 6.0; totalEmissiveRadiance += (diffuseColor.rgb + 0.02) * uAmb * min(g, 2.0) * 5.0; }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float a = (0.12 + 0.88 * smoothstep(0.0, 0.8, vAG.x)) * (1.0 - 0.72 * uNight); reflectedLight.directDiffuse *= 1.0 - 0.6 * uNight; reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a; reflectedLight.directSpecular *= smoothstep(0.02, 0.3, vAG.x); }'); };
  m.customProgramCacheKey = () => 'rrscab-' + (n === 'amb' ? 'a' : /^(dec|scr|clu)$/.test(n) ? 's' : 'm'); return m;
}
// каждый кадр: k — ночь и фары (0…1), look — вид «Салон»
let last = 0, key = '', on = 0;
export function tickCab(car, dt, { k = 0, night = 0, look = false, color = 'Лёд', steer = 0, v = 0, rpm = 800, gear = 'P', fuel = 1 }) {
  const w = car?.userData.cabWheel; if (!w) return; const c = AMB[color]; on += ((c ? k : 0) - on) * (1 - Math.exp(-dt * 2.5)); const q = c || AMB['Лёд']; uAmb.value.setRGB(q[0], q[1], q[2]).convertSRGBToLinear().multiplyScalar(on);
  uNight.value = night; const lum = 0.95 - 0.55 * k; if (made.scr) made.scr.emissive.setScalar(lum); if (made.clu) made.clu.emissive.setScalar(lum); if (made.dec) made.dec.emissive.setScalar(0.5 - 0.2 * k);
  w.rotation.z = steer; last -= dt; if (!look || last > 0) return; last = 0.12; const nk = [Math.round(v), Math.round(rpm / 60), gear, Math.round(fuel * 40), color].join(); if (nk === key) return; key = nk; const h = '#' + new THREE.Color().setRGB(q[0], q[1], q[2], THREE.SRGBColorSpace).getHexString(); cluster(T.clu.g, 1024, 366, v, rpm, gear, fuel, h); T.clu.needsUpdate = true;
}
// колесо руля крутится само по себе: внутри узла с наклоном — своя группа
export function rigCab(root) { const n = root.getObjectByName('cab_wheel'); if (!n) return null; const s = new THREE.Group(); for (const c of [...n.children]) s.add(c); n.add(s); cluster(T.clu.g, 1024, 366, 0, 800, 'P', 1, '#7fd4ff'); T.clu.needsUpdate = true; return s; }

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
