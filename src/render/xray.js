// Seeing yourself behind cover.
//
// A tree, a bush, a boulder or a log standing between the camera and the hero used to hide them entirely:
// the follow camera looks along the ground, so anything tall that the body walks behind fills the frame in
// front of it. This makes that cover see-through where it covers the body — not transparent, dithered: the
// fragment is dropped in a 2×2 screen-door pattern, so its silhouette thins to a mesh and the hero reads
// through it, which is the same trick a shader used to fade a wall uses and it costs no blending and no
// sorting.
//
// It is per fragment and needs no per-object list. Two tests, both in screen space:
//
//   - the hole: how far this fragment is from the hero on screen, so only what covers them thins out;
//   - the order: the fragment has to be nearer the camera than the hero, or it is ground or wood behind
//     them and stays solid.
//
// And two more: wood closer to the body than CFG.xray.near metres is wood they are standing beside, not
// hiding behind, so it is left alone; and nothing lower than CFG.xray.floor above the hero's feet is cover.
// The camera looks down on the body, so the paving, the flowers and the low stones just in front of the
// feet are nearer the lens than the chest — without the floor test the ground round the hero was
// screen-doored all the time, and the hero always looked hidden.
//
// The materials it patches are the room's props and its nature, cloned in kitRoom.js so the walls and
// pillars — cut from the same kit and sharing the same materials — keep their own look.

import * as THREE from 'three';
import { CFG } from '../config.js';

const xrayUniforms = {
  // x, y in framebuffer pixels and z in gl_FragCoord depth: where the hero's chest landed this frame.
  uXrayFocus: { value: new THREE.Vector3(0, 0, 0) },
  // The same point in camera space, so a fragment can tell how far it stands in front of the body.
  uXrayView: { value: new THREE.Vector3(0, 0, 0) },
  uXrayRadius: { value: 0 },
  uXrayAmount: { value: 0 },
  uXrayNear: { value: CFG.xray.near },
  // The camera's world-up row, so a fragment can find its own height, and the height under which nothing
  // counts as cover: the hero's feet plus CFG.xray.floor.
  uXrayUp: { value: new THREE.Vector4(0, 1, 0, 0) },
  uXrayFloor: { value: -1e6 },
};

// One patch per material, however many meshes share it: the program is compiled once and every instance
// of the wood reads the same five uniforms.
const xrayPatched = new WeakSet();
const xrayWorld = new THREE.Vector3();
const xrayNdc = new THREE.Vector3();
const xrayBuffer = new THREE.Vector2();

const FRAGMENT_COMMON = /* glsl */ `
uniform vec3 uXrayFocus;
uniform vec3 uXrayView;
uniform float uXrayRadius;
uniform float uXrayAmount;
uniform float uXrayNear;
uniform vec4 uXrayUp;
uniform float uXrayFloor;
varying vec3 vXrayView;
// A 2×2 ordered dither: 0.125, 0.375, 0.625, 0.875 by pixel parity. Ordered rather than random, so the
// mesh is stable from frame to frame instead of crawling over the bark.
float xrayDither( vec2 p ) {
  vec2 q = mod( floor( p ), 2.0 );
  return ( q.x + q.y * 2.0 ) * 0.25 + 0.125;
}
`;

const FRAGMENT_DISCARD = /* glsl */ `
if ( uXrayAmount > 0.0 ) {
  float xrayOut = distance( gl_FragCoord.xy, uXrayFocus.xy );
  float xrayHole = 1.0 - smoothstep( uXrayRadius * 0.55, uXrayRadius, xrayOut );
  if ( xrayHole > 0.0 && gl_FragCoord.z < uXrayFocus.z
       && distance( vXrayView, uXrayView ) > uXrayNear
       && dot( uXrayUp, vec4( vXrayView, 1.0 ) ) > uXrayFloor ) {
    if ( xrayDither( gl_FragCoord.xy ) < uXrayAmount * xrayHole ) discard;
  }
}
`;

