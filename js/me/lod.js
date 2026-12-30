// Лёгкие копии моделей и «что в кадре»: вблизи стоят полные модели, дальше — копии с меньшим числом треугольников,
// за спиной не рисуется ничего, тени считаются только рядом и по лёгким копиям.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from '../lib/meshopt_simplifier.js';
import { inZone } from './occl.js';
let ok = false; MS.ready.then(() => { ok = true; MS.useExperimentalFeatures = true; });
export const lodOk = () => ok;
// запас устройства: 1 — всё как задумано; если кадров не хватает даже на низкой чёткости, главный цикл прижимает дальность мелочей
export const LQ = { k: 1 };
// список треугольников покороче для дали: вершины те же, край куска и отмеченные вершины (lock) не двигаются — щелей с соседями нет
let ID = null, SLOW = 0;
export function slim(I, P, { lock = null, err = 0.4, col = null, cw = 0, cs = 3, ext = null, ew = 0, keep = 0.02 } = {}) {
  if (!ok || I.length < 900) return I; const n = P.length / 3; if (!ID || ID.length < n) ID = new Int32Array(n); const L = [], J = new Uint32Array(I.length); for (let i = 0; i < I.length; i++) { let q = ID[I[i]]; if (!q) { L.push(I[i]); q = ID[I[i]] = L.length; } J[i] = q - 1; }
  const m = L.length, ks = Math.max(1, (col ? cs : 0) + (ext ? 1 : 0)), V = new Float32Array(m * 3), A = new Float32Array(m * ks), K = new Uint8Array(m); for (let i = 0; i < m; i++) { const v = L[i]; ID[v] = 0; V[i * 3] = P[v * 3]; V[i * 3 + 1] = P[v * 3 + 1]; V[i * 3 + 2] = P[v * 3 + 2]; if (col) for (let c = 0; c < cs; c++) A[i * ks + c] = col[v * cs + c] * cw; if (ext) A[i * ks + ks - 1] = ext[v * 3] * ew; if (lock?.(v)) K[i] = 1; }
  try { const [r] = attrs(J, V, A, ks, K, Math.max(12, Math.floor(I.length * keep / 3) * 3), err); if (r.length < 3) return I; const o = new (I.constructor === Uint16Array ? Uint16Array : Uint32Array)(r.length); for (let i = 0; i < r.length; i++) o[i] = L[r[i]]; return o; } catch (e) { if (!SLOW++) console.warn('slim', e); return I; }
}
const attrs = (I, V, A, k, K, target, err) => MS.simplifyWithAttributes(I, V, 3, A, k, Array(k).fill(1), K, target, err, ['LockBorder', 'ErrorAbsolute']);
export const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

