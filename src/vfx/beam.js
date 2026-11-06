import * as THREE from 'three';
import { fx, SPACE } from './space.js';
import { NOISE_GLSL } from './shaders.js';
import { STYLE, STYLE_GLSL } from './style.js';
import { groundLight, scorch } from './ground.js';

// A sustained BEAM between two points (a laser, a breath, a lance of water, a dark ray).
// Built from what makes good game beams (research: Unity/UE beam breakdowns, anime lasers):
//   body    a camera-facing strip with a white-hot gaussian core, the element colour around it
//           and a soft outer glow; its centre line and edges are warped by FLOWING noise that runs
//           from the source to the target, so it never looks like a rigid tube; it pulses.
//   strands two thin strands spiralling round the core, warped by noise, brighter in front
//   ends    ROUND caps: the beam never ends in a square cut; the head is a bright growing front
//   muzzle  a charge orb at the source: grows to ~120%, settles, pulses while firing, dissolves
//   impact  an orb at the target with noise-distorted rings rippling out, sparks both ends,
//           light on the floor and on characters (point light), a light shake while it holds
//   phases  grow (the head races out) → hold (pulse, flow) → dissolve (thins and erodes away
//           from the source with a noisy edge)
// Element looks: energy · fire (flame-licked edges) · lightning (jagged, flickering, re-striking)
// · water (flowing bands, bubbles) · dark (black core, violet rim).

const MODE = { energy: 0, fire: 1, lightning: 2, water: 3, dark: 4, ice: 0, wind: 3, poison: 3, light: 0, sand: 3 };

const VERT = /* glsl */ `
uniform vec3 uA, uB;
uniform float uWq;
varying vec2 vUv;
varying float vLen;
void main() {
  vUv = vec2(position.x, position.y);           // x 0 (source) → 1 (target), y -1 … 1 across
  vec4 a = viewMatrix * vec4(uA, 1.0), b = viewMatrix * vec4(uB, 1.0);
  // stretch the quad a little past both points so the round caps fit inside it
  float L = length(uB - uA);
  vLen = L;
  float ext = uWq / max(L, 1e-3);
  float x = mix(-ext, 1.0 + ext, position.x);
  vUv.x = x;
  vec4 p = mix(a, b, x);
  vec2 d = b.xy - a.xy;
  d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  p.xy += n * position.y * uWq;
  gl_Position = projectionMatrix * p;
}`;

