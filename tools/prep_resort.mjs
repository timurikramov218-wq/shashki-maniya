// Модели курорта и городской мелочи (Objaverse, CC BY — авторы в подвале сайта) → маленькие файлы models/r_<имя>.glb.
// Запуск: node prep_resort.mjs <папка с исходниками> <куда> [имена…]. Размеры — в метрах, основание в нуле, лицом к +z.
// Краски без текстур сливаются в один материал с цветом вершин, поэтому модель рисуется за 1–4 вызова.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, meshopt, textureCompress, simplifyPrimitive, metalRough, dequantize, unweld, normals } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }); await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , IN, OUT, ...ONLY] = process.argv;
// id, размер (h — высота, l — самая длинная сторона, k — множитель), r — поворот°, drop — лишнее (материал или узел), t — треугольников, x — текстура, part — имя части по узлу
const RES = {
  montesol: { id: '3972f792', k: 0.0254, t: 14000, x: 512, drop: /edge_color/ }, louis: { id: '04b22e62', k: 1, t: 16000, x: 512, drop: /Niraj/ }, plaza: { id: 'fd4b083a', h: 42, t: 26000, x: 1024 },
  yacht: { id: '0dd451f2', l: 40, t: 9000, x: 1024 }, cat: { id: '5706f57b', l: 9.5, t: 12000, x: 512 }, jet: { id: 'd011473f', l: 3.3, t: 7000, x: 1024 },
  ferris: { id: '675ab80b', h: 40, t: 34000, x: 1024, drop: /^plane_/, part: n => /polySurface/.test(n) ? 'ferris_c' : /wheel/.test(n) ? 'ferris_w' : 'ferris', num: 'ferris_c', solid: true },
  carousel: { id: '670b5427', h: 8.4, t: 30000, e: 0.03, x: 512, part: n => /^Object009/.test(n) ? 'carousel' : 'carousel_w', color: 1 },
  lounger: { id: '57e94770', l: 1.95, t: 2600, x: 512 }, parasol: { id: 'e0c0ad33', h: 2.7, t: 1500 }, guard: { id: '2f147eeb', h: 5.2, t: 5900, x: 1024 }, ice: { id: '57ba94f1', l: 6, t: 14000, x: 1024 }, cart: { id: '4db2e349', h: 2.6, t: 6000, x: 512 },
  bar: { id: '04478d25', k: 0.75, t: 9000, x: 1024, drop: /Material\.001/ }, boards: { id: 'b1ba04cd', l: 3.2, t: 2000, x: 512 }, balloon: { id: 'a0fe31af', h: 24, t: 9000, x: 1024 },
  hydrant: { id: '1d74e6c3', h: 0.86, t: 1300, x: 512 }, bench: { id: '01a5b644', l: 2, t: 1600, x: 512 }, wbin: { id: '576e6bca', h: 1.1, t: 1500, x: 512 }, dump: { id: '33dbd28d', h: 1.6, t: 1762, x: 512 }, phone: { id: 'd86b8632', h: 2.25, t: 2600, x: 512 },
  bike: { id: '467c6873', l: 1.75, t: 4200, x: 256 }, vespa: { id: 'eada9dfb', l: 1.75, t: 7000, x: 512 }, news: { id: 'a523551b', h: 1.25, t: 2400, x: 512 }, meter: { id: 'd039718a', h: 1.5, t: 1100, x: 256 }, urn: { id: 'ea1e03b0', h: 1.05, t: 1400, x: 512 },
  post: { id: '9b9db79a', h: 0.95, t: 700, x: 256 }, hotdog: { id: 'd363905a', h: 2.5, t: 6000, x: 512 }, ebox: { id: '02f10719', h: 1.35, t: 1000, x: 512 }, lion: { id: '62662d27', h: 2.6, t: 6000, x: 1024 }, can: { id: 'a4ca1a17', h: 0.95, t: 696, x: 512 }, mail: { id: '132c790a', h: 1.25, t: 1100, x: 256 },
};
// другая таблица (дома): TABLE=houses.json — тот же вид, drop — строкой
const S = process.env.TABLE ? JSON.parse(fs.readFileSync(process.env.TABLE, 'utf8'), (k, v) => k === 'drop' ? new RegExp(v) : v) : RES;
// карусель пришла некрашеной: шатёр — в полоску, лошадки — разных мастей, остальное — кремовое с золотом
const HEX = h => [16, 8, 0].map(b => ((h >> b & 255) / 255) ** 2.2), hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function paint(g, p) { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[2], p[0]) / Math.PI * 12 + 24, n = g.mt?.getName() || '', y = p[1]; if (y > 5.3 && r > 0.5) return HEX(Math.floor(a) & 1 ? 0xc62828 : 0xfff3dc); if (y > 4.6 && r > 4.4) return HEX(0xe2b13c); if (y < 1.05) return HEX(0x9c4a3a);
  if (/35|38|40|51/.test(n) && r > 2) return HEX([0xf5efe6, 0x8a5a34, 0x3a2c22, 0xd9b48a, 0xe9d9c0][Math.floor((a + 0.5) / 2) % 5]); return HEX([0xfff3dc, 0xe2b13c, 0x2f6fb5, 0xc62828, 0x2f8a57][hash(n) % 5]); }
