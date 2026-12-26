// Синтез звука мотора (свой, без записей в игре). Цепочка как у настоящей машины:
// цилиндры (порядок работы, неравная тяга и длина коллекторов) → труба своего ряда → общий выпуск → «отклик» выпуска и улицы.
// «Отклик» — не простой фильтр, а короткий густой импульс со своей огибающей: её форма снята со спектров настоящих машин
// (Porsche GT3, AMG C 63, BMW M5/M3, Ferrari F12/458, Lamborghini Huracán, рядная шестёрка), поэтому гармоники на разгоне
// вспыхивают и гаснут, как в жизни, а не ползут ровными линиями.
// Крестовой V8: два ряда звучат с разной силой — слышно неровное «бульканье» (половинные порядки), а не гладкий гул.

const ev = (step, banks) => banks.map((b, k) => [k * step, b]);
export const LAYOUT = {
  v8x: ev(90, [0, 1, 0, 1, 1, 0, 1, 0]),     // крестовой V8 (AMG: 1-5-4-8-6-3-7-2): в ряду 180-270-180-90
  v8b: ev(90, [0, 1, 1, 0, 0, 1, 1, 0]),     // крестовой V8 BMW — тоже неровно, но по-своему
  v8f: ev(90, [0, 1, 0, 1, 0, 1, 0, 1]),     // плоский вал (Ferrari): ряды строго по очереди
  i6: ev(120, [0, 1, 0, 1, 0, 1]),           // рядная шестёрка BMW, двойной выпуск 1-3 / 4-6
  f6: ev(120, [0, 1, 0, 1, 0, 1]),           // оппозитная шестёрка Porsche
  v10: ev(72, [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]),
  v12: ev(60, [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]),
};

