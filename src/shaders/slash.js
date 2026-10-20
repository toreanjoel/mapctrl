// Slash streak shader: one thin arc lit evenly along its length, soft at the edges, fading out.

import * as THREE from 'three';

const slashVertex = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const slashFragment = `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uFade;
  varying vec2 vUv;

  void main() {
    float across = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
    float ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
    float amount = across * ends * uOpacity * uFade;
    if (amount < 0.002) discard;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.3 * across) * amount, amount);
  }
`;

export function slashMaterial(color, opacity = 1) {
  return new THREE.ShaderMaterial({
    vertexShader: slashVertex,
    fragmentShader: slashFragment,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uFade: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

export function setSlash(material, fade) {
  material.uniforms.uFade.value = fade;
}
