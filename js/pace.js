import * as THREE from 'three';
// Ровный ход времени. Кадры экран показывает через равные промежутки, а часы браузера дрожат на несколько миллисекунд (в Safari ещё и округлены до 1 мс):
// если двигать машину по этим часам, она едет крошечными рывками даже при 60 кадрах, и чем быстрее, тем заметнее. Поэтому шаг — целое число обновлений экрана, а разница с настоящим временем возвращается незаметно.
const N = 48;
export class Pace {
  constructor() { this.reset(); }
  reset() { this.L = []; this.last = 0; this.e = 0; this.T = 0; this.n = 1; this.raw = 0; }
  // ts — время начала кадра от браузера, мс; возвращает шаг, с
  step(ts) {
    const d = ts - this.last; if (!this.last || d > 250 || d < 0) { const f = this.last && d > 0 ? d : 0; this.last = ts; this.e = 0; this.raw = f / 1000; this.n = 1; return this.raw; }
    this.last = ts; this.raw = d / 1000; const L = this.L; L.push(d); if (L.length > N) L.shift(); if (L.length < 12) return this.raw;
    // промежуток экрана: прежний, если он объясняет все кадры, иначе нижняя четверть; дальше уточнение по всему окну (пропущенные кадры — это 2, 3 промежутка)
    if (!this.T || ++this.k > 11) {
      this.k = 0; const fit = q => { let s = 0, m = 0, k = 0; for (const x of L) { const r = Math.round(x / q); if (r > 0 && r < 7 && Math.abs(x - r * q) < Math.min(q * 0.33, 6)) { s += x; m += r; k++; } } return k >= L.length * 0.8 ? s / m : 0; };
      let q = this.T; if (!q || !fit(q)) { q = L.slice().sort((a, b) => a - b)[L.length >> 2] || 1; if (L.filter(x => Math.abs(x / q - 0.5) < 0.2).length > 1) q /= 2; } this.T = q > 4 ? fit(q) : 0; if (!this.T) return this.raw;
    }
    const T = this.T, n = this.n = Math.max(d < T * 0.35 ? 0 : 1, Math.round(d / T)); let o = n * T; this.e += d - o;
    if (Math.abs(this.e) > T * 2.5) { o += this.e; this.e = 0; } else { const c = Math.max(-T * 0.04, Math.min(T * 0.04, this.e * 0.08)); o += c; this.e -= c; }
    return Math.max(0, o) / 1000;
  }
}
// Положение в мире у спрятанного (невидимые дома, дальние кварталы, чужие машины — тысячи узлов) каждый кадр считать незачем: посчитается, когда покажется.
// Пропущенное помечается, поэтому в кадре, где ветка снова видна, всё уже на месте. userData.on — то, что показывают только на время расчёта теней
const BASE = THREE.Object3D.prototype.updateMatrixWorld;
function walk(o, force) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); o.matrixWorldNeedsUpdate = false; force = true; }
  const C = o.children; for (let i = 0; i < C.length; i++) { const c = C[i]; if (!c.matrixWorldAutoUpdate && !force) continue; if (!c.visible && c.userData.on === undefined) { if (force) c.matrixWorldNeedsUpdate = true; } else if (c.updateMatrixWorld === BASE) walk(c, force); else c.updateMatrixWorld(force); }
}
export function leanScene(scene) { scene.updateMatrixWorld = function (force) { if (force) BASE.call(this, true); else walk(this, false); }; }
