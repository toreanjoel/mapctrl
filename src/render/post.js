// The post chain: the scene renders into an offscreen target, then each pass runs in order and the
// last one writes straight to the canvas. Today that is haze and volumetric cones, bloom at half size,
// tilt-shift depth of field, and the grade, which owns the canvas.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { createTargets } from './targets.js';
import { showBootNote } from '../core/bootNotice.js';
import { createAtmospherePass } from './passes/atmosphere.js';
import { createBloomPass } from './passes/bloom.js';
import { createDofPass } from './passes/dof.js';
import { createGradePass } from './passes/grade.js';
import { createDistortPass } from './passes/distort.js';

// Pass names in the order they run. The last one draws to the canvas, and each pass says which buffer
// it writes: the full frame, the half-size one, or the canvas itself.
// `distort` is the VFX kit's light bending and screen grade (passes/distort.js): idle unless an effect is live.
export const postOrder = ['atmosphere', 'bloom', 'dof', 'distort', 'grade'];

// The march's step budget, which post.js owns: it starts at CFG's count, drops by four when the frame
// sags, climbs back by two when there is room, and never goes under the floor.
export const POST_FPS_LOW = 50;
export const POST_FPS_HIGH = 58;
export const POST_STEP_SAMPLES = 20;
// How long a failed chain waits before it tries its buffers again, in milliseconds. Long enough that a driver
// out of memory is not hammered every frame, short enough that a transient failure costs a second of plain
// frame rather than the rest of the run.
export const POST_RETRY_MS = 1000;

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
  const atmosphere = createAtmospherePass();
  const bloom = createBloomPass();
  const dof = createDofPass();
  // The grade is the last pass: the canvas, the sRGB encode and the bloom add all live there.
  const grade = createGradePass();
  const distort = createDistortPass();

  // Each pass brings its own draws and binds the texture it reads; the chain owns the targets, the
  // quad and the order. `prepare` runs once per frame before the draws and gets the stage index,
  // `enabled` lets a pass skip itself whole, and `stageWrites` says which buffer each draw fills:
  // 'full' the frame, 'half' the half-size one, 'canvas' the screen. A blur runs one draw per axis.
  // `stages` and `stageWrites` may be getters: the haze marches at half size, then stretches itself
  // over the frame, and that is two stages today and one if the switch is closed.
  const passes = new Map([
    ['atmosphere', {
      get stages() {
        return atmosphere.stages();
      },
      get stageWrites() {
        return atmosphere.writes();
      },
      enabled: atmosphere.enabled,
      prepare: (camera, time) => atmosphere.update(camera, time, lights),
      bind: atmosphere.bind,
    }],
    ['bloom', {
      stages: bloom.stages,
      stageWrites: ['half', 'half'],
      // Bloom is the only pass whose half-size output is kept: it is the halo the grade adds back.
      halo: true,
      enabled: bloom.enabled,
      prepare: (camera, time, stage) => {
        bloom.update();
        bloom.prepare(stage);
      },
      bind: bloom.bind,
    }],
    ['dof', {
      stages: dof.stages,
      stageWrites: ['half', 'half', 'full'],
      enabled: dof.enabled,
      prepare: () => dof.update(),
      bind: dof.bind,
    }],
    ['distort', {
      stages: [distort.material],
      stageWrites: ['full'],
      enabled: distort.enabled,
      bind: distort.bind,
    }],
    ['grade', {
      stages: [grade.material],
      stageWrites: ['canvas'],
      enabled: grade.enabled,
      prepare: (camera, time) => grade.update(camera, time),
      bind: grade.bind,
    }],
  ]);

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade.material);
  // The vertex shader places it in clip space itself, so no camera test may cull it.
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let targets = null;
  let size = { width: 1, height: 1 };
  let warned = false;
  // A failure is not the end of the chain: the buffers are rebuilt `RETRY_MS` after it went wrong, so a frame
  // that could not be allocated once — a resize landing mid-frame, a driver dropping a target under memory
  // pressure — costs one plain frame instead of the rest of the run. Anything the chain throws is named, so a
  // black picture has a line in the console saying which pass did it.
  let failedAt = -Infinity;
  let failing = null;
  let steps = Number(CFG.post.shafts.steps) || 24;
  let lastFps = 0;
  const fpsSamples = [];
  const started = performance.now();
  // Draw calls are tallied across the whole frame: three resets info.render on every renderer.render,
  // so reading it once at the end would only ever report the last quad.
  let frameCalls = 0;
  let frameTriangles = 0;
  let lastCamera = null;

  function tally() {
    const info = renderer.info?.render;
    if (!info) {
      frameCalls += 1;
      return;
    }
    frameCalls += Number(info.calls) || 0;
    frameTriangles += Number(info.triangles) || 0;
  }

  // A target that cannot be allocated is not fatal: drop the chain and draw the plain frame, then try the
  // chain again after a moment (`build`). `where` is the pass or step that raised, which is the one thing that
  // makes a black picture diagnosable.
  function fallback(error, where = 'setup') {
    targets?.dispose?.();
    targets = null;
    failedAt = performance.now();
    failing = where;
    if (warned) {
      console.warn(`post: ${where} failed again — plain frame — ${error?.message ?? error}`);
      return;
    }
    warned = true;
    console.warn(`post: ${where} failed, drawing straight to the canvas — ${error?.message ?? error}`);
    showBootNote(`the picture\'s effect chain failed (${where}) — drawing the plain frame`, 'warn');
  }

  // Whether the chain's buffers are due another try: once, `RETRY_MS` after the last failure.
  function rebuildDue(now = performance.now()) {
    return !targets && now - failedAt > POST_RETRY_MS;
  }

  function build() {
    try {
      targets = createTargets(renderer);
      targets.resize(size.width, size.height);
      failing = null;
      return true;
    } catch (error) {
      fallback(error, 'setup');
      return false;
    }
  }

  function resize(width, height) {
    size = postBufferSize(renderer, width, height);
    if (!targets) return;
    try {
      targets.resize(size.width, size.height);
    } catch (error) {
      fallback(error, 'resize');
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
    frameCalls = 0;
    frameTriangles = 0;
    lastCamera = camera ?? lastCamera;
    if (!targets && rebuildDue()) build();
    if (!targets) {
      api.mode = 'plain';
      api.chain = [];
      renderer.render(scene, camera);
      tally();
      return;
    }

    adapt(fps);
    atmosphere.setSteps(steps);
    const time = (performance.now() - started) / 1000;

    api.mode = 'chain';
    api.chain = [];
    // What the chain was doing if it throws: the pass it had reached.
    let where = 'scene';
    try {
      renderer.setRenderTarget(targets.scene);
      renderer.render(scene, camera);
      tally();

      // Everything the shaders see of this frame comes from the scene target: its colour and its
      // depth. A stage that fills the frame takes the next of the two full-size buffers and a blur
      // stage the next of the two half-size ones, so no draw ever reads the buffer it writes; bloom
      // hands its halo to the grade, which is the last pass and owns the canvas and the sRGB encode.
      // The kit's pass decides from this frame's effects whether it runs at all, so it is filled before the filter.
      distort.update(camera, targets.width, targets.height);
      const running = postOrder.filter((name) => passes.get(name).enabled());
      const last = running[running.length - 1];
      const fulls = [targets.full, targets.fullB];
      const halfs = [targets.half, targets.halfB];
      const sizes = {
        width: targets.width,
        height: targets.height,
        halfWidth: targets.halfWidth,
        halfHeight: targets.halfHeight,
      };
      let color = targets.scene.texture;
      const depth = targets.scene.depthTexture;
      let halo = null;
      let fullTurn = 0;
      let halfTurn = 0;

      for (const name of running) {
        where = name;
        const pass = passes.get(name);
        // The texture the pass started with: a composite stage reads it as well as the running one.
        const source = color;
        // The draws inside a pass chain through this; `color` only moves on when a pass ENDS on a
        // full-size buffer. Bloom ends on a half-size one, so it must not become the frame the next
        // pass reads — tilt-shift would otherwise blur the halo instead of the image.
        let stageColor = source;
        for (let stage = 0; stage < pass.stages.length; stage++) {
          if (pass.prepare) pass.prepare(camera, time, stage);
          const final = stage === pass.stages.length - 1;
          const writes = pass.stageWrites[stage];
          let target = null;
          if (final && name === last) target = null;
          else if (writes === 'march') target = targets.march;
          else if (writes === 'half') target = halfs[halfTurn++ % halfs.length];
          else target = fulls[fullTurn++ % fulls.length];
          pass.bind({ color: stageColor, source, depth, bloom: halo, sizes, stage });
          quad.material = pass.stages[stage];
          renderer.setRenderTarget(target);
          renderer.render(quadScene, quadCamera);
          tally();
          if (target) {
            stageColor = target.texture;
            if (pass.halo) halo = target.texture;
          }
        }
        if (pass.stageWrites[pass.stageWrites.length - 1] === 'full') color = stageColor;
        api.chain.push(name);
      }
    } catch (error) {
      fallback(error, where);
      api.mode = 'plain';
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      tally();
    }
  }

  // A screenshot has to read the drawing buffer in the same task as the draw that filled it, or the
  // browser clears it first. Redrawing here and reading straight after is what makes the button work
  // without preserveDrawingBuffer, which would cost speed on every frame to serve one click.
  function capture() {
    const canvas = renderer.domElement;
    if (!lastCamera || !canvas || typeof canvas.toDataURL !== 'function') return null;
    render(lastCamera, lastFps);
    try {
      return canvas.toDataURL('image/png');
    } catch (error) {
      console.warn(`post: the frame could not be read back — ${error?.message ?? error}`);
      return null;
    }
  }

  const api = {
    order: postOrder,
    chain: [],
    mode: 'chain',
    render,
    resize,
    capture,
    // Hand the chain the VFX kit's runtime (game/vfx.js), whose distortions and grades the `distort` pass draws.
    useVfx: (vfx) => distort.use(vfx, renderer),
    // What the last frame cost: every draw in the chain, added up. The HUD prints this.
    get calls() {
      return frameCalls;
    },
    get triangles() {
      return frameTriangles;
    },
    // The drawing buffer the chain renders into, so the panel can say what a resolution change did.
    get size() {
      return { width: targets?.width ?? 0, height: targets?.height ?? 0 };
    },
    // What the march's half-size buffer holds where the driver can render to one.
    get marchType() {
      return targets?.marchType ?? 'plain';
    },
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

  // The first attempt decides whether there is a chain at all; a failure here is retried like any other.
  build();

  return api;
}
