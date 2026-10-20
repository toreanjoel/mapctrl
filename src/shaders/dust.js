// Dust shader: a flat radial quad that fades to nothing at the rim, so puffs read as haze.

import * as THREE from 'three';

const dustVertex = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const dustFragment = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float d = length(vUv - 0.5);
    float amount = smoothstep(0.5, 0.08, d) * uOpacity;
    if (amount < 0.002) discard;
    gl_FragColor = vec4(uColor, amount);
  }
`;

export function dustMaterial(color, opacity) {
  return new THREE.ShaderMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

export function setDustOpacity(material, opacity) {
  material.uniforms.uOpacity.value = opacity;
}
