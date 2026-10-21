// The post chain: the scene renders into an offscreen target, then each pass runs in order and the
// last one writes straight to the canvas. Today that is one copy pass; the haze, bloom, tilt-shift
// and grade passes slot in between at their own goals.

import * as THREE from 'three';
import { createTargets } from './targets.js';

// Pass names in the order they run. The last one draws to the canvas.
export const postOrder = ['copy'];

const postCopyVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const postCopyFragment = /* glsl */ `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;

  void main() {
    gl_FragColor = texture2D(tDiffuse, vUv);
  }
`;

// Full drawing-buffer pixels from a CSS window size, at the pixel ratio the stage set.
function postBufferSize(renderer, width, height) {
  const dpr = typeof renderer.getPixelRatio === 'function'
    ? renderer.getPixelRatio()
    : Math.min(window.devicePixelRatio || 1, 2);
  return {
    width: Math.max(1, Math.floor(width * dpr)),
    height: Math.max(1, Math.floor(height * dpr)),
  };
}

export function createPost({ renderer, scene }) {
  const copyMaterial = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: postCopyVertex,
    fragmentShader: postCopyFragment,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let targets = null;
  let size = { width: 1, height: 1 };
  let warned = false;

  // A target that cannot be allocated is not fatal: drop the chain and draw the plain frame.
  function fallback(error) {
    targets?.dispose?.();
    targets = null;
    if (warned) return;
    warned = true;
    console.warn(`post: offscreen targets unavailable, drawing straight to the canvas — ${error?.message ?? error}`);
  }

  function resize(width, height) {
    size = postBufferSize(renderer, width, height);
    if (!targets) return;
    try {
      targets.resize(size.width, size.height);
    } catch (error) {
      fallback(error);
    }
  }

  function render(camera) {
    if (!targets) {
      api.mode = 'plain';
      api.chain = [];
      renderer.render(scene, camera);
      return;
    }

    api.mode = 'chain';
    api.chain = [];
    try {
      renderer.setRenderTarget(targets.scene);
      renderer.render(scene, camera);

      copyMaterial.uniforms.tDiffuse.value = targets.scene.texture;
      renderer.setRenderTarget(null);
      renderer.render(quadScene, quadCamera);
      api.chain.push('copy');
    } catch (error) {
      fallback(error);
      api.mode = 'plain';
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
  }

  const api = { order: postOrder, chain: [], mode: 'chain', render, resize };

  try {
    targets = createTargets();
    targets.resize(size.width, size.height);
  } catch (error) {
    fallback(error);
  }

  return api;
}