const FRAG = /* glsl */ `
${STYLE_GLSL}
#define PI 3.14159265
uniform float uTime, uHead, uOut, uI, uSeed, uW, uWq, uMode, uPulse;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
varying float vLen;
${NOISE_GLSL}
void main() {
  float u = vUv.x, s = u * vLen;                 // s: metres from the source
  float q = vUv.y * uWq;                         // metres across
  float T = uTime * uFlow;
  // width along the beam: breathing waves travelling to the target, noise, a pulse
  float wob = 1.0 + 0.1 * sin(s * 5.0 - T * 22.0) + 0.2 * (vnoise(vec2(s * 2.2 - T * 9.0, uSeed)) - 0.5) * (0.5 + uLoose)
            + 0.3 * (vnoise(vec2(s * 0.7 - T * 3.5, uSeed + 4.0)) - 0.5) * uLoose;   // slow bulges travelling down it
  float w = uW * wob * (1.0 + uPulse * 0.35) * (1.0 - uOut * 0.7);
  // ROUND caps: distance to the segment [0, head] measured as a capsule, so both ends are domes
  float head = uHead * vLen;
  float sc = clamp(s, 0.0, head);
  // the centre line drifts with flowing noise (lightning: jagged and re-striking)
  float cy = (fbm(vec2(s * 1.3 - T * 5.0, uSeed)) - 0.5) * 0.9 * uW * uLoose;
  if (uMode > 1.5 && uMode < 2.5) {
    float k = floor(uTime * 18.0);
    cy = ((vnoise(vec2(s * 3.0, k + uSeed)) - 0.5) * 1.6 + (vnoise(vec2(s * 9.0, k * 1.3)) - 0.5) * 0.5) * uW;
    cy *= smoothstep(0.0, 0.6, s) * smoothstep(0.0, 0.6, head - s); // pinned at both ends
  }
  vec2 rel = vec2(s - sc, q - cy);
  float d = length(rel) / max(w, 1e-4);          // 0 on the core line → 1 at the beam's edge
  // flowing noise along the beam breaks the edge (it streams from source to target)
  float flow = fbm(vec2(s * 2.4 - T * 13.0, vUv.y * 1.7 + uSeed));
  float edgeN = ((flow - 0.5) * 0.6 + (vnoise(vec2(s * 7.0 - T * 20.0, vUv.y * 3.0 + uSeed)) - 0.5) * 0.3) * uNoise;
  float body = 1.0 - smoothstep(0.62 + edgeN, 1.0 + edgeN, d);
  float core = 1.0 - smoothstep(0.05, 0.42 + 0.08 * sin(uTime * 47.0), d);
  float glow = exp(-d * d * 0.9) * (1.0 - smoothstep(1.2, 2.2, d));
  // strands spiralling round the core: thin, noise-warped, brighter on the near side
  float strand = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    // the winding is irregular: its phase and reach wander with noise, so it reads as energy, not a wire
    float ph = s * 4.2 - T * 16.0 + fi * PI + (vnoise(vec2(s * 0.8 + fi * 5.0, T * 1.3)) - 0.5) * 3.0;
    float amp = w * (1.25 + 0.6 * (vnoise(vec2(s * 1.4 + fi * 3.0, T * 1.7)) - 0.5) * 2.0);
    float sy = sin(ph) * amp + cy + (vnoise(vec2(s * 3.0 + fi * 7.0, T * 2.0)) - 0.5) * w * 0.5;
    float sd = abs(q - sy);
    float near = 0.45 + 0.55 * max(0.0, cos(ph));
    strand = max(strand, (1.0 - smoothstep(0.0, w * 0.16, sd)) * near * smoothstep(0.0, w * 2.0, s) * smoothstep(0.0, w * 2.0, head - s));
  }
  strand *= 1.0 - uOut;
  // streaks rushing along inside the body
  float streak = smoothstep(0.62, 0.9, fbm(vec2(s * 5.0 - T * 26.0, vUv.y * 5.0 + uSeed * 2.0))) * body;
  // the head: a bright front while it grows
  float front = (1.0 - smoothstep(0.0, uW * 1.5, abs(s - head))) * (1.0 - step(0.999, uHead)) * glow;
  // dissolve: eroded from the source toward the target with a noisy front
  float alive = mix(1.0, smoothstep(-0.08, 0.08, (u - uOut * 1.2) + (flow - 0.5) * 0.3), step(0.001, uOut));
  vec3 col; float a;
  if (uMode > 3.5) {
    // dark: a near-black core, the colour only on the rim and the strands
    // the black is licked away at its edges by violet flame-noise, never a clean band
    float lickD = smoothstep(0.45, 0.85, fbm(vec2(s * 3.5 - T * 9.0, q * 6.0 / max(uW, 1e-3) + uSeed)));
    float rimD = clamp(smoothstep(0.25, 0.8, d) + lickD * 0.6, 0.0, 1.0) * body;
    col = mix(uDeep * 0.12, uMain, rimD);
    col = mix(col, uCore, max(strand, front) * 0.9);
    a = max(body * mix(0.95, 0.7, rimD), max(glow * 0.75, strand));
  } else {
    col = mix(uDeep, uMain, smoothstep(0.0, 0.5, body));
    col = mix(col, uCore, max(core, streak * 0.7));
    col = mix(col, vec3(1.0), core * 0.85);
    col = mix(col, uCore, max(strand, front));
    if (uMode > 0.5 && uMode < 1.5) {
      // fire: flame-licked edges, flickering
      float lick = smoothstep(0.55, 0.95, fbm(vec2(s * 4.0 - T * 10.0, q * 9.0 / max(uW, 1e-3) + uSeed)));
      body = max(body, lick * (1.0 - smoothstep(0.9, 1.5, d)));
      col = mix(col, uMain, lick * (1.0 - core));
    } else if (uMode > 2.5) {
      // water: bands flowing along it, bubbles of light
      float bands = smoothstep(0.7, 1.0, sin(s * 9.0 - T * 20.0 + vUv.y * 2.0) * 0.5 + 0.5);
      col = mix(col, uCore, bands * body * 0.5);
    }
    a = max(body * 0.92, max(glow * 0.55, strand));
  }
  a = max(a, front);
  a *= alive * uI;
  { float Lg = dot(col, vec3(0.299, 0.587, 0.114)); col *= 1.0 + (uGlow - 1.0) * smoothstep(0.62, 0.95, Lg); }
  if (a < 0.003) discard;
  // premultiplied light-over: bright, mostly additive, only partly covering what is behind
  gl_FragColor = vec4(col * a, a * (uMode > 3.5 ? 0.85 : 0.55));
  #include <colorspace_fragment>
}`;

