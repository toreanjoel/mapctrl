// Angle and easing helpers shared by movement, aim and the move runner.

export function angleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function turnToward(from, to, maxStep) {
  const delta = angleDelta(from, to);
  return from + Math.max(-maxStep, Math.min(maxStep, delta));
}

export const EASE = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
};

export function ease(kind) {
  return EASE[kind] ?? EASE.linear;
}

export function lerp(from, to, t) {
  return from + (to - from) * t;
}

// The shader's smoothstep, in JavaScript. One copy for every module that needs a soft edge, because the
// bundle shares one scope: a second declaration of this name anywhere in it stops the whole page.
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
