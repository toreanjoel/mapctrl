// Hero movement, facing, the gun's trigger, the charged shot and the roll, for one player.
//
// The attack key is the machine gun: `state.trigger` is whether it is held and the body may fire, and
// combat/gun.js does the rest. The alternate key (E, or the right button) is the charged bolt: it is
// held to wind up and let go to fire: `state.charge` runs 0 to 1 over
// CFG.combat.charge.time while the key is down, the body slows to CFG.combat.charge.slow of its speed
// while it winds up, and the release starts the shot move with `state.power` set to the charge it
// reached. What leaves the hand is a bolt (combat/bolts.js), fired from the move's active frame.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { turnToward } from '../core/math.js';
import { resolveCollision } from '../world/collide.js';
import { createMoveRunner } from '../combat/moves.js';

export function createHero(rig, stats, { moveset, world, color, onHit, onActive }) {
  const state = {
    position: new THREE.Vector3(rig.position.x, 0, rig.position.z),
    velocity: new THREE.Vector3(),
    facing: 0,
    speed: 0,
    move: null,
    frame: 0,
    phase: null,
    hitbox: null,
    // How far the wind-up has got, 0 to 1, and the power the last shot was fired at.
    charge: 0,
    charging: false,
    power: 0,
    // The gun's trigger as the body allows it: held, and not rolling or winding up a bolt.
    trigger: false,
    // How far through the roll the body is, 0 to 1; 0 when not rolling.
    roll: 0,
    cooldowns: { roll: 0 },
  };
  // Pitch is turned inside the facing, so the tumble is about the body's own side-to-side axis.
  rig.rotation.order = 'YXZ';

  const owner = {
    position: state.position,
    color,
    targets: world.targets,
    get facing() {
      return state.facing;
    },
    push(dx, dz, phasing) {
      state.position.x += dx;
      state.position.z += dz;
      resolveCollision(state.position, stats.radius, phasing ? [] : world.obstacles);
    },
  };

  const runner = createMoveRunner({
    get: moveset.get,
    hit: (payload) => onHit({ ...payload, attacker: owner }),
    activate: (def) => onActive?.(def, state),
  });

  const wish = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  let lastWish = null;
  let wishMemory = 0;

  // A roll follows the held direction; the cursor only decides when nothing is held.
  function rollAngle(aimAngle, wishAngle) {
    const held = wishAngle ?? (wishMemory > 0 ? lastWish : null);
    if (held !== null) return held;
    return CFG.aim.dashTowardCursor && aimAngle !== null ? aimAngle : state.facing;
  }

  function startMove(id, aimAngle, wishAngle, power = 1) {
    const angle = (id === 'roll' ? rollAngle(aimAngle, wishAngle) : aimAngle ?? wishAngle) ?? state.facing;
    state.facing = angle;
    state.power = power;
    const def = runner.start(id, owner);
    if (!def) return false;

    // The roll's scripted travel is its whole movement; every other move keeps momentum.
    if (id === 'roll') state.velocity.set(0, 0, 0);
    state.cooldowns[id] = def.cooldown ?? 0;
    return true;
  }

  // The key goes down: the wind-up starts. It is let go: the shot goes, at whatever the charge reached —
  // a tap fires at CFG.combat.charge.min, a full hold at 1.
  function releaseShot(aimAngle, wishAngle) {
    const power = Math.min(1, Math.max(Number(CFG.combat.charge?.min) || 0.28, state.charge));
    state.charging = false;
    state.charge = 0;
    return startMove('shot', aimAngle, wishAngle, power);
  }

  // Roll first, then the charged bolt: the press winds up and the release fires. The gun is not here: it
  // is read every frame from the held key, in update().
  function tryActions(input, aimAngle, wishAngle) {
    if (state.cooldowns.roll <= 0 && input.take('dash')) {
      // A roll throws away a wind-up.
      state.charging = false;
      state.charge = 0;
      return startMove('roll', aimAngle, wishAngle);
    }

    if (!CFG.combat.attacksEnabled) {
      input.take('alt');
      input.take('special');
      state.charging = false;
      state.charge = 0;
      return false;
    }

    const alt = input.take('alt');
    const special = input.take('special');
    if (alt || special) {
      state.charging = true;
      state.charge = 0;
      return false;
    }
    if (state.charging && !input.held.alt && !input.held.special) return releaseShot(aimAngle, wishAngle);

    return false;
  }

  // Input-driven travel; scale below 1 slows the body while a move runs instead of rooting it.
  function steer(dt, input, scale) {
    const top = (input.sprint ? stats.runSpeed : stats.walkSpeed) * scale;
    wish.set(input.wish.x, 0, input.wish.y);
    const moving = wish.lengthSq() > 0.01;
    wanted.copy(wish).multiplyScalar(top);

    const ramp = Math.max(moving ? stats.accelTime : stats.decelTime, 1e-3);
    const rate = (moving ? (input.sprint ? stats.runSpeed : stats.walkSpeed) : stats.runSpeed) / ramp;
    const delta = wanted.sub(state.velocity);
    if (delta.length() > rate * dt) delta.setLength(rate * dt);
    state.velocity.add(delta);

    state.position.addScaledVector(state.velocity, dt);
    resolveCollision(state.position, stats.radius, world.obstacles);
  }

  function update(dt, input, aim) {
    for (const key of Object.keys(state.cooldowns)) {
      state.cooldowns[key] = Math.max(0, state.cooldowns[key] - dt);
    }
    // The wind-up runs whether or not a move is still recovering, so a shot let go during a recovery
    // fires the moment the body can act again instead of losing the charge.
    if (state.charging) {
      const span = Math.max(0.05, Number(CFG.combat.charge?.time) || 0.9);
      state.charge = Math.min(1, state.charge + dt / span);
    }

    const aimAngle = aim.direction.lengthSq() > 1e-6 ? Math.atan2(aim.direction.x, aim.direction.y) : null;
    const wishAngle = input.wish.lengthSq() > 0.01 ? Math.atan2(input.wish.x, input.wish.y) : null;

    if (wishAngle !== null) {
      lastWish = wishAngle;
      wishMemory = stats.roll.wishMemory;
    } else {
      wishMemory = Math.max(0, wishMemory - dt);
    }

    if (runner.canAct()) tryActions(input, aimAngle, wishAngle);

    if (runner.def) {
      const rolling = runner.def.id === 'roll';
      if (rolling) state.velocity.set(0, 0, 0);
      runner.update(dt);
      // An attack keeps the held direction; the move's scripted travel adds on top.
      if (!rolling) steer(dt, input, CFG.combat.attackMove);
    } else {
      // Winding up costs speed: a body at full charge walks at CFG.combat.charge.slow of its pace.
      const slow = state.charging ? Math.min(1, Math.max(0.05, Number(CFG.combat.charge?.slow) || 1)) : 1;
      steer(dt, input, slow);

      if (CFG.aim.faceCursor && aimAngle !== null && aim.mode !== 'move') {
        state.facing = turnToward(state.facing, aimAngle, stats.turnRate * dt);
      } else if (wishAngle !== null) {
        state.facing = turnToward(state.facing, wishAngle, stats.turnRate * dt);
      }
    }

    state.speed = state.velocity.length();
    state.move = runner.def?.id ?? null;
    state.frame = runner.frame;
    state.phase = runner.phase;
    state.hitbox = runner.def?.hitbox ?? null;
    state.roll = state.move === 'roll' ? runner.progress : 0;
    // The gun fires while its key is held, except mid-roll or while a bolt is being wound up.
    state.trigger = Boolean(CFG.combat.attacksEnabled && input.held.attack && !state.roll && !state.charging);

    rig.position.copy(state.position);
    rig.rotation.y = state.facing;
    // The roll: one full forward turn about the hips, eased so it tucks fast and comes up slow. Turning
    // the rig about its feet would swing the head through the floor, so the pivot is lifted to `hip` by
    // moving the rig the other way round the same circle.
    const hip = 0.55;
    const turn = state.roll > 0 ? Math.PI * 2 * (1 - (1 - state.roll) * (1 - state.roll)) : 0;
    rig.rotation.x = turn;
    if (turn) {
      const lift = hip - hip * Math.cos(turn);
      const ahead = -hip * Math.sin(turn);
      rig.position.x += Math.sin(state.facing) * ahead;
      rig.position.z += Math.cos(state.facing) * ahead;
      rig.position.y += lift;
    }
    rig.userData.roll?.(state.roll);
    // The hand's own glow follows the wind-up, so a charge is visible on the body before it is fired.
    rig.userData.charge?.(state.charging ? state.charge : 0);
    const def = runner.def;
    rig.userData.animate?.({
      dt,
      speed: state.speed,
      maxSpeed: stats.runSpeed,
      move: def
        ? {
            id: def.id,
            progress: runner.progress,
            swing: Math.min(1, runner.frame / Math.max(def.frames.startup + def.frames.active, 1)),
          }
        : null,
    });
  }

  return { state, update, owner };
}