// ── the orbs at both ends: a camera-facing glow with a hot core, rays and rippling rings ──
const ORB_VERT = /* glsl */ `
uniform vec3 uP;
uniform float uS;
varying vec2 vUv;
void main() {
  vUv = position.xy * 2.0;
  vec4 c = viewMatrix * vec4(uP, 1.0);
  c.xy += position.xy * 2.0 * uS;
  gl_Position = projectionMatrix * c;
}`;
const ORB_FRAG = /* glsl */ `
${STYLE_GLSL}
uniform float uTime, uI, uSeed, uRings, uDark, uOut;
uniform vec3 uCore, uMain, uDeep;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv;
  float r = length(p), th = atan(p.y, p.x);
  float n = fbm(vec2(th * 2.0 + uSeed, uTime * 3.0));
  float core = 1.0 - smoothstep(0.12, 0.32 + (n - 0.5) * 0.12, r);
  float glow = exp(-r * r * 5.0);
  // rays: a few soft spikes that rotate and flicker
  float rays = pow(max(0.0, cos(th * 4.0 + uTime * 2.0 + uSeed)), 18.0) * (1.0 - smoothstep(0.1, 0.95, r)) * (0.6 + 0.4 * n);
  // rings rippling out (impact): each ring distorted by noise, fading as it grows
  float ring = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = fract(uTime * 3.2 + float(i) * 0.5);
    float rr = 0.25 + k * 0.75 + (fbm(vec2(th * 3.0 + float(i) * 5.0, uTime)) - 0.5) * 0.12;
    ring = max(ring, (1.0 - smoothstep(0.0, 0.05 + k * 0.04, abs(r - rr))) * (1.0 - k) * uRings);
  }
  float a = max(max(core, glow * 0.7), max(rays * 0.8, ring * 0.8));
  a *= (1.0 - smoothstep(0.9, 1.0, r)) * uI * (1.0 - uOut);
  vec3 col = mix(uMain, uCore, max(core, rays));
  col = mix(col, vec3(1.0), core * 0.8);
  float cover = 0.5;
  if (uDark > 0.5) {
    // a black hole: an opaque black heart, a thin hot rim (the light bent round it), a dim halo
    float rim = exp(-pow((r - 0.3 - (n - 0.5) * 0.05) / 0.035, 2.0));
    col = mix(uDeep * 0.05, uMain, smoothstep(0.3, 0.6, r) * 0.7 + ring + rays * 0.5);
    col = mix(col, uCore * 1.6, rim);
    a = max(a, rim);
    cover = 1.0 - smoothstep(0.25, 0.5, r) * 0.6;
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col * a, a * cover);
  #include <colorspace_fragment>
}`;