// тот же набор вершин, но меньше треугольников
export function lighter(g, ratio = 0.3, err = 0.04) {
  if (!ok || !g.index || g.index.count < 900 || !(g.attributes.position.array instanceof Float32Array)) return g;
  try { const I = new Uint32Array(g.index.array), [r] = MS.simplify(I, g.attributes.position.array, 3, Math.max(96, Math.floor(I.length * ratio / 3) * 3), err); if (r.length > I.length * 0.85 || r.length < 12) return g;
    const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(g.attributes.position.count > 65535 ? r : new Uint16Array(r), 1)); o.boundingBox = g.boundingBox; if (!g.boundingSphere) g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; return o; } catch (e) { console.warn('lod', e); return g; }
}
// гладкая копия без развёртки — для крашеных деталей без текстур (у них все вершины разрезаны, обычное упрощение не берёт)
export function welded(g, ratio, err) {
  const P = g.attributes.position, M = new Map(), v = [], id = new Uint32Array(P.count); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(a => Math.round(a * 1000)).join(); let n = M.get(k); if (n === undefined) { M.set(k, n = v.length / 3); v.push(P.getX(i), P.getY(i), P.getZ(i)); } id[i] = n; }
  const I = [], G = g.index?.array, n = G ? G.length : P.count; for (let i = 0; i < n; i += 3) { const [a, b, c] = [0, 1, 2].map(k => id[G ? G[i + k] : i + k]); if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.setIndex(I); const r = lighter(o, ratio, err); if (r === o) return g; const q = r.toNonIndexed(); q.computeVertexNormals(); q.computeBoundingSphere(); return q;
}
// дальняя копия: вершины собираются по клеткам (остаётся самая внешняя — силуэт не худеет), у каждого треугольника своя развёртка
export function blocky(g, cell) {
  const A = g.attributes, P = A.position, n = P.count, I = g.index?.array, m = I ? I.length : n; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2, M = new Map(), id = new Int32Array(n), rep = [], far = i => Math.hypot(P.getX(i) - cx, P.getY(i) - cy, P.getZ(i) - cz), f = (v, lo) => Math.floor((v - lo) / cell + 0.5);
  for (let i = 0; i < n; i++) { const k = f(P.getX(i), b.min.x) * 4194304 + f(P.getY(i), b.min.y) * 2048 + f(P.getZ(i), b.min.z); let q = M.get(k); if (q === undefined) { M.set(k, q = rep.length); rep.push(i); } else if (far(i) > far(rep[q])) rep[q] = i; id[i] = q; }
  const S = new Set(), T = []; for (let i = 0; i < m; i += 3) { const v = [0, 1, 2].map(c => (I ? I[i + c] : i + c)), [a, c, e] = v.map(q => id[q]); if (a === c || c === e || a === e) continue; const k = [a, c, e].sort((x, y) => x - y).join(); if (S.has(k)) continue; S.add(k); T.push(...v); } if (T.length < 12 || T.length > m * 0.8) return g;
  const o = new THREE.BufferGeometry(); for (const k in A) { const a = A[k], w = a.itemSize, F = new Float32Array(T.length * w), geo = k === 'position'; T.forEach((v, i) => { const q = geo ? rep[id[v]] : v; for (let c = 0; c < w; c++) F[i * w + c] = a.getComponent(q, c); }); o.setAttribute(k, new THREE.BufferAttribute(F, w)); } o.computeBoundingSphere(); return o;
}
// куски, связанные треугольниками (ветки, пучки листьев)
export function pieces(g) {
  const I = g.index.array, p = Int32Array.from({ length: g.attributes.position.count }, (_, i) => i), f = i => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; };
  for (let i = 0; i < I.length; i += 3) { const a = f(I[i]); p[f(I[i + 1])] = a; p[f(I[i + 2])] = a; } const M = new Map(); for (let i = 0; i < I.length; i += 3) { const k = f(I[i]); let L = M.get(k); if (!L) M.set(k, L = []); L.push(I[i], I[i + 1], I[i + 2]); } return [...M.values()];
}
// листва: остаётся часть пучков, но чуть крупнее — крона такая же густая
export function leaves(g, keep) {
  const L = pieces(g); if (L.length < 60) return lighter(g, keep, 0.06); const A = g.attributes, src = {}, idx = [], S = Math.min(1.5, 1 / Math.sqrt(keep)); for (const k in A) src[k] = []; let n = 0, acc = 0;
  for (const T of L) { acc += keep; if (acc < 1) continue; acc -= 1; const m = new Map(); let cx = 0, cy = 0, cz = 0; for (const i of T) if (!m.has(i)) { m.set(i, n + m.size); cx += A.position.getX(i); cy += A.position.getY(i); cz += A.position.getZ(i); } cx /= m.size; cy /= m.size; cz /= m.size;
    for (const i of m.keys()) for (const k in A) { const a = A[k]; if (k === 'position') src[k].push(cx + (a.getX(i) - cx) * S, cy + (a.getY(i) - cy) * S, cz + (a.getZ(i) - cz) * S); else for (let c = 0; c < a.itemSize; c++) src[k].push(a.getComponent(i, c)); } for (const i of T) idx.push(m.get(i)); n += m.size; }
  const o = new THREE.BufferGeometry(); for (const k in A) o.setAttribute(k, new THREE.Float32BufferAttribute(src[k], A[k].itemSize)); o.setIndex(idx); o.computeBoundingSphere(); return o;
}
// ствол: крупные ветки остаются, мелкие веточки внутри кроны убираются
function trunk(g, keep) {
  const L = pieces(g), P = g.attributes.position; if (L.length < 6) return lighter(g, keep, 0.06);
  const size = T => { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const i of T) for (let c = 0; c < 3; c++) { const v = P.getComponent(i, c); a[c] = Math.min(a[c], v); b[c] = Math.max(b[c], v); } return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); };
  const S = L.map(T => [size(T), T]).sort((a, b) => b[0] - a[0]), max = g.index.count * keep * 1.6, I = []; for (const [, T] of S) { if (I.length && I.length + T.length > max) break; for (const i of T) I.push(i); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(I); if (!g.boundingSphere) g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; return lighter(o, 0.55, 0.05);
}
const leafy = m => m.alphaTest > 0 || m.transparent;
export const lightTree = parts => parts.map(([g, m]) => [!g.index ? g : leafy(m) ? leaves(g, 0.42) : trunk(g, 0.3), m]);

