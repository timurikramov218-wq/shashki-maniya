import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARBON } from './carbon-data.js';
import { HOODS } from './hoods.js';
import { dirtMat } from './dirt.js';

// Карбон: капот, зеркала и низ бампера — это сами детали модели, поверх которых ложится карбон (по их же треугольникам),
// крыша — отдельный лист точно по проёму, спойлер, пороги и рёбра диффузора — новые детали, подогнанные под кузов.
export const PARTS = [['hood', 'Капот', 9], ['roof', 'Крыша', 6], ['mir', 'Зеркала', 1], ['sp', 'Спойлер', 0], ['sk', 'Пороги', 0], ['dif', 'Диффузор', 0]];
export const hasPart = (id, p) => { const C = CARBON[id]; return !!C && (p === 'hood' ? !!(C.t.hood || HOODS[id]) : p === 'mir' ? !!C.t.mirL : p === 'sp' ? !!(C.sp || C.t.wing) : p === 'dif' ? !!(C.dif || C.t.dif?.length) : !!C[p]); };
export const carbonKg = cb => PARTS.reduce((a, [k, , kg]) => a + (cb?.[k] ? kg : 0), 0);

const bits = (s, n) => { const m = new Uint8Array(n); if (s === 1) return m.fill(1); if (!s) return m; let p = 0, v = 0, x = 0, sh = 0; for (const c of atob(s)) { const q = c.charCodeAt(0); x |= (q & 127) << sh; sh += 7; if (q & 128) continue; if (v) m.fill(1, p, p + x); p += x; v ^= 1; x = sh = 0; } return m; };

// ---------- плетение: саржа 2×2, жгут 7 мм ----------
const TILE = 0.056;   // плитка — 8 жгутов
let TX = null;
function textures() {
  if (TX) return TX; const N = 512, K = 8, S = N / K, col = new Uint8ClampedArray(N * N * 4), nor = new Uint8ClampedArray(N * N * 4), rgh = new Uint8ClampedArray(N * N * 4);
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, jt = Array.from({ length: K * K * 2 }, () => rnd()), fib = Array.from({ length: N }, () => rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = Math.floor(x / S), j = Math.floor(y / S), warp = ((i + j) & 3) < 2, u = (x % S) / S - 0.5, v = (y % S) / S - 0.5;   // warp — жгут идёт по y
    const a = warp ? u : v, k0 = warp ? ((j + i) & 3) : ((i + j) & 3) - 2, t = ((warp ? v : u) + 0.5 + (k0 & 1)) / 2;   // t — вдоль выхода жгута наверх (он длиной в две клетки)
    const across = a * 2, edge = Math.min(1, (0.5 - Math.abs(a)) * 9), arch = Math.sin(Math.PI * Math.min(1, Math.max(0, t))), f = fib[warp ? x : y], q = (y * N + x) * 4;
    const L = ((warp ? 22 : 42) + jt[(warp ? i : j) * K + (warp ? 0 : 1)] * 6 + (f - 0.5) * 12) * (0.35 + 0.65 * edge) * (0.72 + 0.28 * arch);
    col[q] = L; col[q + 1] = L * 1.01; col[q + 2] = L * 1.05; col[q + 3] = 255;
    const nA = across * 0.5 + (f - 0.5) * 0.12, nB = (t - 0.5) * 0.42, nx = warp ? nA : nB, ny = warp ? nB : nA, l = 1 / Math.hypot(nx, ny, 1);
    nor[q] = (nx * l * 0.5 + 0.5) * 255; nor[q + 1] = (-ny * l * 0.5 + 0.5) * 255; nor[q + 2] = (l * 0.5 + 0.5) * 255; nor[q + 3] = 255;
    rgh[q] = 0; rgh[q + 1] = 95 + (1 - edge) * 120 + f * 26; rgh[q + 2] = 150; rgh[q + 3] = 255;
  }
  const mk = (d, srgb) => { const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(new ImageData(d, N, N), 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  return (TX = { map: mk(col, true), normalMap: mk(nor), orm: mk(rgh) });
}
function material() {
  const T = textures(), m = new THREE.MeshPhysicalMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.orm, metalnessMap: T.orm, roughness: 1, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -4 });
  m.name = 'weave'; m.userData.shared = 1; return m;
}

