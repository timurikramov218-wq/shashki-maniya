// Конструктор карты — дорожные знаки: все щиты нарисованы кодом на одном холсте (ячейки 256 × 256), у каждого знака —
// стойка, лицевая и обратная сторона одной геометрией и одним материалом, поэтому сотни знаков почти ничего не стоят.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once } from '../mem.js';

const N = 8, C = 256, RED = '#d0121b', BLUE = '#0b57a4', GREEN = '#0a7a43', INK = '#111418', YEL = '#ffc400';
const F = (px, w = 700) => `${w} ${px}px "Arial Narrow", Arial, "Helvetica Neue", sans-serif`;
const SPEEDS = [20, 30, 40, 50, 60, 70, 80, 90, 110, 130];

// ---------- рисование ----------
const poly = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
// многоугольник со скруглёнными углами
function rpoly(g, P, r) { g.beginPath(); const n = P.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const s = m(P[n - 1], P[0]); g.moveTo(...s); for (let i = 0; i < n; i++) g.arcTo(...P[i], ...m(P[i], P[(i + 1) % n]), r); g.closePath(); }
const fill = (g, c) => { g.fillStyle = c; g.fill(); };
const disc = (g, r, c) => { g.beginPath(); g.arc(128, 128, r, 0, 7); fill(g, c); };
const TRI = [[128, 14], [250, 226], [6, 226]], TRI2 = [[128, 52], [214, 203], [42, 203]];
const flip = P => P.map(([x, y]) => [x, 256 - y]);
const text = (g, s, y, px, c = INK, w = 800) => { g.fillStyle = c; g.font = F(px, w); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, y, 220); };
const line = (g, P, w, c = INK, cap = 'butt') => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = w; g.strokeStyle = c; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); };
// стрелка: ломаная с наконечником
function arrow(g, P, w, c = '#fff', h = 2.3) {
  const a = P[P.length - 2], b = P[P.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l, H = w * h, e = [b[0] - dx * H * 0.8, b[1] - dy * H * 0.8];
  line(g, [...P.slice(0, -1), [e[0] + dx, e[1] + dy]], w, c); poly(g, [b, [e[0] - dy * H * 0.72, e[1] + dx * H * 0.72], [e[0] + dy * H * 0.72, e[1] - dx * H * 0.72]]); fill(g, c);
}
function man(g, x, y, s, c = INK) {   // идущий человек
  g.beginPath(); g.arc(x + 2 * s, y - 40 * s, 9 * s, 0, 7); fill(g, c);
  line(g, [[x, y - 26 * s], [x - 2 * s, y + 4 * s]], 13 * s, c, 'round'); line(g, [[x - 2 * s, y + 4 * s], [x + 14 * s, y + 22 * s], [x + 18 * s, y + 42 * s]], 9 * s, c, 'round'); line(g, [[x - 2 * s, y + 4 * s], [x - 8 * s, y + 24 * s], [x - 22 * s, y + 40 * s]], 9 * s, c, 'round');
  line(g, [[x, y - 26 * s], [x + 18 * s, y - 8 * s], [x + 27 * s, y - 14 * s]], 6 * s, c, 'round'); line(g, [[x, y - 26 * s], [x - 18 * s, y - 12 * s], [x - 20 * s, y + 2 * s]], 6 * s, c, 'round');
}
function carBack(g, x, y, s, c = INK) { rpoly(g, [[x - 28 * s, y + 22 * s], [x - 28 * s, y - 4 * s], [x - 20 * s, y - 24 * s], [x + 20 * s, y - 24 * s], [x + 28 * s, y - 4 * s], [x + 28 * s, y + 22 * s]], 6 * s); fill(g, c); g.fillStyle = c; g.fillRect(x - 25 * s, y + 18 * s, 11 * s, 13 * s); g.fillRect(x + 14 * s, y + 18 * s, 11 * s, 13 * s); }
const cut = (g, fn) => { g.save(); g.globalCompositeOperation = 'destination-out'; fn(); g.restore(); };
// основы щитов
const B = {
  warn: g => { rpoly(g, TRI, 16); fill(g, '#fff'); rpoly(g, [[128, 20], [244, 222], [12, 222]], 14); fill(g, RED); rpoly(g, TRI2, 6); fill(g, '#fff'); },
  ban: g => { disc(g, 122, '#fff'); disc(g, 118, RED); disc(g, 88, '#fff'); },
  must: g => { disc(g, 122, '#fff'); disc(g, 117, BLUE); },
  stopb: g => { disc(g, 122, '#fff'); disc(g, 118, RED); disc(g, 91, BLUE); },
  sq: (g, c = BLUE) => { rpoly(g, [[10, 10], [246, 10], [246, 246], [10, 246]], 18); fill(g, '#fff'); rpoly(g, [[17, 17], [239, 17], [239, 239], [17, 239]], 13); fill(g, c); },
};
const slash = g => { g.save(); g.beginPath(); g.arc(128, 128, 104, 0, 7); g.clip(); line(g, [[40, 40], [216, 216]], 24, RED); g.restore(); };
const service = (g, fn) => { B.sq(g); rpoly(g, [[50, 40], [206, 40], [206, 216], [50, 216]], 6); fill(g, '#fff'); fn(g); };

// ключ: [название, форма щита (для обратной стороны), рисунок, размер щита в метрах, { v — варианты }]
const S = {
  stop: ['Стоп', 'oct', g => { const P = r => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + i * Math.PI / 4; return [128 + Math.cos(a) * r, 128 + Math.sin(a) * r]; }); poly(g, P(126)); fill(g, '#fff'); poly(g, P(117)); fill(g, RED); text(g, 'STOP', 132, 92, '#fff', 900); }, 1],
  yield: ['Уступи дорогу', 'inv', g => { rpoly(g, flip(TRI), 16); fill(g, '#fff'); rpoly(g, flip([[128, 20], [244, 222], [12, 222]]), 14); fill(g, RED); rpoly(g, flip(TRI2), 6); fill(g, '#fff'); }, 1.05],
  main: ['Главная дорога', 'dia', g => { const P = r => [[128, 128 - r], [128 + r, 128], [128, 128 + r], [128 - r, 128]]; rpoly(g, P(124), 12); fill(g, INK); rpoly(g, P(119), 11); fill(g, '#fff'); rpoly(g, P(86), 8); fill(g, INK); rpoly(g, P(82), 7); fill(g, YEL); }, 1],
  speed: ['Ограничение скорости', 'cir', (g, v) => { B.ban(g); text(g, String(SPEEDS[v]), 134, SPEEDS[v] > 99 ? 92 : 116, INK, 900); }, 1, { v: SPEEDS.length, d: 4, vals: SPEEDS }],
  speedend: ['Конец ограничений', 'cir', g => { disc(g, 122, INK); disc(g, 117, '#fff'); for (let i = -2; i <= 2; i++) line(g, [[52 + i * 13, 204 + i * 13], [204 + i * 13, 52 + i * 13]].map(([x, y]) => [x, y]), 5.5, INK); g.globalCompositeOperation = 'destination-in'; disc(g, 122, '#fff'); g.globalCompositeOperation = 'source-over'; }, 1],
  noentry: ['Въезд запрещён', 'cir', g => { disc(g, 122, '#fff'); disc(g, 117, RED); g.fillStyle = '#fff'; g.fillRect(42, 104, 172, 48); }, 1],
  noway: ['Движение запрещено', 'cir', g => B.ban(g), 1],
  noover: ['Обгон запрещён', 'cir', g => { B.ban(g); carBack(g, 94, 128, 1.02, RED); carBack(g, 162, 128, 1.02, INK); }, 1],
  noturn: ['Разворот запрещён', 'cir', g => { B.ban(g); arrow(g, [[156, 190], [156, 104], [146, 82], [128, 74], [110, 82], [100, 104], [100, 176]], 17, INK); slash(g); }, 1],
  nostop: ['Остановка запрещена', 'cir', g => { B.stopb(g); g.save(); g.beginPath(); g.arc(128, 128, 104, 0, 7); g.clip(); line(g, [[40, 40], [216, 216]], 24, RED); line(g, [[216, 40], [40, 216]], 24, RED); g.restore(); }, 1],
  nopark: ['Стоянка запрещена', 'cir', g => { B.stopb(g); slash(g); }, 1],
  straight: ['Только прямо', 'cir', g => { B.must(g); arrow(g, [[128, 212], [128, 40]], 30); }, 1],
  right: ['Только направо', 'cir', g => { B.must(g); arrow(g, [[98, 206], [98, 112], [214, 112]], 28); }, 1],
  left: ['Только налево', 'cir', g => { B.must(g); arrow(g, [[158, 206], [158, 112], [42, 112]], 28); }, 1],
  keepr: ['Объезд справа', 'cir', g => { B.must(g); arrow(g, [[64, 64], [194, 194]], 30); }, 1],
  round: ['Круговое движение', 'cir', g => { B.must(g); for (let k = 0; k < 3; k++) { const a0 = -Math.PI / 2 + k * Math.PI * 2 / 3, P = []; for (let i = 0; i <= 10; i++) { const a = a0 - i / 10 * 1.72; P.push([128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62]); } arrow(g, P, 19); } }, 1],
  zebra: ['Пешеходный переход', 'sq', g => { B.sq(g); poly(g, [[128, 34], [222, 206], [34, 206]]); fill(g, '#fff'); man(g, 128, 138, 1.05); for (let i = 0; i < 5; i++) { poly(g, [[62 + i * 29, 184], [75 + i * 29, 184], [73 + i * 31, 200], [56 + i * 31, 200]]); fill(g, INK); } }, 0.95],
  park: ['Парковка', 'sq', g => { B.sq(g); text(g, 'P', 138, 210, '#fff', 800); }, 0.95],
  oneway: ['Одностороннее движение', 'sq', g => { B.sq(g); arrow(g, [[128, 218], [128, 38]], 44, '#fff', 2.1); }, 0.95],
  dead: ['Тупик', 'sq', g => { B.sq(g); g.fillStyle = '#fff'; g.fillRect(110, 92, 36, 128); g.fillStyle = RED; g.fillRect(70, 52, 116, 40); }, 0.95],
  tun: ['Туннель', 'sq', g => { B.sq(g); g.beginPath(); g.moveTo(34, 206); g.lineTo(34, 128); g.arc(128, 128, 94, Math.PI, 0); g.lineTo(222, 206); g.closePath(); fill(g, '#fff'); g.beginPath(); g.moveTo(62, 206); g.lineTo(62, 132); g.arc(128, 132, 66, Math.PI, 0); g.lineTo(194, 206); g.closePath(); fill(g, INK); poly(g, [[118, 206], [126, 128], [130, 128], [138, 206]]); fill(g, '#fff'); }, 0.95],
  mway: ['Автострада', 'sq', g => { B.sq(g, GREEN); poly(g, [[66, 214], [104, 60], [120, 60], [112, 214]]); fill(g, '#fff'); poly(g, [[190, 214], [152, 60], [136, 60], [144, 214]]); fill(g, '#fff'); g.fillStyle = '#fff'; g.fillRect(40, 92, 176, 17); g.fillRect(52, 92, 12, 34); g.fillRect(192, 92, 12, 34); }, 1.05],
  bus: ['Остановка автобуса', 'sq', g => { B.sq(g); rpoly(g, [[52, 34], [204, 34], [204, 222], [52, 222]], 6); fill(g, '#fff'); rpoly(g, [[76, 66], [180, 66], [180, 174], [76, 174]], 10); fill(g, INK); g.fillStyle = '#fff'; g.fillRect(86, 80, 84, 46); g.beginPath(); g.arc(94, 154, 8, 0, 7); g.arc(162, 154, 8, 0, 7); g.fill(); g.fillStyle = INK; g.fillRect(84, 172, 18, 20); g.fillRect(154, 172, 18, 20); }, 0.95],
  fuel: ['Заправка', 'sq', g => service(g, () => { g.fillStyle = INK; rpoly(g, [[84, 70], [146, 70], [146, 192], [84, 192]], 6); fill(g, INK); g.fillStyle = '#fff'; g.fillRect(94, 82, 42, 32); line(g, [[146, 128], [162, 134], [162, 172], [174, 172], [174, 104], [158, 86]], 8, INK); }), 0.95],
  food: ['Кафе', 'sq', g => service(g, () => { line(g, [[106, 64], [106, 194]], 12, INK, 'round'); for (const x of [90, 106, 122]) line(g, [[x, 62], [x, 100]], 7, INK, 'round'); line(g, [[90, 102], [122, 102]], 10, INK, 'round'); poly(g, [[146, 62], [166, 82], [166, 130], [152, 130], [152, 196], [140, 196], [140, 62]]); fill(g, INK); }), 0.95],
  hosp: ['Больница', 'sq', g => service(g, () => { g.fillStyle = RED; g.fillRect(108, 68, 40, 120); g.fillRect(68, 108, 120, 40); }), 0.95],
  cam: ['Камера скорости', 'sq', g => service(g, () => { rpoly(g, [[70, 92], [150, 92], [150, 158], [70, 158]], 8); fill(g, INK); poly(g, [[150, 116], [188, 98], [188, 152], [150, 134]]); fill(g, INK); line(g, [[110, 158], [110, 196]], 12, INK); }), 0.95],
  danger: ['Опасность', 'tri', g => { B.warn(g); poly(g, [[116, 86], [140, 86], [134, 156], [122, 156]]); fill(g, INK); g.beginPath(); g.arc(128, 178, 11, 0, 7); fill(g, INK); }, 1.1],
  curver: ['Поворот направо', 'tri', g => { B.warn(g); arrow(g, [[106, 192], [106, 146], [120, 128], [162, 128]], 14, INK, 2.2); }, 1.1],
  curvel: ['Поворот налево', 'tri', g => { B.warn(g); arrow(g, [[150, 192], [150, 146], [136, 128], [94, 128]], 14, INK, 2.2); }, 1.1],
  wind: ['Извилистая дорога', 'tri', g => { B.warn(g); arrow(g, [[112, 194], [112, 172], [146, 148], [146, 130], [128, 112], [128, 80]], 13, INK, 2.2); }, 1.1],
  steep: ['Крутой спуск', 'tri', g => { B.warn(g); poly(g, [[70, 130], [70, 192], [186, 192]]); fill(g, INK); g.save(); g.translate(142, 136); g.rotate(0.49); g.fillStyle = INK; g.font = F(34, 800); g.textAlign = 'center'; g.fillText('12%', 0, 4); g.restore(); }, 1.1],
  cross: ['Перекрёсток', 'tri', g => { B.warn(g); line(g, [[96, 112], [160, 186]], 17); line(g, [[160, 112], [96, 186]], 17); }, 1.1],
  lights: ['Светофор', 'tri', g => { B.warn(g); rpoly(g, [[108, 92], [148, 92], [148, 194], [108, 194]], 10); fill(g, INK); [['#e8202a', 110], ['#ffc21a', 143], ['#18a558', 176]].forEach(([c, y]) => { g.beginPath(); g.arc(128, y, 13, 0, 7); fill(g, c); }); }, 1.1],
  works: ['Дорожные работы', 'tri', g => { B.warn(g); g.fillStyle = YEL; rpoly(g, TRI2, 6); fill(g, YEL); g.beginPath(); g.arc(116, 104, 10, 0, 7); fill(g, INK); line(g, [[112, 120], [100, 150]], 15, INK, 'round'); line(g, [[100, 150], [116, 170], [110, 194]], 9, INK, 'round'); line(g, [[100, 150], [88, 172], [78, 194]], 9, INK, 'round'); line(g, [[112, 124], [132, 144], [150, 172]], 6, INK, 'round'); poly(g, [[146, 194], [168, 160], [192, 194]]); fill(g, INK); }, 1.1],
  kids: ['Дети', 'tri', g => { B.warn(g); man(g, 108, 152, 0.86); man(g, 150, 160, 0.68); }, 1.1],
  deer: ['Дикие животные', 'tri', g => { B.warn(g); line(g, [[96, 158], [142, 140]], 22, INK, 'round'); line(g, [[142, 138], [158, 112]], 12, INK, 'round'); line(g, [[158, 112], [174, 118]], 11, INK, 'round'); line(g, [[156, 106], [148, 88], [156, 74]], 4.5, INK, 'round'); line(g, [[158, 106], [168, 92], [164, 78]], 4.5, INK, 'round'); line(g, [[94, 164], [78, 192]], 7, INK, 'round'); line(g, [[102, 164], [104, 194]], 7, INK, 'round'); line(g, [[138, 148], [166, 176]], 7, INK, 'round'); line(g, [[134, 150], [146, 184]], 7, INK, 'round'); }, 1.1],
  slip: ['Скользкая дорога', 'tri', g => { B.warn(g); g.save(); g.translate(128, 122); g.rotate(-0.14); carBack(g, 0, 0, 0.82); g.restore(); for (const x of [106, 142]) line(g, [[x, 152], [x + 12, 162], [x - 6, 174], [x + 8, 186], [x, 196]], 6, INK, 'round'); }, 1.1],
  bump: ['Искусственная неровность', 'tri', g => { B.warn(g); g.beginPath(); g.moveTo(66, 186); g.quadraticCurveTo(98, 186, 104, 164); g.quadraticCurveTo(128, 128, 152, 164); g.quadraticCurveTo(158, 186, 190, 186); g.closePath(); fill(g, INK); }, 1.1],
  narrow: ['Сужение дороги', 'tri', g => { B.warn(g); line(g, [[94, 192], [94, 158], [112, 136], [112, 98]], 13); line(g, [[162, 192], [162, 158], [144, 136], [144, 98]], 13); }, 1.1],
  stones: ['Падение камней', 'tri', g => { B.warn(g); poly(g, [[74, 192], [74, 96], [98, 118], [104, 150], [122, 168], [128, 192]]); fill(g, INK); for (const [x, y, r] of [[128, 118, 9], [148, 146, 11], [140, 174, 9], [168, 182, 10], [116, 138, 6]]) { poly(g, [[x - r, y], [x - r * 0.3, y - r], [x + r, y - r * 0.4], [x + r * 0.7, y + r * 0.8], [x - r * 0.6, y + r * 0.9]]); fill(g, INK); } }, 1.1],
};
// обратные стороны (серый металл) и чистый металл для стоек
const BACK = { oct: S.stop[2], inv: S.yield[2], dia: S.main[2], cir: g => disc(g, 122, '#fff'), sq: g => B.sq(g), tri: g => { rpoly(g, TRI, 16); fill(g, '#fff'); } };