// ---------- что в кадре: клин обзора камеры сверху ----------
const D = new THREE.Vector3();
// зеркала машины включены: в списки попадает и узкий сектор сзади, до 170 м
export const REAR = { on: false, dx: 0, dz: 0 };
export function wedge(cam) {
  cam.getWorldDirection(D); const h = Math.hypot(D.x, D.z), tv = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1), den = h - tv * Math.abs(D.y); if (den < 0.2) return null;   // смотрим почти сверху — в кадре всё вокруг
  const a = Math.min(1.5, Math.atan(tv * cam.aspect / den) + 0.16); return { x: cam.position.x, y: cam.position.y, z: cam.position.z, dx: D.x / h, dz: D.z / h, c: Math.cos(a), s: Math.sin(a), m: REAR.on ? { x: cam.position.x, z: cam.position.z, dx: REAR.dx, dz: REAR.dz, c: 0.848, s: 0.53 } : null };
}
export const seen = (w, x, z, r) => { if (!w) return true; const ex = x - w.x, ez = z - w.z, f = ex * w.dx + ez * w.dz, u = Math.abs(-ex * w.dz + ez * w.dx); return u * w.c - f * w.s < r || (w.m && f < 0 && ex * ex + ez * ez < 28900 ? seen(w.m, x, z, r) : false); };
// закрыто домами (occl.js): x, z, r — место и радиус, t — высота верха
export const shut = (w, x, z, r, t) => !!w && !!w.o && !(w.m && (x - w.x) * w.dx + (z - w.z) * w.dz < 6) && w.o.ball(x, z, r, t);
// На скорости списки «что в кадре» (деревья, предметы, клумбы, кусты, фонари) устаревали все разом, и раз в несколько кадров выходил рывок.
// Теперь они пересобираются по очереди — по одному за кадр; ждать можно не дольше трёх кадров, а при резком повороте или смене камеры — ни одного
export const PACE = { v: 0, n: 0, next(v) { this.v = v; this.n = 0; }, reach(a, b) { return Math.min(b, Math.max(a, this.v * 0.07)); } };
const cut = (a, b) => !a !== !b || !a?.zn !== !b?.zn || !a?.m !== !b?.m || (a && b && (a.dx * b.dx + a.dz * b.dz < 0.98 || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 144));
export function turn(o, a, b) { if (PACE.n && !(o.late > 2) && !cut(a, b)) { o.late = (o.late || 0) + 1; return false; } o.late = 0; PACE.n++; return true; }
export const turned = (a, b) => !a !== !b || !a?.zn !== !b?.zn || (b?.zn && !inZone(b.zn, a.x, a.y, a.z)) || !a?.m !== !b?.m || (a && b && (a.dx * b.dx + a.dz * b.dz < 0.995 || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 36));

