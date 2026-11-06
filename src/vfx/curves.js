// Small math helpers for authoring effects.
// Curves and gradients take keyframes over normalized particle life (0 = born, 1 = dead).

export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
/** A number, or a [min, max] range picked at random. */
export const pick = (v) => (Array.isArray(v) ? rand(v[0], v[1]) : v ?? 0);

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

/**
 * curve(1.5)                      -> constant
 * curve([[0, 0], [0.2, 1], [1, 0]]) -> piecewise linear keyframes
 * curve(t => ...)                 -> custom
 */
export function curve(def, fallback = 1) {
  if (def == null) return () => fallback;
  if (typeof def === 'number') return () => def;
  if (typeof def === 'function') return def;
  const pts = def;
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [t1, v1] = pts[i];
      if (t <= t1) {
        const [t0, v0] = pts[i - 1];
        return v0 + (v1 - v0) * ((t - t0) / (t1 - t0 || 1));
      }
    }
    return pts[pts.length - 1][1];
  };
}

/**
 * Colors are linear HDR: values above 1 feed the bloom pass and read as "hot".
 * gradient([r, g, b])                              -> constant
 * gradient([[0, [8, 5, 3]], [1, [0.2, 0.02, 0]]])  -> keyframed
 */
export function gradient(def) {
  if (def == null) return (t, out) => ((out[0] = out[1] = out[2] = 1), out);
  if (typeof def === 'function') return def;
  if (typeof def[0] === 'number') {
    const [r, g, b] = def;
    return (t, out) => ((out[0] = r), (out[1] = g), (out[2] = b), out);
  }
  // a colour that is neither [r,g,b] nor [[t,[r,g,b]], …] (an object, an empty list, a stop with no colour) used to
  // throw every frame from ParticleLayer.update; keep the good stops, say once what came in, and never crash
  const stops = Array.isArray(def) ? def.filter((s) => Array.isArray(s) && typeof s[0] === 'number' && Array.isArray(s[1]) && s[1].length >= 3) : [];
  if (!stops.length || stops.length !== def.length) {
    if (!gradient.warned) { gradient.warned = true; console.warn('vfx: bad particle colour', def, new Error().stack); }
    if (!stops.length) return (t, out) => ((out[0] = out[1] = out[2] = 1), out);
  }
  const set = (out, c) => ((out[0] = c[0]), (out[1] = c[1]), (out[2] = c[2]), out);
  return (t, out) => {
    if (t <= stops[0][0]) return set(out, stops[0][1]);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, a] = stops[i - 1];
        const [t1, b] = stops[i];
        const k = (t - t0) / (t1 - t0 || 1);
        out[0] = a[0] + (b[0] - a[0]) * k;
        out[1] = a[1] + (b[1] - a[1]) * k;
        out[2] = a[2] + (b[2] - a[2]) * k;
        return out;
      }
    }
    return set(out, stops[stops.length - 1][1]);
  };
}
