// Конструктор карты — поля: пшеница, подсолнухи, кукуруза, лаванда, виноградник, тюльпаны, луг, капуста, рис, пашня,
// скошенное поле с рулонами, пастбище с забором, сад. Поле — прямоугольник, который ложится по рельефу: полотно земли
// с рисунком рядов видно с любой высоты, а вблизи стоят растения (экземплярами, участками 4 × 4 м) и качаются на ветру.
// Дороги, дома и площадки поле обходит само.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once } from '../mem.js';

const TAU = Math.PI * 2, U4 = 4;
const rng = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const uT = { value: 0 }, uEye = { value: new THREE.Vector3() };

// ---------- рисунки ----------
// холст → текстура без тёмной каймы: прозрачные точки получают средний цвет рисунка
function cardTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = 'round'; draw(g, w, h);
  const D = g.getImageData(0, 0, w, h).data, out = new Uint8Array(D.length); let R = 0, G = 0, B = 0, n = 0;
  for (let i = 0; i < D.length; i += 4) if (D[i + 3] > 200) { R += D[i]; G += D[i + 1]; B += D[i + 2]; n++; }
  n = n || 1; R /= n; G /= n; B /= n;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = D[i + 3]; out[o] = a ? D[i] : R; out[o + 1] = a ? D[i + 1] : G; out[o + 2] = a ? D[i + 2] : B; out[o + 3] = a; }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function sheetTex(draw, srgb = true) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return once(t);
}
const rgb = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, v * k | 0))).join()})`;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// крапинки, бесшовно по краям
function specks(g, S, r, n, cols, a, b, al = 1) { g.globalAlpha = al; for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, q = a + r() * (b - a); g.fillStyle = rgb(cols[r() * cols.length | 0], 0.8 + r() * 0.4); for (const dx of x < b ? [0, S] : [0]) for (const dy of y < b ? [0, S] : [0]) g.fillRect(x + dx, y + dy, q, q * (0.5 + r())); } g.globalAlpha = 1; }
// земля с рядами: n рядов на 8 м
const rows = (soil, crop, n, wid, dens = 9000, o = {}) => (g, S) => {
  const r = rng(77 + n); g.fillStyle = rgb(soil); g.fillRect(0, 0, S, S); specks(g, S, r, 12000, [soil, mixc(soil, [255, 235, 200], 0.14), mixc(soil, [0, 0, 0], 0.25)], 1, 5);
  const st = S / n, w = st * wid; for (let i = 0; i < n; i++) { const y = (i + 0.5) * st, C = o.byRow ? [crop[i % crop.length]] : crop; g.globalAlpha = o.base ?? 0.7; g.fillStyle = rgb(C[0], 0.8); g.fillRect(0, y - w / 2, S, w); g.globalAlpha = 1;
    for (let k = 0; k < dens / n; k++) { const q = 2 + r() * 7, yy = y + (r() + r() - 1) * w * 0.62; g.fillStyle = rgb(C[r() * C.length | 0], 0.7 + r() * 0.55); g.beginPath(); g.ellipse(r() * S, yy, q, q * (0.4 + r() * 0.5), r() * 3, 0, TAU); g.fill(); } }
};
const stem = (g, x, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x, (y0 + y1) / 2, x1, y1); g.stroke(); };
const leaf = (g, x, y, a, L, w, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.4, -w, L, 0); g.quadraticCurveTo(L * 0.4, w, 0, 0); g.fill(); g.restore(); };

// ---------- карточки растений: рисунок участка длиной 4 м ----------
const DRAW = {
  wheat: P => (g, W, H) => { const r = rng(5); for (let i = 0; i < 260; i++) { const x = r() * W, top = H * (0.1 + r() * 0.26), d = (r() - 0.5) * W * 0.03, b = i / 260, c = rgb(mixc(P.lo, P.hi, 0.25 + b * 0.75), 0.75 + r() * 0.35);
      stem(g, x, H, x + d, top + H * 0.1, 1.6 + r(), c); if (r() < 0.35) leaf(g, x, H * (0.5 + r() * 0.3), -0.9 + r() * -1.3, H * 0.28, 3, c);
      const a = (r() - 0.5) * 0.9, e = rgb(P.ear, 0.78 + r() * 0.4); g.save(); g.translate(x + d, top + H * 0.11); g.rotate(a); g.fillStyle = e; for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse((k & 1 ? 2.2 : -2.2), -k * H * 0.021, 3.1, H * 0.017, k & 1 ? 0.4 : -0.4, 0, TAU); g.fill(); } g.strokeStyle = e; g.lineWidth = 0.9; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(0, -k * H * 0.03); g.lineTo((k - 2) * 4, -H * 0.24 - r() * 6); g.stroke(); } g.restore(); } },
  sun: () => (g, W, H) => { const r = rng(9); for (let i = 0; i < 5; i++) { const x = (i + 0.5 + (r() - 0.5) * 0.3) * W / 5, R = W * 0.047 * (0.85 + r() * 0.3), y = R * 1.5 + r() * H * 0.12; stem(g, x + (r() - 0.5) * 12, H, x, y + R * 0.5, 7, rgb([96, 128, 52]));
      for (let k = 0; k < 9; k++) { const s = k & 1 ? 1 : -1, yy = H * (0.36 + k * 0.066); leaf(g, x, yy, s > 0 ? 0.35 - r() * 0.7 : Math.PI - 0.35 + r() * 0.7, W * (0.075 + r() * 0.03), W * 0.032, rgb([62, 104, 38], 0.75 + r() * 0.5)); }
      for (let L = 0; L < 2; L++) for (let k = 0; k < 18; k++) { const a = (k + L * 0.5) / 18 * TAU; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = rgb(L ? [250, 190, 28] : [232, 158, 14], 0.9 + r() * 0.16); g.beginPath(); g.ellipse(R * 1.02, 0, R * 0.52, R * 0.16, 0, 0, TAU); g.fill(); g.restore(); }
      g.fillStyle = rgb([92, 56, 22]); g.beginPath(); g.arc(x, y, R * 0.66, 0, TAU); g.fill(); g.fillStyle = rgb([48, 28, 14]); g.beginPath(); g.arc(x, y, R * 0.42, 0, TAU); g.fill(); } },
  corn: () => (g, W, H) => { const r = rng(21); for (let i = 0; i < 8; i++) { const x = (i + 0.5 + (r() - 0.5) * 0.4) * W / 8, top = H * (0.12 + r() * 0.06); stem(g, x, H, x, top, 7, rgb([112, 142, 62]));
      for (let k = 0; k < 10; k++) { const s = k & 1 ? 1 : -1, y = H * (0.2 + k * 0.072), L = W * (0.09 + r() * 0.045), c = rgb([66, 118, 38], 0.72 + r() * 0.6); g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * L * 0.55, y - H * 0.1, x + s * L, y + H * 0.06); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(x + s * L * 0.8, y + H * 0.005); g.lineTo(x + s * L * 1.12, y + H * 0.1); g.stroke(); }
      if (r() < 0.8) { g.save(); g.translate(x + 5, H * 0.52); g.rotate(0.3); g.fillStyle = rgb([206, 190, 92]); g.beginPath(); g.ellipse(5, -14, 7, 24, 0, 0, TAU); g.fill(); g.fillStyle = rgb([128, 158, 70]); g.beginPath(); g.ellipse(5, -4, 8, 18, 0, 0, TAU); g.fill(); g.restore(); }
      for (let k = 0; k < 7; k++) stem(g, x, top + 8, x + (k - 3) * 7, top - H * 0.09 + Math.abs(k - 3) * 5, 2.4, rgb([206, 172, 96])); } },
  lav: () => (g, W, H) => { const r = rng(31); for (let i = 0; i < 420; i++) { const x = r() * W, k = Math.abs(Math.sin(x / W * Math.PI * 5)), y = H * (0.42 - 0.3 * k * r() + 0.16 * r()), X = x + (r() - 0.5) * 26; stem(g, x, H, X, y, 1.7, rgb([112, 134, 92], 0.7 + r() * 0.5)); g.strokeStyle = rgb([[122, 84, 190], [146, 104, 214], [98, 66, 168]][i % 3], 0.85 + r() * 0.35); g.lineWidth = 6; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(X, y); g.lineTo(X + (r() - 0.5) * 6, y - H * 0.2); g.stroke(); g.setLineDash([]); } },
  vine: () => (g, W, H) => { const r = rng(41); for (const x of [W * 0.02, W * 0.5, W * 0.98]) { g.fillStyle = rgb([122, 94, 66]); g.fillRect(x - 6, H * 0.04, 12, H); } for (const y of [0.3, 0.52]) { g.fillStyle = '#8a8d8e'; g.fillRect(0, H * y, W, 2); }
      for (let i = 0; i < 4; i++) { const x = (i + 0.5) * W / 4; stem(g, x, H, x + 14, H * 0.5, 10, rgb([84, 62, 44])); }
      for (let i = 0; i < 620; i++) { const x = r() * W, y = H * (0.08 + r() * 0.5 + (r() < 0.12 ? 0.12 : 0)), q = 9 + r() * 12; g.save(); g.translate(x, y); g.rotate(r() * TAU); g.fillStyle = rgb(mixc([58, 96, 34], [134, 160, 58], r() * r()), 0.65 + r() * 0.6); g.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, z = k & 1 ? q * 0.62 : q; g.lineTo(Math.cos(a) * z, Math.sin(a) * z); } g.fill(); g.restore(); }
      for (let i = 0; i < 26; i++) { const x = r() * W, y = H * (0.5 + r() * 0.14); for (let k = 0; k < 14; k++) { g.fillStyle = rgb([70, 36, 92], 0.8 + r() * 0.7); g.beginPath(); g.arc(x + (r() - 0.5) * 15 * (1 - k / 18), y + k * 1.9, 4, 0, TAU); g.fill(); } } },
  tulip: P => (g, W, H) => { const r = rng(51); for (let i = 0; i < 64; i++) { const x = r() * W, y = H * (0.16 + r() * 0.22), c = P.c[i % P.c.length]; for (let k = 0; k < 3; k++) leaf(g, x, H, -Math.PI / 2 + (r() - 0.5) * 0.9, H * (0.42 + r() * 0.2), 8, rgb([84, 134, 74], 0.75 + r() * 0.5)); stem(g, x, H, x + (r() - 0.5) * 8, y, 4, rgb([112, 156, 84])); g.fillStyle = rgb(c, 0.86 + r() * 0.2); g.beginPath(); g.ellipse(x, y, 11, 17, 0, 0, TAU); g.fill(); g.fillStyle = rgb(c, 0.7); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 7, y - 2, 6, 17, s * 0.2, 0, TAU); g.fill(); } } },
  mead: P => (g, W, H) => { const r = rng(61); for (let i = 0; i < 420; i++) { const x = r() * W; leaf(g, x, H, -Math.PI / 2 + (r() - 0.5) * 0.7, H * (0.35 + r() * 0.5), 3.4, rgb([96, 132, 54], 0.6 + r() * 0.7)); }
      for (let i = 0; i < P.n; i++) { const x = r() * W, y = H * (0.1 + r() * 0.4), c = P.c[i % P.c.length], q = P.q * (0.8 + r() * 0.5); stem(g, x, H, x, y, 2, rgb([104, 140, 66])); if (P.daisy) { g.fillStyle = rgb(c); for (let k = 0; k < 9; k++) { g.save(); g.translate(x, y); g.rotate(k / 9 * TAU); g.beginPath(); g.ellipse(q * 0.7, 0, q * 0.5, q * 0.2, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = '#e8b21c'; g.beginPath(); g.arc(x, y, q * 0.34, 0, TAU); g.fill(); } else { g.fillStyle = rgb(c, 0.85 + r() * 0.25); g.beginPath(); g.ellipse(x, y, q, q * 0.74, 0, 0, TAU); g.fill(); g.fillStyle = rgb(c, 0.45); g.beginPath(); g.arc(x, y + q * 0.1, q * 0.28, 0, TAU); g.fill(); } } },
  rice: () => (g, W, H) => { const r = rng(71); for (let i = 0; i < 16; i++) { const x = (i + 0.5) * W / 16; for (let k = 0; k < 26; k++) leaf(g, x + (r() - 0.5) * 8, H, -Math.PI / 2 + (r() - 0.5) * 1.1, H * (0.5 + r() * 0.48), 3, rgb([112, 168, 52], 0.65 + r() * 0.6)); } },
  cab: () => (g, W, H) => { const r = rng(81); for (let i = 0; i < 4; i++) { const x = (i + 0.5) * W / 4; for (let k = 0; k < 24; k++) { const a = -Math.PI * (k + 0.5) / 24; leaf(g, x, H, a, W * 0.115 * (0.8 + r() * 0.3), W * 0.03, rgb(mixc([84, 124, 84], [158, 188, 138], r()), 0.8 + r() * 0.3)); } g.fillStyle = rgb([176, 204, 146]); g.beginPath(); g.ellipse(x, H * 0.5, W * 0.055, H * 0.4, 0, 0, TAU); g.fill(); g.strokeStyle = rgb([214, 228, 190]); g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x, H * 0.92); g.quadraticCurveTo(x + k * 12, H * 0.5, x + k * 9, H * 0.16); g.stroke(); } } },
  // виды сверху: лежачая карточка над рядами, чтобы и с высоты поле было густым
  earT: P => (g, W, H) => { const r = rng(6); for (let i = 0; i < 1500; i++) { g.strokeStyle = rgb(P.ear, 0.7 + r() * 0.5); g.lineWidth = 3; const x = r() * W, y = r() * H, a = r() * TAU; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); g.stroke(); } },
  sunT: () => (g, W, H) => { const r = rng(10); for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const x = (i + 0.5 + (r() - 0.5) * 0.3) * W / 5, y = (j + 0.5) * H / 4 + 8, R = 19; for (let k = 0; k < 6; k++) leaf(g, x, y, k / 6 * TAU + r(), 50, 17, rgb([62, 104, 38], 0.7 + r() * 0.5)); for (let k = 0; k < 16; k++) { g.save(); g.translate(x, y); g.rotate(k / 16 * TAU); g.fillStyle = rgb([248, 186, 24], 0.9 + r() * 0.15); g.beginPath(); g.ellipse(R, 0, R * 0.55, R * 0.18, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = rgb([70, 42, 18]); g.beginPath(); g.arc(x, y, R * 0.66, 0, TAU); g.fill(); } },
  leafT: P => (g, W, H) => { const r = rng(22); for (let j = 0; j < P.n; j++) for (let i = 0; i < P.m; i++) { const x = r() * W, y = (j + 0.5 + (r() + r() - 1) * P.w) * H / P.n; leaf(g, x, y, r() * TAU, P.L * (0.7 + r() * 0.6), P.L * 0.24, rgb(mixc(P.a, P.b, r()), 0.7 + r() * 0.5)); } },
  cabT: () => (g, W, H) => { const r = rng(82); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = (i + 0.5) * W / 4, y = (j + 0.5) * H / 4; for (let L = 3; L > 0; L--) for (let k = 0; k < 8; k++) leaf(g, x, y, k / 8 * TAU + L * 0.4, 16 * L, 6.5 * L, rgb(mixc([188, 212, 156], [86, 128, 88], L / 3), 0.85 + r() * 0.25)); g.fillStyle = rgb([196, 216, 164]); g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); } },
};
// карточка: вдоль x или z, длина L, от y0 до y1
function card(L, y0, y1, x, z, ry = 0, tilt = 0, u0 = 0) { const g = new THREE.PlaneGeometry(L, y1 - y0, 1, 1).translate(0, (y1 - y0) / 2, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L / U4 + u0); if (tilt) g.rotateX(tilt); if (ry) g.rotateY(ry); g.translate(x, y0, z); up(g); return g; }
const up = g => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.25, 0.97, n.getZ(i) * 0.25); return g; };
const flat = (w, d, y, x = 0, z = 0) => up(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z));
const strips = (n, h, o = {}) => { const L = [], r = rng(17 + n); for (let i = 0; i < n; i++) L.push(card(U4, 0, h * (0.92 + r() * 0.16), 0, -2 + (i + 0.5) * U4 / n, (r() - 0.5) * (o.j ?? 0.12), 0, r())); for (let i = 0; i < (o.x || 0); i++) L.push(card(U4, 0, h * (0.9 + r() * 0.15), -2 + (i + 0.5) * U4 / o.x, 0, Math.PI / 2 + (r() - 0.5) * 0.12, 0, r())); return mergeGeometries(L); };

// ---------- виды полей ----------
const GOLD = { lo: [150, 118, 58], hi: [226, 188, 104], ear: [232, 194, 108] }, GREEN = { lo: [72, 104, 40], hi: [126, 164, 66], ear: [150, 184, 88] };
const TUL = [[214, 34, 44], [250, 196, 34], [226, 88, 150], [246, 240, 232], [120, 46, 142], [238, 112, 34]];
const wheat = (P, soil, crop) => ({ sheet: rows(soil, crop, 16, 0.95, 26000), plants: () => [[strips(8, 0.95, { x: 3 }), cardTex(1024, 256, DRAW.wheat(P)), 0.05], [flat(4, 4, 0.72), cardTex(512, 512, DRAW.earT(P)), 0.05]], far: 210 });
const mead = (c, n, q, daisy) => ({ sheet: (g, S) => { const r = rng(3); g.fillStyle = rgb([88, 112, 48]); g.fillRect(0, 0, S, S); specks(g, S, r, 26000, [[96, 124, 52], [74, 98, 40], [120, 140, 64]], 2, 8); for (let i = 0; i < n * 26; i++) { g.fillStyle = rgb(c[i % c.length], 0.85 + r() * 0.25); g.beginPath(); g.arc(r() * S, r() * S, 2.5 + r() * 3.5, 0, TAU); g.fill(); } }, plants: () => [[strips(6, 0.62, { x: 5, j: 0.5 }), cardTex(1024, 256, DRAW.mead({ c, n, q, daisy })), 0.06]], far: 170 });
export const CROPS = {
  wheat: [wheat(GOLD, [128, 98, 58], [[214, 176, 92], [196, 156, 78], [232, 198, 118]]), wheat(GREEN, [92, 78, 46], [[116, 150, 58], [98, 134, 48], [140, 170, 76]])],
  sun: [{ sheet: rows([104, 80, 54], [[74, 112, 40], [88, 126, 46], [240, 184, 34], [246, 196, 48]], 8, 0.85, 15000), plants: () => [[strips(4, 1.95, { j: 0.05 }), cardTex(1024, 512, DRAW.sun()), 0.03], [flat(4, 4, 1.42), cardTex(512, 512, DRAW.sunT()), 0.03]], far: 260 }],
  corn: [{ sheet: rows([98, 76, 50], [[82, 128, 44], [66, 108, 36], [104, 148, 58], [176, 164, 86]], 8, 0.85, 16000), plants: () => [[strips(4, 2.5, { x: 2, j: 0.06 }), cardTex(1024, 512, DRAW.corn()), 0.03], [flat(4, 4, 1.6), cardTex(512, 512, DRAW.leafT({ n: 4, m: 90, w: 0.4, L: 54, a: [62, 110, 36], b: [122, 162, 64] })), 0.03]], far: 280 }],
  lav: [{ sheet: rows([158, 132, 100], [[132, 94, 200], [112, 76, 182], [152, 116, 216], [104, 122, 88]], 6, 0.62, 15000), plants: () => { const L = [], T = []; for (let i = 0; i < 3; i++) { const z = -2 + (i + 0.5) * U4 / 3; L.push(card(U4, 0, 0.72, 0, z + 0.12, 0, 0.42, i * 0.31), card(U4, 0, 0.72, 0, z - 0.12, 0, -0.42, i * 0.47), card(U4, 0, 0.8, 0, z, 0, 0, i * 0.13)); for (let k = 0; k < 5; k++) L.push(card(0.9, 0, 0.7, -1.6 + k * 0.8, z, Math.PI / 2, 0, k * 0.2)); }
    return [[mergeGeometries(L), cardTex(1024, 256, DRAW.lav()), 0.05]]; }, far: 220 }],
  vine: [{ sheet: rows([150, 124, 88], [[84, 122, 46], [102, 140, 58], [70, 104, 38]], 4, 0.42, 13000), plants: () => { const L = [], T = []; for (const z of [-1, 1]) { L.push(card(U4, 0, 1.95, 0, z + 0.16, 0, 0.04), card(U4, 0, 1.95, 0, z - 0.16, 0, -0.04, 0.5)); T.push(flat(4, 0.75, 1.72, 0, z), flat(4, 0.85, 1.3, 0, z)); }
    return [[mergeGeometries(L), cardTex(1024, 512, DRAW.vine()), 0.012, true], [mergeGeometries(T), cardTex(512, 128, DRAW.leafT({ n: 1, m: 260, w: 0.42, L: 30, a: [58, 96, 34], b: [134, 160, 58] })), 0.012]]; }, far: 320 }],
  tulip: [{ sheet: rows([104, 84, 58], TUL.slice(0, 4), 4, 0.86, 17000, { byRow: true }), plants: () => { const out = []; for (let q = 0; q < 2; q++) { const L = [], c = [TUL[q * 2]], c2 = [TUL[q * 2 + 1]]; for (const [cc, zz] of [[c, q ? 1 : -1]]) { for (let i = 0; i < 4; i++) L.push(card(U4, 0, 0.5, 0, zz * 1 - 0.75 + i * 0.5, 0.03 * (i - 1.5), 0, i * 0.27)); out.push([mergeGeometries(L), cardTex(1024, 128, DRAW.tulip({ c: cc })), 0.03]); } } return out; }, far: 170, rowN: 2 }],
  poppy: [mead([[206, 32, 24], [222, 48, 28]], 60, 15), mead([[246, 246, 240]], 80, 14, true), mead([[70, 96, 206], [236, 196, 44], [214, 70, 120], [246, 244, 238]], 90, 11, true)],
  cab: [{ sheet: rows([98, 74, 50], [[126, 162, 112], [148, 180, 130], [104, 140, 96]], 8, 0.72, 12000), plants: () => { const L = []; for (let i = 0; i < 4; i++) { const z = -1.5 + i; L.push(card(U4, 0, 0.36, 0, z), card(U4, 0, 0.36, z, 0, Math.PI / 2)); } return [[mergeGeometries(L), cardTex(1024, 128, DRAW.cab()), 0.004], [flat(4, 4, 0.2), cardTex(512, 512, DRAW.cabT()), 0.004]]; }, far: 130 }],
  rice: [{ sheet: rows([66, 82, 84], [[104, 156, 56], [124, 174, 66]], 16, 0.34, 9000, { base: 0.25 }), wet: true, plants: () => [[strips(8, 0.6, { j: 0.02 }), cardTex(1024, 256, DRAW.rice()), 0.05]], far: 180 }],
  plough: [{ sheet: (g, S) => { const r = rng(13), c = [96, 68, 46]; g.fillStyle = rgb(c); g.fillRect(0, 0, S, S); specks(g, S, r, 26000, [c, [116, 86, 60], [72, 50, 34]], 2, 9); for (let i = 0; i < 16; i++) { const y = i * S / 16, q = g.createLinearGradient(0, y, 0, y + S / 16); q.addColorStop(0, 'rgba(30,16,8,0.62)'); q.addColorStop(0.35, 'rgba(30,16,8,0)'); q.addColorStop(0.65, 'rgba(196,150,110,0.28)'); q.addColorStop(1, 'rgba(30,16,8,0.4)'); g.fillStyle = q; g.fillRect(0, y, S, S / 16); } },
    bump: (g, S) => { const r = rng(14); for (let i = 0; i < 16; i++) { const y = i * S / 16, q = g.createLinearGradient(0, y, 0, y + S / 16); q.addColorStop(0, '#111'); q.addColorStop(0.5, '#ddd'); q.addColorStop(1, '#111'); g.fillStyle = q; g.fillRect(0, y, S, S / 16); } specks(g, S, r, 14000, [[255, 255, 255], [0, 0, 0]], 3, 12, 0.16); } }],
  hay: [{ sheet: (g, S) => { const r = rng(15); g.fillStyle = rgb([196, 168, 100]); g.fillRect(0, 0, S, S); for (let i = 0; i < 4; i++) { g.fillStyle = i & 1 ? 'rgba(232,208,142,0.5)' : 'rgba(150,132,70,0.4)'; g.fillRect(0, i * S / 4, S, S / 4); } for (let i = 0; i < 16000; i++) { g.strokeStyle = rgb([[214, 186, 116], [172, 142, 78], [140, 140, 70]][i % 3], 0.75 + r() * 0.45); g.lineWidth = 1 + r() * 1.5; const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 26, y + (r() - 0.5) * 8); g.stroke(); } }, bales: true }],
  past: [{ sheet: null, fence: 0x7a5a3c }, { sheet: null, fence: 0xeeebe2 }],
  garden: [{ sheet: null, trees: { k: 'oakB', s: 0.36, gap: 7 } }, { sheet: null, trees: { k: 'sakura', s: 0.4, gap: 7 } }],
};
const GRASS = (g, S) => { const r = rng(2); g.fillStyle = rgb([86, 112, 46]); g.fillRect(0, 0, S, S); specks(g, S, r, 34000, [[98, 126, 52], [74, 98, 38], [122, 142, 66], [88, 118, 44]], 2, 9); };
const F = (n, crop, v, vn) => ({ n, c: 'field', field: crop, v, vn, w: [2, 80, 20, 1], d: [2, 80, 15, 1] });
export const FIELDS = {
  a_wheat: F('Пшеница', 'wheat', 2, ['спелая', 'зелёная']), a_sun: F('Подсолнухи', 'sun'), a_corn: F('Кукуруза', 'corn'), a_lav: F('Лаванда', 'lav'), a_vine: F('Виноградник', 'vine'), a_tulip: F('Тюльпаны', 'tulip'),
  a_mead: F('Цветочный луг', 'poppy', 3, ['маки', 'ромашки', 'разные цветы']), a_cab: F('Капуста', 'cab'), a_rice: F('Рисовое поле', 'rice'), a_plough: F('Пашня', 'plough'), a_hay: F('Поле с рулонами', 'hay'),
  a_past: F('Пастбище с забором', 'past', 2, ['тёмный забор', 'белый забор']), a_gard: F('Сад', 'garden', 2, ['яблоневый', 'вишнёвый в цвету']),
};
export const fieldOf = (P, v = 0) => { const L = CROPS[P.field]; return L[(v || 0) % L.length]; };

// ---------- материалы ----------
const sheets = new Map(), plants = new Map();
function sheetMat(C) {
  let m = sheets.get(C); if (m) return m; const map = C.sheet ? sheetTex(C.sheet) : sheetMat.g || (sheetMat.g = sheetTex(GRASS));
  m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: C.wet ? 0.16 : 0.95, metalness: 0, envMapIntensity: C.wet ? 1 : 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  if (C.bump) { m.bumpMap = sheetTex(C.bump, false); m.bumpScale = 6; } sheets.set(C, m); return m;
}
function plantMat(map, wind, far, shadow) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.4 });
  const uF = { value: far }, uW = { value: wind };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uFldT: uT, uFldE: uEye, uFldF: uF, uFldW: uW });
    sh.vertexShader = 'uniform float uFldT, uFldF, uFldW; uniform vec3 uFldE;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 fo = instanceMatrix[3].xyz; float fd = distance(fo, uFldE); transformed.y *= smoothstep(uFldF, uFldF * 0.78, fd);   // к краю видимости растения плавно уходят в землю
        float fh = position.y * position.y, fp = fo.x * 0.11 + fo.z * 0.07 + position.x * 0.35;
        transformed.x += (sin(uFldT * 1.5 + fp) + 0.45 * sin(uFldT * 3.4 + fp * 2.3)) * uFldW * min(fh, 2.5); transformed.z += cos(uFldT * 1.2 + fp) * uFldW * 0.6 * min(fh, 2.5); }
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); nonPerturbedNormal = normal;'); };   // обе стороны листа освещены одинаково
  m.customProgramCacheKey = () => 'field-plant'; return m;
}
const colored = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = q.r; a[i * 3 + 1] = q.g; a[i * 3 + 2] = q.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
let VCM = null; const vcm = () => VCM || (VCM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.4 }));
function baleParts() {
  const t = cardTex(256, 256, (g, S) => { g.fillStyle = rgb([204, 172, 96]); g.fillRect(0, 0, S, S); const r = rng(4); for (let i = 0; i < 90; i++) { g.strokeStyle = rgb([[226, 196, 120], [160, 128, 66]][i & 1], 0.8 + r() * 0.4); g.lineWidth = 1.5; g.beginPath(); g.arc(S / 2, S / 2, i * S / 180 + r() * 3, r() * TAU, r() * TAU + 4); g.stroke(); } for (let i = 0; i < 1400; i++) { g.strokeStyle = rgb([222, 192, 118], 0.7 + r() * 0.5); g.lineWidth = 1; const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 16, y + (r() - 0.5) * 6); g.stroke(); } }); t.wrapT = THREE.RepeatWrapping;
  return [new THREE.CylinderGeometry(0.78, 0.78, 1.25, 28, 1).rotateZ(Math.PI / 2).translate(0, 0.74, 0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, envMapIntensity: 0.35 })];
}
const fencePart = c => { const L = []; const b = (w, h, d, x, y, z) => L.push(colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)); b(0.13, 1.6, 0.13, -2, 0.55, 0); b(0.1, 1.5, 0.1, 0, 0.5, 0); for (const y of [0.35, 0.75, 1.13]) b(4.02, 0.13, 0.04, 0, y, 0.06); return [mergeGeometries(L), vcm()]; };
// чем засажено: [{ g, m, far, shadow }]
function kinds(C) {
  let L = plants.get(C); if (L) return L; L = [];
  if (C.plants) for (const [g, t, w, sh] of C.plants()) L.push({ g, m: plantMat(t, w, C.far), far: C.far, shadow: !!sh });
  plants.set(C, L); return L;
}
let BALE = null; const bale = () => BALE || (BALE = { parts: baleParts(), far: 1600 });
const FEN = new Map(), fence = c => { let f = FEN.get(c); if (!f) FEN.set(c, f = { parts: fencePart(c), far: 900 }); return f; };
// образец поля для картинки в палитре: 12 × 12 м
export function fieldSample(P, v) {
  const C = fieldOf(P, v), out = [], S = 12, sg = new THREE.BoxGeometry(S, 0.3, S).translate(0, -0.15, 0), p = sg.attributes.position, uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8); out.push([colored(sg, 0xffffff), sheetMat(C)]);
  for (const k of kinds(C)) { const L = []; for (const x of [-4, 0, 4]) for (const z of [-4, 0, 4]) L.push(k.g.clone().translate(x, 0, z)); out.push([mergeGeometries(L), k.m]); }
  if (C.bales) { const [g, m] = bale().parts; out.push([mergeGeometries([g.clone().translate(-3, 0, 2), g.clone().rotateY(1).translate(3, 0, -1), g.clone().rotateY(2.2).translate(-1, 0, -4)]), m]); }
  if (C.fence) { const [g, m] = fence(C.fence).parts, L = []; for (const a of [0, 1, 2, 3]) for (const x of [-4, 0, 4]) L.push(g.clone().translate(x, 0, -S / 2 + 0.1).rotateY(a * Math.PI / 2)); out.push([mergeGeometries(L), m]); }
  return out;
}

// ---------- слой полей ----------
const M = new THREE.Matrix4(), CC = new THREE.Color();
export class FieldLayer {
  constructor(ed, dims, blocks) { this.ed = ed; this.dims = dims; this.blocks = blocks; this.group = new THREE.Group(); this.F = new Map(); this.im = new Map(); this.eye = new THREE.Vector3(1e9, 0, 0); this.dirty = false; this.stamp = new Map(); this.tT = 0; }
  mark(id) { this.stamp.set(id, (this.stamp.get(id) || 0) + 1); this.dirty = true; }
  // собрать заново то, что поменялось; list — все объекты карты
  flush(list, force) {
    const now = performance.now(); if (!this.dirty || (!force && now - this.tT < 90)) return; this.dirty = false; this.tT = now;
    const L = [], B = []; for (const o of list.values()) if (this.blocks(o) === 2) L.push(o); else if (this.blocks(o) === 1) B.push(o);
    const live = new Set(); let ch = false;
    for (const o of L) { live.add(o.i); const [hw, hd] = this.dims(o), R = Math.hypot(hw, hd), near = []; for (const b of B) { const [bw, bd] = this.dims(b), q = Math.hypot(bw, bd); if (Math.abs(b.x - o.x) < R + q && Math.abs(b.z - o.z) < R + q) near.push([b, bw + 1.2, bd + 1.2]); }
      const sig = [o.k, o.x.toFixed(2), o.z.toFixed(2), o.r.toFixed(3), o.w, o.d, o.v || 0, this.stamp.get(o.i) || 0, ...near.map(([b, w, d]) => `${b.x.toFixed(1)},${b.z.toFixed(1)},${b.r.toFixed(2)},${w.toFixed(1)},${d.toFixed(1)}`)].join('|');
      const f = this.F.get(o.i); if (f && f.sig === sig) continue; if (f) this.drop(f); this.F.set(o.i, this.make(o, hw, hd, near, sig)); ch = true; }
    for (const [i, f] of this.F) if (!live.has(i)) { this.drop(f); this.F.delete(i); this.stamp.delete(i); ch = true; }
    if (ch) this.eye.x = 1e9;
  }
  reset() { for (const f of this.F.values()) this.drop(f); this.F.clear(); this.dirty = true; }
  drop(f) { if (f.trees.length) this.ed.objs.treesDirty = true; if (f.mesh) { this.group.remove(f.mesh); f.mesh.geometry.dispose(); } }
  make(o, hw, hd, near, sig) {
    const T = this.ed.ter, P = this.ed.fieldProp(o.k), C = fieldOf(P, o.v), c = Math.cos(o.r), s = Math.sin(o.r), R = Math.hypot(hw, hd) + 30, X = (a, b) => o.x + a * c + b * s, Z = (a, b) => o.z - a * s + b * c;
    // дороги, что проходят рядом
    const road = T.corr.filter(q => !q.tc && !q.br && (q.c ? Math.abs(q.x - o.x) < R + q.r && Math.abs(q.z - o.z) < R + q.r : Math.max(q.x0, q.x1) + q.w > o.x - R && Math.min(q.x0, q.x1) - q.w < o.x + R && Math.max(q.z0, q.z1) + q.w > o.z - R && Math.min(q.z0, q.z1) - q.w < o.z + R));
    const busy = (x, z, pad) => {
      for (const q of road) { if (q.c) { if ((x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + pad) ** 2) return true; continue; } const dx = q.x1 - q.x0, dz = q.z1 - q.z0, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q.x0) * dx + (z - q.z0) * dz) / l2)); if ((x - q.x0 - dx * t) ** 2 + (z - q.z0 - dz * t) ** 2 < (q.w + pad) ** 2) return true; }
      for (const [b, w, d] of near) { const dx = x - b.x, dz = z - b.z, cc = Math.cos(b.r), ss = Math.sin(b.r); if (Math.abs(dx * cc - dz * ss) < w + pad && Math.abs(dx * ss + dz * cc) < d + pad) return true; }
      return Math.abs(x) > 1020 || Math.abs(z) > 1020; };
    // полотно: сетка 2 м; под дорогой, домом и водой уходит вниз
    const nx = Math.round(hw), nz = Math.round(hd), W = nx + 1, n = W * (nz + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), ix = [];
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
      const a = -hw + i * 2, b = -hd + j * 2, x = X(a, b), z = Z(a, b), h = T.h(x, z), off = h < 0.12 || busy(x, z, 0.5), e = 1.2, gx = (T.h(x + e, z) - T.h(x - e, z)) / (2 * e), gz = (T.h(x, z + e) - T.h(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz);
      pos[k * 3] = x - o.x; pos[k * 3 + 1] = h - o.y + (off ? -0.6 : i === 0 || j === 0 || i === nx || j === nz ? -0.12 : 0.13); pos[k * 3 + 2] = z - o.z; nor[k * 3] = -gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -gz / l; uv[k * 2] = a / 8; uv[k * 2 + 1] = b / 8;
      const q = 0.9 + 0.1 * Math.sin(x * 0.041 + 1.7 * Math.sin(z * 0.023)) + 0.06 * Math.sin(z * 0.11 + x * 0.07); col[k * 3] = q; col[k * 3 + 1] = q; col[k * 3 + 2] = q * 0.98;
      if (i < nx && j < nz) ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(ix, 1) : ix); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, sheetMat(C)); mesh.position.set(o.x, o.y, o.z); mesh.receiveShadow = true; this.group.add(mesh);
    // участки растений: матрица со сдвигом по уклону — ряды идут по земле, стебли стоят прямо
    const f = { o, sig, mesh, C, R, parts: [], trees: [] }, at = (a, b, ry, L, k = 1) => { const x = X(a, b), z = Z(a, b), h = T.h(x, z), A = o.r + ry, ca = Math.cos(A), sa = Math.sin(A), e = 2, hx = (T.h(x + ca * e, z - sa * e) - T.h(x - ca * e, z + sa * e)) / (2 * e), hz = (T.h(x + sa * e, z + ca * e) - T.h(x - sa * e, z - ca * e)) / (2 * e); L.push(ca, hx, -sa, 0, 0, k, 0, 0, sa, hz, ca, 0, x, h + 0.05, z, 1); };
    const free = (a, b, r, pad) => { for (const [i, j] of [[0, 0], [-r, -r], [r, -r], [r, r], [-r, r], [0, r], [0, -r], [r, 0], [-r, 0]]) { const x = X(a + i, b + j), z = Z(a + i, b + j); if (T.h(x, z) < 0.15 || busy(x, z, pad)) return false; } return true; };
    if (C.plants) { const L = []; for (let b = -hd + 2; b < hd; b += 4) for (let a = -hw + 2; a < hw; a += 4) if (free(a, b, 1.9, 0.3)) at(a, b, 0, L, 0.92 + 0.16 * Math.abs(Math.sin(a * 12.9 + b * 78.2))); for (const k of kinds(C)) f.parts.push([k, L]); }
    if (C.bales) { const L = [], r = rng((o.i * 7919) % 99991 + 1); for (let b = -hd + 8; b < hd - 3; b += 16) for (let a = -hw + 8; a < hw - 3; a += 18) { const x = a + (r() - 0.5) * 8, z = b + (r() - 0.5) * 6; if (free(x, z, 1.2, 0.5)) at(x, z, r() * 3.1, L); } f.parts.push([bale(), L]); }
    if (C.fence) { const L = []; for (const [n, d, ry] of [[hw / 2, -hd, 0], [hw / 2, hd, Math.PI], [hd / 2, -hw, Math.PI / 2], [hd / 2, hw, -Math.PI / 2]]) for (let i = 0; i < n; i++) { const t = -n * 2 + 2 + i * 4, [a, b] = Math.abs(ry) === Math.PI / 2 ? [d, t] : [t, d]; if (free(a, b, 0.2, 0.6)) at(a, b, ry, L); } f.parts.push([fence(C.fence), L]); }
    if (C.trees) { const G = C.trees.gap, r = rng((o.i * 104729) % 99991 + 1), na = Math.max(1, Math.floor(hw * 2 / G)), nb = Math.max(1, Math.floor(hd * 2 / G)); for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const a = (i - (na - 1) / 2) * G, b = (j - (nb - 1) / 2) * G; if (!free(a, b, 1.5, 0.8)) continue; const x = X(a, b), z = Z(a, b); f.trees.push({ kind: C.trees.k, x, y: T.h(x, z), z, r: r() * TAU, sc: C.trees.s * (0.88 + r() * 0.24) }); } this.ed.objs.treesDirty = true; }
    return f;
  }
  trees() { const L = []; for (const f of this.F.values()) L.push(...f.trees); return L; }
  // ближние участки вокруг глаза
  refresh(ex, ey, ez, t) {
    uT.value = t; uEye.value.set(ex, ey, ez); if (Math.hypot(ex - this.eye.x, ey - this.eye.y, ez - this.eye.z) < 5) return; this.eye.set(ex, ey, ez);
    const by = new Map();
    for (const f of this.F.values()) for (const [k, L] of f.parts) { if (!L.length || Math.hypot(f.o.x - ex, f.o.y - ey, f.o.z - ez) - f.R > k.far) continue; let q = by.get(k); if (!q) by.set(k, q = []); const R2 = k.far * k.far; for (let i = 0; i < L.length; i += 16) if ((L[i + 12] - ex) ** 2 + (L[i + 13] - ey) ** 2 + (L[i + 14] - ez) ** 2 < R2) q.push(L, i); }
    for (const [k, S] of this.im) if (!by.has(k)) { S.im.count = 0; S.im.visible = false; }
    for (const [k, q] of by) { const n = q.length / 2; let S = this.im.get(k); if (!S || S.cap < n) { if (S) { this.group.remove(S.im); S.im.dispose(); } const cap = Math.max(64, 2 ** Math.ceil(Math.log2(n))), im = new THREE.InstancedMesh(k.parts ? k.parts[0] : k.g, k.parts ? k.parts[1] : k.m, cap); im.castShadow = !!k.parts || k.shadow; im.receiveShadow = true; im.frustumCulled = false; im.setColorAt(0, CC.setRGB(1, 1, 1)); this.group.add(im); this.im.set(k, S = { im, cap }); }
      const A = S.im.instanceMatrix.array, K = S.im.instanceColor.array; for (let i = 0; i < n; i++) { const L = q[i * 2], j = q[i * 2 + 1]; for (let e = 0; e < 16; e++) A[i * 16 + e] = L[j + e]; const x = L[j + 12], z = L[j + 14], v = 0.92 + 0.1 * Math.sin(x * 0.041 + 1.7 * Math.sin(z * 0.023)) + 0.05 * Math.sin(x * 1.7 + z * 2.3); K[i * 3] = v; K[i * 3 + 1] = v; K[i * 3 + 2] = v * 0.98; }
      S.im.count = n; S.im.visible = true; S.im.instanceMatrix.needsUpdate = true; S.im.instanceColor.needsUpdate = true; }
  }
}
