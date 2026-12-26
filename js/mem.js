import * as THREE from 'three';
import { CZ, init, fits, squeeze, room, apply, plain, soft } from './ctex.js';

// Видеопамять под присмотром. Город большой: пока едешь через него, в видеокарте копятся картинки всего, мимо чего проехал, — на планшете это
// больше гигабайта, и он начинает тормозить. Здесь видно, какая картинка когда рисовалась; те, что давно не нужны, уходят из видеокарты
// (сама картинка остаётся в обычной памяти и вернётся сама, как только понадобится). То, что в кадре, не трогается никогда.
const LIVE = new Set(); let now = 0, last = 0;
const gone = e => { LIVE.delete(e.target); e.target.removeEventListener('dispose', gone); };
// three спрашивает isVideoTexture у каждой картинки каждый раз, когда готовит её к рисованию, — это и есть отметка «нужна сейчас»
Object.defineProperty(THREE.Texture.prototype, 'isVideoTexture', { configurable: true, get() { this._use = now; if (!LIVE.has(this)) { this._cw = this.image?.width; LIVE.add(this); this.addEventListener('dispose', gone); } return false; }, set(v) { Object.defineProperty(this, 'isVideoTexture', { value: v, writable: true, configurable: true }); } });
const can = t => { const i = t.image; return !t.isRenderTargetTexture && (!t.isCompressedTexture || t._cz) && t.version > 0 && (typeof HTMLImageElement !== 'undefined' && i instanceof HTMLImageElement || typeof ImageBitmap !== 'undefined' && i instanceof ImageBitmap || typeof HTMLCanvasElement !== 'undefined' && i instanceof HTMLCanvasElement && t.version === 1 && t._cw === i.width) && i.width > 0; };   // холст, который перерисовывают (приборы), не трогаем
const size = t => t._cz ? t.image.width * t.image.height * 1.33 / 1e6 : t.image.width * t.image.height * (t.generateMipmaps ? 5.33 : 4) / 1e6;
export const MEM = { limit: 460, age: 12, total: 0, freed: 0 };
export function memTick(t, on, rd) {
  now = t; if (t - last < 2 && t >= last) return; last = t; if (!on) return; const L = []; let s = 0; for (const x of LIVE) if (!rd.properties.get(x).__webglTexture) { LIVE.delete(x); x.removeEventListener('dispose', gone); } else if (can(x)) { const b = size(x); s += b; if (t - x._use > (x._cz ? 45 : MEM.age)) L.push([x._use, b, x]); }
  if (s > MEM.limit) { L.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, b, x] of L) { if (s <= MEM.limit * 0.92 || n++ > 24) break; s -= b; MEM.freed++; if (x._cz) plain(x); else x.dispose(); LIVE.delete(x); x._dec = undefined; } } MEM.total = s;
}
// сжатие в фоне: сначала самые большие из тех, что уже в видеокарте
let cn = 0, an = 0, drive = false; CZ.live = LIVE; CZ.plain = plain;
// сколько картинок может лежать несжатыми: на телефоне памяти мало, на планшете больше, на компьютере — с запасом
const GOAL = (() => { if (typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) return 900; return Math.min(screen.width, screen.height) < 600 ? 190 : 330; })(); MEM.goal = GOAL;
const tight = () => MEM.total > MEM.goal;
export function squeezeTick(rd, driving = false) {
  init(rd); CZ.tick ||= () => squeezeTick(rd); if (!CZ.on) return; soft(drive = driving); const q = performance.now(); if (!drive || q - an > 90) { an = q; apply(LIVE, drive ? 0 : 2); } if (q - cn < (drive ? 400 : 120) || drive && !tight() || !room()) return; cn = q; const L = []; for (const t of LIVE) if (!t._czJ && fits(t) && rd.properties.get(t).__webglTexture) L.push(t); L.sort((a, b) => b.image.width * b.image.height - a.image.width * a.image.height); for (const t of L) { if (!room()) break; squeeze(t); }
}
// можно ли грузить картинку в видеокарту прямо сейчас: сперва она сжимается (обычно это сотая доля секунды), и полный размер туда вовсе не попадает
// (в езде — только если памяти уже впритык и вещь ещё не на виду: ждать сжатия перед глазами нельзя)
export const slimmed = (t, now) => { if (!CZ.on || !CZ.kind || t._cz || !(t._czJ || fits(t)) || drive && (now || !tight())) return true; const q = performance.now(); t._czT ||= q; if (q - t._czT > 2500) return true; if (!t._czJ && room()) squeeze(t); return false; };
export const warm = t => LIVE.has(t);
// картинка раскодирована заранее, в фоне: иначе это случилось бы посреди кадра
let decN = 0;
export const decoded = t => { const i = t.image; if (t._dec === undefined && i?.decode) { if (decN > 2) return false; decN++; t._dec = 0; const f = () => { t._dec = 1; decN--; }; i.decode().then(f, f); } return t._dec !== 0; };
export const touch = t => { t._use = now; };

