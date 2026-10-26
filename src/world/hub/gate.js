// Task 10: the gate — the one thing the fixed camera looks at.
//
// Two massive piers of big blocks with heavy caps, a round arch of wedge-shaped stones with a raised
// keystone, stone fill above it, and a brass frame following the inner curve of the opening and running
// down its sides. The walls beside it step up (walls.js) and banners dress the pier faces, so the gate is
// part of the wall rather than stuck on it.
//
// The opening is the portal's own: portalFootprint() has the lane, the springing and the crown, and the
// door already standing in the room fills it. This module builds the stone around that opening, blocks it
// with collision, and exposes a named, disabled interaction hook for the phase that opens it.

import * as THREE from 'three';
import { CFG, portalFootprint } from '../../config.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';
import { bannerMesh, torchMesh } from './walls.js';

function gateWedge(piece, { x, y, z, width, height, depth, angle, colour }) {
  // A wedge-shaped stone: a block whose inner edge is narrower than its outer, turned to sit in the arch.
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [
    [-width / 2, -height / 2, -depth / 2], [width / 2, -height / 2, -depth / 2],
    [width / 2, height / 2, -depth / 2], [-width / 2, height / 2, -depth / 2],
    [-width / 2, -height / 2, depth / 2], [width / 2, -height / 2, depth / 2],
    [width / 2, height / 2, depth / 2], [-width / 2, height / 2, depth / 2],
  ];
  // Taper the inner face: the voussoir is wider at the outside of the ring.
  corners[0][0] *= 0.72;
  corners[3][0] *= 0.72;
  corners[4][0] *= 0.72;
  corners[7][0] *= 0.72;
  const base = piece.position.length / 3;
  for (const corner of corners) {
    piece.position.push(x + corner[0] * cos - corner[1] * sin, y + corner[0] * sin + corner[1] * cos, z + corner[2]);
    piece.color.push(colour.r, colour.g, colour.b);
    piece.normal.push(0, 0, 0);
  }
  const faces = [
    [0, 1, 2, 3, 0, 0, -1], [5, 4, 7, 6, 0, 0, 1],
    [1, 5, 6, 2, 1, 0, 0], [4, 0, 3, 7, -1, 0, 0],
    [3, 2, 6, 7, 0, 1, 0], [4, 5, 1, 0, 0, 0, 0],
  ];
  for (const face of faces) {
    piece.index.push(base + face[0], base + face[1], base + face[2], base + face[0], base + face[2], base + face[3]);
    for (let k = 0; k < 4; k += 1) {
      const at = (base + face[k]) * 3;
      piece.normal[at] = face[4];
      piece.normal[at + 1] = face[5];
      piece.normal[at + 2] = face[6];
    }
  }
}

function gateBlock(piece, { x, y, z, sx, sy, sz, colour, rotY = 0, chip = 0 }) {
  gateWedge(piece, { x, y, z, width: sx, height: sy, depth: sz, angle: -rotY, colour });
}

// The gate's own edges, without building it. The walls beside it and the panel size themselves from these,
// so what stands either side of the gate is always the gate's real width rather than a guessed number.
export function gateBounds() {
  const cfg = CFG.hub?.gate ?? {};
  const foot = portalFootprint();
  const opening = Number(cfg.opening ?? 7);
  const z = Number(CFG.portal?.z ?? -7.3);
  const depth = Math.max(1.8, Number(cfg.depth ?? 3.4));
  const pier = Math.max(1, Number(cfg.pier ?? 2.4));
  const blockSize = Math.max(0.3, Number(cfg.blocks ?? 0.72));

  // The kit's own gate arch — `gate_arch` at CFG.portal.scale — IS the door, and it is not symmetric about
  // its opening: its slab runs further to one side than the other. So the stone is built round that door's
  // real edges, from the footprint the config measures off the file, rather than out from the opening alone.
  // That is what the first pass got wrong: the gate was centred on the lane while the door was not, so the
  // door's slab came through the left pier and its arch was drawn twice.
  const doorLeft = Math.min(Number(foot.frameLeft ?? -foot.halfWidth), -foot.laneHalf);
  const doorRight = Math.max(Number(foot.frameRight ?? foot.halfWidth), foot.laneHalf);
  const doorTop = Math.max(Number(foot.height ?? 0), Number(foot.crown ?? 0));
  const doorFace = z + Number(foot.depth ?? 2.9) / 2;
  const laneHalf = foot.laneHalf;
  const crown = Math.max(opening * 0.98, foot.crown ?? opening);
  const spring = Math.max(1.2, crown - laneHalf);
  return {
    foot,
    cfg,
    z,
    depth,
    pier,
    blockSize,
    doorLeft,
    doorRight,
    doorTop,
    doorFace,
    laneHalf,
    crown,
    spring,
    radius: laneHalf,
    gateTop: Math.max(crown + 2.2, doorTop + 1.2),
    leftOuter: doorLeft - pier,
    rightOuter: doorRight + pier,
  };
}

