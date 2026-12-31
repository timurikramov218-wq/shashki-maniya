// Чёткость под устройство. Эффекты, тени и сглаживание не трогаются. Не хватает кадров — ступень за ступенью опускаются плотность точек и дальность мелочей.
// Потерянные кадры считаются отдельно (lost): среднее может быть 57, а рывки — по пять в секунду. Не помогла меньшая чёткость — всё возвращается и надолго.
// Правила: 1) мельче FLOOR точек на точку экрана не опускаемся никогда — ниже видны «пиксели»; 2) единичные рывки (подгрузка, сборка шейдеров) не считаются;
// 3) если от меньшей чёткости быстрее не стало (тормозит процессор, а не видеокарта) — чёткость возвращается; 4) обратно вверх — и при 57 кадрах, и просто через минуту ровной езды; 5) ровно 30 кадров — сразу проба самой лёгкой ступени: вдруг получится 60
export const SHARP = [1, 0.88, 0.88, 0.76, 0.76, 0.68, 0.6, 0.5], FARS = [1, 1, 0.82, 0.82, 0.68, 0.6, 0.54, 0.5], TOP = SHARP.length - 1;
export class Auto {
  constructor(phone) { this.floor = phone ? 1.1 : 1.2; this.base = 1; this.i = 0; this.keep = 0; this.keepT = 0; this.keepN = 120; this.n = 0; this.lost = 0; this.lossW = 0; this.lossN = 180; this.reset(); this.wait = 40; }
  reset() { this.L = []; this.acc = 0; this.bad = this.good = this.mid = this.hold = this.loss = 0; this.tr = null; this.up = false; }
  get far() { return FARS[this.i]; }
  pr(i = this.i) { return Math.min(this.base, Math.max(this.floor, this.keep, this.base * SHARP[i])); }
  go(i) { i = Math.max(0, Math.min(TOP, i)); const a = this.pr(); this.i = i; this.n = 0; const b = this.pr(); this.tr = b < a - 0.01 ? { fps: this.fps, pr: a, n: 0 } : null; return true; }
  // rdt — настоящее время кадра; true — ступень или чёткость поменялись
  tick(rdt) {
    if (rdt > 0.35 || !(rdt > 0)) return false; this.L.push(rdt); this.acc += rdt; if (this.acc < 1.5) return false;
    const L = this.L.sort((a, b) => a - b), lim = 1.5 / (this.cap ? 30 : 60), lost = this.lost = L.filter(x => x > lim).length / L.length, n = Math.max(1, Math.ceil(L.length * 0.9)); let s = 0; for (let k = 0; k < n; k++) s += L[k]; const fps = n / s, was = this.fps, dt = this.acc; this.fps = fps; this.L = []; this.acc = 0; this.lossW = Math.max(0, this.lossW - dt);
    this.hold = Math.max(0, this.hold - dt); if (this.keep && (this.keepT -= dt) <= 0) { const k = this.keep; this.keep = 0; if (this.pr() < k) { this.tr = { fps, pr: k, n: 0 }; return true; } } this.n++;
    // ровно 30 кадров: либо видеокарта чуть-чуть не успевает (тогда поможет пробный спуск до FLOOR), либо это энергосбережение iPad — тогда снижать бесполезно, всё возвращается
    const at30 = f => Math.abs(f - 30) < 1.3; if (this.cap && fps > 36) { this.cap = false; this.from = undefined; }
    if (!this.cap && at30(fps) && at30(was || 0) && this.n > 1 && (this.from !== undefined && this.from < this.i || this.i === TOP)) { this.cap = true; this.bad = 0; const f = this.from ?? 0; this.from = undefined; this.keep = 0; this.go(f); this.tr = null; return true; }
    if (this.tr) this.tr.sum = (this.tr.sum || 0) + lost; if (this.tr && ++this.tr.n >= (this.tr.lost !== undefined ? 4 : 2)) { const t = this.tr; this.tr = null; if (t.lost !== undefined) { if (t.sum / t.n > t.lost * 0.7 && fps < t.fps * 1.06) { this.i = t.i; this.lossW = this.lossN; this.lossN = Math.min(1440, this.lossN * 2); this.bad = this.loss = 0; return true; } } else if (fps < t.fps * 1.06) { this.keep = t.pr; this.keepT = this.keepN; this.keepN = Math.min(960, this.keepN * 2); this.bad = 0; return true; } }
    const T = this.cap ? 30 : 60;
    if (fps < T * (this.cap ? 0.8 : 0.87)) { this.good = this.mid = 0; if (++this.bad < 2) return false; this.bad = 0; if (this.i >= TOP) return false; if (this.up) { this.wait = Math.min(900, this.wait * 3); this.up = false; this.hold = this.wait; this.from = undefined; const g = this.go(this.i + 1); this.tr = null; return g; } this.hold = this.wait; if (at30(fps)) this.from ??= this.i; else this.from = undefined; return this.go(at30(fps) && !this.cap ? TOP : this.i + (fps < T * 0.5 ? 2 : 1)); }
    if (lost > 0.05 && !this.tr && this.i < TOP && this.lossW <= 0) { this.good = 0; this.lossS = (this.loss ? this.lossS : 0) + lost; if (++this.loss < 4) return false; const mean = this.lossS / this.loss; this.loss = 0; if (this.up) { this.wait = Math.min(900, this.wait * 3); this.up = false; } this.hold = this.wait; const i = this.i, a = this.pr(); this.go(i + 1); this.tr = { fps, lost: mean, i, pr: a, n: 0 }; return true; } if (lost < 0.03) this.loss = 0;
    this.bad = 0; if (!this.cap) this.from = undefined; if (this.up && this.hold <= 0) this.up = false; if (this.i > 0 && this.hold <= 0) { this.good = fps > T * (this.cap ? 0.9 : 0.95) && (lost < 0.03 || this.lossW > 0) ? this.good + 1 : 0; if (this.good >= 4 || ++this.mid >= 40) { this.good = this.mid = 0; this.up = true; this.hold = 9; return this.go(this.i - 1); } }
    return false;
  }
}
