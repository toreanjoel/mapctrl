// The wind a charge makes, round the body that is winding up.
//
// Air is pulled in and round: wind lines circle the body low over the ground, motes of the thrower's
// colour spiral in towards the hand, and both thicken and quicken as the charge builds. Under it the
// grass is held in one steady vortex — a held gust (world/gusts.js) that eases in with the charge and
// out after the release, leaning the blades out and round instead of flicking them every few frames —
// and the ground smoke is swirled and pushed back from the feet. The glowing hand lights the smoke too.
//
// On release the held wind lets go, and one outward blast goes through the grass and the smoke.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { smokeLights, smokeStir, stirCharge } from '../render/smokeStir.js';
import { muzzlePoint } from '../combat/boltPlan.js';

export function createChargeWind({ glow, grass, color, key }) {
  const mote = new THREE.Color(color).lerp(new THREE.Color('#FFFFFF'), 0.35).multiplyScalar(1.8);
  const line = new THREE.Color('#DCE6F0').multiplyScalar(0.9);
  // The point the motes orbit: the body's feet, read live through this object so they follow it.
  const centre = { x: 0, z: 0 };
  let lineDebt = 0;
  let moteDebt = 0;
  let wasCharging = false;
  let lastCharge = 0;

  function windScale() {
    return Math.max(0, Number(CFG.smoke?.stir?.wind ?? 1));
  }

  // `state` is the hero's: position, facing, charging and charge. `slot` is the smoke light this body's
  // hand may use (the last one; the bolts take the rest).
  function update(dt, state, slot = smokeLights[smokeLights.length - 1]) {
    const charge = state.charging ? state.charge : 0;
    centre.x = state.position.x;
    centre.z = state.position.z;

    // The held vortex in the grass: always steered, so it eases out after the release instead of
    // stopping dead. Its swirl turns the blades round the body as well as out.
    grass.holdGust(key, {
      x: centre.x,
      z: centre.z,
      radius: 1.3 + charge * 2.4,
      strength: charge > 0.04 ? 0.3 + charge * 1.05 : 0,
      swirl: 0.9,
    });

    if (charge > 0.04) {
      // Wind lines: long thin streaks circling low over the ground, faster and more of them as it builds.
      lineDebt += dt * (10 + 34 * charge);
      while (lineDebt >= 1) {
        lineDebt -= 1;
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.7 + Math.random() * (0.8 + 1.4 * charge);
        glow.emit({
          x: centre.x + Math.cos(angle) * radius,
          y: 0.06 + Math.random() * (0.25 + 0.6 * charge),
          z: centre.z + Math.sin(angle) * radius,
          vy: 0.15 + Math.random() * 0.3,
          life: 0.3 + Math.random() * 0.25,
          size: 0.012 + 0.01 * charge,
          stretch: 7,
          color: line,
          alpha: 0.18 + 0.3 * charge,
          hot: 0,
          around: centre,
          spin: 5 + 6 * charge,
          pull: 0.8 + 1.2 * charge,
          floor: false,
        });
      }
      // Motes of the thrower's colour, spiralling in and up towards the hand.
      moteDebt += dt * (6 + 26 * charge);
      while (moteDebt >= 1) {
        moteDebt -= 1;
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.9 + Math.random() * 1.1;
        glow.emit({
          x: centre.x + Math.cos(angle) * radius,
          y: 0.15 + Math.random() * 0.6,
          z: centre.z + Math.sin(angle) * radius,
          vy: 0.8 + Math.random() * 0.8,
          life: 0.45 + Math.random() * 0.3,
          size: 0.016 + 0.016 * charge,
          stretch: 3,
          color: mote,
          alpha: 0.5 + 0.5 * charge,
          hot: 0.5,
          around: centre,
          spin: 4 + 5 * charge,
          pull: 2.2 + 2 * charge,
          floor: false,
        });
      }

      // The smoke is swirled round the feet and pushed back from them.
      stirCharge(smokeStir(), { x: centre.x, z: centre.z, charge, dt, scale: windScale() });
    }

    // The hand's glow, in the smoke round it.
    if (slot) {
      const hand = muzzlePoint(state.position, state.facing);
      slot.x = hand.x;
      slot.y = hand.y;
      slot.z = hand.z;
      slot.power = charge > 0.02 ? 0.15 + 0.6 * charge : 0;
      slot.r = mote.r / 1.8;
      slot.g = mote.g / 1.8;
      slot.b = mote.b / 1.8;
    }

    // The release: the wound-up air goes out in one blast through the grass and the smoke.
    if (wasCharging && !state.charging && lastCharge > 0.1) {
      grass.gust({ x: centre.x, z: centre.z, radius: 1.6 + 2.2 * lastCharge, strength: 0.6 + 0.9 * lastCharge, arc: 360 });
      smokeStir().stamp({
        x: centre.x,
        z: centre.z,
        radius: 2 + 2.6 * lastCharge,
        out: 5 * lastCharge * windScale(),
        clear: Math.min(1, 0.9 * lastCharge * windScale()),
      });
    }
    wasCharging = state.charging;
    lastCharge = charge;
  }

  return { update };
}