// ---------- детали самой модели ----------
const src = o => o.userData.g0 || o.geometry;   // в тюнинге кузов разрезан: берём целую геометрию
function meshes(body) { const L = []; body.traverse(o => { if (o.isMesh && !o.isSprite && !o.isSkinnedMesh && !o.userData.cb && !o.userData.own) L.push(o); }); return L; }
// треугольники → карбон: координаты кузова, развёртка по главной оси грани, y выше top срезается
function shell(body, picks, top) {
  const P = [], N = [], U = [], inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), A = [0, 1, 2].map(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3() })), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), g = new THREE.Vector3();
  for (const [o, sel] of picks) {
    const G = src(o), ix = G.index, ap = G.attributes.position, an = G.attributes.normal; M.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(M);
    for (const [start, mask] of sel) for (let t = 0; t < mask.length; t++) {
      if (!mask[t]) continue;
      for (let k = 0; k < 3; k++) { const q = start + t * 3 + k, i = ix ? ix.getX(q) : q; A[k].p.fromBufferAttribute(ap, i).applyMatrix4(M); if (an) A[k].n.fromBufferAttribute(an, i).applyMatrix3(nm).normalize(); }
      g.crossVectors(e1.subVectors(A[1].p, A[0].p), e2.subVectors(A[2].p, A[0].p)); if (!(g.lengthSq() > 1e-16)) continue; g.normalize(); for (const q of A) if (!(q.n.lengthSq() > 0.5)) q.n.copy(g);   // битые нормали в модели
      const ax = Math.abs(g.x), ay = Math.abs(g.y), az = Math.abs(g.z), w = ay > ax && ay > az ? 1 : ax > az ? 0 : 2;
      let F = A.map(a => [a.p.x, a.p.y, a.p.z, an ? a.n.x : g.x, an ? a.n.y : g.y, an ? a.n.z : g.z]);
      if (top !== undefined && F.some(a => a[1] > top)) { const R = []; for (let i = 0; i < F.length; i++) { const a = F[i], b = F[(i + 1) % F.length], ia = a[1] <= top, ib = b[1] <= top; if (ia) R.push(a); if (ia !== ib) { const s = (top - a[1]) / (b[1] - a[1]); R.push(a.map((v, c) => v + (b[c] - v) * s)); } } F = R; if (F.length < 3) continue; }
      for (let i = 1; i + 1 < F.length; i++) for (const a of [F[0], F[i], F[i + 1]]) { P.push(a[0] + a[3] * 0.0008, a[1] + a[4] * 0.0008, a[2] + a[5] * 0.0008); N.push(a[3], a[4], a[5]); U.push((w === 0 ? a[2] : a[0]) / TILE, (w === 1 ? a[2] : a[1]) / TILE); }
    }
  }
  return P.length ? geo(P, N, U) : null;
}
function geo(P, N, U, I) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (I) g.setIndex(I); if (!N) g.computeVertexNormals(); return g; }
function picksOf(body, list) {
  const L = meshes(body), R = [];
  for (const [n, k, mat, mask] of list || []) {
    let c = -1; const o = L.find(q => { const G = src(q); return (G.index ? G.index.count : G.attributes.position.count) / 3 === n && [].concat(q.material).map(m => m.name).join('/').slice(0, 40) === mat && ++c === k; });
    if (o) R.push([o, [[0, bits(mask, n)]]]); else console.warn('карбон: нет детали', n, k, mat);
  }
  return R;
}
// капот — маска из hoods.js; берём лак и всё, что занимает большую часть капота (у Ghost капот другого цвета)
function hoodPicks(car, id) {
  const H = HOODS[id], u = car.userData, body = u.body; if (CARBON[id].t.hood) { const P = picksOf(body, CARBON[id].t.hood), set = new Set(P.map(q => q[0])); P.rest = meshes(body).filter(o => !set.has(o) && !Array.isArray(o.material)).map(o => { const G = src(o), n = (G.index ? G.index.count : G.attributes.position.count) / 3 | 0; return [o, [[0, new Uint8Array(n).fill(1)]], o.material]; }); return P; } if (!H) return [];
  const want = new Map(H.m.map(m => [m[0] + ':' + m[1], m[2]])), cnt = {}, R = [], area = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0;
  for (const o of meshes(body)) {
    const G = src(o), all = G.index ? G.index.count : G.attributes.position.count, multi = Array.isArray(o.material);
    for (const q of G.groups.length ? G.groups : [{ start: 0, count: all, materialIndex: 0 }]) {
      const n = (Math.min(all, q.start + q.count) - q.start) / 3, k = cnt[n] = (cnt[n] ?? -1) + 1, w = want.get(n + ':' + k); if (!w) continue; const m = multi ? o.material[q.materialIndex] : o.material, mask = bits(w, n); let S = 0;
      for (let t = 0; t < n; t++) if (mask[t]) { const i = q.start + t * 3, ix = G.index, f = (v, j) => v.fromBufferAttribute(G.attributes.position, ix ? ix.getX(j) : j).applyMatrix4(o.matrixWorld); f(a, i); f(b, i + 1); f(c, i + 2); b.sub(a); c.sub(a); S += Math.abs(b.z * c.x - b.x * c.z) / 2; }
      area.set(m, (area.get(m) || 0) + S); sum += S; R.push([o, [[q.start, mask]], m]);
    }
  }
  let lac = 0; for (const [m, v] of area) if ((u.paints || []).includes(m)) lac += v;   // есть лак — карбон только вместо него: подкладка и решётки остаются
  const own = r => (u.paints || []).includes(r[2]) || lac < sum * 0.25 && !r[2].transparent && area.get(r[2]) > sum * 0.4, P = R.filter(own); P.rest = R.filter(r => !own(r)); return P;
}
const GET = ['getX', 'getY', 'getZ', 'getW'];
// эмблемы и значки капота: мелочь, лежащая прямо на лаке, — её карбон закрыл бы; возвращаем копию чуть выше
function badges(body, picks, skin, D) {
  if (!picks.rest?.length || !skin) return []; const C = 0.05, cell = new Map(), P = skin.attributes.position, key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), out = [];
  for (let i = 0; i < P.count; i += 3) {
    const x = [P.getX(i), P.getX(i + 1), P.getX(i + 2)], z = [P.getZ(i), P.getZ(i + 1), P.getZ(i + 2)], d = (x[1] - x[0]) * (z[2] - z[0]) - (x[2] - x[0]) * (z[1] - z[0]); if (Math.abs(d) < 1e-9) continue;
    const t = [x[0], z[0], x[1] - x[0], z[1] - z[0], x[2] - x[0], z[2] - z[0], d, P.getY(i), P.getY(i + 1), P.getY(i + 2)];
    for (let a = Math.floor(Math.min(...x) / C); a <= Math.floor(Math.max(...x) / C); a++) for (let b = Math.floor(Math.min(...z) / C); b <= Math.floor(Math.max(...z) / C); b++) { const k = a * 4096 + b; cell.has(k) ? cell.get(k).push(t) : cell.set(k, [t]); }
  }
  const top = (x, z) => { let y = -9; for (const t of cell.get(key(x, z)) || []) { const px = x - t[0], pz = z - t[1], u = (px * t[5] - pz * t[4]) / t[6], v = (pz * t[2] - px * t[3]) / t[6]; if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) y = Math.max(y, t[7] + (t[8] - t[7]) * u + (t[9] - t[7]) * v); } return y; };
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), M = new THREE.Matrix4(), v = [0, 1, 2].map(() => new THREE.Vector3()), S = 0.02, near = new Map(), T = [];
  for (const [o, sel, m] of picks.rest) {
    const G = src(o), ix = G.index, A = G.attributes.position; M.multiplyMatrices(inv, o.matrixWorld);
    for (const [start, mask] of sel) for (let t = 0; t < mask.length; t++) {
      if (!mask[t]) continue; const q = [0, 1, 2].map(k => (ix ? ix.getX(start + t * 3 + k) : start + t * 3 + k)); q.forEach((i, k) => v[k].fromBufferAttribute(A, i).applyMatrix4(M));
      const cx = (v[0].x + v[1].x + v[2].x) / 3, cy = (v[0].y + v[1].y + v[2].y) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3, h = cy - top(cx, cz); if (!(h > -0.003 && h < 0.012)) continue;
      const n = T.length, k = Math.floor(cx / S) * 65536 + Math.floor(cz / S); T.push([o, m, M.clone(), q, cx, cz, k]); near.has(k) ? near.get(k).push(n) : near.set(k, [n]);
    }
  }
  // кучки соседних граней; длинное (полосы, уплотнители) не трогаем
  const seen = new Set(), by = new Map(); for (const k0 of near.keys()) {
    if (seen.has(k0)) continue; const Q = [k0], K = []; seen.add(k0); while (Q.length) { const k = Q.pop(); K.push(k); for (const a of [-65536, 0, 65536]) for (const b of [-1, 0, 1]) if (near.has(k + a + b) && !seen.has(k + a + b)) { seen.add(k + a + b); Q.push(k + a + b); } }
    const L = K.flatMap(k => near.get(k)).map(n => T[n]), ex = i => Math.max(...L.map(t => t[i])) - Math.min(...L.map(t => t[i])); if (L.length > 60000 || ex(4) > 0.3 || ex(5) > 0.2) continue;
    for (const t of L) { const id = t[0].uuid + t[1].uuid; by.has(id) ? by.get(id).push(t) : by.set(id, [t]); }
  }
  for (const B of by.values()) {
    const [o, m, W] = B[0], G = src(o), g = new THREE.BufferGeometry(), I = B.flatMap(t => t[3]);
    for (const n in G.attributes) { const a = G.attributes[n], f = new Float32Array(I.length * a.itemSize); I.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) f[j * a.itemSize + c] = a[GET[c]](i); }); g.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize)); }
    g.applyMatrix4(W); g.translate(0, 0.0014, 0.0004); let c = D.badge.get(m); if (!c) { c = m.clone(); c.polygonOffset = true; c.polygonOffsetFactor = -3; c.polygonOffsetUnits = -12; D.badge.set(m, c); } out.push([g, c]);
  }
  return out;
}