// узлы огибающей (Гц) и тембры: форма спектра выпуска по измерениям настоящих машин, дБ
export const FQ = [40, 60, 90, 130, 180, 250, 350, 480, 660, 900, 1200, 1600, 2200, 3000, 4200, 6000, 8500, 12000, 16000];
// голос: env — огибающая спектра выпуска (дБ) на частотах FQ; cyl — тяга цилиндров и разная длина приёмных труб (° коленвала);
// bank — вклад второго ряда, jit — разброс от цикла к циклу, nz — шум потока. Подобрано по записям настоящих моторов
export const VOICE = {
  f6: { bank: 0.74, jit: 0.045, nz: 0.26, soft: 0.94, cyl: [[1.2, 0.78, 1.27, 0.54, 1.16, 1.05], [-8.9, 6.4, 1.3, 4.9, -7.5, 6.1]],
    env: [-5.5, -4.7, -4.6, -5.2, -4.8, -4.0, -3.2, -1.5, 0.9, 3.0, 4.8, 4.4, 2.9, -1.6, -2.8, -0.8, -1.2, -9.2, -15.2] },
  amg: { bank: 0.25, jit: 0.045, nz: 0.32, soft: 0.9, cyl: [[1.86, 0.3, 2.0, 0.3, 0.3, 2.0, 0.3, 1.73], [2.3, 11.0, -3.9, 3.9, 9.5, -11.5, 2.1, 7.1]],
    env: [-18.0, -15.2, -12.0, -10.2, -9.4, -8.9, -6.5, -1.2, 3.8, 6.1, 6.6, 5.7, 4.3, 2.5, 0.2, -3.4, -10.2, -13.2, -19.2] },
  i6: { bank: 0.33, jit: 0.045, nz: 0.32, soft: 0.97, cyl: [[0.75, 0.96, 0.36, 1.59, 0.3, 2.0], [1.5, 8.7, -0.5, -5.2, 4.1, -2.7]],
    env: [-17.5, -17.5, -17.1, -15.3, -12.2, -8.5, -3.6, 2.1, 4.7, 3.6, 1.6, 0.1, -0.4, -0.0, 1.3, 1.5, -1.5, -10.8, -16.8] },
  v12: { bank: 0.45, jit: 0.045, nz: 0.26, soft: 1.15, cyl: [[0.7, 0.87, 0.88, 0.64, 1.0, 0.85, 0.88, 1.37, 1.17, 1.12, 1.31, 1.23], [9.3, 5.9, -3.0, 10.8, -2.7, 3.0, 3.5, 2.7, 8.2, 1.2, 1.8, 5.9]],
    env: [-16.0, -14.5, -10.0, -4.0, -0.6, -0.2, 0.0, 0.6, 0.7, 0.0, -1.1, -2.8, -4.3, -5.3, -5.6, -5.3, -8.2, -13.5, -19.5] },
  bmw8: { bank: 0.91, jit: 0.045, nz: 0.32, soft: 0.87, cyl: [[1.43, 0.63, 0.85, 1.24, 1.01, 0.97, 0.76, 1.12], [1.2, -7.0, 6.5, 0.8, 2.1, -22.3, -4.2, -21.6]],
    env: [-14.8, -8.6, -0.7, 1.7, -1.6, -4.3, -3.1, 0.1, 2.4, 2.9, 1.9, -0.2, -1.6, -3.3, -5.0, -3.2, -5.3, -10.9, -16.9] },
  f8: { bank: 0.27, jit: 0.045, nz: 0.32, soft: 0.9, cyl: [[1.29, 0.93, 0.94, 0.92, 1.41, 0.83, 0.81, 0.88], [-0.6, 12.6, -8.4, -4.4, -1.7, 9.3, 3.6, -1.2]],
    env: [-10.1, -7.8, -3.7, -0.1, 0.1, -1.5, -1.6, -0.6, 0.1, 1.3, 2.3, 1.4, -0.3, 1.1, 1.2, 2.4, -0.3, -14.0, -20.0] },
  v10: { bank: 1.0, jit: 0.045, nz: 0.26, soft: 0.74, cyl: [[1.19, 0.93, 1.49, 1.19, 1.22, 0.54, 0.3, 0.95, 1.36, 0.93], [-0.3, -7.3, 1.5, -0.0, -4.1, 10.8, -9.0, 6.8, 1.2, -0.6]],
    env: [-15.9, -15.6, -14.0, -9.2, -2.2, 2.0, 1.3, -0.6, -0.8, -0.4, -1.4, -2.5, -4.5, -6.4, -7.2, -8.5, -9.2, -9.8, -15.8] },
  am8: { bank: 0.63, jit: 0.045, nz: 0.32, soft: 1.08, cyl: [[1.72, 0.3, 1.61, 0.98, 0.41, 1.5, 0.42, 1.17], [4.5, 2.6, -10.3, 10.4, 14.5, -25.5, 12.3, 7.1]],
    env: [-12.6, -12.1, -11.9, -9.2, -5.4, -5.8, -7.0, -3.1, 2.8, 6.1, 7.0, 7.3, 7.5, 7.5, 6, 4.0, 1.0, -11.5, -17.5] },
};
// быстрое преобразование Фурье на месте (степень двойки)
const fft = (re, im, inv) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const a = 2 * Math.PI / L * (inv ? 1 : -1), H = L >> 1; for (let k = 0; k < H; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += L) { const q = i + H, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[i] - x; im[q] = im[i] - y; re[i] += x; im[i] += y; } } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } };

// огибающая тембра машины на частоте f (дБ): форманты сдвинуты длиной выпуска, наклон и бас — характер глушителя
export const envDb = (c, f) => { const x = Math.log(Math.max(20, f / c.shift)), E = c.env; let i = 0; while (i < FQ.length - 2 && Math.log(FQ[i + 1]) < x) i++; const a = Math.log(FQ[i]), b = Math.log(FQ[i + 1]), t = (x - a) / (b - a);
  let v = E[i] + (E[i + 1] - E[i]) * Math.max(-1.5, Math.min(1.6, t)); const oc = Math.log2(f / 500); v += oc > 0 ? c.tilt * oc : 0; v += c.bass / (1 + Math.pow(f / 170, 2)); return Math.max(-75, v); };

