// Task 9: the courtyard walls — chunky blocks in courses, offset joints, a heavy cap with a brass trim
// strip under it, and three variants: capped, crenellated (the north run, round the gate) and broken (the
// south run, the camera-side wall, with its fallen blocks lying in the grass at the foot).
//
// The layout is the room's own: the same four edges, the same floor line. Only what the walls look like
// changes. Segments take a length parameter, corners and ends take pillars, and the runs carry attachment
// points for banners and wall torches. Stone is navy that warms only where firelight reaches it.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';
import { toonRamp } from '../../render/toon.js';
import { HUB_WIND_GLSL, attachHubWind } from './windlink.js';
import { gateBounds } from './gate.js';

const WALL_DEPTH = 1;

// One box, as 8 corners and 12 triangles, with per-block tone and an optional chipped corner.
function wallBox(piece, { x, y, z, sx, sy, sz, rotY = 0, colour, chip = 0 }) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const corners = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  if (chip > 0) {
    // Take the top of one corner in, as if a mason had knocked it off.
    const target = 6;
    corners[target][0] -= chip * sx * 0.5;
    corners[target][1] -= chip * sy * 0.5;
  }
  const faces = [
    [0, 1, 2, 3, 0, 0, -1], [5, 4, 7, 6, 0, 0, 1],
    [1, 5, 6, 2, 1, 0, 0], [4, 0, 3, 7, -1, 0, 0],
    [3, 2, 6, 7, 0, 1, 0], [4, 5, 1, 0, 0, -1, 0],
  ];
  const base = piece.position.length / 3;
  for (const corner of corners) {
    piece.position.push(x + corner[0] * cos - corner[2] * sin, y + corner[1], z + corner[0] * sin + corner[2] * cos);
    piece.color.push(colour.r, colour.g, colour.b);
    piece.normal.push(0, 0, 0);
  }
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

function emptyPiece() {
  return { position: [], normal: [], color: [], index: [] };
}

