// The hub's composition, as arithmetic: the shrine round the portal, the path's route, and the questions
// every other generator asks of them — is this point paved, how far is it from the path, how level must the
// ground be here, how tall does the grass grow. No three.js, so the ground, the blade sampler, the flowers
// and the node checks all read one layout.
//
// It follows the hub reference (Autumnal Shrine Island Asset Showcase.png, top-down guide): the portal
// stands at the back of the summit in a curtain of block walls that hugs the rim, banners on the posts
// either side of it and a brazier at each post. A wide flagstone path runs up to it from the front lip
// in a slow, shallow S, opening into a small forecourt at the door. Small grave markers stand along both
// sides of the path, a hooded statue watches it from the west, and ruins — broken walls and pillars — sit
// on the rim behind the trees.

import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { edgeRadius, heightAt } from './groundShape.js';

function shrineSettings() {
  const s = CFG.hub?.shrine ?? {};
  return {
    x: Number(s.x ?? 0),
    z: Number(s.z ?? -13.2),
    radius: Number(s.radius ?? 4.4),
    pathWidth: Number(s.pathWidth ?? 4.4),
    // How far the path swings either side of its line, in metres.
    curve: Number(s.curve ?? 1.6),
  };
}

// The forecourt in front of the door: a small round of flagstones the path opens into.
export function shrine() {
  return shrineSettings();
}

export function portalSpot() {
  return { x: Number(CFG.portal?.x ?? 0), z: Number(CFG.portal?.z ?? -17.5) };
}

// The overlook at the path's south end: a round landing set just inside where the lip starts to roll. Off in
// the reference layout, where the path simply runs out to the lip.
export function overlook() {
  const o = CFG.hub?.overlook ?? {};
  const ground = CFG.hub?.ground ?? {};
  const radius = Number(o.radius ?? 3.2);
  const angle = Math.PI / 2;
  const out = edgeRadius(angle) * Math.min(0.92, Number(ground.lipStart ?? 0.86) + 0.04) - radius;
  return { x: Math.cos(angle) * out, z: Math.sin(angle) * out, radius, enabled: o.enabled === true };
}

// The curtain round the portal: block walls on an arc that runs back from the door's shoulders and comes
// forward along the rim on either side. The arc's centre sits in front of the door so the walls wrap the
// forecourt like the reference's horseshoe. West is the longer, better-kept run; east breaks down sooner.
// `along` is the wall's position on the arc (radians off the door), `style` the lab wall's style.
const CURTAIN = [
  { side: -1, from: 0.66, to: 1.24, height: 6.2, style: 'crenellated', seed: 11, banner: true },
  { side: -1, from: 1.24, to: 1.62, height: 5.0, style: 'crenellated', seed: 13 },
  { side: -1, from: 1.62, to: 2.02, height: 3.9, style: 'ruined', seed: 17 },
  { side: 1, from: 0.66, to: 1.24, height: 6.0, style: 'crenellated', seed: 19, banner: true },
  { side: 1, from: 1.24, to: 1.6, height: 4.2, style: 'ruined', seed: 23 },
];

function curtainArc() {
  const door = portalSpot();
  // 9 m round a centre 6.5 m in front of the door: the shoulders land beside the gate's piers.
  return { cx: door.x, cz: door.z + 6.5, r: 9 };
}

// A point on the curtain's arc at `phi` radians off the door, on `side` (-1 west, +1 east).
function onArc(phi, side) {
  const { cx, cz, r } = curtainArc();
  return { x: cx + side * Math.sin(phi) * r, z: cz - Math.cos(phi) * r };
}

