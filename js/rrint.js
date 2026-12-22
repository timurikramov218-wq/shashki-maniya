// Салон Range Rover — построен здесь с нуля по устройству настоящего: длинная горизонтальная панель со шпоном и скрытыми
// щелями обдува, «парящий» изогнутый экран, отдельный цифровой щиток, руль с широкими глянцевыми спицами, высокая консоль
// с низким селектором, кресла с широкими подголовниками, светлая кожа со стёжкой. Координаты — метры машины: x влево, y вверх, z вперёд.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, min, max, PI, hypot, sign, pow, round } = Math, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const tex = (c, srgb, rep = true) => { const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- рисунки ----------
// мелкое зерно кожи (карта высот, бесшовная)
const grain = () => canvas(256, 256, (x, w, h) => {
  const r = rng(11), N = 900, P = Array.from({ length: N }, () => [r() * w, r() * h]), d = x.createImageData(w, h), G = new Map(), k = 10; P.forEach((p, i) => { const q = (p[0] / k | 0) + ',' + (p[1] / k | 0); (G.get(q) || G.set(q, []).get(q)).push(i); }); const n = Math.ceil(w / k);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = 99, b = 99; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const ci = ((i / k | 0) + u + n) % n, cj = ((j / k | 0) + v + n) % n; for (const q of G.get(ci + ',' + cj) || []) { let dx = abs(P[q][0] - i), dy = abs(P[q][1] - j); dx = min(dx, w - dx); dy = min(dy, h - dy); const l = hypot(dx, dy); if (l < a) { b = a; a = l; } else if (l < b) b = l; } } const g = 120 + 120 * ss(0, 3.4, b - a), o = (j * w + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = g; d.data[o + 3] = 255; } x.putImageData(d, 0, 0);
});
// стёжка ромбами с перфорацией: высоты и цвет. Плитка 12 × 12 см
const quilt = color => canvas(512, 512, (x, w, h) => {
  const d = x.createImageData(w, h), P = 3; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = ((i + j) / w * P) % 1, b = ((i - j + w) / w * P) % 1, e = min(a, 1 - a, b, 1 - b) * w / P / 1.42, o = (j * w + i) * 4, st = e < 2.2 && ((i / 9 | 0) % 2 === 0); let v = color ? 255 - 40 * (1 - ss(0, 9, e)) : 60 + 195 * pow(ss(0, 62, e), 0.6); if (color && st) v = 214;
    const pi = ((i + ((j / 16 | 0) % 2) * 8) % 16) - 8, pj = (j % 16) - 8, r = hypot(pi, pj); if (e > 13 && r < 2.5) v = color ? 120 : v * 0.55; d.data[o] = v; d.data[o + 1] = v; d.data[o + 2] = color ? v * 0.985 : v; d.data[o + 3] = 255; } x.putImageData(d, 0, 0);
});
// шпон ореха: слои, свили, поры
const wood = () => canvas(1024, 256, (x, w, h) => {
  const r = rng(5), d = x.createImageData(w, h), F = Array.from({ length: 5 }, () => [1 + (r() * 3 | 0), r() * 6.28, 3 + r() * 9]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let y = j; for (const [f, p, a] of F) y += sin(i / w * 2 * PI * f + p + j * 0.012) * a; const g = 0.5 + 0.5 * sin(y * 0.33 + sin(y * 0.071) * 4), f = 0.5 + 0.5 * sin(y * 1.9 + sin(i * 0.02) * 0.8), n = r(); const t = 0.55 * g + 0.25 * f + 0.2 * n, o = (j * w + i) * 4; d.data[o] = mix(46, 122, t); d.data[o + 1] = mix(27, 76, t); d.data[o + 2] = mix(17, 44, t); d.data[o + 3] = 255; } x.putImageData(d, 0, 0);
  x.strokeStyle = 'rgba(18,9,5,0.4)'; x.lineWidth = 1; for (let q = 0; q < 520; q++) { const a = r() * w, b = r() * h, l = 8 + r() * 26; x.beginPath(); x.moveTo(a, b); x.lineTo(a + l, b + (r() - 0.5) * 2); x.stroke(); }
});
const grille = () => canvas(128, 128, (x, w, h) => { x.fillStyle = '#b9b5ad'; x.fillRect(0, 0, w, h); x.fillStyle = '#17171a'; for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(i * 16 + (j % 2) * 8, j * 16 + 8, 4.6, 0, 7); x.fill(); } });
const carpet = () => canvas(128, 128, (x, w, h) => { const r = rng(3), d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 90 + r() * 165; d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); });
const F = (x, s, w = 500) => { x.font = `${w} ${s}px "Helvetica Neue", Arial, sans-serif`; };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); };
// центральный экран: три панели — карта, музыка, климат
const center = () => canvas(1280, 620, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#0c1016'); g.addColorStop(1, '#151a22'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#e8edf2'; F(x, 30, 600); x.fillText('19:23', 46, 52); F(x, 25); x.fillStyle = '#9aa6b2'; x.fillText('21°', 158, 51); x.textAlign = 'right'; x.fillText('LTE   ▮▮▮▯', w - 46, 51); x.textAlign = 'left';
  // карта
  x.save(); rr(x, 40, 80, 560, 440, 16); x.clip(); x.fillStyle = '#1b2530'; x.fillRect(40, 80, 560, 440); x.fillStyle = '#1f3a34'; x.fillRect(60, 330, 190, 210); x.fillStyle = '#17374e'; x.beginPath(); x.moveTo(420, 80); x.quadraticCurveTo(480, 240, 600, 300); x.lineTo(600, 80); x.fill();
  x.strokeStyle = '#3a4a5a'; x.lineCap = 'round'; for (const [a, b, c, d, l] of [[40, 200, 600, 250, 9], [40, 420, 600, 380, 9], [180, 80, 210, 520, 9], [390, 80, 360, 520, 9], [40, 300, 600, 320, 5], [290, 80, 280, 520, 5], [500, 200, 520, 520, 5], [100, 80, 110, 520, 4]]) { x.lineWidth = l; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
  x.strokeStyle = '#4cb3ff'; x.lineWidth = 13; x.lineJoin = 'round'; x.beginPath(); x.moveTo(330, 520); x.lineTo(344, 385); x.lineTo(372, 240); x.lineTo(600, 260); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(338, 392); x.lineTo(320, 440); x.lineTo(337, 428); x.lineTo(354, 442); x.fill(); x.restore();
  x.fillStyle = 'rgba(8,11,15,.82)'; rr(x, 60, 100, 230, 88, 12); x.fill(); x.fillStyle = '#fff'; F(x, 38, 600); x.fillText('↱ 350 м', 78, 142); F(x, 22); x.fillStyle = '#aab6c2'; x.fillText('Набережная', 80, 172);
  // музыка
  x.fillStyle = '#1a212b'; rr(x, 620, 80, 300, 440, 16); x.fill(); const m = x.createLinearGradient(650, 110, 890, 330); m.addColorStop(0, '#d98e4f'); m.addColorStop(0.5, '#8a3d5c'); m.addColorStop(1, '#27315e'); x.fillStyle = m; rr(x, 660, 108, 220, 220, 10); x.fill(); x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.arc(770, 218, 44, 0, 7); x.fill(); x.fillStyle = '#eef2f6'; F(x, 27, 600); x.fillText('Ночной город', 660, 372); F(x, 21); x.fillStyle = '#93a0ad'; x.fillText('Шашкомания FM', 660, 402); x.fillStyle = '#36414e'; x.fillRect(660, 424, 220, 5); x.fillStyle = '#e4c9a2'; x.fillRect(660, 424, 96, 5); x.fillStyle = '#fff'; F(x, 34); x.textAlign = 'center'; x.fillText('⏮   ❚❚   ⏭', 770, 484);
  // климат
  x.fillStyle = '#1a212b'; rr(x, 940, 80, 300, 440, 16); x.fill(); x.fillStyle = '#fff'; F(x, 74, 300); x.fillText('21.5°', 1096, 182); F(x, 21); x.fillStyle = '#93a0ad'; x.fillText('Водитель', 1090, 218); x.strokeStyle = '#36414e'; x.lineWidth = 8; x.beginPath(); x.arc(1090, 350, 84, PI * 0.8, PI * 2.2); x.stroke(); x.strokeStyle = '#e4c9a2'; x.beginPath(); x.arc(1090, 350, 84, PI * 0.8, PI * 1.6); x.stroke(); x.fillStyle = '#eef2f6'; F(x, 40, 300); x.fillText('AUTO', 1090, 364); F(x, 24); x.fillStyle = '#93a0ad'; x.fillText('A/C    ❄    SYNC', 1090, 484);
  // нижняя строка
  x.fillStyle = '#0a0d12'; x.fillRect(0, 540, w, 80); F(x, 30, 500); x.fillStyle = '#dfe6ec'; ['‹ 21.5 ›', '⌂', 'Карта', '♫', '☎', '🚗', '‹ 21.5 ›'].forEach((s, i) => x.fillText(s, 110 + i * 177, 592));
});
// щиток: два круглых прибора и карта между ними
const cluster = () => canvas(1280, 470, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a0d12'); g.addColorStop(1, '#11161d'); x.fillStyle = g; x.fillRect(0, 0, w, h); const dial = (cx, n, st, red, big, sub) => { const cy = 240, R = 188, a0 = PI * 0.78, a1 = PI * 2.22; const q = x.createRadialGradient(cx, cy, 60, cx, cy, R); q.addColorStop(0, '#0d1218'); q.addColorStop(1, '#1c2530'); x.fillStyle = q; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.strokeStyle = '#d9c4a0'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
    for (let i = 0; i <= n * 4; i++) { const a = mix(a0, a1, i / n / 4), b = i % 4 === 0, r0 = b ? 154 : 166; x.strokeStyle = i / n / 4 > red ? '#ff4a3d' : '#e8edf2'; x.lineWidth = b ? 5 : 2; x.beginPath(); x.moveTo(cx + cos(a) * r0, cy + sin(a) * r0); x.lineTo(cx + cos(a) * 178, cy + sin(a) * 178); x.stroke(); if (b) { x.fillStyle = '#e8edf2'; F(x, 25, 500); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i / 4 * st), cx + cos(a) * 126, cy + sin(a) * 126); } }
    x.textAlign = 'center'; x.fillStyle = '#fff'; F(x, 78, 300); x.fillText(big, cx, cy - 4); F(x, 22); x.fillStyle = '#9aa6b2'; x.fillText(sub, cx, cy + 48); }; dial(228, 13, 20, 2, 'D', 'км/ч'); dial(w - 228, 8, 1, 0.8, '8', '×1000 об/мин');
  x.save(); rr(x, 440, 60, 400, 330, 14); x.clip(); x.fillStyle = '#17202a'; x.fillRect(440, 60, 400, 330); x.strokeStyle = '#33424f'; x.lineWidth = 12; for (const [a, b, c, d] of [[440, 160, 840, 130], [440, 300, 840, 320], [520, 60, 500, 390], [760, 60, 780, 390]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } x.strokeStyle = '#4cb3ff'; x.lineWidth = 16; x.beginPath(); x.moveTo(640, 390); x.lineTo(640, 230); x.lineTo(660, 140); x.lineTo(760, 60); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(640, 280); x.lineTo(618, 336); x.lineTo(640, 322); x.lineTo(662, 336); x.fill(); x.restore(); x.fillStyle = '#dfe6ec'; F(x, 24); x.textAlign = 'center'; x.fillText('21°      19:23      540 км', w / 2, 432);
});
const word = (s, col, ls = '10px') => canvas(512, 96, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; F(x, 46, 600); if ('letterSpacing' in x) x.letterSpacing = ls; x.fillText(s, w / 2 + 5, h / 2); });

