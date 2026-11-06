import * as THREE from 'three';

// Shared look uniforms for every cel shader (trail, particles, shells, bolts, crystals).
// One element is active at a time, so the active element's look drives them all.
//   noise  – how far noise pushes the silhouette (raggedness)      noiseScale – size of the noise
//   tongue – height of flame tongues / teeth / splash crowns        curl – how much tongues lean and curl
//   flow   – how fast the noise scrolls                              glow – multiplier on the hot core (bloom)
//   shade  – strength of the lit band on puffs and flames (fake normals)
//   smear  – 0..1 blend toward a solid 2D animation smear with torn sawtooth edges
//   fill   – opacity of the translucent sweep behind every slash (0 = only the element's shape)
//   loose  – 0 rigid … 1 loose: trails and shells wave, arcs wander, particles drift and vary in size
//   soft   – edge softness: 0 hard cel edges, 1 soft painterly edges (sim fire and smoke)
export const STYLE = {
  uNoise: { value: 1 }, uNoiseScale: { value: 1 }, uTongue: { value: 1 }, uCurl: { value: 0.5 },
  uFlow: { value: 1 }, uGlow: { value: 1 }, uShade: { value: 0.6 }, uSoft: { value: 0.4 }, uFill: { value: 0.35 }, uSmear: { value: 0 }, uLoose: { value: 0.5 },
  uSmoke: { value: 0.75 }, // smoke softness, global: 0 cel-cut puffs … 1 smooth soft volumes
};
export const LOOK_DEFAULTS = { noise: 1, noiseScale: 1, tongue: 1, curl: 0.5, flow: 1, glow: 1.4, shade: 0.6, soft: 0.45, fill: 0.35, smear: 0, loose: 0.5 };
export function applyLook(look = {}) {
  const l = { ...LOOK_DEFAULTS, ...look };
  STYLE.uNoise.value = l.noise;
  STYLE.uNoiseScale.value = l.noiseScale;
  STYLE.uTongue.value = l.tongue;
  STYLE.uCurl.value = l.curl;
  STYLE.uFlow.value = l.flow;
  STYLE.uGlow.value = l.glow;
  STYLE.uShade.value = l.shade;
  STYLE.uSoft.value = l.soft;
  STYLE.uFill.value = l.fill;
  STYLE.uSmear.value = l.smear;
  STYLE.uLoose.value = l.loose;
}
/** Global size for hits and specials: >1 for small characters seen from a far camera (more oomph). */
export const FX_SCALE = { value: 1 };

export const STYLE_GLSL = /* glsl */ `uniform float uNoise, uNoiseScale, uTongue, uCurl, uFlow, uGlow, uShade, uSoft, uFill, uSmear, uLoose, uSmoke;
// the one edge function every shader uses: anti-aliased, and softened by the look's uSoft
// (0 = a hard cel edge, 1 = a wide smooth falloff). Nothing in the kit draws a hard line unless uSoft is 0.
float aaStep(float edge, float x) { float w = max(fwidth(x) * 0.75, uSoft * 0.14); return smoothstep(edge - w, edge + w, x); }`;
/** Panel rows for an element's look, under settings key `${base}` (e.g. 'vfx.looks.fire'). */
export const lookPanel = (base) => [
  { key: `${base}.smear`, label: 'Smear (2D anime ribbon, energy/fire/dark)', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: `${base}.fill`, label: 'Sweep fill (see-through fan)', type: 'range', min: 0, max: 0.8, step: 0.02 },
  { key: `${base}.glow`, label: 'Glow (bloom on the core)', type: 'range', min: 0.6, max: 3, step: 0.05 },
  { key: `${base}.tongue`, label: 'Tongues / teeth / crown', type: 'range', min: 0, max: 2.5, step: 0.05 },
  { key: `${base}.curl`, label: 'Curl', type: 'range', min: 0, max: 1.5, step: 0.05 },
  { key: `${base}.noise`, label: 'Noise amount', type: 'range', min: 0, max: 2.5, step: 0.05 },
  { key: `${base}.noiseScale`, label: 'Noise scale', type: 'range', min: 0.4, max: 2.5, step: 0.05 },
  { key: `${base}.flow`, label: 'Flow speed', type: 'range', min: 0, max: 3, step: 0.05 },
  { key: `${base}.shade`, label: 'Shading (lit band)', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: `${base}.soft`, label: 'Edge softness (hard cel ↔ smooth)', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: `${base}.loose`, label: 'Looseness (rigid ↔ wavy)', type: 'range', min: 0, max: 1, step: 0.05 },
];
export { THREE };