// импульсный отклик выпуска: [левый, правый]. Плотные отражения в глушителе и трубах, отражение от асфальта, короткий хвост улицы
export function makeIR(c, sr) {
  const N = 16384; let sd = 9157 + c.seed * 131; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 2147483648 - 1; };
  const com = new Float32Array(N), out = []; for (let i = 0; i < N; i++) com[i] = rnd();
  // минимально-фазовый фильтр огибающей
  const re = new Float64Array(N), im = new Float64Array(N); for (let k = 0; k <= N / 2; k++) { const v = envDb(c, Math.max(20, k * sr / N)) * Math.LN10 / 20; re[k] = v; if (k && k < N / 2) re[N - k] = v; }
  fft(re, im, true); for (let i = 1; i < N / 2; i++) { re[i] *= 2; re[N - i] = 0; im[i] = im[N - i] = 0; } im[0] = im[N / 2] = 0; fft(re, im, false);
  const mr = new Float64Array(N), mi = new Float64Array(N); for (let i = 0; i < N; i++) { const e = Math.exp(re[i]); mr[i] = e * Math.cos(im[i]); mi[i] = e * Math.sin(im[i]); }
  for (let ch = 0; ch < 2; ch++) {
    const a = new Float64Array(N), b = new Float64Array(N), g = Math.round((ch ? 0.0034 : 0.0029) * sr); let lp = 0;
    for (let i = 0; i < N / 2; i++) { const t = i / sr, w = com[i] * 0.75 + rnd() * 0.66; lp += 0.25 * (rnd() - lp); a[i] = w * c.dens * Math.exp(-t / 0.0065) * (t < 0.0004 ? t / 0.0004 : 1) + lp * 0.02 * Math.exp(-t / 0.085); }
    a[0] += 1; a[g] += 0.2; a[g + 1] += 0.12; a[Math.round(g * 3.7)] -= 0.08;
    fft(a, b, false); for (let i = 0; i < N; i++) { const x = a[i] * mr[i] - b[i] * mi[i]; b[i] = a[i] * mi[i] + b[i] * mr[i]; a[i] = x; } fft(a, b, true);
    const L = Math.round(0.26 * sr), h = new Float32Array(L); for (let i = 0; i < L; i++) h[i] = a[i] * c.gain * (i > L * 0.8 ? (L - i) / (L * 0.2) : 1); out.push(h);
  }
  return out;
}