let MT = null;
function materials() {
  if (MT) return MT; const gr = tex(grain()), S = o => new THREE.MeshStandardMaterial(o), leather = (c, r = 0.52) => S({ color: c, roughness: r, bumpMap: gr, bumpScale: 0.6 });
  const qb = tex(quilt(false)), qc = tex(quilt(true), true), wd = tex(wood(), true), gl = tex(grille(), true), cp = tex(carpet());
  const M = {
    cream: leather(0xc2b39a), ebony: leather(0x2a2725, 0.58), wheel: leather(0x1d1b1a, 0.5), quilt: S({ color: 0xc6b79f, roughness: 0.55, map: qc, bumpMap: qb, bumpScale: 2.2 }),
    wood: new THREE.MeshPhysicalMaterial({ map: wd, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.12 }), black: new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 }),
    chrome: S({ color: 0xc9c6c0, metalness: 1, roughness: 0.22 }), satin: S({ color: 0x9c9890, metalness: 0.95, roughness: 0.4 }), dark: S({ color: 0x0c0c0d, roughness: 0.85 }), grille: S({ map: gl, metalness: 0.7, roughness: 0.38 }),
    suede: S({ color: 0x9d968b, roughness: 0.97, bumpMap: cp, bumpScale: 0.25 }), carpet: S({ color: 0x3a342e, roughness: 1, bumpMap: cp, bumpScale: 1.4 }), stitch: S({ color: 0xf1e8d6, roughness: 0.8 }), stitchD: S({ color: 0x9d8d74, roughness: 0.8 }),
    amb: S({ color: 0x3a2c1c, emissive: 0xffc98a, emissiveIntensity: 1.1 }), mirror: S({ color: 0xd8dde2, metalness: 1, roughness: 0.04 }), pano: new THREE.MeshPhysicalMaterial({ color: 0x0b0f14, roughness: 0.06, clearcoat: 1 }),
  };
  for (const m of Object.values(M)) { m.side = THREE.DoubleSide; m.envMapIntensity = m.metalness > 0.5 ? 0.9 : 0.45; }   // поверхности тонкие — видны с обеих сторон
  M.scale = { cream: 11, ebony: 11, wheel: 14, quilt: 8.4, wood: [1.15, 3.4], grille: 32, suede: 9, carpet: 9 };   // повторов рисунка на метр
  return MT = M;
}

