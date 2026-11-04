// OKLab / OKLCH helpers for card colours (same maths as the VFX colour-blend code).
// Ported from the Style Lab's `src/card-ui/color.js`, kept as it was apart from its name: the card template's
// role colours (core, main, deep) and the UI lift are this file's only users.
const s2l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const l2s = (c) => { c = Math.max(0, Math.min(1, c)); return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); };

export function parseHex(h) {
  h = String(h || '').trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) h = 'B8925A';
  const v = parseInt(h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export function toOklab(hex) {
  const [r, g, b] = parseHex(hex).map(s2l);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}
export function toOklch(hex) {
  const { L, a, b } = toOklab(hex);
  return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) };
}
function labToLinear(L, A, B) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** OKLCH -> hex, reducing chroma until it fits sRGB. */
export function fromOklch(L, C, h) {
  let rgb = labToLinear(L, C * Math.cos(h), C * Math.sin(h)), i = 0;
  while (i++ < 40 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { C *= 0.93; rgb = labToLinear(L, C * Math.cos(h), C * Math.sin(h)); }
  return '#' + rgb.map((v) => l2s(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}
/** Linear-light rgb 0..1 (for canvas painting). */
export function oklchRgb(L, C, h) {
  let rgb = labToLinear(L, C * Math.cos(h), C * Math.sin(h)), i = 0;
  while (i++ < 40 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { C *= 0.93; rgb = labToLinear(L, C * Math.cos(h), C * Math.sin(h)); }
  return rgb.map(l2s);
}
/** Card hex lifted for UI use: L >= 0.72, C <= 0.17 (the spec's --card-ui). */
export function cardUi(hex) {
  const c = toOklch(hex);
  return fromOklch(Math.max(c.L, 0.72), Math.min(c.C, 0.17), c.h);
}
/** The card's three VFX roles: core (near white), main, deep. Used for the outline bands. */
export function roles(hex) {
  const c = toOklch(hex), C = Math.max(c.C, 0.03);
  return {
    core: fromOklch(0.95, Math.min(C * 0.35, 0.05), c.h),
    main: fromOklch(Math.max(c.L, 0.72), Math.min(C, 0.17), c.h),
    deep: fromOklch(0.42, Math.min(C * 1.05, 0.16), c.h + 0.15),
  };
}
/** Average of several hexes in OKLab (the player colour blend). */
export function blend(hexes, fallback = '#A39A88') {
  if (!hexes.length) return fallback;
  let L = 0, a = 0, b = 0;
  for (const h of hexes) { const o = toOklab(h); L += o.L; a += o.a; b += o.b; }
  L /= hexes.length; a /= hexes.length; b /= hexes.length;
  return fromOklch(L, Math.hypot(a, b), Math.atan2(b, a));
}
/** Mix two hexes in OKLab, t in 0..1. */
export function mix(h1, h2, t) {
  const x = toOklab(h1), y = toOklab(h2);
  const L = x.L + (y.L - x.L) * t, a = x.a + (y.a - x.a) * t, b = x.b + (y.b - x.b) * t;
  return fromOklch(L, Math.hypot(a, b), Math.atan2(b, a));
}
