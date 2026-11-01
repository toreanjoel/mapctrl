// The Vagrant placeholder: a ring-and-triangle silhouette in the spec palette, with a curved blade in the
// right hand. It answers the same calls a rigged model will — animate() each frame with the move that is
// playing, and roll() — so the body can be swapped without the hero noticing.

import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { EASE, lerp } from '../core/math.js';
import { box, sphere, cylinder, torus, group } from '../render/primitives.js';
import { teamMaterial, toonMaterial } from '../render/toon.js';
import { addOutline } from '../render/outline.js';
import { attachVagrantModel } from './vagrantModel.js';

export function buildVagrant(teamColor) {
  const P = PALETTE.vagrant;
  const team = teamMaterial(teamColor);
  const rig = new THREE.Group();

  function buildLeg(side) {
    const leg = group([side * 0.11, 0.86, 0]);
    leg.add(cylinder(0.095, 0.1, 0.36, P.trousers, { position: [0, -0.18, 0] }));
    leg.add(cylinder(0.075, 0.085, 0.34, P.wraps, { position: [0, -0.61, 0] }));
    leg.add(box([0.17, 0.16, 0.3], P.leather, { position: [0, -0.78, 0.04] }));
    leg.add(box([0.12, 0.09, 0.1], P.leather, { position: [0, -0.815, 0.21] }));
    rig.add(leg);
    return leg;
  }

  function buildArm(side) {
    const arm = group([side * 0.26, 1.4, 0]);
    arm.add(cylinder(0.055, 0.065, 0.26, P.skin, { position: [0, -0.14, 0] }));
    arm.add(cylinder(0.058, 0.062, 0.28, P.wraps, { position: [0, -0.42, 0] }));
    arm.add(box([0.13, 0.15, 0.13], P.skin, { position: [0, -0.62, 0.01] }));
    if (side > 0) arm.add(cylinder(0.072, 0.072, 0.1, P.metal, { position: [0, -0.46, 0] }));
    rig.add(arm);
    return arm;
  }

  const legRight = buildLeg(-1);
  const legLeft = buildLeg(1);
  const armRight = buildArm(-1);
  const armLeft = buildArm(1);

  rig.add(torus(0.19, 0.085, P.tunic, { position: [0, 1.46, 0], rotation: [-Math.PI / 2, 0, 0] }));
  rig.add(torus(0.14, 0.038, PALETTE.teamZone, { position: [0, 1.475, 0], rotation: [-Math.PI / 2, 0, 0], material: team }));
  rig.add(cylinder(0.07, 0.07, 0.1, P.skin, { position: [0, 1.47, 0] }));

  rig.add(box([0.44, 0.26, 0.26], P.tunic, { position: [0, 0.99, 0] }));
  rig.add(box([0.46, 0.34, 0.28], P.tunic, { position: [0, 1.28, 0] }));
  rig.add(box([0.1, 0.2, 0.03], P.tunic, { position: [0.14, 0.86, 0.14] }));
  rig.add(box([0.1, 0.2, 0.03], P.tunic, { position: [-0.14, 0.86, 0.14] }));
  rig.add(box([0.48, 0.09, 0.3], P.leather, { position: [0, 0.9, 0] }));
  rig.add(box([0.1, 0.07, 0.02], P.metal, { position: [0, 0.9, 0.155] }));
  rig.add(sphere(0.145, P.metal, { position: [-0.28, 1.44, 0], scale: [1, 0.82, 1] }));

  rig.add(sphere(0.165, P.skin, { position: [0, 1.6, 0] }));
  rig.add(box([0.26, 0.13, 0.24], P.wraps, { position: [0, 1.535, 0.02] }));
  rig.add(box([0.04, 0.035, 0.02], P.eye, { position: [0.06, 1.625, 0.155], outline: false }));
  rig.add(box([0.04, 0.035, 0.02], P.eye, { position: [-0.06, 1.625, 0.155], outline: false }));

  rig.add(sphere(0.172, P.hair, { position: [0, 1.7, -0.01], scale: [1, 0.5, 1.02] }));
  for (let i = 0; i < 5; i++) {
    rig.add(box([0.06, 0.05, 0.16], P.hair, { position: [(i - 2) * 0.065, 1.735, -0.06], rotation: [0.35, 0, 0] }));
  }

  // The blade, in the right fist: a leather grip, a brass guard and a curved steel blade that carries on
  // the line of the arm, so whatever the arm does the blade does — a level arm swept round is a level cut.
  // Built pointing down the arm (-y) with its belly curving forward (+z).
  const hand = group([0, -0.62, 0.01]);
  hand.add(cylinder(0.022, 0.024, 0.16, P.leather, { position: [0, -0.02, 0] }));
  hand.add(box([0.05, 0.03, 0.14], P.metal, { position: [0, -0.11, 0.01] }));
  hand.add(bladeMesh(P.steel));
  armRight.add(hand);
  rig.userData.hand = hand;

  // The roll: arms and legs tuck in and the ground ring hides, since it turns with the body.
  let tuck = 0;
  rig.userData.roll = (share) => {
    tuck = share > 0 ? Math.sin(Math.PI * Math.min(1, share * 1.1)) : 0;
    ring.visible = share <= 0;
  };

  // The body's indicator ring: additive, so it adds light to the grass rather than painting over it, and taken
  // from the build's glow so it reads as the same light the blade and the trail are drawn in.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.4, 40),
    new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  rig.add(ring);

  // The body's colour is its build (cards/colour.js): the band at the chest takes the blend, the ring on the
  // ground its glow, so two bodies carrying different cards read apart at a glance and shift as cards come and go.
  rig.userData.recolour = (hex, glow) => {
    if (!hex) return;
    team.color.set(hex);
    team.emissive?.set(hex);
    ring.material.color.set(glow || hex);
  };
  rig.userData.colour = () => `#${team.color.getHexString()}`;

  let phase = 0;
  let swing = 0;
  let armX = 0;
  let armY = 0;
  let armZ = 0;
  // The arm turns about the shoulder in yaw first, then pitch: pitch lifts it (-π/2 is level in front,
  // -π straight up) and yaw sweeps that lifted arm round the body (+ towards the left side), which is
  // what a horizontal cut is.
  armRight.rotation.order = 'YXZ';

  // Where the sword arm is at each beat of a move, as [pitch, yaw, roll]: `from` is where the startup
  // winds it to, `to` where the active frames carry it. Recovery eases it back to the guard.
  const GUARD = [-0.55, 0.15, 0];
  const POSES = {
    // A cut from the right across to the left, level at the waist.
    light1: { from: [-1.45, -1.25, 0.2], to: [-1.45, 1.05, 0.2] },
    // The backhand: back the other way, left to right, a touch higher.
    light2: { from: [-1.6, 1.1, -0.2], to: [-1.6, -1.2, -0.2] },
    // Overhead: the blade raised up behind the head and brought straight down in front.
    light3: { from: [-2.95, 0.05, 0], to: [-0.45, 0.05, 0] },
    // The lunge: drawn back low at the side through the long startup, then driven straight ahead.
    heavy: { from: [-0.9, -1.55, 0], to: [-1.57, 0, 0] },
    // The spin: the arm held out level to the side while the whole body turns.
    special: { from: [-1.5, -1.45, 0], to: [-1.5, -1.45, 0] },
  };

  rig.userData.animate = ({ dt, speed, maxSpeed, move }) => {
    const run = speed > 0.05 ? (speed / maxSpeed) * 0.6 : 0;
    swing += (run - swing) * (1 - Math.exp(-dt * 12));
    phase += dt * 2.2 * speed;

    // At rest the blade is held low in front, swaying a little with the stride.
    let target = [GUARD[0] + Math.sin(phase) * swing * 0.18, GUARD[1], GUARD[2]];
    let rate = 14;
    const pose = move && POSES[move.id];
    if (pose) {
      const t = Math.min(1, Math.max(0, move.t ?? 0));
      if (move.phase === 'startup') {
        target = pose.from.map((v, k) => lerp(GUARD[k], v, EASE.out(t)));
        rate = 30;
      } else if (move.phase === 'active') {
        target = pose.from.map((v, k) => lerp(v, pose.to[k], EASE.out(t)));
        rate = 60;
      } else {
        target = pose.to.map((v, k) => lerp(v, GUARD[k], EASE.inOut(t)));
        rate = 18;
      }
      // The spin turns the whole body once round over its active frames, on top of the facing the hero
      // has just written: the facing itself never changes, so the body comes out of it looking where it
      // went in.
      if (move.id === 'special' && move.phase !== 'startup') {
        rig.rotation.y += move.phase === 'active' ? Math.PI * 2 * EASE.out(t) : 0;
      }
    } else if (move?.id === 'roll') {
      target = [-1.2, 0, 0];
      rate = 34;
    }

    const follow = 1 - Math.exp(-dt * rate);
    armX += (target[0] - armX) * follow;
    armY += (target[1] - armY) * follow;
    armZ += (target[2] - armZ) * follow;

    // Tucked, the knees come up to the chest and the free arm wraps in; the sword arm keeps its blade out
    // of the body's way.
    legLeft.rotation.x = lerp(Math.sin(phase) * swing, -1.5, tuck);
    legRight.rotation.x = lerp(-Math.sin(phase) * swing, -1.5, tuck);
    armLeft.rotation.x = lerp(-Math.sin(phase) * swing * 0.5 + (pose ? -0.4 : 0), -1.3, tuck);
    armRight.rotation.x = armX;
    armRight.rotation.y = armY;
    armRight.rotation.z = armZ;
  };

  // The rigged model, when its file is there, takes over the body and these two calls; until then (or
  // without it) the stand-in above is what is drawn.
  attachVagrantModel(rig, { standIn: rig.children.filter((part) => part !== ring), hand, ring });

  return rig;
}

// The curved blade, from the guard down to the tip: a flat profile — straight along its back, bellied along
// its edge and swept forward towards the tip like the reference's — given a little thickness, and turned so
// its length runs down -y with the curve towards +z.
function bladeMesh(colour) {
  const length = 0.82;
  const shape = new THREE.Shape();
  const steps = 12;
  const back = (u) => 0.13 * Math.pow(u, 2.2);
  const width = (u) => 0.05 + 0.035 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.05 * Math.pow(u, 6);
  shape.moveTo(0, -0.02);
  for (let i = 1; i <= steps; i += 1) {
    const u = i / steps;
    shape.lineTo(u * length, back(u) - 0.02);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const u = i / steps;
    shape.lineTo(u * length, back(u) - 0.02 + Math.max(0.004, width(u)));
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false });
  geometry.translate(0, 0, -0.007);
  geometry.rotateZ(-Math.PI / 2);
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(0, -0.12, 0);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, toonMaterial(colour));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  addOutline(mesh);
  return mesh;
}
