// Bloom, at half size: the bright cores of the frame are thresholded, blurred and written into a
// half-size buffer. The chain adds that halo back over the full-size image at the end, so the only
// thing this pass ever draws is the light that spilled off the bright parts. Two draws — one axis
// each — and skipped whole while the strength is zero.
//
// Units matter here, and getting them wrong once made this pass draw nothing at all. The frame inside
// the chain is LINEAR light, but a threshold read off a panel is a DISPLAY brightness: the room's
// brightest large surface sits at 0.065 linear, which displays as 0.28. A 0.6 threshold compared
// against linear values was four times above anything in the room, so nothing ever spilled. The
// threshold is converted to linear before it reaches the shader, and the radius is a share of the
// frame height rather than a pixel count, so the halo keeps its shape at any window size.

import * as THREE from 'three';
import { CFG } from '../../config.js';

// SPACING, not tap count, is what makes a halo or a scatter of copies.
//
// An earlier version walked 16, then 21 taps spread across the whole radius. Every tap that landed on
// a bright object contributed the object's own colour at that tap's position, and neighbouring taps sat
// 0.4 of the radius apart — 12 to 17 frame pixels at the default reach. A dummy therefore wore a ring
// of small copies of itself, and lowering the radius helped only because it pulled the copies together.
// A blur needs its taps close together and its coverage wide, so this walks BLOOM_SIDE taps each way at
// 1/BLOOM_SIDE of the radius and takes the other axis in a second draw.
export const BLOOM_SIDE = 16;

// Taps per draw, one row of the separable kernel: BLOOM_SIDE each side of the centre, plus it.
export const BLOOM_TAPS = BLOOM_SIDE * 2 + 1;

// Gaussian falloff on radius squared, so the rim of the halo is faint and its edge has no facet.
export const BLOOM_FALLOFF = 2.2;

// The kernel in JavaScript, so a check can assert the shader has not drifted from it.
export function bloomKernel() {
  const taps = [];
  for (let i = -BLOOM_SIDE; i <= BLOOM_SIDE; i++) {
    const offset = i / BLOOM_SIDE;
    taps.push({ offset, weight: Math.exp(-BLOOM_FALLOFF * offset * offset) });
  }
  return taps;
}

// The bright mask is a soft step, not a hard cut: a threshold with no knee puts a visible edge on every
// highlight it crosses. In LINEAR light, so it is added to the already-converted threshold.
export const BLOOM_KNEE = 0.08;

// The radius is a percentage of the half-size buffer's height: 3 draws a halo about 32 pixels across on
// a 1080-high frame, 6 about 64. A pixel count would shrink to nothing on a small window. Above six the
// taps start to show as faint scallops on the halo's rim — measured with .nullrouter/tools/halo-profile.mjs:
// at 8 the profile bends by 4.9 display levels, at 6 by 0.3 — so six is where the slider stops.
export const BLOOM_MAX_RADIUS = 6;

export const bloomVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// One axis per draw. The horizontal draw thresholds as it samples; the vertical draw blurs what the
// first one already thresholded, so the band is cut once and never squared.
export const bloomFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 texel;
  uniform vec2 direction;
  uniform float halfHeight;
  uniform float threshold;
  uniform float radius;
  uniform float strength;
  uniform float cut;
  varying vec2 vUv;

  float bloomLuma(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec3 sum = vec3(0.0);
    float total = 0.0;
    // The reach is a share of the buffer height, so the halo keeps its shape on any window.
    float reach = radius * 0.01 * halfHeight;
    // Taps a sixteenth of the reach apart, out to the full radius: neighbouring samples overlap
    // heavily, so an object blurs instead of being copied out to each tap's position.
    for (int i = -${BLOOM_SIDE}; i <= ${BLOOM_SIDE}; i++) {
      float offset = float(i) / ${BLOOM_SIDE.toFixed(1)};
      vec3 sample0 = texture2D(tColor, vUv + direction * offset * reach * texel).rgb;
      float weight = exp(-${BLOOM_FALLOFF.toFixed(2)} * offset * offset);
      float bright = mix(1.0, smoothstep(threshold, threshold + ${BLOOM_KNEE.toFixed(3)}, bloomLuma(sample0)), cut);
      sum += sample0 * bright * weight;
      total += weight;
    }
    gl_FragColor = vec4(sum / max(total, 0.0001) * strength, 1.0);
  }