// Every wall the shrine stands: the curtain, then any ruins on the rim. Lengths and heights in metres;
// rotY turns the wall's length off +x, and its face (+z) looks into the summit.
export function shrineWalls() {
  const walls = [];
  for (const run of CURTAIN) {
    const a = onArc(run.from, run.side);
    const b = onArc(run.to, run.side);
    const length = Math.hypot(b.x - a.x, b.z - a.z) + 0.15;
    // The wall's length runs a→b; its +z face must point at the arc's centre (into the summit).
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    let rotY = Math.atan2(-dz, dx);
    const { cx, cz } = curtainArc();
    const mx = (a.x + b.x) / 2;
    const mz = (a.z + b.z) / 2;
    const face = { x: Math.sin(rotY), z: Math.cos(rotY) };
    if (face.x * (cx - mx) + face.z * (cz - mz) < 0) rotY += Math.PI;
    walls.push({ x: mx, z: mz, rotY, length, height: run.height, style: run.style, seed: run.seed, banner: Boolean(run.banner) });
  }
  // Ruins on the rim: a broken run on the west lip in front of the trees, and a stub on the east.
  for (const ruin of ruinWalls()) walls.push(ruin);
  return walls;
}

// The broken walls that are not part of the curtain: low, ragged, sitting on the rim.
export function ruinWalls() {
  const at = (angle, inset) => {
    const r = edgeRadius(angle) - inset;
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
  };
  const ruins = [
    { angle: Math.PI * 0.78, inset: 3.4, length: 4.2, height: 2.4, seed: 41 },
    { angle: Math.PI * 0.12, inset: 3.2, length: 2.6, height: 1.7, seed: 43 },
  ];
  return ruins.map((ruin) => {
    const p = at(ruin.angle, ruin.inset);
    // Along the rim's tangent, facing the summit's middle.
    return { x: p.x, z: p.z, rotY: -(ruin.angle + Math.PI / 2), length: ruin.length, height: ruin.height, style: 'ruined', seed: ruin.seed, banner: false };
  });
}

// The two pilasters that carry the banners: slim square pillars with brass-capped tops, standing against the
// lower wall either side of the gate (shrine.js) as in the reference's close view.
export function bannerPosts() {
  const door = portalSpot();
  const scale = Number(CFG.portal?.scale ?? 3.2);
  const face = door.z + Number(CFG.portal?.model?.depth ?? 0.92) * scale * 0.5;
  const width = 0.9;
  return [-1, 1].map((side) => ({ x: door.x + side * 5.55, z: face - 0.45 + width / 2 + 0.02, side, height: 5.6, width }));
}

// The obelisk posts: a gold-capped pillar with a pointed head at the outer end of each crenellated run next
// to the door, as the reference stands one where its curtain breaks down.
export function obeliskSpots() {
  return CURTAIN.filter((run) => run.banner).map((run) => {
    const p = onArc(run.to + 0.04, run.side);
    return { x: p.x, z: p.z, height: 4.4, width: 1.05, seed: 81 + run.side };
  });
}

// Rubble: piles of broken blocks at the feet of the ruined walls and the curtain's ends.
let rubbleAt = -Infinity;
let rubbleCache = [];
export function rubbleSpots() {
  const now = layoutNow();
  if (now - rubbleAt > CACHE_MS) {
    rubbleCache = placeRubble();
    rubbleAt = layoutNow();
  }
  return rubbleCache;
}

function placeRubble() {
  const rand = SEED.random(Number(CFG.hub?.ruins?.seed ?? 7717) + 19);
  const spots = [];
  for (const wall of shrineWalls()) {
    if (wall.style !== 'ruined') continue;
    for (let k = 0; k < 2; k += 1) {
      const t = rand.signed(wall.length * 0.4);
      const out = rand.between(1.0, 1.8);
      spots.push({
        x: wall.x + Math.cos(wall.rotY) * t + Math.sin(wall.rotY) * out,
        z: wall.z - Math.sin(wall.rotY) * t + Math.cos(wall.rotY) * out,
        size: rand.between(0.8, 1.2),
        seed: spots.length + 1,
      });
    }
  }
  return spots.filter((spot) => heightAt(spot.x, spot.z) !== null && pavedDepth(spot.x, spot.z) < -0.6);
}

// Where the island kit's wooden props stand (Tripo models, island-kit/glb): a crate and barrel by the east
// end of the curtain, and the chest against the west wall near the door.
export function kitPropSpots() {
  return [
    { name: 'crate_barrel', x: 8.4, z: -9.0, yaw: -0.9, size: 1.7 },
    { name: 'chest', x: -7.4, z: -14.2, yaw: 0.55, size: 1.0 },
  ];
}

