import * as THREE from 'three';
import { CZ, init, fits, squeeze, room, apply, plain, soft } from './ctex.js';

// Видеопамять под присмотром. Город большой: пока едешь через него, в видеокарте копятся картинки всего, мимо чего проехал, — на планшете это
// больше гигабайта, и он начинает тормозить. Здесь видно, какая картинка когда рисовалась; те, что давно не нужны, уходят из видеокарты
// (сама картинка остаётся в обычной памяти и вернётся сама, как только понадобится). То, что в кадре, не трогается никогда.
const LIVE = new Set(); let now = 0, last = 0;
const gone = e => { LIVE.delete(e.target); e.target.removeEventListener('dispose', gone); };
// three спрашивает isVideoTexture у каждой картинки каждый раз, когда готовит её к рисованию, — это и есть отметка «нужна сейчас»
// Телефон: памяти у страницы вчетверо меньше, чем на планшете, и Safari просто закрывает игру. Экран маленький, поэтому картинки там вдвое меньше по стороне
export const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
const big = i => i.width >= 512 && i.height >= 512;
// картинки модели уменьшаются сразу после разбора файла, полный размер отпускается
export async function lean(root) {
  if (!PHONE || typeof createImageBitmap === 'undefined') return root; const S = new Set(); root.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) for (const k in m) if (m[k]?.isTexture && m[k].source?.data && !m[k].flipY) S.add(m[k].source); });
  for (const s of S) { const i = s.data; if (i._lean || !big(i)) continue; const w = i.width >> 1, h = i.height >> 1; try { const b = await createImageBitmap(i, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (b.width !== w) { b.close(); return root; } s.data = b; i.close?.(); } catch { return root; } } return root;
}
// картинки моделей раскодируются не все разом (сотня картинок 1024 × 1024 — это 400 МБ в одно мгновение), а по двадцать, и сразу в нужном размере
export const FULL = new Set(); let whole = 0; export const full = v => { whole += v; };   // машина игрока — в полном размере
if (PHONE && typeof createImageBitmap !== 'undefined') { const make = createImageBitmap.bind(globalThis), W = [], O = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeQuality: 'medium' }; let n = 0; const next = () => { while (n < 20 && W.length) { n++; W.shift()().finally(() => { n--; next(); }); } };
  globalThis.createImageBitmap = (s, ...a) => !(s instanceof Blob) || a.length > 1 || a[0]?.resizeWidth ? make(s, ...a) : new Promise((ok, no) => { const w = whole; W.push(async () => { try { const b = await make(s, ...a); if (w || !big(b)) { ok(b); return; } let c = null; try { c = await make(b, { ...O, resizeWidth: b.width >> 1, resizeHeight: b.height >> 1 }); } catch {} if (c && c.width === b.width >> 1) { b.close(); c._lean = 1; ok(c); } else ok(b); } catch (e) { no(e); } }); next(); }); }