// A banner's cloth: crimson field, brass border and the crosshair-ring sigil, drawn to a canvas so the
// mark costs no geometry.
let bannerTexture = null;
function bannerCloth() {
  if (bannerTexture) return bannerTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * 1.6;
  const context = canvas.getContext('2d');
  const height = canvas.height;
  context.fillStyle = '#7A1320';
  context.fillRect(0, 0, size, height);
  context.strokeStyle = '#A56B34';
  context.lineWidth = 12;
  context.strokeRect(6, 6, size - 12, height - 12);
  // The sigil: a brass ring crossed by four hairlines.
  context.strokeStyle = '#D6A25C';
  context.lineWidth = 6;
  context.beginPath();
  context.arc(size / 2, height * 0.42, size * 0.24, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.moveTo(size / 2, height * 0.42 - size * 0.34);
  context.lineTo(size / 2, height * 0.42 + size * 0.34);
  context.moveTo(size / 2 - size * 0.34, height * 0.42);
  context.lineTo(size / 2 + size * 0.34, height * 0.42);
  context.stroke();
  bannerTexture = new THREE.CanvasTexture(canvas);
  bannerTexture.colorSpace = THREE.SRGBColorSpace;
  return bannerTexture;
}

// Cloth that ripples more at its tip than at its rod: the vertices' own height drives the wind.
function bannerMaterial() {
  const material = new THREE.MeshToonMaterial({ map: bannerCloth(), side: THREE.DoubleSide });
  material.name = 'hub-banner';
  material.onBeforeCompile = (shader) => {
    attachHubWind(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HUB_WIND_GLSL}\nvarying vec2 vCloth;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCloth = uv;
        float clothWhip = clamp( 1.0 - uv.y, 0.0, 1.0 );
        vec3 clothWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        transformed += hubWindOffset( clothWorld, clothWhip * 0.85, 1.7, 0.03 );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // The cloth darkens into its folds and lifts at the pointed hem.
        diffuseColor.rgb *= 0.78 + vCloth.y * 0.35;`,
      );
  };
  material.customProgramCacheKey = () => 'hub-banner';
  return material;
}

export function bannerMesh(width = 1.15, height = 2.4) {
  const geometry = new THREE.PlaneGeometry(width, height, 5, 8);
  const group = new THREE.Group();
  const cloth = new THREE.Mesh(geometry, bannerMaterial());
  cloth.name = 'banner-cloth';
  cloth.castShadow = true;
  cloth.receiveShadow = true;
  group.add(cloth);
  // The rod it hangs from, in brass.
  const rodGeometry = new THREE.CylinderGeometry(0.035, 0.035, width * 1.18, 5);
  rodGeometry.rotateZ(Math.PI / 2);
  const rod = new THREE.Mesh(rodGeometry, plainToon(COLORS().trim ?? '#A56B34', 'hub-rod'));
  rod.position.y = 0;
  group.add(rod);
  group.userData.cloth = cloth;
  return group;
}

// A plain toon material for the fittings — the iron and the rods — which carry no vertex colours.
function plainToon(colour, name) {
  const material = new THREE.MeshToonMaterial({ color: shade(colour), gradientMap: toonRamp() });
  material.name = name;
  return material;
}

// An iron sconce with a flame. Only some of them carry a real light: see `lights` in the returned set.
export function torchMesh(scale = 1) {
  const group = new THREE.Group();
  group.name = 'wall-torch';
  const iron = plainToon('#3B3A3F', 'hub-iron');
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), iron);
  arm.position.z = 0.22;
  group.add(arm);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.26, 6), iron);
  basket.position.set(0, 0.12, 0.44);
  group.add(basket);
  const flameMaterial = new THREE.MeshBasicMaterial({ color: '#FF9A3C' });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), flameMaterial);
  flame.position.set(0, 0.42, 0.44);
  flame.name = 'torch-flame';
  group.add(flame);
  group.scale.setScalar(scale);
  group.userData.flame = flame;
  return group;
}

// One run of wall, from a to b along its own axis, centred on `centre`, with a variant on top.
function buildRun(piece, {
  start, end, z, rotY, height, course, block, colour, trim, rand, variant, gate,
}) {
  const length = Math.abs(end - start);
  const along = Math.sign(end - start) || 1;
  const courses = Math.max(2, Math.round(height / course));
  const stoneColours = [
    shade(COLORS().stoneDark ?? '#0E111B'),
    shade(COLORS().stone ?? '#1B2030'),
    shade(COLORS().stoneWarm ?? '#3C3F52'),
  ];
  const base = Math.min(start, end);
  for (let row = 0; row < courses; row += 1) {
    const y = row * course + course / 2;
    // A ragged top on the broken run: the last courses drop away in patches.
    if (variant === 'broken' && row >= courses - 2) {
      if (SEED.noise2(base * 0.4 + row * 3.1, z * 0.3, 88) < (row === courses - 1 ? 0.62 : 0.28)) continue;
    }
    const offset = (row % 2) * block * 0.5;
    let at = -offset;
    while (at < length) {
      const wide = block * rand.between(0.72, 1.3);
      const x = Math.min(length, at + wide);
      const span = x - at;
      if (span < block * 0.25) break;
      const centreAlong = base + (at + span / 2) * along;
      const chip = rand.chance(0.16) ? rand.between(0.2, 0.6) : 0;
      const tone = stoneColours[0].clone().lerp(stoneColours[1], rand.between(0.25, 0.9));
      if (rand.chance(0.18)) tone.lerp(stoneColours[2], rand.between(0.2, 0.7));
      tone.multiplyScalar(0.86 + rand.between(0, 0.26));
      wallBox(piece, {
        x: centreAlong,
        y,
        z,
        sx: span * 0.985,
        sy: course * 0.96,
        sz: WALL_DEPTH,
        rotY,
        colour: tone,
        chip,
      });
      at = x;
    }
  }

  // The cap: one heavy course overhanging a touch, and the brass strip under it.
  const capY = courses * course + (CFG.hub?.walls?.cap ?? 0.34) / 2;
  const capColour = shade(COLORS().stoneWarm ?? '#3C3F52').lerp(shade(COLORS().stoneDark ?? '#0E111B'), 0.35);
  wallBox(piece, {
    x: base + (length / 2) * along,
    y: capY,
    z,
    sx: length,
    sy: CFG.hub?.walls?.cap ?? 0.34,
    sz: WALL_DEPTH + 0.28,
    rotY,
    colour: capColour,
  });

  // Crenellation: merlons stepping along the cap.
  if (variant === 'crenellated') {
    const merlon = block * 0.8;
    const gap = block * 0.7;
    let at = block * 0.3;
    while (at < length - merlon) {
      const centreAlong = base + (at + merlon / 2) * along;
      wallBox(piece, {
        x: centreAlong,
        y: capY + (CFG.hub?.walls?.cap ?? 0.34) / 2 + 0.42,
        z,
        sx: merlon,
        sy: 0.84,
        sz: WALL_DEPTH + 0.16,
        rotY,
        colour: capColour.clone().multiplyScalar(0.94 + rand.between(0, 0.16)),
        chip: rand.chance(0.2) ? 0.3 : 0,
      });
      at += merlon + gap;
    }
  }

  // Fallen blocks at the foot of a broken run.
  if (variant === 'broken') {
    const fallen = Math.max(2, Math.round(length / 4));
    for (let i = 0; i < fallen; i += 1) {
      const across = base + rand.between(0.5, length - 0.5) * along;
      const out = z + (z < 0 ? 1 : -1) * rand.between(0.5, 1.8);
      wallBox(piece, {
        x: across + rand.signed(0.4),
        y: rand.between(0.12, 0.3),
        z: out,
        sx: block * rand.between(0.5, 0.95),
        sy: course * rand.between(0.6, 1),
        sz: WALL_DEPTH * rand.between(0.5, 0.8),
        rotY: rand.between(0, Math.PI),
        colour: stoneColours[1].clone().multiplyScalar(0.9 + rand.between(0, 0.2)),
        chip: 0.4,
      });
    }
  }

  return { length, courses, capY };
}

export function createWalls({ groundY = 0 } = {}) {
  const cfg = CFG.hub?.walls ?? {};
  const rand = SEED.random(cfg.seed ?? 1471);
  const halfWidth = CFG.room.width / 2;
  const halfDepth = CFG.room.depth / 2;
  const height = Number(cfg.height ?? 4.4);
  const course = Number(cfg.course ?? 0.62);
  const block = Number(cfg.block ?? 1.1);
  // The gate's own edges, read from the same numbers the gate builds itself from: the stubs stand against the
  // piers, never inside them. The gate is not symmetric about the room's centre line, so a half width taken
  // from the config put the first wall blocks straight through the door's left half.
  const gate = gateBounds();
  const gateLeft = gate.leftOuter;
  const gateRight = gate.rightOuter;

  const group = new THREE.Group();
  group.name = 'hub-walls';
  const stone = emptyPiece();
  const trim = emptyPiece();
  const boxes = [];
  const banners = [];
  const torchSpots = [];

  // The north run steps up beside the gate: taller blocks there so the gate is not stuck on the wall.
  // The hub is an open summit, not a walled courtyard. The gate is the only structure that runs across the
  // view, and it gets two short stubs of crenellated wall off its piers so it is not stuck on nothing. The
  // other three sides are the lip: the summit's own edge is what holds a body in, so its collision is the
  // edge radius, not a box of walls. One ragged stretch of fallen wall lies near the east lip for age.
  const stepped = height + 1.6;
  const stub = Number(cfg.stub ?? 3.4);
  const runs = [
    { start: gateLeft - stub, end: gateLeft, z: -halfDepth - WALL_DEPTH / 2, rotY: 0, variant: 'crenellated', height: stepped },
    { start: gateRight, end: gateRight + stub, z: -halfDepth - WALL_DEPTH / 2, rotY: 0, variant: 'crenellated', height: stepped },
  ];
  if (cfg.ruin !== false) {
    runs.push({
      start: -3.2, end: 2.4, z: halfWidth - 1.6, rotY: Math.PI / 2, variant: 'broken', height: height * 0.72,
    });
  }

  for (const run of runs) {
    // A run crosses its axis, so the box helper is built along x and turned by rotY. For the side walls the
    // run is along z: the start/end pair is the z span and the fixed coordinate is x.
    const alongZ = Math.abs(run.rotY) > 0.1;
    const from = run.start;
    const to = run.end;
    const length = Math.abs(to - from);
    const centreAlong = (from + to) / 2;
    const piece = emptyPiece();
    // Draw in a local frame: x along the run, z across it.
    buildRun(piece, {
      start: -length / 2,
      end: length / 2,
      z: 0,
      rotY: 0,
      height: run.height,
      course,
      block,
      rand,
      variant: run.variant,
    });
    // Turn the local run into place: along z for the side walls, and shifted to its edge.
    const cos = Math.cos(run.rotY);
    const sin = Math.sin(run.rotY);
    for (let i = 0; i < piece.position.length / 3; i += 1) {
      const lx = piece.position[i * 3];
      const lz = piece.position[i * 3 + 2];
      const wx = (alongZ ? run.z : centreAlong) + lx * cos - lz * sin;
      const wz = (alongZ ? centreAlong : run.z) + lx * sin + lz * cos;
      piece.position[i * 3] = wx;
      piece.position[i * 3 + 1] += groundY;
      piece.position[i * 3 + 2] = wz;
      const nx = piece.normal[i * 3];
      const nz = piece.normal[i * 3 + 2];
      piece.normal[i * 3] = nx * cos - nz * sin;
      piece.normal[i * 3 + 2] = nx * sin + nz * cos;
    }
    for (let i = 0; i < piece.position.length / 3; i += 1) {
      stone.position.push(piece.position[i * 3], piece.position[i * 3 + 1], piece.position[i * 3 + 2]);
      stone.normal.push(piece.normal[i * 3], piece.normal[i * 3 + 1], piece.normal[i * 3 + 2]);
      stone.color.push(piece.color[i * 3], piece.color[i * 3 + 1], piece.color[i * 3 + 2]);
    }
    const offset = stone.position.length / 3 - piece.position.length / 3;
    for (const index of piece.index) stone.index.push(index + offset);

    // Brass trim strip: a thin band under the cap along the whole run.
    const trimY = groundY + Math.round(run.height / course) * course + 0.03;
    trim.position.push(
      ...(alongZ
        ? [run.z - 0.52, trimY, centreAlong - length / 2, run.z - 0.52, trimY, centreAlong + length / 2, run.z + 0.52, trimY, centreAlong + length / 2, run.z + 0.52, trimY, centreAlong - length / 2]
        : [centreAlong - length / 2, trimY, run.z - 0.52, centreAlong + length / 2, trimY, run.z - 0.52, centreAlong + length / 2, trimY, run.z + 0.52, centreAlong - length / 2, trimY, run.z + 0.52]),
    );
    const trimBase = trim.position.length / 3 - 4;
    trim.index.push(trimBase, trimBase + 1, trimBase + 2, trimBase, trimBase + 2, trimBase + 3);
    for (let i = 0; i < 4; i += 1) {
      trim.normal.push(0, 1, 0);
      const brass = shade(COLORS().trim ?? '#A56B34');
      trim.color.push(brass.r, brass.g, brass.b);
    }

    boxes.push({
      kind: 'wall',
      minX: alongZ ? run.z - WALL_DEPTH / 2 : Math.min(from, to),
      maxX: alongZ ? run.z + WALL_DEPTH / 2 : Math.max(from, to),
      minZ: alongZ ? Math.min(from, to) : run.z - WALL_DEPTH / 2,
      maxZ: alongZ ? Math.max(from, to) : run.z + WALL_DEPTH / 2,
    });
  }

  function meshOf(piece, name, flat = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(piece.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(piece.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(piece.color, 3));
    geometry.setIndex(piece.index);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, toonVertex({ name, flat }));
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  group.add(meshOf(stone, 'wall-stone'));
  group.add(meshOf(trim, 'wall-trim', true));

  // Banners and torches on the wall faces: the north runs either side of the gate, and the side walls.
  const torchEvery = Math.max(1, Math.round(cfg.torchEvery ?? 2));
  if (cfg.banners !== false) {
    for (const side of [-1, 1]) {
      const banner = bannerMesh();
      banner.position.set((side < 0 ? gateLeft - 1.4 : gateRight + 1.4), groundY + stepped - 1.4, -halfDepth + 0.12);
      banner.rotation.y = Math.PI;
      group.add(banner);
      banners.push({ x: banner.position.x, z: banner.position.z });
    }
  }
  const torchPositions = [
    { x: gateLeft - 0.55, z: -halfDepth + 0.75, rotY: Math.PI },
    { x: gateRight + 0.55, z: -halfDepth + 0.75, rotY: Math.PI },
  ];
  for (let i = 0; i < torchPositions.length; i += 1) {
    const spot = torchPositions[i];
    const torch = torchMesh(1);
    torch.position.set(spot.x, groundY + 2.6, spot.z);
    torch.rotation.y = spot.rotY;
    group.add(torch);
    torchSpots.push(spot);
  }
  // Only some torches carry a light: two, beside the gate.
  const lights = torchSpots.slice(0, 2).map((spot) => {
    const light = new THREE.PointLight('#FF9A3C', 14, 9, 1.6);
    light.position.set(spot.x, groundY + 3.05, spot.z + 0.7);
    group.add(light);
    return light;
  });

  return {
    group,
    boxes,
    banners,
    torchSpots,
    lights,
    stats: {
      triangles: triangleCount(group.children[0]?.geometry) + triangleCount(group.children[1]?.geometry),
      drawCalls: 2,
      runs: runs.length,
      banners: banners.length,
      torches: torchSpots.length,
      lights: lights.length,
    },
  };
}
