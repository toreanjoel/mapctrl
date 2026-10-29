// The Creeps: the first enemy. Each stands at its spot (CFG.creep.spots) idling until a hero comes within
// `aggro`, walks at the nearest one, swings when it is inside `reach`, flinches when struck, and dies when
// its health runs out — then sinks, and stands up again at its spot after `respawn` seconds. A Creep that
// wanders `leash` metres from its spot gives up and walks home.
//
// A flinch is a punctuation, not a stutter: a hit always flashes, numbers and shoves, but it only takes the
// body out of what it is doing when the cut is a heavy one, or when the body is already mid-swing and the
// arm is open. A light combo laid on inside the window is a flash and nothing else, so the swing the Creep
// was in finishes.
//
// It is a target as the dummies are (position, radius, height, takeHit), so the moveset, the aim and the
// resolver need nothing new. Its swing hurts nobody yet: the heroes have no health to take.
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
    const standIn = buildCreepStandIn();
    group.add(standIn);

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
      body: null,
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

      takeHit({ damage, flash: seconds, hit }) {
        if (!creep.alive) return { killed: false };
        creep.health = Math.max(0, creep.health - damage);
        creep.flash.flash(CFG.combat.hitFlash ?? '#FF5FA8', seconds);
        if (creep.health <= 0) {
          enter(creep, 'death');
          return { killed: true };
        }
        // What takes the body out of what it is doing: a heavy cut — the right button's spin, or the chain's
        // finisher — and any cut at all while it is mid-swing, because the arm is committed and so the arm is
        // open. A light cut into a standing or a flinching body only flashes and counts, so hacking at it
        // does not freeze it in a hit clip that restarts on every cut. The flash, the numbers and the shake
        // above are every hit, whatever this decides.
        const swinging = creep.state === 'attack';
        if ((hit === 'heavy' || swinging) && creep.stagger <= 0 && creep.state !== 'hit') {
          enter(creep, 'hit');
          creep.stagger = Number(CFG.creep.stagger ?? 1.4);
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
      creep.group.add(body.holder);
      creep.group.remove(creep.standIn);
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
  function enter(creep, state) {
    creep.state = state;
    if (state === 'death') {
      creep.alive = false;
      creep.collider.r = 0;
      creep.timer = creep.body?.duration('death') || CREEP_FALLBACK.death;
      creep.body?.play('death', 0);
    } else if (state === 'hit' || state === 'attack') {
      creep.timer = creep.body?.duration(state) || CREEP_FALLBACK[state];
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
      const d = Math.hypot(hero.x - creep.position.x, hero.z - creep.position.z);
      if (d < distance) {
        distance = d;
        best = hero;
      }
    }
    return { hero: best, distance };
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

  // `heroes` are the positions of the bodies a Creep can go after.
  function update(dt, heroes = []) {
    for (const creep of list) {
      creep.flash.update(dt);
      const wasX = creep.position.x;
      const wasZ = creep.position.z;
      creep.cooldown = Math.max(0, creep.cooldown - dt);
      creep.stagger = Math.max(0, creep.stagger - dt);
      creep.timer -= dt;
      const { hero, distance } = nearest(creep, heroes);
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
