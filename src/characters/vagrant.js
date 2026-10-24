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

  // The shot leaves this hand. There is no blade: the attack is a bolt of light thrown from the palm
  // (combat/bolts.js), so what the body carries is a small emissive core that swells with the charge and
  // goes out when the hand is empty.
  const emitter = group([0, -0.62, 0.06]);
  const coreMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.bolt.core });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), coreMaterial);
  core.castShadow = false;
  core.receiveShadow = false;
  emitter.add(core);
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: teamColor,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), glowMaterial);
  glow.castShadow = false;
  glow.receiveShadow = false;
  emitter.add(glow);
  armRight.add(emitter);

  // The wind-up, drawn on the hand: a tap shows almost nothing, a full charge is a bright ball in the
  // palm with the team's colour in its halo.
  let chargeShown = -1;
  rig.userData.charge = (value) => {
    const level = Math.min(1, Math.max(0, Number(value) || 0));
    if (Math.abs(level - chargeShown) < 0.004) return;
    chargeShown = level;
    core.scale.setScalar(0.6 + level * 2.6);
    glow.scale.setScalar(0.05 + level * 0.16);
    glowMaterial.opacity = 0.12 + level * 0.5;
    emitter.visible = level > 0.02;
  };
  rig.userData.charge(0);

  // The machine gun, in the right hand. Built with +z down the barrel and +y up, then turned so its
  // barrel runs down the arm: with the arm raised level, the barrel points where the body faces.
  const gun = group([0, -0.6, 0.02]);
  gun.rotation.x = Math.PI / 2;
  gun.add(box([0.075, 0.11, 0.4], P.metal, { position: [0, 0.05, 0.14] }));
  gun.add(cylinder(0.022, 0.022, 0.26, P.metal, { position: [0, 0.07, 0.46], rotation: [Math.PI / 2, 0, 0] }));
  gun.add(cylinder(0.034, 0.034, 0.06, P.leather, { position: [0, 0.07, 0.36], rotation: [Math.PI / 2, 0, 0] }));
  gun.add(box([0.05, 0.13, 0.06], P.leather, { position: [0, -0.04, -0.01], rotation: [-0.25, 0, 0] }));
  gun.add(box([0.055, 0.09, 0.2], P.leather, { position: [0, 0.03, -0.15] }));
  // The housing under the barrel: shape only, since the gun has no magazine to spend or swap.
  gun.add(box([0.05, 0.17, 0.08], P.metal, { position: [0, -0.09, 0.17], rotation: [0.15, 0, 0] }));
  armRight.add(gun);

  // How the gun is held, written each frame by main.js from combat/gun.js: `up` 0 lowered to 1 levelled.
  let gunUp = 0;
  rig.userData.gunPose = ({ up = 0 } = {}) => {
    gunUp = up;
  };

  // The roll: arms and legs tuck in and the ground ring hides, since it turns with the body.
  let tuck = 0;
  rig.userData.roll = (share) => {
    tuck = share > 0 ? Math.sin(Math.PI * Math.min(1, share * 1.1)) : 0;
    ring.visible = share <= 0;
  };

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
    // The gun: carried low and a little forward, raised level while it fires.
    targetX = lerp(-0.45 + Math.sin(phase) * swing * 0.15, -1.52, gunUp);

    if (move) {
      if (move.id === 'shot') {
        // Wind up: the arm comes back and up. Let go: it snaps forward and the bolt leaves the palm.
        if (move.swing < 0.62) {
          const wind = move.swing / 0.62;
          targetX = lerp(0, -1.55, EASE.out(wind));
          targetY = 0.25 * wind;
        } else {
          const throwOut = (move.swing - 0.62) / 0.38;
          targetX = lerp(-1.55, 0.55, EASE.out(throwOut));
          targetY = lerp(0.25, -0.1, throwOut);
        }
      } else if (move.id === 'roll') {
        targetX = -1.2;
        targetY = 0;
      }
    }

    const follow = 1 - Math.exp(-dt * (move ? 34 : 14));
    armX += (targetX - armX) * follow;
    armY += (targetY - armY) * follow;

    // Tucked, the knees come up to the chest and the free arm wraps in; the gun arm stays on the gun.
    legLeft.rotation.x = lerp(Math.sin(phase) * swing, -1.5, tuck);
    legRight.rotation.x = lerp(-Math.sin(phase) * swing, -1.5, tuck);
    armLeft.rotation.x = lerp(lerp(-Math.sin(phase) * swing * 0.5, -1.1, gunUp * 0.6), -1.3, tuck);
    armRight.rotation.x = armX;
    armRight.rotation.y = armY;
  };

  return rig;
}
