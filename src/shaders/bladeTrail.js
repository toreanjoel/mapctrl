// Sword trail shader: a ribbon from part-way up the blade to its tip, hottest at the tip and at the newest
// edge, fading with each sample's age.

import * as THREE from 'three';

const trailVertex = `
  attribute float aFade;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    vUv = uv;
    vFade = aFade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const trailFragment = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    // Across: soft toward the base, a bright edge at the tip. Along: the age fade, squared so the tail thins.
    float across = smoothstep(0.0, 0.6, vUv.y);
    float edge = smoothstep(0.75, 1.0, vUv.y);
    float amount = across * vFade * vFade * uOpacity;
    if (amount < 0.002) discard;
    vec3 colour = mix(uColor, vec3(1.0), clamp(0.25 + 0.6 * edge * vFade, 0.0, 1.0));
    gl_FragColor = vec4(colour * amount, amount);
  }
`;

export function bladeTrailMaterial(color, opacity = 1) {
  return new THREE.ShaderMaterial({
    vertexShader: trailVertex,
    fragmentShader: trailFragment,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

// The trail's colour follows the body's build, so the tail of a cut is the heaviest card's own colour and shifts
// with the blend when a card is attached (vfx/look.js).
export function setBladeTrailColor(material, color) {
  material?.uniforms?.uColor?.value?.set(color);
}
