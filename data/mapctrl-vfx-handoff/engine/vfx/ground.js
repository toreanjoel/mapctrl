import * as THREE from 'three';
import { NOISE_GLSL } from './shaders.js';

// How an effect touches the world. Effects that light nothing look pasted on; these three
// decals tie them to the ground, and are cheap enough for any floor material:
//   groundLight  – additive pool of the effect's color on the floor (fire, lightning, energy)
//   groundShadow – a soft dark pool under a bright effect: darkening the background leaves
//                  headroom for the glow, so the hit reads brighter without more bloom
//   scorch       – a faint burn / wet / frost mark that stays a moment and fades. Soft-edged and
//                  low-contrast on purpose: it should look like part of the floor, never like a crack.
// Plus vfx.flash() (see VFX.useLights) lights characters with a pooled point light.

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uI, uSeed, uMode, uAge, uGrow;
varying vec2 vUv;
${NOISE_GLSL}
float aaStep(float e, float x) { float w = fwidth(x) * 0.75; return smoothstep(e - w, e + w, x); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  if (uMode > 2.5) {
    // ink splat: a crisp blob thrown along +x (the hit direction), satellite droplets in a
    // cone ahead of it and a few streaks; darker at the heart. Hard edges, flat colour,
    // like spilled ink. Erodes from its thin parts at the end of its life.
    vec2 q = p / max(uGrow, 0.05);
    float n = fbm(q * 2.6 + uSeed);
    float blob = length(q * vec2(0.8, 1.1) + vec2(0.12, 0.0)) - (0.36 + (n - 0.5) * 0.32);
    float m = 1.0 - aaStep(0.0, blob);
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float h1 = hash11(fi * 1.31 + uSeed), h2 = hash11(fi * 3.17 + uSeed * 1.7), h3 = hash11(fi * 7.7 + uSeed);
      vec2 c = vec2(0.15 + h1 * 0.78, (h2 - 0.5) * (0.25 + h1 * 0.9));
      float r = (0.018 + 0.055 * h3) * (1.1 - h1 * 0.6);
      vec2 dq = q - c;
      dq.x *= mix(1.0, 0.45, step(0.75, h3)); // some droplets are flicked streaks
      m = max(m, 1.0 - aaStep(r, length(dq)));
    }
    float er = fbm(q * 5.0 + uSeed * 2.0);
    m *= aaStep(smoothstep(0.55, 1.0, uAge) * 0.95, er * 0.9 + 0.08 + 0.15 * (1.0 - aaStep(-0.08, blob)));
    vec3 col = mix(uColor, uColor * 0.45, 1.0 - aaStep(-0.1, blob));
    gl_FragColor = vec4(col, m * uI);
    #include <colorspace_fragment>
    return;
  }
  float r = length(p);
  float n = fbm(p * 2.2 + uSeed);
  if (uMode < 0.5) {
    // light pool: bright soft core, a long tail, gently broken by noise
    float a = pow(max(0.0, 1.0 - r), 2.2) * (0.8 + 0.4 * n);
    gl_FragColor = vec4(uColor * a * uI, 1.0);
  } else if (uMode < 1.5) {
    float a = (1.0 - smoothstep(0.15, 1.0, r)) * uI;
    gl_FragColor = vec4(uColor, a);
  } else {
    // mark: noisy soft blot that shrinks from its thin edge as it fades; a little hot glow early
    float edge = 0.78 + (n - 0.5) * 0.55 - uAge * 0.25;
    float body = 1.0 - smoothstep(edge - 0.25, edge + 0.05, r);
    float a = body * (0.55 + 0.45 * fbm(p * 5.0 + uSeed * 2.0)) * uI;
    gl_FragColor = vec4(uColor, a);
  }
  #include <colorspace_fragment>
}`;

const GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function decal(vfx, color, p, radius, mode, y) {
  const u = { uColor: { value: new THREE.Color(...color) }, uI: { value: 0 }, uSeed: { value: Math.random() * 20 }, uMode: { value: mode }, uAge: { value: 0 }, uGrow: { value: 1 } };
  const m = new THREE.Mesh(GEO, new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false,
    // pulled toward the camera in depth: a big mark on a far camera z-fights the floor otherwise
    // (half its quad vanishes along the triangle seam, a hard diagonal line)
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    blending: mode === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  if (mode === 3) m.renderOrder = 1;
  m.position.set(p.x, y, p.z);
  m.scale.setScalar(radius * 2);
  m.rotation.y = Math.random() * 6.28;
  m.renderOrder = mode === 0 ? 3 : 2;
  vfx.scene.add(m);
  return { m, u, dispose: () => (m.removeFromParent(), m.material.dispose()) };
}

/** Effect light on the floor: rises fast (attack), holds, dies out. flicker 0..1 for fire. */
export function groundLight(vfx, color, p, { radius = 1.5, intensity = 0.6, attack = 0.03, dur = 0.5, flicker = 0 } = {}) {
  const d = decal(vfx, color, p, radius, 0, 0.012);
  vfx.tween(dur, (k) => {
    const t = k * dur;
    const env = Math.min(1, t / attack) * Math.pow(1 - k, 1.6);
    d.u.uI.value = intensity * env * (1 - flicker * 0.35 * (0.5 + 0.5 * Math.sin(t * 47 + d.u.uSeed.value)));
  }, d.dispose);
}

/** Dark pool under an effect (contrast for the glow). */
export function groundShadow(vfx, p, { radius = 1, intensity = 0.35, dur = 0.6 } = {}) {
  const d = decal(vfx, [0, 0, 0], p, radius, 1, 0.008);
  vfx.tween(dur, (k) => (d.u.uI.value = intensity * Math.min(1, k * 8) * (1 - k)), d.dispose);
}

/** A soft mark left on the floor (scorch, wet patch, frost, slime) that fades away. */
export function scorch(vfx, color, p, { radius = 1, intensity = 0.4, dur = 2.5 } = {}) {
  const d = decal(vfx, color, p, radius, 2, 0.006);
  vfx.tween(dur, (k) => {
    d.u.uAge.value = k;
    d.u.uI.value = intensity * Math.min(1, k * 20) * (1 - k * k);
  }, d.dispose);
}

/**
 * Ink / blood splat thrown along `dir` on the floor: crisp, flat, stays a few seconds then
 * erodes. The main "this hurt" mark in the reference games (Chosen by Odin).
 */
export function inkSplat(vfx, color, p, dir, { radius = 0.9, intensity = 0.95, dur = 5, grow = 0.08 } = {}) {
  const d = decal(vfx, color, p, radius, 3, 0.004 + Math.random() * 0.002);
  d.m.rotation.y = Math.atan2(-dir.z, dir.x);
  d.m.position.addScaledVector(dir.clone().setY(0).normalize(), radius * 0.55);
  d.u.uI.value = intensity;
  vfx.tween(dur, (k) => {
    d.u.uAge.value = k;
    d.u.uGrow.value = 1 - Math.pow(1 - Math.min(1, (k * dur) / grow), 3);
  }, d.dispose);
}

/** Point-light pool for VFX.flash: lights characters and lit floors without new lights per hit. */
export class LightPool {
  constructor(scene, n = 3) {
    this.lights = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight('#ffffff', 0, 6, 1.6);
      l.userData = { t: 0, dur: 1, peak: 0, flicker: 0 };
      scene.add(l);
      this.lights.push(l);
    }
  }
  flash({ pos, color, intensity = 8, dur = 0.35, radius = 5, flicker = 0 }) {
    const l = this.lights.reduce((a, b) => (a.intensity <= b.intensity ? a : b));
    l.position.set(pos.x, (pos.y ?? 0) + 0.6, pos.z);
    l.color.setRGB(...color);
    l.distance = radius;
    Object.assign(l.userData, { t: 0, dur, peak: intensity, flicker });
    l.intensity = intensity;
  }
  update(dt) {
    for (const l of this.lights) {
      const u = l.userData;
      if (l.intensity <= 0) continue;
      u.t += dt;
      const k = Math.min(1, u.t / u.dur);
      l.intensity = k >= 1 ? 0 : u.peak * Math.pow(1 - k, 2) * (1 - u.flicker * 0.4 * Math.random());
    }
  }
}
