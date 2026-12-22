// Модели курорта и городской мелочи (Objaverse, CC BY — авторы в подвале сайта) → маленькие файлы models/r_<имя>.glb.
// Запуск: node prep_resort.mjs <папка с исходниками> <куда> [имена…]. Размеры — в метрах, основание в нуле, лицом к +z.
// Краски без текстур сливаются в один материал с цветом вершин, поэтому модель рисуется за 1–4 вызова.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, meshopt, textureCompress, simplifyPrimitive, metalRough, dequantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }); await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , IN, OUT, ...ONLY] = process.argv;
// id, размер (h — высота, l — самая длинная сторона, k — множитель), r — поворот°, drop — лишнее (материал или узел), t — треугольников, x — текстура, part — имя части по узлу
const S = {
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
  // общий размер, поворот, середина и основание
  const all = Object.values(P).flat(), a = (TURN[name] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), rot = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; for (const g of all) { g.pos = g.pos.map(rot); if (g.nrm) g.nrm = g.nrm.map(rot); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of all) for (const i of g.idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i][k]); hi[k] = Math.max(hi[k], g.pos[i][k]); }
  const k = o.k || (o.h ? o.h / (hi[1] - lo[1]) : o.l / Math.max(hi[0] - lo[0], hi[2] - lo[2])); for (const g of all) g.pos = g.pos.map(p => [(p[0] - (lo[0] + hi[0]) / 2) * k, (p[1] - lo[1]) * k, (p[2] - (lo[2] + hi[2]) / 2) * k]);
  // материалы
  const TM = new Map(), tex = t => { if (!t) return null; if (!TM.has(t)) TM.set(t, out.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType())); return TM.get(t); }, MM = new Map(); let vc = null, gl = null, tot = all.reduce((q, g) => q + g.idx.length / 3, 0), fin = 0, calls = 0;
  for (const [pn, L] of Object.entries(P)) { const node = out.createNode(pn), mesh = out.createMesh(pn); scene.addChild(node.setMesh(mesh)); const by = new Map();
    for (const g of L) { const m = g.mt, f = m ? m.getBaseColorFactor() : [0.8, 0.8, 0.8, 1], T = m?.getBaseColorTexture() || m?.getNormalTexture(), blend = !T && f[3] < 0.95 && m.getAlphaMode() === 'BLEND'; let M;
      if (T) { if (!MM.has(m)) { const q = out.createMaterial(m.getName()).setBaseColorFactor(f).setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(Math.max(0.25, m.getRoughnessFactor())).setEmissiveFactor(m.getEmissiveFactor()).setAlphaMode(o.solid ? 'OPAQUE' : m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setDoubleSided(m.getDoubleSided()); q.setBaseColorTexture(tex(m.getBaseColorTexture())); q.setNormalTexture(tex(m.getNormalTexture())); q.setMetallicRoughnessTexture(tex(m.getMetallicRoughnessTexture())); q.setEmissiveTexture(tex(m.getEmissiveTexture())); MM.set(m, q); } M = MM.get(m); }
      else if (blend) M = gl ||= out.createMaterial('glass').setAlphaMode('BLEND').setBaseColorFactor([0.35, 0.5, 0.56, 0.45]).setRoughnessFactor(0.08).setMetallicFactor(0.1).setDoubleSided(true);
      else M = vc ||= out.createMaterial('paint').setRoughnessFactor(0.6).setMetallicFactor(0.06).setDoubleSided(true);
      if (!by.has(M)) by.set(M, []); by.get(M).push([g, T, f]); }
    for (const [M, Q] of by) { const pos = [], nrm = [], uv = [], col = [], idx = [], isT = Q[0][1], hasN = Q.every(q => q[0].nrm); for (const [g, , f] of Q) { const b = pos.length / 3; g.pos.forEach((p, i) => { pos.push(...p); if (hasN) nrm.push(...g.nrm[i]); if (isT) uv.push(...(g.uv ? g.uv[i] : [0, 0])); if (M === vc) col.push(...(o.color ? paint(g, p) : f.slice(0, 3))); }); for (const i of g.idx) idx.push(b + i); }
      const ac = (t, A) => out.createAccessor().setType(t).setArray(A).setBuffer(buf), p = out.createPrimitive().setMaterial(M).setAttribute('POSITION', ac('VEC3', new Float32Array(pos))).setIndices(ac('SCALAR', new Uint32Array(idx))); if (hasN) p.setAttribute('NORMAL', ac('VEC3', new Float32Array(nrm))); if (isT) p.setAttribute('TEXCOORD_0', ac('VEC2', new Float32Array(uv))); if (M === vc) p.setAttribute('COLOR_0', ac('VEC3', new Float32Array(col))); mesh.addPrimitive(p); } }
  await out.transform(prune(), dedup(), weld());
  if (tot > o.t) for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: o.t / tot, error: o.e ?? 0.012, lockBorder: false });
  for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) { fin += p.getIndices().getCount() / 3; calls++; }
  await out.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [o.x || 512, o.x || 512], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const f = `${OUT}/r_${name}.glb`; await io.write(f, out); console.log(name.padEnd(9), `${tot | 0}→${fin | 0}`, 'частей', calls, 'размер', [0, 1, 2].map(q => ((hi[q] - lo[q]) * k).toFixed(2)).join('×'), (fs.statSync(f).size / 1024 | 0) + ' КБ');
}
