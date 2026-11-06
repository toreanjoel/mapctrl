// Training dummies on the west side: wobble, damage log and the 3 s damage-per-second window.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { buildDummy } from '../characters/dummy.js';
import { createFlash } from '../vfx/flash.js';
import { createBodyTime } from '../core/bodyTime.js';
import { createReaction } from './react.js';

export function createDummies(scene, { groundAt = null } = {}) {
  const config = CFG.dummies;
  const list = [];
  const colliders = [];
  let lastHit = null;
  let clock = 0;

  // A dummy's spot is set by hand (CFG.dummies.spots, or the panel's Scene · dummies group). The body, the
  // point combat tests against and the ring other bodies keep out of are one spot: moving it moves all three,
  // so the panel can drag it without the summit being rebuilt.
  const height = (x, z) => {
    const y = groundAt ? Number(groundAt(x, z)) : 0;
    return Number.isFinite(y) ? y : 0;
  };

  function place(dummy, x, z) {
    dummy.position.set(x, height(x, z), z);
    dummy.group.position.copy(dummy.position);
    dummy.collider.x = x;
    dummy.collider.z = z;
  }

  for (const spot of config.spots) {
    const body = buildDummy({ armored: spot.armored });
    body.group.position.set(spot.x, 0, spot.z);
    scene.add(body.group);

    const flash = createFlash(body.group);
    const dummy = {
      position: new THREE.Vector3(spot.x, 0, spot.z),
      // The same object the collision set holds, so a move is seen without the set being rebuilt.
      collider: { x: spot.x, z: spot.z, r: config.radius },
      radius: config.radius,
      height: config.height,
      armored: spot.armored,
      alive: true,
      group: body.group,
      flash,
      // Its own clock (it holds still through a hit's hitstop, shaking) and the shake and pop of a hit.
      time: createBodyTime(),
      react: createReaction(body.group),
      hits: [],
      last: 0,
      wobble: 0,
      wobblePhase: 0,
      wobbleX: 0,
      wobbleZ: 0,

      takeHit({ damage, knockback, dirX, dirZ, flash: seconds, flashFade = null, flashColor, vibrate = 0, dot = false }) {
        // A dummy is planted: it shakes and pops on the blow and wobbles after it, but is never shoved. A tick of
        // damage over time (game/dot.js) is no blow: it takes the damage and nothing else.
        if (dot) {
          dummy.hits.push({ time: clock, damage });
          dummy.last = damage;
          return;
        }
        dummy.react.hit({ dirX, dirZ, facing: 0, vibrate });
        dummy.hits.push({ time: clock, damage });
        dummy.last = damage;
        dummy.wobble = Math.min(0.6, dummy.wobble + 0.1 * knockback + damage * 0.01);
        dummy.wobbleX = dirX;
        dummy.wobbleZ = dirZ;
        dummy.wobblePhase = 0;
        flash.flash(flashColor ?? CFG.combat.hitFlash ?? '#FFFFFF', seconds, flashFade);
        lastHit = dummy;
        return { killed: false };
      },

      readout() {
        const from = clock - config.dpsWindow;
        const recent = dummy.hits.filter((entry) => entry.time >= from);
        const total = recent.reduce((sum, entry) => sum + entry.damage, 0);
        return { last: dummy.last, dps: total / config.dpsWindow };
      },

      reset() {
        dummy.hits.length = 0;
        dummy.last = 0;
        dummy.wobble = 0;
        body.group.rotation.set(0, 0, 0);
      },
    };

    list.push(dummy);
    colliders.push(dummy.collider);
    place(dummy, spot.x, spot.z);
  }

  // Leans away from the hit, ringing down over about half a second.
  function applyWobble(dummy, dt) {
    if (dummy.wobble <= 0) return;
    dummy.wobblePhase += dt * 22;
    dummy.wobble *= Math.exp(-dt * 5);
    if (dummy.wobble < 0.002) {
      dummy.wobble = 0;
      dummy.group.rotation.set(0, 0, 0);
      return;
    }
    const lean = Math.sin(dummy.wobblePhase) * dummy.wobble;
    dummy.group.rotation.set(lean * dummy.wobbleZ, 0, -lean * dummy.wobbleX);
  }

  function update(dt) {
    clock += dt;
    for (const dummy of list) {
      dummy.flash.update(dt);
      dummy.react.update(dt, dummy.time.frozen, dummy.time.through);
      applyWobble(dummy, dummy.time.take(dt));
    }
  }

  return {
    list,
    colliders,
    update,
    // A hand-set spot: `move(1, -12, 8)` puts the second dummy there, ring and ground included.
    move(index, x, z) {
      const dummy = list[index];
      const nx = Number(x);
      const nz = Number(z);
      if (!dummy || !Number.isFinite(nx) || !Number.isFinite(nz)) return null;
      place(dummy, nx, nz);
      return dummy;
    },
    reset() {
      for (const dummy of list) dummy.reset();
      lastHit = null;
    },
    readout() {
      return lastHit ? lastHit.readout() : null;
    },
  };
}
