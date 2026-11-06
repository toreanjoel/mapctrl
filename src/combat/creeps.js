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
// the resolver need nothing new. Its swing lands on the frame of its attack clip that the blow connects on
// (CFG.creep.swing, combat/swing.js), on every body inside the arc it covers at that frame, and it goes
// through the same resolver as a hero's cut (the `hit` it is given) — so the blow has the hero's hitstop and
// the camera's punch, and the Creep is held on the frame its own swing lands. A rolling hero's invulnerable
// ticks take it whole, and a guard raised in the last moment turns it (combat/deflect.js): the body is thrown
// out of its swing for the deflect's ticks (takeDeflect(), CFG.creep.deflect) instead of landing the blow.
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
import { contactSeconds, inSwing, swingBox } from './swing.js';
import { downShare, fallWind, pressOf, swingWind } from './creepWind.js';
import { enemyLine, enemyLineText } from '../game/enemyScale.js';
import { takeDamage } from '../cards/stats.js';
import { afflict } from '../game/afflict.js';
import { createCreepMind } from './creepMind.js';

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

// `hit` is where a swing that has landed goes: the page hands it the resolver (combat/resolve.js), so a
// Creep's blow is answered with the same hitstop, shake, number and ground ring as a hero's cut. Without one
// the swing still lands, straight on the body it caught. `asset` is a model already loaded
// (characters/creepModel.js), so a check can mount the real clips without the page's loader.
//
// What each one is worth comes from its line (game/enemyScale.js): its spot names a type and a level, and the
// line hands over health, damage, speed, def, armor and size, with whatever cards it drew already added on.
// `log` says the lines to the console as they are built, which is how a deck a foe drew is not a mystery.
export function createCreeps(scene, { groundAt = () => 0, obstacles = () => [], hit = null, asset = null, gust = null, log = true } = {}) {
  const config = CFG.creep;
  const list = [];
  const colliders = [];
  // the pack's tactics (combat/creepMind.js): slots round the hero, who may swing, where to stand
  const mind = createCreepMind(config.mind ?? {});

  for (const [index, spot] of config.spots.entries()) {
    const line = enemyLine(spot, index);
    if (log && typeof console !== 'undefined') console.info(`[enemy] ${enemyLineText(line)}`);
    const group = new THREE.Group();
    group.position.set(spot.x, groundAt(spot.x, spot.z), spot.z);
    scene.add(group);
    // The visuals hang off `pose`, so the reaction can shake, pop and lean them without moving the body.
    const pose = new THREE.Group();
    pose.name = 'creep-pose';
    group.add(pose);
    const standIn = buildCreepStandIn();
    pose.add(standIn);

    const collider = { x: spot.x, z: spot.z, r: line.radius };
    colliders.push(collider);

    const creep = {
      position: group.position,
      // The line it plays: its type, level, the cards it drew and the stats they came to.
      line,
      radius: line.radius,
      height: 1.8 * Number(line.scale ?? 1),
      armored: false,
      alive: true,
      // What its blows' damage numbers are drawn in, as a hero's are in its own colour.
      color: line.color ?? '#C2456A',
      // Its line, as the fight reads it: a blow is `damage`, a cut that lands loses `def` and then `armor`,
      // and it walks at `speed`.
      maxHealth: line.maxHealth,
      health: line.maxHealth,
      def: line.def,
      dr: line.dr ?? 0,
      armor: line.armor,
      damage: line.damage,
      speed: line.speed,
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
      // How long this body's fall was given (0 while it is standing), which is what its press on the grass is
      // measured against, and the gusts of the swing it is in the middle of.
      deathSeconds: 0,
      wind: [],
      windBeat: 0,

      takeHit({ damage, flash: seconds, flashFade = null, flashColor, knockback = 0, knockbackTicks = null, dirX = 0, dirZ = 0, vibrate = 0, reaction = 'flinch', poise = 10, dot = false }) {
        if (!creep.alive) return { killed: false };
        const react = CFG.creep.react ?? {};
        // The line's guard first: damage reduction (a share, from the cards it carries) takes its part, `def` is
        // taken off what is left, then the armor pool soaks the rest, and only then does health move. Armour is
        // spent, so a deck built on it survives a while and then stops.
        // What it is under first (game/afflict.js): vulnerable, a full poison stack, the shatter of a frozen body.
        let dealt = takeDamage(damage * afflict.taken(creep, { dot }), { def: creep.def, dr: creep.dr });
        if (creep.armor > 0) {
          const soaked = Math.min(creep.armor, dealt);
          creep.armor -= soaked;
          dealt -= soaked;
        }
        creep.health = Math.max(0, creep.health - dealt);
        afflict.bled(creep, dealt);
        creep.flash.flash(flashColor ?? CFG.combat.hitFlash ?? '#FFFFFF', seconds, flashFade);
        const lean = dot || CFG.feel?.reaction === false ? 0 : Number(react.lean ?? 0.14) * (reaction === 'flinch' ? 1 : 1.5);
        if (!dot) creep.react.hit({
          dirX, dirZ, facing: creep.facing, vibrate, lean, leanTicks: Number(react.leanTicks ?? 10),
          knockback: knockback / Math.max(0.1, Number(react.mass ?? 1)),
          knockbackTicks,
        });
        if (creep.health <= 0) {
          enter(creep, 'death');
          return { killed: true, dealt };
        }
        if (!dot && CFG.feel?.reaction !== false) {
          // The flinch over whatever the body is doing, already under way on this tick.
          creep.body?.flinch(Number(react.clipStart ?? 0.12), Number(react.clipWeight ?? 0.9) * (reaction === 'flinch' ? 1 : 1.2));
          creep.poise -= poise;
          if (creep.poise <= 0) {
            creep.poise = Number(react.poise ?? 15);
            enter(creep, 'hit', Number(react.ticks?.[reaction] ?? 14) / 60);
          }
        }
        return { killed: false, dealt };
      },

      // A swing turned off a perfect deflect (combat/resolve.js, combat/deflect.js): the blade rang and this
      // body is thrown out of whatever it was doing — its swing above all, which is the point of the parry.
      // It is held in the reaction for CFG.creep.deflect.ticks, the hit clip playing straight from its first
      // frame, and then stands off `cooldown` seconds before it swings again.
      takeDeflect({ dirX = 0, dirZ = 0 } = {}) {
        if (!creep.alive) return false;
        const def = CFG.creep.deflect ?? {};
        const seconds = Math.max(1, Number(def.ticks ?? 40)) / 60;
        // Freeze where the blade rang, as a hit does, so the two bodies stop together.
        creep.time.hold(Number(def.stop ?? 5));
        creep.flash.flash(def.flashColor ?? '#BFE9FF', 0.06);
        creep.react.hit({
          dirX,
          dirZ,
          facing: creep.facing,
          vibrate: Number(def.vibrate ?? 0.09),
          lean: Number(def.lean ?? 0.34),
          leanTicks: 14,
        });
        creep.poise = Number(CFG.creep.react?.poise ?? 15);
        creep.cooldown = Math.max(creep.cooldown, seconds + Number(def.cooldown ?? 1.2));
        enter(creep, 'stagger', seconds);
        return true;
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
  function mountBodies(loaded) {
    if (!loaded) return;
    for (const creep of list) {
      const body = mountCreep(loaded, { scale: creep.line.scale, tint: creep.line.tint });
      creep.pose.add(body.holder);
      creep.pose.remove(creep.standIn);
      creep.flash = createFlash(body.holder);
      body.outline();
      creep.body = body;
      creep.height = (loaded.box.max.y - loaded.box.min.y) * Number(creep.line.scale ?? 1);
      body.play(creep.state === 'dead' ? 'death' : creep.state === 'chase' ? 'walk' : 'idle', 0);
    }
  }
  if (asset) mountBodies(asset);
  else loadCreep().then(mountBodies);

  // What the swing is worth, as a move is worth it: the body's own line (`damage`), answered by the deck's
  // armour and DEF in game/battle.js, which is the only thing that knows what a card is. The blow is a heavy
  // one: it takes the turf under the body it lands on like one.
  const feelHit = CFG.combat.playerHit ?? {};
  const swingDef = { id: 'creepSwing', hit: 'heavy', damage: 0, falloff: 1, knockback: 0 };
  // The hero's own shove and hitstop (characters/hero.js reads CFG.combat.playerHit for both), so none is
  // asked for twice: the resolver's numbers would be scaled a second time on the way in.
  const swingEvent = {
    damage: 1,
    hitstop: Number(feelHit.hitstop ?? 6),
    knockback: 0,
    shake: Number(feelHit.shake ?? 0.08),
    shakeTicks: 8,
    flash: Number(feelHit.flash ?? 3),
  };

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
      creep.deathSeconds = creep.timer;
      creep.body?.play('death', 0);
      // The turf gives under it once, all the way round: the blades it was holding down are let go of as the
      // body goes over (combat/creepWind.js).
      pushWind(creep, fallWind(config.sing?.fall));
    } else if (state === 'hit') {
      // Held in the reaction: the additive flinch plays over the idle, so nothing snaps.
      creep.timer = seconds ?? (creep.body?.duration('hit') || CREEP_FALLBACK.hit);
      creep.body?.play('idle', 0.05);
    } else if (state === 'stagger') {
      // The deflect's reaction is the hit clip in full, not a flinch over an idle: the body is reeling, and
      // nothing it was about to do comes out of it.
      creep.timer = seconds ?? (creep.body?.duration('hit') || CREEP_FALLBACK.hit);
      creep.body?.play(creep.body?.duration('hit') ? 'hit' : 'idle', 0);
    } else if (state === 'attack') {
      creep.timer = creep.body?.duration(state) || CREEP_FALLBACK[state];
      creep.landed = false;
      // The wind of this swing, placed on the clip's own frames: the wind-up as the arm comes round, and the
      // blow at contact. Both are fired by the tick that reaches them, so they stay on the pose.
      creep.wind = swingWind(config.swing, config.sing, creep.body?.duration('attack') || 0);
      creep.windBeat = 0;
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
    creep.health = creep.maxHealth;
    creep.armor = creep.line.armor;
    creep.alive = true;
    creep.collider.r = creep.radius;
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
    // `hero` is where it stands: what the Creep walks at and turns to face; `who` the body itself.
    return { hero: best ? best.position ?? best : null, who: best, distance };
  }

  function step(creep, goal, dt) {
    const turn = Number(config.turn ?? 6) * dt;
    creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, goal), turn);
    // rooted: it turns to follow, but its feet stay where they are
    if (afflict.rooted(creep)) return;
    const speed = Number(creep.speed ?? 1.6) * dt;
    creep.position.x += Math.sin(creep.facing) * speed;
    creep.position.z += Math.cos(creep.facing) * speed;
    // Held by the room's walls and edge as a hero is, and kept off the other bodies (not itself).
    const others = [...obstacles(), ...colliders].filter((c) => c !== creep.collider && c.r > 0);
    resolveCollision(creep.position, creep.radius, others);
    creep.position.y = groundAt(creep.position.x, creep.position.z);
  }

  // Moving toward `goal` while facing `look`: the sidestep and the back-off round the ring (combat/creepMind.js).
  function edge(creep, goal, look, dt) {
    creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, look), Number(config.turn ?? 6) * dt);
    if (afflict.rooted(creep)) return;
    const dx = goal.x - creep.position.x, dz = goal.z - creep.position.z, d = Math.hypot(dx, dz) || 1;
    const speed = Math.min(d, Number(creep.speed ?? 1.6) * 0.8 * dt);
    creep.position.x += (dx / d) * speed;
    creep.position.z += (dz / d) * speed;
    const others = [...obstacles(), ...colliders].filter((c) => c !== creep.collider && c.r > 0);
    resolveCollision(creep.position, creep.radius, others);
    creep.position.y = groundAt(creep.position.x, creep.position.z);
  }

  // How far into the swing the clip is, in seconds: the attack action's own playhead, so the blow is on the
  // frame the hand is out. With no clip to play, the state's timer is the clip.
  function swingPlayed(creep) {
    const clip = creep.body?.duration('attack') ?? 0;
    if (clip > 0 && creep.body?.playing() === 'attack') return creep.body.time();
    const length = clip > 0 ? clip : CREEP_FALLBACK.attack;
    return Math.max(0, length - creep.timer);
  }

  // One gust, from where the body stands and the way it faces: the blades inside the wedge lean with it and
  // spring back. main.js owns the field, so the Creep only says what happened and where — nothing here knows
  // what grass is. A swing with no wind configured (`sing` empty) calls this with nothing and nothing happens.
  function pushWind(creep, beat) {
    if (!beat || !gust) return null;
    return gust({
      x: creep.position.x,
      z: creep.position.z,
      radius: beat.radius,
      strength: beat.strength,
      dir: creep.facing,
      arc: beat.arc,
    });
  }

  // The gusts of a swing still to come, fired on the tick that reaches each, in order. Read after the clip has
  // advanced, as the blow is, so a beat lands on the frame it was placed on rather than a tick late.
  function tickWind(creep) {
    const beats = creep.wind ?? [];
    while (creep.windBeat < beats.length && swingPlayed(creep) >= beats[creep.windBeat].at) {
      pushWind(creep, beats[creep.windBeat]);
      creep.windBeat += 1;
    }
  }

  // The blow itself: one per swing, on every body inside the arc at the contact frame. It goes through the
  // resolver when the page has one, and straight onto the body when it does not.
  function land(creep, targets) {
    creep.landed = true;
    const box = swingBox(config.swing, config.reach);
    const caught = targets.filter((target) => target?.takeHit && inSwing(creep, box, target));
    // Its own blow, not the room's: two foes of different types and levels hit for different numbers.
    // a weakened body hits for less (game/afflict.js)
    const blow = { ...swingDef, damage: Math.max(1, Math.round(creep.damage * afflict.dealt(creep))) };
    caught.forEach((target, index) => {
      const payload = {
        attacker: creep,
        target,
        def: blow,
        event: swingEvent,
        index,
        angle: creep.facing,
      };
      if (hit) hit(payload);
      else target.takeHit({ damage: blow.damage, dirX: Math.sin(creep.facing), dirZ: Math.cos(creep.facing) });
    });
    return caught.length;
  }

  // `heroes` are the bodies a Creep can go after (each with a position, and takeHit to be struck). `dt` is
  // the world's tick; each Creep runs on its own clock and stands still through its hitstop, shaking.
  function update(worldDt, heroes = []) {
    // the pack thinks first, all together: every Creep that is on a hero gets its slot and its permission
    const engaged = [];
    for (const creep of list) {
      if (!creep.alive || !(creep.state === 'chase' || creep.state === 'attack')) continue;
      const { who } = nearest(creep, heroes);
      if (who) engaged.push({ creep, hero: who });
    }
    mind.think(engaged, worldDt, Number(config.reach ?? 3));
    for (const creep of list) {
      creep.flash.update(worldDt);
      creep.react.update(worldDt, creep.time.frozen, creep.time.through);
      let dt = creep.time.take(worldDt);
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
        resolveCollision(creep.position, creep.radius, others);
        creep.position.y = groundAt(creep.position.x, creep.position.z);
      }
      creep.poise = Math.min(Number(config.react?.poise ?? 15), creep.poise + Number(config.react?.poiseRegen ?? 20) * dt);
      // What it is under (game/afflict.js): chill, slow and soak run its whole clock slower — the walk, the swing,
      // the clip — and a stun or a freeze stops it where it stands, a swing in the air dropped.
      const held = creep.alive && afflict.held(creep) > 0;
      dt = creep.alive ? dt * afflict.pace(creep) : dt;
      if (held && creep.state === 'attack') creep.landed = true;
      const wasX = creep.position.x;
      const wasZ = creep.position.z;
      creep.cooldown = Math.max(0, creep.cooldown - dt);
      creep.stagger = Math.max(0, creep.stagger - dt);
      creep.recoil = Math.max(0, (creep.recoil ?? 0) - dt);
      creep.timer -= dt;
      const { hero, distance } = nearest(creep, heroes);
      const home = Math.hypot(creep.position.x - creep.spot.x, creep.position.z - creep.spot.z);

      const think = !held || creep.state === 'death' || creep.state === 'dead';
      if (think) switch (creep.state) {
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
        case 'stagger':
          // Held in the reeling until the deflect's ticks are spent, then back after whoever it was after.
          if (creep.timer <= 0) enter(creep, hero && distance < config.aggro ? 'chase' : 'idle');
          break;
        case 'attack':
          if (hero) creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, hero), Number(config.turn ?? 6) * dt * 0.3);
          if (creep.timer <= 0) {
            creep.cooldown = Number(creep.line.cooldown ?? config.cooldown ?? 1.6);
            // step back out to the ring before coming in again (combat/creepMind.js)
            creep.recoil = Number(config.mind?.recoil ?? 0.7);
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
          } else {
            const plan = mind.plan(creep);
            const mayAttack = plan ? plan.mayAttack : true;
            // an opening (the hero's back to it) is taken sooner
            if (plan?.opening) creep.cooldown = Math.min(creep.cooldown, 0.25);
            const goal = plan?.goal ?? hero;
            const off = Math.hypot(goal.x - creep.position.x, goal.z - creep.position.z);
            if (distance <= config.reach && mayAttack) {
              creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, hero), Number(config.turn ?? 6) * dt);
              if (creep.cooldown <= 0) enter(creep, 'attack');
              else creep.body?.play('idle', 0.2);
            } else if (off > 0.4) {
              creep.body?.play('walk');
              // far from its slot it walks there head-on; close to the hero it keeps its eyes on it and edges
              // round sideways, so a body circling the ring is never turned away from what it is after
              if (distance > config.reach + 2.5) step(creep, goal, dt);
              else edge(creep, goal, hero, dt);
            } else {
              creep.facing = creepTurnToward(creep.facing, creepAngleTo(creep.position, hero), Number(config.turn ?? 6) * dt);
              creep.body?.play('idle', 0.2);
            }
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
      // The swing lands on the frame its clip connects on: the playhead is read after the clip has advanced,
      // so the blow comes on the first tick at or past the contact — half a frame at 60 Hz, not a whole
      // state's length late. Once per swing, and never when the state has already given up on it.
      if (creep.state === 'attack' && !creep.landed) {
        const contact = contactSeconds(config.swing, creep.body?.duration('attack') || 0);
        if (swingPlayed(creep) >= contact) land(creep, heroes);
      }
      // Its wind, on the same reading of the playhead: the wind-up and the blow are both on the clip.
      if (creep.state === 'attack') tickWind(creep);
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
    // Every Creep as a body in the world, for whatever has to answer it: the grass it holds down leans at
    // `radius` for `strength`, and the smoke is shoved at its vx/vz. A body that is going down and one that
    // is lying on the field are still bodies — they press a wider, softer patch that dims as they sink under
    // the blades — and only a body that has gone is left out (combat/creepWind.js).
    bodies() {
      const body = config.body ?? {};
      const out = [];
      for (const creep of list) {
        if (!creep.group.visible) continue;
        const press = pressOf(
          {
            state: creep.state,
            down: downShare({ state: creep.state, timer: creep.timer, seconds: creep.deathSeconds ?? 0 }),
            sunk: creep.state === 'dead' ? creep.sunk : 0,
          },
          body,
        );
        if (!(press.strength > 0.001)) continue;
        out.push({
          x: creep.position.x,
          z: creep.position.z,
          vx: creep.vx,
          vz: creep.vz,
          radius: press.radius,
          strength: press.strength,
          state: creep.state,
        });
      }
      return out;
    },
  };
}
