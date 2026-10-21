// The post chain: the scene renders into an offscreen target, then each pass runs in order and the
// last one writes straight to the canvas. Today that is haze and volumetric cones, bloom at half size,
// tilt-shift depth of field, then the copy; the grade slots in before the copy at its own goal.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { createTargets } from './targets.js';
import { createAtmospherePass } from './passes/atmosphere.js';
import { createBloomPass } from './passes/bloom.js';
import { createDofPass } from './passes/dof.js';

// Pass names in the order they run. The last one draws to the canvas, and each pass says which buffer
// it writes: the full frame, the half-size one, or the canvas itself.
export const postOrder = ['atmosphere', 'bloom', 'dof', 'copy'];

const postCopyVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// The scene target holds linear values: three encodes nothing on the way into a render target, it only
// encodes the canvas. So the copy that reaches the canvas does the same sRGB transfer a direct
// renderer.render gets, or the frame reads dark. It is also where bloom is added back over the
// full-size image: the halo is the only thing the bloom pass draws, and this is the one place that
// lifts it onto the frame.
export const postCopyFragment = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform float bloomAmount;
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
    if (bloomAmount > 0.0) {
      linear += max(texture2D(tBloom, vUv).rgb, vec3(0.0)) * bloomAmount;
    }
    gl_FragColor = vec4(postSRGB(linear), 1.0);
  }
`;

// The march's step budget, which post.js owns: it starts at CFG's count, drops by four when the frame
// sags, climbs back by two when there is room, and never goes under the floor.
export const POST_FPS_LOW = 50;
export const POST_FPS_HIGH = 58;
export const POST_STEP_SAMPLES = 20;

export function postAdaptSteps(current, fps, floor = 12, ceiling = 24) {
  const low = Math.max(1, Math.round(Number(floor) || 12));
  const high = Math.max(low, Math.round(Number(ceiling) || low));
  const value = Math.min(high, Math.max(low, Math.round(Number(current) || high)));
  let next = value;
  if (Number.isFinite(fps) && fps > 0) {
    if (fps < POST_FPS_LOW) next = value - 4;
    else if (fps > POST_FPS_HIGH) next = value + 2;
  }
  return Math.min(high, Math.max(low, next));
}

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

export function createPost({ renderer, scene, lights = null }) {
  const copyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      bloomAmount: { value: 0 },
    },
    vertexShader: postCopyVertex,
    fragmentShader: postCopyFragment,
    depthTest: false,
    depthWrite: false,
  });

  const atmosphere = createAtmospherePass();
  const bloom = createBloomPass();
  const dof = createDofPass();

  // Each pass brings its own material and binds the texture it reads; the chain owns the targets,
  // the quad and the order. `prepare` runs once per frame before the draw, `enabled` lets a pass
  // skip itself whole, and `writes` says which buffer it fills: 'full' the frame, 'half' the
  // half-size one, 'canvas' the screen.
  const passes = new Map([
    ['atmosphere', {
      material: atmosphere.material,
      enabled: atmosphere.enabled,
      prepare: (camera, time) => atmosphere.update(camera, time, lights),
      bind: atmosphere.bind,
      writes: 'full',
    }],
    ['bloom', {
      material: bloom.material,
      enabled: bloom.enabled,
      prepare: () => bloom.update(),
      bind: bloom.bind,
      writes: 'half',
    }],
    ['dof', {
      material: dof.material,
      enabled: dof.enabled,
      prepare: () => dof.update(),
      bind: dof.bind,
      writes: 'full',
    }],
    ['copy', {
      material: copyMaterial,
      enabled: () => true,
      prepare: null,
      bind: ({ color, bloom: halo }) => {
        copyMaterial.uniforms.tDiffuse.value = color;
        copyMaterial.uniforms.tBloom.value = halo;
        copyMaterial.uniforms.bloomAmount.value = halo ? 1 : 0;
      },
      writes: 'canvas',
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
  let steps = Number(CFG.post.shafts.steps) || 24;
  let lastFps = 0;
  const fpsSamples = [];
  const started = performance.now();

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

  // The step budget follows the floor and start the config names, so a preset that moves them takes
  // effect without a reload, and the floor is never crossed whatever the frame rate says.
  function stepRange() {
    const shafts = CFG.post?.shafts ?? {};
    const floor = Math.max(1, Math.round(Number(shafts.stepFloor) || 12));
    const ceiling = Math.max(floor, Math.round(Number(shafts.steps) || 24));
    return { floor, ceiling };
  }

  function adapt(fps) {
    const { floor, ceiling } = stepRange();
    steps = Math.min(ceiling, Math.max(floor, steps));
    if (Number.isFinite(fps) && fps > 0) {
      lastFps = fps;
      fpsSamples.push(fps);
    }
    if (fpsSamples.length < POST_STEP_SAMPLES) return;
    const average = fpsSamples.reduce((sum, value) => sum + value, 0) / fpsSamples.length;
    fpsSamples.length = 0;
    steps = postAdaptSteps(steps, average, floor, ceiling);
  }

  function render(camera, fps) {
    if (!targets) {
      api.mode = 'plain';
      api.chain = [];
      renderer.render(scene, camera);
      return;
    }

    adapt(fps);
    atmosphere.setSteps(steps);
    const time = (performance.now() - started) / 1000;

    api.mode = 'chain';
    api.chain = [];
    try {
      renderer.setRenderTarget(targets.scene);
      renderer.render(scene, camera);

      // Everything the shaders see of this frame comes from the scene target: its colour and its
      // depth. A pass that fills the frame takes the next of the two full-size buffers, so it never
      // reads and writes the same one; bloom fills the half-size buffer and hands its halo to the copy,
      // which is the last pass and owns the canvas and the sRGB encode.
      const running = postOrder.filter((name) => passes.get(name).enabled());
      const last = running[running.length - 1];
      const fulls = [targets.full, targets.fullB];
      const sizes = {
        width: targets.width,
        height: targets.height,
        halfWidth: targets.halfWidth,
        halfHeight: targets.halfHeight,
      };
      let color = targets.scene.texture;
      const depth = targets.scene.depthTexture;
      let halo = null;
      let turn = 0;

      for (const name of running) {
        const pass = passes.get(name);
        if (pass.prepare) pass.prepare(camera, time);
        pass.bind({ color, depth, bloom: halo, sizes });
        let target = null;
        if (name !== last) target = pass.writes === 'half' ? targets.half : fulls[turn++ % fulls.length];
        quad.material = pass.material;
        renderer.setRenderTarget(target);
        renderer.render(quadScene, quadCamera);
        if (pass.writes === 'half') halo = target.texture;
        else if (target) color = target.texture;
        api.chain.push(name);
      }
    } catch (error) {
      fallback(error);
      api.mode = 'plain';
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
  }

  const api = {
    order: postOrder,
    chain: [],
    mode: 'chain',
    render,
    resize,
    // The panel prints the count the march settled on, and where the floor sits.
    get steps() {
      return steps;
    },
    get stepFloor() {
      return stepRange().floor;
    },
    // The frame rate the budget is adapting to, so the panel can say why the count moved.
    get fps() {
      return lastFps;
    },
  };

  try {
    targets = createTargets();
    targets.resize(size.width, size.height);
  } catch (error) {
    fallback(error);
  }

  return api;
}
