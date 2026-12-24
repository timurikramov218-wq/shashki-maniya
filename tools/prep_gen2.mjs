// Общая подготовка машины игрока: запекает трансформации, разворачивает передом к +Z, масштабирует в метры,
// режет колёса по четвертям на WHEEL_xx (крутятся) и CAL_xx (суппорты), упрощает салон, сжимает meshopt.
// node prep_gen.mjs in.glb out.glb cfg.json
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, join, simplifyPrimitive, prune, meshopt, textureCompress, transformMesh, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
const [,, inp, out, cfgPath] = process.argv;
const C = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const RE = k => C[k] ? new RegExp(C[k], 'i') : null;
const WN = RE('wheelNode'), CN = RE('calNode'), DROP = RE('drop'), WHEEL = RE('wheel'), CAL = RE('cal'), INT = RE('interior'), MID = RE('mid');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp), root = doc.getRoot();
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const scene = root.listScenes()[0];
const pathOf = n => { const a = []; for (let p = n; p; p = p.getParentNode()) a.push(p.getName()); return a.join('/'); };
// 1) запекаем мировые матрицы в вершины, все меши — прямо под сценой
const items = [];
for (const n of root.listNodes()) {
  n.setSkin(null);
  const m = n.getMesh(); if (!m) continue;
  if (DROP && DROP.test(pathOf(n))) { n.setMesh(null); continue; }
  if (C.dropMat) { const re = new RegExp(C.dropMat, 'i'); for (const p of m.listPrimitives()) if (re.test(p.getMaterial()?.getName() || '')) m.removePrimitive(p); if (!m.listPrimitives().length) { n.setMesh(null); continue; } }
  items.push([n, m, n.getWorldMatrix(), pathOf(n)]);
}
const used = new Map();
const pathMap = new Map();
for (const [n, m, W, P] of items) {
  const mm = used.has(m) ? m.clone() : m; used.set(m, 1);
  transformMesh(mm, W);
  const nn = doc.createNode(n.getName()).setMesh(mm); scene.addChild(nn); n.setMesh(null); pathMap.set(nn, P);
}
for (const n of root.listNodes()) if (!n.getMesh() && n.getParentNode()) n.dispose();
for (const c of scene.listChildren()) if (!c.getMesh()) c.dispose();
const meshes = () => scene.listChildren().filter(n => n.getMesh());
const box = () => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], v = [];
  for (const n of meshes()) for (const p of n.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], v[j]); mx[j] = Math.max(mx[j], v[j]); } } }
  return { mn, mx }; };