// тени: в карту теней попадают только первые n копий (список отсортирован от ближних к дальним)
export function shadowFirst(im) {
  im.userData.sh = 0; let c = 0; im.onBeforeShadow = () => { c = im.count; im.count = Math.min(im.userData.only ? 1e9 : c, im.userData.sh); }; im.onAfterShadow = () => { im.count = c; }; return im;
}
// ---------- предметы только для тени ----------
// в основной проход они не попадают совсем: включаются лишь на время расчёта карты теней. userData.on = false — сейчас не нужен
export const SH = new Set();
export function caster(o) { o.visible = false; o.castShadow = true; o.receiveShadow = false; SH.add(o); if (o.isInstancedMesh) o.addEventListener('dispose', () => SH.delete(o)); return o; }
export function uncast(o) { SH.delete(o); }
export function shadowPass(map) { const f = map.render; map.render = function (l, s, c) { if (l.length) for (const o of SH) o.visible = o.userData.on !== false; try { return f.call(map, l, s, c); } finally { for (const o of SH) o.visible = false; } }; }
export function shadowOnly(g, m, cap) { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.userData.on = false; return caster(im); }
export const setShadow = (im, n) => { im.count = n; im.userData.on = n > 0; if (n) part(im.instanceMatrix, n * 16); };
// в видеопамять уходит только занятая часть списка
export const part = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
// силуэт сложной модели для тени: все детали одним слоем, вершины склеены, мелочь внутри убрана. L — [сетка, матрица]
export function hull(L, keep = 0.14, err = 0.003) {
  const M = new Map(), v = [], I = [], V = new THREE.Vector3(), q = a => Math.round(a * 400) + 16384;
  for (const [g, m] of L) { const P = g.attributes.position, G = g.index?.array, n = G ? G.length : P.count, id = new Uint32Array(P.count); for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).applyMatrix4(m); const k = (q(V.x) * 32768 + q(V.y)) * 32768 + q(V.z); let j = M.get(k); if (j === undefined) { M.set(k, j = v.length / 3); v.push(V.x, V.y, V.z); } id[i] = j; } for (let i = 0; i < n; i += 3) { const a = id[G ? G[i] : i], b = id[G ? G[i + 1] : i + 1], c = id[G ? G[i + 2] : i + 2]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } }
  let idx = new Uint32Array(I); if (ok && I.length > 900) try { const [r] = MS.simplify(idx, new Float32Array(v), 3, Math.max(600, Math.floor(I.length * keep / 3) * 3), err); if (r.length >= 12) idx = r; } catch (e) { console.warn('hull', e); }
  const R = new Map(), pos = [], out = Array.from(idx, i => { let j = R.get(i); if (j === undefined) { R.set(i, j = pos.length / 3); pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); } return j; }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(out); g.computeBoundingSphere(); return g;
}
export const SHM = new THREE.MeshBasicMaterial();

// большая сетка — на куски по карте, чтобы не рисовать то, что за спиной
export function tiles(g, cell = 380) {
  if (!g.index || g.index.count < 6000) return [g]; const I = g.index.array, P = g.attributes.position, M = new Map();
  for (let i = 0; i < I.length; i += 3) { const x = (P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2])) / 3, z = (P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3, k = Math.floor(x / cell) * 1000 + Math.floor(z / cell); let L = M.get(k); if (!L) M.set(k, L = []); L.push(I[i], I[i + 1], I[i + 2]); }
  const big = P.count > 65535, V = new THREE.Vector3(); return [...M.values()].map(L => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(L) : new Uint16Array(L), 1)); const b = new THREE.Box3(); for (const i of L) b.expandByPoint(V.fromBufferAttribute(P, i)); o.boundingBox = b; o.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return o; });
}
