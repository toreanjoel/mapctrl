// The Vagrant placeholder: a ring-and-triangle silhouette in the spec palette.

import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { EASE, lerp } from '../core/math.js';
import { box, sphere, cylinder, torus, group } from '../render/primitives.js';
import { teamMaterial } from '../render/toon.js';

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

  // blade points forward (+Z) out of the fist, tip slightly above the hand
  const blade = group([0, -0.62, 0.02]);
  blade.rotation.x = 1.28;
  blade.add(cylinder(0.028, 0.03, 0.2, P.leather, { position: [0, 0.1, 0] }));
  blade.add(box([0.2, 0.04, 0.07], P.metal, { position: [0, 0.215, 0] }));
  blade.add(box([0.1, 0.7, 0.03], P.blade, { position: [0, 0.575, 0] }));
  blade.add(box([0.085, 0.2, 0.03], P.blade, { position: [0.035, 0.975, 0], rotation: [0, 0, -0.25] }));
  blade.add(box([0.012, 0.66, 0.006], PALETTE.teamZone, { position: [0.048, 0.575, 0], material: team, outline: false }));
  armRight.add(blade);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.4, 40),
    new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  rig.add(ring);

  let phase = 0;
  let swing = 0;
  let armX = 0;
  let armY = 0;

  rig.userData.animate = ({ dt, speed, maxSpeed, move }) => {
    const run = speed > 0.05 ? (speed / maxSpeed) * 0.6 : 0;
    swing += (run - swing) * (1 - Math.exp(-dt * 12));
    phase += dt * 2.2 * speed;

    let targetX = Math.sin(phase) * swing * 0.35;
    let targetY = 0;

    if (move) {
      const t = EASE.out(move.swing);
      if (move.id === 'light1') {
        targetY = lerp(-1.3, 1.1, t);
        targetX = -0.35;
      } else if (move.id === 'light2') {
        targetY = lerp(1.1, -1.3, t);
        targetX = -0.3;
      } else if (move.id === 'light3') {
        targetY = lerp(-1.9, 1.8, t);
        targetX = -0.2;
      } else if (move.id === 'heavy') {
        targetX =
          move.progress < 0.48 ? lerp(-0.4, -2.4, move.progress / 0.48) : lerp(-2.4, 1, (move.progress - 0.48) / 0.52);
        targetY = 0;
      } else if (move.id === 'special') {
        targetY = 0.25;
        targetX = lerp(-1.5, -0.3, t);
      } else if (move.id === 'dash') {
        targetY = 0.4;
        targetX = 0.5;
      }
    }

    const follow = 1 - Math.exp(-dt * (move ? 34 : 14));
    armX += (targetX - armX) * follow;
    armY += (targetY - armY) * follow;

    legLeft.rotation.x = Math.sin(phase) * swing;
    legRight.rotation.x = -Math.sin(phase) * swing;
    armLeft.rotation.x = -Math.sin(phase) * swing * 0.5;
    armRight.rotation.x = armX;
    armRight.rotation.y = armY;
  };

  return rig;
}