const apply = M => { for (const n of meshes()) transformMesh(n.getMesh(), M); };
// 2) длинная ось → Z; перед → +Z (по материалу задних фонарей или явному флагу)
// модель стоит под углом (yaw, градусы) — ставим ровно; длина тогда считается уже по осям
if (C.yaw) { const a = C.yaw * Math.PI / 180, c = Math.cos(a), q = Math.sin(a); apply([c, 0, -q, 0, 0, 1, 0, 0, q, 0, c, 0, 0, 0, 0, 1]); }
let b = box();
if (b.mx[0] - b.mn[0] > b.mx[2] - b.mn[2]) apply([0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]);
b = box(); const cx = (b.mn[0] + b.mx[0]) / 2, cz = (b.mn[2] + b.mx[2]) / 2, s = C.len / (b.mx[2] - b.mn[2]);
apply([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, -b.mn[1] * s, -cz * s, 1]);
if (C.flip) apply([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]);
b = box(); console.log('box', b.mn.map(x => x.toFixed(2)), b.mx.map(x => x.toFixed(2)));
// 3) колёса: треугольники колёсных материалов → четверть по центру треугольника; далёкие (запаска и т.п.) остаются в кузове
const groups = {};
for (const k of ['FL', 'FR', 'RL', 'RR']) for (const t of ['WHEEL', 'CAL']) { const g = doc.createNode(t + '_' + k); scene.addChild(g); groups[t + '_' + k] = g; }
const quad = (x, z) => (z > 0 ? 'F' : 'R') + (x > 0 ? 'L' : 'R');
const wheelTris = [];
// режим «по шине» (tyre): материалы колёс общие с кузовом — берём всё, что целиком внутри цилиндра шины
if (C.tyre) {
  const TY = new RegExp(C.tyre, 'i'), NOT = RE('notWheel'), B = {}, v = [];
  for (const n of meshes()) for (const p of n.getMesh().listPrimitives()) { if (!TY.test(p.getMaterial()?.getName() || '')) continue; const a = p.getAttribute('POSITION');
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); if (Math.abs(v[0]) < 0.5 || v[1] > 0.95) continue; const e = B[quad(v[0], v[2])] ||= [9, 9, 9, -9, -9, -9]; for (let j = 0; j < 3; j++) { e[j] = Math.min(e[j], v[j]); e[j + 3] = Math.max(e[j + 3], v[j]); } } }
  const Q = Object.entries(B).map(([q, e]) => ({ q, y: (e[1] + e[4]) / 2, z: (e[2] + e[5]) / 2, r: (e[4] - e[1]) / 2 * 1.004, x0: e[0] - (e[0] > 0 ? 0.06 : 0.03), x1: e[3] + (e[0] > 0 ? 0.03 : 0.06) }));
  console.log('tyres', JSON.stringify(Q.map(o => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x.toFixed ? +x.toFixed(3) : x])))));
  for (const n of meshes()) for (const p of n.getMesh().listPrimitives()) { const mn = p.getMaterial()?.getName() || ''; if (NOT && NOT.test(mn)) continue;
    const kind = CAL && CAL.test(mn) ? 'CAL' : 'WHEEL', a = p.getAttribute('POSITION'), idx = p.getIndices(), N = idx ? idx.getCount() : a.getCount(), at = new Int8Array(a.getCount()).fill(-1);
    for (let i = 0; i < at.length; i++) { a.getElement(i, v); for (let k = 0; k < Q.length; k++) { const o = Q[k]; if (v[0] > o.x0 && v[0] < o.x1 && Math.hypot(v[1] - o.y, v[2] - o.z) < o.r) { at[i] = k; break; } } }
    const parts = {}, rest = [];
    for (let i = 0; i < N; i += 3) { const t = idx ? [idx.getScalar(i), idx.getScalar(i + 1), idx.getScalar(i + 2)] : [i, i + 1, i + 2], k = at[t[0]]; if (k >= 0 && at[t[1]] === k && at[t[2]] === k) (parts[Q[k].q] ||= []).push(...t); else rest.push(...t); }
    for (const [q, ids] of Object.entries(parts)) { const np = p.clone(); np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ids))); compactPrimitive(np); groups[kind + '_' + q].addChild(doc.createNode(kind + q).setMesh(doc.createMesh().addPrimitive(np))); }
    if (!Object.keys(parts).length) continue;
    if (rest.length) { p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(rest))); compactPrimitive(p); } else n.getMesh().removePrimitive(p);
  }
} else for (const n of meshes()) for (const p of n.getMesh().listPrimitives()) {
  const mn = p.getMaterial()?.getName() || '', P = pathMap.get(n) || '';
  const kind = (WN && WN.test(P)) || (WHEEL && WHEEL.test(mn)) ? 'WHEEL' : (CN && CN.test(P)) || (CAL && CAL.test(mn)) ? 'CAL' : null; if (!kind) continue;
  wheelTris.push([n, p, kind]);
}
// центры колёс: медиана центров треугольников WHEEL в каждой четверти
const cen = {}; const v0 = [], v1 = [], v2 = [];
const tris = p => { const idx = p.getIndices(); const cnt = idx ? idx.getCount() : p.getAttribute('POSITION').getCount(); const out = []; for (let i = 0; i < cnt; i += 3) out.push(idx ? [idx.getScalar(i), idx.getScalar(i + 1), idx.getScalar(i + 2)] : [i, i + 1, i + 2]); return out; };
const centroid = (a, t) => { a.getElement(t[0], v0); a.getElement(t[1], v1); a.getElement(t[2], v2); return [0, 1, 2].map(j => (v0[j] + v1[j] + v2[j]) / 3); };
const samples = {};
for (const [, p, kind] of wheelTris) { if (kind !== 'WHEEL') continue; const a = p.getAttribute('POSITION'); for (const t of tris(p)) { const c = centroid(a, t); if (c[1] > (C.wheelTop || 1.2)) continue; (samples[quad(c[0], c[2])] ||= []).push(c); } }
const med = arr => { const s = [...arr].sort((x, y) => x - y); return s[s.length >> 1]; };
for (const [k, arr] of Object.entries(samples)) cen[k] = [0, 1, 2].map(j => med(arr.map(c => c[j])));
console.log('wheel centres', JSON.stringify(Object.fromEntries(Object.entries(cen).map(([k, c]) => [k, c.map(x => +x.toFixed(2))]))));
const WR = C.wr || 0.55;
for (const [n, p, kind] of wheelTris) {
  const a = p.getAttribute('POSITION'), parts = {}, rest = [];
  for (const t of tris(p)) { const c = centroid(a, t), q = quad(c[0], c[2]), w = cen[q];
    if (w && Math.hypot(c[0] - w[0], c[1] - w[1], c[2] - w[2]) < WR) (parts[q] ||= []).push(...t); else rest.push(...t); }
  for (const [q, ids] of Object.entries(parts)) {
    const np = p.clone(); np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ids))); compactPrimitive(np);
    groups[kind + '_' + q].addChild(doc.createNode(kind + q).setMesh(doc.createMesh().addPrimitive(np)));
  }
  if (rest.length) { p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(rest))); compactPrimitive(p); } else n.getMesh().removePrimitive(p);
}
for (const g of Object.values(groups)) if (!g.listChildren().length) g.dispose();
console.log('groups', Object.keys(groups).filter(k => groups[k].listChildren().length).join(' '));

