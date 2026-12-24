// Время суток и погода Сольмары. Игровой час = 1 минута; солнце встаёт на востоке в 6:15 и садится на западе в 20:15.
// Погода сменяется сама (ясно → облачно → дождь → туман по утрам), асфальт после дождя высыхает не сразу.
// Отдаёт объект освещения в том же виде, что и биомы (sunEl, sunColor, hemi…, fog…, night, wet, rain…).
import * as THREE from 'three';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// ключевые состояния по высоте солнца (градусы): цвет и сила солнца, небо и земля (полусфера), туман, экспозиция, свечение, ночь, дымка
const KEYS = [
  { e: -18, sun: 0x9fb4ff, sI: 0.25, sky: 0x5a72b0, gnd: 0x343a4a, hI: 1.15, fog: 0x1a2742, fN: 260, fF: 3200, ex: 1.08, bl: 0.5, night: 1, tu: 2, ra: 0.2 },
  { e: -8, sun: 0x9fb4ff, sI: 0.25, sky: 0x647cba, gnd: 0x3a3e4c, hI: 1.1, fog: 0x202c4a, fN: 270, fF: 3300, ex: 1.04, bl: 0.48, night: 1, tu: 2, ra: 0.4 },
  { e: -3, sun: 0xff7a48, sI: 1.1, sky: 0x8a8cb4, gnd: 0x3a3030, hI: 0.7, fog: 0x8c6f8c, fN: 300, fF: 3800, ex: 0.82, bl: 0.4, night: 0.45, tu: 3.6, ra: 2.1 },
  { e: 2, sun: 0xff7e40, sI: 2.2, sky: 0xffb890, gnd: 0x3a4050, hI: 0.72, fog: 0xf0a070, fN: 320, fF: 4400, ex: 0.76, bl: 0.3, night: 0, tu: 4.5, ra: 2.6 },
  { e: 8, sun: 0xffae6a, sI: 2.8, sky: 0xffd6b0, gnd: 0x48503a, hI: 0.78, fog: 0xf0c39c, fN: 450, fF: 5200, ex: 0.78, bl: 0.26, night: 0, tu: 3.6, ra: 2.0 },
  { e: 20, sun: 0xffe0b4, sI: 3.2, sky: 0xd6e5f8, gnd: 0x56603e, hI: 0.82, fog: 0xd3dbe4, fN: 650, fF: 6000, ex: 0.82, bl: 0.22, night: 0, tu: 2.6, ra: 1.4 },
  { e: 45, sun: 0xfff3e0, sI: 3.4, sky: 0xcfe3ff, gnd: 0x5a6440, hI: 0.85, fog: 0xc4d8ea, fN: 800, fF: 6600, ex: 0.84, bl: 0.2, night: 0, tu: 2.2, ra: 1.2 },
];
// [насыщенность, контраст, оттенок]: цвета как у камеры, без «открыточной» яркости
const GR = { day: [0.9, 1.05, [1.01, 1.0, 0.985]], gold: [0.98, 1.05, [1.04, 1.0, 0.96]], night: [0.94, 1.03, [0.985, 0.995, 1.03]], rain: [0.84, 1.04, [0.95, 1.0, 1.05]], fog: [0.9, 1.02, [1.0, 1.0, 1.02]] };
export const WEATHER = { clear: 'Ясно', clouds: 'Облачно', rain: 'Дождь', fog: 'Туман' };
const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color();
const mixHex = (a, b, t) => cA.setHex(a).lerp(cB.setHex(b), t).getHex();

