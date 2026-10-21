// Tilt-shift depth of field: a horizontal band across the middle of the frame stays sharp and the top
// and the bottom blur, so the isometric fighting plane keeps its edges while the floor near the camera
// and the far wall soften. It is a band, not a camera focus: nothing here tracks a distance, and depth
// is not read at all. The blur taps run on the half-size grid for the price of a half-size blur, but
// the pass writes the full frame, so the sharp band is never upscaled.

import * as THREE from 'three';
import { CFG } from '../../config.js';

// Taps per pixel on a golden-angle spiral, so a dozen cover the disc without banding into rings.
export const DOF_TAPS = 12;

// Blur 1 reaches this many half-size texels, which is twice as many pixels of the frame: wide enough to
// read as defocus and short enough not to smear the room into soup.
export const DOF_MAX_BLUR = 12;

// The band's edge fades over this much of the frame height, in uv. A hard edge looks like a cut.
export const DOF_FEATHER = 0.06;

export const dofVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const dofFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 texel;
  uniform float band;
  uniform float centre;
  uniform float blur;
  varying vec2 vUv;

  // 0 inside the sharp band, 1 out where the frame is fully blurred, faded between the two.
  float dofMask(float y) {
    // Not "half": that is a reserved word in GLSL ES and would not compile.
    float halfBand = band * 0.5;
    float outside = abs(y - centre) - halfBand;
    return smoothstep(0.0, ${DOF_FEATHER.toFixed(2)}, outside);
  }

  void main() {
    vec3 sharp = texture2D(tColor, vUv).rgb;
    float amount = dofMask(vUv.y);
    // Inside the band there is nothing to do, and no taps are spent on pixels that stay sharp.
    if (amount <= 0.001) {
      gl_FragColor = vec4(sharp, 1.0);
      return;
    }
    vec3 sum = sharp;
    float total = 1.0;
    for (int i = 0; i < ${DOF_TAPS}; i++) {
      float index = float(i);
      float t = (index + 0.5) / ${DOF_TAPS.toFixed(1)};
      float angle = index * 2.39996323;
      float reach = sqrt(t) * blur * ${DOF_MAX_BLUR.toFixed(1)};
      vec2 offset = vec2(cos(angle), sin(angle)) * reach * texel;
      sum += texture2D(tColor, vUv + offset).rgb;
      total += 1.0;
    }
    gl_FragColor = vec4(mix(sharp, sum / total, amount), 1.0);
  }
`;

// Height of the sharp band as a fraction of the frame, 0 (a line) to 1 (the whole height).
export function dofBand(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

// Where the band sits, 0 at the bottom of the frame and 1 at the top.
export function dofCentre(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(1, number);
}

// 0 is a pass that does nothing at all, and the chain drops it from the order.
export function dofBlur(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(1, number);
}

// The shader's mask in JavaScript: 0 inside the band, 1 above and below it, feathered at the edge.
export function dofBandMask(y, centre, band) {
  const half = dofBand(band) * 0.5;
  const outside = Math.abs(y - dofCentre(centre)) - half;
  return dofSmoothstep(0, DOF_FEATHER, outside);
}

// A band tall enough and placed so that nothing is left blurred: the pass has no work, so it skips.
export function dofCoversFrame(centre, band) {
  const half = dofBand(band) * 0.5;
  const middle = dofCentre(centre);
  return middle - half <= 0 && middle + half >= 1;
}

export function dofSmoothstep(edge0, edge1, value) {
  if (edge1 <= edge0) return value < edge0 ? 0 : 1;
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createDofPass() {
  const uniforms = {
    tColor: { value: null },
    texel: { value: new THREE.Vector2(1, 1) },
    band: { value: 0 },
    centre: { value: 0.5 },
    blur: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: dofVertex,
    fragmentShader: dofFragment,
    depthTest: false,
    depthWrite: false,
  });

  // It reads and writes the full frame: the taps are spaced on the half-size grid, but the pixels the
  // sharp band covers never leave full resolution.
  function bind({ color, sizes }) {
    uniforms.tColor.value = color;
    if (sizes) uniforms.texel.value.set(1 / Math.max(1, sizes.halfWidth), 1 / Math.max(1, sizes.halfHeight));
  }

  // Read the live values every frame; the pass never writes CFG.
  function update() {
    const dof = CFG.post?.dof ?? {};
    uniforms.band.value = dofBand(dof.band);
    uniforms.centre.value = dofCentre(dof.centre);
    uniforms.blur.value = dofBlur(dof.blur);
  }

  function enabled() {
    const dof = CFG.post?.dof ?? {};
    return dofBlur(dof.blur) > 0 && !dofCoversFrame(dof.centre, dof.band);
  }

  return { name: 'dof', material, uniforms, bind, update, enabled };
}
