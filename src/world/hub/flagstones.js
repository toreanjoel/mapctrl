// The path's stones, laid as cobbles: small irregular stones, five to seven sided, set in offset rows along
// the route and over the forecourt, in the hub reference's dark blue-grey — each its own size and tone, a few
// green with moss — with dark moss and earth showing between them, and edges that break into the grass with
// stones short and loose ones out in the turf.
//
// The flat paving under them (shrine.js) is the moss in the joints: a texture alone did not survive the toon
// pass, and from the camera's height it is the separate stones that read as a cobbled path.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { heightAt } from './groundShape.js';
import { pathRoute, shrine, portalSpot, courtDepth } from './layout.js';
import { shade, toonVertex, triangleCount } from './look.js';

const groundY = (x, z) => heightAt(x, z) ?? 0;

// One cobble: an irregular polygon round (cx, cz), its top domed a little above the ground and bevelled down
// into the joints. `ax/az` turns it to the row it is laid in.
function pushCobble(piece, cx, cz, radius, ax, az, rand, colour) {
  const sides = 4 + Math.floor(rand.between(0, 3));
  // Laid with their long side along the row, give or take a few degrees.
  const turn = rand.signed(0.25);
  // Stretched along the row a little, as set stones are.
  const stretch = rand.between(1.15, 1.7);
  const ring = [];
  for (let k = 0; k < sides; k += 1) {
    const a = turn + (k / sides) * Math.PI * 2 + rand.signed((0.6 / sides) * Math.PI);
    const r = radius * rand.between(0.75, 1.1);
    const u = Math.cos(a) * r * stretch;
    const v = Math.sin(a) * r;
    ring.push({ x: cx + ax * u - az * v, z: cz + az * u + ax * v });
  }
  const y0 = groundY(cx, cz);
  // Each stone stands proud of the joints and is a little domed and a little tilted, so the light catches
  // every one differently and the path reads as stones with depth, not a printed pattern.
  const proud = rand.between(0.07, 0.11);
  const tiltX = rand.signed(0.04);
  const tiltZ = rand.signed(0.04);
  const base = piece.position.length / 3;
  const crown = colour.clone().multiplyScalar(1.14);
  const top = colour;
  const side = colour.clone().multiplyScalar(0.42);
  // Centre of the dome, the top ring pulled in for the bevel, and the foot ring down in the joint.
  piece.position.push(cx, y0 + proud + radius * 0.1, cz);
  piece.color.push(crown.r, crown.g, crown.b);
  for (const p of ring) {
    const x = cx + (p.x - cx) * 0.74;
    const z = cz + (p.z - cz) * 0.74;
    piece.position.push(x, groundY(x, z) + proud + (x - cx) * tiltX + (z - cz) * tiltZ, z);
    piece.color.push(top.r, top.g, top.b);
  }
  for (const p of ring) {
    piece.position.push(p.x, groundY(p.x, p.z) - 0.02, p.z);
    piece.color.push(side.r, side.g, side.b);
  }
  for (let k = 0; k < sides; k += 1) {
    const a = base + 1 + k;
    const b = base + 1 + ((k + 1) % sides);
    const fa = base + 1 + sides + k;
    const fb = base + 1 + sides + ((k + 1) % sides);
    piece.index.push(base, b, a);
    piece.index.push(a, b, fb, a, fb, fa);
  }
}

export function createFlagstones() {
  const cfg = CFG.hub?.path ?? {};
  const rand = SEED.random(Number(cfg.seed ?? 6607));
  const size = Math.max(0.22, Number(cfg.stone ?? 0.42));
  const s = shrine();
  const route = pathRoute();
  const piece = { position: [], color: [], index: [] };
  // The reference's cobbles: cool slate greys, darker and lighter stones mixed, a few gone green with moss.
  const tones = ['#585862', '#61616B', '#6A6A74', '#74747D', '#7E7E86', '#52525C'].map(shade);
  const moss = shade('#56603F');
  const tone = (edge) => {
    const c = tones[Math.floor(rand.between(0, tones.length))].clone();
    if (rand.chance(0.1 + edge * 0.25)) c.lerp(moss, rand.between(0.35, 0.7));
    return c.multiplyScalar(rand.between(0.9, 1.08));
  };
  let stones = 0;

  // Rows across the route, walked by arc length, every other row offset by half a stone.
  const lengths = [0];
  for (let i = 1; i < route.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  const total = lengths[lengths.length - 1];
  const at = (d) => {
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < d) i += 1;
    const t = (d - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]);
    const a = route[i - 1];
    const b = route[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / length, tz: (b.z - a.z) / length };
  };
  const half = s.pathWidth / 2;
  let row = 0;
  for (let d = 0.15; d < total - s.radius + 0.3; d += size * 0.92, row += 1) {
    const p = at(d);
    // Toward the lip the path frays: more stones go missing.
    const fray = 1 - SEED.smoothstep(0, 2.5, d);
    for (let v = -half + (row % 2 ? size / 2 : 0); v <= half; v += size) {
      const edge = SEED.smoothstep(half - size * 1.4, half, Math.abs(v));
      if (rand.chance(edge * 0.3 + fray * 0.35)) continue;
      const jitter = size * 0.2;
      const cx = p.x + p.tz * v + rand.signed(jitter);
      const cz = p.z - p.tx * v + rand.signed(jitter);
      pushCobble(piece, cx, cz, size * rand.between(0.56, 0.64), p.tz, -p.tx, rand, tone(edge));
      stones += 1;
    }
  }

  // The forecourt: offset rows across the door's axis, kept to the court's own footprint.
  const door = portalSpot();
  row = 0;
  for (let z = s.z + s.radius + 0.3; z > door.z + 1.0; z -= size * 0.92, row += 1) {
    for (let x = s.x - s.radius - 0.6 + (row % 2 ? size / 2 : 0); x < s.x + s.radius + 0.6; x += size) {
      const depth = courtDepth(x, z);
      if (depth < -0.05) continue;
      const edge = 1 - SEED.smoothstep(0, size * 1.6, depth);
      if (rand.chance(edge * 0.3)) continue;
      pushCobble(piece, x + rand.signed(size * 0.12), z + rand.signed(size * 0.12), size * rand.between(0.56, 0.64), 1, 0, rand, tone(edge));
      stones += 1;
    }
  }

  // Loose stones out in the grass along both edges, as the reference breaks its path into the turf.
  for (let i = 0; i < Math.round(total * 1.4); i += 1) {
    const p = at(rand.between(0.5, total - 1));
    const side = rand.chance(0.5) ? 1 : -1;
    const off = half + rand.between(0.1, 1.1);
    pushCobble(piece, p.x + p.tz * off * side, p.z - p.tx * off * side, size * rand.between(0.3, 0.45), p.tx, p.tz, rand, tone(1));
    stones += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(piece.position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(piece.color, 3));
  geometry.setIndex(piece.index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  // Both sides: the cobbles' walls are short and seen at every angle, and their winding follows the row.
  const mesh = new THREE.Mesh(geometry, toonVertex({ name: 'hub-flagstones', side: THREE.DoubleSide }));
  mesh.name = 'hub-flagstones';
  mesh.receiveShadow = true;
  mesh.userData.ownMaterial = true;
  return { mesh, stats: { stones, triangles: triangleCount(geometry) } };
}
