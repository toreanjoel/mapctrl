// Haze by depth: the scene target's depth texture turns into view distance, and the frame fades
// toward the room's fog colour over a near/far range set by one density value. This replaces the
// built-in THREE.Fog, which stage.js no longer attaches, so the whole look is tunable from CFG.
// The volumetric cones join this same shader at their own goal: fog first, cones on top.

import * as THREE from 'three';
import { CFG } from '../../config.js';

export const atmosphereVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const atmosphereFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform float cameraNear;
  uniform float cameraFar;
  varying vec2 vUv;

  // The depth texture holds gl_FragCoord.z. Undo the projection to get the view distance: the same
  // depth THREE.Fog measured, so the haze lands where the built-in fog used to.
  float atmosphereViewDepth(float depth) {
    float ndc = depth * 2.0 - 1.0;
    return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - ndc * (cameraFar - cameraNear));
  }

  void main() {
    vec4 color = texture2D(tColor, vUv);
    float depth = texture2D(tDepth, vUv).x;
    float fog = 0.0;
    // Depth 1.0 is nothing drawn: the background keeps the colour stage.js gave it.
    if (depth < 1.0) {
      fog = clamp((atmosphereViewDepth(depth) - fogNear) / max(fogFar - fogNear, 0.001), 0.0, 1.0);
    }
    gl_FragColor = vec4(mix(color.rgb, fogColor, fog), color.a);
  }
`;

// The shader's depth-to-distance step, in JavaScript: window depth in, metres along the camera axis
// out. The same projection inverse, so the checks prove the haze lands where THREE.Fog measured.
export function atmosphereViewDistance(depth, near, far) {
  const ndc = depth * 2 - 1;
  return (2 * near * far) / (far + near - ndc * (far - near));
}

// One density value, two distances: haze starts 1/density metres out and is full at 2/density. The
// default density reproduces phase 1's Fog(38.4, 81.6) from the 24 m room.
export function atmosphereFogRange(density) {
  const value = Number(density) > 0 ? Number(density) : 0;
  if (value === 0) return { near: 0, far: 0 };
  return { near: 1 / value, far: 2 / value };
}

// The shader's fog factor, in JavaScript: the checks and the panel read it without a GL context.
export function atmosphereFogAmount(distance, density) {
  const { near, far } = atmosphereFogRange(density);
  if (!(far > near)) return 0;
  return Math.min(1, Math.max(0, (distance - near) / (far - near)));
}

export function createAtmospherePass() {
  const uniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    fogColor: { value: new THREE.Color(CFG.room.fogColor) },
    fogNear: { value: 0 },
    fogFar: { value: 1 },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 400 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: atmosphereVertex,
    fragmentShader: atmosphereFragment,
    depthTest: false,
    depthWrite: false,
  });

  // Zero density is no haze at all, so the whole pass is skipped rather than drawing a no-op.
  function enabled() {
    return Number(CFG.room.fogDensity) > 0;
  }

  function bind({ color, depth }) {
    uniforms.tColor.value = color;
    uniforms.tDepth.value = depth;
  }

  // Read the live values and the camera every frame; the pass never writes CFG.
  function update(camera) {
    const range = atmosphereFogRange(CFG.room.fogDensity);
    uniforms.fogNear.value = range.near;
    uniforms.fogFar.value = range.far;
    uniforms.fogColor.value.set(CFG.room.fogColor);
    if (camera) {
      uniforms.cameraNear.value = camera.near ?? 0.1;
      uniforms.cameraFar.value = camera.far ?? 400;
    }
  }

  return { name: 'atmosphere', material, uniforms, bind, update, enabled };
}