// ---------- новые детали ----------
// полоса из сечений: rows — [сечение][точка] = [x, y, z]
function strip(rows, flip) {
  const P = [], U = [], I = [], n = rows[0].length; let L = 0;
  rows.forEach((r, i) => { if (i) L += Math.hypot(...r[0].map((v, c) => v - rows[i - 1][0][c])); let w = 0; r.forEach((p, k) => { if (k) w += Math.hypot(...p.map((v, c) => v - r[k - 1][c])); P.push(...p); U.push(L / TILE, w / TILE); }); });
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < n; k++) { const a = i * n + k, b = a + n; flip ? I.push(a, a + 1, b, b, a + 1, b + 1) : I.push(a, b, a + 1, b, b + 1, a + 1); }
  return geo(P, null, U, I);
}
const loft = (S, cuts, flip) => cuts.map(([a, b]) => strip(S.map(r => r.slice(a, b + 1)), flip));   // каждая грань сечения — со своими нормалями
// плоская пластина толщиной h по контуру [z, y] на высоте x
function plate(C, x, h) {
  C = C.filter(([z, y], i) => { const q = C[(i + C.length - 1) % C.length]; return Math.hypot(z - q[0], y - q[1]) > 0.0005; });   // совпавшие точки ломают фаску
  const s = new THREE.Shape(C.map(([z, y]) => new THREE.Vector2(z, y))), ex = bevelEnabled => new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 1 }); let g = ex(true); if (g.attributes.position.array.some(v => v !== v)) { g.dispose(); g = ex(false); } g.rotateY(-Math.PI / 2); g.translate(x + h / 2, 0, 0);
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / TILE, p.getY(i) / TILE); const q = g.index ? g.toNonIndexed() : g; return q;
}
const join = L => { const g = mergeGeometries(L.filter(Boolean).map(q => q.index ? q.toNonIndexed() : q)); return g; };
const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, mir = (f, w, n) => Array.from({ length: n * 2 + 1 }, (_, i) => f((i / n - 1) * w));
const lerpT = (T, x) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const a = T[i], b = T[i + 1], k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1))); return a.map((v, c) => v + (b[c] - v) * k); };

