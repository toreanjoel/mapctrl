// Renderer, scene, background and resize fan-out; cameras are owned by camera/camera.js. Fog lives in
// the post chain now (render/passes/atmosphere.js), so the scene carries none of its own.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { setOutlineViewport } from '../render/outline.js';

export function createStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.room.void);
  scene.fog = null;

  const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.1, 260);

  const listeners = [];

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    setOutlineViewport(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (const listener of listeners) listener(width, height);
  }

  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    onResize(listener) {
      listeners.push(listener);
      listener(window.innerWidth, window.innerHeight);
    },
    start(callback) {
      resize();
      renderer.setAnimationLoop(callback);
    },
  };
}
