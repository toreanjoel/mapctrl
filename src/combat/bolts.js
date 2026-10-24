// The bolt the Vagrant's shot leaves behind: a small white-hot head in a capsule of the thrower's own
// colour, a tracer behind it and a real point light, stopped by the first wall or dummy it meets.
//
// It is a pool. Every bolt is a slot, handed out and taken back; firing one moves it to the hand and sets
// it going, so nothing allocates while a fight is running. What it looks like — the flash it leaves the
// hand in, its head and tracer, and the way it ends — is vfx/boltFx.js, drawn in one call by vfx/glow.js.
//
// A bolt never just disappears. It lands on a wall in a flare and a spray of sparks thrown back off the
// wall's face; it lands on a body and splits, its fragments carrying on past; one that runs out of flight
// fizzles into embers. The light it carried stays at that spot, flares and dies over `bolt.flash` seconds,
// so the hit lights the wall it landed on. And it cuts a tunnel through the ground smoke as it flies.
//
// The light is the expensive part: each one is a real point light, and every lit material in the scene
// pays for the count in its shader. So the pool of lights is short — `CFG.bolt.lights` of them — and the
// bolt that gets one is the newest: the shots a player is actually watching.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { roomCollision } from '../world/collide.js';
import { smokeLights, smokeStir } from '../render/smokeStir.js';
import { createBoltFx } from '../vfx/boltFx.js';
import { boltStats, muzzlePoint, pointInBox, wallNormal } from './boltPlan.js';

// The longest step a bolt takes between contact tests, in metres: at 30 m/s and 60 frames that is three
// tests a frame, so no wall is thin enough to be stepped over.
const STEP = 0.2;