// Patch one material so its wood can be seen through. Safe to call twice: the second call is a no-op.
export function xrayMaterial(material) {
  if (!material || xrayPatched.has(material)) return material;
  xrayPatched.add(material);
  const base = material.onBeforeCompile;
  material.onBeforeCompile = function xrayCompile(shader, renderer) {
    if (typeof base === 'function') base.call(this, shader, renderer);
    shader.uniforms.uXrayFocus = xrayUniforms.uXrayFocus;
    shader.uniforms.uXrayView = xrayUniforms.uXrayView;
    shader.uniforms.uXrayRadius = xrayUniforms.uXrayRadius;
    shader.uniforms.uXrayAmount = xrayUniforms.uXrayAmount;
    shader.uniforms.uXrayNear = xrayUniforms.uXrayNear;
    shader.uniforms.uXrayUp = xrayUniforms.uXrayUp;
    shader.uniforms.uXrayFloor = xrayUniforms.uXrayFloor;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vXrayView;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vXrayView = mvPosition.xyz;')
      // A material that replaces project_vertex itself (the hub's leaf cards billboard the quad) has no
      // include left to hang the varying on: the fog stage runs after mvPosition is final, so it goes there.
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n  vXrayView = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_COMMON}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${FRAGMENT_DISCARD}`);
  };
  // Three keys its program cache on this; the base material's own patch has to stay part of the key or two
  // materials that differ only in their own onBeforeCompile would share a program.
  material.customProgramCacheKey = () => `xray|${typeof base === 'function' ? base.toString() : ''}`;
  material.needsUpdate = true;
  return material;
}

// The same see-through for a hand-written ShaderMaterial (the portal's water), which has none of three's
// shader chunks to hang the patch on: its vertex shader has to declare `varying vec3 vXrayView;` and set it
// to the view-space position, and its fragment shader has to start main() with `xrayClip();`. So the door's
// water thins out with the arch it stands in, rather than staying solid where the stone has gone.
export const XRAY_SHADER_FRAGMENT = `${FRAGMENT_COMMON}
void xrayClip() {${FRAGMENT_DISCARD}}
`;
export function xrayShaderMaterial(material) {
  Object.assign(material.uniforms, xrayUniforms);
  return material;
}

// Called once a frame, before the render: where the hero is on screen, how near they are, and how big the
// hole is. A frame with no camera or no body turns the effect off rather than leaving last frame's hole on
// screen.
export function xraySync(camera, point, renderer, height = 1.05) {
  xrayUniforms.uXrayAmount.value = Math.max(0, Math.min(1, Number(CFG.xray.strength) || 0));
  xrayUniforms.uXrayNear.value = Number(CFG.xray.near) || 0;
  if (!camera || !point || !renderer || xrayUniforms.uXrayAmount.value === 0) {
    xrayUniforms.uXrayAmount.value = 0;
    return;
  }
  xrayWorld.set(point.x, (point.y ?? 0) + height, point.z);
  xrayUniforms.uXrayFloor.value = (point.y ?? 0) + (Number(CFG.xray.floor) || 0);
  camera.updateMatrixWorld();
  const m = camera.matrixWorld.elements;
  xrayUniforms.uXrayUp.value.set(m[1], m[5], m[9], m[13]);
  const inverse = camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  xrayUniforms.uXrayView.value.copy(xrayWorld).applyMatrix4(inverse);
  // A body behind the camera has no place on screen, and a projection of it is a point mirrored through
  // the middle of the frame — the one case where the hole would land on the wrong piece of wood.
  if (xrayUniforms.uXrayView.value.z > -0.1) {
    xrayUniforms.uXrayAmount.value = 0;
    return;
  }
  xrayNdc.copy(xrayWorld).project(camera);
  renderer.getDrawingBufferSize(xrayBuffer);
  xrayUniforms.uXrayFocus.value.set(
    (xrayNdc.x * 0.5 + 0.5) * xrayBuffer.x,
    (xrayNdc.y * 0.5 + 0.5) * xrayBuffer.y,
    xrayNdc.z * 0.5 + 0.5,
  );
  xrayUniforms.uXrayRadius.value = Math.max(8, (Number(CFG.xray.radius) || 0) * xrayBuffer.y);
}