const R = JSON.parse(process.env.ROT || '{}'), TURN = { jet: -90, ice: 90, ebox: 90, lion: 90, ...R };
const mul = (M, v, w) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12] * w, M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13] * w, M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14] * w];
for (const [name, o] of Object.entries(S)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const src = await io.read(`${IN}/${o.id}.glb`); await src.transform(dequantize(), metalRough()); const out = new Document(), buf = out.createBuffer(), scene = out.createScene(), P = {}; let cn = 0;
  for (const n of src.getRoot().listScenes()[0].listChildren()) n.traverse(n => { const m = n.getMesh(); if (!m || (o.drop && o.drop.test(n.getName()))) return; const W = n.getWorldMatrix(), det = W[0] * (W[5] * W[10] - W[6] * W[9]) - W[4] * (W[1] * W[10] - W[2] * W[9]) + W[8] * (W[1] * W[6] - W[2] * W[5]);
    let pn = o.part ? o.part(n.getName()) : name; if (pn === o.num) pn += cn++;
    for (const p of m.listPrimitives()) { const mt = p.getMaterial(); if (p.getMode() !== 4 || (o.drop && mt && o.drop.test(mt.getName()))) continue; const A = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), n = A.getCount(), v = [0, 0, 0], pos = [], nrm = [], uv = [];
      for (let i = 0; i < n; i++) { pos.push(mul(W, A.getElement(i, v), 1)); if (N) { const q = mul(W, N.getElement(i, v), 0), l = Math.hypot(...q) || 1; nrm.push(q.map(a => a / l * Math.sign(det || 1) * Math.sign(det || 1))); } if (T) uv.push(T.getElement(i, [0, 0]).slice()); }
      const idx = I ? Array.from(I.getArray()) : [...Array(n).keys()]; if (det < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; (P[pn] ||= []).push({ mt, pos, nrm: N ? nrm : null, uv: T ? uv : null, idx }); } });
  // cut: [[материалы, x0, y0, z0, x1, y1, z1], …] — что вырезать (по середине треугольника, в координатах исходника): чужой газон, забор, створки ворот
  if (o.cut) for (const L of Object.values(P)) for (const g of L) { const n = g.mt?.getName() || '', C = o.cut.filter(c => new RegExp(c[0]).test(n)); if (C.length) { const q = []; for (let i = 0; i < g.idx.length; i += 3) { const m = [0, 1, 2].map(k => (g.pos[g.idx[i]][k] + g.pos[g.idx[i + 1]][k] + g.pos[g.idx[i + 2]][k]) / 3); if (!C.some(c => c.length < 7 || m.every((v, k) => v > c[1 + k] && v < c[4 + k]))) q.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]); } g.idx = q; } } for (const k in P) P[k] = P[k].filter(g => g.idx.length);
  // общий размер, поворот, середина и основание
  const all = Object.values(P).flat(), a = (TURN[name] ?? o.r ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), rot = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; for (const g of all) { g.pos = g.pos.map(rot); if (g.nrm) g.nrm = g.nrm.map(rot); }
  if (o.al) { let bA = 1e99, bd = 0; for (let d = -45; d < 45; d++) { const C = Math.cos(d * Math.PI / 180), S = Math.sin(d * Math.PI / 180); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const g of all) for (let i = 0; i < g.idx.length; i += 3) { const p = g.pos[g.idx[i]], x = p[0] * C + p[2] * S, z = -p[0] * S + p[2] * C; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const A = (x1 - x0) * (z1 - z0); if (A < bA) { bA = A; bd = d; } }   // косо стоящий дом — ровно по осям
    const C = Math.cos(bd * Math.PI / 180), S = Math.sin(bd * Math.PI / 180), R2 = p => [p[0] * C + p[2] * S, p[1], -p[0] * S + p[2] * C]; for (const g of all) { g.pos = g.pos.map(R2); if (g.nrm) g.nrm = g.nrm.map(R2); } console.log(name, 'выровнен на', bd); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of all) for (const i of g.idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i][k]); hi[k] = Math.max(hi[k], g.pos[i][k]); }
  if (o.at) for (let q = 0; q < 3; q++) { const h = (hi[q] - lo[q]) / 2; lo[q] = o.at[q] - (q === 1 ? 0 : h); hi[q] = o.at[q] + (q === 1 ? 2 * h : h); }   // at — своё начало координат
  const k = o.k || (o.h ? o.h / (hi[1] - lo[1]) : o.l / Math.max(hi[0] - lo[0], hi[2] - lo[2])); for (const g of all) g.pos = g.pos.map(p => [(p[0] - (lo[0] + hi[0]) / 2) * k, (p[1] - lo[1]) * k, (p[2] - (lo[2] + hi[2]) / 2) * k]);
  // материалы
  // много картинок — много вызовов рисования: остаются mt самых больших по площади, остальные заменяет их средний цвет (листва и решётки с прозрачностью остаются)
  const FL = new Map(); if (process.env.TABLE) { const AR = new Map(); for (const g of all) { const m = g.mt; if (!m?.getBaseColorTexture()) continue; let A = 0; for (let i = 0; i < g.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(q => g.pos[g.idx[i + q]]), u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]); A += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } AR.set(m, (AR.get(m) || 0) + A * (m.getAlphaMode() === 'OPAQUE' ? 1 : 1e3)); }
    for (const [m] of [...AR].sort((a, b) => b[1] - a[1]).slice(o.mt || 7)) { const c = await sharp(Buffer.from(m.getBaseColorTexture().getImage())).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer(), f = m.getBaseColorFactor(); FL.set(m, [0, 1, 2].map(i => (c[i] / 255) ** 2.2 * f[i]).concat(1)); } }
  const TM = new Map(), tex = t => { if (!t) return null; if (!TM.has(t)) TM.set(t, out.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType())); return TM.get(t); }, MM = new Map(); let vc = null, gl = null, tot = all.reduce((q, g) => q + g.idx.length / 3, 0), fin = 0, calls = 0;
  for (const [pn, L] of Object.entries(P)) { const node = out.createNode(pn), mesh = out.createMesh(pn); scene.addChild(node.setMesh(mesh)); const by = new Map();
    for (const g of L) { const m = g.mt, fl = FL.get(m), f = fl || (m ? m.getBaseColorFactor() : [0.8, 0.8, 0.8, 1]), T = !fl && (m?.getBaseColorTexture() || (!process.env.TABLE && m?.getNormalTexture())), blend = !T && f[3] < 0.95 && m.getAlphaMode() === 'BLEND'; let M;
      if (T) { if (!MM.has(m)) { const q = out.createMaterial(m.getName()).setBaseColorFactor(f).setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(Math.max(0.25, m.getRoughnessFactor())).setEmissiveFactor(m.getEmissiveFactor()).setAlphaMode(o.solid ? 'OPAQUE' : m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setDoubleSided(m.getDoubleSided()); q.setBaseColorTexture(tex(m.getBaseColorTexture())); q.setNormalTexture(tex(m.getNormalTexture())); q.setMetallicRoughnessTexture(tex(m.getMetallicRoughnessTexture())); q.setEmissiveTexture(tex(m.getEmissiveTexture())); MM.set(m, q); } M = MM.get(m); }
      else if (blend) M = gl ||= out.createMaterial('glass').setAlphaMode('BLEND').setBaseColorFactor([0.35, 0.5, 0.56, 0.45]).setRoughnessFactor(0.08).setMetallicFactor(0.1).setDoubleSided(true);
      else M = vc ||= out.createMaterial('paint').setRoughnessFactor(0.6).setMetallicFactor(0.06).setDoubleSided(true);
      if (!by.has(M)) by.set(M, []); by.get(M).push([g, T, f]); }
    for (const [M, Q] of by) { const pos = [], nrm = [], uv = [], col = [], idx = [], isT = Q[0][1], hasN = Q.every(q => q[0].nrm); for (const [g, , f] of Q) { const b = pos.length / 3; g.pos.forEach((p, i) => { pos.push(...p); if (hasN) nrm.push(...g.nrm[i]); if (isT) uv.push(...(g.uv ? g.uv[i] : [0, 0])); if (M === vc) col.push(...(o.color ? paint(g, p) : process.env.TABLE ? f.slice(0, 3).map(c => Math.max(0.022, c)) : f.slice(0, 3))); }); for (const i of g.idx) idx.push(b + i); }
      const ac = (t, A) => out.createAccessor().setType(t).setArray(A).setBuffer(buf), p = out.createPrimitive().setMaterial(M).setAttribute('POSITION', ac('VEC3', new Float32Array(pos))).setIndices(ac('SCALAR', new Uint32Array(idx))); if (hasN) p.setAttribute('NORMAL', ac('VEC3', new Float32Array(nrm))); if (isT) p.setAttribute('TEXCOORD_0', ac('VEC2', new Float32Array(uv))); if (M === vc) p.setAttribute('COLOR_0', ac('VEC3', new Float32Array(col))); mesh.addPrimitive(p); } }
  await out.transform(prune(), dedup(), weld());
  // flat: дом из плоских граней — упрощается по чистой форме, нормали потом считаются заново по граням
  if (o.flat) { for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('NORMAL', null); await out.transform(prune(), weld()); }
  if (tot > o.t) for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: o.t / tot, error: o.e ?? 0.012, lockBorder: false });
  if (o.lum) { const S = new Set(out.getRoot().listMaterials().map(m => m.getBaseColorTexture()).filter(Boolean)); for (const t of S) t.setImage(await sharp(Buffer.from(t.getImage())).modulate({ brightness: o.lum[0], saturation: o.lum[1] }).png().toBuffer()).setMimeType('image/png'); }   // тёмные фасады — светлее
  if (o.green) for (const t of out.getRoot().listTextures()) { const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 3) if (data[i + 1] > data[i] * 0.94 && data[i + 1] > data[i + 2] * 1.35) { data[i] *= 0.42; data[i + 1] *= 0.56; data[i + 2] *= 0.42; } t.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png'); }   // кислотный газон — спокойная зелень
  if (o.flat) await out.transform(unweld(), normals({ overwrite: true }), weld());
  for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) { fin += p.getIndices().getCount() / 3; calls++; }
  await out.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [o.x || 512, o.x || 512], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  if (process.env.TABLE) for (const m of out.getRoot().listMaterials()) if (m.getName() !== 'glass' && !m.getMetallicRoughnessTexture()) m.setRoughnessFactor(Math.max(0.6, m.getRoughnessFactor())).setMetallicFactor(Math.min(0.1, m.getMetallicFactor()));   // стены не блестят, как мокрые
  const f = `${OUT}/r_${name}.glb`; await io.write(f, out); console.log(name.padEnd(9), `${tot | 0}→${fin | 0}`, 'частей', calls, 'размер', [0, 1, 2].map(q => ((hi[q] - lo[q]) * k).toFixed(2)).join('×'), (fs.statSync(f).size / 1024 | 0) + ' КБ');
}
