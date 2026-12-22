import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { prune, dedup, meshopt } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; const src = process.argv[2], out = process.argv[3], io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const P = JSON.parse(fs.readFileSync(process.argv[4]));
for (const [name, keep] of Object.entries(P)) { const d = await io.read(src); for (const n of d.getRoot().getDefaultScene()?.listChildren() || d.getRoot().listScenes()[0].listChildren()) if (!keep.includes(n.getName())) n.dispose();
  await d.transform(prune({ keepAttributes: false }), dedup()); const T = d.getRoot().listMaterials().filter(m => m.getExtension('KHR_materials_transmission')).map(m => m.getName());
  await io.write(out + '/' + name + '.glb', d); const tri = d.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((q, p) => q + (p.getIndices()?.getCount() || 0) / 3, 0), 0);
  console.log(name, (fs.statSync(out + '/' + name + '.glb').size / 1e6).toFixed(2), 'МБ', keep.length, 'моделей', Math.round(tri), 'тр; прозрачные', T.join()); }
