// The Creeps: the first enemy. Each stands at its spot (CFG.creep.spots) idling until a hero comes within
// `aggro`, walks at the nearest one, swings when it is inside `reach`, flinches when struck, and dies when
// its health runs out — then sinks, and stands up again at its spot after `respawn` seconds. A Creep that
// wanders `leash` metres from its spot gives up and walks home.
//
// Every hit is answered on the tick it lands (CFG.creep.react): the flash, a shake along the blow while the
// body sits in its own hitstop (core/bodyTime.js), a squash pop, a lean away from the cut and an additive
// flinch laid over whatever it is doing, then the shove once the hitstop ends. Whether the hit also takes it
// OUT of what it is doing is its poise: each hit spends some, and when it runs out the swing or the walk is
// dropped and the body is held in the reaction for that reaction's ticks.
//
// It is a target as the dummies are (position, radius, height, takeHit, time), so the moveset, the aim and
// the resolver need nothing new. Its swing lands on a hero inside its reach at `strikeAt` of the clip; a
// rolling hero's invulnerable ticks take it whole.
//
// bodies() hands each one over as a body moving through the world — where it stands, how fast it is going —
// so the grass and the smoke answer an enemy walking exactly as they answer a hero (main.js feeds both).
//
// The body is the rigged model once characters/creepModel.js has it, and a plain stand-in until then (or
// for good, if the file is not there). Every state is timed by its clip's own length, so a longer download
// is a longer swing without a change here.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { cylinder, sphere, group } from '../render/primitives.js';
import { createFlash } from '../vfx/flash.js';
import { resolveCollision } from '../world/collide.js';
import { loadCreep, mountCreep } from '../characters/creepModel.js';
import { createBodyTime } from '../core/bodyTime.js';
import { createReaction } from './react.js';

// How long each one-shot lasts when there is no clip to time it.
const CREEP_FALLBACK = { attack: 1.0, hit: 0.4, death: 1.2 };

function buildCreepStandIn() {
  const body = group();
  body.add(cylinder(0.42, 0.5, 1.5, '#5b4a66', { position: [0, 0.75, 0] }));
  body.add(sphere(0.34, '#6e5a7c', { position: [0, 1.7, 0.08] }));
  return body;
}

const creepAngleTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const creepTurnToward = (angle, goal, step) => {
  const delta = Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle));
  return angle + THREE.MathUtils.clamp(delta, -step, step);
};

