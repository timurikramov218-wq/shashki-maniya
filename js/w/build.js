// Постройки Сольмары. Город Порто-Сольмара: сплошные фасады вдоль улиц и набережной (магазины и кафе в первых
// этажах, жилые этажи со ставнями и балконами, карнизы, террасы на крышах), дворы, несколько высоток в центре,
// собор на площади у моря, крепость на холме над портом, фонари. Деревни: дома под черепицей вдоль улиц, церковь
// с колокольней, хутора у просёлков. Фасады — свои процедурные текстуры (цвет, рельеф, маска): стены и ставни
// красятся по дому, ночью горит часть окон (у каждого дома — своя). Всё сливается в крупные сетки по участкам:
// коробки домов видны издалека, балконы, маркизы, фонари и мелочи на крышах — только вблизи.
import * as THREE from 'three';
import { HALF, SEA_Y, CITY, TOWNS, FEST, RING, NV, CELL, ss, clamp, rng, coastD } from './map.js';
import { gH, villageW, forestW } from './terrain.js';
import { gkey } from './net.js';
import { TEX, PHOTO, normalFrom } from '../textures.js';
import { fogHook } from '../sky.js';
import { NOISE, real } from '../me/real.js';
import { NIGHT } from '../road.js';

const PX = 80, BAY = 3.2, FH = 3.2, GH = 4.4;
// раскладки фасадов: ряды снизу вверх по 4 пролёта. Жилые: w — окно со ставнями, d — дверь на балкон,
// c — ставни закрыты, h — одна закрыта. Первые этажи: s — витрина, e — парадная, g — гаражные жалюзи, r — кафе.
// Деревня: m — окошко с решёткой, D — входная дверь (второй ряд — как у жилых)
const LAY = [['w', 'd', 'd', 'w'], ['c', 'w', 'w', 'h'], ['d', 'w', 'c', 'd'], ['w', 'h', 'w', 'w']];
const GLAY = [['s', 'e', 's', 'g'], ['s', 's', 'r', 'e']];
const VLAY = [['m', 'D', 'w', 'm'], ['w', 'd', 'w', 'c']];

// ---------- цвета (sRGB) ----------
const P_CITY = [0xe9dcc0, 0xe4cfa6, 0xefe4cc, 0xdcbf94, 0xe8d3b2, 0xf0e3c6, 0xd9c3a0, 0xe3c9a5, 0xead7bd, 0xdcc9ad, 0xe5bfa0, 0xd7b08c, 0xf2d9b8, 0xe0c2a2];
const P_PASTEL = [0xf0c75e, 0xec9e62, 0xe9a8a0, 0x97c6b8, 0xd47f5d, 0xf3dba6, 0xdf8a72, 0xbcd3d8, 0xf2b880, 0xe6d08a, 0xd9a7b8, 0xf6e7c4];
const P_VIL = [0xe7d6b2, 0xddc392, 0xefe2c4, 0xd8b37f, 0xeadbbd, 0xd2aa78, 0xe9cba0, 0xe0d0b4, 0xcfb390, 0xf1e6d0];
const P_FARM = [0xdcbc8a, 0xd8a774, 0xe2c79e, 0xcfa27a, 0xe6d2ae, 0xc9a684];
const P_ROOF = [0xff8a5c, 0xf47d52, 0xff9566, 0xe8754e, 0xf89a70, 0xe0805a, 0xf0a07c];
const P_SHUT = [0x3f6b46, 0x557f50, 0x2f5038, 0x3d6180, 0x3c7a78, 0x6b4a34, 0x6f8070, 0x8a5a3a, 0x7d9a8a, 0x4a5f3a];
const P_AWN = [0x2f5d3a, 0x7a2630, 0x22395a, 0xd9cdb0, 0xb5542c, 0x3c6f73, 0x8c6d2a];
const P_STONE = [0xfff4e0, 0xf6e7c8, 0xeee2cc, 0xfbe8d0];
const _c = new THREE.Color();
const lin = (hex, k = 1) => { _c.set(hex); return [Math.round(clamp(_c.r * k, 0, 1) * 255), Math.round(clamp(_c.g * k, 0, 1) * 255), Math.round(clamp(_c.b * k, 0, 1) * 255)]; };
const C = { corn: lin(0xf1eadb), stone: lin(0xa39b8d), slab: lin(0xe5dccb), flat: lin(0xb9b0a2), pole: lin(0x26292a), dark: lin(0x1b1e22), wood: lin(0x4d3322), white: lin(0xf4f2ec), tank: lin(0xd8d6d0), metal: lin(0x8c9196), soffit: lin(0xe9e2d4), tower: lin(0xffffff) };

