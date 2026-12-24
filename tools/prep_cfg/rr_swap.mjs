// Ghost получает приборку и логотип на руле от Wraith: node tools/prep_cfg/rr_swap.mjs ghost.glb wraith.glb out.glb
import { prune, dedup, join, meshopt } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer'; import { io, open, parts, inBox } from './rr_lib.mjs';
const [, , fg, fw, out] = process.argv, G = await open(fg), W = await open(fw), buf = G.getRoot().listBuffers()[0], scene = G.getRoot().listScenes()[0], mats = {}; for (const m of G.getRoot().listMaterials()) mats[m.getName()] = m;
const matOf = m => { const n = m.getName(); if (mats[n]) return mats[n]; const q = G.createMaterial(n).setAlphaMode(m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(m.getRoughnessFactor()), t = m.getBaseColorTexture(); if (t) q.setBaseColorTexture(G.createTexture(n).setImage(t.getImage()).setMimeType(t.getMimeType())); return mats[n] = q; };
const setTris = (p, T) => { if (!T.length) p.dispose(); else p.setIndices(G.createAccessor().setType('SCALAR').setArray(new Uint32Array(T)).setBuffer(buf)); };
// 1) у Ghost убираем свой щиток с белыми кругами; хромированный кружок и буквы на руле: буквы долой, кружок чёрный, как у Wraith
let rm = 0; const black = [];
for (const q of parts(G)) { const keep = []; let ch = 0; for (const c of q.comps) {
  if (inBox(c, [0.25, 0.93, 0.76, 0.5475, 1.08, 0.872]) && /chrome|gblack|lens/.test(q.mat)) { rm += c.t.length / 3; ch = 1; continue; }
  if (inBox(c, [0.36, 0.91, 0.5, 0.44, 0.985, 0.53]) && q.mat !== 'leather_d') { ch = 1; if (q.mat === 'logo') rm += c.t.length / 3; else black.push([q, c.t]); continue; }
  keep.push(...c.t); } if (ch) setTris(q.prim, keep); }
// 2) детали Wraith: поворот вокруг оси x (наклон щитка разный), масштаб, место
function put(q, T, f, rot, name) { const at = q.prim, ids = [...new Set(T)], mp = new Map(ids.map((v, i) => [v, i])), N = ids.length, P = new Float32Array(N * 3), nr = at.getAttribute('NORMAL'), uv = at.getAttribute('TEXCOORD_0'), R = nr && new Float32Array(N * 3), U = uv && new Float32Array(N * 2), v = []; const M = q.W;
  ids.forEach((o, i) => { P.set(f([q.P[o * 3], q.P[o * 3 + 1], q.P[o * 3 + 2]]), i * 3); if (nr) { nr.getElement(o, v); const w = [0, 1, 2].map(c => M[c] * v[0] + M[4 + c] * v[1] + M[8 + c] * v[2]), l = Math.hypot(...w) || 1; R.set(rot(w.map(x => x / l)), i * 3); } if (uv) { uv.getElement(o, v); U.set([v[0], v[1]], i * 2); } });
  const p = G.createPrimitive().setMaterial(name).setIndices(G.createAccessor().setType('SCALAR').setArray(new Uint32Array(T.map(o => mp.get(o)))).setBuffer(buf)).setAttribute('POSITION', G.createAccessor().setType('VEC3').setArray(P).setBuffer(buf)); if (nr) p.setAttribute('NORMAL', G.createAccessor().setType('VEC3').setArray(R).setBuffer(buf)); if (uv && name.getBaseColorTexture()) p.setAttribute('TEXCOORD_0', G.createAccessor().setType('VEC2').setArray(U).setBuffer(buf));
  scene.addChild(G.createNode('wr').setMesh(G.createMesh('wr').addPrimitive(p))); return T.length / 3; }
const move = (cw, cg, s, a) => { const c = Math.cos(a), n = Math.sin(a), rot = v => [v[0], v[1] * c - v[2] * n, v[1] * n + v[2] * c]; return [p => { const r = rot(p.map((x, i) => (x - cw[i]) * s)); return r.map((x, i) => x + cg[i]); }, rot]; };
const id = [p => p, v => v]; let add = 0;
for (const [q, T] of black) put(q, T, ...id, mats.plast);
const dial = move([0.3955, 1.0175, 0.709], [0.4, 1.0125, 0.8365], 0.945, 0.103), logo = move([0.398, 0.979, 0.3935], [0.4005, 0.9475 + 0.0006, 0.5165 - 0.0045], 1, -0.117);
for (const q of parts(W)) for (const c of q.comps) { if (inBox(c, [0.243, 0.92, 0.638, 0.547, 1.07, 0.745]) && !/plast_g|chrome_i|carpet/.test(q.mat)) add += put(q, c.t, ...dial, matOf(q.prim.getMaterial())); else if (q.mat === 'emb' && inBox(c, [0.38, 0.965, 0.385, 0.41, 0.99, 0.4])) add += put(q, c.t, ...logo, matOf(q.prim.getMaterial())); }
console.log('убрано', rm, 'добавлено', add);
await G.transform(prune({ keepAttributes: false }), dedup(), join({ keepNamed: false }), meshopt({ encoder: MeshoptEncoder, level: 'high' })); await io.write(out, G);