export function createBolts({ scene, color, onHit, onImpact, targets, glow }) {
  const cfg = CFG.bolt;
  const fx = createBoltFx(glow, color);
  const teamColor = new THREE.Color(color);

  const pool = [];
  for (let i = 0; i < Math.max(1, Math.round(cfg.pool)); i += 1) {
    pool.push({
      alive: false,
      pos: new THREE.Vector3(),
      last: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      life: 0,
      age: 0,
      travelled: 0,
      shed: 0,
      stats: null,
      light: null,
    });
  }

  // The lights, on their own list: a bolt borrows one while it flies, and leaves it at the spot it ended
  // to flare and die out. `fade` is that afterglow: seconds left, out of `fadeLife`, from `peak`.
  const lights = [];
  for (let i = 0; i < Math.max(0, Math.round(cfg.lights)); i += 1) {
    const light = new THREE.PointLight(teamColor, 0, cfg.lightRange, 1.4);
    light.visible = false;
    scene.add(light);
    lights.push({ light, holder: null, fade: 0, fadeLife: 0, peak: 0 });
  }

  let next = 0;
  let lightTurn = 0;

  function takeLight(bolt) {
    if (!lights.length) return;
    // A free light first, then one that is only fading, then — every light flying — the next in turn,
    // so a burst of shots lights the air rather than piling every light on the last bolt fired.
    const entry =
      lights.find((candidate) => !candidate.holder && candidate.fade <= 0) ??
      lights.find((candidate) => !candidate.holder) ??
      lights[lightTurn++ % lights.length];
    if (entry.holder) entry.holder.light = null;
    entry.holder = bolt;
    entry.fade = 0;
    entry.light.visible = true;
    entry.light.position.copy(bolt.pos);
    bolt.light = entry;
  }

  // The bolt lets go of its light where it ended: the light stays there, flares to `peak` and fades.
  function leaveLight(bolt, peak, life) {
    const entry = bolt.light;
    if (!entry) return;
    entry.holder = null;
    entry.fade = life;
    entry.fadeLife = life;
    entry.peak = peak;
    entry.light.position.copy(bolt.pos);
    bolt.light = null;
  }

  function retire(bolt) {
    bolt.alive = false;
    leaveLight(bolt, 0, 0.0001);
  }

  function shotStir() {
    return Math.max(0, Number(CFG.smoke?.stir?.shot ?? 1));
  }

  // `power` 0..1 from the charge, `dir` the facing in radians, `position` the body's feet.
  function fire({ position, facing, power = 1, owner = null, move = null }) {
    const stats = boltStats(power);
    const bolt = pool[next++ % pool.length];
    retire(bolt);

    const at = muzzlePoint(position, facing);
    bolt.pos.set(at.x, at.y, at.z);
    bolt.last.copy(bolt.pos);
    bolt.dir.set(Math.sin(facing), 0, Math.cos(facing));
    bolt.vel.copy(bolt.dir).multiplyScalar(stats.speed);
    bolt.life = stats.life;
    bolt.age = 0;
    bolt.travelled = 0;
    bolt.shed = 0;
    bolt.stats = stats;
    bolt.owner = owner ?? { position: { x: at.x, z: at.z }, color };
    bolt.move = move ?? { damage: CFG.bolt.damage, hit: 'light' };
    bolt.alive = true;
    takeLight(bolt);
    if (bolt.light) {
      bolt.light.light.color.copy(teamColor);
      bolt.light.light.intensity = stats.light;
      bolt.light.light.distance = Number(cfg.lightRange) || 7;
    }
    fx.muzzle(at, bolt.dir, stats.power);
    // The shot shoves the smoke in front of the hand and blows a little of it out.
    const stir = shotStir();
    smokeStir().stamp({
      x: at.x, z: at.z, radius: 0.9 + 0.6 * stats.power, out: 1.2 * stir,
      alongX: bolt.dir.x * 3 * stir, alongZ: bolt.dir.z * 3 * stir, clear: 0.25 * stats.power * stir,
    });
    return bolt;
  }

  // What a bolt stopped on, or null. A dummy is a cylinder on the ground; a wall is a box in the room's
  // own set, so the bolt is stopped by exactly what stops a body.
  function contact(bolt) {
    const boxes = roomCollision().boxes ?? [];
    for (const box of boxes) {
      if (pointInBox(bolt.pos, box, bolt.stats.radius)) return { kind: 'wall', box };
    }
    for (const target of targets()) {
      if (!target.alive) continue;
      const dx = bolt.pos.x - target.position.x;
      const dz = bolt.pos.z - target.position.z;
      const reach = bolt.stats.radius + target.radius;
      if (dx * dx + dz * dz > reach * reach) continue;
      if (bolt.pos.y > target.height + 0.4) continue;
      return { kind: 'body', target };
    }
    return null;
  }

  const normal = new THREE.Vector3();

  // The bolt has met something: the look of it, the push it gives the smoke, the damage if it was a body,
  // and its light left at the spot to flare and fade.
  function land(bolt, hit) {
    const p = bolt.stats.power;
    const sparks = Math.round(Math.max(0, Number(cfg.sparks) || 0) * (0.4 + 0.6 * p));
    const stir = shotStir();
    if (hit.kind === 'wall') {
      const face = wallNormal(bolt.pos, hit.box);
      normal.set(face.x, 0, face.z);
      // Back the bolt out onto the wall's face, so the flash sits on the stone and not inside it.
      bolt.pos.addScaledVector(bolt.dir, -bolt.stats.radius * 0.8);
      fx.burst(bolt, normal, sparks, 0.55);
    } else {
      normal.set(bolt.pos.x - hit.target.position.x, 0, bolt.pos.z - hit.target.position.z).normalize();
      fx.burst(bolt, normal, Math.round(sparks * 0.6), 0.75);
      fx.split(bolt, Math.max(0, Math.round(Number(cfg.split) || 0)));
      onHit?.({
        attacker: bolt.owner,
        target: hit.target,
        def: {
          damage: bolt.move.damage * p,
          hit: bolt.move.hit ?? 'light',
          knockback: 0.8 + 1.4 * p,
        },
        index: 0,
      });
    }
    // The hit blows a hole in the smoke, thrown back off a wall and on through a body.
    const push = hit.kind === 'wall' ? normal : bolt.dir;
    smokeStir().stamp({
      x: bolt.pos.x, z: bolt.pos.z, radius: 1.4 + 1.4 * p, out: 3.5 * p * stir,
      alongX: push.x * 2.2 * stir, alongZ: push.z * 2.2 * stir, clear: Math.min(1, 0.85 * p * stir),
    });
    leaveLight(bolt, bolt.stats.light * Math.max(1, Number(cfg.flare) || 1), Math.max(0.05, Number(cfg.flash) || 0.22));
    bolt.alive = false;
    onImpact?.({ kind: hit.kind, x: bolt.pos.x, y: bolt.pos.y, z: bolt.pos.z, dir: bolt.dir, power: p });
  }

  function update(dt) {
    const stir = smokeStir();
    const stirShot = shotStir();
    for (const bolt of pool) {
      if (!bolt.alive) continue;
      bolt.last.copy(bolt.pos);
      bolt.age += dt;
      bolt.life -= dt;

      // Stepped, so a fast bolt is tested every STEP metres and stops at the first thing it meets.
      const distance = bolt.stats.speed * dt;
      const steps = Math.max(1, Math.ceil(distance / STEP));
      let hit = null;
      for (let k = 0; k < steps && !hit; k += 1) {
        bolt.pos.addScaledVector(bolt.vel, dt / steps);
        bolt.travelled += distance / steps;
        hit = contact(bolt);
      }

      // The tunnel it cuts through the smoke, and the air it drags along its line.
      stir.line({
        ax: bolt.last.x, az: bolt.last.z, bx: bolt.pos.x, bz: bolt.pos.z,
        radius: 0.45 + 0.35 * bolt.stats.power, drag: bolt.stats.speed * 0.1 * stirShot, clear: 0.6 * stirShot,
      });

      if (hit) {
        land(bolt, hit);
        continue;
      }
      if (bolt.life <= 0) {
        fx.fizzle(bolt);
        leaveLight(bolt, bolt.light ? bolt.light.light.intensity : 0, 0.15);
        bolt.alive = false;
        continue;
      }

      if (bolt.light) {
        bolt.light.light.position.copy(bolt.pos);
        // A flare as it leaves the hand, settled within the first twentieth of a second.
        bolt.light.light.intensity = bolt.stats.light * (1 + 1.6 * Math.exp(-bolt.age / 0.05));
      }
      // A thin shower of motes shed along the way, more of them on a charged shot.
      bolt.shed -= dt;
      if (bolt.shed <= 0) {
        bolt.shed = 0.035 / (0.5 + bolt.stats.power);
        fx.shed(bolt);
      }
      fx.flight(bolt);
    }

    // The lights left behind: from their peak they fall away as (1 - t)², then go dark.
    for (const entry of lights) {
      if (entry.holder || entry.fade <= 0) continue;
      entry.fade -= dt;
      const t = 1 - Math.max(0, entry.fade) / entry.fadeLife;
      entry.light.intensity = entry.peak * (1 - t) * (1 - t);
      if (entry.fade <= 0) {
        entry.light.intensity = 0;
        entry.light.visible = false;
      }
    }

    // Each light also glows in the smoke round it, at its share of a full-charge bolt's light. The last
    // smoke slot is left to the charging hand, which main.js writes.
    const full = Math.max(0.001, Number(cfg.light) || 1);
    for (let i = 0; i < smokeLights.length - 1; i += 1) {
      const entry = lights[i];
      const slot = smokeLights[i];
      if (!entry || !entry.light.visible) {
        slot.power = 0;
        continue;
      }
      slot.x = entry.light.position.x;
      slot.y = entry.light.position.y;
      slot.z = entry.light.position.z;
      slot.power = entry.light.intensity / full;
      slot.r = fx.halo.r;
      slot.g = fx.halo.g;
      slot.b = fx.halo.b;
    }
  }

  return {
    fire,
    update,
    // What is in the air, for the panel and the checks.
    get live() {
      let count = 0;
      for (const bolt of pool) if (bolt.alive) count += 1;
      return count;
    },
  };
}