// Uniform Catmull-Rom through the control points, sampled every ~0.4 m: the same line the paving is laid on.
function catmull(points, step = 0.4) {
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

let routeKey = '';
let routeCache = null;

// The path's centre line, from the front lip to the forecourt's middle: a slow, shallow S, as in the
// reference, not a winding river.
export function pathRoute() {
  const s = shrineSettings();
  const ground = CFG.hub?.ground ?? {};
  const look = overlook();
  const key = `${s.x}|${s.z}|${s.radius}|${s.curve}|${ground.radius}|${ground.irregular}|${ground.seed}|${ground.lipStart}|${look.radius}|${look.enabled}`;
  if (routeCache && key === routeKey) return routeCache;
  // The path runs out over the lip's roll so its end is seen breaking at the edge.
  const south = look.enabled ? look.z : edgeRadius(Math.PI / 2) - 0.6;
  const c = s.curve;
  const span = south - s.z;
  const controls = [
    { x: look.enabled ? look.x : c * 0.5, z: south },
    { x: c * 0.7, z: s.z + span * 0.8 },
    { x: -c * 0.6, z: s.z + span * 0.52 },
    { x: c * 0.45, z: s.z + span * 0.26 },
    { x: s.x, z: s.z + s.radius * 0.6 },
    { x: s.x, z: s.z },
  ];
  routeKey = key;
  routeCache = catmull(controls);
  return routeCache;
}

// Distance from a point to the path's centre line, in metres.
export function pathDistance(x, z) {
  const route = pathRoute();
  let best = Infinity;
  for (let i = 0; i < route.length - 1; i += 1) {
    const a = route[i];
    const b = route[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const length = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / length));
    const dx = x - (a.x + abx * t);
    const dz = z - (a.z + abz * t);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// The forecourt runs back under the door, so the stones meet the threshold rather than stopping short.
export function courtDepth(x, z) {
  const s = shrineSettings();
  const door = portalSpot();
  const round = s.radius - Math.hypot(x - s.x, z - s.z);
  // A strip from the court back to the door's face, as wide as the opening.
  const strip = Math.min(2.6 - Math.abs(x - door.x), Math.min(z - (door.z - 0.6), s.z - z + 0.5));
  return Math.max(round, strip);
}

// How far inside the paving a point is (positive inside, negative outside): forecourt, path and overlook.
export function pavedDepth(x, z) {
  const s = shrineSettings();
  const court = courtDepth(x, z);
  const path = s.pathWidth / 2 - pathDistance(x, z);
  const look = overlook();
  const landing = look.enabled ? look.radius - Math.hypot(x - look.x, z - look.z) : -Infinity;
  return Math.max(court, path, landing);
}

// Is a point on the stones. `pad` > 0 keeps a margin off them; the ragged term lets the grass reach in
// over the edge in tongues, so the line between stone and turf is never clean.
export function pavedAt(x, z, pad = 0) {
  const ragged = (SEED.noise2(x * 0.9 + 3.3, z * 0.9 - 1.1, 4409) - 0.5) * 0.7;
  return pavedDepth(x, z) + ragged > -pad;
}

// Grave markers: small upright stones in ones and twos along both sides of the path, thicker toward the
// door, and a loose field of them west of the path between the statue and the forecourt.
let markerAt = -Infinity;
let markerCache = [];
export function markerSpots() {
  const now = layoutNow();
  if (now - markerAt > CACHE_MS) {
    markerCache = placeMarkers();
    markerAt = layoutNow();
  }
  return markerCache;
}

function placeMarkers() {
  const cfg = CFG.hub?.markers ?? {};
  const rand = SEED.random(Number(cfg.seed ?? 3391));
  const count = Math.max(0, Math.round(cfg.count ?? 24));
  const route = pathRoute();
  const s = shrineSettings();
  const spots = [];
  const ok = (x, z) =>
    heightAt(x, z) !== null &&
    pavedDepth(x, z) < -0.7 &&
    !spots.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5) &&
    !insideAltar(x, z);
  let guard = 0;
  // Along the path: every ~2.6 m of route, alternating sides, set 0.9–1.8 m off the paving's edge.
  for (let i = 4; i < route.length - 4 && spots.length < count * 0.6 && guard < 400; i += 6 + Math.floor(rand.between(0, 3))) {
    guard += 1;
    const p = route[i];
    const q = route[Math.min(route.length - 1, i + 1)];
    const tx = q.x - p.x;
    const tz = q.z - p.z;
    const tl = Math.hypot(tx, tz) || 1;
    const side = (i / 6) % 2 < 1 ? 1 : -1;
    const off = s.pathWidth / 2 + rand.between(0.9, 1.8);
    const x = p.x + (-tz / tl) * off * side;
    const z = p.z + (tx / tl) * off * side;
    if (ok(x, z)) spots.push({ x, z, yaw: rand.signed(0.35), scale: rand.between(0.85, 1.15), kind: rand.chance(0.3) ? 'tall' : 'cap' });
  }
  // A loose field of them west of the path, between the statue and the forecourt.
  guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard += 1;
    const x = rand.between(-10, -3.5);
    const z = rand.between(-12, -2);
    if (!ok(x, z)) continue;
    spots.push({ x, z, yaw: rand.signed(0.4), scale: rand.between(0.8, 1.1), kind: rand.chance(0.35) ? 'tall' : 'cap' });
  }
  return spots;
}