function roofGeo({ F, R, X, n: [NZ, NX], y }) {
  const rows = []; for (let a = 0; a < NZ; a++) { const r = []; for (let b = 1 - NX; b < NX; b++) { const q = Math.abs(b), u = q / (NX - 1), zf = F[0] + (F[1] - F[0]) * u * u, zb = R[0] + (R[1] - R[0]) * u * u, z = zb + (zf - zb) * a / (NZ - 1); r.push([lerpT(X, z)[1] * b / (NX - 1), y[a * NX + q] / 1000 + 0.0035, z]); } rows.push(r); }
  const top = strip(rows, false), E = [];   // кромка листа загнута вниз
  const rim = (L, f) => E.push(strip(L.map(p => [p, [p[0], p[1] - 0.007, p[2]]]), f)); rim(rows[0], true); rim(rows[NZ - 1], false); rim(rows.map(r => r[0]), false); rim(rows.map(r => r[r.length - 1]), true);
  const uv = top.attributes.uv, p = top.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
  return join([top, ...E]);
}
function spoilerGeo({ w, p, roof }) {
  const S = mir(x => {
    const [, z, y, d5, d10] = lerpT(p, Math.abs(x)), k = ease((w - Math.abs(x)) / 0.16), t = roof ? 0.062 : 0.02, h = roof ? 0.01 : 0.036;
    return [[z + 0.1, d10 - 0.001], [z + 0.075, (d10 + d5) / 2 + 0.003], [z + 0.05, d5 + 0.004 + 0.004 * k], [z + 0.026, (d5 + y) / 2 + 0.007 + h * 0.2 * k], [z + 0.006, y + 0.006 + h * 0.52 * k], [z - t * 0.5 * k, y + 0.005 + h * 0.8 * k], [z - t * k, y + 0.004 + h * k], [z - (t + 0.002) * k, y + 0.001 + (h - 0.009) * k], [z - 0.002, y - 0.012], [z + 0.03, y - 0.02]].map(([zz, yy]) => [x, yy, zz]);
  }, w, 26);
  return join(loft(S, [[0, 6], [6, 7], [7, 9]], false));
}
function skirtGeo({ z: [a, b], p }) {
  const n = p.length, L = [];
  for (const s of [1, -1]) {
    const S = p.map(([y0, x0, x1], i) => { const z = a + (b - a) * i / (n - 1), k = ease(Math.min(i, n - 1 - i) / 2.2), y = y0 / 1000, X = x0 / 1000, X1 = Math.max(x1, x0 - 30) / 1000, o = 0.042 * k; return [[X1 - 0.004, y + 0.056], [X1 + 0.004, y + 0.05], [Math.max(X, X1) + 0.007 * k + 0.002, y + 0.03], [X + 0.018 * k + 0.002, y + 0.012], [X + o, y + 0.003], [X + o, y - 0.006], [X - 0.07, y - 0.008]].map(([x, yy]) => [x * s, yy, z]); });
    L.push(...loft(S, [[0, 4], [4, 5], [5, 6]], s > 0));
    const q = p[1], y = q[0] / 1000, x = q[1] / 1000 + 0.036, z = a + (b - a) / (n - 1); L.push(plate([[z, y - 0.004], [z + 0.24, y - 0.004], [z + 0.13, y + 0.022], [z + 0.045, y + 0.062], [z + 0.012, y + 0.062]], x * s, 0.006));
  }
  return join(L);
}
function finsGeo({ yb, w, z: [q, c], f }, yt) {
  const Z = x => Math.max(-9, q * x * x + c), L = [];
  const S = mir(x => { const z = Z(x), k = ease((w - Math.abs(x)) / 0.05); return [[z + 0.2, yb - 0.002], [z - 0.022 * k, yb - 0.004], [z - 0.022 * k, yb - 0.013], [z + 0.2, yb - 0.02]].map(([zz, yy]) => [x, yy, zz]); }, w, 14); L.push(...loft(S, [[0, 1], [1, 2], [2, 3]], true));
  for (const [x, ...pr] of f) {
    const zb = Z(x), H = pr.slice(0, 5).map((v, i) => { const y = yb + (yt - yb) * i / 6; return [Math.min(zb + 0.12, Math.max(zb - 0.05, v ?? zb)), y]; }), C = [[zb + 0.2, yb - 0.018], [zb + 0.02, yb - 0.04], [zb - 0.034, yb - 0.034]];
    H.forEach(([z, y], i) => C.push([z - 0.006 - 0.026 * (1 - i / 4), y])); C.push([H[4][0] + 0.05, H[4][1]], [zb + 0.2, yb]); for (const s of [1, -1]) L.push(plate(C, x * s, 0.008));
  }
  return join(L);
}

