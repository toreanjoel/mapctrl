// The deck's shrine: the summit's own robed figure, standing huge in the open field.
//
// It began as one great mass of the hub's slate on the west side, between the trees and beside the dummies,
// and it read as a second building rather than a place you go to be given something. It is now the hooded
// figure that already watches the path (island-kit/glb/statue.glb), grown to twelve metres and stood in the
// court's east lawn, facing the middle: a shrine you walk up to, with nothing standing in its frame but turf
// and the grass coming right up to its plinth.
//
// "Bottom right" is the bottom right of the picture, not of the summit's disc. The follow camera looks north
// at 55 degrees from 16 m back, so the ground it sees stops about 6.7 m south of the body: the disc's own
// south-east corner, 19.6 m out, sits behind the camera and lands at ndc x 2.2. The spot here lands at
// ndc (0.68, -0.59) at the opening frame, with its plinth whole inside it and the robe rising past the top
// of the screen — and the menu's own camera, 18.5 m out and aimed at half the figure's height, holds the
// plinth's foot and the hood both (ndc -0.93 .. 0.98).
//
// What it is made of: a stepped plinth of the hub's own slate, two braziers on its front step, a ring of light
// at the robe's hem, and the figure. The figure is the kit's model, scaled by CFG.altar.scale; a lathe robe of
// the same height is built at once and swapped for the model when it loads, so the shrine is never missing.
//
// The spot is CFG.altar's, and the other generators read it through layout.js's altarSpot(): the ground is
// held dead level over the plinth, no bush, rock, slab or marker goes inside it, and the blade layer leaves a
// bare patch exactly the plinth's size — which is why the blades stand against the stone instead of a clearing
// being cut round it.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { altarSpot } from './layout.js';
import { heightAt } from './groundShape.js';
import { mulberry32 } from './lab/util.js';
import { createFire } from './lab/props.js';
import { triangleCount } from './look.js';
import { slateBlock, slateMesh, slateBrassMesh, slateBrazierParts, paintSlate } from './blocks.js';
import { withKitModel } from './models.js';

// The kit's figure is this tall, feet to hood (island-kit/glb/statue.glb): every measurement below is taken
// against it, so the stand-in and the model are the same size and the swap is invisible.
const FIGURE_HEIGHT = 2.6;
const HEM = 0.36;

// The robe, as a lathe: a hem that flares to the ground, a waist, shoulders, the hood, and the point of it.
// The same profile the summit's smaller statue is cut from, taken to the model's own height.
function robeParts(rng) {
  const profile = [
    [0.0, 0], [0.36, 0], [0.34, 0.3], [0.3, 0.9], [0.27, 1.45], [0.25, 1.75], [0.2, 1.9],
    [0.16, 1.98], [0.18, 2.08], [0.18, 2.3], [0.14, 2.42], [0.07, 2.52], [0.0, 2.56],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.LatheGeometry(profile, 12);
  robe.scale(1, 1, 0.86);
  robe.deleteAttribute('uv');
  return [paintSlate(robe, rng, { gold: 0.6, moss: 0.35 })];
}

// A piece's parts moved into a frame: `placement()` builds the matrix, `applyMatrix4` puts a part through it.
function placement(x, y, z, rotY = 0, scale = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(scale, scale, scale),
  );
}

// Brass merges with a flat colour, so nothing may carry vertex colour into it: a band cut from the block
// builder comes painted, and its colour and uv are dropped first.
function plainPart(g) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of ['uv', 'color']) if (out.attributes[name]) out.deleteAttribute(name);
  return out;
}

