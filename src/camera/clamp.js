// How far the frame is allowed to walk out onto the summit.
//
// A follow camera chases the body with no idea how big the world is, so a body that keeps walking south takes
// the camera with it and the summit's lip — the turf rolling over into the rock, and past that the void — comes
// up into the bottom of the screen. The fix is to hold the focus inside the ground: the frame's bottom edge
// reaches a fixed distance past the focus before it touches ground, and if that distance would cross the lip
// the focus stops there. The body walks on and the world holds still, which reads as arriving at an edge
// rather than as the camera breaking.
//
// The reach is geometry, not a number: the camera stands `distance` from the focus at `pitch` degrees above it,
// the bottom edge of the frame is half the field of view below that line, and where that ray meets the ground
// is how far down the screen the ground is still drawn. Raise the pitch and the bottom edge comes closer to the
// feet; lower it toward the horizon and the frame reaches further and further out.

const CLAMP_DEG = Math.PI / 180;

// Metres of ground the frame's bottom edge covers past the focus point.
export function edgeReach(cam = {}) {
  const pitch = Number(cam.pitch ?? 55) * CLAMP_DEG;
  const fov = Number(cam.fov ?? 40) * CLAMP_DEG;
  const distance = Math.max(1, Number(cam.distance ?? 16));
  const below = pitch - fov / 2;
  // Level, or looking up: there is no ground at the bottom of the frame to run out of.
  if (below <= 0.05) return distance * 2;
  const height = distance * Math.sin(pitch);
  return Math.max(0, height / Math.tan(below) - distance * Math.cos(pitch));
}

// A focus point pulled inside the ground's outline. `ring(theta)` is the summit's radius in the direction of
// `theta` (world radians in the ground plane), and `inset` is metres of slack on top of the frame's own reach
// — the lip's roll, and however much of it the fog should keep.
//
// It is one radial limit, so it holds whichever way the camera has been yawed round: the frame reaches out on
// every side of the focus, and the ground has to be there on every side too.
export function summitClamp(x, z, cam, ring, inset = 0) {
  if (typeof ring !== 'function') return { x, z, clamped: false };
  const reach = edgeReach(cam) + Math.max(0, Number(inset) || 0);
  const radius = Math.hypot(x, z);
  const limit = Number(ring(Math.atan2(z, x))) - reach;
  if (!(limit > 0.5) || radius <= limit) return { x, z, clamped: false };
  const k = limit / radius;
  return { x: x * k, z: z * k, clamped: true };
}