// машины: раскладка цилиндров, голос, длина труб (м), красная зона и холостые настоящего мотора (об/мин),
// shift — сдвиг формант (длиннее выпуск — ниже), tilt — наклон верхов (дБ/окт), bass — басовая полка (дБ), dark — срез глушителя (Гц)
const BASE = { lay: 'v8x', voice: 'amg', pipes: [2.2, 2.7], red: 7000, idle: 700, shift: 1, tilt: 0, bass: 0, dark: 9000, dens: 0.05, refl: -0.28, drive: 1.5, vol: 1, mech: 1, intk: 0.5, drone: 95 };
export const ENGINE = {
  porsche: { lay: 'f6', voice: 'f6', pipes: [1.5, 1.6], red: 9000, idle: 900, dark: 12000, mech: 1.5, intk: 1, drone: 170 },          // 4.0 оппозит, атмосферный
  sf90: { lay: 'v8f', voice: 'f8', pipes: [1.2, 1.3], red: 8000, idle: 950, dark: 9500, intk: 0.6, drone: 150 },                      // 4.0 V8 с плоским валом, битурбо
  f812: { lay: 'v12', voice: 'v12', pipes: [1.4, 1.5], red: 8900, idle: 950, dark: 12000, mech: 1.2, intk: 1, drone: 190 },           // 6.5 V12
  puro: { lay: 'v12', voice: 'v12', pipes: [1.6, 1.7], red: 8250, idle: 900, dark: 10000, shift: 0.94, tilt: -0.6, vol: 0.9, intk: 0.8, drone: 170 },
  sterrato: { lay: 'v10', voice: 'v10', pipes: [1.3, 1.4], red: 8500, idle: 950, dark: 11500, mech: 1.2, intk: 0.9, drone: 160 },     // 5.2 V10
  bmw: { lay: 'i6', voice: 'i6', pipes: [1.9, 2.1], red: 7200, idle: 750, dark: 8500, drone: 125 },                                   // S58, 3.0 битурбо
  m4csl: { lay: 'i6', voice: 'i6', pipes: [1.7, 1.9], red: 7200, idle: 800, shift: 1.06, tilt: 0.6, dark: 10500, drone: 130 },
  defender: { lay: 'i6', voice: 'i6', pipes: [2.7, 2.9], red: 6500, idle: 680, shift: 0.82, tilt: -2.5, bass: 3, dark: 4200, vol: 0.62, drone: 80 },
  e63: { pipes: [2.1, 2.7], bass: 3 }, brabus: { pipes: [2.2, 2.8], shift: 0.95, bass: 5, vol: 1.05, drone: 90 },                    // AMG 4.0 V8 битурбо
  g63: { pipes: [1.6, 2.1], shift: 0.9, bass: 5, red: 6800, drone: 85 },                                                              // боковой выхлоп: низко и близко
  gle: { pipes: [2.3, 2.8], shift: 0.92, tilt: -0.8, bass: 4, vol: 0.92, dark: 7500, drone: 90 },
  vantage: { voice: 'am8', pipes: [1.9, 2.3], bass: 3, idle: 750, dark: 9500, drone: 105 }, dbx: { voice: 'am8', pipes: [2, 2.4], shift: 0.93, bass: 4, dark: 8500, drone: 95 },
  m5: { lay: 'v8b', voice: 'bmw8', pipes: [2.3, 2.5], red: 7200, tilt: 1, dark: 8500, drone: 100 }, m5cs: { lay: 'v8b', voice: 'bmw8', pipes: [2.2, 2.4], red: 7200, shift: 1.05, tilt: 1.8, dark: 10000, drone: 105 },
  m6: { lay: 'v8b', voice: 'bmw8', pipes: [2.3, 2.5], red: 7200, tilt: 1.2, dark: 9000, drone: 100 }, x7: { lay: 'v8b', voice: 'bmw8', pipes: [2.6, 2.8], red: 6800, shift: 0.9, bass: 2, dark: 5500, vol: 0.7, drone: 85 },
  rrs: { lay: 'v8b', voice: 'bmw8', pipes: [2.5, 2.7], red: 6800, shift: 0.92, bass: 3, dark: 6200, vol: 0.8, drone: 88 },
  cayenne: { pipes: [2.2, 2.5], red: 6800, tilt: -0.4, bass: 2, vol: 0.92, dark: 8000, drone: 95 }, urus: { voice: 'am8', pipes: [1.8, 2.1], red: 6800, bass: 3, dark: 9500, drone: 110 },
  rover: { pipes: [2.6, 2.9], red: 6500, shift: 0.88, tilt: -1.2, bass: 4, dark: 5500, vol: 0.78, drone: 85 },                        // 5.0 V8 с компрессором
  escalade: { pipes: [2.9, 3.2], red: 6000, idle: 620, shift: 0.8, tilt: -1.8, bass: 5, dark: 4800, vol: 0.72, drone: 78 },           // 6.2 V8, американский
  bentayga: { pipes: [2.8, 3.1], red: 6200, idle: 620, shift: 0.84, tilt: -2.2, bass: 4, dark: 4200, vol: 0.6, drone: 80 }, maybach: { pipes: [3, 3.3], red: 6500, idle: 620, shift: 0.78, tilt: -4, bass: 4, dark: 2600, vol: 0.4, drone: 70 },
  batur: { lay: 'v12', voice: 'v12', pipes: [2.5, 2.7], red: 6200, idle: 650, shift: 0.72, tilt: -1.5, bass: 5, dark: 6000, vol: 0.78, drone: 85 },   // W12
  b850: { lay: 'v12', voice: 'v12', pipes: [2.7, 2.9], red: 6000, idle: 650, shift: 0.68, tilt: -1.2, bass: 6, dark: 6500, vol: 0.85, drone: 78 },     // Brabus V12 битурбо
  ghost: { lay: 'v12', voice: 'v12', pipes: [3, 3.2], red: 6000, idle: 580, shift: 0.62, tilt: -4.5, bass: 5, dark: 2300, vol: 0.34, mech: 0.5, drone: 68 },
  wraith: { lay: 'v12', voice: 'v12', pipes: [2.9, 3.1], red: 6000, idle: 600, shift: 0.65, tilt: -3.5, bass: 5, dark: 3000, vol: 0.44, mech: 0.6, drone: 72 },
};
// выравнивание громкости: посчитано по отрендеренному звуку на полном газу (взвешено по слуху)
const GAIN = {porsche: 0.899, sf90: 1.156, f812: 0.857, puro: 0.995, sterrato: 0.862, bmw: 1.462, m4csl: 1.41, defender: 1.687, e63: 0.765, brabus: 0.742, g63: 0.747, gle: 0.79, vantage: 0.67, dbx: 0.638, m5: 0.83, m5cs: 0.721, m6: 0.82, x7: 0.874, rrs: 0.862, cayenne: 0.88, urus: 0.699, rover: 0.899, escalade: 0.95, bentayga: 0.985, maybach: 1.005, batur: 1.171, b850: 1.153, ghost: 1.283, wraith: 1.079};
const IDS = Object.keys(ENGINE);
export const engineCfg = (id, o) => { if (!ENGINE[id]) id = 'e63'; const c = { ...BASE, ...ENGINE[id] }, V = VOICE[c.voice]; Object.assign(c, { env: V.env, cyl: V.cyl, bank: V.bank, jit: V.jit, nz: V.nz, soft: V.soft }, o); c.ev = LAYOUT[c.lay]; c.scale ??= c.red / 7200; c.gain ??= GAIN[id] || 1; c.seed ??= 1 + IDS.indexOf(id); return c; };


