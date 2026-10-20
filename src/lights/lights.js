// Key light and fill for the test room; brazier lights arrive in M6.

import * as THREE from 'three';
import { CFG } from '../config.js';

export function createLights(scene) {
  const key = new THREE.DirectionalLight('#CFE0FF', CFG.lights.keyIntensity);
  key.position.set(...CFG.lights.keyPosition);
  key.castShadow = true;
  key.shadow.mapSize.set(CFG.lights.shadowMapSize, CFG.lights.shadowMapSize);
  key.shadow.bias = -0.0006;

  const shadow = key.shadow.camera;
  shadow.left = -17;
  shadow.right = 17;
  shadow.top = 15;
  shadow.bottom = -15;
  shadow.near = 1;
  shadow.far = 70;

  const hemi = new THREE.HemisphereLight('#8899B8', '#241F26', CFG.lights.hemiIntensity);

  scene.add(key, key.target, hemi);
  return { key, hemi };
}