export function createCreeps(scene, { groundAt = () => 0, obstacles = () => [] } = {}) {
  const config = CFG.creep;
  const list = [];
  const colliders = [];

  for (const spot of config.spots) {
    const group = new THREE.Group();
    group.position.set(spot.x, groundAt(spot.x, spot.z), spot.z);
    scene.add(group);
    // The visuals hang off `pose`, so the reaction can shake, pop and lean them without moving the body.
    const pose = new THREE.Group();
    pose.name = 'creep-pose';
    group.add(pose);
    const standIn = buildCreepStandIn();
    pose.add(standIn);

    const collider = { x: spot.x, z: spot.z, r: config.radius };
    colliders.push(collider);

    const creep = {
      position: group.position,
      radius: config.radius,
      height: 1.8 * Number(config.scale ?? 1),
      armored: false,
      alive: true,
      health: config.health,
      group,
      pose,
      body: null,
      time: createBodyTime(),
      react: createReaction(pose),
      poise: Number(config.react?.poise ?? 15),
      // Whether this swing has landed yet.
      landed: false,
      flash: createFlash(standIn),
      state: 'idle',
      timer: 0,
      cooldown: 0,
      // Seconds left before a hit may take the body out of its swing again, and how far it went last frame.
      stagger: 0,
      vx: 0,
      vz: 0,
      facing: Math.PI,
      sunk: 0,

      takeHit({ damage, flash: seconds, flashFade = null, flashColor, knockback = 0, knockbackTicks = null, dirX = 0, dirZ = 0, vibrate = 0, reaction = 'flinch', poise = 10 }) {
        if (!creep.alive) return { killed: false };
        const react = CFG.creep.react ?? {};
        creep.health = Math.max(0, creep.health - damage);
        creep.flash.flash(flashColor ?? CFG.combat.hitFlash ?? '#FFFFFF', seconds, flashFade);
        const lean = CFG.feel?.reaction === false ? 0 : Number(react.lean ?? 0.14) * (reaction === 'flinch' ? 1 : 1.5);
        creep.react.hit({
          dirX, dirZ, facing: creep.facing, vibrate, lean, leanTicks: Number(react.leanTicks ?? 10),
          knockback: knockback / Math.max(0.1, Number(react.mass ?? 1)),
          knockbackTicks,
        });
        if (creep.health <= 0) {
          enter(creep, 'death');
          return { killed: true };
        }
        if (CFG.feel?.reaction !== false) {
          // The flinch over whatever the body is doing, already under way on this tick.
          creep.body?.flinch(Number(react.clipStart ?? 0.12), Number(react.clipWeight ?? 0.9) * (reaction === 'flinch' ? 1 : 1.2));
          creep.poise -= poise;
          if (creep.poise <= 0) {
            creep.poise = Number(react.poise ?? 15);
            enter(creep, 'hit', Number(react.ticks?.[reaction] ?? 14) / 60);
          }
        }
        return { killed: false };
      },
    };
    creep.facing = creepAngleTo(group.position, { x: 0, z: 0 });
    group.rotation.y = creep.facing;
    creep.standIn = standIn;
    creep.spot = spot;
    creep.collider = collider;
    list.push(creep);
  }

  // The rigged model in place of each stand-in, once it has loaded.
  loadCreep().then((asset) => {
    if (!asset) return;
    for (const creep of list) {
      const body = mountCreep(asset);
      creep.pose.add(body.holder);
      creep.pose.remove(creep.standIn);
      creep.flash = createFlash(body.holder);
      body.outline();
      creep.body = body;
      creep.height = (asset.box.max.y - asset.box.min.y) * Number(config.scale ?? 1);
      body.play(creep.state === 'dead' ? 'death' : creep.state === 'chase' ? 'walk' : 'idle', 0);
    }
  });

  // Every state change starts its clip on that frame. The one-shots — the swing, the flinch, the death — cut
  // straight from whatever was playing, so a hit lands and the arm drops at once, or the body is dying the
  // frame its health runs out rather than easing in from the middle of an idle. Only the loops crossfade,
  // and only briefly, so a walk that starts and stops does not snap.
  function enter(creep, state, seconds = null) {
    creep.state = state;
    if (state === 'death') {
      creep.alive = false;
      creep.collider.r = 0;
      creep.timer = creep.body?.duration('death') || CREEP_FALLBACK.death;
      creep.body?.play('death', 0);
    } else if (state === 'hit') {
      // Held in the reaction: the additive flinch plays over the idle, so nothing snaps.
      creep.timer = seconds ?? (creep.body?.duration('hit') || CREEP_FALLBACK.hit);
      creep.body?.play('idle', 0.05);
    } else if (state === 'attack') {
      creep.timer = creep.body?.duration(state) || CREEP_FALLBACK[state];
      creep.landed = false;
      creep.body?.play(state, 0);
    } else if (state === 'chase' || state === 'home') {
      creep.body?.play('walk', 0.1);
    } else if (state === 'idle') {
      creep.body?.play('idle', 0.15);
    }
  }

  function respawn(creep) {
    const { spot } = creep;
    creep.position.set(spot.x, groundAt(spot.x, spot.z), spot.z);
    creep.health = config.health;
    creep.alive = true;
    creep.collider.r = config.radius;
    creep.sunk = 0;
    creep.cooldown = 0;
    creep.group.visible = true;
    enter(creep, 'idle');
  }

  // The nearest hero, and how far.
  function nearest(creep, heroes) {
    let best = null;
    let distance = Infinity;
    for (const hero of heroes) {
      const at = hero.position ?? hero;
      const d = Math.hypot(at.x - creep.position.x, at.z - creep.position.z);
      if (d < distance) {
        distance = d;
        best = hero;
      }
    }
    // `hero` is where it stands (what the Creep walks at), `owner` the body itself (what its swing strikes).
    return { hero: best ? best.position ?? best : null, owner: best, distance };
  }

  function step(creep, goal, dt) {
    const turn = Number(config.turn ?? 6) * dt;
    creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, goal), turn);
    const speed = Number(config.speed ?? 1.6) * dt;
    creep.position.x += Math.sin(creep.facing) * speed;
    creep.position.z += Math.cos(creep.facing) * speed;
    // Held by the room's walls and edge as a hero is, and kept off the other bodies (not itself).
    const others = [...obstacles(), ...colliders].filter((c) => c !== creep.collider && c.r > 0);
    resolveCollision(creep.position, config.radius, others);
    creep.position.y = groundAt(creep.position.x, creep.position.z);
  }

  // The swing landing: once per swing, at `strikeAt` of it, on the hero inside its reach and in front.
  function land(creep, hero) {
    const duration = creep.body?.duration('attack') || CREEP_FALLBACK.attack;
    if (creep.landed || 1 - creep.timer / duration < Number(config.strikeAt ?? 0.45)) return;
    creep.landed = true;
    if (!hero?.takeHit) return;
    const at = hero.position;
    const dx = at.x - creep.position.x;
    const dz = at.z - creep.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - creep.facing), Math.cos(Math.atan2(dx, dz) - creep.facing)));
    if (d > config.reach + (hero.radius ?? 0.5) || off > 1.2) return;
    hero.takeHit({
      dirX: dx / d,
      dirZ: dz / d,
      knockback: Number(CFG.combat.playerHit?.knockback ?? 0.8),
      // What the swing is worth before the body's own guard: the deck's armour and DEF are answered in
      // game/battle.js, which is the only thing that knows what a card is.
      damage: Number(config.damage ?? 9),
    });
  }

  // `heroes` are the bodies a Creep can go after (each with a position, and takeHit to be struck). `dt` is
  // the world's tick; each Creep runs on its own clock and stands still through its hitstop, shaking.
  function update(worldDt, heroes = []) {
    for (const creep of list) {
      creep.flash.update(worldDt);
      creep.react.update(worldDt, creep.time.frozen, creep.time.through);
      const dt = creep.time.take(worldDt);
      if (dt <= 0) {
        creep.vx = 0;
        creep.vz = 0;
        continue;
      }
      const shove = creep.react.knock(dt, false);
      if (shove && creep.alive) {
        creep.position.x += shove.x;
        creep.position.z += shove.z;
        const others = [...obstacles(), ...colliders].filter((c) => c !== creep.collider && c.r > 0);
        resolveCollision(creep.position, config.radius, others);
        creep.position.y = groundAt(creep.position.x, creep.position.z);
      }
      creep.poise = Math.min(Number(config.react?.poise ?? 15), creep.poise + Number(config.react?.poiseRegen ?? 20) * dt);
      const wasX = creep.position.x;
      const wasZ = creep.position.z;
      creep.cooldown = Math.max(0, creep.cooldown - dt);
      creep.stagger = Math.max(0, creep.stagger - dt);
      creep.timer -= dt;
      const { hero, owner, distance } = nearest(creep, heroes);
      const home = Math.hypot(creep.position.x - creep.spot.x, creep.position.z - creep.spot.z);

      switch (creep.state) {
        case 'death':
          if (creep.timer <= 0) creep.state = 'dead';
          break;
        case 'dead':
          // Sinks through the floor over a second, then waits out the rest of the respawn hidden.
          creep.sunk += dt;
          creep.position.y = groundAt(creep.position.x, creep.position.z) - Math.min(1, creep.sunk) * Number(config.sink ?? 1.2);
          if (creep.sunk > 1) creep.group.visible = false;
          if (creep.sunk > Number(config.respawn ?? 6)) respawn(creep);
          break;
        case 'hit':
          if (creep.timer <= 0) enter(creep, hero && distance < config.aggro ? 'chase' : 'idle');
          break;
        case 'attack':
          land(creep, owner);
          if (hero) creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, hero), Number(config.turn ?? 6) * dt * 0.3);
          if (creep.timer <= 0) {
            creep.cooldown = Number(config.cooldown ?? 1.6);
            enter(creep, 'chase');
          }
          break;
        case 'home':
          if (hero && distance < config.aggro && home < config.leash * 0.5) enter(creep, 'chase');
          else if (home < 0.3) enter(creep, 'idle');
          else step(creep, creep.spot, dt);
          break;
        case 'chase':
          if (!hero || distance > config.aggro * 1.5 || home > config.leash) {
            enter(creep, 'home');
          } else if (distance <= config.reach) {
            creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, hero), Number(config.turn ?? 6) * dt);
            if (creep.cooldown <= 0) enter(creep, 'attack');
            else creep.body?.play('idle', 0.2);
          } else {
            creep.body?.play('walk');
            step(creep, hero, dt);
          }
          break;
        default:
          if (hero && distance < config.aggro) enter(creep, 'chase');
      }

      creep.group.rotation.y = creep.facing;
      creep.collider.x = creep.position.x;
      creep.collider.z = creep.position.z;
      // How fast it covered the ground this frame, for the smoke it walks through. Read from the distance
      // moved, not a stored velocity, so a Creep shoved home by collision still stirs what it crosses.
      creep.vx = dt > 0 ? (creep.position.x - wasX) / dt : 0;
      creep.vz = dt > 0 ? (creep.position.z - wasZ) / dt : 0;
      creep.body?.update(dt);
    }
  }

  return {
    list,
    colliders,
    update,
    // The ones that can be struck now.
    targets() {
      return list.filter((creep) => creep.alive);
    },
    // The living ones as bodies in the world, for whatever has to answer them: the grass they walk through
    // leans at `radius` for `push` strength, and the smoke is shoved at their vx/vz. A dead or a sinking one
    // is not standing in anything, so it is left out.
    bodies() {
      const body = config.body ?? {};
      return list
        .filter((creep) => creep.alive)
        .map((creep) => ({
          x: creep.position.x,
          z: creep.position.z,
          vx: creep.vx,
          vz: creep.vz,
          radius: Number(body.radius ?? 1.3),
          strength: Number(body.push ?? 1.2),
        }));
    },
  };
}
