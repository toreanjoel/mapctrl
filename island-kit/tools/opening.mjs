// Measures a gate model's opening: where the mesh is absent across x at a few heights near the middle depth.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(process.argv[2]);
const tris = [];
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION'); const idx = p.getIndices().getArray();
  for (let i = 0; i < idx.length; i += 3) tris.push([0, 1, 2].map((k) => pos.getElement(idx[i + k], [])));
}
for (const y of [0.5, 2, 4, 5.5, 6.5, 7.2]) {
  const xs = [];
  for (const t of tris) {
    const ys = t.map((v) => v[1]);
    if (Math.min(...ys) > y || Math.max(...ys) < y) continue;
    for (const v of t) xs.push(+v[0].toFixed(2));
  }
  xs.sort((a, b) => a - b);
  // the widest gap that contains x≈0
  let best = null;
  for (let i = 1; i < xs.length; i++) if (xs[i - 1] < 0.5 && xs[i] > -0.5 && (!best || xs[i] - xs[i - 1] > best[1] - best[0])) best = [xs[i - 1], xs[i]];
  console.log(`y ${y}: span ${xs[0]}..${xs[xs.length - 1]}, central gap ${best ? best.join('..') + ' (' + (best[1] - best[0]).toFixed(2) + ' m)' : 'none'}`);
}