// лунный свет: солнце под горизонтом ночью почти ничего не давало. Луна светит оттуда же, где она нарисована на небе (sky.js), и даёт мягкие тени
const MOON_C = new THREE.Color(0xb4c8ff);
export function moonlight(L, sunDir, dir, color) {
  const n = ss(0.55, 1, L.night) * (1 - 0.6 * (L.rain || 0)); if (n <= 0) { dir.copy(sunDir); return 0; }
  const az = Math.atan2(sunDir.x, sunDir.z) + 2.6; dir.set(Math.sin(az) * Math.cos(0.55), Math.sin(0.55), Math.cos(az) * Math.cos(0.55)).normalize(); color.lerp(MOON_C, n); return 1.15 * n;
}
export class Clock {
  constructor() {
    this.h = 16.5;            // часы
    this.speed = 1 / 60;      // игровых часов за секунду
    this.w = 'clear'; this.next = 'clear'; this.wT = 0;    // погода сейчас и смена (0…1)
    this.mix = { clouds: 0, rain: 0, fog: 0 };              // плавные доли погоды
    this.wet = 0; this.wLeft = 7 + Math.random() * 5;       // мокрый асфальт; через сколько игровых часов сменить погоду
    this.lock = false;        // погода и время зафиксированы из меню
    this.L = {};
  }
  set(h, w) { if (h !== undefined) this.h = ((h % 24) + 24) % 24; if (w) { this.w = this.next = w; for (const k in this.mix) this.mix[k] = k === w ? 1 : 0; this.wet = w === 'rain' ? 1 : 0; } }
  pickNext() {
    const r = Math.random(), morning = this.h > 4 && this.h < 9;
    if (morning && r < 0.3) return 'fog';
    return r < 0.55 ? 'clear' : r < 0.8 ? 'clouds' : r < 0.94 ? 'rain' : 'fog';
  }
  update(dt) {
    if (!this.lock) {
      const dh = dt * this.speed; this.h = (this.h + dh) % 24;
      this.wLeft -= dh; if (this.wLeft <= 0) { this.next = this.pickNext(); this.wLeft = 5 + Math.random() * 7; if (this.next === 'fog' && this.h > 11) this.next = 'clouds'; }
      if (this.w === 'fog' && this.h > 11 && this.h < 18) this.next = 'clear';   // туман днём рассеивается
    }
    if (this.next !== this.w) this.w = this.next;
    const k = 1 - Math.exp(-dt / 25);   // погода меняется за ~минуту
    for (const key in this.mix) this.mix[key] += ((this.w === key ? 1 : 0) - this.mix[key]) * k;
    // асфальт: под дождём мокнет за ~40 с, сохнет ~4 минуты
    const r = this.mix.rain; this.wet = r > 0.3 ? Math.min(1, this.wet + dt / 40 * r) : Math.max(0, this.wet - dt / 240);
  }
  sun() {   // высота и азимут солнца (градусы)
    const h = this.h, day = h >= 6.25 && h <= 20.25;
    const el = day ? 68 * Math.sin(Math.PI * (h - 6.25) / 14) : -26 * Math.sin(Math.PI * (((h - 20.25) + 24) % 24) / 10);
    const az = day ? 270 - 180 * (h - 6.25) / 14 : 90 - 180 * (((h - 20.25) + 24) % 24) / 10;   // восток → юг → запад; ночью луна идёт тем же путём
    return [el, az];
  }
  light() {
    const [el, az] = this.sun(), L = this.L;
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1].e) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = Math.min(1, Math.max(0, (el - A.e) / (B.e - A.e))), n = (a, b) => a + (b - a) * t;
    const c = this.mix.clouds, r = this.mix.rain, f = this.mix.fog, ov = Math.min(1, c * 0.7 + r + f * 0.6);   // насколько закрыто солнце
    L.sunEl = el; L.sunAz = az;
    L.sunColor = mixHex(mixHex(A.sun, B.sun, t), 0xc8d4e0, ov * 0.7);
    L.sunI = n(A.sI, B.sI) * (1 - 0.55 * c) * (1 - 0.85 * r) * (1 - 0.55 * f);
    const night = n(A.night, B.night);
    L.hemiSky = mixHex(mixHex(A.sky, B.sky, t), night > 0.5 ? 0x3a4258 : 0xa4adb8, ov * 0.75);
    L.hemiGround = mixHex(A.gnd, B.gnd, t);
    L.hemiI = n(A.hI, B.hI) * (1 + 0.2 * c + 0.35 * r + 0.15 * f);
    const fogBase = mixHex(A.fog, B.fog, t), grey = mixHex(0x7d8893, 0x1a1f28, night), pale = mixHex(0xc9ced4, 0x2a2f38, night);
    L.fogColor = mixHex(mixHex(fogBase, grey, Math.min(1, r + c * 0.4)), pale, f);
    L.fogNear = n(A.fN, B.fN) * (1 - 0.55 * r) * (1 - 0.85 * f) * (1 - 0.2 * c);
    L.fogFar = n(A.fF, B.fF) * (1 - 0.72 * r) * (1 - 0.82 * f) * (1 - 0.15 * c);
    L.turbidity = n(A.tu, B.tu) + 3 * r + 2 * f; L.rayleigh = n(A.ra, B.ra) * (1 - 0.6 * r);
    L.exposure = n(A.ex, B.ex) + 0.06 * r + 0.05 * f; L.bloom = n(A.bl, B.bl) * (1 - 0.2 * r);
    L.night = Math.min(1, night + 0.25 * r * (1 - night) * ss(15, -5, el));   // в дождь в сумерках темнеет раньше
    L.rain = r; L.snow = 0; L.wet = 0.35 + 0.65 * this.wet; L.wetRoad = this.wet;
    L.cover = Math.min(0.98, 0.28 + 0.5 * c + 0.7 * r + 0.3 * f); L.cirrus = 0.45 * (1 - r) * (1 - f * 0.6);
    L.pollution = 0; L.name = 'Сольмара'; L.key = 'sol';
    // цветокоррекция: день → золотой час → ночь; в дождь и туман — приглушённее
    const g0 = el > 20 ? GR.day : el > 2 ? mixG(GR.gold, GR.day, ss(4, 20, el)) : mixG(GR.night, GR.gold, ss(-8, 2, el));
    L.grade = mixG(mixG(g0, GR.rain, r), GR.fog, f * (1 - r));
    return L;
  }
  label() { const h = Math.floor(this.h), m = Math.floor((this.h - h) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
}
function mixG(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, [0, 1, 2].map(i => a[2][i] + (b[2][i] - a[2][i]) * t)]; }
