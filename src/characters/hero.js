// Hero movement, facing and data-driven moves for one player.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { turnToward } from '../core/math.js';
import { resolveCollision } from '../world/collide.js';
import { createMoveRunner } from '../combat/moves.js';

const LIGHTS = new Set(['light1', 'light2', 'light3']);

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
    cooldowns: { dash: 0, special: 0 },
  };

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
  let chain = 'light1';
  let chainTimer = 0;
  let heavyLatch = false;
  let lastWish = null;
  let wishMemory = 0;

  // A dash follows the held direction; the cursor only decides when nothing is held.
  function dashAngle(aimAngle, wishAngle) {
    const held = wishAngle ?? (wishMemory > 0 ? lastWish : null);
    if (held !== null) return held;
    return CFG.aim.dashTowardCursor && aimAngle !== null ? aimAngle : state.facing;
  }

  function startMove(id, aimAngle, wishAngle) {
    const angle = (id === 'dash' ? dashAngle(aimAngle, wishAngle) : aimAngle ?? wishAngle) ?? state.facing;
    state.facing = angle;
    const def = runner.start(id, owner);
    if (!def) return false;

    // The dash's scripted travel is its whole movement; every other move keeps momentum.
    if (id === 'dash') state.velocity.set(0, 0, 0);
    state.cooldowns[id] = def.cooldown ?? 0;
    chain = LIGHTS.has(id) ? def.next ?? 'light1' : 'light1';
    chainTimer = CFG.combat.comboWindow;
    return true;
  }

  // Dash, then special, then the queued light, then a held attack becoming the heavy lunge.
  function tryActions(input, aimAngle, wishAngle) {
    if (state.cooldowns.dash <= 0 && input.take('dash')) return startMove('dash', aimAngle, wishAngle);

    if (!CFG.combat.attacksEnabled) {
      input.take('attack');
      input.take('special');
      heavyLatch = input.held.attack;
      return false;
    }

    if (state.cooldowns.special <= 0 && input.take('special')) return startMove('special', aimAngle, wishAngle);
    if (input.take('attack')) return startMove(chain, aimAngle, wishAngle);

    if (!input.held.attack) heavyLatch = false;
    if (!heavyLatch && input.heldTime.attack >= CFG.combat.heavyHold) {
      heavyLatch = true;
      return startMove('heavy', aimAngle, wishAngle);
    }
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
    chainTimer = Math.max(0, chainTimer - dt);
    if (runner.def) chainTimer = CFG.combat.comboWindow;
    if (chainTimer <= 0) chain = 'light1';

    const aimAngle = aim.direction.lengthSq() > 1e-6 ? Math.atan2(aim.direction.x, aim.direction.y) : null;
    const wishAngle = input.wish.lengthSq() > 0.01 ? Math.atan2(input.wish.x, input.wish.y) : null;

    if (wishAngle !== null) {
      lastWish = wishAngle;
      wishMemory = stats.dash.wishMemory;
    } else {
      wishMemory = Math.max(0, wishMemory - dt);
    }

    if (runner.canAct()) tryActions(input, aimAngle, wishAngle);

    if (runner.def) {
      const dashing = runner.def.id === 'dash';
      if (dashing) state.velocity.set(0, 0, 0);
      runner.update(dt);
      // An attack keeps the held direction; the move's scripted travel adds on top.
      if (!dashing) steer(dt, input, CFG.combat.attackMove);
    } else {
      steer(dt, input, 1);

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

    rig.position.copy(state.position);
    rig.rotation.y = state.facing;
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
