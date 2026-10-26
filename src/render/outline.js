// Inverted-hull outlines at a constant screen-space width in pixels.
//
// Width, colour and on/off are live: every hull shares one material, so a change is two uniform
// writes and a visibility flag, once, however many hulls the room has.

import * as THREE from 'three';
import { CFG, LOOK_RANGES } from '../config.js';

const outlineHulls = new Set();
let outlineSnapshot = null;

const uniforms = {
  uPx: { value: CFG.outline.px },
  uColor: { value: new THREE.Color(CFG.outline.color) },
  uViewport: { value: new THREE.Vector2(1, 1) },
  uOrtho: { value: 0 },
};

const material = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    uniform float uPx;
    uniform vec2 uViewport;
    uniform float uOrtho;

    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      float depth = mix(-view.z, 1.0, uOrtho);
      float scale = 2.0 * depth / (uViewport.y * projectionMatrix[1][1]);
      view.xy += n.xy * uPx * scale;
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;

    void main() {
      gl_FragColor = vec4(uColor, 1.0);
    }
  `,
});

export function setOutlineViewport(width, height) {
  uniforms.uViewport.value.set(width, height);
}

// Orthographic needs a depth-independent width, perspective scales with view depth.
export function setOutlineProjection(isOrtho) {
  uniforms.uOrtho.value = isOrtho ? 1 : 0;
}

// The width slider's range and the shader's clamp are the same numbers.
export function outlinePx(value) {
  const [min, max] = LOOK_RANGES.outline.px;
  const n = Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}

export function outlineColor(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export function outlineOn(value) {
  return value !== false && value !== 0 && value !== 'off';
}

// Called once a frame; a guard on the three values means a still panel costs three property reads.
export function outlineSync() {
  const { px, color, on } = CFG.outline;
  const key = `${px}|${color}|${on}`;
  if (key === outlineSnapshot) return false;
  outlineSnapshot = key;
  uniforms.uPx.value = outlinePx(px);
  uniforms.uColor.value.set(outlineColor(color, `#${uniforms.uColor.value.getHexString()}`));
  const visible = outlineOn(on);
  for (const hull of outlineHulls) hull.visible = visible;
  return true;
}

export function addOutline(mesh) {
  const hull = new THREE.Mesh(mesh.geometry, material);
  hull.visible = outlineOn(CFG.outline.on);
  outlineHulls.add(hull);
  mesh.add(hull);
  return mesh;
}

// The same hull for a skinned body: it is bound to the body's own skeleton, so the outline bends with the
// arms and legs instead of standing in the bind pose. Same uniforms, so it follows the panel the same way.
const skinnedOutlineMaterial = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    uniform float uPx;
    uniform vec2 uViewport;
    uniform float uOrtho;

    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <beginnormal_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vec4 view = modelViewMatrix * vec4(transformed, 1.0);
      vec3 n = normalize(normalMatrix * objectNormal);
      float depth = mix(-view.z, 1.0, uOrtho);
      float scale = 2.0 * depth / (uViewport.y * projectionMatrix[1][1]);
      view.xy += n.xy * uPx * scale;
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: material.fragmentShader,
});

export function addSkinnedOutline(mesh) {
  const hull = new THREE.SkinnedMesh(mesh.geometry, skinnedOutlineMaterial);
  hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  hull.visible = outlineOn(CFG.outline.on);
  outlineHulls.add(hull);
  mesh.add(hull);
  return mesh;
}
