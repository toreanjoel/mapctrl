// The VFX kit's light-bending and screen-grade pass (src/vfx/distort.js): shockwave rings with a colour split,
// gravity wells, space-time pulses and the grade that greys the world while the effects keep their colour. It runs
// after bloom and before the game's own grade, and skips itself whenever the kit has nothing live.

import * as THREE from 'three';
import * as DistortKit from '../../vfx/index.js';

export function createDistortPass() {
  const shader = DistortKit.DistortShader;
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(shader.uniforms),
    // The chain's quad is placed in clip space by its vertex shader, as every other pass here does.
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: shader.fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  // The object the kit's helpers fill: its uniforms and whether anything is live this frame.
  const pass = { uniforms: material.uniforms, enabled: false };
  let vfx = null;
  let renderer = null;

  function use(kitVfx, kitRenderer) {
    vfx = kitVfx;
    renderer = kitRenderer;
  }

  // Once per frame, before the chain draws: the live distortions and grades, then the effect mask if a grade
  // needs one (it renders the kit's group alone into a quarter-size target).
  function update(camera, width, height) {
    if (!vfx || !camera) {
      pass.enabled = false;
      return;
    }
    DistortKit.updateDistortPass(vfx, pass, camera, width, height);
    if (pass.enabled && renderer) DistortKit.renderEffectMask(renderer, vfx, camera, width, height, pass);
  }

  function bind({ color }) {
    material.uniforms.tDiffuse.value = color;
  }

  return { name: 'distort', material, use, update, bind, enabled: () => pass.enabled };
}