// 3б) светящиеся накладки: копии треугольников фонарей/фар с маской свечения из их же текстуры (красное — стоп, яркое — фары)
const maskCache = new Map();
async function maskTex(tex, kind, LUM = C.headLum || 0.55) {
  const key = tex.getName() + kind + LUM + tex.getImage().byteLength; if (maskCache.has(key)) return maskCache.get(key);
  const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = Buffer.alloc(info.width * info.height);
  for (let i = 0; i < o.length; i++) { const r = data[i*3]/255, g = data[i*3+1]/255, b = data[i*3+2]/255, mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = 0.3*r+0.59*g+0.11*b;
    let v = 0;
    if (kind === 'red') v = r > 0.18 && r > g * 1.7 && r > b * 1.7 ? Math.min(1, (r - Math.max(g, b)) * 2.2) : 0;
    else v = mx - mn < 0.25 && l > LUM ? Math.min(1, (l - LUM) / (1 - LUM) * 1.6) : 0;
    o[i] = Math.round(v * 255); }
  const png = await sharp(o, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(0.6).png().toBuffer();
  const t = doc.createTexture(key).setImage(new Uint8Array(png)).setMimeType('image/png'); t.mask = { o, w: info.width, h: info.height }; maskCache.set(key, t); return t;
}
for (const ov of C.overlays || []) {
  const re = new RegExp(ov.mat, 'i'); let mat = null;
  let done = 0; const L = C.len, zc = ov.z ?? 0.3;
  for (const n of meshes()) for (const p of n.getMesh().listPrimitives()) {
    if (!re.test(p.getMaterial()?.getName() || '')) continue; const t0 = p.getMaterial().getBaseColorTexture(); if (!t0) continue;
    const mt = await maskTex(t0, ov.mask, ov.lum); mat = mt.ovl?.[ov.name] || ((mt.ovl ||= {})[ov.name] = doc.createMaterial(ov.name).setBaseColorTexture(mt));
    const a = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), ids = [], q = [0, 0], M = mt.mask;
    const smp = (u, v) => { const x = Math.floor(((u % 1) + 1) % 1 * M.w), y = Math.floor(((v % 1) + 1) % 1 * M.h); return M.o[y * M.w + x]; };
    const lit = t => { let su = 0, sv = 0; for (const i of t) { uv.getElement(i, q); su += q[0]; sv += q[1]; if (smp(q[0], q[1]) > 8) return true; } return smp(su / 3, sv / 3) > 8; };
    for (const t of tris(p)) { const c = centroid(a, t); if ((ov.side === 'rear' ? c[2] < -L * zc : c[2] > L * zc) && lit(t)) ids.push(...t); }
    if (!ids.length) continue;
    const np = p.clone(); np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ids))); compactPrimitive(np); np.setMaterial(mat);
    scene.addChild(doc.createNode(ov.name).setMesh(doc.createMesh(ov.name).addPrimitive(np))); done += ids.length / 3;
  }
  console.log('overlay', ov.name, done);
}
// 3в) краска в атласе: альфа = где краска; цвет краски → серый «рельеф» (в игре умножается на выбранный цвет)
if (C.paintAtlas) {
  const re = new RegExp(C.paintAtlas.mat, 'i'), seen = new Set();
  for (const m of root.listMaterials()) { if (!re.test(m.getName())) continue; const t = m.getBaseColorTexture(); if (!t || seen.has(t)) continue; seen.add(t);
    const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const N = info.width * info.height, ref = C.paintAtlas.ref.map(x => x / 255), rl = 0.3*ref[0]+0.59*ref[1]+0.11*ref[2], tol = C.paintAtlas.tol || 0.06;
    const o = Buffer.alloc(N * 4); let cnt = 0, linL = 0, linN = 0;
    for (let i = 0; i < N; i++) { const r = data[i*3]/255, g = data[i*3+1]/255, b = data[i*3+2]/255, l = 0.3*r+0.59*g+0.11*b || 1e-4;
      // насколько оттенок совпадает с краской (после нормировки яркости) и яркость в разумных пределах
      const k = rl / l, d = Math.hypot(r*k - ref[0], g*k - ref[1], b*k - ref[2]), lr = l / rl;
      let a = Math.max(0, Math.min(1, (tol * 1.6 - d) / (tol * 0.6))) * Math.max(0, Math.min(1, (lr - 0.5) / 0.15)) * Math.max(0, Math.min(1, (2.2 - lr) / 0.3));
      o[i*4] = data[i*3]; o[i*4+1] = data[i*3+1]; o[i*4+2] = data[i*3+2]; o[i*4+3] = Math.round(255 * a); cnt += a;
      if (a > 0.9) { linL += 0.2126 * Math.pow(r, 2.2) + 0.7152 * Math.pow(g, 2.2) + 0.0722 * Math.pow(b, 2.2); linN++; } }
    // закрываем дыры маски (тёмные стыки панелей, тени, шум): расширение и сжатие альфы, но только по малонасыщенным
    // пикселям — салатовые полосы, логотипы и т.п. остаются вне краски; тёмные стыки затем просто темнее в шейдере
    const R = C.paintAtlas.close || 0, W = info.width, H = info.height;
    if (R) {
      const A = new Float32Array(N); for (let i = 0; i < N; i++) A[i] = o[i*4+3] / 255;
      const pass = (src, f) => { const t = new Float32Array(N), u = new Float32Array(N);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = src[y*W+x]; for (let d = -R; d <= R; d++) { const xx = Math.min(W-1, Math.max(0, x+d)); m = f(m, src[y*W+xx]); } t[y*W+x] = m; }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = t[y*W+x]; for (let d = -R; d <= R; d++) { const yy = Math.min(H-1, Math.max(0, y+d)); m = f(m, t[yy*W+x]); } u[y*W+x] = m; }
        return u; };
      const Cl = pass(pass(A, Math.max), Math.min);
      let filled = 0;
      for (let i = 0; i < N; i++) { const r = data[i*3]/255, g = data[i*3+1]/255, b = data[i*3+2]/255, sat = Math.max(r,g,b) - Math.min(r,g,b), l = 0.3*r+0.59*g+0.11*b;
        if (Cl[i] > 0.85 && Cl[i] > A[i] && sat < (C.paintAtlas.closeSat || 0.08) && l > (C.paintAtlas.closeMinL || 0.04)) { o[i*4+3] = Math.round(255 * Cl[i]); filled++; } }
      console.log('paint mask closed', filled);
    }
    const png = await sharp(o, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    t.setImage(new Uint8Array(png)).setMimeType('image/png'); fs.writeFileSync('ac/paintmask_' + m.getName().replace(/\W/g, '').slice(-12) + '.png', png);
    console.log('paint atlas', m.getName(), 'coverage', (cnt / N).toFixed(3), 'linear lum', (linL / linN).toFixed(4));
  }
}
// в модели нет текстур — координаты только мешают склеить вершины
// flat — картинка на детали почти одноцветная: берём средний цвет, картинку выбрасываем; keepUV — картинку (экраны, надписи) сохраняем
for (const m of root.listMaterials()) if (RE('flat')?.test(m.getName()) && m.getBaseColorTexture()) m.setBaseColorTexture(null);
const KUV = RE('keepUV'), hasUV = p => KUV && KUV.test(p.getMaterial()?.getName() || '');
if (C.noUV) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (!hasUV(p)) for (const k of ['TEXCOORD_0', 'TEXCOORD_1', 'TANGENT', 'COLOR_0']) if (p.getAttribute(k)) p.setAttribute(k, null);
// 3г) правка атласов: яркость (gain) и снятие телесного оттенка (tint) с серых деталей — насыщенные красные и зелёные остаются
for (const t of C.retex || []) {
  const re = new RegExp(t.mat, 'i'), seen = new Set();
  for (const m of root.listMaterials()) { const x = m.getBaseColorTexture(); if (!x || !re.test(m.getName()) || seen.has(x)) continue; seen.add(x);
    const { data, info } = await sharp(Buffer.from(x.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      if (t.gain) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, data[i + c] * t.gain);
      if (t.tint) { const r = data[i] / t.tint[0], g = data[i + 1] / t.tint[1], b = data[i + 2] / t.tint[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < (t.tol || 0.3) * mx + 0.02) { const l = Math.min(255, (r + g + b) / 3 * 255 * (t.lum || 1)); data[i] = data[i + 1] = data[i + 2] = l; } } }
    x.setImage(new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer())).setMimeType('image/png'); console.log('retex', m.getName()); }
}
await doc.transform(dedup(), join({ keepNamed: false }), weld());
// 3д) тяжёлая модель из SketchUp (crease): у каждой грани свои вершины, обычное упрощение их не берёт — склеиваем по месту,
// убираем повторные грани, упрощаем с точностью errMM миллиметров и считаем нормали заново (острые рёбра остаются острыми)
if (C.crease) {
  const FINE = RE('fine'), cosC = Math.cos(C.crease * Math.PI / 180); let t0 = 0, t1 = 0, dup = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { if (hasUV(p)) continue;
    const a = p.getAttribute('POSITION'), P = a.getArray(), ix = p.getIndices()?.getArray() || Uint32Array.from({ length: a.getCount() }, (_, i) => i), map = new Map(), pos = [], id = new Uint32Array(a.getCount()), e = [];
    if (P.length !== a.getCount() * 3) throw new Error('stride');
    for (let i = 0; i < id.length; i++) { a.getElement(i, e); const k = Math.round(e[0] * 2e4) + ',' + Math.round(e[1] * 2e4) + ',' + Math.round(e[2] * 2e4); let q = map.get(k); if (q === undefined) { map.set(k, q = pos.length / 3); pos.push(e[0], e[1], e[2]); } id[i] = q; }
    const seen = new Set(), I = []; t0 += ix.length / 3;
    for (let i = 0; i < ix.length; i += 3) { const x = id[ix[i]], y = id[ix[i + 1]], z = id[ix[i + 2]]; if (x === y || y === z || x === z) continue; const k = [x, y, z].sort((u, v) => u - v).join(); if (seen.has(k)) { dup++; continue; } seen.add(k); I.push(x, y, z); }
    if (!I.length) { p.dispose(); continue; }
    // одинаковая ориентация соседних граней (в исходнике вперемешку) — иначе сглаженные нормали гасят друг друга
    { const E = new Map(), T = I.length / 3, ek = (x, y) => x < y ? x * 4194304 + y : y * 4194304 + x; for (let t = 0; t < T; t++) for (let c = 0; c < 3; c++) { const k = ek(I[t * 3 + c], I[t * 3 + (c + 1) % 3]); (E.get(k) || E.set(k, []).get(k)).push(t); }
      const vis = new Uint8Array(T), dir = (t, x, y) => [0, 1, 2].some(c => I[t * 3 + c] === x && I[t * 3 + (c + 1) % 3] === y);
      for (let s0 = 0; s0 < T; s0++) { if (vis[s0]) continue; vis[s0] = 1; const st = [s0]; while (st.length) { const t = st.pop(); for (let c = 0; c < 3; c++) { const x = I[t * 3 + c], y = I[t * 3 + (c + 1) % 3], L = E.get(ek(x, y)); if (L.length !== 2) continue; const h = L[0] === t ? L[1] : L[0]; if (vis[h]) continue; vis[h] = 1; if (dir(h, x, y)) { const z = I[h * 3 + 1]; I[h * 3 + 1] = I[h * 3 + 2]; I[h * 3 + 2] = z; } st.push(h); } } } }
    const V = new Float32Array(pos), sc = MeshoptSimplifier.getScale(V, 3), wheel = /_(Tires|Rotors2?|object_29|RotorsScrew|Callipers)$/.test(p.getMaterial()?.getName() || '');
    const R = MeshoptSimplifier.simplify(new Uint32Array(I), V, 3, 0, (wheel ? C.errWheelMM || C.errMM : FINE && FINE.test(p.getMaterial()?.getName() || '') ? C.errFineMM : C.errMM) / 1000 / sc, [])[0]; t1 += R.length / 3;
    // нормали граней (вес — угол при вершине), сглаживание только с гранями в пределах crease
    const F = new Float32Array(R.length), W = new Float32Array(R.length), at = new Map(), g = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], len = u => Math.hypot(...u) || 1e-12, dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    for (let i = 0; i < R.length; i += 3) { const A = g(R[i]), B = g(R[i + 1]), D = g(R[i + 2]), u = sub(B, A), v = sub(D, A), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = len(n), w = sub(D, B), ar = l;
      for (let c = 0; c < 3; c++) { F[i + c] = n[c] / l; const [s1, s2] = c === 0 ? [u, v] : c === 1 ? [[-u[0], -u[1], -u[2]], w] : [v, w]; W[i + c] = Math.acos(Math.max(-1, Math.min(1, dot(s1, s2) / len(s1) / len(s2)))) * Math.sqrt(ar); (at.get(R[i + c]) || at.set(R[i + c], []).get(R[i + c])).push(i / 3, i + c); } }
    const oP = [], oN = [], oI = [], key = new Map();
    for (let i = 0; i < R.length; i++) { const f = Math.floor(i / 3) * 3, L = at.get(R[i]), n = [0, 0, 0]; for (let j = 0; j < L.length; j += 2) { const h = L[j] * 3, d = F[f] * F[h] + F[f + 1] * F[h + 1] + F[f + 2] * F[h + 2]; if (d < cosC) continue; const w = W[L[j + 1]]; n[0] += F[h] * w; n[1] += F[h + 1] * w; n[2] += F[h + 2] * w; }
      const l = len(n); for (let c = 0; c < 3; c++) n[c] = l > 1e-9 ? n[c] / l : F[f + c]; const k = R[i] + '|' + n.map(x => Math.round(x * 60)).join(); let q = key.get(k); if (q === undefined) { key.set(k, q = oP.length / 3); oP.push(...g(R[i])); oN.push(...n); } oI.push(q); }
    p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(oP))).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(oN))).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(oI)));
  }
  console.log('crease: было', t0, 'повторов', dup, 'стало', t1);
}
// 4) упрощение: салон сильно, детали средне, колёса слегка
const done = new Set();
const simp = (p, r, e) => { if (done.has(p)) return; done.add(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r, error: e }); };
if (!C.crease) for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; const inWheel = /^(WHEEL|CAL)_/.test(n.getParentNode()?.getName() || '');
  for (const p of m.listPrimitives()) { const mn = p.getMaterial()?.getName() || '';
    if (inWheel) simp(p, C.wheelRatio || 0.5, 0.004);
    else if (INT && INT.test(mn)) simp(p, C.intRatio || 0.3, 0.01);
    else if (MID && MID.test(mn)) simp(p, C.midRatio || 0.5, C.midErr || 0.005);
    if (!p.getIndices() || p.getIndices().getCount() < 3) p.dispose(); } }
await doc.transform(weld(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
let vv = 0, np = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { vv += p.getAttribute('POSITION').getCount(); np++; }
console.log('verts', vv, 'prims', np, 'size', fs.statSync(out).size);