// ---------- формы ----------
// поверхность по двум параметрам
function sheet(f, nu, nv, o = {}) {
  const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv)); const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; o.flip ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// брусок со скруглёнными краями; bend(p, k) — правка формы (k — нормированные −1…1)
function soft(w, h, d, r, bend, n = 4, m = 0) {
  n = min(n, r < 0.0045 ? 1 : r < 0.012 ? 2 : r < 0.03 ? 3 : 4);   // мелочи хватает фаски
  const s = [w, h, d], g = new THREE.BoxGeometry(1, 1, 1, ...s.map(v => n * 2 + max(1, round(m ? v / m : 0)))), P = g.attributes.position, N = [], q = V3(0, 0, 0), seg = s.map(v => n * 2 + max(1, round(m ? v / m : 0)));
  const place = (t, k) => { const c = seg[k], i = round((t + 0.5) * c), H = s[k] / 2, a = min(r, H * 0.999); if (i <= n) return -H + a * (1 - cos(i / n * PI / 2)); if (i >= c - n) return H - a * (1 - cos((c - i) / n * PI / 2)); return mix(-H + a, H - a, (i - n) / (c - 2 * n)); };
  for (let i = 0; i < P.count; i++) { const v = [P.getX(i), P.getY(i), P.getZ(i)].map(place), e = v.map((t, k) => { const H = s[k] / 2 - min(r, s[k] / 2 * 0.999); return max(-H, min(H, t)); }); q.set(v[0] - e[0], v[1] - e[1], v[2] - e[2]); if (q.lengthSq() > 1e-12) q.setLength(r); v.forEach((t, k) => { v[k] = e[k] + max(-s[k] / 2 - e[k], min(s[k] / 2 - e[k], q.getComponent(k))); }); if (bend) bend(v, [v[0] / w * 2, v[1] / h * 2, v[2] / d * 2]); P.setXYZ(i, ...v); }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); return smooth(g);
}
// общие нормали у совпадающих вершин
function smooth(g) {
  const G = g.toNonIndexed(), P = G.attributes.position, M = new Map(), I = new Uint32Array(P.count), v = []; for (let i = 0; i < P.count; i++) { const k = round(P.getX(i) * 2e4) + ',' + round(P.getY(i) * 2e4) + ',' + round(P.getZ(i) * 2e4); let n = M.get(k); if (n === undefined) { M.set(k, n = v.length / 3); v.push(P.getX(i), P.getY(i), P.getZ(i)); } I[i] = n; }
  const T = []; for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) T.push(I[i], I[i + 1], I[i + 2]); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.setIndex(T); o.computeVertexNormals(); return o;
}
const curve = (P, closed) => new THREE.CatmullRomCurve3(P.map(p => V3(...p)), closed, 'catmullrom', 0.5), tube = (P, r, n = 40, k = 8, closed = false) => new THREE.TubeGeometry(curve(P, closed), n, r, k, closed), cyl = (r, h, n = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n), at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };

