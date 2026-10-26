// Hero movement, facing, the blade and the roll, for one player.
//
// The Vagrant fights with a curved blade and nothing else. The attack key chains three light cuts — each
// press inside CFG.combat.comboWindow of the last carries the chain on, and a pause starts it again from
// the first — and held past CFG.combat.heavyHold it becomes the heavy lunge, once per hold. The special
// (the right button, K or E) is a spin through everything round the body, on its own cooldown. Space rolls.
// Every move is data (CFG.moves.vagrant, combat/moveset.js) run by combat/moves.js, and the body keeps
// steering while a cut plays out, at CFG.combat.attackMove of its pace.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { turnToward } from '../core/math.js';
import { resolveCollision } from '../world/collide.js';
import { createMoveRunner } from '../combat/moves.js';

const LIGHTS = new Set(['light1', 'light2', 'light3', 'light4']);

// How far through its current phase a move is, 0 to 1: the startup, then the active frames, then recovery.
function phaseShare(frames, frame) {
  const { startup, active, recovery } = frames;
  if (frame < startup) return startup > 0 ? frame / startup : 1;
  if (frame < startup + active) return active > 0 ? (frame - startup) / active : 1;
  return recovery > 0 ? Math.min(1, (frame - startup - active) / recovery) : 1;
}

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
    // How far through the roll the body is, 0 to 1; 0 when not rolling.
    roll: 0,
    cooldowns: { roll: 0, special: 0 },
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
  // The light the next press starts, and how long the chain stays open for it.
  let chain = 'light1';
  let chainTimer = 0;
  // Set when a hold has become the heavy lunge, so one long press is one lunge and not a string of them.
  let heavyLatch = false;
  // Attacks pressed while a move is still playing wait for it: every swing plays to its end, and the
  // presses that came during it start the next ones in turn, up to QUEUE_MAX of them — four quick clicks
  // are the whole four-cut combo.
  const QUEUE_MAX = 3;
  let queued = [];
  let sinceMove = 0;
  let lastWish = null;
  let wishMemory = 0;

  // A roll follows the held direction; the cursor only decides when nothing is held.
  function rollAngle(aimAngle, wishAngle) {
    const held = wishAngle ?? (wishMemory > 0 ? lastWish : null);
    if (held !== null) return held;
    return CFG.aim.dashTowardCursor && aimAngle !== null ? aimAngle : state.facing;
  }

  function startMove(id, aimAngle, wishAngle) {
    const angle = (id === 'roll' ? rollAngle(aimAngle, wishAngle) : aimAngle ?? wishAngle) ?? state.facing;
    state.facing = angle;
    const def = runner.start(id, owner);
    if (!def) return false;

    // The roll's scripted travel is its whole movement; every other move keeps momentum.
    if (id === 'roll') state.velocity.set(0, 0, 0);
    state.cooldowns[id] = def.cooldown ?? 0;
    // A light hands the chain on to the one after it; anything else starts it again from the first.
    chain = LIGHTS.has(id) ? def.next ?? 'light1' : 'light1';
    chainTimer = CFG.combat.comboWindow;
    return true;
  }

  // Roll, then the spin, then the next light in the chain, then a held attack becoming the heavy lunge.
  function tryActions(input, aimAngle, wishAngle) {
    if (state.cooldowns.roll <= 0 && input.take('dash')) {
      queued = [];
      return startMove('roll', aimAngle, wishAngle);
    }

    if (!CFG.combat.attacksEnabled) {
      input.take('attack');
      input.take('special');
      input.take('alt');
      queued = [];
      heavyLatch = input.held.attack;
      return false;
    }

    // A press waiting from the last move counts as a press now.
    const press = (key) => {
      if (queued[0] === key) {
        queued.shift();
        return true;
      }
      return !queued.length && input.take(key);
    };
    if (press('special') && state.cooldowns.special <= 0) return startMove('special', aimAngle, wishAngle);
    if (press('alt')) return startMove('kick', aimAngle, wishAngle);
    if (press('attack')) return startMove(chain, aimAngle, wishAngle);
    if (!input.held.attack) heavyLatch = false;
    if (!heavyLatch && input.heldTime.attack >= CFG.combat.heavyHold) {
      heavyLatch = true;
      return startMove('heavy', aimAngle, wishAngle);
    }
    return false;
  }

  // Input-driven travel; scale below 1 slows the body while a move runs instead of rooting it.
  // The walk and run speeds: the rigged model's own, when it has them — the ground speed its walk and run
  // clips were made at, so the feet keep to the ground with the clips played at their own speed — and the
  // panel's otherwise.
  const paceOf = (sprint) => (sprint
    ? rig.userData.paces?.run ?? stats.runSpeed
    : rig.userData.paces?.walk ?? stats.walkSpeed);

  function steer(dt, input, scale) {
    const top = paceOf(input.sprint) * scale;
    wish.set(input.wish.x, 0, input.wish.y);
    const moving = wish.lengthSq() > 0.01;
    wanted.copy(wish).multiplyScalar(top);

    const ramp = Math.max(moving ? stats.accelTime : stats.decelTime, 1e-3);
    const rate = (moving ? paceOf(input.sprint) : paceOf(true)) / ramp;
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
    // The chain stays open while a move plays and for the combo window after it; then it starts over.
    chainTimer = Math.max(0, chainTimer - dt);
    if (runner.def) chainTimer = CFG.combat.comboWindow;
    if (chainTimer <= 0) chain = 'light1';
    // How long the body has stood free of a move: queued attacks wait out the pause between cuts.
    sinceMove = runner.def ? 0 : sinceMove + dt;

    const aimAngle = aim.direction.lengthSq() > 1e-6 ? Math.atan2(aim.direction.x, aim.direction.y) : null;
    const wishAngle = input.wish.lengthSq() > 0.01 ? Math.atan2(input.wish.x, input.wish.y) : null;

    if (wishAngle !== null) {
      lastWish = wishAngle;
      wishMemory = stats.roll.wishMemory;
    } else {
      wishMemory = Math.max(0, wishMemory - dt);
    }

    const breathing = queued.length > 0 && sinceMove < Number(CFG.combat.chainDelay ?? 0);
    if (!runner.def && breathing) {
      // The pause between cuts: the roll still answers, and further presses join the queue.
      if (state.cooldowns.roll <= 0 && input.take('dash')) {
        queued = [];
        startMove('roll', aimAngle, wishAngle);
      } else {
        for (const key of ['attack', 'special', 'alt']) {
          if (input.take(key) && queued.length < QUEUE_MAX) queued.push(key);
        }
      }
      chainTimer = CFG.combat.comboWindow;
    } else if (!runner.def) {
      tryActions(input, aimAngle, wishAngle);
    } else {
      // Mid-move: the roll may cut a swing's follow-through short (a dodge is never locked out once the
      // blade has landed); anything else pressed now waits for the swing to finish.
      if (runner.canAct() && state.cooldowns.roll <= 0 && input.take('dash')) {
        queued = [];
        startMove('roll', aimAngle, wishAngle);
      } else {
        for (const key of ['attack', 'special', 'alt']) {
          if (input.take(key) && queued.length < QUEUE_MAX) queued.push(key);
        }
      }
    }

    if (runner.def) {
      const rolling = runner.def.id === 'roll';
      if (rolling) state.velocity.set(0, 0, 0);
      runner.update(dt);
      // An attack keeps the held direction; the move's scripted travel adds on top.
      if (!rolling) steer(dt, input, CFG.combat.attackMove);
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
    state.roll = state.move === 'roll' ? runner.progress : 0;

    rig.position.copy(state.position);
    rig.rotation.y = state.facing;
    // The roll: one full forward turn about the hips, eased so it tucks fast and comes up slow. Turning
    // the rig about its feet would swing the head through the floor, so the pivot is lifted to `hip` by
    // moving the rig the other way round the same circle.
    // A rigged body that carries its own roll clip tumbles in the clip instead (characters/vagrantModel.js).
    const hip = 0.55;
    const turn = state.roll > 0 && !rig.userData.ownsRoll ? Math.PI * 2 * (1 - (1 - state.roll) * (1 - state.roll)) : 0;
    rig.rotation.x = turn;
    if (turn) {
      const lift = hip - hip * Math.cos(turn);
      const ahead = -hip * Math.sin(turn);
      rig.position.x += Math.sin(state.facing) * ahead;
      rig.position.z += Math.cos(state.facing) * ahead;
      rig.position.y += lift;
    }
    rig.userData.roll?.(state.roll);
    const def = runner.def;
    rig.userData.animate?.({
      dt,
      speed: state.speed,
      maxSpeed: paceOf(true),
      // `phase` is startup, active or recovery and `t` how far through that phase the move is, 0 to 1, so
      // a body can wind up, cut and come back to its guard on the move's own frames.
      move: def
        ? {
            id: def.id,
            progress: runner.progress,
            swing: Math.min(1, runner.frame / Math.max(def.frames.startup + def.frames.active, 1)),
            phase: runner.phase,
            t: phaseShare(def.frames, runner.frame),
          }
        : null,
    });
  }

  return { state, update, owner };
}
