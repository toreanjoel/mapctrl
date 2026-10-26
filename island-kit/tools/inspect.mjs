// Prints the node tree, triangle count, bounds and materials of a GLB.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const file of process.argv.slice(2)) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  let tris = 0;
  for (const mesh of root.listMeshes())
    for (const p of mesh.listPrimitives())
      tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  const b = getBounds(scene);
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(3));
  console.log(file);
  console.log('  nodes', scene.listChildren().map(n => `${n.getName()} t=${n.getTranslation()} r=${n.getRotation()} s=${n.getScale()}`));
  console.log('  tris', tris, 'meshes', root.listMeshes().length, 'prims', root.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0));
  console.log('  min', b.min.map(v => +v.toFixed(3)), 'max', b.max.map(v => +v.toFixed(3)), 'size', size);
  for (const m of root.listMaterials())
    console.log('  material', m.getName(), 'base', m.getBaseColorTexture()?.getSize(), 'normal', !!m.getNormalTexture(), 'mr', !!m.getMetallicRoughnessTexture(), 'metal', m.getMetallicFactor(), 'rough', m.getRoughnessFactor());
  console.log('  extensions', root.listExtensionsUsed().map(e => e.extensionName));
}