export function rrInterior() {
  const M = materials(), bag = {}, G = new THREE.Group(); G.name = 'RR_CABIN';
  const add = (m, ...gs) => { for (const g of gs) (bag[m] ||= []).push(g); }, both = (m, f) => { for (const s of [1, -1]) add(m, f(s)); };
  // строчка вдоль кривой: отдельные стежки
  const seam = (P, m = 'stitch', step = 0.0085, r = 0.0009, closed = false) => { const c = curve(P, closed), L = c.getLength(), n = max(2, round(L / step)), b = new THREE.ConeGeometry(r * 1.25, step * 0.66, 3, 1, true).rotateX(PI / 2), O = new THREE.Object3D(); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = c.getPointAt(t); O.position.copy(p); O.lookAt(p.clone().add(c.getTangentAt(t))); O.updateMatrix(); add(m, b.clone().applyMatrix4(O.matrix)); } };
  const finish = (bg, T, sw) => { for (const [m, L] of Object.entries(bg)) { const g = mergeGeometries(L.map(q => { const a = q.index ? q.toNonIndexed() : q; for (const k in a.attributes) if (!['position', 'normal'].includes(k)) a.deleteAttribute(k); if (!a.attributes.normal) a.computeVertexNormals(); return a; }));
    const s = M.scale[m]; if (s) { const [su, sv] = Array.isArray(s) ? s : [s, s], P = g.attributes.position, uv = new Float32Array(P.count * 2), a = V3(0, 0, 0), b = V3(0, 0, 0), c = V3(0, 0, 0); for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c); const X = abs(b.x), Y = abs(b.y), Z = abs(b.z); for (let k = 0; k < 3; k++) { const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k), [u, v] = X > Y && X > Z ? [z, y] : Y > Z ? (m === 'wood' ? [z, x] : [x, z]) : [x, y]; uv[(i + k) * 2] = u * su; uv[(i + k) * 2 + 1] = v * sv; } } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    const o = new THREE.Mesh(g, M[m]); o.name = 'cabin_' + m; o.receiveShadow = m !== 'amb'; T.add(o); } };

  // ---------- передняя панель: сечения (z, y) слева направо, у дверей панель загибается к сидящим ----------
  const X = 0.87, bow = x => -0.075 * pow(abs(x) / X, 2.4), band = (m, S, n = 6, flip) => { const c = new THREE.SplineCurve(S.map(p => new THREE.Vector2(...p))), k = S.length === 2 ? 1 : S.length * n; add(m, sheet((u, v) => { const x = mix(-X, X, u), p = c.getPoint(v); return [x, p.y, p.x + bow(x)]; }, 56, k, { flip })); };
  band('ebony', [[1.33, 1.115], [1.1, 1.112], [0.9, 1.104], [0.83, 1.096], [0.805, 1.078], [0.808, 1.052], [0.835, 1.043]]);   // верхняя подушка
  band('dark', [[0.835, 1.043], [0.85, 1.03], [0.835, 1.012]]);                                                             // щель обдува во всю ширину
  band('chrome', [[0.812, 1.0135], [0.8055, 1.011], [0.8055, 1.007], [0.812, 1.0045]], 3); band('chrome', [[0.838, 1.0445], [0.812, 1.043], [0.812, 1.0395], [0.838, 1.038]], 2);
  band('wood', [[0.81, 1.005], [0.797, 0.998], [0.792, 0.95], [0.797, 0.902], [0.81, 0.896]]);                               // шпон
  band('amb', [[0.809, 0.8965], [0.806, 0.8925]], 1);
  band('cream', [[0.82, 0.893], [0.79, 0.884], [0.776, 0.85], [0.784, 0.79], [0.81, 0.75]]); band('ebony', [[0.81, 0.752], [0.83, 0.735], [0.9, 0.64], [0.98, 0.52], [1.02, 0.36]]);
  for (let i = -38; i <= 38; i++) if (abs(i) > 1) { const x = i * 0.0215; add('dark', at(new THREE.BoxGeometry(0.0022, 0.026, 0.02), x, 1.027, 0.836 + bow(x))); }   // ламели
  const dl = (y, z, a = -X + 0.02, b = X - 0.02) => Array.from({ length: 25 }, (_, i) => { const x = mix(a, b, i / 24); return [x, y, z + bow(x)]; }); seam(dl(1.1015, 0.853)); seam(dl(0.872, 0.7805)); seam(dl(0.776, 0.788), 'stitchD');
  // перчаточный ящик и кнопка
  add('dark', at(new THREE.BoxGeometry(0.44, 0.0016, 0.004), -0.45, 0.868, 0.7745 - 0.012), at(new THREE.BoxGeometry(0.0016, 0.1, 0.004), -0.215, 0.82, 0.7755)); add('chrome', at(soft(0.03, 0.007, 0.004, 0.0018), -0.27, 0.856, 0.773));
  // дефлекторы у дверей: вертикальные рамки
  both('chrome', s => at(soft(0.016, 0.118, 0.012, 0.004), s * 0.836, 0.95, 0.728)); both('black', s => at(soft(0.009, 0.1, 0.012, 0.003), s * 0.836, 0.95, 0.7255));
  // динамик и датчик света на панели
  add('grille', at(cyl(0.034, 0.005, 40), 0, 1.115, 1.0), ...[1, -1].map(s => at(soft(0.13, 0.005, 0.03, 0.002), s * 0.62, 1.1125, 1.02))); add('satin', at(new THREE.TorusGeometry(0.0345, 0.0016, 8, 40), 0, 1.1178, 1.0, PI / 2));

  // ---------- экраны ----------
  const screen = (w, h, R, c, x, y, z, tilt, yaw, pw) => { const S = new THREE.Group(), f = (k, dz) => sheet((u, v) => { const a = (u - 0.5) * (w + k) / R; return [-sin(a) * R, (v - 0.5) * (h + k), -(1 - cos(a)) * -R * -1 - dz]; }, 24, 1); const zc = u => { const a = (u - 0.5) * w / R; return -(1 - cos(a)) * R; };
    const g = new THREE.BufferGeometry(), P = [], U = [], I = []; for (let i = 0; i <= 24; i++) for (let j = 0; j < 2; j++) { const a = (i / 24 - 0.5) * w / R; P.push(-sin(a) * R, (j - 0.5) * h, zc(i / 24) - 0.0068); U.push(i / 24, j); } for (let i = 0; i < 24; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const t = tex(c, true, false), m = new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: pw }), d = new THREE.Mesh(g, m); d.name = 'cabin_screen'; const bend = r => v => { v[2] += -(1 - cos(v[0] / R)) * R; };
    const fr = new THREE.Mesh(soft(w + 0.018, h + 0.018, 0.012, 0.0055, bend(), 3, 0.02), M.black), rim = new THREE.Mesh(soft(w + 0.0205, h + 0.0205, 0.0075, 0.0036, bend(), 2, 0.02), M.chrome); rim.position.z = 0.003; S.add(d, fr, rim); S.position.set(x, y, z); S.rotation.set(tilt, yaw, 0, 'YXZ'); G.add(S); return S; };
  screen(0.318, 0.152, 0.95, center(), 0.0, 0.952, 0.735, 0.17, 0, 0.95); screen(0.335, 0.122, 1.1, cluster(), 0.4, 1.062, 0.775, 0.2, 0, 0.95);
  add('dark', at(soft(0.12, 0.05, 0.07, 0.012), 0, 0.94, 0.775), at(soft(0.16, 0.05, 0.05, 0.012), 0.4, 1.05, 0.81));

  // ---------- центральная консоль ----------
  const cx = 0.152, top = z => mix(0.742, 0.83, ss(0.42, 0.78, z)), con = (m, x0, x1, z0, z1, dy = 0, n = 20) => add(m, sheet((u, v) => { const z = mix(z0, z1, v); return [mix(x1, x0, u), top(z) + dy, z]; }, 4, n, { flip: true }));
  add('cream', sheet((u, v) => { const z = mix(0.82, -0.4, v), a = u * 2 - 1, h = top(z) - 0.006; const e = abs(a), side = e > 0.62, k = side ? (e - 0.62) / 0.38 : 0; return [sign(a) * (side ? cx + 0.018 * sin(k * PI / 2) : e / 0.62 * cx), side ? mix(h, 0.32, k * k * 0.5 + k * 0.5) : h, z]; }, 40, 24));
  con('wood', -0.118, 0.118, 0.03, 0.655, 0.001); for (const s of [1, -1]) add('chrome', tube([[s * 0.1205, top(0.03) + 0.001, 0.028], [s * 0.1205, top(0.3) + 0.001, 0.3], [s * 0.1205, top(0.5) + 0.001, 0.5], [s * 0.1205, top(0.658) + 0.001, 0.658]], 0.0018, 24, 6)), seam([[s * 0.139, top(0.03) - 0.0035, 0.03], [s * 0.139, top(0.4) - 0.0035, 0.4], [s * 0.139, top(0.6) - 0.0035, 0.6], [s * 0.139, top(0.74) - 0.0035, 0.74]]);
  add('chrome', at(new THREE.BoxGeometry(0.243, 0.0032, 0.0034), 0, top(0.028) + 0.001, 0.028), at(new THREE.BoxGeometry(0.243, 0.0032, 0.0034), 0, top(0.658) + 0.001, 0.658));
  // полка для телефона под экраном
  add('dark', at(soft(0.215, 0.012, 0.1, 0.005), 0, 0.828, 0.73, -0.2)); add('satin', at(soft(0.225, 0.006, 0.006, 0.0025), 0, 0.822, 0.677));
  // селектор: низкий, кожа сверху и металл снизу
  add('black', at(soft(0.092, 0.006, 0.17, 0.0028), 0.045, top(0.42) + 0.0035, 0.42)); add('satin', at(soft(0.05, 0.018, 0.074, 0.008), 0.045, 0.759, 0.425)); add('ebony', at(soft(0.054, 0.036, 0.082, 0.015, (v, k) => { v[2] += v[1] * 0.35; v[0] *= 1 - 0.12 * k[1]; }, 5), 0.045, 0.787, 0.425)); add('chrome', at(soft(0.03, 0.003, 0.018, 0.0013), 0.045, 0.806, 0.443));
  // запуск, громкость, режимы движения
  add('chrome', at(new THREE.TorusGeometry(0.0185, 0.0022, 10, 40), -0.058, top(0.54) + 0.005, 0.54, PI / 2 - 0.16)); add('black', at(cyl(0.0175, 0.007, 40), -0.058, top(0.54) + 0.003, 0.54, -0.16));
  add('satin', at(cyl(0.027, 0.02, 60, 0.0255), -0.058, 0.754, 0.4)); add('black', at(cyl(0.021, 0.003, 40), -0.058, 0.7655, 0.4)); for (let i = 0; i < 44; i++) { const a = i / 44 * 2 * PI; add('chrome', at(new THREE.BoxGeometry(0.0013, 0.015, 0.0022), -0.058 + cos(a) * 0.0265, 0.754, 0.4 + sin(a) * 0.0265)); }
  add('satin', at(cyl(0.013, 0.05, 32), -0.058, 0.746, 0.475, 0, 0, PI / 2)); for (let i = -3; i <= 3; i++) add('black', at(soft(0.018, 0.0036, 0.011, 0.0015), 0.095, top(0.42 + i * 0.022) + 0.003, 0.42 + i * 0.022));
  // подстаканники под шпоном: приоткрытая шторка
  for (const x of [-0.052, 0.052]) add('dark', at(cyl(0.037, 0.003, 40), x, 0.7445, 0.22)), add('chrome', at(new THREE.TorusGeometry(0.0385, 0.0022, 8, 48), x, 0.7455, 0.22, PI / 2)), add('satin', at(new THREE.TorusGeometry(0.029, 0.0008, 6, 40), x, 0.7462, 0.22, PI / 2));
  add('chrome', at(soft(0.2, 0.003, 0.0045, 0.0013), 0, 0.7448, 0.135)); add('dark', at(new THREE.BoxGeometry(0.236, 0.0012, 0.0012), 0, 0.7434, 0.13));
  // подлокотник-бокс из двух крышек
  both('ebony', s => at(soft(0.142, 0.058, 0.4, 0.022, (v, k) => { v[1] += 0.006 * (1 - k[0] * k[0]); }, 5, 0.03), s * 0.0725, 0.795, -0.18)); add('cream', at(soft(0.302, 0.06, 0.4, 0.018, null, 4, 0.05), 0, 0.752, -0.18));
  for (const s of [1, -1]) seam([[s * 0.016, 0.8285, 0.0], [s * 0.016, 0.8295, -0.18], [s * 0.016, 0.8285, -0.36]], 'stitchD'), seam([[s * 0.128, 0.822, 0.0], [s * 0.128, 0.8235, -0.18], [s * 0.128, 0.822, -0.36]], 'stitchD');
  // торец консоли для задних: экран климата и дефлекторы
  add('black', at(soft(0.2, 0.075, 0.01, 0.005), 0, 0.72, -0.402)); add('dark', at(soft(0.22, 0.05, 0.01, 0.004), 0, 0.64, -0.4)); add('chrome', at(soft(0.226, 0.0025, 0.012, 0.001), 0, 0.669, -0.4), at(soft(0.226, 0.0025, 0.012, 0.001), 0, 0.611, -0.4));

  // ---------- кресла ----------
  const seat = (x, z, w, o = {}) => {
    const H = 0.64, tilt = o.tilt ?? 0.24, k = w / 0.54, rot = (g, y0 = 0.7, z0 = -0.2) => g.rotateX(-tilt).translate(x, y0, z + z0), S = V3(0, 0, 0), RT = p => { S.set(...p).applyAxisAngle(V3(1, 0, 0), -tilt); return [S.x + x, S.y + 0.7, S.z + z - 0.2]; };
    // подушка с валиками, вставка со стёжкой
    add('cream', at(soft(w, 0.17, 0.56, 0.055, (v, q) => { const e = ss(0.56, 0.86, abs(q[0])); if (q[1] > 0) v[1] += 0.034 * e - 0.016 * (1 - e) + 0.018 * q[2]; }, 6, 0.04), x, 0.6, z + 0.05));
    const cu = (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, ed = min(1, (1 - max(abs(a), abs(b))) * 9); return [x - a * 0.155 * k, 0.6 + 0.085 - 0.016 + 0.018 * -b * 0.93 + 0.0135 * ss(0, 1, ed), z + 0.055 - b * 0.238]; }; add('quilt', sheet(cu, 28, 40, { flip: true }));
    // спинка: поясница вперёд, валики по бокам, плечи шире
    const bk = (v, q) => { const e = ss(0.58, 0.88, abs(q[0])), y = q[1]; v[0] *= 1 + 0.03 * sin((y + 1) * 1.6) - 0.11 * ss(0.72, 1, y); if (q[2] > 0) v[2] += 0.045 * e * (1 - ss(0.55, 1, y)) - 0.01 * (1 - e); v[2] += 0.028 * cos((y + 0.35) * 1.7); };
    add('cream', rot(soft(w, H, 0.145, 0.058, bk, 6, 0.04).translate(0, H / 2 - 0.02, 0)));
    const bz = y => 0.0725 - 0.01 + 0.028 * cos((y + 0.35) * 1.7); add('quilt', rot(sheet((u, v) => { const a = u * 2 - 1, b = v * 2 - 1, y = b * 0.86, ed = min(1, (1 - max(abs(a), abs(b))) * 9); return [-a * 0.152 * k, y * H / 2 + H / 2 - 0.02, bz(y) + 0.0135 * ss(0, 1, ed)]; }, 28, 48, { flip: true })));
    // кант вокруг вставок и строчка на валиках
    const ring = (f, n = 6) => { const L = []; for (const [a0, b0, a1, b1] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) for (let i = 0; i < n; i++) L.push(f(mix(a0, a1, i / n), mix(b0, b1, i / n))); return L; };
    add('ebony', tube(ring(cu, 8), 0.0026, 120, 6, true), tube(ring((u, v) => { const y = (v * 2 - 1) * 0.86; return RT([-(u * 2 - 1) * 0.152 * k, y * H / 2 + H / 2 - 0.02, bz(y) + 0.001]); }, 8), 0.0026, 120, 6, true));
    if (!o.lite) for (const s of [1, -1]) seam(Array.from({ length: 9 }, (_, i) => { const y = mix(-0.8, 0.5, i / 8), e = 1 - ss(0.55, 1, y); return RT([s * 0.198 * k, y * H / 2 + H / 2 - 0.02, 0.0725 + 0.022 * e + 0.028 * cos((y + 0.35) * 1.7) - 0.0005]); }), 'stitchD', 0.01);
    // спинка сзади: пластик и карман
    if (!o.lite) add('ebony', rot(soft(w * 0.8, H * 0.8, 0.03, 0.014, (v, q) => { v[2] += 0.028 * cos((q[1] + 0.35) * 1.7); }, 4, 0.05).translate(0, H / 2 - 0.02, -0.066))), add('black', rot(soft(w * 0.52, 0.15, 0.014, 0.006).translate(0, H * 0.74, -0.083))), add('satin', rot(soft(w * 0.54, 0.158, 0.008, 0.0036).translate(0, H * 0.74, -0.081)));
    // подголовник — широкая подушка с загнутыми краями
    add('cream', rot(soft(0.31 * k, 0.185, 0.098, 0.045, (v, q) => { v[2] += 0.04 * q[0] * q[0]; v[0] *= 1 - 0.07 * q[1]; }, 6, 0.03).translate(0, H + 0.1, 0.018))); add('chrome', ...[1, -1].map(s => rot(cyl(0.0062, 0.09, 14).translate(s * 0.07, H + 0.0, 0.0)))); seam(Array.from({ length: 9 }, (_, i) => { const a = mix(-0.8, 0.8, i / 8); return RT([a * 0.155 * k, H + 0.1 + 0.052, 0.018 + 0.0482 + 0.04 * a * a]); }), 'stitchD', 0.01);
    if (o.base) { add('ebony', at(soft(w * 0.94, 0.13, 0.46, 0.03, null, 4), x, 0.47, z + 0.03)); add('dark', ...[1, -1].map(s => at(soft(0.045, 0.05, 0.5, 0.01), x + s * 0.18, 0.37, z + 0.03))); add('satin', at(soft(0.008, 0.045, 0.2, 0.003), x + sign(x) * w * 0.475, 0.5, z + 0.06)); add('chrome', at(soft(0.009, 0.014, 0.09, 0.004), x + sign(x) * w * 0.485, 0.51, z + 0.08), at(soft(0.009, 0.05, 0.014, 0.004), x + sign(x) * w * 0.485, 0.52, z - 0.01));
      add('ebony', at(soft(0.058, 0.05, 0.27, 0.022, null, 5), x - sign(x) * 0.262, 0.862, z - 0.03, -0.05)); }   // личный подлокотник
  };
  seat(0.43, -0.06, 0.53, { base: 1 }); seat(-0.43, -0.06, 0.53, { base: 1 });
  seat(0.4, -1.04, 0.5, { tilt: 0.36, lite: 1 }); seat(-0.4, -1.04, 0.5, { tilt: 0.36, lite: 1 });
  add('ebony', at(soft(1.3, 0.22, 0.55, 0.04), 0, 0.45, -1.0)); add('cream', at(soft(0.29, 0.16, 0.54, 0.045, null, 5), 0, 0.605, -1.0), at(soft(0.29, 0.6, 0.13, 0.05, null, 5), 0, 1.0, -1.36, -0.36));
  add('dark', sheet((u, v) => [mix(0.8, -0.8, u), mix(1.12, 1.1, v), mix(-1.52, -2.2, v)], 2, 2, { flip: true }));   // шторка багажника

  // ---------- двери: сечения (x, y), отдельно передняя и задняя ----------
  const door = (s, z0, z1) => {
    const len = abs(z1 - z0), edge = z => 0.016 * (1 - min(1, min(abs(z - z0), abs(z1 - z)) / 0.02)), pn = (m, S, a = z0, b = z1, n = 5, k = 26) => { const c = new THREE.SplineCurve(S.map(p => new THREE.Vector2(...p))); add(m, sheet((u, v) => { const z = mix(a, b, u), p = c.getPoint(v); return [s * (p.x + edge(z) - 0.05 * max(0, p.x - 0.84) / 0.11 * ss(0.3, 1.3, -z)), p.y, z]; }, k, S.length === 2 ? 1 : S.length * n, { flip: s > 0 })); };
    pn('ebony', [[0.935, 1.112], [0.9, 1.118], [0.862, 1.108], [0.848, 1.08], [0.85, 1.035], [0.858, 1.012]]); pn('chrome', [[0.858, 1.0135], [0.851, 1.011], [0.851, 1.007], [0.86, 1.0045]], z0, z1, 2); pn('wood', [[0.86, 1.005], [0.849, 0.998], [0.846, 0.96], [0.849, 0.918], [0.858, 0.912]]); pn('amb', [[0.858, 0.9125], [0.8565, 0.9085]], z0, z1, 1);
    pn('cream', [[0.858, 0.909], [0.846, 0.895], [0.84, 0.872], [0.79, 0.858], [0.764, 0.848], [0.758, 0.82], [0.775, 0.788], [0.838, 0.76], [0.848, 0.7]], z0, z1, 5); pn('ebony', [[0.848, 0.702], [0.85, 0.66], [0.852, 0.56], [0.83, 0.5], [0.805, 0.47], [0.802, 0.39], [0.86, 0.32]]);
    const q = (y, x) => Array.from({ length: 9 }, (_, i) => [s * x, y, mix(z0 + sign(z1 - z0) * 0.03, z1 - sign(z1 - z0) * 0.03, i / 8)]); seam(q(1.094, 0.8515)); seam(q(0.884, 0.8415), 'stitchD'); seam(q(0.8515, 0.7705), 'stitchD');
    const F0 = max(z0, z1), zc = F0 - len * 0.27;
    // динамик: металлическая сетка с окантовкой
    add('grille', at(soft(0.008, 0.15, 0.26, 0.003, (v, k) => { v[1] += 0.12 * v[2]; }, 3), s * 0.848, 0.6, zc)); add('satin', tube([[0, -0.076, -0.132], [0, -0.076, 0.132], [0, 0.076, 0.132], [0, 0.076, -0.132]].flatMap((p, i, A) => { const n = A[(i + 1) % 4]; return [0.04, 0.35, 0.65, 0.96].map(t => { const y = mix(p[1], n[1], t), z = mix(p[2], n[2], t); return [s * 0.8445, 0.6 + y + 0.12 * z, zc + z]; }); }), 0.002, 120, 6, true));
    // ручка, кнопки стёкол, накладка подлокотника
    const zh = F0 - len * 0.36; add('dark', at(soft(0.01, 0.034, 0.12, 0.004), s * 0.847, 0.957, zh)); add('chrome', at(soft(0.012, 0.018, 0.1, 0.005), s * 0.841, 0.957, zh)); add('black', at(soft(0.05, 0.004, 0.15, 0.0018), s * 0.802, 0.8625, zh + 0.02, 0, 0, s * -0.27)); for (const [a, b] of z1 > 0.2 ? [[-1, 0], [1, 0], [-1, 1], [1, 1]] : [[0, 0]]) add('chrome', at(soft(0.013, 0.006, 0.026, 0.0024), s * 0.802 + a * 0.011, 0.866 + a * s * -0.003, zh + 0.0 + b * 0.04));
  };
  for (const s of [1, -1]) { door(s, -0.36, 0.86); door(s, -1.34, -0.42);
    // порог, стойки, ремень
    add('ebony', at(soft(0.1, 0.06, 2.3, 0.015), s * 0.86, 0.33, -0.25)); add('satin', at(soft(0.06, 0.006, 0.9, 0.002), s * 0.86, 0.363, 0.25), at(soft(0.06, 0.006, 0.7, 0.002), s * 0.86, 0.363, -0.85));
    // стойки: внутри алькантара, снаружи — чёрная накладка
    const pil = (A, w, d) => { const c = curve(A), f = k => (u, v) => { const p = c.getPoint(v), a = u * PI - PI / 2; return [p.x + s * k - (k > 0 ? 0 : s * w * cos(a)), p.y, p.z + sin(a) * d]; }; add('suede', sheet(f(0), 10, 12)); add('black', sheet(f(0.006), 1, 12)); };
    pil([[s * 0.865, 1.11, 1.02], [s * 0.822, 1.25, 0.83], [s * 0.778, 1.4, 0.64], [s * 0.735, 1.55, 0.44], [s * 0.7, 1.65, 0.31]], 0.042, 0.042); pil([[s * 0.93, 0.95, -0.39], [s * 0.89, 1.15, -0.39], [s * 0.79, 1.45, -0.4], [s * 0.72, 1.67, -0.4]], 0.04, 0.062); pil([[s * 0.9, 1.05, -1.42], [s * 0.79, 1.3, -1.44], [s * 0.72, 1.5, -1.42], [s * 0.66, 1.64, -1.38]], 0.05, 0.1);
    add('black', sheet((u, v) => [s * 0.885, mix(0.86, 1.1, v), mix(0.84, 1.24, u)], 1, 1));
    add('ebony', at(soft(0.02, 0.06, 0.04, 0.008), s * 0.8, 1.38, -0.385)); add('dark', sheet((u, v) => { const t = v; return [s * mix(0.795, 0.755, t), mix(1.36, 0.42, t), -0.375 + (u - 0.5) * 0.046]; }, 1, 10, { flip: s < 0 }));
    // козырёк и ручка над дверью
    add('suede', at(soft(0.36, 0.016, 0.15, 0.007), s * 0.36, 1.672, 0.285, 0.16)); add('suede', at(tube([[0, 0, -0.1], [-s * 0.022, -0.018, -0.07], [-s * 0.022, -0.018, 0.07], [0, 0, 0.1]], 0.0085, 20, 10), s * 0.668, 1.672, 0.0), at(tube([[0, 0, -0.1], [-s * 0.022, -0.018, -0.07], [-s * 0.022, -0.018, 0.07], [0, 0, 0.1]], 0.0085, 20, 10), s * 0.655, 1.662, -0.95)); }

  // ---------- потолок, люк, зеркало ----------
  const roof = (x, z) => { const a = abs(x) / 0.7; return 1.74 - 0.045 * a * a * a - (0.05 + 0.06 * a * a) * ss(0.08, 0.4, z) - (0.02 + 0.085 * a * a) * ss(0.85, 1.55, -z); };
  add('suede', sheet((u, v) => { const z = mix(0.4, -1.55, v), x = mix(-0.7, 0.7, u) * (1 - 0.13 * ss(0.8, 1.55, -z)); return [x, roof(x, z), z]; }, 24, 36, { flip: true }));
  add('pano', sheet((u, v) => { const x = mix(-0.4, 0.4, u), z = mix(0.12, -1.15, v); return [x, roof(x, z) - 0.004, z]; }, 12, 16, { flip: true })); const fr = []; for (const [a, b, c, d] of [[-0.4, 0.12, 0.4, 0.12], [0.4, 0.12, 0.4, -1.15], [0.4, -1.15, -0.4, -1.15], [-0.4, -1.15, -0.4, 0.12]]) for (const t of [0.03, 0.3, 0.7, 0.97]) { const x = mix(a, c, t), z = mix(b, d, t); fr.push([x, roof(x, z) - 0.005, z]); } add('ebony', tube(fr, 0.007, 140, 8, true)); add('dark', at(new THREE.BoxGeometry(0.8, 0.006, 0.05), 0, roof(0, -0.5) - 0.008, -0.5));
  add('suede', at(soft(0.2, 0.03, 0.2, 0.013), 0, 1.68, 0.27, 0.14)); add('black', at(soft(0.13, 0.006, 0.09, 0.0025), 0, 1.6645, 0.265, 0.14)); add('amb', ...[1, -1].map(s => at(soft(0.03, 0.004, 0.02, 0.0015), s * 0.078, 1.665, 0.265, 0.14)));
  add('black', at(soft(0.25, 0.07, 0.024, 0.011, null, 5), 0.0, 1.575, 0.5, 0.12, 0.2), at(tube([[0, 0, 0], [0, 0.035, 0.012], [0, 0.065, -0.005]], 0.009, 12, 10), 0, 1.6, 0.505)); add('mirror', at(soft(0.236, 0.057, 0.004, 0.0018, null, 3), -0.0026, 1.5737, 0.4872, 0.12, 0.2));

  // ---------- пол, педали ----------
  add('carpet', sheet((u, v) => { const x = mix(-0.84, 0.84, u), z = mix(1.12, -1.4, v); return [x, 0.325 + 0.3 * ss(0.78, 1.12, z), z]; }, 6, 24, { flip: true }), at(soft(0.44, 0.016, 0.5, 0.006), 0.44, 0.335, 0.52), at(soft(0.44, 0.016, 0.5, 0.006), -0.44, 0.335, 0.52), at(soft(0.44, 0.016, 0.34, 0.006), 0.42, 0.335, -0.55), at(soft(0.44, 0.016, 0.34, 0.006), -0.42, 0.335, -0.55));
  add('satin', at(soft(0.055, 0.14, 0.01, 0.004), 0.3, 0.48, 0.87, -0.5), at(soft(0.1, 0.062, 0.01, 0.004), 0.41, 0.53, 0.83, -0.4), at(soft(0.07, 0.17, 0.01, 0.004), 0.62, 0.46, 0.88, -0.55)); for (let i = 0; i < 4; i++) add('dark', at(new THREE.BoxGeometry(0.045, 0.006, 0.013), 0.3, 0.436 + i * 0.03, 0.843 + 0.0164 * i, -0.5));

  finish(bag, G);

  // ---------- руль: отдельная группа, крутится ----------
  const W = new THREE.Group(), wb = {}, wa = (m, ...g) => { for (const q of g) (wb[m] ||= []).push(q); }, Rr = 0.182;
  const rim = (a, r = Rr) => [cos(a) * r * 1.02, sin(a) * r * (sin(a) < 0 ? 0.965 : 1), 0]; wa('wheel', tube(Array.from({ length: 48 }, (_, i) => rim(i / 48 * 2 * PI)), 0.0162, 160, 14, true));
  for (const [a, b] of [[-0.42, 0.42], [PI - 0.42, PI + 0.42]]) wa('wheel', tube(Array.from({ length: 9 }, (_, i) => rim(mix(a, b, i / 8), Rr - 0.0008)), 0.0176, 30, 14));   // утолщения под ладони
  { const n = 150; const b = new THREE.ConeGeometry(0.0011, 0.006, 3, 1, true).rotateZ(PI / 2); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, p = rim(a, Rr - 0.0155); wa('stitchD', b.clone().rotateZ(a + PI / 2 + 0.5).translate(p[0], p[1], -0.0045)); } }
  // ступица: мягкая подушка, крупная надпись; спицы — глянцевые, широкие
  wa('ebony', at(soft(0.148, 0.112, 0.05, 0.024, (v, k) => { if (k[2] < 0) v[2] -= 0.008 * (1 - k[0] * k[0]) * (1 - k[1] * k[1]); v[0] *= 1 + 0.07 * k[1]; }, 6, 0.02), 0, 0.004, -0.004)); wa('chrome', tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 2 * PI, c = cos(a), q = sin(a); return [sign(c) * pow(abs(c), 0.42) * 0.0735 * (1 + 0.07 * q), 0.004 + sign(q) * pow(abs(q), 0.42) * 0.0555, 0.004]; }), 0.0016, 120, 6, true));
  for (const s of [1, -1]) { wa('black', at(soft(0.098, 0.062, 0.018, 0.0075, (v, k) => { v[1] *= 1 - 0.2 * (k[0] * s * 0.5 + 0.5); v[1] += 0.004 * (k[0] * s); }, 4, 0.02), s * 0.116, 0.012, 0.004)); wa('satin', at(soft(0.1, 0.0665, 0.012, 0.005, (v, k) => { v[1] *= 1 - 0.2 * (k[0] * s * 0.5 + 0.5); v[1] += 0.004 * (k[0] * s); }, 3, 0.02), s * 0.116, 0.012, 0.008));
    for (const [a, b] of [[0, 0.016], [0, -0.016], [0.018, 0], [-0.018, 0]]) wa('chrome', at(soft(abs(a) ? 0.0028 : 0.009, abs(a) ? 0.009 : 0.0028, 0.002, 0.0009), s * 0.112 + a, 0.013 + b, -0.0062)); wa('chrome', at(new THREE.TorusGeometry(0.0085, 0.0009, 6, 28), s * 0.112, 0.013, -0.0056));
    wa('satin', at(soft(0.017, 0.105, 0.011, 0.005, (v, k) => { v[0] += s * 0.012 * k[1] * k[1]; }, 3, 0.02), s * 0.034, -0.112, 0.006, 0, 0, s * 0.1)); wa('satin', at(soft(0.036, 0.085, 0.004, 0.0018, (v, k) => { v[0] += -s * 0.01 * k[1] * k[1]; }, 3, 0.02), s * 0.128, 0.055, 0.032, 0, 0, s * -0.35)); }   // нижняя раздвоенная спица и подрулевые лепестки
  finish(wb, W); const lt = new THREE.Mesh(new THREE.PlaneGeometry(0.104, 0.0195).rotateY(PI), new THREE.MeshStandardMaterial({ map: tex(word('RANGE ROVER', '#d9d4ca'), true, false), transparent: true, metalness: 0.6, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 })); lt.position.set(0, 0.006, -0.0375); W.add(lt);
  const col = new THREE.Group(); col.position.set(0.4, 1.0, 0.475); col.rotation.x = 0.4; col.add(W); G.add(col); const cs = [new THREE.Mesh(soft(0.095, 0.085, 0.2, 0.03), M.ebony)]; cs[0].position.set(0, -0.012, 0.13); for (const s of [1, -1]) { const st = new THREE.Mesh(soft(0.15, 0.016, 0.018, 0.007), M.black); st.position.set(s * 0.105, 0.012, 0.062); st.rotation.z = s * 0.14; st.rotation.y = s * 0.1; cs.push(st); const e = new THREE.Mesh(soft(0.018, 0.019, 0.02, 0.006), M.chrome); e.position.set(s * 0.175, 0.022, 0.055); cs.push(e); } col.add(...cs);
  // мелочь (строчка, сетки, подсветка) видна только из салона — снаружи не рисуется
  const fine = []; G.traverse(o => { if (!o.isMesh) return; o.castShadow = false; o.userData.cabin = true; if (/stitch|grille|satin|amb/.test(o.name)) fine.push(o); }); return { group: G, wheel: W, fine };
}
