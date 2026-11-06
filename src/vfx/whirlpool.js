// whirlpool.js: a whirlpool on the floor — the water special's body. A disc of water shaped as a shallow bowl (a low
// dark eye rising gently toward the edge), turning faster the nearer the
// middle it is, so its foam winds into spiral streaks that run in toward the eye. Shaded as water: deep and dark in
// the middle, lighter toward the rim, a broken ring of white water round the edge, glints off the ripples.
//
//   const w = whirlpool(pal);  scene.add(w.mesh);  w.mesh.position.copy(p);
//   w.set(radius, height);   metres across (the disc's radius) and how high the lip stands
//   w.u.uTime.value = t   seconds since it opened (local, so the winding stays bounded)
//   w.u.uSpin.value       how fast it turns;  w.u.uOut.value = 0..1  coming apart;  w.u.uI.value  strength
import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';

// The turning: the angle a point has been carried round by time t. Faster near the middle (a real vortex), but
// bounded so the spiral tightens as it spins up instead of winding into noise.
const SWIRL_GLSL = /* glsl */ `
uniform float uTime, uSpin, uTwist, uSeed;
float swirlAngle(float r) { return uTwist * log(r + 0.04) - uTime * uSpin * (0.6 + 0.6 / (r + 0.3)); }
`;

const VERT = /* glsl */ `
uniform float uH;
${SWIRL_GLSL}
varying vec2 vXZ; varying vec3 vP;
void main() {
  vec2 xz = position.xy;
  float r = length(xz), th = atan(xz.y, xz.x);
  vXZ = xz;
  float bowl = pow(smoothstep(0.0, 0.85, r), 0.7);
  float edge = 1.0 - smoothstep(0.9, 1.0, r);
  // ripples riding the spiral, so the surface itself turns, not only its colour
  float ripple = 0.5 + 0.5 * sin((th + swirlAngle(r)) * 5.0);
  // no raised lip: a lip standing round the rim reads as a ring of rubber, so it only rises gently to the edge
  float y = uH * ((0.1 + 0.9 * bowl) + 0.15 * ripple * bowl) * edge;
  vec4 mv = modelViewMatrix * vec4(xz.x, max(y, 0.012), xz.y, 1.0);
  vP = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uI, uOut;
uniform vec3 uCore, uMain, uDeep;
${SWIRL_GLSL}
varying vec2 vXZ; varying vec3 vP;
${NOISE_GLSL}
void main() {
  float r = length(vXZ), th = atan(vXZ.y, vXZ.x);
  float ang = swirlAngle(r), c = cos(ang), s = sin(ang);
  // the disc carried round by the turning: noise sampled here is dragged into spirals, with no seam round the back
  vec2 q = mat2(c, -s, s, c) * vXZ;
  float n = fbm(q * 3.0 + uSeed), n2 = fbm(q * 7.0 + uSeed * 2.0 + 3.7);
  float a = th + ang;

  // foam: thin spiral streaks (two arm counts) torn into pieces by the noise, none in the eye, plus a broken ring of
  // white water churning round the rim
  float s1 = 0.5 + 0.5 * sin(a * 4.0 + n * 3.0), s2 = 0.5 + 0.5 * sin(a * 9.0 + n2 * 4.0 + 1.3);
  float streak = aaStep(0.88, s1) * smoothstep(0.4, 0.7, n) * 0.85 + aaStep(0.93, s2) * smoothstep(0.45, 0.75, n2) * 0.6;
  streak *= smoothstep(0.1, 0.32, r);
  float rimFoam = smoothstep(0.74, 0.88, r) * (1.0 - smoothstep(0.9, 0.98, r)) * smoothstep(0.55, 0.7, n2) * 0.7;
  float foam = clamp(max(streak, rimFoam), 0.0, 1.0);

  // colour: deep toward the middle, lighter in a band before the rim, dark lanes between the arms (the swirl)
  // the water is a thin tint over the floor, not a coloured body: a muted, greyed version of the card's colour,
  // darkening toward the eye where it is deep
  float depth = 1.0 - smoothstep(0.05, 0.9, r);
  vec3 grey = vec3(dot(uMain, vec3(0.299, 0.587, 0.114)));
  vec3 tint = mix(grey, uMain, 0.55);
  vec3 col = mix(tint, mix(uDeep, vec3(0.0), 0.6), pow(depth, 1.2));
  col *= mix(0.85, 1.05, s1);
  // the eye: a dark hole the water drains into, its edge wobbling
  col = mix(col, uDeep * 0.12, 1.0 - smoothstep(0.03, 0.13 + 0.05 * (n - 0.5), r));

  // light off the bent surface (its own normal from the bowl and the ripples): two soft steps and sharp glints
  vec3 N = normalize(cross(dFdx(vP), dFdy(vP)));
  vec3 V = normalize(-vP);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(vec3(0.2, 0.9, 0.35));
  float lit = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  col *= mix(0.75, 1.12, aaStep(0.5, lit) * 0.6 + lit * 0.4);
  float spec = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 60.0) * smoothstep(0.2, 0.5, r);
  col += vec3(1.0) * aaStep(0.4, spec) * 0.45 * (0.5 + 0.5 * n2);
  col = mix(col, mix(uCore, vec3(1.0), 0.7) * mix(0.85, 1.0, lit), foam * 0.85);

  // the edge: ragged, never a clean circle; coming apart (uOut) eats it from the rim in and from the thin places
  float alpha = 1.0 - smoothstep(0.6 + 0.2 * (n - 0.5), 1.0, r);
  alpha *= smoothstep(uOut * 1.1, uOut * 1.1 + 0.12, n * 0.6 + (1.0 - r) * 0.5);
  // see-through: the body barely there out toward the rim, denser only in the deep middle and the dark lanes;
  // the foam streaks and glints carry the shape
  float body = mix(0.12, 0.6, pow(depth, 1.5)) * mix(1.2, 0.8, s1) + aaStep(0.4, spec) * 0.3;
  alpha *= max(body, foam * 0.85) * uI;
  if (alpha < 0.01) discard;
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

const GEO = new THREE.RingGeometry(0.0, 1, 128, 40);

/** The whirlpool's mesh, uniforms and sizing. Colour from the card's palette. */
export function whirlpool(pal) {
  const u = {
    ...STYLE,
    uTime: { value: 0 }, uSpin: { value: 0 }, uTwist: { value: 2.4 }, uSeed: { value: Math.random() * 30 }, uH: { value: 0.3 }, uI: { value: 1 }, uOut: { value: 0 },
    uCore: { value: new THREE.Color(pal.hex.core) }, uMain: { value: new THREE.Color(pal.hex.main) }, uDeep: { value: new THREE.Color(pal.hex.deep) },
  };
  const mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 18;
  mesh.frustumCulled = false;
  return {
    mesh, u,
    set(radius, height) { mesh.scale.set(radius, 1, radius); u.uH.value = height; },
    dispose() { mesh.removeFromParent(); mesh.material.dispose(); },
  };
}