// ---------- на машине ----------
function build(car, id, k) {
  const C = CARBON[id], u = car.userData, B = u.body, D = u.carbon, L = []; car.updateMatrixWorld(true);
  const add = (g, slot, cast) => { if (!g) return; const o = new THREE.Mesh(g, D.mat); o.name = 'карбон ' + k; o.userData.cb = 1; o.castShadow = !!cast; o.receiveShadow = true; L.push({ o, slot }); };
  if (k === 'hood') { const P = hoodPicks(car, id), g = shell(B, P); add(g, 'engine'); for (const [q, m] of badges(B, P, g, D)) { add(q, 'engine'); L[L.length - 1].o.material = m; } }
  else if (k === 'roof') add(roofGeo(C.roof), null);
  else if (k === 'mir') { add(shell(B, picksOf(B, C.t.mirL)), 'doorFL'); add(shell(B, picksOf(B, C.t.mirR)), 'doorFR'); }
  else if (k === 'sp') { const H = HOODS[id], on = z => (H?.r && z > H.b[2] ? 'engine' : null); if (C.t.wing) add(shell(B, picksOf(B, C.t.wing)), on(-2)); if (C.sp) add(spoilerGeo(C.sp), on(C.sp.p[0][1]), true); }
  else if (k === 'sk') add(skirtGeo(C.sk), null, true);
  else if (k === 'dif') { add(shell(B, picksOf(B, C.t.dif), C.yt), null); if (C.dif) add(finsGeo(C.dif, C.yt), null, true); }
  return L;
}
// куда крепится: в тюнинге капот и зеркала открываются вместе со своей деталью
export function seatCarbon(car) {
  const u = car.userData, D = u.carbon; if (!D) return;
  for (const k in D.parts) for (const { o, slot } of D.parts[k]) { const lid = slot === 'engine' && CARBON[D.id].t.hood && k === 'hood' ? null : slot, P = lid && u.tune?.parts[lid]?.pivot, to = P || u.body; if (o.parent !== to) to.add(o); if (P) o.position.copy(P.position).negate(); else o.position.set(0, 0, 0); o.visible = !!D.on[k]; }
}
export function applyCarbon(car, id, cb) {
  const u = car.userData; if (!CARBON[id] || !u.body || !u.carbon && !(cb && Object.values(cb).some(Boolean))) return;
  const D = u.carbon ||= { id, mat: material(), badge: new Map(), parts: {}, on: {} }; if (!D.dirty && u.dirt) { dirtMat(D.mat, u.dirt, 0); D.dirty = 1; }
  for (const [k] of PARTS) { D.on[k] = !!cb?.[k] && hasPart(id, k); if (D.on[k] && !D.parts[k]) try { D.parts[k] = build(car, id, k); } catch (e) { console.warn('карбон', id, k, e); D.parts[k] = []; } }
  seatCarbon(car);
}
export function freeCarbon(car) { const D = car?.userData.carbon; if (!D) return; for (const k in D.parts) for (const { o } of D.parts[k]) { o.parent?.remove(o); o.geometry.dispose(); } D.mat.dispose(); for (const m of D.badge.values()) m.dispose(); car.userData.carbon = null; }
