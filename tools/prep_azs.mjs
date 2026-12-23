// Заправка с автосервисом: две модели (Objaverse, CC BY — авторы в подвале сайта) → models/r_azs.glb в одном синем цвете.
// Чужие логотипы и надписи убраны, вывески рисует игра (js/me/azs.js). Запуск: node prep_azs.mjs <папка с исходниками> <куда>
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, meshopt, textureCompress, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }); await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [, , IN, OUT] = process.argv, BLUE = [18, 84, 176];
const px = async (t, f) => { const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = 900 / info.width; for (let y = 0, i = 0; y < info.height; y++) for (let x = 0; x < info.width; x++, i += 3) { const q = f(x * k, y * k, data[i], data[i + 1], data[i + 2]); if (q) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, q[c])); } return { data, info }; };
const tint = (l, k = 1) => BLUE.map(c => c * k * l);
// координаты текстур — в долях 900 (как на развёртке)
const gas = (x, y, r, g, b) => {
  if (y >= 613 && y < 746) return BLUE;                                                          // лента навеса вместе с логотипом
  if (y >= 742 && y < 818 && x < 218) { const l = (r + g) / 2 / 190; return [214 * l, 217 * l, 222 * l]; }   // бордюр островков
  if (y >= 742 && y < 781 && x >= 218 && x < 316) return x < 250 ? [70, 130, 215] : x < 283 ? BLUE : [235, 238, 242];   // бутылки и канистры
  if (y >= 816 && x >= 162 && x < 218) return BLUE;                                               // пистолеты, бак
  if (x >= 408 && x < 626 && y >= 756) return x < 412 || x > 623 || y < 761 ? [34, 36, 40] : BLUE;      // логотип на колонке
  if (x >= 806 && y >= 764 && y < 892) { const w = r > 150 && g > 150 && b > 150, m = Math.abs(y - 829) < 1.2; return m ? [240, 243, 247] : y < 829 ? BLUE : [225, 230, 236]; }   // марки бензина
  if (x > 805 && y > 820 && y < 890 && r > g * 1.3) return [34, 36, 40];
  return null;
};
const srv = (x, y, r, g, b) => {
  const l = (r * 0.3 + g * 0.6 + b * 0.1) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (x > 250 && y > 679) return null;                                                           // фото цеха
  if (x > 694 && y > 298 && y < 404) return [226, 229, 233];                                       // чужая вывеска
  if (r > g * 1.35 && r > b * 1.35) return y < 72 ? tint(1, 0.55 + l * 0.9) : tint(1, 0.75 + l);     // красное — синее
  if (mx < 26 && ((x < 482 && y > 290 && y < 436) || (x > 480 && x < 696 && y > 298 && y < 434) || (x < 224 && y > 760))) return tint(0.8);   // чёрный парапет
  if (mx - mn < 14 && x < 560 && y < 680 && !(x < 254 && y > 440)) return [r * 1.42, g * 1.43, b * 1.46];   // стены светлее
  if (mx - mn < 14 && x > 476 && y < 296) return [r * 1.42, g * 1.43, b * 1.46];
  return null;
};
// связные куски: чтобы вынуть буквы и плиту
const read = async (id, f, drop, at, k, name, out, buf, tris) => {
  const d = await io.read(`${IN}/${id}.glb`), n = d.getRoot().listNodes().find(n => n.getMesh()), p = n.getMesh().listPrimitives()[0], W = n.getWorldMatrix(), A = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray();
  const M = (v, w) => [0, 1, 2].map(q => W[q] * v[0] + W[4 + q] * v[1] + W[8 + q] * v[2] + W[12 + q] * w), P = [], NR = [], uv = [], key = new Map(), vid = [], par = [];
  for (let i = 0; i < A.getCount(); i++) { const q = M(A.getElement(i, []), 1), m = M(N.getElement(i, []), 0), l = Math.hypot(...m) || 1, s = q.map(v => v.toFixed(3)).join(); P.push(q); NR.push(...m.map(v => v / l)); uv.push(...U.getElement(i, [])); if (!key.has(s)) key.set(s, key.size); vid.push(key.get(s)); }
  const f0 = i => { while ((par[i] ?? i) !== i) i = par[i] = par[par[i]] ?? par[i]; return i; }; for (let i = 0; i < I.length; i += 3) { const r = f0(vid[I[i]]); for (const e of [1, 2]) { const q = f0(vid[I[i + e]]); if (q !== r) par[q] = r; } }
  const B = new Map(); for (const i of I) { const r = f0(vid[i]); let b = B.get(r); if (!b) B.set(r, b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]); for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], P[i][c]); b[c + 3] = Math.max(b[c + 3], P[i][c]); } }
  const idx = []; let cut = 0; for (let i = 0; i < I.length; i += 3) if (drop(B.get(f0(vid[I[i]])))) cut++; else idx.push(I[i], I[i + 1], I[i + 2]);
  const pos = new Float32Array(P.flatMap(q => [(q[0] - at[0]) * k + at[3], (q[1] - at[1]) * k, (q[2] - at[2]) * k + at[4]])), { data, info } = await px(p.getMaterial().getBaseColorTexture(), f);
  const t = out.createTexture(name).setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png'), m = out.createMaterial(name).setBaseColorTexture(t).setRoughnessFactor(0.62).setMetallicFactor(0.05).setDoubleSided(p.getMaterial().getDoubleSided());
  const ac = (T, a) => out.createAccessor().setType(T).setArray(a).setBuffer(buf), q = out.createPrimitive().setMaterial(m).setAttribute('POSITION', ac('VEC3', pos)).setAttribute('NORMAL', ac('VEC3', new Float32Array(NR))).setAttribute('TEXCOORD_0', ac('VEC2', new Float32Array(uv))).setIndices(ac('SCALAR', new Uint32Array(idx)));
  console.log(name, 'убрано', cut, 'треугольников из', I.length / 3); return [q, tris, idx.length / 3];
};
const out = new Document(), buf = out.createBuffer(), mesh = out.createMesh('azs'); out.createScene().addChild(out.createNode('azs').setMesh(mesh)); const L = [];
// навес с колонками: середина — (-16, 4)
L.push(await read('5cec67ae', gas, b => (b[1] > 6.9 && b[4] < 7.75 && b[3] - b[0] < 2 && b[5] - b[2] < 2) || (b[4] < 0.26 && b[3] - b[0] > 15), [0, 0.21, -8.07, -16, 4], 1, 'gas', out, buf, 17000));
// автосервис: фасад на z = 11
L.push(await read('c769b96e', srv, () => false, [0, 0.02, 31.83, 17.4, 13], 0.95, 'srv', out, buf, 3000));
for (const [q] of L) mesh.addPrimitive(q); await out.transform(prune(), dedup(), weld());
mesh.listPrimitives().forEach((p, i) => { const [, t, n] = L[i]; if (n > t) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: t / n, error: 0.004, lockBorder: false }); console.log(p.getMaterial().getName(), n, '→', p.getIndices().getCount() / 3); });
await out.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(`${OUT}/r_azs.glb`, out); console.log((fs.statSync(`${OUT}/r_azs.glb`).size / 1024 | 0) + ' КБ');
