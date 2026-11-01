// The ramp a slash is drawn in: three bands and the colours the rest of an impact borrows, all of them read off the
// build the blade belongs to (vfx/look.js, cards/colour.js). Nothing here draws and nothing here knows a card.
//
// The bands are one hue in three steps, which is what makes a smear read as a blade rather than a stripe:
//
//   core  near white, the edge the light sits on, warmed a few degrees
//   main  the blend itself, the colour the build reads as
//   deep  darker and more saturated, the body of the smear, leaning blue-violet like a shadow
//
// and beside them ink (outlines), smoke (a desaturated tint for the ground smoke) and a light colour and intensity.
//
// `mode` decides where the hue comes from when a body carries more than one card: 'blend' keeps the whole ramp on
// the blended colour, 'layer' gives the deep band the heaviest card's own hex so the loudest card keeps its
// identity. Stack weight raises the chroma a little and the light a lot, so a full hand cuts brighter, not wider.

import { chromaOf, hexOf, labOf, mixColour, rgbOf, rgbOfLab } from '../cards/colour.js';

export const RAMP_DEFAULTS = {
  mode: 'blend', // 'blend' | 'layer'
  deepFrom: 'blend', // 'blend' (every band the merged colour) | 'accent' (the heaviest card's own hex)
  maxChroma: 0.22, // the most saturated the main band may be
  stackBoost: 0.12, // extra chroma per unit of stack weight above one
  hueShift: 12, // degrees the core leans warm and the deep leans cool
  fadeSeconds: 0.15, // how long a change of hand takes to reach the bands
};

const RAMP_DEG = Math.PI / 180;
const ramp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

// ---- colour space, on top of cards/colour.js -------------------------------------------------------

export function oklchOf(hex) {
  const rgb = rgbOf(hex);
  if (!rgb) return null;
  const lab = labOf(rgb);
  const h = (Math.atan2(lab.b, lab.a) / RAMP_DEG + 360) % 360;
  return { L: lab.L, C: chromaOf(lab), h };
}

// OKLCH back to hex, giving up chroma until the colour fits in sRGB: a hue that clips shifts as it clips, so the
// ramp would drift away from the card's own colour exactly when it is most saturated.
export function hexOfOklch(L, C, h) {
  const inside = (c) => {
    const rgb = rgbOfLab({ L, a: c * Math.cos(h * RAMP_DEG), b: c * Math.sin(h * RAMP_DEG) });
    return [rgb.r, rgb.g, rgb.b].every((v) => Number.isFinite(v) && v > -3 && v < 258);
  };
  let c = Math.max(0, C);
  if (!inside(c)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 16; i += 1) {
      const mid = (lo + hi) / 2;
      if (inside(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  return hexOf(rgbOfLab({ L, a: c * Math.cos(h * RAMP_DEG), b: c * Math.sin(h * RAMP_DEG) }));
}

// The shortest way from one hue to another, by at most `deg`.
function shiftToward(hue, target, deg) {
  const d = Math.max(-deg, Math.min(deg, ((target - hue + 540) % 360) - 180));
  return (hue + d + 360) % 360;
}

// ---- the ramp --------------------------------------------------------------------------------------

// A body's look (`look.core`, `look.edge`) plus how much it is carrying (`weight`) → the five colours a slash,
// its smoke and its light are drawn in. Pure: the same body always gets the same ramp.
export function buildSlashRamp(look = {}, options = {}) {
  const o = { ...RAMP_DEFAULTS, ...options };
  const weight = Math.max(1, Number(look.weight ?? 1) || 1);
  const base = oklchOf(look.core) ?? oklchOf('#d8dee6');
  const accent = o.deepFrom === 'accent' ? oklchOf(look.edge) : null;

  const chroma = Math.min(Number(o.maxChroma) || RAMP_DEFAULTS.maxChroma, base.C * (1 + o.stackBoost * (weight - 1)));
  // The loudest card keeps its own hue in the deep band when it is asked to; the blend keeps the rest.
  const deepHue = accent && accent.C > 0.02 ? shiftToward(accent.h, 268, o.hueShift) : shiftToward(base.h, 268, o.hueShift);
  const deepChroma = accent && accent.C > 0.02 ? Math.min(0.26, accent.C * 1.1) : Math.min(0.26, chroma * 1.25);
  const mainHue = o.mode === 'layer' && accent && accent.C > 0.02 ? shiftToward(accent.h, base.h, 180) : base.h;
  const mainChroma = o.mode === 'layer' && accent && accent.C > 0.02 ? Math.min(Number(o.maxChroma) || 0.22, accent.C) : chroma;

  const light = {
    color: hexOfOklch(0.78, Math.min(0.2, chroma * 0.9), mainHue),
    intensity: Math.min(2.5, 1 + 0.25 * (weight - 1)),
  };

  return {
    core: hexOfOklch(0.975, Math.min(0.045, chroma * 0.25), shiftToward(base.h, 95, o.hueShift)),
    main: hexOfOklch(0.83, mainChroma * 0.85, mainHue),
    deep: hexOfOklch(0.57, deepChroma, deepHue),
    ink: hexOfOklch(0.19, Math.min(0.08, chroma * 0.5), deepHue),
    smoke: hexOfOklch(0.56, Math.min(0.035, chroma * 0.18), deepHue),
    light,
    stackWeight: weight,
    source: { hue: base.h, chroma },
  };
}

// The bands in draw order, back to front.
export function smearBands(ramp) {
  return [ramp.deep, ramp.main, ramp.core];
}

// A particle's colour over its life, stepped on purpose: core → main → deep, no gradient between them.
export function stepRamp(ramp, age01, steps = [0.35, 0.7]) {
  const t = ramp01(age01);
  return t < steps[0] ? ramp.core : t < steps[1] ? ramp.main : ramp.deep;
}

// One ramp towards another, for a hand that changes mid-combo: the bands move over ~0.15 s instead of snapping.
export function lerpRamp(a, b, t) {
  const k = ramp01(t);
  if (!a || k >= 1) return b;
  if (k <= 0) return a;
  const mix = (from, to) => mixColour(from, to, k);
  return {
    core: mix(a.core, b.core),
    main: mix(a.main, b.main),
    deep: mix(a.deep, b.deep),
    ink: mix(a.ink, b.ink),
    smoke: mix(a.smoke, b.smoke),
    light: {
      color: mix(a.light.color, b.light.color),
      intensity: a.light.intensity + (b.light.intensity - a.light.intensity) * k,
    },
    stackWeight: a.stackWeight + (b.stackWeight - a.stackWeight) * k,
    source: k < 0.5 ? a.source : b.source,
  };
}

// Hex → 0..1, sRGB, for a material's colour; and the same in linear light, for a shader's uniform.
export function hexToRgb01(hex) {
  const rgb = rgbOf(hex) ?? { r: 0, g: 0, b: 0 };
  return [rgb.r / 255, rgb.g / 255, rgb.b / 255];
}

const linearOf = (v) => {
  const c = ramp01(v / 255);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export function hexToLinear01(hex) {
  const rgb = rgbOf(hex) ?? { r: 0, g: 0, b: 0 };
  return [linearOf(rgb.r), linearOf(rgb.g), linearOf(rgb.b)];
}