// The hooded statue on its plinth, west of the path, turned to watch it.
export function statueSpot() {
  const st = CFG.hub?.statue ?? {};
  return { x: Number(st.x ?? -11.6), z: Number(st.z ?? -1.4), yaw: Number(st.yaw ?? 1.05), scale: Number(st.scale ?? 2.1), enabled: st.enabled !== false };
}

// The deck's shrine (world/hub/altar.js): the robed figure, grown huge, in the open field at the bottom right
// of the summit. `radius` is the plinth's own half-width, which is the one number the other generators want:
// the ground is held level over it, no plant or rock goes inside it, and the blade layer leaves it bare — so
// the grass grows right up to the stone instead of a clearing being cut round it.
export function altarSpot() {
  const a = CFG.altar ?? {};
  const x = Number(a.x ?? 7);
  const z = Number(a.z ?? 14.5);
  const scale = Math.max(0.5, Number(a.scale ?? 4.6));
  const yaw = Number.isFinite(Number(a.yaw)) ? Number(a.yaw) : Math.atan2(-x, -z);
  // 2.6 m of robe is 0.36 m across at the hem; the plinth stands a little proud of it.
  const radius = 0.36 * scale + 0.55;
  // The open ring the piece keeps round it: bushes, boulders, slabs and tombstones are all held outside this,
  // so the shrine is never seen standing in a clump. Grass is not — the blades grow right up to the stone.
  const clearance = Math.max(0, Number(a.clearance ?? 1.4));
  return { x, z, yaw, scale, radius, clearance, enabled: a.enabled !== false };
}

// The kit pieces that stand at y = 0 and the shrine's own walls: the ground is held level under them.
function standing() {
  const list = [];
  for (const p of CFG.room?.pillars ?? []) list.push({ x: p.x, z: p.z, r: p.fallen ? 2.2 : 1.4 });
  for (const b of CFG.room?.braziers ?? []) list.push({ x: b.x, z: b.z, r: 1.3 });
  for (const d of CFG.dummies?.spots ?? []) list.push({ x: d.x, z: d.z, r: 1.2 });
  const door = portalSpot();
  list.push({ x: door.x, z: door.z, r: 6.8 });
  for (const w of shrineWalls()) list.push({ x: w.x, z: w.z, r: w.length / 2 + 0.9 });
  for (const post of bannerPosts()) list.push({ x: post.x, z: post.z, r: 1.4 });
  for (const post of obeliskSpots()) list.push({ x: post.x, z: post.z, r: 1.3 });
  for (const prop of kitPropSpots()) list.push({ x: prop.x, z: prop.z, r: prop.size });
  const statue = statueSpot();
  if (statue.enabled) list.push({ x: statue.x, z: statue.z, r: 1.6 });
  // The deck's shrine: level ground over its plinth, so the figure stands on the stone rather than in a dip.
  const altar = altarSpot();
  if (altar.enabled) list.push({ x: altar.x, z: altar.z, r: altar.radius + 0.4 });
  const mark = landmark();
  if (mark.enabled) list.push({ x: mark.x, z: mark.z, r: mark.width * 0.9 + 1 });
  return list;
}