export const SIGNS = {};   // k → { name, v, d, vals }
for (const [k, [name, , , , o]] of Object.entries(S)) SIGNS['s_' + k] = { name, ...(o || {}) };

let A = null;   // холст, материал, ячейки
function atlas(an) {
  if (A) return A;
  const cv = document.createElement('canvas'); cv.width = cv.height = N * C; const g = cv.getContext('2d'), cell = {}, T = document.createElement('canvas'); T.width = T.height = C; const t = T.getContext('2d'); let n = 0;
  const put = (key, fn, grey) => { t.save(); t.clearRect(0, 0, C, C); fn(t); if (grey) { t.globalCompositeOperation = 'source-in'; t.fillStyle = grey; t.fillRect(0, 0, C, C); } t.restore(); t.globalCompositeOperation = 'source-over'; const x = n % N, y = n / N | 0; g.drawImage(T, x * C, y * C); cell[key] = [x, y]; n++; };
  for (const [k, [, , fn, , o]] of Object.entries(S)) for (let v = 0; v < (o?.v || 1); v++) put(k + ':' + v, q => fn(q, v));
  for (const [k, fn] of Object.entries(BACK)) put('back:' + k, fn, '#8d9297');
  put('metal', q => { q.fillStyle = '#a4a9ae'; q.fillRect(0, 0, C, C); });
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = an; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; once(map);
  const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.5, metalness: 0.08, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 });   // светоотражающая плёнка: ночью знак чуть виден
  return (A = { cv, cell, mat });
}
function uvTo(g, [cx, cy], pad = 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + pad + uv.getX(i) * (1 - pad * 2)) / N, 1 - (cy + 1 - (pad + uv.getY(i) * (1 - pad * 2))) / N); return g; }
const plane = (w, y, z, back) => { const g = new THREE.PlaneGeometry(w, w); if (back) g.rotateY(Math.PI); g.translate(0, y, z); return g; };
// знак: лицом к +z
export function signParts(k, v, an = 8) {
  const { cell, mat } = atlas(an), id = k.slice(2), [, shape, , sz, o] = S[id], y = 2.35 + sz / 2, m = cell.metal;
  const G = [uvTo(new THREE.CylinderGeometry(0.04, 0.04, y + sz * 0.42, 8).translate(0, (y + sz * 0.42) / 2, 0), m, 0.3), uvTo(plane(sz, y, 0.065), cell[id + ':' + (v % (o?.v || 1))]), uvTo(plane(sz, y, 0.05, true), cell['back:' + shape])];
  return [[mergeGeometries(G), mat]];
}
// картинка знака для палитры — сразу с холста
export function signIcon(k, ctx, w, h) { const { cv, cell } = atlas(8), id = k.slice(2), [x, y] = cell[id + ':' + (S[id][4]?.d || 0)], s = Math.min(w, h) * 0.86; ctx.fillStyle = '#39424d'; ctx.fillRect(0, 0, w, h); ctx.drawImage(cv, x * C, y * C, C, C, (w - s) / 2, (h - s) / 2, s, s); }