// снимок готов и больше не перерисовывается: сглаживающие буферы и глубина, нужные только для съёмки, отпускаются (это в разы больше самой картинки)
export function slim(rd, rt) {
  const gl = rd.getContext(), p = rd.properties.get(rt), del = b => { for (const q of [].concat(b || [])) if (q) gl.deleteRenderbuffer(q); };
  del(p.__webglColorRenderbuffer); del(p.__webglDepthRenderbuffer); del(p.__webglDepthbuffer); p.__webglColorRenderbuffer = []; p.__webglDepthRenderbuffer = null; p.__webglDepthbuffer = null;
}

// карта отражений неба пересчитывается по мере хода времени и каждый раз собирала и выбрасывала один и тот же шейдер фона (рывок); теперь он остаётся
const drop = THREE.Material.prototype.dispose; THREE.MeshBasicMaterial.prototype.dispose = function () { if (this.name !== 'PMREM.Background') drop.call(this); };

// Ни одна вещь не попадает в кадр, пока для неё не готовы шейдер и картинки: раньше видеокарта собирала их прямо посреди кадра, и въезд в район
// вставал рывком на четверть секунды и дольше. Теперь шейдер собирается в фоне, картинки раскодируются заранее и уходят в видеокарту понемногу.
const src = t => t?.isTexture && !t.isRenderTargetTexture && t.version > 0 && t.image && t.image.complete !== false && (t.image.width || 0) > 0;
export class Gate {
  constructor(rd, compile) { this.rd = rd; this.f = compile; this.L = []; this.E = new WeakMap(); this.M = new WeakMap(); this.n = 0; this.c = []; this.u = []; this.busy = 0; this.wait = 0; }
  tex(m) { let L = this.M.get(m); if (!L) { L = []; for (const k in m) if (m[k]?.isTexture && !m[k].isRenderTargetTexture && !L.includes(m[k])) L.push(m[k]); this.M.set(m, L); } return L; }
  scan(groups) { this.L.length = 0; for (const g of groups) g?.traverse(o => { if (!o.isMesh || !o.material) return; let e = this.E.get(o); if (!e || e.m !== o.material) this.E.set(o, e = { o, m: o.material, A: [].concat(o.material), p: false, off: 0, t: 0 }); this.L.push(e); }); }
  shown(o) { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }
  tick(groups, ms = 3.5) {
    if (this.n++ % 12 === 0) this.scan(groups); const P = this.rd.properties, t0 = performance.now(); let up = 0, w = 0;
    for (const e of this.L) { const o = e.o; if (!o.visible && o.userData.on !== true || o.count === 0) { if (!e.p) this.queue(e); continue; } if (e.s === this.n - 1) { e.s = this.n; continue; } let ok = e.p || (e.p = this.ready(e, P));
      for (const m of e.A) for (const t of this.tex(m)) if (!LIVE.has(t) && src(t)) { if (slimmed(t, true) && decoded(t) && (up === 0 || performance.now() - t0 < ms) && this.shown(o)) { up++; this.rd.initTexture(t); LIVE.add(t); } else ok = false; }
      if (!ok && this.shown(o)) { w++; e.t ||= t0; if (t0 - e.t > 5000) { e.p = true; ok = true; } } if (ok) { e.t = 0; e.s = this.n; if (e.off) { o.layers.mask = e.off; e.off = 0; } } else if (!e.off) { e.off = o.layers.mask || 1; o.layers.mask = 0; } }
    this.wait = w; const need = o => [].concat(o.material).some(m => !P.get(m).currentProgram); const C = this.u.length ? this.u : this.n % 4 ? [] : this.c; while (C.length && !need(C[0])) C.shift();
    if (C.length && this.busy < 3) { const o = C.shift(), L = o.children, k = o.visible; o.children = []; this.busy++; const f = () => { this.busy--; }; try { Promise.resolve(this.f(o)).then(f, f); } catch { f(); } finally { o.children = L; o.visible = k; } }
  }
  queue(e) { if (e.q) return; e.q = 1; const P = this.rd.properties; if (e.A.some(m => !P.get(m).currentProgram)) this.c.push(e.o); else e.p = true; }
  ready(e, P) { let ok = true; for (const m of e.A) { const g = P.get(m).currentProgram; if (!g) { ok = false; if (e.q !== 2) { e.q = 2; this.u.push(e.o); } } else if (g.isReady && !g.isReady()) ok = false; } return ok; }
}
