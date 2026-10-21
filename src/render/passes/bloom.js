// Bloom, at half size: the bright cores of the frame are thresholded, blurred on a spiral of taps and
// written into the half-size buffer. The chain adds that halo back over the full-size image at the end,
// so the only thing this pass ever draws is the light that spilled off the bright parts. One draw, and
// skipped whole while the strength is zero.
//
// Units matter here, and getting them wrong once made this pass draw nothing at all. The frame inside
// the chain is LINEAR light, but a threshold read off a panel is a DISPLAY brightness: the room's
// brightest large surface sits at 0.065 linear, which displays as 0.28. A 0.6 threshold compared
// against linear values was four times above anything in the room, so nothing ever spilled. The
// threshold is converted to linear before it reaches the shader, and the radius is a share of the
// frame height rather than a pixel count, so the halo keeps its shape at any window size.

import * as THREE from 'three';
import { CFG } from '../../config.js';

// Taps per pixel on a golden-angle spiral, weighted towards the centre. Sixteen covers a halo three
// percent of the frame wide without ringing, and stays cheap enough to run every frame at half size.
export const BLOOM_TAPS = 16;

// The bright mask is a soft step, not a hard cut: a threshold with no knee puts a visible edge on every
// highlight it crosses. In LINEAR light, so it is added to the already-converted threshold.
export const BLOOM_KNEE = 0.08;

// The radius is a percentage of the half-size buffer's height: 3 draws a halo about 32 pixels across on
// a 1080-high frame, 8 about 86. A pixel count would shrink to nothing on a small window.
export const BLOOM_MAX_RADIUS = 8;

export const bloomVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const bloomFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 texel;
  uniform float halfHeight;
  uniform float threshold;
  uniform float radius;
  uniform float strength;
  varying vec2 vUv;

  float bloomLuma(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec3 sum = vec3(0.0);
    float total = 0.0;
    // Golden angle: consecutive taps never line up, so a dozen of them cover a disc evenly.
    for (int i = 0; i < ${BLOOM_TAPS}; i++) {
      float index = float(i) + 0.5;
      float t = index / ${BLOOM_TAPS.toFixed(1)};
      float angle = index * 2.39996323;
      // The reach is a share of the buffer height, so the halo keeps its shape on any window.
      float reach = sqrt(t) * radius * 0.01 * halfHeight;
      vec2 offset = vec2(cos(angle), sin(angle)) * reach * texel;
      // The source is full size and the target half, so a bilinear fetch at a half-texel step does the
      // downsample on the way in and the loop never needs its own mip chain.
      vec3 sample0 = texture2D(tColor, vUv + offset).rgb;
      float weight = 1.0 - 0.75 * t;
      float bright = smoothstep(threshold, threshold + ${BLOOM_KNEE.toFixed(3)}, bloomLuma(sample0));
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
  const uniforms = {
    tColor: { value: null },
    texel: { value: new THREE.Vector2(1, 1) },
    halfHeight: { value: 1 },
    threshold: { value: 0 },
    radius: { value: 0 },
    strength: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: bloomVertex,
    fragmentShader: bloomFragment,
    depthTest: false,
    depthWrite: false,
  });

  // It reads the full-size colour and writes the half-size buffer, which the chain allocates.
  function bind({ color, sizes }) {
    uniforms.tColor.value = color;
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
    uniforms.strength.value = bloomStrength(bloom.strength);
  }

  function enabled() {
    return bloomStrength(CFG.post?.bloom?.strength) > 0;
  }

  return { name: 'bloom', material, uniforms, bind, update, enabled };
}
