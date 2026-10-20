// Owns the perspective and orthographic cameras, the projection switch and shared placement.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { setOutlineProjection } from '../render/outline.js';

export function createCameraRig() {
  const perspective = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.1, 400);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const cameras = [perspective, ortho];
  let width = 1;
  let height = 1;

  function active() {
    return CFG.camera.projection === 'orthographic' ? ortho : perspective;
  }

  // Matches the orthographic frame to the perspective framing at the focus distance.
  function sync() {
    const cam = CFG.camera;
    const aspect = width / height;
    const half = Math.max(cam.distance, 1) * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);

    perspective.fov = cam.fov;
    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();

    ortho.left = -half * aspect;
    ortho.right = half * aspect;
    ortho.top = half;
    ortho.bottom = -half;
    ortho.updateProjectionMatrix();

    setOutlineProjection(cam.projection === 'orthographic');
    return active();
  }

  function resize(w, h) {
    width = w;
    height = h;
    sync();
  }

  function place(position, target) {
    for (const camera of cameras) {
      camera.position.copy(position);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    }
  }

  return { perspective, ortho, active, sync, resize, place };
}
