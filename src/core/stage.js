// Renderer, scene, background and resize fan-out; cameras are owned by camera/camera.js. Fog lives in
// the post chain now (render/passes/atmosphere.js), so the scene carries none of its own.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { setOutlineViewport } from '../render/outline.js';
import { showBootNote } from './bootNotice.js';

export function createStage(container) {
  // The canvas carries no geometry of its own any more — the grade pass is the last thing drawn into
  // it — so anti-aliasing here would be a full-size multisampled buffer resolved every frame for
  // nothing. The scene target carries the MSAA instead (render/targets.js, CFG.render.samples).
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.room.void);
  scene.fog = null;

  const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.1, 260);

  // Device pixels per CSS pixel, which is the drawing buffer's whole size: the window's own ratio up to
  // `ratioCap`, taken down by `scale`. Both are CFG values the panel writes, so the frame can be shrunk
  // while the game runs — `syncQuality` picks the change up on the next frame.
  function ratio() {
    const device = Number(window.devicePixelRatio) || 1;
    const cap = Math.min(2, Math.max(0.5, Number(CFG.render?.ratioCap) || 1.5));
    const scale = Math.min(1.5, Math.max(0.5, Number(CFG.render?.scale) || 1));
    return Math.min(2, Math.max(0.4, Math.min(device, cap) * scale));
  }

  let applied = 0;
  const listeners = [];

  function syncQuality() {
    const next = ratio();
    if (Math.abs(next - applied) < 0.001) return false;
    applied = next;
    renderer.setPixelRatio(next);
    resize();
    return true;
  }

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
  // A dropped GPU context leaves the canvas black while the HUD keeps drawing, which reads as the game having
  // gone dark. Nothing used to hear it: the loss is held off (so the browser may hand the context back), the
  // frame loop is stopped while it is gone, and both ends say what happened — the console always, the screen
  // once. Every buffer and material is three's to re-upload on the way back, so nothing here is rebuilt by hand.
  let lost = false;
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    console.warn('stage: the GPU context was lost — the frame is black until it comes back');
    showBootNote('the GPU dropped the picture — waiting for it to come back (reload if it does not)', 'warn');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    lost = false;
    console.warn('stage: the GPU context is back');
    resize();
  });
  // The first resolution is set here, once `listeners` exists: the pixel ratio decides the size, and the
  // size has to be handed to whatever is listening.
  syncQuality();

  return {
    renderer,
    scene,
    camera,
    // Live resolution: the panel's scale slider lands on the next frame, not on a reload.
    syncQuality,
    get ratio() {
      return applied;
    },
    // Whether the GPU context is currently gone: the frame is not being drawn while it is.
    get lost() {
      return lost;
    },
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
