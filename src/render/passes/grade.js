// The grade: the last pass, and the only one that reaches the canvas. It finishes the frame in the
// order light behaves — the bloom halo is added and exposure and white balance multiply while the
// values are still linear, then the sRGB encode makes them display numbers, and only then do contrast,
// saturation, vignette and grain run, because those four are display quantities: a contrast of 1.5
// pivots around mid-grey on screen, not around 0.18 in linear light.

import * as THREE from 'three';
import { CFG, LOOK_RANGES } from '../../config.js';

export const gradeVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Display brightness this contrast pivots around, and the inner radius where the vignette starts.
export const GRADE_PIVOT = 0.5;
export const GRADE_VIGNETTE_INNER = 0.45;

// Channel gains at full white balance, so temperature 1 is +18% red and -18% blue, tint 1 pushes
// green down and magenta up. Small numbers on purpose: the frame is linear, where a 1.18 multiplier
// is already a large colour shift.
export const GRADE_TEMPERATURE_GAIN = 0.18;
export const GRADE_TINT_GAIN = 0.12;

export const gradeFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tBloom;
  uniform float bloomAmount;
  uniform float exposure;
  uniform float contrast;
  uniform float saturation;
  uniform vec2 whiteBalance;
  uniform float vignette;
  uniform float grain;
  uniform float time;
  varying vec2 vUv;

  // The canvas is sRGB and a render target is not, so the last pass does the transfer a direct
  // renderer.render gets. Without it the whole frame reads dark.
  vec3 gradeSRGB(vec3 value) {
    return mix(
      pow(value, vec3(0.4166666667)) * 1.055 - 0.055,
      value * 12.92,
      vec3(lessThanEqual(value, vec3(0.0031308)))
    );
  }

  float gradeNoise(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    // Linear light: the halo joins the frame, then exposure and white balance scale it.
    vec3 linear = max(texture2D(tColor, vUv).rgb, vec3(0.0));
    if (bloomAmount > 0.0) {
      linear += max(texture2D(tBloom, vUv).rgb, vec3(0.0)) * bloomAmount;
    }
    linear *= exp2(exposure);
    linear *= vec3(
      1.0 + whiteBalance.x * ${GRADE_TEMPERATURE_GAIN.toFixed(2)} + whiteBalance.y * ${(GRADE_TINT_GAIN * 0.5).toFixed(2)},
      1.0 - whiteBalance.y * ${GRADE_TINT_GAIN.toFixed(2)},
      1.0 - whiteBalance.x * ${GRADE_TEMPERATURE_GAIN.toFixed(2)} + whiteBalance.y * ${(GRADE_TINT_GAIN * 0.5).toFixed(2)}
    );

    // Display light from here: these four are what the eye judges on screen.
    vec3 display = gradeSRGB(max(linear, vec3(0.0)));
    display = (display - vec3(${GRADE_PIVOT.toFixed(2)})) * contrast + vec3(${GRADE_PIVOT.toFixed(2)});
    float luma = dot(display, vec3(0.2126, 0.7152, 0.0722));
    display = mix(vec3(luma), display, saturation);

    vec2 fromCentre = (vUv - 0.5) * 2.0;
    float radius = length(fromCentre) * 0.70710678;
    display *= 1.0 - vignette * smoothstep(${GRADE_VIGNETTE_INNER.toFixed(2)}, 1.0, radius);

    // Grain moves with the clock: a still pattern reads as dirt on the lens rather than as film.
    float noise = gradeNoise(gl_FragCoord.xy + vec2(time * 97.0, time * 57.0));
    display += (noise - 0.5) * grain;

    gl_FragColor = vec4(clamp(display, 0.0, 1.0), 1.0);
  }