// нарисованные кодом и отдельные картинки: в видеокарту уходит уменьшенная копия; перерисовали — берётся снова оригинал
const CNV = typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement : null, IMG = typeof HTMLImageElement !== 'undefined' ? HTMLImageElement : null;
// прозрачная картинка (листва, цветы): холст стирает цвет под прозрачным, и у листьев появляется чёрная кайма, — такие остаются как есть
let tiny = null;
function clear(i) { try { if (!tiny) { const c = document.createElement('canvas'); c.width = c.height = 64; tiny = c.getContext('2d', { willReadFrequently: true }); } tiny.clearRect(0, 0, 64, 64); tiny.drawImage(i, 0, 0, 64, 64); const d = tiny.getImageData(0, 0, 64, 64).data; for (let k = 3; k < d.length; k += 4) if (d[k] < 250) return true; return false; } catch { return true; } }
function halve(t) {
  const i = t.image; if (t._half || !i || t.isRenderTargetTexture || t.isCubeTexture || t.isDataTexture || t.isCompressedTexture || !(CNV && i instanceof CNV && t.version === 1 || IMG && i instanceof IMG && i.complete) || i.width * i.height < 1e6 || !big(i)) return; if (IMG && i instanceof IMG && clear(i)) { t._noHalf = 1; return; } const c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; const g = c.getContext('2d'); if (!g) return; g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); if (IMG && i instanceof IMG || t._once) { let b = c; if (typeof OffscreenCanvas !== 'undefined' && !t.flipY && IMG && i instanceof IMG) try { const o = new OffscreenCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); b = o.transferToImageBitmap(); c.width = c.height = 0; } catch { b = c; } t._noHalf = 1; t.source = new THREE.Source(b); t.source.needsUpdate = true; if (t._once) i.width = i.height = 0; return; }
  t._half = t.source; t._hc = c; t.source = new THREE.Source(c); t.source.needsUpdate = true;
}
// холст нарисован один раз и больше не нужен: на телефоне сразу остаётся только уменьшенная копия
export function once(t) { if (PHONE && t?.isTexture && t.version === 1 && t.image?.width * t.image?.height >= 1e6) { t._once = 1; halve(t); } return t; }
// данные картинки нужны только видеокарте: ушли туда — в обычной памяти их больше нет (потеряна видеокарта — страница открывается заново)
export function gpuOnly(t) { if (t?.image?.data && t.version > 0) t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; return t; }
// то же для сетки: новая сетка с теми же данными, которые отпускаются после отправки (исходная, если она ещё где-то нужна, остаётся целой)
const LEAN = new WeakMap(), AT = new WeakMap(), off = function () { this.array = null; };
export function leanGeo(g) {
  let q = LEAN.get(g); if (q) return q; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); if (Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute || !a.array) || g.index && !g.index.array || Object.keys(g.morphAttributes).length) return g;
  const at = a => { let b = AT.get(a); if (!b) { b = new THREE.BufferAttribute(a.array, a.itemSize, a.normalized); b.usage = a.usage; b.onUpload(off); AT.set(a, b); } return b; }; q = new THREE.BufferGeometry(); q.name = g.name; for (const k in g.attributes) q.setAttribute(k, at(g.attributes[k])); if (g.index) q.setIndex(at(g.index)); for (const e of g.groups) q.addGroup(e.start, e.count, e.materialIndex); q.setDrawRange(g.drawRange.start, g.drawRange.count); q.boundingBox = g.boundingBox; q.boundingSphere = g.boundingSphere; Object.assign(q.userData, g.userData); LEAN.set(g, q); return q;
}
if (PHONE) { const d = Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'needsUpdate'); Object.defineProperty(THREE.Texture.prototype, 'needsUpdate', { configurable: true, set(v) { if (v === true && this._half && this.version > 0 && !this._cz && this.source.data === this._hc) { this.source = this._half; this._half = null; this._noHalf = 1; } d.set.call(this, v); } }); }
Object.defineProperty(THREE.Texture.prototype, 'isVideoTexture', { configurable: true, get() { this._use = now; if (!LIVE.has(this)) { if (PHONE && !this._noHalf) halve(this); this._cw = this.image?.width; LIVE.add(this); this.addEventListener('dispose', gone); } return false; }, set(v) { Object.defineProperty(this, 'isVideoTexture', { value: v, writable: true, configurable: true }); } });
const can = t => { const i = t.image; return !t.isRenderTargetTexture && (!t.isCompressedTexture || t._cz) && t.version > 0 && (typeof HTMLImageElement !== 'undefined' && i instanceof HTMLImageElement || typeof ImageBitmap !== 'undefined' && i instanceof ImageBitmap || typeof HTMLCanvasElement !== 'undefined' && i instanceof HTMLCanvasElement && t.version === 1 && t._cw === i.width) && i.width > 0; };   // холст, который перерисовывают (приборы), не трогаем
const size = t => t._cz ? t.image.width * t.image.height * 1.33 / 1e6 : t.image.width * t.image.height * (t.generateMipmaps ? 5.33 : 4) / 1e6;
export const MEM = { limit: PHONE ? 240 : 460, age: 12, total: 0, freed: 0 };
export function memTick(t, on, rd) {
  now = t; if (t - last < 2 && t >= last) return; last = t; if (!on) return; const L = []; let s = 0; for (const x of LIVE) if (!rd.properties.get(x).__webglTexture) { LIVE.delete(x); x.removeEventListener('dispose', gone); } else if (can(x)) { const b = size(x); s += b; if (t - x._use > (x._cz ? 45 : MEM.age)) L.push([x._use, b, x]); }
  if (s > MEM.limit) { L.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, b, x] of L) { if (s <= MEM.limit * 0.92 || n++ > 24) break; s -= b; MEM.freed++; if (x._cz) plain(x); else x.dispose(); LIVE.delete(x); x._dec = undefined; } } MEM.total = s;
}
// сжатие в фоне: сначала самые большие из тех, что уже в видеокарте
let cn = 0, an = 0, drive = false; CZ.live = LIVE; CZ.plain = plain;
// сколько картинок может лежать несжатыми: на телефоне памяти мало, на планшете больше, на компьютере — с запасом
const GOAL = (() => { if (typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) return 900; return Math.min(screen.width, screen.height) < 600 ? 110 : 330; })(); MEM.goal = GOAL;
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
