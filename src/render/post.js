// The post chain: the scene renders into an offscreen target, then each pass runs in order and the
// last one writes straight to the canvas. Today that is haze by depth and the copy; bloom,
// tilt-shift and grade slot in between at their own goals.

import * as THREE from 'three';
import { createTargets } from './targets.js';
import { createAtmospherePass } from './passes/atmosphere.js';

// Pass names in the order they run. The last one draws to the canvas.
export const postOrder = ['atmosphere', 'copy'];

const postCopyVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// The scene target holds linear values: three encodes nothing on the way into a render target, it only
// encodes the canvas. So the copy that reaches the canvas does the same sRGB transfer a direct
// renderer.render gets, or the frame reads dark.
export const postCopyFragment = /* glsl */ `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;

  vec3 postSRGB(vec3 value) {
    return mix(
      pow(value, vec3(0.4166666667)) * 1.055 - 0.055,
      value * 12.92,
      vec3(lessThanEqual(value, vec3(0.0031308)))
    );
  }

  void main() {
    vec3 linear = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
    gl_FragColor = vec4(postSRGB(linear), 1.0);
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

  const atmosphere = createAtmospherePass();

  // Each pass brings its own material and binds the texture it reads; the chain owns the targets,
  // the quad and the order. `prepare` runs once per frame before the draw, `enabled` lets a pass
  // skip itself whole.
  const passes = new Map([
    ['atmosphere', {
      material: atmosphere.material,
      enabled: atmosphere.enabled,
      prepare: atmosphere.update,
      bind: atmosphere.bind,
    }],
    ['copy', {
      material: copyMaterial,
      enabled: () => true,
      prepare: null,
      bind: ({ color }) => {
        copyMaterial.uniforms.tDiffuse.value = color;
      },
    }],
  ]);

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial);
  // The vertex shader places it in clip space itself, so no camera test may cull it.
  quad.frustumCulled = false;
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

      // Everything the shaders see of this frame comes from the scene target: its colour and its
      // depth. Intermediate passes ping-pong through the full and half buffers; the last pass, the
      // copy, owns the canvas and the sRGB encode.
      const running = postOrder.filter((name) => passes.get(name).enabled());
      const last = running[running.length - 1];
      const between = [targets.full, targets.half];
      let color = targets.scene.texture;
      const depth = targets.scene.depthTexture;
      let used = 0;

      for (const name of running) {
        const pass = passes.get(name);
        if (pass.prepare) pass.prepare(camera);
        pass.bind({ color, depth });
        const target = name === last ? null : between[used++ % between.length];
        quad.material = pass.material;
        renderer.setRenderTarget(target);
        renderer.render(quadScene, quadCamera);
        if (target) color = target.texture;
        api.chain.push(name);
      }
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
