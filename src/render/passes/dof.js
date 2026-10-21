// Tilt-shift depth of field: a horizontal band across the middle of the frame stays sharp and the top
// and the bottom blur, so the isometric fighting plane keeps its edges while the floor near the camera
// and the far wall soften. It is a band, not a camera focus: nothing here tracks a distance, and depth
// is not read at all. Three draws: the blur runs at half size along each axis, then one full-size
// composite mixes it back through the band mask, so the sharp stripe is never upscaled.

import * as THREE from 'three';
import { CFG } from '../../config.js';

// Taps close together, as in bloom, and for the same reason: taps spread across the radius stamp one
// copy of a hard edge per tap instead of smearing it. This walks DOF_SIDE taps each way at
// 1/DOF_SIDE of the reach, one axis per draw, then mixes the blurred half-size result with the full-size
// frame through the band mask — the sharp part never leaves full resolution.
export const DOF_SIDE = 16;

// Taps per draw, one row of the separable kernel: DOF_SIDE each side of the centre, plus it.
export const DOF_TAPS = DOF_SIDE * 2 + 1;

// Gaussian falloff on radius squared, so the rim of the blur is faint and its edge has no facet.
export const DOF_FALLOFF = 2.2;

// The kernel in JavaScript, so a check can assert the shader has not drifted from it.
export function dofKernel() {
  const taps = [];
  for (let i = -DOF_SIDE; i <= DOF_SIDE; i++) {
    const offset = i / DOF_SIDE;
    taps.push({ offset, weight: Math.exp(-DOF_FALLOFF * offset * offset) });
  }
  return taps;
}

// Blur 1 reaches this percent of the half-size height, which is twice that in frame pixels: 6% of the
// window's height at full blur and 3.3% at the 0.55 default, about 30 px on a 900-tall window. A fixed
// texel count instead would shrink as the drawing buffer grew and vanish on a retina display.
export const DOF_MAX_BLUR = 6;

// The band's edge fades over this much of the frame height, in uv. A hard edge looks like a cut.
export const DOF_FEATHER = 0.06;

export const dofVertex = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// One axis per draw, always at half size and always over the whole frame: the band is applied by the
// composite, not here, so the blur never has to know where the sharp stripe is.
export const dofBlurFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 texel;
  uniform vec2 direction;
  uniform float halfHeight;
  uniform float blur;
  varying vec2 vUv;

  void main() {
    vec3 sum = vec3(0.0);
    float total = 0.0;
    float reach = blur * ${(DOF_MAX_BLUR * 0.01).toFixed(4)} * halfHeight;
    for (int i = -${DOF_SIDE}; i <= ${DOF_SIDE}; i++) {
      float offset = float(i) / ${DOF_SIDE.toFixed(1)};
      float weight = exp(-${DOF_FALLOFF.toFixed(2)} * offset * offset);
      sum += texture2D(tColor, vUv + direction * offset * reach * texel).rgb * weight;
      total += weight;
    }
    gl_FragColor = vec4(sum / max(total, 0.0001), 1.0);
  }
`;

// The last stage, at full size: the sharp frame kept where the band is, the blurred one outside it.
export const dofFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tBlur;
  uniform float band;
  uniform float centre;
  varying vec2 vUv;

  // 0 inside the sharp band, 1 out where the frame is fully blurred, faded between the two.
  float dofMask(float y) {
    // Not "half": that is a reserved word in GLSL ES and would not compile.
    float halfBand = band * 0.5;
    float outside = abs(y - centre) - halfBand;
    return smoothstep(0.0, ${DOF_FEATHER.toFixed(2)}, outside);
  }

  void main() {
    float amount = dofMask(vUv.y);
    vec3 sharp = texture2D(tColor, vUv).rgb;
    if (amount <= 0.001) {
      gl_FragColor = vec4(sharp, 1.0);
      return;
    }
    vec3 blurred = texture2D(tBlur, vUv).rgb;
    gl_FragColor = vec4(mix(sharp, blurred, amount), 1.0);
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

// How far the outermost tap reaches, in half-size texels, at a given half-size height.
export function dofReach(blur, halfHeight) {
  return dofBlur(blur) * DOF_MAX_BLUR * 0.01 * Math.max(1, Number(halfHeight) || 1);
}

// The same reach in pixels of the frame: a half-size texel is two pixels, so the radius is a share of
// the window's height and a bigger drawing buffer does not thin the blur out.
export function dofReachPixels(blur, height) {
  return dofBlur(blur) * DOF_MAX_BLUR * 0.01 * Math.max(1, Number(height) || 1);
}

// How far apart two neighbouring taps land, in FRAME pixels: the number that decides whether an edge
// blurs or is copied out once per tap.
export function dofTapGap(blur, halfHeight) {
  return (dofReach(blur, halfHeight) / DOF_SIDE) * 2;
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
  // One set of uniforms shared by the two blur draws, so the axes cannot drift apart.
  const blurUniforms = {
    tColor: { value: null },
    texel: { value: new THREE.Vector2(1, 1) },
    direction: { value: new THREE.Vector2(1, 0) },
    halfHeight: { value: 1 },
    blur: { value: 0 },
  };

  // The composite has its own: it reads the full-size frame and the blurred half-size one at once.
  const compositeUniforms = {
    tColor: { value: null },
    tBlur: { value: null },
    band: { value: 0 },
    centre: { value: 0.5 },
  };

  function materialFor(uniforms, fragmentShader) {
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: dofVertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  }

  const horizontal = materialFor(blurUniforms, dofBlurFragment);
  const vertical = materialFor(blurUniforms, dofBlurFragment);
  const composite = materialFor(compositeUniforms, dofFragment);

  // Draw 0 blurs across, draw 1 blurs down, both at half size into alternating buffers; draw 2 mixes
  // the result with the untouched full-size frame, which is what keeps the sharp band sharp.
  function bind({ color, source, sizes, stage }) {
    if (sizes) {
      blurUniforms.texel.value.set(1 / Math.max(1, sizes.halfWidth), 1 / Math.max(1, sizes.halfHeight));
      blurUniforms.halfHeight.value = Math.max(1, sizes.halfHeight);
    }
    if (stage === 2) {
      compositeUniforms.tColor.value = source;
      compositeUniforms.tBlur.value = color;
      return;
    }
    blurUniforms.tColor.value = color;
    blurUniforms.direction.value.set(stage === 0 ? 1 : 0, stage === 0 ? 0 : 1);
  }

  // Read the live values every frame; the pass never writes CFG.
  function update() {
    const dof = CFG.post?.dof ?? {};
    blurUniforms.blur.value = dofBlur(dof.blur);
    compositeUniforms.band.value = dofBand(dof.band);
    compositeUniforms.centre.value = dofCentre(dof.centre);
  }

  function enabled() {
    const dof = CFG.post?.dof ?? {};
    return dofBlur(dof.blur) > 0 && !dofCoversFrame(dof.centre, dof.band);
  }

  return { name: 'dof', stages: [horizontal, vertical, composite], uniforms: blurUniforms, bind, update, enabled };
}