`;

// Strength 0 is the pass turning itself off, not a dim halo: the chain drops it from the order whole.
export function bloomStrength(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

// Display brightness as the panel shows it. The shader wants it in linear light.
export function bloomThreshold(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(2, Math.max(0, number));
}

// The sRGB transfer, in JavaScript, so a check can compare a threshold with a measured surface.
export function bloomSRGBToLinear(value) {
  const v = Math.max(0, value);
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function bloomThresholdLinear(value) {
  return bloomSRGBToLinear(bloomThreshold(value));
}

// Percent of the half-size height, so 1 is one percent of the buffer's height.
export function bloomRadius(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(BLOOM_MAX_RADIUS, number);
}

// How far the outermost tap reaches, in half-size texels, at a given buffer height.
export function bloomReach(radius, halfHeight) {
  return bloomRadius(radius) * 0.01 * Math.max(1, Number(halfHeight) || 1);
}

// How far apart two neighbouring taps land, in FRAME pixels. A gap much over three pixels is a copy of
// the object per tap rather than a blur, so this is the number that decides whether a halo reads clean.
export function bloomTapGap(radius, halfHeight) {
  return (bloomReach(radius, halfHeight) / BLOOM_SIDE) * 2;
}

// The shader's soft step, in JavaScript: how much of a linear colour spills at a display threshold.
export function bloomBrightness(color, threshold) {
  const luma = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  const edge = bloomThresholdLinear(threshold);
  return bloomSmoothstep(edge, edge + BLOOM_KNEE, luma);
}

// What a uniform patch of that colour adds to one tap: its own linear value, scaled by spill and strength.
export function bloomSpill(color, threshold, strength) {
  const amount = bloomBrightness(color, threshold) * bloomStrength(strength);
  return color.map((channel) => Math.max(0, channel) * amount);
}

export function bloomSmoothstep(edge0, edge1, value) {
  if (edge1 <= edge0) return value < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createBloomPass() {
  // One set of uniforms shared by both draws: only the axis, the threshold cut and the strength
  // differ between them, so the two materials cannot drift apart.
  const uniforms = {
    tColor: { value: null },
    texel: { value: new THREE.Vector2(1, 1) },
    direction: { value: new THREE.Vector2(1, 0) },
    halfHeight: { value: 1 },
    threshold: { value: 0 },
    radius: { value: 0 },
    strength: { value: 0 },
    cut: { value: 1 },
  };

  function materialFor() {
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: bloomVertex,
      fragmentShader: bloomFragment,
      depthTest: false,
      depthWrite: false,
    });
  }

  const horizontal = materialFor();
  const vertical = materialFor();

  // The first draw reads the full-size colour and fills the half-size buffer; the second reads that
  // buffer and fills the other half-size one, so neither draw reads the target it writes.
  function bind({ color, sizes, stage }) {
    uniforms.tColor.value = color;
    uniforms.direction.value.set(stage === 0 ? 1 : 0, stage === 0 ? 0 : 1);
    // The band is cut on the way in, not on the way out: cutting after the blur would shrink the halo.
    uniforms.cut.value = stage === 0 ? 1 : 0;
    if (sizes) {
      uniforms.texel.value.set(1 / Math.max(1, sizes.halfWidth), 1 / Math.max(1, sizes.halfHeight));
      uniforms.halfHeight.value = Math.max(1, sizes.halfHeight);
    }
  }

  // Read the live values every frame; the pass never writes CFG.
  function update() {
    const bloom = CFG.post?.bloom ?? {};
    uniforms.threshold.value = bloomThresholdLinear(bloom.threshold);
    uniforms.radius.value = bloomRadius(bloom.radius);
    // Strength is set per draw, in prepare: both draws scaling it would square it.
    uniforms.strength.value = 0;
  }

  function prepare(stage) {
    uniforms.strength.value = stage === 1 ? bloomStrength(CFG.post?.bloom?.strength) : 1;
  }

  function enabled() {
    return bloomStrength(CFG.post?.bloom?.strength) > 0;
  }

  return { name: 'bloom', stages: [horizontal, vertical], uniforms, bind, update, prepare, enabled };
}
