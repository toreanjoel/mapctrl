// ultAim.js: where a held special that lands somewhere (a meteor, a storm, a tornado — cards/specials.js PLACED)
// will come down. While F is held, a ring on the floor follows the cursor, held inside the card's reach, as big as
// the area the hold has reached so far; released, the special lands on it. Soft-edged, in the card's colour, a
// faint fill and a slow pulse, so it reads as "here" without looking like part of the spell.
//
//   const ring = createUltAim(scene);
//   ring.show({ x, y, z, radius, hex, reachOk });   each frame while held
//   ring.hide();
import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform vec3 uCol; uniform float uTime, uA;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float w = fwidth(r) * 1.5;
  // the rim: a soft line just inside the edge, a slow pulse running inward from it
  float rim = smoothstep(0.9 - w, 0.94, r) * (1.0 - smoothstep(0.98, 1.0, r));
  float pulse = fract(uTime * 0.9);
  float wave = exp(-pow((r - (1.0 - pulse * 0.8)) * 14.0, 2.0)) * (1.0 - pulse) * 0.5;
  float fill = 0.1 + 0.08 * smoothstep(0.2, 0.9, r);
  float centre = 1.0 - smoothstep(0.03, 0.06, r);
  float a = max(max(rim * 0.85, wave), max(fill, centre * 0.7));
  gl_FragColor = vec4(uCol, a * uA);
  #include <colorspace_fragment>
}`;

export function createUltAim(scene) {
  const u = { uCol: { value: new THREE.Color('#ffffff') }, uTime: { value: 0 }, uA: { value: 0 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  mesh.renderOrder = 9;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let radius = 0;
  return {
    show({ x, y = 0, z, radius: r, hex, dt = 1 / 60 }) {
      mesh.visible = true;
      // eases to the new size so a level going up grows the ring rather than snapping it
      radius = radius > 0 ? radius + (r - radius) * Math.min(1, dt * 12) : r;
      mesh.position.set(x, y + 0.03, z);
      mesh.scale.set(radius, 1, radius);
      if (hex) u.uCol.value.set(hex);
      u.uTime.value += dt;
      u.uA.value = Math.min(1, u.uA.value + dt * 6);
    },
    hide() { mesh.visible = false; u.uA.value = 0; radius = 0; },
  };
}