// ---------- текстуры фасадов: три холста (цвет, высота → нормали, маска) ----------
// маска: R — стекло (яркость ночного света), G — стена (красится цветом дома), B — ставни, двери, вывески (цвет ставен)
function painter(w, h, seed) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const Cc = mk(), Hc = mk(), Mc = mk();
  const c = Cc.getContext('2d', { willReadFrequently: true }), hc = Hc.getContext('2d', { willReadFrequently: true }), m = Mc.getContext('2d');
  const g = (v) => `rgb(${v},${v},${v})`, mk3 = (k) => `rgb(${k[0]},${k[1]},${k[2]})`;
  return { Cc, Hc, Mc, c, hc, m, w, h, r: rng(seed),
    rect(x, y, rw, rh, col, ht, msk) {
      if (col) { c.fillStyle = col; c.fillRect(x, y, rw, rh); }
      if (ht !== undefined && ht !== null) { hc.fillStyle = g(ht); hc.fillRect(x, y, rw, rh); }
      if (msk) { m.fillStyle = mk3(msk); m.fillRect(x, y, rw, rh); }
    },
    poly(pts, col, ht, msk) {
      for (const [ctx, st] of [[c, col], [hc, ht !== undefined && ht !== null ? g(ht) : null], [m, msk ? mk3(msk) : null]]) {
        if (!st) continue; ctx.fillStyle = st; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); }
    },
  };
}
function grain(ctx, w, h, amp, r, y0 = 0, hh = h) {
  const img = ctx.getImageData(0, y0, w, hh), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, y0);
}
// штукатурка: основа, крупные пятна выцветания, мелкая шероховатость (в рельефе)
function stucco(P, base) {
  const { c, hc, m, r, w, h } = P;
  c.fillStyle = base; c.fillRect(0, 0, w, h); hc.fillStyle = '#808080'; hc.fillRect(0, 0, w, h); m.fillStyle = 'rgb(0,255,0)'; m.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 9000; i++) {
    const x = r() * w, y = r() * h, rad = 20 + r() * 110, dark = r() < 0.55, rgb = dark ? '105,95,80' : '255,253,246', a = dark ? 0.06 + r() * 0.05 : 0.05 + r() * 0.05;
    const gr = c.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  grain(hc, w, h, 5, r);
}
// подтёк под подоконником
function streak(P, x, y, w, len, a = 0.14) { const gr = P.c.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(70,62,50,${a})`); gr.addColorStop(1, 'rgba(70,62,50,0)'); P.c.fillStyle = gr; P.c.fillRect(x, y, w, len); }
// стекло: отражение неба (вверху светлее); маска — сила ночного света (к верху ярче)
function glassRect(P, x, y, w, h, top = 255, bot = 150) {
  const { c, m, hc } = P;
  const gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#8797a5'); gr.addColorStop(0.38, '#47525e'); gr.addColorStop(1, '#2a3037'); c.fillStyle = gr; c.fillRect(x, y, w, h);
  hc.fillStyle = 'rgb(30,30,30)'; hc.fillRect(x, y, w, h);
  const gm = m.createLinearGradient(0, y, 0, y + h); gm.addColorStop(0, `rgb(${top},0,0)`); gm.addColorStop(1, `rgb(${bot},0,0)`); m.fillStyle = gm; m.fillRect(x, y, w, h);
}
// ставня-жалюзи (красится цветом ставен)
function shutter(P, x, y, w, h) {
  const { c, hc } = P; x = Math.round(x); w = Math.round(w);
  P.rect(x, y, w, h, '#dedede', 152, [0, 0, 255]);
  for (let yy = y + 6; yy < y + h - 5; yy += 6) { c.fillStyle = 'rgba(0,0,0,0.24)'; c.fillRect(x + 4, yy, w - 8, 2); hc.fillStyle = 'rgb(112,112,112)'; hc.fillRect(x + 4, yy, w - 8, 2); }
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x, y, w, 2); c.fillRect(x, y + h - 2, w, 2); c.fillRect(x, y, 2, h); c.fillRect(x + w - 2, y, 2, h);
  hc.fillStyle = 'rgb(170,170,170)'; hc.fillRect(x, y, w, 4); hc.fillRect(x, y + h - 4, w, 4); hc.fillRect(x, y, 4, h); hc.fillRect(x + w - 4, y, 4, h);
}
// окно или дверь на балкон: обрамление, сандрик, подоконник, стекло с переплётом, ставни
function windowAt(P, xc, top, ow, oh, t, o = {}) {
  const x = Math.round(xc - ow / 2), y = Math.round(top), { c, r } = P, door = t === 'd';
  P.rect(x - 9, y - 9, ow + 18, oh + 9, '#ebe5d8', 172, [0, 0, 0]);
  if (o.hood !== false) { P.rect(x - 16, y - 23, ow + 32, 13, '#f1ebdf', 206, [0, 0, 0]); c.fillStyle = 'rgba(55,45,35,0.3)'; c.fillRect(x - 14, y - 10, ow + 28, 3); }
  if (!door) { P.rect(x - 9, y + oh, ow + 18, 8, '#e7e0d1', 214, [0, 0, 0]); streak(P, x - 4, y + oh + 8, ow + 8, 12, 0.3); if (r() < 0.7) streak(P, x + r() * ow * 0.7, y + oh + 8, 6 + r() * 22, 40 + r() * 90); }
  glassRect(P, x, y, ow, oh);
  if (r() < 0.45) {   // занавески: днём светлая ткань, ночью свет сквозь них тусклее
    const cw = Math.round(ow * (0.22 + r() * 0.2)), cc = `rgba(${235 - r() * 25 | 0},${225 - r() * 30 | 0},${205 - r() * 40 | 0},0.6)`;
    for (const cx of [x, x + ow - cw]) { c.fillStyle = cc; c.fillRect(cx, y + 3, cw, oh - 6); P.m.fillStyle = 'rgb(120,0,0)'; P.m.fillRect(cx, y + 3, cw, oh - 6); }
  }
  const fr = '#ebe8e1';   // белые рамы
  P.rect(x, y, ow, 4, fr, 82, [0, 0, 0]); P.rect(x, y + oh - 4, ow, 4, fr, 82, [0, 0, 0]); P.rect(x, y, 4, oh, fr, 82, [0, 0, 0]); P.rect(x + ow - 4, y, 4, oh, fr, 82, [0, 0, 0]);
  P.rect(Math.round(x + ow / 2 - 2), y, 4, oh, fr, 82, [0, 0, 0]); P.rect(x, Math.round(y + oh * (door ? 0.2 : 0.3)), ow, 3, fr, 82, [0, 0, 0]);
  if (door) P.rect(x + 4, Math.round(y + oh * 0.72), ow - 8, Math.round(oh * 0.28) - 4, '#dcd6c9', 96, [0, 0, 0]);
  // тень от перемычки и откоса
  const gs = c.createLinearGradient(0, y, 0, y + 28); gs.addColorStop(0, 'rgba(20,18,15,0.55)'); gs.addColorStop(1, 'rgba(20,18,15,0)'); c.fillStyle = gs; c.fillRect(x, y, ow, 28);
  c.fillStyle = 'rgba(20,18,15,0.22)'; c.fillRect(x, y, 6, oh);
  const sw = ow / 2;
  if (t === 'c') { shutter(P, x, y, sw, oh); shutter(P, x + sw, y, sw, oh); }
  else if (t === 'h') { shutter(P, x, y, sw, oh); shutter(P, x + ow + 3, y, sw, oh); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + ow + 3 + sw, y + 2, 3, oh); }
  else if (o.shut !== false) { shutter(P, x - sw - 3, y, sw, oh); shutter(P, x + ow + 3, y, sw, oh); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + ow + 3 + sw, y + 2, 3, oh); }
}
// рельеф: нормали и в альфе — сама высота (по ней фасад становится объёмным)
function relief(src, k) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 4), L = (x, y) => d[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (L(x + 1, y) - L(x - 1, y)) * k, b = (L(x, y + 1) - L(x, y - 1)) * k, l = Math.hypot(a, b, 1), i = ((h - 1 - y) * w + x) * 4; o[i] = (-a / l * 0.5 + 0.5) * 255; o[i + 1] = (b / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = d[(y * w + x) * 4]; }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function finish(P, rows, aniso, ns = 2.4) {
  grain(P.c, P.w, P.h, 7, P.r);
  const t = (cv, srgb) => { const x = new THREE.CanvasTexture(cv); x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = aniso; x.minFilter = THREE.LinearMipmapLinearFilter; return x; };
  return { map: t(P.Cc, true), nrm: Object.assign(relief(P.Hc, ns), { anisotropy: aniso }), mask: t(P.Mc, false), rows };
}
// жилые этажи: 4 × 4 пролёта по 3,2 м
function resTex(aniso) {
  const B = BAY * PX, F = FH * PX, P = painter(4 * B, 4 * F, 11);
  stucco(P, '#ece7de');
  for (let ri = 0; ri < 4; ri++) {
    const yb = (4 - ri) * F;
    P.rect(0, yb - 14, P.w, 14, '#eee8dc', 180, [0, 0, 0]); P.c.fillStyle = 'rgba(50,40,30,0.16)'; P.c.fillRect(0, yb, P.w, 3);
    for (let bi = 0; bi < 4; bi++) { const t = LAY[ri][bi], d = t === 'd'; windowAt(P, bi * B + B / 2, yb - 204, 92, d ? 190 : 128, t); }
  }
  return finish(P, 4, aniso);
}
const SIGNS = ['КАФЕ', 'ПЕКАРНЯ', 'ЦВЕТЫ', 'КНИГИ', 'АПТЕКА', 'ОДЕЖДА', 'КОФЕ', 'ПРОДУКТЫ'];
// первые этажи: 2 ряда по 4,4 м — руст, цоколь, витрины с вывесками, парадные, гаражи, кафе
function gndTex(aniso) {
  const B = BAY * PX, R = GH * PX, P = painter(4 * B, 2 * R, 23), { c, hc } = P;
  stucco(P, '#e6e0d5');
  for (let ri = 0; ri < 2; ri++) {
    const yb = (2 - ri) * R, y0 = yb - R;
    for (let yy = yb - 28 - 31; yy > y0 + 26; yy -= 31) { c.fillStyle = 'rgba(60,50,40,0.3)'; c.fillRect(0, yy, P.w, 3); hc.fillStyle = 'rgb(70,70,70)'; hc.fillRect(0, yy, P.w, 3); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(0, yy + 3, P.w, 1); }
    P.rect(0, yb - 28, P.w, 28, '#aaa496', 168, [0, 0, 0]);
    P.rect(0, y0, P.w, 18, '#eee8dc', 196, [0, 0, 0]); c.fillStyle = 'rgba(50,40,30,0.25)'; c.fillRect(0, y0 + 18, P.w, 3);
    for (let bi = 0; bi < 4; bi++) {
      const t = GLAY[ri][bi], xc = bi * B + B / 2;
      if (t === 's' || t === 'r') {
        const w = 212, x = Math.round(xc - w / 2), yt = yb - 262, h = 226;
        P.rect(x - 12, yt - 12, w + 24, h + 12, '#e9e3d6', 178, [0, 0, 0]);
        glassRect(P, x, yt, w, h, 245, 200);
        // интерьер: полки с товарами или столики кафе
        for (let k = 0; k < 3; k++) { const yy = yt + 62 + k * 52; c.fillStyle = 'rgba(15,15,15,0.5)'; c.fillRect(x + 6, yy, w - 12, 4); P.m.fillStyle = 'rgb(150,0,0)'; P.m.fillRect(x + 6, yy, w - 12, 4);
          if (t === 's') for (let j = 0; j < 8; j++) { if (P.r() < 0.3) continue; const bx = x + 10 + j * 25, bh = 10 + P.r() * 30; c.fillStyle = `hsla(${P.r() * 360 | 0},45%,48%,0.6)`; c.fillRect(bx, yy - bh, 16, bh); P.m.fillStyle = 'rgb(190,0,0)'; P.m.fillRect(bx, yy - bh, 16, bh); } }
        if (t === 'r') for (let j = 0; j < 4; j++) { const tx = x + 26 + j * 50; P.rect(tx, yb - 110, 34, 6, '#2a2420', null, null); P.rect(tx + 15, yb - 104, 4, 66, '#2a2420', null, null); }
        for (const fx of [x, x + w - 6, Math.round(x + w * 0.36), Math.round(x + w * 0.64)]) P.rect(fx, yt, 6, h, '#3a3d40', 92, [0, 0, 0]);
        P.rect(x, yt, w, 6, '#3a3d40', 92, [0, 0, 0]); P.rect(x, yt + h - 6, w, 6, '#3a3d40', 92, [0, 0, 0]); P.rect(x, yt + 58, w, 4, '#3a3d40', 92, [0, 0, 0]);
        // вывеска: фон цвета ставен, буквы ночью светятся
        const sy = yb - 318; P.rect(x - 4, sy, w + 8, 44, '#d6d6d6', 164, [0, 0, 255]);
        const word = SIGNS[P.sg = ((P.sg ?? -1) + 1) % SIGNS.length]; for (const [g, col] of [[c, '#f7f0e2'], [P.m, 'rgb(105,0,0)'], [hc, 'rgb(178,178,178)']]) { g.fillStyle = col; g.font = '700 27px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, x + w / 2, sy + 23, w - 24); }
      } else if (t === 'e') {
        const w = 132, h = 300, x = Math.round(xc - w / 2), y = yb - 28 - h;
        P.rect(x - 18, y - 18, w + 36, h + 18, '#e8e1d3', 182, [0, 0, 0]); P.rect(Math.round(xc - 13), y - 26, 26, 36, '#f2ece0', 208, [0, 0, 0]);
        glassRect(P, x, y, w, 70, 255, 210);
        P.rect(x, y + 70, w, 6, '#3b3027', 110, [0, 0, 0]); for (const fx of [x + w / 4, x + w / 2, x + 3 * w / 4]) P.rect(Math.round(fx - 2), y, 4, 70, '#3b3027', 110, [0, 0, 0]);
        P.rect(x, y + 76, w, h - 76, '#5b3b26', 120, [0, 0, 0]);
        for (const lx of [x + 8, x + w / 2 + 4]) for (const [py, ph] of [[y + 92, 88], [y + 196, 88]]) { P.rect(Math.round(lx), py, Math.round(w / 2 - 12), ph, '#694631', 142, null); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(Math.round(lx), py + ph - 3, Math.round(w / 2 - 12), 3); }
        P.rect(Math.round(xc - 2), y + 76, 4, h - 76, '#2e2118', 96, null);
        const gs = c.createLinearGradient(0, y, 0, y + 30); gs.addColorStop(0, 'rgba(20,18,15,0.5)'); gs.addColorStop(1, 'rgba(20,18,15,0)'); c.fillStyle = gs; c.fillRect(x, y, w, 30);
      } else {   // гаражные жалюзи
        const w = 200, h = 238, x = Math.round(xc - w / 2), y = yb - 28 - h;
        P.rect(x - 10, y - 10, w + 20, h + 10, '#e5ded0', 176, [0, 0, 0]);
        P.rect(x, y, w, h, '#8f9295', 124, [0, 0, 0]);
        for (let yy = y + 4; yy < y + h; yy += 9) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x, yy, w, 2); hc.fillStyle = 'rgb(100,100,100)'; hc.fillRect(x, yy, w, 2); }
        P.rect(x, y, w, 16, '#6f7275', 150, null); streak(P, x + 20, y + 16, 60, 120, 0.08);
      }
    }
  }
  return finish(P, 2, aniso);
}
// деревенский дом: ряд первого этажа, ряд второго, ряд гладкой стены (фронтоны, ограды); сколы штукатурки до кирпича рисует шейдер
function vilTex(aniso) {
  const B = BAY * PX, F = FH * PX, P = painter(4 * B, 3 * F, 37), { c, r } = P;
  stucco(P, '#ebe5da');
  for (let ri = 0; ri < 2; ri++) {
    const yb = (3 - ri) * F;
    if (ri === 0) P.rect(0, yb - 22, P.w, 22, '#b2a99a', 160, [0, 0, 0]);
    else { P.rect(0, yb - 12, P.w, 12, '#ece6da', 176, [0, 0, 0]); }
    for (let bi = 0; bi < 4; bi++) {
      const t = VLAY[ri][bi], xc = bi * B + B / 2;
      if (t === 'm') {   // окошко с решёткой
        const ow = 72, oh = 86, x = Math.round(xc - ow / 2), y = yb - 104 - oh;
        windowAt(P, xc, y, ow, oh, 'w', { shut: false, hood: false });
        for (let xx = x + 6; xx < x + ow - 3; xx += 11) P.rect(xx, y - 4, 3, oh + 8, '#25272a', 178, [0, 0, 0]);
        for (const yy of [y + oh * 0.3, y + oh * 0.7]) P.rect(x - 3, Math.round(yy), ow + 6, 3, '#25272a', 178, [0, 0, 0]);
      } else if (t === 'D') {   // дверь: крашеная (цвет ставен), каменный портал, фрамуга
        const w = 100, h = 190, x = Math.round(xc - w / 2), y = yb - 22 - h;
        P.rect(x - 13, y - 13, w + 26, h + 13, '#e4dccb', 178, [0, 0, 0]);
        glassRect(P, x, y, w, 34, 255, 220); P.rect(x, y + 34, w, 4, '#e8e4dc', 100, [0, 0, 0]);
        P.rect(x, y + 38, w, h - 38, '#d4d4d4', 118, [0, 0, 255]);
        for (const lx of [x + 7, x + w / 2 + 3]) for (const [py, ph] of [[y + 50, 56], [y + 118, 56]]) { P.rect(Math.round(lx), py, Math.round(w / 2 - 10), ph, null, 140, null); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(Math.round(lx), py + ph - 2, Math.round(w / 2 - 10), 2); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(Math.round(lx), py, Math.round(w / 2 - 10), 2); }
        P.rect(Math.round(xc - 1), y + 38, 2, h - 38, '#555', 100, null);
        const gs = c.createLinearGradient(0, y, 0, y + 24); gs.addColorStop(0, 'rgba(20,18,15,0.45)'); gs.addColorStop(1, 'rgba(20,18,15,0)'); c.fillStyle = gs; c.fillRect(x, y, w, 24);
      } else if (ri === 0) windowAt(P, xc, yb - 84 - 112, 84, 112, t);
      else if (t === 'd') {   // французское окно с кованой решёткой «Джульетта»
        const ow = 84, oh = 174, x = Math.round(xc - ow / 2);
        windowAt(P, xc, yb - 12 - oh, ow, oh, 'd');
        P.rect(x - 12, yb - 14, ow + 24, 10, '#e6dfd0', 216, [0, 0, 0]);
        const top = yb - 92; P.rect(x - 8, top, ow + 16, 4, '#202224', 196, [0, 0, 0]); P.rect(x - 8, yb - 20, ow + 16, 4, '#202224', 196, [0, 0, 0]);
        for (let xx = x - 6; xx < x + ow + 8; xx += 9) P.rect(xx, top, 2, 74, '#202224', 190, [0, 0, 0]);
      } else windowAt(P, xc, yb - 72 - 116, 84, 116, t);
    }
  }
  return finish(P, 3, aniso);
}
// тёсаный камень (собор, церкви, крепость): ряды по 0,4 м, бесшовно по горизонтали
function stoneTex(aniso) {
  const P = painter(512, 512, 51), { c, hc, m, r } = P;
  c.fillStyle = '#cfc6b3'; c.fillRect(0, 0, 512, 512); hc.fillStyle = 'rgb(84,84,84)'; hc.fillRect(0, 0, 512, 512); m.fillStyle = 'rgb(0,255,0)'; m.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const ws = []; let s = 0; while (s < 512) { const bw = Math.round(46 + r() * 46); ws.push(bw); s += bw; } ws[ws.length - 1] -= s - 512;
    let x = Math.round(r() * 60);
    for (const bw of ws) { const v = 0.88 + r() * 0.2, wa = 0.9 + r() * 0.1; for (const ox of [x, x - 512]) {
      c.fillStyle = `rgb(${210 * v | 0},${200 * v * wa | 0},${180 * v * wa | 0})`; c.fillRect(ox + 2, y + 2, bw - 3, 29);
      hc.fillStyle = 'rgb(150,150,150)'; hc.fillRect(ox + 3, y + 3, bw - 5, 27); hc.fillStyle = 'rgb(172,172,172)'; hc.fillRect(ox + 6, y + 6, bw - 11, 21); }
      x += bw; }
  }
  grain(hc, 512, 512, 30, r); grain(c, 512, 512, 14, r);
  for (let i = 0; i < 40; i++) streak(P, r() * 512, r() * 512, 8 + r() * 30, 40 + r() * 120, 0.07);
  return finish(P, 1, aniso, 2.6);
}
// плитка набережной и площадей: плиты 0,6 × 0,4 м вразбежку
function paveTex(aniso) {
  const P = painter(512, 512, 61), { c, hc, r } = P;
  c.fillStyle = '#9a948a'; c.fillRect(0, 0, 512, 512); hc.fillStyle = 'rgb(70,70,70)'; hc.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 51.2) for (let x = (Math.round(y / 51.2) % 2) * -38; x < 512; x += 76.8) {
    const v = 0.85 + r() * 0.22; for (const ox of [x, x + 512]) { c.fillStyle = `rgb(${208 * v | 0},${200 * v | 0},${186 * v | 0})`; c.fillRect(ox + 2, y + 2, 72.8, 47.2); hc.fillStyle = 'rgb(150,150,150)'; hc.fillRect(ox + 2, y + 2, 72.8, 47.2); }
  }
  grain(c, 512, 512, 16, r); grain(hc, 512, 512, 20, r);
  const t = new THREE.CanvasTexture(P.Cc); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  return { map: t, nrm: normalFrom(P.Hc, 2) };
}
// кованые перила балконов (прозрачность — альфа-тест)
function railTex(aniso) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#2b2d2f';
  g.fillRect(0, 0, 256, 9); g.fillRect(0, 118, 256, 7); g.fillRect(0, 98, 256, 4);
  for (let x = 2; x < 256; x += 16) { g.fillRect(x, 0, 3, 128); }
  g.lineWidth = 3; g.strokeStyle = '#2b2d2f'; for (let x = 10; x < 256; x += 32) { g.beginPath(); g.arc(x, 30, 7, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}

// ---------- материалы ----------
function facadeMat(T, key, o = {}) {
  const ns = o.ns || 1.1;
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.nrm, normalScale: new THREE.Vector2(ns, ns), emissiveMap: T.mask, emissive: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.9 });
  const U = { uEC: { value: new THREE.Color(o.ec ?? 0xffa860) }, uCells: { value: new THREE.Vector2(4, T.rows) }, uLitP: { value: o.lit ?? 0.35 }, uKd: { value: o.kd || 0 }, uNm: { value: o.nm ?? 1.8 }, uWd: { value: PHOTO.wplas_d }, uWn: { value: PHOTO.wplas_n }, uBd: { value: PHOTO.wbrick_d }, uBn: { value: PHOTO.wbrick_n }, uSz: { value: new THREE.Vector2(4 * BAY, T.rows * (o.fh || FH)) } };
  const PLAIN = !!o.plain;
  m.onBeforeCompile = sh => {
    fogHook(sh); Object.assign(sh.uniforms, U); sh.uniforms.uNight = NIGHT;
    sh.vertexShader = 'attribute vec4 aShut;\nvarying vec4 vShut;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vShut = aShut;');
    sh.fragmentShader = 'uniform float uNight, uLitP, uKd, uNm; uniform vec3 uEC; uniform vec2 uCells, uSz; uniform sampler2D uWd, uWn, uBd, uBn; varying vec4 vShut; vec2 pU, pX, pY; vec3 rT, rB; float pSh = 1.0, glassK = 0.0, curt = 0.0, brk = 0.0, sid = 0.0; vec3 room = vec3(0.0); vec4 eT;\n' + NOISE + sh.fragmentShader
      .replace('#include <map_fragment>', `
        pU = vMapUv; pX = dFdx(pU); pY = dFdy(pU); vec3 rNv = normalize(vNormal); mat3 rM = getTangentFrame(-vViewPosition, rNv, vMapUv); rT = normalize(rM[0]); rB = normalize(rM[1]);
        vec3 Vd = normalize(vViewPosition), vt = vec3(dot(Vd, rT), dot(Vd, rB), max(dot(Vd, rNv), 0.22)); float dist = length(vViewPosition), pk = 1.0 - smoothstep(30.0, 52.0, dist);
        // объём: окна утоплены в стену, ставни, подоконники и карнизы выступают; высота — в альфе карты нормалей
        if (pk > 0.0) { vec2 sl = vt.xy / vt.z / uSz * pk; const float DH = 0.44, Z0 = 0.15; float z = Z0, st = 0.036, h0 = 0.0, zp = z; vec2 q = pU + sl * Z0; bool hit = false;
          for (int i = 0; i < 10; i++) { float hh = (textureGrad(normalMap, q, pX, pY).a - 0.5) * DH; if (hh >= z) { float a = hh - z, b = zp - h0; float f = a / max(a + b, 1e-4); z += st * f; q += sl * st * f; hit = true; break; } h0 = hh; zp = z; z -= st; q -= sl * st; }
          pU = q;
          #if NUM_DIR_LIGHTS > 0
          if (dist < 38.0) { vec3 Ls = directionalLights[0].direction, lt = vec3(dot(Ls, rT), dot(Ls, rB), dot(Ls, rNv)); if (lt.z > 0.03) { vec2 ls = lt.xy / max(lt.z, 0.12) / uSz; float oc = 0.0; for (int i = 1; i < 6; i++) { float dz = float(i) * 0.055; float hh = (textureGrad(normalMap, pU + ls * dz, pX, pY).a - 0.5) * DH; oc = max(oc, (hh - z - dz) * 22.0); } pSh = 1.0 - clamp(oc, 0.0, 1.0) * (1.0 - smoothstep(26.0, 38.0, dist)); } }
          #endif
        }
        diffuseColor *= textureGrad(map, pU, pX, pY);`)
      .replace('#include <color_fragment>', `eT = textureGrad(emissiveMap, pU, pX, pY); glassK = smoothstep(0.05, 0.12, eT.r); curt = glassK * (1.0 - smoothstep(0.48, 0.56, eT.r));
        sid = floor(vShut.a * 255.0 + 0.5) / 255.0; vec2 mM = pU * uSz, mS = mM + sid * vec2(37.0, 91.0); vec3 wc = vColor; float wl = dot(wc, vec3(0.3, 0.59, 0.11)); wc = mix(vec3(wl), wc, 0.72) * 0.84; vec3 sc = vShut.rgb; sc = mix(vec3(dot(sc, vec3(0.3, 0.59, 0.11))), sc, 0.72) * 1.12 + 0.012; float trimK = 1.0 - max(max(eT.g, eT.b), glassK);
        diffuseColor.rgb *= mix(vec3(1.0), wc, eT.g) * mix(vec3(1.0), sc * (0.62 + 0.5 * rN(mS * vec2(5.0, 1.3))), eT.b);
        ${PLAIN ? '' : 'vec3 pl = textureGrad(uWd, mM / 2.0, pX * uSz / 2.0, pY * uSz / 2.0).rgb / vec3(0.434, 0.392, 0.332); diffuseColor.rgb *= mix(vec3(1.0), pl, 0.9 * max(eT.g, trimK)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.71, 0.66), trimK);'}
        ${o.chip ? 'brk = eT.g * smoothstep(0.735, 0.765, rN(mS * 0.42) * 0.72 + rN(mS * 1.7) * 0.2 + rN(mS * 6.0) * 0.08 + 0.1 * exp(-mM.y * 0.8)); if (brk > 0.0) { vec3 bc = textureGrad(uBd, mM / 1.4, pX * uSz / 1.4, pY * uSz / 1.4).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, bc * 1.15, brk); }' : ''}
        if (glassK < 0.5) diffuseColor.rgb = rDirt(diffuseColor.rgb, mS, 9.0, 0.35 + 0.65 * eT.g);
        // комната за стеклом: луч взгляда упирается в стену, пол или потолок; днём внутри полумрак, вечером горит свет
        if (glassK > 0.5 && curt < 0.5) { vec2 cU = pU * uCells, cl = floor(cU), f = cU - cl; vec2 cs = uSz / uCells; float hr = rH(cl + sid * 61.7); vec3 rd = vec3(-vt.xy / cs, vt.z / (2.6 + 2.0 * hr)); rd += vec3(1e-4); vec3 tt = (vec3(step(vec2(0.0), rd.xy), 1.0) - vec3(f, 0.0)) / rd; float t = min(tt.x, min(tt.y, tt.z)); vec3 p = vec3(f, 0.0) + rd * t;
          vec3 wt = mix(vec3(0.62, 0.55, 0.45), vec3(0.5, 0.56, 0.58), fract(hr * 7.1)); vec3 cc = t == tt.y ? (rd.y > 0.0 ? vec3(0.72) : vec3(0.26, 0.17, 0.1)) : wt; if (t == tt.z) { vec2 a = abs(p.xy - vec2(0.3 + 0.4 * fract(hr * 3.7), 0.52)); if (a.x < 0.13 && a.y < 0.11) cc = mix(vec3(0.2, 0.26, 0.3), vec3(0.45, 0.3, 0.2), fract(hr * 13.0)); if (p.y < 0.3 && abs(p.x - fract(hr * 5.3)) < 0.28) cc = vec3(0.16, 0.12, 0.1); }
          room = cc * (0.25 + 0.75 * exp(-p.z * 1.6)); vec3 g0 = diffuseColor.rgb; diffuseColor.rgb = mix(room * 0.16, g0 * 0.55, ${o.shop ? '0.6' : '0.12'}); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.045, glassK * (1.0 - curt * 0.6));')
      .replace('#include <normal_fragment_maps>', `{ vec3 mN = textureGrad(normalMap, pU, pX, pY).xyz * 2.0 - 1.0; mN.xy *= normalScale * mix(1.0, 0.25, glassK);
        ${PLAIN ? '' : 'vec3 dN = textureGrad(uWn, mM / 2.0, pX * uSz / 2.0, pY * uSz / 2.0).xyz * 2.0 - 1.0; mN.xy += dN.xy * 0.9 * max(eT.g, trimK) * (1.0 - brk);'}
        ${o.chip ? 'if (brk > 0.0) mN.xy += (textureGrad(uBn, mM / 1.4, pX * uSz / 1.4, pY * uSz / 1.4).xy * 2.0 - 1.0) * brk * 1.3 + vec2(dFdx(brk), dFdy(brk)) * 0.0;' : ''}
        if (glassK > 0.5) { vec2 pn = floor(pU * uCells * vec2(4.0, 6.0)); mN.xy += (vec2(rH(pn + sid * 13.0), rH(pn + 4.7)) - 0.5) * 0.05 + (rN(mM * 1.6) - 0.5) * 0.03; }   // каждое стекло стоит чуть по-своему
        normal = normalize(rT * mN.x + rB * mN.y + rNv * mN.z); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = mix(material.specularColor, vec3(0.075), glassK * (1.0 - curt));')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n if (UNROLLED_LOOP_INDEX == 0) directLight.color *= pSh;'))
      .replace('#include <emissivemap_fragment>', `{ vec2 cl = floor(pU * uCells); float hh = fract(sin(dot(cl, vec2(12.9898, 78.233)) + sid * 61.7) * 43758.5453);
        float lit = step(1.0 - uLitP, hh); vec2 fw = fwidth(vMapUv * uCells); float fz = smoothstep(0.35, 1.2, max(fw.x, fw.y)); lit = mix(lit, uLitP * 0.8, fz);
        vec3 ec = uEC * mix(vec3(1.0), vec3(0.55, 0.72, 1.25), step(0.88, fract(hh * 17.31))) * (0.5 + 0.5 * fract(hh * 5.77));
        vec3 rm = curt > 0.5 ? vec3(1.0) : mix(room * 2.3 + 0.12, vec3(1.0), max(fz, ${o.shop ? '0.6' : '0.0'}));
        totalEmissiveRadiance = ec * eT.r * glassK * lit * rm * (uNight * uNm + uKd); }`);
  };
  m.customProgramCacheKey = () => 'sol-fac-' + key;
  return m;
}
function makeMats(W) {
  const an = Math.min(16, W.renderer ? W.renderer.capabilities.getMaxAnisotropy() : 8);
  const pv = paveTex(an), M = {
    res: facadeMat(resTex(an), 'res', { lit: 0.36, ec: 0xffa45a }),
    gnd: facadeMat(gndTex(an), 'gnd', { fh: GH, shop: true, lit: 0.82, kd: 0.1, ec: 0xffc08a, nm: 1.15 }),
    vil: facadeMat(vilTex(an), 'vil', { chip: true, lit: 0.42, ec: 0xff9c50 }),
    stn: real(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xcdbfa6 }), { name: 'stone' }), { wall: 'wstone' }),
    trim: real(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }), { det: 0.7, flat: true }),
    roof: real(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xb0a8a0, roughness: 0.8 }), { roof: 'wroof' }),
    rail: new THREE.MeshStandardMaterial({ map: railTex(an), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 }),
    pave: new THREE.MeshStandardMaterial({ vertexColors: true, map: pv.map, normalMap: pv.nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.82 }),
    lamp: W.road.M.lampOn,
  };
  const f = PHOTO.fac2_d ? 2 : null;
  M.tower = f === null ? M.res : new THREE.MeshStandardMaterial({ map: PHOTO.fac2_d, normalMap: PHOTO.fac2_n || null, emissiveMap: PHOTO.fac2_e || null, emissive: 0xffd8a8, emissiveIntensity: 0, metalnessMap: PHOTO.fac2_m || null, metalness: PHOTO.fac2_m ? 1 : 0.3, roughness: 0.32, envMapIntensity: 1.2 });
  M.towerPhoto = f !== null;
  if (M.towerPhoto) W.anim.push(() => { M.tower.emissiveIntensity = NIGHT.value * 1.15; });
  return M;
}

// ---------- сборка геометрии: буферы по участкам (материал × клетка) ----------
const BUFS = new Map();
const CUR = { x: 0, z: 0, c: [255, 255, 255], s: [128, 128, 128, 0] };
const col = c => { CUR.c = c; };
const newBuf = (mat, size, far, shadow, x, z) => ({ mat, size, far, shadow, x, z, n: 0, cap: 1024, ni: 0,
  P: new Float32Array(3072), N: new Int8Array(3072), U: new Float32Array(2048), Cl: new Uint8Array(3072), S: new Uint8Array(4096), I: new Uint32Array(1536) });
// SINK: сборка одной модели (конструктор карты) — всё в свои буферы по материалам, без участков
let SINK = null;
function bufFor(size, mat, far, shadow = true) {
  if (SINK) { let B = SINK.get(mat.uuid); if (!B) SINK.set(mat.uuid, B = newBuf(mat, size, far, shadow, 0, 0)); return B; }
  const ix = Math.floor((CUR.x + HALF) / size), iz = Math.floor((CUR.z + HALF) / size), key = size + ':' + ix + ':' + iz + ':' + mat.uuid;
  let B = BUFS.get(key);
  if (!B) BUFS.set(key, B = newBuf(mat, size, far, shadow, (ix + 0.5) * size - HALF, (iz + 0.5) * size - HALF));
  return B;
}
const Sh = mat => bufFor(1024, mat, 4600);
const Dt = (mat, shadow = true) => bufFor(512, mat, 640, shadow);
function grow(B) {
  const c = B.cap * 2, g = (A, k) => { const o = new A.constructor(c * k); o.set(A); return o; };
  B.P = g(B.P, 3); B.N = g(B.N, 3); B.U = g(B.U, 2); B.Cl = g(B.Cl, 3); B.S = g(B.S, 4); B.cap = c;
}
function vert(B, x, y, z, nx, ny, nz, u, v) {
  if (B.n === B.cap) grow(B);
  const i = B.n++, i3 = i * 3, i4 = i * 4, c = CUR.c, s = CUR.s;
  B.P[i3] = x; B.P[i3 + 1] = y; B.P[i3 + 2] = z; B.N[i3] = nx * 127; B.N[i3 + 1] = ny * 127; B.N[i3 + 2] = nz * 127;
  B.U[i * 2] = u; B.U[i * 2 + 1] = v; B.Cl[i3] = c[0]; B.Cl[i3 + 1] = c[1]; B.Cl[i3 + 2] = c[2];
  B.S[i4] = s[0]; B.S[i4 + 1] = s[1]; B.S[i4 + 2] = s[2]; B.S[i4 + 3] = s[3];
  return i;
}
function idx(B, a, b, c) { if (B.ni + 3 > B.I.length) { const o = new Uint32Array(B.I.length * 2); o.set(B.I); B.I = o; } B.I[B.ni++] = a; B.I[B.ni++] = b; B.I[B.ni++] = c; }
// четырёхугольник a-b-c-d против часовой стрелки, если смотреть снаружи
function quad(B, a, b, c, d, u0, v0, u1, v1, u2, v2, u3, v3) {
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = d[0] - a[0], e2y = d[1] - a[1], e2z = d[2] - a[2];
  let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const i = vert(B, a[0], a[1], a[2], nx, ny, nz, u0, v0); vert(B, b[0], b[1], b[2], nx, ny, nz, u1, v1); vert(B, c[0], c[1], c[2], nx, ny, nz, u2, v2); vert(B, d[0], d[1], d[2], nx, ny, nz, u3, v3);
  idx(B, i, i + 1, i + 2); idx(B, i, i + 2, i + 3);
}
function tri(B, a, b, c, u0, v0, u1, v1, u2, v2) {
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const i = vert(B, a[0], a[1], a[2], nx, ny, nz, u0, v0); vert(B, b[0], b[1], b[2], nx, ny, nz, u1, v1); vert(B, c[0], c[1], c[2], nx, ny, nz, u2, v2); idx(B, i, i + 1, i + 2);
}
// рамка постройки: центр, f — от центра к фасаду (к улице), a — вправо, если смотреть на фасад
const frame = (x, z, fx, fz) => ({ x, z, fx, fz, ax: fz, az: -fx });
const wp = (F, a, b, y) => [F.x + a * F.ax + b * F.fx, y, F.z + a * F.az + b * F.fz];
const sub = (F, a, b, na, nb) => { const p = wp(F, a, b, 0); return frame(p[0], p[2], na * F.ax + nb * F.fx, na * F.az + nb * F.fz); };
// стена от левого конца (a0, b0) к правому (a1, b1) — если смотреть снаружи
function wallL(B, F, a0, b0, a1, b1, y0, y1, u0, u1, v0, v1) { quad(B, wp(F, a0, b0, y0), wp(F, a1, b1, y0), wp(F, a1, b1, y1), wp(F, a0, b0, y1), u0, v0, u1, v0, u1, v1, u0, v1); }
function boxL(B, F, a0, a1, b0, b1, y0, y1, us = 2, top = true, bottom = false) {
  const la = (a1 - a0) / us, lb = (b1 - b0) / us, h0 = y0 / us, h1 = y1 / us;
  wallL(B, F, a0, b1, a1, b1, y0, y1, 0, la, h0, h1); wallL(B, F, a1, b1, a1, b0, y0, y1, 0, lb, h0, h1);
  wallL(B, F, a1, b0, a0, b0, y0, y1, 0, la, h0, h1); wallL(B, F, a0, b0, a0, b1, y0, y1, 0, lb, h0, h1);
  if (top) quad(B, wp(F, a0, b1, y1), wp(F, a1, b1, y1), wp(F, a1, b0, y1), wp(F, a0, b0, y1), a0 / us, b1 / us, a1 / us, b1 / us, a1 / us, b0 / us, a0 / us, b0 / us);
  if (bottom) quad(B, wp(F, a0, b0, y0), wp(F, a1, b0, y0), wp(F, a1, b1, y0), wp(F, a0, b1, y0), a0 / us, b0 / us, a1 / us, b0 / us, a1 / us, b1 / us, a0 / us, b1 / us);
}
// пояс вокруг дома (карниз, межэтажная тяга): выступ e
function band(B, F, Wd, Dp, e, y0, y1) {
  const w = Wd / 2, d = Dp / 2;
  boxL(B, F, -w - e, w + e, d - 0.02, d + e, y0, y1, 2, true, true); boxL(B, F, -w - e, w + e, -d - e, -d + 0.02, y0, y1, 2, true, true);
  boxL(B, F, w - 0.02, w + e, -d + 0.02, d - 0.02, y0, y1, 2, true, true); boxL(B, F, -w - e, -w + 0.02, -d + 0.02, d - 0.02, y0, y1, 2, true, true);
}
function cyl(B, x, z, r, y0, y1, seg, us = 2, cap = true) {
  for (let k = 0; k < seg; k++) { const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    quad(B, [x + c1 * r, y0, z + s1 * r], [x + c0 * r, y0, z + s0 * r], [x + c0 * r, y1, z + s0 * r], [x + c1 * r, y1, z + s1 * r], (k + 1) * r * 6.283 / seg / us, y0 / us, k * r * 6.283 / seg / us, y0 / us, k * r * 6.283 / seg / us, y1 / us, (k + 1) * r * 6.283 / seg / us, y1 / us);
    if (cap) tri(B, [x, y1, z], [x + c1 * r, y1, z + s1 * r], [x + c0 * r, y1, z + s0 * r], 0, 0, c1 * r / us, s1 * r / us, c0 * r / us, s0 * r / us); }
}
// стены прямоугольного дома: перед, правая, зад, левая (каждая — от левого края к правому, если смотреть снаружи)
function walls4(Wd, Dp) {
  const w = Wd / 2, d = Dp / 2;
  return [{ a0: -w, b0: d, a1: w, b1: d, len: Wd, na: 0, nb: 1, ta: 1, tb: 0 }, { a0: w, b0: d, a1: w, b1: -d, len: Dp, na: 1, nb: 0, ta: 0, tb: -1 },
    { a0: w, b0: -d, a1: -w, b1: -d, len: Wd, na: 0, nb: -1, ta: -1, tb: 0 }, { a0: -w, b0: -d, a1: -w, b1: d, len: Dp, na: -1, nb: 0, ta: 0, tb: 1 }];
}

// ---------- крыши ----------
// вальмовая (4 ската) — конёк вдоль длинной стороны; tp — тангенс уклона, ov — свес
function hipRoof(M, F, Wd, Dp, yt, tp, ov, rc) {
  if (Dp > Wd) { F = frame(F.x, F.z, F.ax, F.az); [Wd, Dp] = [Dp, Wd]; }   // поворот на 90°: длинная сторона — вдоль a
  const W2 = Wd / 2 + ov, D2 = Dp / 2 + ov, ye = yt - ov * tp, yr = ye + D2 * tp, rl = (Wd - Dp) / 2, L = D2 * Math.sqrt(1 + tp * tp), US = 2.2, VS = 5.5, B = Sh(M.roof);
  col(rc);
  quad(B, wp(F, -W2, D2, ye), wp(F, W2, D2, ye), wp(F, rl, 0, yr), wp(F, -rl, 0, yr), -W2 / US, 0, W2 / US, 0, rl / US, L / VS, -rl / US, L / VS);
  quad(B, wp(F, W2, -D2, ye), wp(F, -W2, -D2, ye), wp(F, -rl, 0, yr), wp(F, rl, 0, yr), -W2 / US, 0, W2 / US, 0, rl / US, L / VS, -rl / US, L / VS);
  tri(B, wp(F, W2, D2, ye), wp(F, W2, -D2, ye), wp(F, rl, 0, yr), -D2 / US, 0, D2 / US, 0, 0, L / VS);
  tri(B, wp(F, -W2, -D2, ye), wp(F, -W2, D2, ye), wp(F, -rl, 0, yr), -D2 / US, 0, D2 / US, 0, 0, L / VS);
  col(rc.map(v => v * 0.8 | 0)); boxL(B, F, -rl - 0.12, rl + 0.12, -0.14, 0.14, yr - 0.06, yr + 0.1, 0.5);
  eaves(M, F, Wd, Dp, yt, tp, ov, ov);
  return { F, Wd, Dp, ye, tp, W2, D2 };
}
// подшивка свеса снизу и лобовая доска
function eaves(M, F, Wd, Dp, yt, tp, ova, ovb, sides = 15) {
  const w = Wd / 2, d = Dp / 2, W2 = w + ova, D2 = d + ovb, ye = yt - Math.max(ova, ovb) * tp, B = Sh(M.trim);
  const Cn = [[-w, d], [w, d], [w, -d], [-w, -d]], En = [[-W2, D2], [W2, D2], [W2, -D2], [-W2, -D2]];
  col(C.soffit);
  for (let k = 0; k < 4; k++) { if (!(sides & (1 << k))) continue; const k1 = (k + 1) % 4;
    quad(B, wp(F, Cn[k][0], Cn[k][1], ye), wp(F, Cn[k1][0], Cn[k1][1], ye), wp(F, En[k1][0], En[k1][1], ye), wp(F, En[k][0], En[k][1], ye), 0, 0, 1, 0, 1, 0.3, 0, 0.3);
    wallL(B, F, En[k][0], En[k][1], En[k1][0], En[k1][1], ye - 0.2, ye + 0.02, 0, 2, 0, 0.1); }
}
// двускатная — конёк вдоль a; фронтоны — гладкая стена (ряд «без окон» деревенской текстуры)
function gableRoof(M, F, Wd, Dp, yt, tp, ov, rc, wallC, u0) {
  const D2 = Dp / 2 + ov, ye = yt - ov * tp, yr = yt + Dp / 2 * tp, A2 = Wd / 2 + 0.3, L = D2 * Math.sqrt(1 + tp * tp), US = 2.2, VS = 5.5, B = Sh(M.roof);
  col(rc);
  quad(B, wp(F, -A2, D2, ye), wp(F, A2, D2, ye), wp(F, A2, 0, yr), wp(F, -A2, 0, yr), -A2 / US, 0, A2 / US, 0, A2 / US, L / VS, -A2 / US, L / VS);
  quad(B, wp(F, A2, -D2, ye), wp(F, -A2, -D2, ye), wp(F, -A2, 0, yr), wp(F, A2, 0, yr), -A2 / US, 0, A2 / US, 0, A2 / US, L / VS, -A2 / US, L / VS);
  col(rc.map(v => v * 0.8 | 0)); boxL(B, F, -A2, A2, -0.14, 0.14, yr - 0.06, yr + 0.1, 0.5);
  // фронтоны
  col(wallC); const Bw = Sh(M.vil), w = Wd / 2, d = Dp / 2, hv = (yr - yt) / (3 * FH);
  tri(Bw, wp(F, w, d, yt), wp(F, w, -d, yt), wp(F, w, 0, yr), u0, 2 / 3, u0 + Dp / 12.8, 2 / 3, u0 + Dp / 25.6, 2 / 3 + hv);
  tri(Bw, wp(F, -w, -d, yt), wp(F, -w, d, yt), wp(F, -w, 0, yr), u0, 2 / 3, u0 + Dp / 12.8, 2 / 3, u0 + Dp / 25.6, 2 / 3 + hv);
  // свес над фронтонами снизу
  const Bt = Sh(M.trim); col(C.soffit);
  for (const s of [-1, 1]) { const a0 = s * w, a1 = s * A2;
    quad(Bt, wp(F, s > 0 ? a1 : a0, D2, ye - 0.02), wp(F, s > 0 ? a0 : a1, D2, ye - 0.02), wp(F, s > 0 ? a0 : a1, 0, yr - 0.02), wp(F, s > 0 ? a1 : a0, 0, yr - 0.02), 0, 0, 1, 0, 1, 1, 0, 1);
    quad(Bt, wp(F, s > 0 ? a0 : a1, -D2, ye - 0.02), wp(F, s > 0 ? a1 : a0, -D2, ye - 0.02), wp(F, s > 0 ? a1 : a0, 0, yr - 0.02), wp(F, s > 0 ? a0 : a1, 0, yr - 0.02), 0, 0, 1, 0, 1, 1, 0, 1); }
  eaves(M, F, Wd, Dp, yt, tp, 0, ov, 5);
  return { F, Wd, Dp, ye, yr, tp };
}
// плоская крыша-терраса с парапетом
function flatRoof(M, F, Wd, Dp, yt, wallC, ph, cornice = 0.38) {
  const w = Wd / 2, d = Dp / 2, B = Sh(M.trim), t = 0.28;
  if (cornice) { col(C.corn); band(B, F, Wd, Dp, cornice, yt - 0.42, yt); }
  col(wallC.map(v => v * 0.86 | 0));
  boxL(B, F, -w, w, d - t, d, yt, yt + ph, 2); boxL(B, F, -w, w, -d, -d + t, yt, yt + ph, 2);
  boxL(B, F, w - t, w, -d + t, d - t, yt, yt + ph, 2); boxL(B, F, -w, -w + t, -d + t, d - t, yt, yt + ph, 2);
  col(C.flat); quad(B, wp(F, -w + t, d - t, yt + 0.06), wp(F, w - t, d - t, yt + 0.06), wp(F, w - t, -d + t, yt + 0.06), wp(F, -w + t, -d + t, yt + 0.06), 0, 0, Wd / 2, 0, Wd / 2, Dp / 2, 0, Dp / 2);
}
// всякое на крышах-террасах: будка выхода, баки, кондиционеры, антенна
function roofStuff(M, F, Wd, Dp, yt, wallC, r) {
  const B = Dt(M.trim), w = Wd / 2 - 2.2, d = Dp / 2 - 2.2; if (w < 1 || d < 1) return;
  const bx = (r() - 0.5) * 2 * (w - 1.2), bz = (r() - 0.5) * 2 * (d - 1.4);
  col(wallC.map(v => v * 0.9 | 0)); boxL(B, F, bx - 1.3, bx + 1.3, bz - 1.5, bz + 1.5, yt, yt + 2.5);
  col(C.dark); wallL(B, F, bx - 0.45, bz + 1.52, bx + 0.45, bz + 1.52, yt + 0.06, yt + 2.1, 0, 1, 0, 1);
  const n = 1 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const p = wp(F, (r() - 0.5) * 2 * w, (r() - 0.5) * 2 * d, 0); col(r() < 0.5 ? C.tank : C.dark); cyl(B, p[0], p[2], 0.5, yt + 0.3, yt + 1.45, 8); }
  col(C.tank); for (let k = 0; k < 2; k++) { const a = (r() - 0.5) * 2 * w, b = (r() - 0.5) * 2 * d; boxL(B, F, a - 0.45, a + 0.45, b - 0.35, b + 0.35, yt + 0.06, yt + 0.75, 1); }
  if (r() < 0.6) { col(C.metal); const a = (r() - 0.5) * 2 * w, b = (r() - 0.5) * 2 * d; boxL(B, F, a - 0.03, a + 0.03, b - 0.03, b + 0.03, yt, yt + 3.2, 1); boxL(B, F, a - 0.7, a + 0.7, b - 0.02, b + 0.02, yt + 2.7, yt + 2.76, 1); }
}

// ---------- детали фасадов ----------
function balcony(M, F, w, along, y) {
  const G = sub(F, w.a0 + w.ta * along, w.b0 + w.tb * along, w.na, w.nb), hw = 0.98, dp = 0.86, B = Dt(M.trim), Br = Dt(M.rail);
  col(C.slab); boxL(B, G, -hw, hw, 0, dp, y, y + 0.17, 1, true, true);
  col(C.corn); boxL(B, G, -hw + 0.08, hw - 0.08, 0, dp - 0.1, y - 0.09, y, 1, false, true);
  col(C.white); const y0 = y + 0.17, y1 = y + 1.12, e = dp - 0.04;
  quad(Br, wp(G, -hw, e, y0), wp(G, hw, e, y0), wp(G, hw, e, y1), wp(G, -hw, e, y1), 0, 0, hw, 0, hw, 1, 0, 1);
  quad(Br, wp(G, hw - 0.03, 0, y0), wp(G, hw - 0.03, e, y0), wp(G, hw - 0.03, e, y1), wp(G, hw - 0.03, 0, y1), 0, 0, e / 2, 0, e / 2, 1, 0, 1);
  quad(Br, wp(G, -hw + 0.03, e, y0), wp(G, -hw + 0.03, 0, y0), wp(G, -hw + 0.03, 0, y1), wp(G, -hw + 0.03, e, y1), 0, 0, e / 2, 0, e / 2, 1, 0, 1);
}
function awning(M, F, w, along, y, c) {
  const G = sub(F, w.a0 + w.ta * along, w.b0 + w.tb * along, w.na, w.nb), hw = 1.42, out = 1.45, dr = 0.62, B = Dt(M.trim), yl = y - dr;
  col(c);
  quad(B, wp(G, -hw, out, yl), wp(G, hw, out, yl), wp(G, hw, 0.02, y), wp(G, -hw, 0.02, y), 0, 0, 1, 0, 1, 1, 0, 1);
  quad(B, wp(G, -hw, 0.02, y), wp(G, hw, 0.02, y), wp(G, hw, out, yl), wp(G, -hw, out, yl), 0, 0, 1, 0, 1, 1, 0, 1);
  wallL(B, G, -hw, out, hw, out, yl - 0.26, yl, 0, 1, 0, 0.2); wallL(B, G, hw, out, -hw, out, yl - 0.26, yl, 0, 1, 0, 0.2);
  for (const s of [-1, 1]) { const a = s * hw, p0 = wp(G, a, 0.02, y), p1 = wp(G, a, out, yl), p2 = wp(G, a, out, yl - 0.26), p3 = wp(G, a, 0.02, yl - 0.26 + 0.1);
    if (s > 0) { quad(B, p3, p2, p1, p0, 0, 0, 1, 0, 1, 1, 0, 1); quad(B, p0, p1, p2, p3, 0, 0, 1, 0, 1, 1, 0, 1); } else { quad(B, p0, p1, p2, p3, 0, 0, 1, 0, 1, 1, 0, 1); quad(B, p3, p2, p1, p0, 0, 0, 1, 0, 1, 1, 0, 1); } }
}
// фонарь на кронштейне у двери
function wallLantern(M, F, w, along, y) {
  const G = sub(F, w.a0 + w.ta * along, w.b0 + w.tb * along, w.na, w.nb), B = Dt(M.trim);
  col(C.pole); boxL(B, G, -0.03, 0.03, 0, 0.42, y + 0.3, y + 0.36, 1); boxL(B, G, -0.16, 0.16, 0.26, 0.58, y + 0.42, y + 0.48, 1);
  col(C.white); boxL(Dt(M.lamp, false), G, -0.12, 0.12, 0.3, 0.54, y, y + 0.42, 1, false, true);
}

// ---------- проверки места ----------
// точка на дороге (кроме тоннелей) или на съезде; pad — запас от края
function onRoad(W, x, z, pad, skipR) {
  const L = W.rg.get(gkey(x, z));
  if (L) for (const id of L) { const p = W.rs[id]; if (p.tun || (skipR && W.roads[p.ri] === skipR)) continue; const dx = x - p.x, dz = z - p.z, al = dx * p.tx + dz * p.tz; if (al < -1.7 || al > 1.7) continue; if (Math.abs(dx * p.tz - dz * p.tx) < p.w + pad) return true; }
  const K = W.lg && W.lg.get(gkey(x, z));
  if (K) for (let q = 0; q < K.length; q += 2) { const lk = W.linkPts[K[q]], s = K[q + 1], a = lk.pts[s], b = lk.pts[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
    if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < lk.hw + pad) return true; }
  return false;
}
const gTop = (W, x, z) => W.flat === undefined ? gH(W, x, z) : typeof W.flat === 'function' ? W.flat(x, z) : W.flat;
const sandAt = (W, x, z) => { const i = clamp(Math.round((x + HALF) / CELL), 0, NV - 1), j = clamp(Math.round((z + HALF) / CELL), 0, NV - 1); return W.EXT[(j * NV + i) * 3] > 110; };
// сетка построек (32 м): для проверки наложений, столкновений и «здесь не растут деревья»
const BG = new Map(), BGS = 32; let STAMP = 0;
function bAdd(W, F, hw, hd, y0, y1) {
  const b = { x: F.x, z: F.z, ax: F.ax, az: F.az, fx: F.fx, fz: F.fz, hw, hd, y0, y1, st: 0 }, R = Math.hypot(hw, hd); W.bld.push(b);
  if (SINK) return b;
  for (let j = Math.floor((b.z - R + HALF) / BGS); j <= Math.floor((b.z + R + HALF) / BGS); j++) for (let i = Math.floor((b.x - R + HALF) / BGS); i <= Math.floor((b.x + R + HALF) / BGS); i++) { const k = j * 1000 + i; let L = BG.get(k); if (!L) BG.set(k, L = []); L.push(b); }
  return b;
}
function overlap(F, A, Bh, b) {
  const dx = b.x - F.x, dz = b.z - F.z;
  let lx = F.ax, lz = F.az; if (Math.abs(dx * lx + dz * lz) > A + b.hw * Math.abs(b.ax * lx + b.az * lz) + b.hd * Math.abs(b.fx * lx + b.fz * lz)) return false;
  lx = F.fx; lz = F.fz; if (Math.abs(dx * lx + dz * lz) > Bh + b.hw * Math.abs(b.ax * lx + b.az * lz) + b.hd * Math.abs(b.fx * lx + b.fz * lz)) return false;
  lx = b.ax; lz = b.az; if (Math.abs(dx * lx + dz * lz) > b.hw + A * Math.abs(F.ax * lx + F.az * lz) + Bh * Math.abs(F.fx * lx + F.fz * lz)) return false;
  lx = b.fx; lz = b.fz; if (Math.abs(dx * lx + dz * lz) > b.hd + A * Math.abs(F.ax * lx + F.az * lz) + Bh * Math.abs(F.fx * lx + F.fz * lz)) return false;
  return true;
}
function bHit(F, hw, hd, m) {
  const A = hw + m, Bh = hd + m; if (A <= 0 || Bh <= 0) return false;
  const R = Math.hypot(A, Bh); STAMP++;
  for (let j = Math.floor((F.z - R + HALF) / BGS); j <= Math.floor((F.z + R + HALF) / BGS); j++) for (let i = Math.floor((F.x - R + HALF) / BGS); i <= Math.floor((F.x + R + HALF) / BGS); i++) {
    const L = BG.get(j * 1000 + i); if (!L) continue;
    for (const b of L) { if (b.st === STAMP) continue; b.st = STAMP; if (overlap(F, A, Bh, b)) return true; } }
  return false;
}
function inBld(x, z, m) {
  const L = BG.get(Math.floor((z + HALF) / BGS) * 1000 + Math.floor((x + HALF) / BGS)); if (!L) return false;
  for (const b of L) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.ax + dz * b.az) < b.hw + m && Math.abs(dx * b.fx + dz * b.fz) < b.hd + m) return true; }
  return false;
}
// годится ли место: дороги и съезды под пятном, соседние дома, перепад рельефа, море и пляж, порталы тоннелей
const SST = {};
const no = k => { SST[k] = (SST[k] || 0) + 1; SST.last = k; return null; };
function site(W, F, Wd, Dp, o = {}) {
  const pad = o.pad ?? 0.4, A = Wd / 2 + pad, Bq = Dp / 2 + pad, na = Math.max(2, Math.ceil(2 * A / 2.3)), nq = Math.max(2, Math.ceil(2 * Bq / 2.3));
  if (bHit(F, Wd / 2, Dp / 2, o.gap ?? -0.3)) return no('bld');
  for (let i = 0; i <= na; i++) for (let j = 0; j <= nq; j++) { const p = wp(F, -A + 2 * A * i / na, -Bq + 2 * Bq * j / nq, 0); if (onRoad(W, p[0], p[2], 0, o.skipR)) return no('road'); }
  let mn = 1e9, mx = -1e9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const p = wp(F, i * Wd / 2, j * Dp / 2, 0), h = gH(W, p[0], p[2]); mn = Math.min(mn, h); mx = Math.max(mx, h);
    if (coastD(p[0], p[2]) < (o.coast ?? 22)) return no('coast'); if (!o.city && sandAt(W, p[0], p[2])) return no('sand'); }
  if (mx - mn > (o.spread ?? 3.5)) return no('spread'); if (mn < SEA_Y + 1.3) return no('sea');
  const R = Math.max(Wd, Dp) / 2; for (const p of W.portals || []) if (Math.hypot(p.x - F.x, p.z - F.z) < 55 + R) return no('portal');
  if (Math.hypot((F.x - FEST.x) / 740, (F.z - FEST.z) / 540) < 1 || Math.hypot((F.x - RING.x) / 580, (F.z - RING.z) / 440) < 1) return no('fest');
  let fr = -1e9; for (const a of [-1, 0, 1]) { const p = wp(F, a * Wd / 2, Dp / 2, 0); fr = Math.max(fr, gH(W, p[0], p[2])); }
  return { base: o.base ?? fr + 0.04, found: mn - 0.5, mx };
}
// точка дороги на расстоянии s от начала (без мостов и тоннелей)
function at(R, s) {
  const k = clamp(s / R.step, 0, R.n - 1e-6), i = Math.floor(k), t = k - i, j = Math.min(R.n, i + 1);
  if (R.br[i] || R.br[j] || R.tun[i] || R.tun[j]) return null;
  const tx = R.tx[i] + (R.tx[j] - R.tx[i]) * t, tz = R.tz[i] + (R.tz[j] - R.tz[i]) * t, l = Math.hypot(tx, tz) || 1;
  return { x: R.x[i] + (R.x[j] - R.x[i]) * t, z: R.z[i] + (R.z[j] - R.z[i]) * t, y: R.y[i] + (R.y[j] - R.y[i]) * t, tx: tx / l, tz: tz / l };
}
// дома вдоль дороги: pick(s) → { nb, min, nd, set, gap, make(F, Wd, Dp, q) } или null (пропуск)
function walk(R, sd, s0, s1, pick) {
  let s = s0;
  while (s < s1 - 2 * BAY) {
    const sp = pick(s); if (!sp) { s += 5; continue; }
    let done = 0;
    for (let nb = sp.nb; nb >= sp.min && !done; nb--) {
      const w = nb * BAY; if (s + w > s1) continue;
      const q = at(R, s + w / 2); if (!q) break;
      const nx = -q.tz * sd, nz = q.tx * sd, off = R.hw + sp.set + sp.nd * BAY / 2;
      if (sp.make(frame(q.x + nx * off, q.z + nz * off, -nx, -nz), w, sp.nd * BAY, q)) done = w;
    }
    s += done ? done + sp.gap : 3.2;
  }
}
const facing = (W, F, w) => { if (W.facing) return W.facing(F, w); const p = wp(F, (w.a0 + w.a1) / 2 + w.na * 5.5, (w.b0 + w.b1) / 2 + w.nb * 5.5, 0); return onRoad(W, p[0], p[2], 0); };

// ---------- городской дом: цоколь, первый этаж с магазинами, жилые этажи, карнизы, крыша ----------
function cityHouse(W, M, F, Wd, Dp, o, r) {
  CUR.x = F.x; CUR.z = F.z; CUR.s = [...o.shut, r() * 255 | 0];
  const yG = o.base + (o.gnd ? GH : 0), yt = yG + o.nf * FH, ws = walls4(Wd, Dp);
  let bay = o.ku;
  for (const w of ws) {
    const nb = Math.round(w.len / BAY), u0 = bay / 4, u1 = u0 + nb / 4;
    if (o.base - o.found > 0.03) { col(C.stone); wallL(Sh(M.trim), F, w.a0, w.b0, w.a1, w.b1, o.found, o.base + 0.02, 0, w.len / 2, 0, (o.base - o.found) / 2); }
    col(o.wall);
    if (o.gnd) wallL(Sh(M.gnd), F, w.a0, w.b0, w.a1, w.b1, o.base, yG, u0, u1, o.rg * 0.5, o.rg * 0.5 + 0.5);
    wallL(Sh(M.res), F, w.a0, w.b0, w.a1, w.b1, yG, yt, u0, u1, o.kv / 4, (o.kv + o.nf) / 4);
    if (o.det && facing(W, F, w)) {
      for (let f = 0; f < o.nf; f++) { const row = LAY[(o.kv + f) % 4]; for (let j = 0; j < nb; j++) if (row[(bay + j) % 4] === 'd') balcony(M, F, w, (j + 0.5) * BAY, yG + f * FH); }
      if (o.gnd) { const row = GLAY[o.rg], ac = lin(r.pick(P_AWN)); for (let j = 0; j < nb; j++) { const t = row[(bay + j) % 4]; if ((t === 's' || t === 'r') && r() < 0.6) awning(M, F, w, (j + 0.5) * BAY, o.base + 3.36, ac); } }
    }
    bay += nb;
  }
  if (o.gnd) { col(C.corn); band(Sh(M.trim), F, Wd, Dp, 0.14, yG - 0.24, yG); }
  if (o.roof === 'hip') { col(C.corn); band(Sh(M.trim), F, Wd, Dp, 0.16, yt - 0.3, yt); hipRoof(M, F, Wd, Dp, yt, 0.36 + r() * 0.08, 0.55, o.roofC); }
  else { flatRoof(M, F, Wd, Dp, yt, o.wall, 0.95); if (o.det) roofStuff(M, F, Wd, Dp, yt, o.wall, r); }
  bAdd(W, F, Wd / 2, Dp / 2, o.found, o.roof === 'hip' ? yt + Math.min(Wd, Dp) * 0.25 : yt + 1);
}
// высотка из стекла и бетона (фотофасад)
function tower(W, M, F, Wd, Dp, nfl, base, found) {
  CUR.x = F.x; CUR.z = F.z; CUR.s = [128, 128, 128, 0];
  const yt = base + nfl * 3.5, T = 21, B = Sh(M.tower);
  col(C.tower);
  for (const w of walls4(Wd, Dp)) { wallL(B, F, w.a0, w.b0, w.a1, w.b1, base, yt, 0, w.len / T, 0, (yt - base) / T); col(C.stone); wallL(Sh(M.trim), F, w.a0, w.b0, w.a1, w.b1, found, base + 0.02, 0, w.len / 2, 0, 1); col(C.tower); }
  const Bt = Sh(M.trim), w = Wd / 2, d = Dp / 2;
  col(lin(0x9aa0a6)); band(Bt, F, Wd, Dp, 0.25, yt - 0.2, yt + 1.4);
  col(lin(0x6d7277)); quad(Bt, wp(F, -w, d, yt + 1.2), wp(F, w, d, yt + 1.2), wp(F, w, -d, yt + 1.2), wp(F, -w, -d, yt + 1.2), 0, 0, 1, 0, 1, 1, 0, 1);
  col(lin(0xa4a9ae)); boxL(Bt, F, -w * 0.45, w * 0.45, -d * 0.4, d * 0.4, yt + 1.2, yt + 5.5, 2);
  col(C.metal); boxL(Bt, F, -0.15, 0.15, -0.15, 0.15, yt + 5.5, yt + 14, 1);
  bAdd(W, F, Wd / 2, Dp / 2, found, yt + 5);
}
// площадь, набережная: плитка ровно на высоте y, по краю — бортик вниз до земли
function paveRect(W, M, F, a0, a1, b0, b1, y) {
  const B = Sh(M.pave); col(lin(0xffffff));
  quad(B, wp(F, a0, b1, y), wp(F, a1, b1, y), wp(F, a1, b0, y), wp(F, a0, b0, y), 0, 0, (a1 - a0) / 4, 0, (a1 - a0) / 4, (b1 - b0) / 4, 0, (b1 - b0) / 4);
  col(C.stone); const Bt = Sh(M.trim);
  for (const w of [[a0, b1, a1, b1], [a1, b1, a1, b0], [a1, b0, a0, b0], [a0, b0, a0, b1]]) {
    const p0 = wp(F, w[0], w[1], 0), p1 = wp(F, w[2], w[3], 0), lo = Math.min(gTop(W, p0[0], p0[2]), gTop(W, p1[0], p1[2])) - 0.4;
    if (lo < y - 0.05) wallL(Bt, F, w[0], w[1], w[2], w[3], lo, y, 0, 1, 0, 0.2); }
}

// ---------- собор и церкви ----------
function church(W, M, F, o, r) {
  CUR.x = F.x; CUR.z = F.z; CUR.s = [128, 128, 128, 0];
  const { Wn, Dn, Hn, Hc, Cw, base, found } = o, St = Sh(M.stn), Bt = Sh(M.trim), w = Wn / 2, d = Dn / 2, tint = lin(r.pick(P_STONE));
  // неф (фасад к улице: +b), смещён влево; колокольня справа
  const N = sub(F, -o.off, 0, 0, 1), us = 6.4;
  col(tint);
  for (const q of walls4(Wn, Dn)) { wallL(St, N, q.a0, q.b0, q.a1, q.b1, found, base + Hn, 0, q.len / us, found / us, (base + Hn) / us); }
  const tp = 0.55, yr = base + Hn + w * tp;
  // фронтон над фасадом и задний
  tri(St, wp(N, -w, d, base + Hn), wp(N, w, d, base + Hn), wp(N, 0, d, yr), 0, 0, Wn / us, 0, w / us, (yr - base - Hn) / us);
  tri(St, wp(N, w, -d, base + Hn), wp(N, -w, -d, base + Hn), wp(N, 0, -d, yr), 0, 0, Wn / us, 0, w / us, (yr - base - Hn) / us);
  // карниз по фронтону и по бокам
  col(C.corn); band(Bt, N, Wn, Dn, 0.3, base + Hn - 0.45, base + Hn);
  for (const s of [-1, 1]) { const G = sub(N, 0, d + 0.12, 0, 1), a0 = s < 0 ? -w - 0.3 : 0, a1 = s < 0 ? 0 : w + 0.3;
    const y0 = base + Hn, p = [wp(G, a0, 0, s < 0 ? y0 : yr), wp(G, a1, 0, s < 0 ? yr : y0)];
    quad(Bt, [p[0][0], p[0][1], p[0][2]], [p[1][0], p[1][1], p[1][2]], [p[1][0], p[1][1] + 0.5, p[1][2]], [p[0][0], p[0][1] + 0.5, p[0][2]], 0, 0, 1, 0, 1, 1, 0, 1); }
  // крыша нефа (двускатная вдоль b)
  const R = frame(N.x, N.z, N.ax, N.az);   // в повёрнутой рамке конёк вдоль a
  { const B = Sh(M.roof), ov = 0.5, A2 = d + 0.3, D2 = w + ov, ye = base + Hn - ov * tp, L = D2 * Math.sqrt(1 + tp * tp); col(lin(r.pick(P_ROOF)));
    quad(B, wp(R, -A2, D2, ye), wp(R, A2, D2, ye), wp(R, A2, 0, yr), wp(R, -A2, 0, yr), -A2 / 2.2, 0, A2 / 2.2, 0, A2 / 2.2, L / 5.5, -A2 / 2.2, L / 5.5);
    quad(B, wp(R, A2, -D2, ye), wp(R, -A2, -D2, ye), wp(R, -A2, 0, yr), wp(R, A2, 0, yr), -A2 / 2.2, 0, A2 / 2.2, 0, A2 / 2.2, L / 5.5, -A2 / 2.2, L / 5.5); }
  // портал: дверь под аркой, обрамление, ступени; роза над дверью
  const dw = Math.min(3.2, Wn * 0.22), dh = dw * 1.55, G = sub(N, 0, d, 0, 1);
  col(C.corn); boxL(Bt, G, -dw / 2 - 0.55, dw / 2 + 0.55, 0, 0.28, base, base + dh + dw / 2 + 0.6, 1);
  col(C.wood); archQ(Bt, G, dw, dh, base, 0.3);
  col(C.stone); for (let k = 0; k < 3; k++) boxL(Bt, G, -dw / 2 - 1.4 - k * 0.4, dw / 2 + 1.4 + k * 0.4, 0, 0.6 + k * 0.45, base - 0.18 * (k + 1), base - 0.18 * k, 1);
  const ry = base + Hn - Math.max(2.2, Hn * 0.16), rr = Math.min(1.8, Wn * 0.11);
  col(C.corn); disc(Bt, G, 0, ry, rr + 0.35, 0.1, 20); col(lin(0x23303d)); disc(Bt, G, 0, ry, rr, 0.16, 20);
  // окна по бокам нефа
  col(lin(0x23303d)); for (const s of [-1, 1]) for (let b = -d + 3.2; b < d - 2; b += 4.6) { const S = sub(N, s * w, b, s, 0); archQ(Bt, S, 0.9, 2.4, base + Hn * 0.42, 0.04); }
  // колокольня
  const Tc = sub(F, Wn / 2 - o.off + 0.4 + Cw / 2, d - Cw / 2 - 1.2, 0, 1), cw = Cw / 2, ytop = base + Hc;
  col(tint);
  for (const q of walls4(Cw, Cw)) wallL(St, Tc, q.a0, q.b0, q.a1, q.b1, found, ytop, 0, q.len / us, found / us, ytop / us);
  col(C.corn); band(Bt, Tc, Cw, Cw, 0.22, ytop - 4.6, ytop - 4.2); band(Bt, Tc, Cw, Cw, 0.3, ytop - 0.4, ytop);
  col(lin(0x15181b)); for (const q of walls4(Cw, Cw)) { const S = sub(Tc, (q.a0 + q.a1) / 2, (q.b0 + q.b1) / 2, q.na, q.nb); archQ(Bt, S, Cw * 0.42, 2.0, ytop - 3.9, 0.03); }
  // часы на колокольне
  { const S = sub(Tc, 0, cw, 0, 1); col(C.white); disc(Bt, S, 0, ytop - 6.4, 0.75, 0.05, 16); col(C.dark); boxL(Bt, S, -0.03, 0.03, 0.06, 0.1, ytop - 6.4, ytop - 5.85, 1); boxL(Bt, S, -0.03, 0.38, 0.06, 0.1, ytop - 6.43, ytop - 6.37, 1); }
  // шатёр колокольни и крест
  { const B = Sh(M.roof), e = cw + 0.35, ap = ytop + Cw * 0.9; col(lin(r.pick(P_ROOF)));
    for (const [a, b, c2, d2] of [[-e, e, e, e], [e, e, e, -e], [e, -e, -e, -e], [-e, -e, -e, e]]) tri(B, wp(Tc, a, b, ytop), wp(Tc, c2, d2, ytop), wp(Tc, 0, 0, ap), 0, 0, 2 * e / 2.2, 0, e / 2.2, Cw / 5.5);
    col(C.dark); boxL(Bt, Tc, -0.05, 0.05, -0.05, 0.05, ap - 0.2, ap + 1.6, 1); boxL(Bt, Tc, -0.45, 0.45, -0.05, 0.05, ap + 0.95, ap + 1.05, 1); }
  bAdd(W, N, w, d, found, base + Hn + 3); bAdd(W, Tc, cw, cw, found, ytop);
  W.extraTrees.push({ k: 'cypress', x: wp(N, -w - 3, d - 2, 0)[0], z: wp(N, -w - 3, d - 2, 0)[2], s: 13 }, { k: 'cypress', x: wp(N, -w - 3, -d + 3, 0)[0], z: wp(N, -w - 3, -d + 3, 0)[2], s: 15 });
}
// арка (прямоугольник с полукругом сверху) чуть впереди стены
function archQ(B, G, w, h, y, out) {
  const hw = w / 2; quad(B, wp(G, -hw, out, y), wp(G, hw, out, y), wp(G, hw, out, y + h), wp(G, -hw, out, y + h), 0, 0, 1, 0, 1, 1, 0, 1);
  const n = 8; for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI, a1 = (k + 1) / n * Math.PI; tri(B, wp(G, 0, out, y + h), wp(G, Math.cos(a0) * hw, out, y + h + Math.sin(a0) * hw), wp(G, Math.cos(a1) * hw, out, y + h + Math.sin(a1) * hw), 0, 0, 1, 0, 1, 1); }
}
function disc(B, G, a, y, r, out, n) { for (let k = 0; k < n; k++) { const a0 = k / n * 6.2832, a1 = (k + 1) / n * 6.2832; tri(B, wp(G, a, out, y), wp(G, a + Math.cos(a0) * r, out, y + Math.sin(a0) * r), wp(G, a + Math.cos(a1) * r, out, y + Math.sin(a1) * r), 0, 0, 1, 0, 1, 1); } }

// ---------- деревенский дом ----------
function vHouse(W, M, F, Wd, Dp, o, r) {
  CUR.x = F.x; CUR.z = F.z; CUR.s = [...o.shut, r() * 255 | 0];
  const yt = o.base + o.nfl * FH, ws = walls4(Wd, Dp), B = Sh(M.vil);
  let bay = o.ku;
  for (const w of ws) {
    const nb = Math.round(w.len / BAY), u0 = bay / 4, u1 = u0 + nb / 4;
    if (o.base - o.found > 0.03) { col(C.stone); wallL(Sh(M.trim), F, w.a0, w.b0, w.a1, w.b1, o.found, o.base + 0.02, 0, w.len / 2, 0, (o.base - o.found) / 2); }
    col(o.wall);
    wallL(B, F, w.a0, w.b0, w.a1, w.b1, o.base, o.base + FH, u0, u1, 0, 1 / 3);
    for (let f = 1; f < o.nfl; f++) wallL(B, F, w.a0, w.b0, w.a1, w.b1, o.base + f * FH, o.base + (f + 1) * FH, u0, u1, f + 1 / 3, f + 2 / 3);
    if (o.det && facing(W, F, w)) for (let j = 0; j < nb; j++) if (VLAY[0][(bay + j) % 4] === 'D') wallLantern(M, F, w, (j + 0.5) * BAY + 0.95, o.base + 2.0);
    bay += nb;
  }
  const tp = 0.36 + r() * 0.14;
  if (o.roof === 'flat') { flatRoof(M, F, Wd, Dp, yt, o.wall, 0.75, 0.22); }
  else if (o.roof === 'gable') { const along = Wd >= Dp, G = along ? F : frame(F.x, F.z, F.ax, F.az); gableRoof(M, G, along ? Wd : Dp, along ? Dp : Wd, yt, tp, 0.42, o.roofC, o.wall, o.ku / 4); }
  else hipRoof(M, F, Wd, Dp, yt, tp, 0.42, o.roofC);
  // труба
  if (o.roof !== 'flat' && r() < 0.75) { const a = (r() - 0.5) * (Wd - 2.4), b = (r() - 0.5) * (Dp - 2.4), yb = yt + Math.min(Wd / 2 - Math.abs(a), Dp / 2 - Math.abs(b)) * tp;
    col(o.wall.map(v => v * 0.92 | 0)); boxL(Sh(M.trim), F, a - 0.32, a + 0.32, b - 0.32, b + 0.32, yb - 0.4, yb + 1.3, 1); col(o.roofC); boxL(Sh(M.roof), F, a - 0.42, a + 0.42, b - 0.42, b + 0.42, yb + 1.3, yb + 1.42, 1); }
  bAdd(W, F, Wd / 2, Dp / 2, o.found, yt + Math.min(Wd, Dp) * 0.25);
}

// ---------- город ----------
function cityPart(W, M, r) {
  const roads = W.roads.filter(R => R.city), ctr = { x: -1000, z: -1950 };
  const inCity = (x, z) => x > CITY.x0 - 40 && x < CITY.x1 + 40 && z < CITY.z1 + 20;
  // собор на площади у набережной
  { const R = W.roadById.coast; let bi = 0, bd = 1e18; for (let i = 0; i <= R.n; i++) { const d = (R.x[i] + 1105) ** 2 + (R.z[i] + 2228) ** 2; if (d < bd) { bd = d; bi = i; } }
    const q = at(R, bi * R.step) || { x: R.x[bi], z: R.z[bi], y: R.y[bi], tx: R.tx[bi], tz: R.tz[bi] }, sd = q.tx < 0 ? -1 : 1, nx = -q.tz * sd, nz = q.tx * sd, Wn = 16, Dn = 34, Cw = 6.4, off = 3.6, set = 18, Wt = Wn + Cw + 0.8;
    const F = frame(q.x + nx * (R.hw + set + Dn / 2), q.z + nz * (R.hw + set + Dn / 2), -nx, -nz), s = site(W, F, Wt, Dn, { spread: 5, city: true }); SST.cath = s ? 'ok' : SST.last;
    if (s) { const base = q.y + 0.35; church(W, M, F, { Wn, Dn, Hn: 19, Hc: 40, Cw, off, base, found: s.found }, r);
      paveRect(W, M, F, -Wt / 2 - 6, Wt / 2 + 6, Dn / 2 - 0.5, Dn / 2 + set - 0.3, base - 0.02); bAdd(W, sub(F, 0, Dn / 2 + set / 2, 0, 1), Wt / 2 + 6, set / 2, -1e4, -1e4);
      for (const a of [-Wt / 2 - 3, Wt / 2 + 3]) for (const b of [Dn / 2 + 5, Dn / 2 + 12]) { const p = wp(F, a, b, 0); W.extraTrees.push({ k: 'palm', x: p[0], z: p[2], s: 1.05 }); } } }
  // высотки у пересечения бульвара и проспекта
  for (const [dx, dz, nfl, wd] of [[1, 1, 17, 21], [-1, -1, 14, 21], [-1, 1, 12, 17.5]]) {
    const set = 8, half = wd / 2, x = -950 + dx * (9.2 + set + half), z = -1765 + dz * (9.2 + set + half), F = frame(x, z, 0, -dz), s = site(W, F, wd, wd, { spread: 5, city: true });
    if (!s) continue; const base = s.base + 0.05; tower(W, M, F, wd, wd, nfl, base, s.found); paveRect(W, M, F, -half - set + 0.1, half + set - 0.1, -half - 4, half + set - 0.1, base - 0.03);
    bAdd(W, sub(F, 0, (set - 4) / 2, 0, 1), half + set, half + (set + 4) / 2, -1e4, -1e4);
  }
  // кварталы: сплошные фасады по обе стороны улиц
  const make = (R, coastSide) => (F, Wd, Dp, q) => {
    if (!inCity(F.x, F.z)) return false;
    const s = site(W, F, Wd, Dp, { pad: -0.12, spread: 4.5, coast: 30, city: true }); if (!s) return false;
    const d = Math.hypot(F.x - ctr.x, F.z - ctr.z), cw = 1 - ss(200, 750, d), pastel = coastSide || r() < 0.22;
    const nf = coastSide ? 3 + (r() * 2.4 | 0) : 3 + Math.floor(r() * 2.6 + cw * 2.6);
    cityHouse(W, M, F, Wd, Dp, { base: Math.max(q.y + (coastSide ? 0.16 : 0.06), s.base - 0.4), found: s.found, nf, gnd: true, det: true, roof: nf <= 5 && r() < 0.42 ? 'hip' : 'flat',
      wall: lin(r.pick(pastel ? P_PASTEL : P_CITY), 0.94 + r() * 0.1), shut: lin(r.pick(P_SHUT)), roofC: lin(r.pick(P_ROOF)), ku: r() * 4 | 0, kv: r() * 4 | 0, rg: r() * 2 | 0 }, r);
    return true;
  };
  for (const R of roads) for (const sd of [1, -1]) walk(R, sd, 2, R.len - 2, () => ({ nb: 3 + Math.floor(r() * 4.6), min: 2, nd: 4 + Math.floor(r() * 2.7), set: 0.04, gap: r() < 0.1 ? 2.5 + r() * 4 : 0, make: make(R, false) }));
  // набережная: северная сторона прибрежной дороги — тротуар-променад и пастельные дома
  { const R = W.roadById.coast; let s0 = -1, s1 = -1;
    for (let i = 0; i <= R.n; i++) if (R.x[i] > CITY.x0 && R.x[i] < CITY.x1) { if (s0 < 0) s0 = i * R.step; s1 = i * R.step; }
    if (s0 >= 0) { const q0 = at(R, (s0 + s1) / 2), sd = q0 && q0.tx < 0 ? -1 : 1;
      promenade(W, M, R, s0, s1, sd, 4.3);
      walk(R, sd, s0, s1, () => ({ nb: 3 + Math.floor(r() * 3.6), min: 2, nd: 4 + Math.floor(r() * 2), set: 4.35, gap: 0, make: make(R, true) })); } }
  // внутри кварталов — палаццо с внутренними дворами рядами вдоль переулков; за сеткой улиц — виллы с садами
  const XS = [-1560, -1260, -950, -650, -380], ZS = [-2105, -1935, -1765, -1595], IN = 31, CR = W.roadById.coast;
  const coastZ = (xa, xb) => { let m = -1e9; for (let i = 0; i <= CR.n; i++) if (CR.x[i] >= xa - 30 && CR.x[i] <= xb + 30) m = Math.max(m, CR.z[i]); return m; };
  for (let i = 0; i < XS.length - 1; i++) {
    const zb = [coastZ(XS[i], XS[i + 1]) + CR.hw + 4.35 + 16 + 2.5, ...ZS];
    for (let j = 0; j < zb.length - 1; j++) palazzi(W, M, XS[i] + IN, XS[i + 1] - IN, j ? zb[j] + IN : zb[0], zb[j + 1] - IN, ctr, r);
  }
  const core = (x, z) => x > XS[0] - 30 && x < XS[XS.length - 1] + 30 && z < ZS[ZS.length - 1] + 30;
  for (let z = -2350; z < CITY.z1 + 30; z += 30) for (let x = CITY.x0 - 40; x < CITY.x1 + 40; x += 30) {
    const px = x + (r() - 0.5) * 12, pz = z + (r() - 0.5) * 12;
    if (!inCity(px, pz) || core(px, pz) || coastD(px, pz) < 60 || r() < 0.42) continue;
    if (Math.hypot((px + 1770) / 190, (pz + 2150) / 165) < 1) continue;   // замковый холм — без построек
    const nb = 3 + (r() * 2 | 0), nd = 2 + (r() * 2 | 0), Wd = nb * BAY, Dp = nd * BAY, sg = r() < 0.5 ? 1 : -1;
    const F = r() < 0.5 ? frame(px, pz, 0, sg) : frame(px, pz, sg, 0), s = site(W, F, Wd, Dp, { pad: 2, gap: 4, spread: 2.4, coast: 40, city: true }); if (!s) continue;
    vHouse(W, M, F, Wd, Dp, villageOpts(s, r() < 0.6 ? P_PASTEL : P_VIL, false, r, 2 + (r() < 0.3 ? 1 : 0), false), r);
    for (let k = 0; k < 2; k++) { if (r() < 0.35) continue; const p = wp(F, (r() < 0.5 ? -1 : 1) * (Wd / 2 + 3 + r() * 3), (r() - 0.5) * Dp, 0); gardenTree(W, p[0], p[2], r); }
  }
  // фонари вдоль улиц (там же, где их свет на асфальте: шаг 28 м, по обе стороны) и пальмы на бульваре
  for (const R of roads) { const sp = R.T.lamps || 28;
    for (let s = 0; s <= R.len; s += sp) { const q = at(R, s); if (!q) continue;
      for (const sd of [1, -1]) { const nx = -q.tz * sd, nz = q.tx * sd, x = q.x + nx * (R.hw - 0.4), z = q.z + nz * (R.hw - 0.4);
        if (onRoad(W, x, z, 0.3, R) || inBld(x, z, 0.2)) continue; lampPost(M, x, z, q.y + 0.05, -nx, -nz); } }
    if (R.name === 'Бульвар Сольмара') for (let s = 14; s <= R.len; s += 28) { const q = at(R, s); if (!q) continue; for (const sd of [1, -1]) { const x = q.x - q.tz * sd * 7.6, z = q.z + q.tx * sd * 7.6; if (!onRoad(W, x, z, 0.5, R) && !inBld(x, z, 1)) W.extraTrees.push({ k: 'palm', x, z, s: 0.9 + r() * 0.2 }); } }
  }
}
function lampPost(M, x, z, y, fx, fz) {
  CUR.x = x; CUR.z = z; const G = frame(x, z, fx, fz), B = Dt(M.trim);
  col(C.pole); cyl(B, x, z, 0.08, y, y + 5.7, 6, 2, false); boxL(B, G, -0.16, 0.16, -0.16, 0.16, y, y + 0.7, 1); boxL(B, G, -0.04, 0.04, 0, 1.05, y + 5.55, y + 5.65, 1);
  boxL(B, G, -0.22, 0.22, 0.78, 1.22, y + 5.42, y + 5.52, 1);
  col(C.white); boxL(Dt(M.lamp, false), G, -0.17, 0.17, 0.83, 1.17, y + 4.95, y + 5.42, 1, false, true);
}
// променад вдоль дороги: плитка от края полотна на ширину wd, бордюр, у перекрёстков — разрыв
function promenade(W, M, R, s0, s1, sd, wd) {
  const B = Sh(M.pave), Bt = Sh(M.trim);
  for (let s = s0; s < s1; s += R.step) {
    const a = at(R, s), b = at(R, Math.min(s1, s + R.step)); if (!a || !b) continue;
    CUR.x = a.x; CUR.z = a.z;
    const ok = q => { for (const l of [R.hw + 0.5, R.hw + wd / 2, R.hw + wd - 0.3]) if (onRoad(W, q.x - q.tz * sd * l, q.z + q.tx * sd * l, 0.2, R)) return false; return true; };
    if (!ok(a) || !ok(b)) continue;
    const P = (q, l, y) => [q.x - q.tz * sd * l, y, q.z + q.tx * sd * l], ya = a.y + 0.14, yb = b.y + 0.14, i0 = R.hw, i1 = R.hw + wd;
    col(lin(0xffffff));
    if (sd < 0) quad(B, P(a, i0, ya), P(b, i0, yb), P(b, i1, yb), P(a, i1, ya), s / 4, 0, (s + R.step) / 4, 0, (s + R.step) / 4, wd / 4, s / 4, wd / 4);
    else quad(B, P(a, i1, ya), P(b, i1, yb), P(b, i0, yb), P(a, i0, ya), s / 4, wd / 4, (s + R.step) / 4, wd / 4, (s + R.step) / 4, 0, s / 4, 0);
    col(C.corn);
    if (sd > 0) quad(Bt, P(b, i0, b.y), P(a, i0, a.y), P(a, i0, ya), P(b, i0, yb), 0, 0, 1, 0, 1, 0.1, 0, 0.1); else quad(Bt, P(a, i0, a.y), P(b, i0, b.y), P(b, i0, yb), P(a, i0, ya), 0, 0, 1, 0, 1, 0.1, 0, 0.1);
    const ga = gH(W, ...P(a, i1, 0).filter((v, k) => k !== 1)), gb = gH(W, ...P(b, i1, 0).filter((v, k) => k !== 1)), lo = Math.min(ga, gb) - 0.3;
    if (lo < Math.min(ya, yb) - 0.05) { col(C.stone); if (sd > 0) quad(Bt, P(a, i1, lo), P(b, i1, lo), P(b, i1, yb), P(a, i1, ya), 0, 0, 1, 0, 1, 0.2, 0, 0.2); else quad(Bt, P(b, i1, lo), P(a, i1, lo), P(a, i1, ya), P(b, i1, yb), 0, 0, 1, 0, 1, 0.2, 0, 0.2); }
  }
}

// дерево в саду или во дворе (не на доме и не на дороге)
function gardenTree(W, x, z, r) {
  if (!SINK && (inBld(x, z, 1.4) || onRoad(W, x, z, 1.5))) return;
  const u = r(); W.extraTrees.push(u < 0.45 ? { k: 'olive', x, z, s: 0.38 + r() * 0.12 } : u < 0.72 ? { k: 'cypress', x, z, s: 9 + r() * 5 } : { k: 'palm', x, z, s: 0.75 + r() * 0.25 });
}
// ряды палаццо в прямоугольнике [X0, X1] × [Z0, Z1]: между ними переулки, участки вымощены
function palazzi(W, M, X0, X1, Z0, Z1, ctr, r) {
  const LANE = 6.4, MIN = 7;
  for (let z = Z0; Z1 - z >= MIN * BAY;) {
    let nd = Math.min(8 + (r() * 4 | 0), Math.floor((Z1 - z) / BAY)); const rz = Z1 - z - nd * BAY - LANE; if (rz < MIN * BAY) nd = Math.floor((Z1 - z) / BAY);
    for (let x = X0; X1 - x >= MIN * BAY;) {
      let nb = Math.min(8 + (r() * 7 | 0), Math.floor((X1 - x) / BAY)); const rx = X1 - x - nb * BAY - LANE; if (rx < MIN * BAY) nb = Math.floor((X1 - x) / BAY);
      lot(W, M, x + nb * BAY / 2, z + nd * BAY / 2, nb, nd, ctr, r);
      x += nb * BAY + LANE;
    }
    z += nd * BAY + LANE;
  }
}
function lot(W, M, cx, cz, nb, nd, ctr, r) {
  const Wd = nb * BAY, Dp = nd * BAY, F = frame(cx, cz, 0, r() < 0.5 ? 1 : -1), s = site(W, F, Wd, Dp, { pad: 0.3, gap: 1.2, spread: 2.8, coast: 40, city: true });
  if (!s) { for (let k = 0; k < 3; k++) if (r() < 0.6) gardenTree(W, cx + (r() - 0.5) * Wd, cz + (r() - 0.5) * Dp, r); return; }
  const d = Math.hypot(cx - ctr.x, cz - ctr.z), cw = 1 - ss(200, 750, d), pastel = r() < 0.2, nf = 3 + Math.floor(r() * 1.7 + cw * 1.8);
  const base = s.mx + 0.15;   // участок — терраса на высшей точке: ниже — каменный цоколь и подпорная стенка
  palazzoModel(W, M, F, nb, nd, { base, found: s.found, nf, pastel, lane: 3.2 }, r);
}
// палаццо: четыре крыла вокруг двора (мал для двора — сплошной дом), участок вымощен на lane м вокруг
function palazzoModel(W, M, F, nb, nd, q, r) {
  const Wd = nb * BAY, Dp = nd * BAY, nf = q.nf, base = q.base;
  const o = { base, found: q.found, nf, gnd: false, det: false, roof: q.roof || (r() < 0.62 ? 'hip' : 'flat'), wall: q.wall || lin(r.pick(q.pastel ? P_PASTEL : P_CITY), 0.92 + r() * 0.1),
    shut: lin(r.pick(P_SHUT)), roofC: lin(r.pick(P_ROOF)), ku: r() * 4 | 0, kv: r() * 4 | 0, rg: 0 };
  if (q.lane) paveRect(W, M, F, -Wd / 2 - q.lane, Wd / 2 + q.lane, -Dp / 2 - q.lane, Dp / 2 + q.lane, base - 0.03);
  const ndw = nb >= 12 && nd >= 11 ? 4 : 3;
  if (nb - 2 * ndw < 3 || nd - 2 * ndw < 2) { cityHouse(W, M, F, Wd, Dp, o, r); return; }   // мал для двора — сплошной дом
  const wd = ndw * BAY, ln = Dp - 2 * wd, sideNf = Math.max(2, nf - (r() < 0.65 ? 1 : 0));
  cityHouse(W, M, sub(F, 0, Dp / 2 - wd / 2, 0, 1), Wd, wd, o, r);
  cityHouse(W, M, sub(F, 0, -Dp / 2 + wd / 2, 0, -1), Wd, wd, { ...o, ku: (o.ku + 2) & 3 }, r);
  for (const sg of [-1, 1]) cityHouse(W, M, sub(F, sg * (Wd / 2 - wd / 2), 0, sg, 0), ln, wd, { ...o, nf: sideNf, ku: (o.ku + 1 + sg) & 3 }, r);
  if (r() < 0.85) { const p = wp(F, (r() - 0.5) * (Wd - 2 * wd - 5), (r() - 0.5) * (ln - 5), 0); gardenTree(W, p[0], p[2], r); }
}

// ---------- деревни ----------
function villagePart(W, M, T, r) {
  const coastV = !!T.coast, roads = W.roads.filter(R => R.type !== 'mw' && R.type !== 'track' && !R.city), placed = [];
  const pal = coastV ? P_PASTEL : P_VIL, near = (x, z) => Math.hypot(x - T.x, z - T.z) / T.r;
  // церковь: у ближайшей к центру дороги
  { let best = null, bd = 1e18;
    for (const R of roads) for (let i = 0; i <= R.n; i += 2) { const d = (R.x[i] - T.x) ** 2 + (R.z[i] - T.z) ** 2; if (d < bd) { bd = d; best = [R, i]; } }
    if (best) { const [R, i0] = best;
      for (const di of [0, 12, -12, 24, -24, 36, -36]) { let ok = false; const i = clamp(i0 + di, 0, R.n);
        for (const sd of [1, -1]) { const q = at(R, i * R.step); if (!q) continue; const nx = -q.tz * sd, nz = q.tx * sd, Wn = 9.6, Dn = 19.2, Cw = 4.2, set = 7, Wt = Wn + Cw + 0.6;
          const F = frame(q.x + nx * (R.hw + set + Dn / 2), q.z + nz * (R.hw + set + Dn / 2), -nx, -nz), s = site(W, F, Wt, Dn, { spread: 4, pad: 1 }); if (!s) continue;
          church(W, M, F, { Wn, Dn, Hn: 9.5, Hc: 20 + r() * 5, Cw, off: 2.4, base: s.base + 0.25, found: s.found }, r);
          paveRect(W, M, F, -Wt / 2 - 2, Wt / 2 + 2, Dn / 2 - 0.5, Dn / 2 + set - 0.5, s.base + 0.22); bAdd(W, sub(F, 0, Dn / 2 + set / 2, 0, 1), Wt / 2 + 2, set / 2, -1e4, -1e4); ok = true; break; }
        if (ok) break; } } }
  // дома вдоль дорог: чем ближе к центру, тем плотнее
  for (const R of roads) {
    let i = 0;
    while (i <= R.n) { if (near(R.x[i], R.z[i]) > 0.92) { i++; continue; } let j = i; while (j < R.n && near(R.x[j + 1], R.z[j + 1]) <= 0.92) j++;
      const s0 = i * R.step, s1 = j * R.step;
      for (const sd of [1, -1]) walk(R, sd, s0, s1, (s) => { const q = at(R, s); if (!q) return null; const k = near(q.x, q.z), p = 0.95 * (1 - ss(0.3, 0.9, k)); if (r() > p) return null;
        return { nb: 2 + (r() * 2.7 | 0), min: 2, nd: 2 + (r() * 1.8 | 0), set: 1.2 + r() * 2.6, gap: 1.2 + r() * 5 * (0.4 + k), make: (F, Wd, Dp) => {
          const s = site(W, F, Wd, Dp, { pad: 0.6, gap: 0.8, spread: 3.2 }); if (!s) return false;
          vHouse(W, M, F, Wd, Dp, villageOpts(s, pal, coastV, r, 1 + (r() < 0.75 ? 1 : 0) + (k < 0.4 && r() < 0.35 ? 1 : 0), true), r); placed.push({ F, Wd, Dp, k }); return true; } }; });
      i = j + 1; }
  }
  // второй ряд у центра
  for (const h of placed) { if (h.k > 0.6 || r() > 0.65) continue;
    const nb = 2 + (r() * 2.5 | 0), nd = 2 + (r() * 1.6 | 0), Wd = nb * BAY, Dp = nd * BAY, back = h.Dp / 2 + 2.5 + r() * 5 + Dp / 2, sh = (r() - 0.5) * 4;
    const p = wp(h.F, sh, -back, 0), F = frame(p[0], p[2], h.F.fx, h.F.fz), s = site(W, F, Wd, Dp, { pad: 1.2, gap: 1.2, spread: 3.2 }); if (!s) continue;
    vHouse(W, M, F, Wd, Dp, villageOpts(s, pal, coastV, r, 1 + (r() < 0.7 ? 1 : 0), false), r); }
}
function villageOpts(s, pal, coastV, r, nfl, det) {
  const u = r(), roof = coastV ? (u < 0.4 ? 'flat' : u < 0.8 ? 'hip' : 'gable') : (u < 0.12 ? 'flat' : u < 0.66 ? 'hip' : 'gable');
  return { base: s.base, found: s.found, nfl, roof, det, wall: lin(r.pick(pal), 0.93 + r() * 0.1), shut: lin(r.pick(P_SHUT)), roofC: lin(r.pick(P_ROOF)), ku: r() * 4 | 0 };
}
// хутора у просёлков: дом с пристройкой, пара кипарисов
function farmsPart(W, M, r) {
  for (const R of W.roads) {
    if (R.type === 'mw' || R.type === 'track' || R.city) continue;
    for (let s = 120 + r() * 200; s < R.len - 60; s += 200 + r() * 260) {
      const q = at(R, s); if (!q) continue;
      if (villageW(q.x, q.z) > 0.02 || (q.x > CITY.x0 - 300 && q.x < CITY.x1 + 300 && q.z < CITY.z1 + 300) || gH(W, q.x, q.z) > 320 || forestW(q.x, q.z, gH(W, q.x, q.z)) > 0.2) continue;
      const sd = r() < 0.5 ? 1 : -1, nb = 3 + (r() * 1.6 | 0), nd = 2 + (r() * 1.4 | 0), Wd = nb * BAY, Dp = nd * BAY, set = 7 + r() * 8, nx = -q.tz * sd, nz = q.tx * sd;
      const F = frame(q.x + nx * (R.hw + set + Dp / 2), q.z + nz * (R.hw + set + Dp / 2), -nx, -nz), st = site(W, F, Wd, Dp, { pad: 1.5, gap: 3, spread: 2.6 }); if (!st) continue;
      const o = { base: st.base, found: st.found, nfl: 2, roof: r() < 0.7 ? 'hip' : 'gable', det: true, wall: lin(r.pick(P_FARM), 0.92 + r() * 0.12), shut: lin(r.pick(P_SHUT)), roofC: lin(r.pick(P_ROOF)), ku: r() * 4 | 0 };
      vHouse(W, M, F, Wd, Dp, o, r);
      if (r() < 0.5) { const aw = 2 * BAY, sdA = r() < 0.5 ? 1 : -1, p = wp(F, sdA * (Wd / 2 + aw / 2), -0.4, 0), G = frame(p[0], p[2], F.fx, F.fz), s2 = site(W, G, aw, Dp - 0.8, { pad: 1, gap: -0.3, spread: 2.6 });
        if (s2) vHouse(W, M, G, aw, Dp - 0.8, { ...o, base: Math.min(st.base, s2.base), found: s2.found, nfl: 1, roof: 'gable', ku: r() * 4 | 0 }, r); }
      for (const a of [-Wd / 2 - 3.5, Wd / 2 + 3.5]) { if (r() < 0.35) continue; const p = wp(F, a, Dp / 2 + 1.5, 0); W.extraTrees.push({ k: 'cypress', x: p[0], z: p[2], s: 11 + r() * 5 }); }
    }
  }
}

// ---------- крепость на холме над портом ----------
function castlePart(W, M, r) { castleModel(W, M, -1770, -2150, r); }
function castleModel(W, M, cx, cz, r) {
  const top = gTop(W, cx, cz), us = 6.4; CUR.x = cx; CUR.z = cz; CUR.s = [128, 128, 128, 0];
  const St = Sh(M.stn), Bt = Sh(M.trim), tint = lin(0xf3e3c6), n = 9, pts = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + 0.3, rr = 46 + 7 * Math.sin(k * 2.3); const x = cx + Math.cos(a) * rr * 1.12, z = cz + Math.sin(a) * rr * 0.9; pts.push([x, z, gTop(W, x, z)]); }
  const merlons = (F, len, y) => { for (let a = -len / 2 + 0.8; a < len / 2 - 0.6; a += 2.5) boxL(St, F, a, a + 1.3, -1.1, 1.1, y, y + 1.0, us); };
  for (let k = 0; k < n; k++) {
    const [x0, z0, h0] = pts[k], [x1, z1, h1] = pts[(k + 1) % n], dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    let nx = -dz / len, nz = dx / len; if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
    const Fo = frame(mx, mz, nx, nz);   // f — наружу
    const yt = Math.max(h0, h1) + 8, yb = Math.min(h0, h1) - 2.5;
    col(tint); boxL(St, Fo, -len / 2, len / 2, -1.1, 1.1, yb, yt, us); merlons(Fo, len, yt);
    bAdd(W, Fo, len / 2, 1.1, yb, yt + 1);
  }
  for (const [x, z, h] of pts) { col(tint); cyl(St, x, z, 4.4, h - 3, h + 12.5, 14, us); col(C.corn); cyl(Bt, x, z, 4.8, h + 12.5, h + 13.1, 14, 2);
    col(tint); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, F = frame(x + Math.cos(a) * 4.2, z + Math.sin(a) * 4.2, Math.cos(a), Math.sin(a)); boxL(St, F, -0.7, 0.7, -0.5, 0.5, h + 13.1, h + 14.2, us); }
    bAdd(W, frame(x, z, 0, 1), 4.4, 4.4, h - 3, h + 14); }
  // донжон
  const K = frame(cx, cz, 0, -1), kw = 7, ky = top + 20;
  col(tint); boxL(St, K, -kw, kw, -kw, kw, top - 4, ky, us); col(C.corn); band(Bt, K, 2 * kw, 2 * kw, 0.35, ky - 0.5, ky);
  col(tint); for (const w of walls4(2 * kw, 2 * kw)) { const G = sub(K, (w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2, w.na, w.nb); for (let a = -kw + 0.6; a < kw - 0.5; a += 2.4) boxL(St, G, a, a + 1.2, -0.9, 0.1, ky, ky + 1.1, us); }
  col(lin(0x15181b)); for (const w of walls4(2 * kw, 2 * kw)) { const G = sub(K, (w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2, w.na, w.nb); for (const a of [-3, 3]) archQ(Bt, sub(G, a, 0, 0, 1), 0.7, 1.6, ky - 6, 0.03); }
  bAdd(W, K, kw, kw, top - 4, ky + 1);
  for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = 62 + r() * 30, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 0.85; if (gTop(W, x, z) > SEA_Y + 4) { const cy = r() < 0.6; W.extraTrees.push({ k: cy ? 'cypress' : 'olive', x, z, s: cy ? 11 + r() * 5 : 0.42 + r() * 0.1 }); } }
}

// склоны замкового холма: оливы, кусты, кипарисы (холм в черте города — общий разброс флоры сюда не заходит)
function castleGreen(W, r) {
  const cx = -1770, cz = -2150;
  for (let k = 0; k < 170; k++) {
    const a = r() * 6.2832, d = 0.4 + r() * 0.62, x = cx + Math.cos(a) * 185 * d, z = cz + Math.sin(a) * 160 * d;
    if (Math.hypot((x - cx) / 1.12, (z - cz) / 0.9) < 62 || gH(W, x, z) < SEA_Y + 4 || coastD(x, z) < 25 || inBld(x, z, 2) || onRoad(W, x, z, 2.5)) continue;
    const u = r(); W.extraTrees.push(u < 0.5 ? { k: 'bush', x, z, s: 1 + r() * 1.3 } : u < 0.86 ? { k: 'olive', x, z, s: 0.38 + r() * 0.14 } : { k: 'cypress', x, z, s: 10 + r() * 5 });
  }
}

// ---------- сетки ----------
function flush(W) {
  let tris = 0;
  for (const B of BUFS.values()) {
    if (!B.n) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(B.P.slice(0, B.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(B.N.slice(0, B.n * 3), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(B.U.slice(0, B.n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(B.Cl.slice(0, B.n * 3), 3, true));
    g.setAttribute('aShut', new THREE.BufferAttribute(B.S.slice(0, B.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(B.n > 65000 ? B.I.slice(0, B.ni) : Uint16Array.from(B.I.subarray(0, B.ni)), 1));
    g.computeBoundingSphere();
    const me = new THREE.Mesh(g, B.mat); me.castShadow = B.shadow; me.receiveShadow = true; W.group.add(me);
    W.big.push({ o: me, x: B.x, z: B.z, far: B.far });
    if (B.size < 1024 || coastD(B.x, B.z) > 450) W.reflHide.push(me);
    tris += B.ni / 3;
  }
  BUFS.clear();
  return tris;
}

export function buildTowns(W) {
  const t0 = performance.now();
  BUFS.clear(); BG.clear(); STAMP = 0; for (const k in SST) delete SST[k];
  W.bld = []; W.bg = BG; W.extraTrees = []; W.big = W.big || []; W.reflHide = W.reflHide || [];
  const M = W.bmats = makeMats(W), r = rng(5151);
  castlePart(W, M, r);
  cityPart(W, M, r);
  for (const T of TOWNS) if (T.kind === 'village') villagePart(W, M, T, r);
  farmsPart(W, M, r);
  castleGreen(W, r);
  const tris = flush(W);
  W.noFlora = (x, z) => inBld(x, z, 1.6);
  W.townStats = { houses: W.bld.length, tris, ms: Math.round(performance.now() - t0), no: { ...SST } };
}
// столкновение круга (машины) с постройками: выталкивание по оси наименьшего проникновения
export function bldCollide(W, cx, cz, rad, yRef, push) {
  const L = W.bg && W.bg.get(Math.floor((cz + HALF) / BGS) * 1000 + Math.floor((cx + HALF) / BGS)); if (!L) return;
  for (const b of L) {
    if (b.y1 < -1e3 || (yRef !== undefined && (yRef < b.y0 - 3 || yRef > b.y1))) continue;
    const dx = cx - b.x, dz = cz - b.z, la = dx * b.ax + dz * b.az, lb = dx * b.fx + dz * b.fz, pa = b.hw + rad - Math.abs(la), pb = b.hd + rad - Math.abs(lb);
    if (pa <= 0 || pb <= 0) continue;
    if (pa < pb) { const s = la < 0 ? -1 : 1; push(b.ax * s, b.az * s, pa, 0.9); } else { const s = lb < 0 ? -1 : 1; push(b.fx * s, b.fz * s, pb, 0.9); }
  }
}

// ---------- набор моделей для конструктора карты ----------
// capture(W, fn): всё, что fn построит, попадает в отдельные буферы по материалам (Map uuid → буфер) — без участков,
// без проверок места; W — «пустой мир»: flat — высота земли, facing(F, w) — какая стена смотрит на улицу
export function capture(W, fn) {
  const prev = SINK; SINK = new Map(); const c0 = CUR.c, s0 = CUR.s;
  try { fn(); return SINK; } finally { SINK = prev; CUR.c = c0; CUR.s = s0; }
}
export const KIT = { makeMats, cityHouse, tower, church, vHouse, palazzoModel, castleModel, lampPost, paveRect, frame, sub, wp, lin, col, quad, boxL, cyl, band, walls4, wallL, tri, hipRoof, flatRoof, archQ, disc, Sh, Dt,
  BAY, FH, GH, C, P_CITY, P_PASTEL, P_VIL, P_FARM, P_ROOF, P_SHUT, P_AWN, P_STONE, villageOpts };