`;

function gradeRange(name) {
  const range = LOOK_RANGES?.post?.grade?.[name];
  if (Array.isArray(range) && range.length >= 2) return [Number(range[0]), Number(range[1])];
  return [0, 1];
}

// One place that clamps, so a preset, a stale save or a dragged slider can never hand the shader a
// value outside the range its control moves within.
export function gradeValue(name, value) {
  const [min, max] = gradeRange(name);
  const number = Number(value);
  // A value that is not a number falls back to neutral (1 for contrast and saturation, 0 for the
  // rest and for exposure), never to a range edge.
  if (!Number.isFinite(number)) return Math.min(max, Math.max(min, name === 'contrast' || name === 'saturation' ? 1 : 0));
  return Math.min(max, Math.max(min, number));
}

export const gradeExposure = (value) => gradeValue('exposure', value);
export const gradeContrast = (value) => gradeValue('contrast', value);
export const gradeSaturation = (value) => gradeValue('saturation', value);
export const gradeTemperature = (value) => gradeValue('temperature', value);
export const gradeTint = (value) => gradeValue('tint', value);
export const gradeVignette = (value) => gradeValue('vignette', value);
export const gradeGrain = (value) => gradeValue('grain', value);

// Exposure is in stops, so the multiplier is a power of two and 0 is exactly neutral.
export function gradeExposureGain(exposure) {
  return 2 ** gradeExposure(exposure);
}

// The shader's channel gains in JavaScript, for the checks to measure against a real surface.
export function gradeChannelGains(temperature, tint) {
  const t = gradeTemperature(temperature);
  const m = gradeTint(tint);
  return [
    1 + t * GRADE_TEMPERATURE_GAIN + m * GRADE_TINT_GAIN * 0.5,
    1 - m * GRADE_TINT_GAIN,
    1 - t * GRADE_TEMPERATURE_GAIN + m * GRADE_TINT_GAIN * 0.5,
  ];
}

// Contrast pivots around mid-grey in display space.
export function gradeContrastCurve(display, contrast) {
  const pivot = GRADE_PIVOT;
  return (display - pivot) * gradeContrast(contrast) + pivot;
}

// Display-space luminance, as the shader weights it.
export function gradeLuma(color) {
  return color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
}

export function gradeSaturationCurve(color, saturation) {
  const luma = gradeLuma(color);
  const amount = gradeSaturation(saturation);
  return color.map((channel) => luma + (channel - luma) * amount);
}

// 1 at the centre, 1 - vignette at the corners, faded in between.
export function gradeVignetteFactor(u, v, vignette) {
  const dx = (u - 0.5) * 2;
  const dy = (v - 0.5) * 2;
  const radius = Math.sqrt(dx * dx + dy * dy) * 0.70710678;
  return 1 - gradeVignette(vignette) * gradeSmoothstep(GRADE_VIGNETTE_INNER, 1, radius);
}

export function gradeSmoothstep(edge0, edge1, value) {
  if (edge1 <= edge0) return value < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export const GRADE_SRGB_THRESHOLD = 0.0031308;

export function gradeSRGBToDisplay(value) {
  const v = Math.max(0, Number(value) || 0);
  return v <= GRADE_SRGB_THRESHOLD ? v * 12.92 : v ** (1 / 2.4) * 1.055 - 0.055;
}

export function createGradePass() {
  const uniforms = {
    tColor: { value: null },
    tBloom: { value: null },
    bloomAmount: { value: 0 },
    exposure: { value: 0 },
    contrast: { value: 1 },
    saturation: { value: 1 },
    whiteBalance: { value: new THREE.Vector2(0, 0) },
    vignette: { value: 0 },
    grain: { value: 0 },
    time: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: gradeVertex,
    fragmentShader: gradeFragment,
    depthTest: false,
    depthWrite: false,
  });

  // It reads the frame and the bloom halo, and writes the canvas: no target of its own.
  function bind({ color, bloom: halo }) {
    uniforms.tColor.value = color;
    uniforms.tBloom.value = halo ?? null;
    uniforms.bloomAmount.value = halo ? 1 : 0;
  }

  // Read the live values every frame and clamp them here, so the shader never sees a value its
  // control cannot reach. The pass never writes CFG.
  function update(camera, time) {
    const grade = CFG.post?.grade ?? {};
    uniforms.exposure.value = gradeExposure(grade.exposure);
    uniforms.contrast.value = gradeContrast(grade.contrast);
    uniforms.saturation.value = gradeSaturation(grade.saturation);
    uniforms.whiteBalance.value.set(gradeTemperature(grade.temperature), gradeTint(grade.tint));
    uniforms.vignette.value = gradeVignette(grade.vignette);
    uniforms.grain.value = gradeGrain(grade.grain);
    uniforms.time.value = Number.isFinite(time) ? time : 0;
  }

  // The grade is never skipped: it owns the sRGB encode and the bloom add, so even a neutral grade is
  // the pass that draws the frame.
  function enabled() {
    return true;
  }

  return { name: 'grade', material, uniforms, bind, update, enabled };
}