// сам синтез; класс самодостаточен — его исходник уходит в AudioWorklet как есть.
// Выходы: A — выпуск (дальше идёт в отклик makeIR), B — впуск, M — механика (клапаны, форсунки, ремни)
export class EngineDSP {
  constructor(sr) { this.sr = sr; this.ph = 0; this.rpm = 900; this.load = 0; this.seed = 22222; this.dcx = 0; this.dcy = 0; this.sm = 0; this.nf = 0; this.nf2 = 0; this.nh = 0; this.wob = 0; this.wt = 0; this.lp = 0; this.lp2 = 0; this.ix = 0; this.iy = 0; this.mt = 0; this.ma = 0; this.mp = 0; this.mh = 0; this.c = null; }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  cfg(c) {
    this.c = c; const n = this.n = c.ev.length, m = x => x - Math.floor(x);
    this.off = c.ev.map((e, i) => m((e[0] + c.cyl[1][i]) / 720 + 0.05)); this.bk = c.ev.map(e => e[1]); this.cg = c.cyl[0].slice(); this.cv = new Float32Array(n);
    this.inn = c.ev.map(e => m((e[0] + 355) / 720)); this.it = new Float32Array(n).fill(1e9);
    this.pa = new Float32Array(n); this.pn = new Float32Array(n); this.pt = new Float32Array(n).fill(1e9); this.pr = new Float32Array(n).fill(1); this.pd = new Float32Array(n).fill(1);
    this.pipe = c.pipes.map(L => { const D = Math.max(8, Math.round(2 * L / 430 * this.sr)); return { buf: new Float32Array(D), D, i: 0, lp: 0 }; });   // горячий газ: звук быстрее
  }
  // открылся выпускной клапан: удар давления
  fire(i, er, load, cut, pop, nos) {
    const c = this.c, idle = Math.max(0, 1 - er / 2400), hot = Math.pow(load, 0.7);
    this.cv[i] = 0.55 * this.cv[i] + (this.rnd() + this.rnd() - 1) * 0.8;                              // вспышки от цикла к циклу разные
    let a = this.cg[i] * (0.15 + 0.85 * hot) * (1 + 0.35 * nos) * (1 + this.cv[i] * c.jit * (0.7 + idle * 1.8)), nz = 0.25 + 0.75 * load + 0.3 * nos, rise = 0.55 - 0.36 * hot, tau = 1.75 - 0.75 * hot;
    if (cut > 0.5) { a *= 0.06; nz = 0.5; }                                                          // отсечка, переключение: зажигание прервано
    else if (load < 0.08 && er > 1600) {                                                            // сброс газа: слабые неровные вспышки, несгоревшее догорает в трубе
      const hi = Math.min(1, (er - 1600) / 3200), rate = er / 120 * this.n; a = this.rnd() < 0.2 + 0.18 * hi ? 0.035 : this.cg[i] * (0.12 + 0.1 * this.rnd()); nz = 0.8; rise = 0.7; tau = 2.1;
      if (pop > 0 && this.rnd() < pop * 10 / rate) { if (this.rnd() < 0.2) { a = 0.95 + this.rnd() * 0.7; nz = 1.9; rise = 0.1; tau = 2.6; } else { a = 0.28 + this.rnd() * 0.45; nz = 1.5; rise = 0.14; tau = 1.5; } }
    }
    const k = this.sr / 1000 * c.soft; this.pa[i] = a; this.pn[i] = nz; this.pt[i] = 0; this.pr[i] = Math.max(2, rise * k); this.pd[i] = Math.exp(-1 / (tau * k)); this.pq = 0;
  }
  pipe1(p, x) { const j = p.i, d = p.buf[j]; p.lp += 0.34 * (d - p.lp); const y = x + this.c.refl * p.lp; p.buf[j] = y; p.i = j + 1 === p.D ? 0 : j + 1; return y; }
  run(A, B, M, rpmT, loadT, cutT, popT, nos = 0) {
    const n = A.length, c = this.c; if (!c) { A.fill(0); B.fill(0); M.fill(0); return; }
    const r0 = this.rpm, l0 = this.load, sr = this.sr, N = this.n, V = this.pv || (this.pv = new Float32Array(16)), k1 = 1 - Math.exp(-2 * Math.PI * 95 / sr), T = 2 * Math.PI / sr;
    for (let s = 0; s < n; s++) {
      const k = (s + 1) / n, load = l0 + (loadT - l0) * k; const rr = r0 + (rpmT - r0) * k; let er = rr > 1900 ? rr * c.scale : Math.max(150, c.idle + (rr - 900) * (1900 * c.scale - c.idle) / 1000);
      if (--this.wt <= 0) { this.wt = sr * 0.012; this.wg = (this.rnd() * 2 - 1); } this.wob += (this.wg - this.wob) * 0.0016;   // обороты чуть «гуляют», на холостых заметнее
      er *= 1 + this.wob * (0.0035 + 0.02 * Math.max(0, 1 - er / 1700));
      const prev = this.ph; let ph = prev + er / 120 / sr; const wrap = ph >= 1; if (wrap) ph -= 1; this.ph = ph;
      const w = this.rnd() * 2 - 1; this.nf += 0.34 * (w - this.nf); this.nf2 += 0.2 * (this.nf - this.nf2); this.nh += 0.75 * (w - this.nh); const nz = this.nf2 * 3.4 + (this.nh - this.nf) * 0.4;
      let b0 = 0, b1 = 0, env = 0, inp = 0;
      for (let i = 0; i < N; i++) {
        const o = this.off[i]; if (wrap ? (o >= prev || o < ph) : (o >= prev && o < ph)) { this.fire(i, er, load, cutT, popT, nos); V[i] = 1; }
        const q = this.inn[i]; if (wrap ? (q >= prev || q < ph) : (q >= prev && q < ph)) this.it[i] = 0;
        const t = this.pt[i]; if (t < 1e8) { let e; if (t < this.pr[i]) e = 0.5 - 0.5 * Math.cos(Math.PI * t / this.pr[i]); else { V[i] *= this.pd[i]; e = V[i]; if (e < 0.003) this.pt[i] = 1e9; } this.pt[i]++; const v = this.pa[i] * e; env += v; const y = v * (1 + nz * this.pn[i] * c.nz); if (this.bk[i]) b1 += y; else b0 += y; }
        const z = this.it[i]; if (z < 1e8) { const x = z * er * 6 / sr / 210; if (x >= 1) this.it[i] = 1e9; else { inp += Math.sin(Math.PI * x) * (1 - 0.5 * x); this.it[i]++; } }
      }
      const y = this.pipe1(this.pipe[0], b0) + c.bank * this.pipe1(this.pipe[1], b1);
      this.dcx += k1 * (y - this.dcx); let h = y - this.dcx;                                            // труба излучает изменение потока, а не сам поток
      const dr = c.drive * (0.5 + 0.7 * load) * (1 + 0.35 * nos); h = (Math.tanh(h * dr + 0.18) - 0.1781) / dr;
      const fc = Math.min(0.9, T * c.dark * (0.3 + 0.7 * load + 0.35 * nos + (popT > 0 ? 0.35 : 0))); this.lp += fc * (h - this.lp); this.lp2 += fc * (this.lp - this.lp2);
      A[s] = (this.lp2 * 0.75 + this.lp * 0.25) * c.vol;
      // впуск: всасывание каждого цилиндра + шипение воздуха через дроссель
      this.sm += (inp - this.sm) * 0.05; const io = inp - this.ix + 0.992 * this.iy; this.ix = inp; this.iy = io; B[s] = (io * (0.1 + 0.9 * load) * 0.5 + w * this.sm * (0.02 + 0.16 * load)) * c.vol;
      // механика: щелчки клапанов и форсунок, шелест цепи
      this.mt -= er / 120 / sr * N * 2; if (this.mt <= 0) { this.mt += 1; this.mp = (0.35 + 0.65 * this.rnd()) * (0.55 + 0.45 * Math.min(1, er / 5000)); } this.mp *= 0.9925; this.mh += 0.3 * (w - this.mh); M[s] = (w - this.mh) * (this.mp * 0.5 + 0.05 * Math.min(1, er / 6000)) * c.mech;
    }
    this.rpm = rpmT; this.load = loadT;
  }
}

// код для AudioWorklet (поток звука отдельно от игры — без щелчков при подвисаниях кадров)
export const workletSrc = () => `const EngineDSP = (${EngineDSP.toString()});
class EngineProc extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'load', 'cut', 'pop', 'on', 'nos'].map(name => ({ name, defaultValue: name === 'rpm' ? 900 : 0, automationRate: 'k-rate' })); }
  constructor() { super(); this.d = new EngineDSP(sampleRate); this.port.onmessage = e => this.d.cfg(e.data); }
  process(_, out, p) { const o = out[0], A = o[0], B = o[1] || new Float32Array(A.length), M = o[2] || new Float32Array(A.length);
    if (p.on[0] < 0.5) { A.fill(0); B.fill(0); M.fill(0); return true; }
    this.d.run(A, B, M, p.rpm[0], p.load[0], p.cut[0], p.pop[0], p.nos[0]); return true; }
}
registerProcessor('engine-synth', EngineProc);`;
