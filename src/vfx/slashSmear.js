// The blade smear, as geometry and timing only. No colour, no materials, no scene: hand it the path the blade tip
// takes and a head and tail along that path, and it answers ribbons to draw.
//
// The shape is what makes a cut read as a sword. The smear follows the TIP, not the hand, and its body fills inward
// towards the body, so a horizontal cut is an arc of cloth and a straight thrust is a band down the middle. The
// head runs ahead down the path and the tail lags behind it by `trail`, so the smear grows out of the wind-up,
// covers the whole arc and then empties. Three bands share one outer edge — deep at full width, main across two
// thirds, core a thin edge along the blade. No slivers and no stray lines: a broken tail of thin chunks read as
// lines shooting off the band.
//
//   const path = pathFor({ x, z, facing, radius, arc, height });
//   const { head, tail } = smearProgress(ms since the swing, swingMs, { trail, ease }, pathLength(path));
//   const geo = buildSmear(path, head, tail, { width, origin: [x, y, z] });

export const EASES = {
  linear: (p) => p,
  out: (p) => 1 - (1 - p) ** 3,
  snap: (p) => (p < 0.5 ? 16 * p ** 5 : 1 - (-2 * p + 2) ** 5 / 2),
};

const smear01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Width across the smear along its length: sharp at both ends, widest about two thirds towards the head.
export const smearProfile = (f) => Math.sin(Math.PI * Math.min(1, Math.max(0, f)) ** 1.7) ** 0.85;

// ---- the path -------------------------------------------------------------------------------------

export function pathLength(path) {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) total += len3(sub3(path[i], path[i - 1]));
  return total;
}

// Even spacing, which buildSmear needs to measure a position along the path as a distance.
export function resamplePath(path, spacing = 0.04) {
  if (!Array.isArray(path) || path.length < 2) return (path ?? []).slice();
  const cumulative = [0];
  for (let i = 1; i < path.length; i += 1) cumulative.push(cumulative[i - 1] + len3(sub3(path[i], path[i - 1])));
  const total = cumulative[cumulative.length - 1];
  const count = Math.max(2, Math.ceil(total / Math.max(0.005, spacing)) + 1);
  const out = [];
  let j = 0;
  for (let k = 0; k < count; k += 1) {
    const s = (k * total) / (count - 1);
    while (j < cumulative.length - 2 && cumulative[j + 1] < s) j += 1;
    const span = cumulative[j + 1] - cumulative[j];
    out.push(lerp3(path[j], path[j + 1], span > 0 ? (s - cumulative[j]) / span : 0));
  }
  return out;
}

// The path the tip of the blade takes through one cut, built from the move's own reach and arc: an arc about the
// body at the hitbox's radius, or a short straight run for a thrust. `drop` lowers the path towards its end, which
// is what tells an overhead from a horizontal without a second effect.
//
// A move that knows its own blade can hand `keys` instead: the tip's path as [degrees from facing, height, radius]
// points measured off its clip (config moves.*.smear.keys), joined smoothly. An overhead then comes down, and a
// horizontal rises as it crosses, instead of every cut being one flat ring.
export function pathFromKeys({ x = 0, y = 0, z = 0, facing = 0, keys = [], reach = 1, perSpan = 8 } = {}) {
  const pts = keys.map((k) => [Number(k[0]) * (Math.PI / 180), Number(k[1]), Number(k[2]) * Math.max(0.2, Number(reach) || 1)]);
  if (pts.length < 2) return [];
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const out = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let s = 0; s < perSpan; s += 1) {
      const t = s / perSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      // Catmull-Rom through the keys, in angle, height and radius.
      const c = (j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      const a = facing + c(0);
      const r = Math.max(0.1, c(2));
      out.push([x + Math.sin(a) * r, y + c(1), z + Math.cos(a) * r]);
    }
  }
  const last = pts[pts.length - 1];
  out.push([x + Math.sin(facing + last[0]) * last[2], y + last[1], z + Math.cos(facing + last[0]) * last[2]]);
  return out;
}

export function pathFor({
  x = 0, z = 0, facing = 0, radius = 2.2, arc = 120, height = 1.1, drop = 0, segments = 0,
  shape = 'arc', reach = 1, dir = 1,
} = {}) {
  const span = Math.max(0, Number(arc) || 0) * (Math.PI / 180);
  const far = Math.max(0.35, Number(radius) || 1) * Math.max(0.2, Number(reach) || 1);
  const points = [];
  if (shape === 'line' || span < 0.3) {
    // A thrust: the tip runs straight out from a third of the reach to the end of it, held at one height.
    const steps = Math.max(6, Math.round(Number(segments) || 10));
    for (let i = 0; i <= steps; i += 1) {
      const k = i / steps;
      const out = far * (0.35 + 0.65 * k);
      points.push([x + Math.sin(facing) * out, height - drop * k, z + Math.cos(facing) * out]);
    }
    return points;
  }
  const steps = Math.max(8, Math.round(Number(segments) || Math.max(10, (Math.abs(span) * 180) / Math.PI / 1.5)));
  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps;
    const a = facing + (dir < 0 ? span / 2 - span * k : -span / 2 + span * k);
    points.push([x + Math.sin(a) * far, height - drop * k, z + Math.cos(a) * far]);
  }
  return points;
}

// ---- timing ---------------------------------------------------------------------------------------

