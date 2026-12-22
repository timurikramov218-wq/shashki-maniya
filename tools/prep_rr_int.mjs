// Range Rover: исходная модель без переделок. Салон строит js/rrint.js.
// · кузов и атлас — как в присланном файле (геометрия не меняется, текстура PNG как есть)
// · колёса вынесены в WHEEL_xx (крутятся), стёкла — в RR_GLASS (в игре полупрозрачные, чтобы был виден салон)
// node prep_rr_int.mjs rr_source.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, meshopt, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [,, inp, outp] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp), root = doc.getRoot(), scene = root.listScenes()[0];
const node = root.listNodes().find(n => n.getMesh()), p = node.getMesh().listPrimitives()[0];
// цвет треугольников по атласу — только чтобы найти стёкла
const png = Buffer.from(p.getMaterial().getBaseColorTexture().getImage());
const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const S = info.width;
const px = (u, v) => { const x = Math.min(S-1, Math.max(0, Math.floor((((u%1)+1)%1)*S))), y = Math.min(S-1, Math.max(0, Math.floor((((v%1)+1)%1)*S))), i=(y*S+x)*3; return [data[i]/255,data[i+1]/255,data[i+2]/255]; };
const lum = c => 0.3*c[0]+0.59*c[1]+0.11*c[2], sat = c => Math.max(...c)-Math.min(...c);
const ZF = 1.6865, ZR = -1.3325, WY = 0.4035;
const A = p.getAttribute('POSITION'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), v = [0, 0, 0], t = [0, 0];
const parts = {}, glass = [], rest = [];
for (let k = 0; k < I.length; k += 3) {
  const c = [0, 0, 0], uv = [0, 0];
  for (let j = 0; j < 3; j++) { A.getElement(I[k+j], v); T.getElement(I[k+j], t); for (let q = 0; q < 3; q++) c[q] += v[q] / 3; uv[0] += t[0] / 3; uv[1] += t[1] / 3; }
  const tri = [I[k], I[k+1], I[k+2]], ax = Math.abs(c[0]), zc = c[2] > 0.2 ? ZF : ZR;
  if (ax > 0.69 && ax < 1.0 && Math.hypot(c[1] - WY, c[2] - zc) < 0.415) { (parts[(c[2] > 0.2 ? 'F' : 'R') + (c[0] > 0 ? 'L' : 'R')] ||= []).push(...tri); continue; }
  const col = px(uv[0], uv[1]);
  if (c[1] > 1.15 && c[1] < 1.62 && lum(col) < 0.36 && sat(col) < 0.1 && col[2] >= col[1] - 0.012) glass.push(...tri); else rest.push(...tri);
}
const sub = (ids, name, parent) => { const np = p.clone(); np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ids))); compactPrimitive(np);
  const n = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(np)); (parent || scene).addChild(n); return n; };
for (const [q, ids] of Object.entries(parts)) { const g = doc.createNode('WHEEL_' + q); scene.addChild(g); sub(ids, 'WHEEL' + q, g); }
sub(glass, 'RR_GLASS');
p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(rest))); compactPrimitive(p);
console.log('glass tris', glass.length / 3, 'body', rest.length / 3);
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
// один буфер для GLB
const buf = root.listBuffers()[0]; for (const a of root.listAccessors()) a.setBuffer(buf); for (const b of root.listBuffers()) if (b !== buf) b.dispose();
await io.write(outp, doc);
