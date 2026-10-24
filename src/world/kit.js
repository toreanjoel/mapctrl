// Loads assets/mapctrl_kit.glb once and hands back its pieces as templates to clone.
//
// The file is served from assets/ rather than opened from disk, so the GLB is one fetch at boot. Each
// top-level node is moved into a group of its own at the origin: the file lays the pieces out in a row
// for review, and every placement in the room starts from that zeroed template. Neither the file's
// cameras nor its lights are used; the room's own rig is the only one.

import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { CFG } from '../config.js';
import { kitModel } from '../assets/paths.js';
import { toonifyKit } from '../render/toon.js';

let loading = null;

export function loadKit() {
  if (loading) return loading;

  const url = kitModel();
  loading = new GLTFLoader().loadAsync(url).then((gltf) => {
    const source = gltf.scene;
    source.updateMatrixWorld(true);
    toonifyKit(source);

    const templates = {};
    for (const node of [...source.children]) {
      if (node.isLight || node.isCamera) {
        source.remove(node);
        continue;
      }
      // A piece with several materials loads as a group of meshes, not a single mesh.
      if (!node.name) continue;
      const template = new THREE.Group();
      template.name = node.name;
      node.position.set(0, 0, 0);
      node.rotation.set(0, 0, 0);
      node.scale.set(1, 1, 1);
      template.add(node);
      templates[node.name] = template;
    }

    const names = Object.keys(templates);
    const expected = CFG.room.kitPieces;
    console.log(`mapctrl_kit.glb · ${names.length}/${expected} pieces found by name · ${url}`);
    console.log(`mapctrl_kit.glb · ${names.join(', ')}`);
    if (names.length !== expected) {
      console.warn(`mapctrl_kit.glb · expected ${expected} named pieces, found ${names.length}`);
    }
    return { templates, names, url };
  });

  return loading;
}
