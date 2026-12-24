// общие шаги для переноса деталей между готовыми моделями (models/*.glb): разжать, запечь матрицы, разложить на связные куски
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dequantize, transformMesh } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
export async function open(f) { const d = await io.read(f); await d.transform(dequantize()); return d; }
// все детали: { node, prim, mat, P (мировые координаты), idx, comp (номер куска у треугольника), boxes }
export function parts(doc) {
  const out = []; for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const W = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), N = a.getCount(), P = new Float32Array(N * 3), v = []; for (let i = 0; i < N; i++) { a.getElement(i, v); for (let c = 0; c < 3; c++) P[i * 3 + c] = W[c] * v[0] + W[4 + c] * v[1] + W[8 + c] * v[2] + W[12 + c]; }
      const I = p.getIndices(), idx = I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: N }, (_, i) => i), M = new Map(), f = []; const id = new Uint32Array(N); for (let i = 0; i < N; i++) { const k = Math.round(P[i * 3] * 5000) + ',' + Math.round(P[i * 3 + 1] * 5000) + ',' + Math.round(P[i * 3 + 2] * 5000); let q = M.get(k); if (q === undefined) { q = f.length; f.push(q); M.set(k, q); } id[i] = q; }
      const F = x => { while (f[x] !== x) x = f[x] = f[f[x]]; return x; }; for (let t = 0; t < idx.length; t += 3) { const a = F(id[idx[t]]), b = F(id[idx[t + 1]]), c = F(id[idx[t + 2]]), m = Math.min(a, b, c); f[a] = f[b] = f[c] = m; }
      const B = new Map(); for (let t = 0; t < idx.length; t += 3) { const r = F(id[idx[t]]); let b = B.get(r); if (!b) B.set(r, b = { t: [], lo: [9, 9, 9], hi: [-9, -9, -9] }); b.t.push(idx[t], idx[t + 1], idx[t + 2]); for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { const x = P[idx[t + j] * 3 + c]; b.lo[c] = Math.min(b.lo[c], x); b.hi[c] = Math.max(b.hi[c], x); } }
      out.push({ node: n, W, prim: p, mat: p.getMaterial()?.getName() || '', P, comps: [...B.values()] }); } } return out; }
export const inBox = (c, B) => [0, 1, 2].every(k => c.lo[k] > B[k] && c.hi[k] < B[k + 3]);
