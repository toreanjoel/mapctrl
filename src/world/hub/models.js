// The island kit's finished models (island-kit/glb/, made in Tripo and post-processed by island-kit/tools),
// loaded once and handed out as templates. A hub piece builds its code stand-in straight away and asks for
// its model by name; when the file arrives the stand-in is swapped for a toon-shaded clone, and a rebuild
// after that gets the model at once. A missing file leaves the stand-in, so the hub never waits on a fetch.

import * as THREE from 'three';
import { toonifyKit } from '../../render/toon.js';
import { xrayMaterial } from '../../render/xray.js';

const KIT_DIR = 'island-kit/glb';
const kitModels = new Map();

function kitModelEntry(name) {
  let entry = kitModels.get(name);
  if (!entry) {
    entry = { template: null, failed: false, waiting: [] };
    kitModels.set(name, entry);
    // The loader is fetched when the first model is asked for, so the node checks that build the hub never
    // reach for it.
    import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(`${KIT_DIR}/${name}.glb`))
      .then((gltf) => {
        const root = gltf.scene;
        toonifyKit(root);
        root.traverse((node) => {
          if (!node.isMesh) return;
          node.material = xrayMaterial(node.material);
          node.castShadow = true;
          node.receiveShadow = true;
        });
        entry.template = root;
        for (const done of entry.waiting.splice(0)) done(root);
      })
      .catch(() => {
        entry.failed = true;
        entry.waiting.length = 0;
        console.info(`hub · island-kit/${name}.glb not found, keeping the stand-in`);
      });
  }
  return entry;
}

// Calls `use(clone)` with a fresh clone of the named model: now if it is loaded, later if it is on its way,
// never if the file is missing.
export function withKitModel(name, use) {
  const entry = kitModelEntry(name);
  if (entry.template) use(entry.template.clone(true));
  else if (!entry.failed) entry.waiting.push((template) => use(template.clone(true)));
}

// Calls `use(group)` with one InstancedMesh per mesh of the named model, an instance at each of `matrices`
// (world placements of the model's origin): for pieces laid dozens of times — rim stones, markers, bushes —
// one draw call each instead of one per copy. Same timing as withKitModel.
export function withKitInstances(name, matrices, use) {
  if (!matrices.length) return;
  withKitModel(name, (model) => {
    model.updateMatrixWorld(true);
    const group = new THREE.Group();
    group.name = `kit-${name}`;
    const local = new THREE.Matrix4();
    const placed = new THREE.Matrix4();
    model.traverse((node) => {
      if (!node.isMesh) return;
      local.copy(node.matrixWorld);
      const mesh = new THREE.InstancedMesh(node.geometry, node.material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, placed.multiplyMatrices(m, local)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `kit-${name}`;
      group.add(mesh);
    });
    use(group);
  });
}