// levelWeight runs for every ground vertex and every blade, so the list it walks is kept for a moment rather
// than rebuilt per call. A panel change rebuilds the hub only once its slider has been still for longer than
// this, so the list is always fresh by then.
const CACHE_MS = 200;
const layoutNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
let standingAt = -Infinity;
let standingCache = [];
function standingNow() {
  const now = layoutNow();
  if (now - standingAt > CACHE_MS) {
    standingAt = now;
    standingCache = standing();
  }
  return standingCache;
}

// 1 where the ground must be dead level (the stones, the shrine, every kit piece), fading to 0 over a couple
// of metres so the rolls come in gently around them.
export function levelWeight(x, z) {
  let weight = SEED.smoothstep(-2.4, 0.4, pavedDepth(x, z));
  for (const spot of standingNow()) {
    const d = Math.hypot(x - spot.x, z - spot.z) - spot.r;
    if (d < 2) weight = Math.max(weight, 1 - SEED.smoothstep(0, 2, d));
  }
  return weight;
}

// How tall the grass grows here, as a share of the slider: cropped short beside the stones, ordinary in the
// open, long and wild toward the lip.
export function grassHeightAt(x, z) {
  const fromStone = -pavedDepth(x, z);
  const near = SEED.smoothstep(0, 1.2, fromStone);
  const theta = Math.atan2(z, x);
  const out = Math.hypot(x, z) / edgeRadius(theta);
  const wild = SEED.smoothstep(0.55, 0.9, out);
  return 0.55 + near * 0.45 + wild * 0.55;
}

// The old landmark tower. Off in the reference layout; kept so a look can bring it back.
export function landmark() {
  const m = CFG.hub?.landmark ?? {};
  return {
    x: Number(m.x ?? 12.5),
    z: Number(m.z ?? -16),
    width: Number(m.width ?? 3.2),
    height: Number(m.height ?? 9.5),
    seed: Number(m.seed ?? 31),
    enabled: m.enabled === true,
  };
}

// The open ring the deck's shrine keeps round it. Everything that stands up is held outside it — the blades
// are not, so the piece is ringed by grass and by nothing taller. One test, so the planted set and the pieces
// can never disagree about where the shrine's ground is.
export function insideAltar(x, z) {
  const altar = altarSpot();
  return altar.enabled && Math.hypot(x - altar.x, z - altar.z) < altar.radius + altar.clearance;
}

// Broken slabs: a few in the grass beside the path and at the curtain's foot, never on the stones.
export function slabSpots() {
  const cfg = CFG.hub?.ruins ?? {};
  const rand = SEED.random(Number(cfg.seed ?? 7717));
  const count = Math.max(0, Math.round(cfg.count ?? 10));
  const route = pathRoute();
  const altar = altarSpot();
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 60) {
    guard += 1;
    let x;
    let z;
    if (rand.chance(0.5)) {
      const p = route[Math.floor(rand.between(0, route.length))];
      const side = rand.chance(0.5) ? 1 : -1;
      x = p.x + side * rand.between(3.2, 4.6);
      z = p.z + rand.signed(0.6);
    } else {
      const wall = shrineWalls()[Math.floor(rand.between(0, CURTAIN.length))];
      x = wall.x + Math.sin(wall.rotY) * rand.between(1.2, 2.2) + rand.signed(1.2);
      z = wall.z + Math.cos(wall.rotY) * rand.between(1.2, 2.2) + rand.signed(1.2);
    }
    if (heightAt(x, z) === null || pavedDepth(x, z) > -0.4) continue;
    // Nothing at the deck's shrine's foot: its plinth and the open ring round it are the piece's own.
    if (insideAltar(x, z)) continue;
    spots.push({ x, z, size: rand.between(0.35, 0.7), yaw: rand.between(0, Math.PI), tilt: rand.signed(0.25) });
  }
  return spots;
}