const GEO = new THREE.PlaneGeometry(1, 2, 48, 1).translate(0.5, 0, 0);
const ORB_GEO = new THREE.PlaneGeometry(1, 1);
const col3 = (pal, k) => (pal.hex ? new THREE.Color(pal.hex[k]) : new THREE.Color(...pal[k]));
const posOf = (x, out) => (x?.isObject3D ? fx(x.getWorldPosition(out)) : typeof x === 'function' ? out.copy(x()) : out.copy(x));
const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();

/** A camera-facing glow orb (hot core, rays, optional rippling rings): drive u.uP / u.uS / u.uTime / u.uOut yourself. */
export function glowOrb(vfx, pal, { rings = 0, dark = false } = {}) { return orb(vfx, pal, { rings, dark }); }
function orb(vfx, pal, { rings = 0, dark = false }) {
  const u = { uP: { value: new THREE.Vector3() }, uS: { value: 0 }, uTime: { value: Math.random() * 5 }, uI: { value: 1 }, uSeed: { value: Math.random() * 10 }, uRings: { value: rings }, uDark: { value: dark ? 1 : 0 }, uOut: { value: 0 },
    uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') }, ...STYLE };
  const m = new THREE.Mesh(ORB_GEO, new THREE.ShaderMaterial({ vertexShader: ORB_VERT, fragmentShader: ORB_FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: false }));
  m.frustumCulled = false;
  m.renderOrder = 34;
  vfx.scene.add(m);
  return { m, u };
}

/**
 * beam(vfx, pal, from, to, { element, width, grow, hold|dur, out, intensity, sparks, floor })
 *   from / to: Vector3, Object3D (tracked live) or () => Vector3
 * → { set(from, to), release(), mesh }. hold Infinity → until release().
 */
export function beam(vfx, pal, from, to, { element = 'energy', width = 0.28, grow = 0.09, hold = null, dur = 0.6, out = 0.28, intensity = 1, sparks = true, floor = true, shake = 0.06 } = {}) {
  const H = hold ?? dur;
  const mode = MODE[element] ?? 0;
  const Wq = width * 2.4;
  const u = {
    uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uWq: { value: Wq }, uW: { value: width },
    uTime: { value: Math.random() * 10 }, uHead: { value: 0 }, uOut: { value: 0 }, uI: { value: intensity }, uSeed: { value: Math.random() * 10 }, uMode: { value: mode }, uPulse: { value: 0 },
    uCore: { value: col3(pal, 'core') }, uMain: { value: col3(pal, 'main') }, uDeep: { value: col3(pal, 'deep') }, ...STYLE,
  };
  const mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 32;
  vfx.scene.add(mesh);
  const muzzle = orb(vfx, pal, { dark: mode === 4 });
  const impact = orb(vfx, pal, { rings: 1, dark: mode === 4 });
  let A = from, B = to;
  posOf(A, u.uA.value); posOf(B, u.uB.value);
  // lights: the source and the impact light characters and the floor while it fires
  vfx.flash?.({ pos: u.uA.value.clone(), color: lightRGB(pal.main), intensity: 8, dur: grow + H * 0.5, radius: 4 });
  vfx.flash?.({ pos: u.uB.value.clone(), color: lightRGB(pal.main), intensity: 14, dur: grow + H + out * 0.5, radius: 5 });
  vfx.distort?.(u.uB.value.clone(), { radius: 1.6, strength: 0.04, dur: 0.3 });
  // particles at both ends
  const hitP = { life: [0.12, 0.28], size: [0.025, 0.045], sizeVar: 0.5, color: [[0, pal.core], [1, pal.main]], drag: 3, gravity: -4, alpha: [[0, 1], [0.7, 1], [1, 0]] };
  const sparksB = sparks ? vfx.emit({ layer: mode === 3 ? 'drop' : 'streak', follow: u.uB.value, rate: 70, duration: Infinity, shape: { type: 'sphere', radius: width * 0.6 }, velocity: { mode: 'radial', speed: [2.5, 6], up: [0.5, 2.5] }, particle: mode === 3 ? { ...hitP, size: [0.05, 0.08], gravity: -9, collide: true } : hitP }) : null;
  const sparksA = sparks ? vfx.emit({ layer: 'streak', follow: u.uA.value, rate: 22, duration: Infinity, shape: { type: 'sphere', radius: width * 0.4 }, velocity: { mode: 'radial', speed: [1, 2.5] }, particle: { ...hitP, life: [0.08, 0.16] } }) : null;
  const smokeB = mode === 1 || mode === 4 ? vfx.emit({ layer: 'puff', follow: u.uB.value, rate: 10, duration: Infinity, shape: { type: 'sphere', radius: width }, velocity: { mode: 'none', up: [0.5, 1.2] }, particle: { life: [0.5, 0.8], size: [0.25, 0.4], rotVel: [-0.8, 0.8], color: mode === 4 ? pal.deep.map((x) => x * 0.3) : [0.08, 0.06, 0.05], tones: [pal.main], sizeCurve: [[0, 0.5], [1, 1.3]], alpha: [[0, 0], [0.2, 0.7], [1, 0]], rise: 0.5 } }) : null;
  let t = 0, leaving = -1, nextLight = 0;
  const h = {
    mesh,
    set(f, tt) { if (f) A = f; if (tt) B = tt; },
    release() { if (leaving < 0) { leaving = 0; sparksA?.stop(); sparksB?.stop(); smokeB?.stop(); } },
  };
  vfx.add({
    update(dt) {
      t += dt;
      posOf(A, u.uA.value); posOf(B, u.uB.value);
      u.uTime.value += dt;
      const L = Math.max(1e-3, _d.subVectors(u.uB.value, u.uA.value).length());
      // grow: the head races out (ease out), the muzzle swells past full and settles
      const g = Math.min(1, t / Math.max(grow, 1e-3));
      u.uHead.value = 1 - Math.pow(1 - g, 3);
      const pulse = 0.5 + 0.5 * Math.sin(t * 26);
      u.uPulse.value = (1 - g) * 0.6 + pulse * 0.12;
      const mz = t < grow ? (t / grow) * 1.2 : 1.2 - 0.2 * Math.min(1, (t - grow) / 0.08);
      muzzle.u.uP.value.copy(u.uA.value);
      muzzle.u.uS.value = width * 1.5 * mz * (1 + pulse * 0.08) * (leaving >= 0 ? Math.max(0, 1 - leaving / out) : 1);
      impact.u.uP.value.copy(u.uB.value);
      impact.u.uS.value = width * 2.3 * u.uHead.value * (g >= 1 ? 1 : 0.4) * (1 + pulse * 0.1);
      muzzle.u.uTime.value = impact.u.uTime.value = u.uTime.value;
      // the floor under the impact: lit while it fires, a mark when it ends
      if (floor && g >= 1 && leaving < 0 && t >= nextLight && u.uB.value.y < 2.2) {
        nextLight = t + 0.2;
        groundLight(vfx, pal.main, u.uB.value.clone().setY(0), { radius: 1.1 + width * 2, intensity: 0.35, attack: 0.05, dur: 0.4, flicker: 0.4 });
      }
      if (g >= 1 && leaving < 0 && shake > 0) vfx.shake?.(shake * dt * 8);
      if (Number.isFinite(H) && t > grow + H && leaving < 0) h.release();
      if (leaving >= 0) {
        leaving += dt;
        const k = Math.min(1, leaving / out);
        u.uOut.value = k;
        impact.u.uOut.value = k;
        muzzle.u.uOut.value = k;
        if (k >= 1) {
          if (floor && u.uB.value.y < 2.2 && mode === 1) scorch(vfx, [0.05, 0.035, 0.03], u.uB.value.clone().setY(0), { radius: 0.9, intensity: 0.4, dur: 2.5 });
          for (const o of [mesh, muzzle.m, impact.m]) { o.removeFromParent(); o.material.dispose(); }
          return false;
        }
      }
      return L > 0;
    },
  });
  return h;
}
