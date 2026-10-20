// Inverted-hull outlines at a constant screen-space width in pixels.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';

const uniforms = {
  uPx: { value: CFG.outline.px },
  uColor: { value: new THREE.Color(PALETTE.outline) },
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

export function addOutline(mesh) {
  mesh.add(new THREE.Mesh(mesh.geometry, material));
  return mesh;
}