export function createAltar() {
  const cfg = CFG.altar ?? {};
  const spot = altarSpot();
  const group = new THREE.Group();
  group.name = 'hub-altar';
  const x = spot.x;
  const z = spot.z;
  const yaw = spot.yaw;
  const scale = spot.scale;
  const y0 = heightAt(x, z) ?? 0;
  group.position.set(x, y0, z);
  group.rotation.y = yaw;

  const rng = mulberry32(Number(cfg.seed ?? 4409));
  const R = (a, b) => a + (b - a) * rng();
  const stone = [];
  const brass = [];
  const half = spot.radius;
  const front = { x: Math.sin(yaw), z: Math.cos(yaw) };

  // 1. The plinth: two courses, the upper one stepped in, the figure standing on the top. Four and a half
  // metres across for the twelve-metre figure, which is the one proportion of the whole piece that has to be
  // right: a shrine this tall on a wider stone would be a building again.
  let top = 0;
  const steps = [
    { w: half * 2 + 0.2, d: half * 1.75, h: 0.5, count: 6 },
    { w: half * 1.7, d: half * 1.5, h: 0.42, count: 5 },
  ];
  for (const [i, step] of steps.entries()) {
    const blockW = step.w / step.count;
    const from = top;
    let y = from;
    while (y < from + step.h - 0.06) {
      const h = Math.min(from + step.h - y, 0.28 + rng() * 0.14);
      const shift = i % 2 ? blockW * 0.5 : 0;
      for (let k = 0; k < step.count; k += 1) {
        const x0 = -step.w / 2 + k * blockW + shift;
        const w = Math.min(blockW - 0.02, step.w / 2 - x0);
        if (w < 0.1) continue;
        stone.push(slateBlock(w, h, step.d * (0.94 + rng() * 0.06), x0 + w / 2, y + h / 2, (rng() - 0.5) * 0.04, rng, {
          gold: 0.9, bevel: 0.05, ry: (rng() - 0.5) * 0.02,
        }));
      }
      y += h - 0.015;
    }
    top = y;
  }
  const plinthTop = top;
  // A brass line round the top course, so the figure is set on something finished.
  brass.push(plainPart(slateBlock(half * 1.62, 0.06, half * 1.42, 0, plinthTop - 0.03, 0, rng, { gold: 1.6, bevel: 0.01, chips: false })));

  // 2. The figure: a stand-in robe at the model's own height, scaled with it, swapped for the kit's model the
  // moment the file is in. It faces the middle of the summit by the group's own yaw, as the model does.
  const standIn = new THREE.Group();
  standIn.name = 'hub-altar-figure';
  standIn.scale.setScalar(scale);
  standIn.position.y = plinthTop;
  const robeMesh = slateMesh(robeParts(rng), 'hub-altar-robe');
  standIn.add(robeMesh);
  group.add(standIn);
  let figureTriangles = triangleCount(robeMesh.geometry);
  withKitModel('statue', (model) => {
    if (standIn.parent !== group) return;
    model.name = 'hub-altar-figure';
    model.scale.setScalar(scale);
    model.position.y = plinthTop;
    group.add(model);
    group.remove(standIn);
    robeMesh.geometry.dispose();
    figureTriangles = 0;
  });

  // 3. The ring of light at the hem: a low glow laid on the plinth's top, so the hem is lit from the stone
  // rather than from nowhere. It is the only light the piece owns besides the braziers.
  const inner = HEM * scale * 0.92;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(inner, inner + 0.55 * scale, 40, 1),
    new THREE.MeshBasicMaterial({ color: cfg.glow ?? '#f0a850', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  );
  ring.name = 'hub-altar-glow';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = plinthTop + 0.015;
  group.add(ring);

  // 4. A brazier either side of the front step, standing on the ground rather than the plinth, so the fire is
  // the piece's scale: a bowl at a metre and a half against a figure of twelve.
  const fires = [];
  const brazierScale = Math.max(1, scale * 0.34);
  for (const side of [-1, 1]) {
    const bx = side * (half + 0.55 * brazierScale);
    const bz = half * 0.5;
    const pedestal = slateBrazierParts({ seed: 60 + side });
    const m = placement(bx, 0, bz, side * 0.35, brazierScale);
    for (const g of pedestal.parts) {
      g.applyMatrix4(m);
      stone.push(g);
    }
    for (const g of pedestal.brass) {
      g.applyMatrix4(m);
      brass.push(plainPart(g));
    }
    const coalsY = pedestal.coalsY * brazierScale;
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.3 * brazierScale, 14), new THREE.MeshBasicMaterial({ color: '#ff7a2a' }));
    coals.rotation.x = -Math.PI / 2;
    coals.position.set(bx, coalsY, bz);
    group.add(coals);
    const fire = createFire({ size: 0.5 * brazierScale, seed: 60 + side, light: side > 0, lightIntensity: 26, lightRange: 14 });
    fire.group.position.set(bx, coalsY - 0.02, bz);
    group.add(fire.group);
    fires.push(fire);
  }

  // 5. Chippings at the foot, so the stone does not end on a clean line in the turf.
  for (let k = 0; k < 12; k += 1) {
    const size = R(0.16, 0.36) * Math.max(1, scale * 0.45);
    const a = R(-2.4, 2.4);
    const r = half + R(0.2, 1.3);
    const cx = Math.sin(a) * r;
    const cz = Math.cos(a) * r;
    stone.push(slateBlock(size * R(1, 1.6), size * R(0.6, 1), size * R(0.8, 1.2), cx, size * 0.32, cz, rng, {
      rx: R(-0.3, 0.3), rz: R(-0.3, 0.3), ry: R(0, Math.PI),
    }));
  }

  const mesh = slateMesh(stone, 'hub-altar-stone');
  group.add(mesh);
  const trim = slateBrassMesh(brass, 'hub-altar-brass');
  if (trim) group.add(trim);

  // The mass a body is stopped by: the plinth's footprint, turned with the piece.
  const boxes = [{
    kind: 'wall',
    minX: x - (Math.abs(Math.cos(yaw)) * half * 2 + Math.abs(Math.sin(yaw)) * half * 1.75) / 2,
    maxX: x + (Math.abs(Math.cos(yaw)) * half * 2 + Math.abs(Math.sin(yaw)) * half * 1.75) / 2,
    minZ: z - (Math.abs(Math.sin(yaw)) * half * 2 + Math.abs(Math.cos(yaw)) * half * 1.75) / 2,
    maxZ: z + (Math.abs(Math.sin(yaw)) * half * 2 + Math.abs(Math.cos(yaw)) * half * 1.75) / 2,
  }];

  const figureTop = plinthTop + FIGURE_HEIGHT * scale;

  // Where the camera stands to look at it: out in front of the figure, below its chest, aimed high enough that
  // the hood and the step are both in frame at the menu's field of view. The aim is a share of the figure's
  // height, and at 17 m it is the midpoint of the piece: the plinth's foot and the hood both sit just inside
  // the frame at 40 degrees, so the screen is the whole shrine and nothing of it is cut.
  const stand = Math.max(6, Number(cfg.stationDistance ?? 20));
  const station = {
    position: { x: x + front.x * stand, y: y0 + figureTop * 0.42, z: z + front.z * stand },
    target: { x, y: y0 + figureTop * 0.48, z },
  };

  // Where the body stands to be offered the shrine, and how close counts.
  const reach = Math.max(1.5, Number(cfg.reach ?? 7));
  const anchor = { x, y: y0, z, yaw, reach, front };

  const stats = {
    triangles: triangleCount(mesh.geometry) + (trim ? triangleCount(trim.geometry) : 0) + figureTriangles,
    height: figureTop,
    width: half * 2,
    scale,
  };

  // Where the piece stands right now. The panel moves it while the slider is dragged: the geometry is built
  // once, so a move is the group's own transform plus the three things other systems read off it — the mass a
  // body is stopped by, the camera's station and the spot a body is offered the shrine from. The summit bakes
  // the move in afterwards (ground levelled under it, plants kept clear), which is the hub's rebuild.
  const now = { x, y: y0, z, yaw };
  const face = { x: front.x, z: front.z };

  function place(next = {}) {
    const nx = Number(next.x ?? now.x);
    const nz = Number(next.z ?? now.z);
    const nyaw = Number.isFinite(Number(next.yaw)) ? Number(next.yaw) : now.yaw;
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) return { ...now };
    now.x = nx;
    now.z = nz;
    now.yaw = nyaw;
    now.y = heightAt(nx, nz) ?? 0;
    face.x = Math.sin(nyaw);
    face.z = Math.cos(nyaw);
    group.position.set(now.x, now.y, now.z);
    group.rotation.y = now.yaw;
    // The footprint, turned with the piece.
    const halfX = (Math.abs(Math.cos(nyaw)) * half * 2 + Math.abs(Math.sin(nyaw)) * half * 1.75) / 2;
    const halfZ = (Math.abs(Math.sin(nyaw)) * half * 2 + Math.abs(Math.cos(nyaw)) * half * 1.75) / 2;
    boxes[0].minX = now.x - halfX;
    boxes[0].maxX = now.x + halfX;
    boxes[0].minZ = now.z - halfZ;
    boxes[0].maxZ = now.z + halfZ;
    station.position = { x: now.x + face.x * stand, y: now.y + figureTop * 0.42, z: now.z + face.z * stand };
    station.target = { x: now.x, y: now.y + figureTop * 0.48, z: now.z };
    anchor.x = now.x;
    anchor.y = now.y;
    anchor.z = now.z;
    anchor.yaw = now.yaw;
    anchor.front = { x: face.x, z: face.z };
    return { ...now };
  }

  return {
    group,
    boxes,
    station,
    anchor,
    stats,
    spot: () => ({ ...now }),
    // Moves the piece without rebuilding the summit: the panel's live drag.
    place,
    // The fires are the shrine's own; the hub's day is not theirs to keep.
    update(dt) {
      for (const fire of fires) fire.update?.(dt);
    },
    // How far a point is from the shrine's front, and whether it is in reach and in front of the figure.
    offers(point) {
      const dx = point.x - now.x;
      const dz = point.z - now.z;
      const distance = Math.hypot(dx, dz);
      const facing = distance > 0 ? (dx * face.x + dz * face.z) / distance : 1;
      return distance <= reach && facing > 0.05;
    },
  };
}
