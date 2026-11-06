// fireFloor.js: the burning ground under a fire special's flames: a bed of glowing embers on the floor, so the
// floor between the flame sprites is never bare. Its shape is the fire's: a union of irregular patches round the
// points the fire landed on (a fireball's impacts), or one irregular blob over the area when it has none — never
// a clean circle. Light over the floor (premultiplied, adds colour, only partly covers), mottled and breathing,
// faded at every edge.
//
//   const f = fireFloor(vfx, pal, centre, R, { spots, dur });   spots: live [{ x, z, r }] (may grow as balls land)
import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';

const MAX = 16;

const VERT = /* glsl */ `
varying vec2 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform vec3 uSpots[${MAX}];
uniform float uN, uTime, uK, uSeed, uI;
uniform vec3 uDisc, uCore, uMain, uDeep;
varying vec2 vW;
${NOISE_GLSL}
// how far inside a patch a point is (1 deep inside, 0 outside), its edge pushed in and out by the angle and noise
float patchIn(vec2 p, vec3 s, float seed) {
  vec2 d = p - s.xy;
  float a = atan(d.y, d.x);
  float wob = 1.0 + 0.16 * sin(3.0 * a + seed) + 0.09 * sin(5.0 * a + seed * 2.3) + (fbm(p * 1.3 + seed) - 0.5) * 0.5;
  return 1.0 - smoothstep(0.55, 1.0, length(d) / max(s.z * wob, 1e-3));
}
void main() {
  float m = 0.0;
  if (uN > 0.5) {
    for (int i = 0; i < ${MAX}; i++) { if (float(i) >= uN) break; m = max(m, patchIn(vW, uSpots[i], uSeed + float(i) * 1.7)); }
  } else {
    m = patchIn(vW, uDisc, uSeed);
  }
  if (m <= 0.0) discard;
  // the embers: slow mottled heat, hottest in small moving pockets, going out from the edges as it dies
  float n = fbm(vW * 1.4 + vec2(uSeed, uTime * 0.25));
  float hot = fbm(vW * 3.2 + vec2(-uTime * 0.4, uSeed * 0.7) + n);
  float heat = clamp(n * 0.6 + hot * 0.6 - 0.15, 0.0, 1.0);
  float alive = smoothstep(uK * 1.2 - 0.1, uK * 1.2 + 0.1, m * 0.7 + n * 0.5);
  vec3 col = mix(uDeep * 0.7, uMain, smoothstep(0.25, 0.7, heat));
  col = mix(col, uCore, smoothstep(0.62, 0.9, heat) * 0.7);
  // dense enough that the floor never shows through between the flames: only the outer edge thins out
  float a = smoothstep(0.0, 0.35, m) * alive * mix(0.6, 0.95, heat) * uI;
  if (a < 0.004) discard;
  gl_FragColor = vec4(col * a, a * 0.85);
  #include <colorspace_fragment>
}`;

/** The ember bed. Updates itself; ends after `dur` seconds (dying from the edges over the last third). */
export function fireFloor(vfx, pal, centre, R, { spots = null, dur = 4 } = {}) {
  const size = R * 2.6;
  const u = {
    ...STYLE,
    uSpots: { value: Array.from({ length: MAX }, () => new THREE.Vector3()) }, uN: { value: 0 },
    uDisc: { value: new THREE.Vector3(centre.x, centre.z, R * 0.95) },
    uTime: { value: 0 }, uK: { value: 0 }, uSeed: { value: Math.random() * 20 }, uI: { value: 0 },
    uCore: { value: new THREE.Color(...pal.core) }, uMain: { value: new THREE.Color(...pal.main) }, uDeep: { value: new THREE.Color(...pal.deep) },
  };
  const geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.position.set(centre.x, 0.012, centre.z);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  vfx.scene.add(mesh);
  let t = 0;
  vfx.add({
    update(dt) {
      t += dt;
      const k = t / dur;
      if (spots) {
        const n = Math.min(MAX, spots.length);
        for (let i = 0; i < n; i++) u.uSpots.value[i].set(spots[i].x, spots[i].z, spots[i].r);
        u.uN.value = n;
      }
      u.uTime.value = t;
      u.uI.value = Math.min(1, t / 0.25);
      u.uK.value = k < 0.66 ? 0 : (k - 0.66) / 0.34;
      // with live spots and none landed yet, nothing to draw
      mesh.visible = !spots || spots.length > 0;
      if (k < 1) return true;
      mesh.removeFromParent(); geo.dispose(); mesh.material.dispose();
      return false;
    },
  });
}
