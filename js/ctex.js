import * as THREE from 'three';
import { texWorker } from './ctexw.js';

// Картинки в видеопамяти — в сжатом формате видеокарты: вчетверо меньше места при том же размере и той же резкости. Сжимаются на лету в отдельных
// потоках; прозрачные картинки и те, где сжатие было бы заметно, остаются как были. Исходная картинка не трогается — к ней всегда можно вернуться.
export const CZ = { on: true, kind: null, ok: 0, no: {}, saved: 0, wait: 0, log: null };
const HTM = () => typeof HTMLImageElement !== 'undefined' ? HTMLImageElement : null, BMP = typeof ImageBitmap !== 'undefined' ? ImageBitmap : null, CNV = typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement : null;
const J = new Map(), Q = [], WK = []; let id = 0, fly = 0, mine = false, rd = null;
// картинку перерисовали — сжатая копия устарела, возвращается обычная
{ const d = Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'needsUpdate'); Object.defineProperty(THREE.Texture.prototype, 'needsUpdate', { configurable: true, set(v) { if (v === true && !mine) { if (this._cz) { plain(this); this._czNo = 'redraw'; } this._czV = (this._czV || 0) + 1; } d.set.call(this, v); } }); }
export function plain(t) { const o = t._cz; if (!o) return; t._cz = null; t.dispose(); t.isCompressedTexture = false; t.format = o.f; t.mipmaps = o.m; t.generateMipmaps = o.g; t.flipY = o.y; t.onUpdate = o.u; CZ.saved -= o.s; }
// сжатая копия живёт только в видеокарте: её данные сразу отпускаются. Кто бы ни выгрузил такую картинку, к ней возвращается обычная, иначе в видеокарту
// ушла бы пустота (на iPad это ярко-розовый цвет). И копия картинки снимается с обычной, а не с пустой сжатой
{ const T = THREE.Texture.prototype, D = T.dispose, C = T.copy; T.dispose = function () { this._cz ? plain(this) : D.call(this); }; T.copy = function (s) { C.call(this, s); const o = s._cz; if (o) { this.format = o.f; this.mipmaps = o.m.slice(); this.generateMipmaps = o.g; this.flipY = o.y; } return this; }; }
export function init(r) {
  if (rd) return; rd = r; const gl = r.getContext(), ast = gl.getExtension('WEBGL_compressed_texture_astc'), bp = gl.getExtension('EXT_texture_compression_bptc'); CZ.kind = ast ? 'astc' : bp ? 'bc7' : null; CZ.force ??= globalThis.__czF; if (CZ.force && (CZ.force === 'astc' ? ast : bp)) CZ.kind = CZ.force;
  if (!CZ.kind || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') { CZ.on = false; return; }
  try { const u = URL.createObjectURL(new Blob([`(${texWorker})()`], { type: 'application/javascript' })), n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)); for (let i = 0; i < n; i++) { const w = new Worker(u); w.n = 0; w.onmessage = e => { const j = e.data.again && J.get(e.data.id); if (j) { j.main(); return; } w.n--; got(e.data); }; w.onerror = e => { e.preventDefault?.(); CZ.on = false; CZ.err = e.message; for (const j of J.values()) j.done?.(); J.clear(); }; WK.push(w); } } catch (e) { CZ.on = false; CZ.err = String(e); }
}
// годится ли картинка: обычная, цвет по 8 бит, не мельче 256×256, стороны кратны 4
export function fits(t) {
  if (!CZ.on || t._cz || t._czNo || t.isCompressedTexture || t.isRenderTargetTexture || t.isCubeTexture || t.isDataTexture || t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType || t.premultiplyAlpha || t.internalFormat || t.mipmaps?.length) return false;
  const i = t.image, w = i?.width || 0, h = i?.height || 0; if (w * h < 65536 || w % 4 || h % 4 || w > 4096 || h > 4096) return false;
  const H = HTM(); return H && i instanceof H ? i.complete : BMP && i instanceof BMP ? true : CNV && i instanceof CNV ? t._czV === 1 && w * h >= 262144 : false;
}
const drop = (t, why) => { t._czNo = why; CZ.no[why] = (CZ.no[why] || 0) + 1; };
export const busy = () => fly;
export const room = () => CZ.on && fly < (calm ? 1 : WK.length * 3);
// едем — один поток, с передышками; экран загрузки — все и в полную силу
let calm = false; export const soft = v => { if (v === calm) return; calm = v; for (const w of WK) w.postMessage({ rest: v }); };
export function squeeze(t, done) {
  if (t._czJ || !fits(t)) return false; const w = WK.reduce((a, b) => b.n < a.n ? b : a), k = ++id, img = t.image; t._czJ = k; fly++; w.n++; const j = { t, img, v: t._czV, done, y: t.flipY, c: t.colorSpace, t0: performance.now() }; J.set(k, j);
  const q = { id: k, kind: CZ.kind, srgb: t.colorSpace === THREE.SRGBColorSpace, flip: t.flipY, max: CZ.max ?? (t.colorSpace === THREE.SRGBColorSpace ? 5 : 4) }; j.main = () => createImageBitmap(img, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(bm => w.postMessage({ ...q, bm }, [bm])).catch(() => { w.n--; got({ id: k, no: 'bitmap' }); });
  // картинка из файла раскодируется в самом потоке — главный поток её не трогает
  const H = HTM(); if (H && img instanceof H && /^(https?|blob):/.test(img.src)) { j.url = 1; w.postMessage({ ...q, url: img.src }); } else j.main();
  return true;
}
function got(r) { const j = J.get(r.id); if (!j) return; J.delete(r.id); fly--; const t = j.t; t._czJ = 0; if (CZ.log) CZ.log.push([t.name || '', j.img.width, j.img.height, j.c, r.no || 'ok', r.rms, r.bp, performance.now() - j.t0 | 0]); if (r.no) { drop(t, r.no); j.done?.(); return; } if (t.image !== j.img || t._czV !== j.v || t.flipY !== j.y || t.colorSpace !== j.c) { j.done?.(); return; } Q.push([j, r.M]); }
// готовые уходят в видеокарту по одной за кадр
export function apply(live, ms = 2) {
  const t0 = performance.now(); while (Q.length) { const [j, M] = Q.shift(), t = j.t; if (!t._cz && t.image === j.img && t._czV === j.v) { const G = [t]; for (const x of live) if (x !== t && x.source === t.source && fits(x) && x.flipY === t.flipY && x.colorSpace === t.colorSpace) G.push(x);   // копии той же картинки — сразу все
      const s = M.reduce((a, m) => a + m.data.length, 0) * 3 / 1e6, F = CZ.kind === 'astc' ? THREE.RGBA_ASTC_4x4_Format : THREE.RGBA_BPTC_Format; for (const x of G) { x.dispose(); x._cz = { f: x.format, m: x.mipmaps, g: x.generateMipmaps, y: x.flipY, u: x.onUpdate, s: x === t ? s : 0 }; x.isCompressedTexture = true; x.format = F; x.mipmaps = M; x.generateMipmaps = false; x.flipY = false; }
      const u = t.onUpdate; t.onUpdate = () => { for (const m of M) m.data = null; t.onUpdate = u; u?.(t); };
      mine = true; t.needsUpdate = true; mine = false; CZ.ok++; CZ.saved += s; for (const x of G) { if (x !== t) x.version++; rd.initTexture(x); live.add(x); } } j.done?.(); if (performance.now() - t0 > ms) break; }
  CZ.wait = Q.length + fly;
}