// Where the head and the tail are, as distances along the path. The head covers the path in `swingMs`; the tail
// lags by `trail` of the path, so the whole effect lasts swingMs × (1 + trail).
export function smearProgress(elapsedMs, swingMs, { trail = 0.6, ease = 'out' } = {}, length = 1) {
  const total = Math.max(1, Number(swingMs) || 160) * (1 + Math.max(0, trail));
  const at = smear01(Math.max(0, Number(elapsedMs) || 0) / total);
  const u = (EASES[ease] ?? EASES.out)(at) * (1 + Math.max(0, trail));
  return { head: smear01(u) * length, tail: smear01(u - trail) * length, done: elapsedMs >= total };
}

// ---- geometry -------------------------------------------------------------------------------------

// f: position along the visible smear (0 tail, 1 head). s: across the width (0 the blade's outer edge, 1 inner).
const BANDS = [
  { band: 'deep', f0: 0.3, s1: 1 },
  { band: 'main', f0: 0.2, s1: 0.66 },
  { band: 'core', f0: 0.42, s1: 0.26 },
];

export function buildSmear(path, headS, tailS, { width = 0.8, origin = [0, 0, 0], edgeLift = [0.12, 0.27], trail = 0.6 } = {}) {
  const empty = { ribbons: [], arcs: [], head: path?.[0] ?? [0, 0, 0], headDir: [1, 0, 0], sweep: 0 };
  if (!Array.isArray(path) || path.length < 2) return empty;
  const length = pathLength(path);
  if (length <= 0 || headS - tailS < 1e-4) return empty;

  // Which way the blade sweeps round the body, so the smear fills inward on the right side. A straight thrust
  // barely turns, so its body stays centred instead of hinging to one side.
  let sweep = 0;
  for (let i = 1; i < path.length; i += 1) {
    const ax = path[i - 1][0] - origin[0];
    const az = path[i - 1][2] - origin[2];
    const bx = path[i][0] - origin[0];
    const bz = path[i][2] - origin[2];
    if (Math.hypot(bx, bz) < 0.25 || Math.hypot(ax, az) < 0.25) continue;
    let d = Math.atan2(bz, bx) - Math.atan2(az, ax);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sweep += d;
  }
  const sign = sweep >= 0 ? 1 : -1;
  const outerShare = 0.5 - 0.35 * Math.min(1, Math.abs(sweep) / (Math.PI / 2));
  // The smear grows in width as it uncovers, so the first frames of a cut are a thin line, not a full fan.
  const grow = Math.min(1, Math.max(0.35, (headS - tailS) / (Math.min(1, Math.max(0.2, trail)) * length * 0.45)));
  const W = Math.max(0, Number(width) || 0) * grow;
  const lift = Math.max(0, Number(edgeLift?.[0] ?? 0.12));
  const drop = Math.max(0, Number(edgeLift?.[1] ?? 0.27));

  const n = path.length;
  const step = length / (n - 1);
  const at = (s) => {
    const k = smear01(s / length) * (n - 1);
    const i = Math.min(n - 2, Math.floor(k));
    return { point: lerp3(path[i], path[i + 1], k - i), i };
  };
  const tangent = (i) => {
    const a = path[i];
    const b = path[i + 1];
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const m = Math.hypot(dx, dz) || 1;
    return [dx / m, dz / m];
  };
  const edge = (q, s) => {
    const w = smearProfile(q.f) * W;
    const off = -w * outerShare + w * s;
    return [q.x + q.nx * off, q.h + w * (lift - (lift + drop) * s), q.z + q.nz * off];
  };

  // Samples along the visible part of the smear.
  const samples = [];
  const push = (s) => {
    const { point, i } = at(s);
    const [tx, tz] = tangent(i);
    samples.push({ x: point[0], h: point[1], z: point[2], nx: -tz * sign, nz: tx * sign, f: (s - tailS) / (headS - tailS) });
  };
  push(tailS);
  for (let k = Math.floor(tailS / step) + 1; k * step < headS; k += 1) if (k * step > tailS) push(k * step);
  push(headS);

  const ribbon = (band, f0, f1, s0, s1) => {
    const part = samples.filter((q) => q.f >= f0 && q.f <= f1);
    if (part.length < 2) return null;
    return { band, outer: part.map((q) => edge(q, s0)), inner: part.map((q) => edge(q, s1)) };
  };

  const ribbons = [];
  const deep = ribbon('deep', BANDS[0].f0, 1, 0, BANDS[0].s1);
  if (deep) ribbons.push(deep);
  for (const band of BANDS.slice(1)) {
    const part = ribbon(band.band, band.f0, 1, 0, band.s1);
    if (part) ribbons.push(part);
  }

  const last = samples[samples.length - 1];
  const headAt = at(headS);
  const [hx, hz] = tangent(headAt.i);
  return { ribbons, arcs: [], head: [last.x, last.h, last.z], headDir: [hx, 0, hz], sweep, sign };
}

// One ribbon as a triangle list: two triangles for every stretch between samples.
export function ribbonIndices(count) {
  const index = [];
  for (let i = 0; i < count - 1; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return index;
}

// A ribbon's vertices interleaved as [outer0, inner0, outer1, inner1, …], to pair with ribbonIndices.
export function ribbonPositions(ribbon) {
  const out = new Float32Array(ribbon.outer.length * 6);
  ribbon.outer.forEach((outer, i) => {
    const k = i * 6;
    const inner = ribbon.inner[i];
    out[k] = outer[0];
    out[k + 1] = outer[1];
    out[k + 2] = outer[2];
    out[k + 3] = inner[0];
    out[k + 4] = inner[1];
    out[k + 5] = inner[2];
  });
  return out;
}