export function createGate({ groundY = 0 } = {}) {
  const bounds = gateBounds();
  const { cfg, foot, z, depth, blockSize, doorLeft, doorRight, doorTop, doorFace, laneHalf, crown, spring, radius, gateTop, leftOuter, rightOuter } = bounds;
  const rand = SEED.random((CFG.hub?.walls?.seed ?? 1471) + 91);

  const group = new THREE.Group();
  group.name = 'hub-gate';
  group.position.set(0, groundY, 0);

  const piece = { position: [], normal: [], color: [], index: [] };
  const trims = { position: [], normal: [], color: [], index: [] };
  const stoneDark = shade(COLORS().stoneDark ?? '#0E111B');
  const stoneMid = shade(COLORS().stone ?? '#1B2030');
  const stoneWarm = shade(COLORS().stoneWarm ?? '#3C3F52');
  const brass = shade(COLORS().trim ?? '#A56B34');

  const tone = () => {
    const colour = stoneDark.clone().lerp(stoneMid, rand.between(0.3, 0.95));
    if (rand.chance(0.2)) colour.lerp(stoneWarm, rand.between(0.2, 0.6));
    return colour.multiplyScalar(0.9 + rand.between(0, 0.2));
  };

  // The piers: big blocks in courses, butting against the door's own edge and running out to the cap. Nothing
  // of the piers crosses the door's face, so the arch the kit cut stays the arch you see.
  const courses = Math.max(5, Math.round(gateTop / blockSize));
  const courseHeight = gateTop / courses;
  for (const side of [-1, 1]) {
    const inner = side < 0 ? doorLeft : doorRight;
    const outer = side < 0 ? leftOuter : rightOuter;
    const span = Math.abs(outer - inner);
    for (let row = 0; row < courses; row += 1) {
      const y = row * courseHeight + courseHeight / 2;
      const blocks = Math.max(2, Math.round(span / (blockSize * 1.4)));
      const wide = span / blocks;
      // Offset joints: every other course slides out by a third of a block, never back over the door.
      const shift = (row % 2) * wide * 0.35;
      for (let b = 0; b < blocks + 1; b += 1) {
        const a = Math.min(span, b * wide + shift);
        const c = Math.min(span, (b + 1) * wide + shift);
        if (c - a < 0.12) continue;
        const x0 = inner + side * a;
        const x1 = inner + side * c;
        gateBlock(piece, {
          x: (x0 + x1) / 2,
          y,
          z,
          sx: (c - a) * 0.96,
          sy: courseHeight * 0.95,
          sz: depth,
          colour: tone(),
          chip: rand.chance(0.16) ? rand.between(0.2, 0.5) : 0,
        });
      }
    }
    // Heavy cap: a slab and a big block over each pier, as the brief asks.
    gateBlock(piece, { x: (inner + outer) / 2, y: gateTop + 0.24, z, sx: span + 0.6, sy: 0.48, sz: depth + 0.6, colour: stoneWarm.clone().multiplyScalar(0.72) });
    gateBlock(piece, { x: (inner + outer) / 2, y: gateTop + 1.05, z, sx: span - 0.1, sy: 1.15, sz: depth + 0.24, colour: stoneMid.clone().multiplyScalar(1.06), chip: 0.3 });
    // The brass band at the foot of the jamb, flush on the door's face.
    gateBlock(trims, { x: inner + side * 0.08, y: 0.2, z: doorFace + 0.04, sx: 0.16, sy: 0.4, sz: 0.08, colour: brass });
  }

  // The arch is the door's own — the kit's wedge stones and keystone are already in it — so none is built
  // here. Above it, stone fill runs from the door's top to the cornice and no lower.
  const fillFrom = doorTop + 0.02;
  const rows = Math.max(1, Math.round((gateTop - fillFrom) / blockSize));
  for (let row = 0; row < rows; row += 1) {
    const y = fillFrom + row * ((gateTop - fillFrom) / rows) + (gateTop - fillFrom) / rows / 2;
    let at = doorLeft;
    while (at < doorRight - 0.12) {
      const wide = Math.min(blockSize * rand.between(0.8, 1.5), doorRight - at);
      gateBlock(piece, {
        x: at + wide / 2,
        y,
        z,
        sx: wide * 0.97,
        sy: ((gateTop - fillFrom) / rows) * 0.95,
        sz: depth,
        colour: tone(),
      });
      at += wide;
    }
  }
  gateBlock(piece, { x: (doorLeft + doorRight) / 2, y: gateTop + 0.34, z, sx: doorRight - doorLeft + 0.6, sy: 0.55, sz: depth + 0.7, colour: stoneWarm.clone().multiplyScalar(0.8) });

  // The brass frame: the door's own outline, traced FLUSH on its face and run down the jambs. It sat a
  // quarter of a metre proud of the door before, which read as bits floating over it.
  const outline = foot.outline ?? [];
  for (let i = 0; i < outline.length; i += 1) {
    const [ox, oy] = outline[i];
    gateBlock(trims, { x: ox, y: oy, z: doorFace + 0.03, sx: 0.15, sy: 0.15, sz: 0.06, colour: brass });
  }
  for (const side of [-1, 1]) {
    gateBlock(trims, {
      x: side * laneHalf,
      y: (outline.length ? outline[0][1] : 1.2) / 2,
      z: doorFace + 0.03,
      sx: 0.15,
      sy: Math.max(0.3, outline.length ? outline[0][1] : 1.2),
      sz: 0.06,
      colour: brass,
    });
  }

  function meshOf(source, name, flat = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(source.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(source.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(source.color, 3));
    geometry.setIndex(source.index);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, toonVertex({ name, flat }));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  group.add(meshOf(piece, 'gate-stone'));
  group.add(meshOf(trims, 'gate-trim', true));

  // Banners on the pier faces, hanging under the cap, and torches either side of the opening.
  for (const side of [-1, 1]) {
    const inner = side < 0 ? doorLeft : doorRight;
    const outer = side < 0 ? leftOuter : rightOuter;
    const banner = bannerMesh(1.5, 3.2);
    banner.position.set((inner + outer) / 2, gateTop - 1.9, z + depth / 2 + 0.06);
    group.add(banner);
  }
  for (const side of [-1, 1]) {
    const torch = torchMesh(1.25);
    torch.position.set(side * (laneHalf + 0.55), 2.5, doorFace + 0.12);
    torch.rotation.y = 0;
    group.add(torch);
  }

  const boxes = [
    { kind: 'gate', minX: leftOuter, maxX: doorLeft, minZ: z - depth / 2, maxZ: z + depth / 2 },
    { kind: 'gate', minX: doorRight, maxX: rightOuter, minZ: z - depth / 2, maxZ: z + depth / 2 },
    // The opening is blocked: the gate is not usable yet.
    { kind: 'gate', minX: doorLeft, maxX: doorRight, minZ: z - depth / 2, maxZ: z + depth / 2 },
  ];

  // A named, disabled hook. A later phase flips `enabled` and wires `trigger`; nothing else has to move.
  const interaction = {
    name: 'hub.gate.enter',
    label: 'Enter the gate',
    enabled: false,
    reach: Number(CFG.portal?.reach ?? 6),
    position: { x: 0, z: z + depth / 2 + 0.4 },
    trigger() {
      return { opened: false, reason: 'the gate is not open yet' };
    },
  };

  return {
    group,
    boxes,
    interaction,
    stats: {
      triangles: triangleCount(group.children[0]?.geometry) + triangleCount(group.children[1]?.geometry),
      drawCalls: 2,
      opening: crown,
      lane: laneHalf * 2,
      width: Number((rightOuter - leftOuter).toFixed(2)),
      height: gateTop + 1.7,
      crown,
      spring,
      radius,
      door: { left: doorLeft, right: doorRight, top: doorTop, face: doorFace },
    },
  };
}
