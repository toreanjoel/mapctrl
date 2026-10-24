// The gun: the pulses it fires, how they fly and what they do when they land.
//
// A pulse is a pooled slot like a bolt, but small, cheap and slow enough to see: no point light, a bright
// pod with a short tail drawn by vfx/glow.js, a muzzle flash at the barrel, and a burst where it lands.
// Each one cuts a lane through the ground smoke as it flies, and a stream of them clears it. Many and weak,
// so the numbers that matter — how often, how big, how far, how hard — are one each in CFG.gun.
// The trigger is combat/gunPlan.js; the gun on the body is characters/vagrant.js.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { roomCollision } from '../world/collide.js';
import { smokeStir } from '../render/smokeStir.js';
import { muzzlePoint, pointInBox, wallNormal } from './boltPlan.js';
import { createTrigger } from './gunPlan.js';

// Contact test spacing in metres: a slow pulse still steps several times inside the body it enters.
const ROUND_STEP = 0.2;

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function createGun({ glow, color, onHit, onImpact, targets }) {
  const cfg = CFG.gun;
  const trigger = createTrigger(cfg);
  const team = new THREE.Color(color);
  const head = new THREE.Color('#FFF4D8').multiplyScalar(2.4);
  const tracer = new THREE.Color('#FFC873').lerp(team, 0.3).multiplyScalar(1.6);
  const flashColour = new THREE.Color('#FFD89A').multiplyScalar(3);
  const spark = new THREE.Color('#FFD08A').multiplyScalar(2.2);

  // The one number a shot is tuned by, read every shot so the panel's sliders take effect at once.
  const size = () => Math.max(0.02, num(cfg.size, 0.11));
  const speed = () => Math.max(1, num(cfg.speed, 40));
  const hitRadius = () => Math.max(0.02, num(cfg.hitRadius, size() * 1.4));
  const pierce = () => Math.max(1, Math.round(num(cfg.pierce, 1)));
  const impact = () => Math.max(0, num(cfg.impact, 1));

  const pool = Array.from({ length: Math.max(4, Math.round(cfg.pool) || 96) }, () => ({
    alive: false,
    pos: new THREE.Vector3(),
    last: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    life: 0,
    travelled: 0,
    size: 0.11,
    // The bodies this pulse has already passed through, so piercing does not hit one twice.
    hits: [],
    owner: null,
  }));
  let next = 0;
  // Seconds since the last pulse left, for the arm's pose and the HUD.
  let sinceShot = 99;

  function fireOne(state, owner) {
    const round = pool[next++ % pool.length];
    const at = muzzlePoint(state.position, state.facing, cfg.muzzle);
    const spread = num(cfg.spread, 0) * (Math.PI / 180);
    const angle = state.facing + (Math.random() * 2 - 1) * spread;
    const s = size();
    round.alive = true;
    round.pos.set(at.x, at.y, at.z);
    round.last.copy(round.pos);
    round.dir.set(Math.sin(angle), 0, Math.cos(angle));
    // Seconds of flight, from the reach in metres: a longer range with the same speed lives longer.
    round.life = Math.max(0.02, num(cfg.range, 16) / speed());
    round.travelled = 0;
    round.size = s;
    round.hits.length = 0;
    round.owner = owner;

    // The flash at the barrel: a hot blot the size of the pulse, three short sparks, and a puff of vapour
    // thrown forward with it so the gun still reads when the pulse is small or thin.
    glow.emit({ x: at.x, y: at.y, z: at.z, life: 0.05, size: s * 0.9, sizeEnd: s * 1.7, color: flashColour, alpha: 1, hot: 1 });
    for (let i = 0; i < 3; i += 1) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const v = 4 + Math.random() * 5;
      glow.emit({
        x: at.x, y: at.y, z: at.z, vx: Math.sin(a) * v, vy: (Math.random() - 0.4) * 2, vz: Math.cos(a) * v,
        life: 0.05 + Math.random() * 0.04, size: s * 0.2, stretch: 2.2, color: spark, alpha: 1, hot: 1, drag: 8, floor: false,
      });
    }
    glow.emit({
      x: at.x, y: at.y, z: at.z,
      vx: round.dir.x * 1.6, vy: 0.3, vz: round.dir.z * 1.6,
      life: 0.3, size: s * 1.1, sizeEnd: s * 3.2, color: spark, alpha: 0.22, hot: 0, drag: 4,
    });

    // Each pulse shoves a little smoke away from the barrel.
    const stir = Math.max(0, Number(CFG.smoke?.stir?.shot ?? 1));
    smokeStir().stamp({
      x: at.x, z: at.z, radius: 0.8, out: 0.7 * stir,
      alongX: round.dir.x * 1.8 * stir, alongZ: round.dir.z * 1.8 * stir, clear: 0.16 * stir,
    });
    sinceShot = 0;
    return round;
  }

  function contact(round) {
    const r = hitRadius();
    for (const box of roomCollision().boxes ?? []) {
      if (pointInBox(round.pos, box, r)) return { kind: 'wall', box };
    }
    for (const target of targets()) {
      if (!target.alive) continue;
      if (round.hits.includes(target)) continue;
      const dx = round.pos.x - target.position.x;
      const dz = round.pos.z - target.position.z;
      const reach = r + target.radius;
      if (dx * dx + dz * dz > reach * reach) continue;
      if (round.pos.y > target.height + 0.4) continue;
      return { kind: 'body', target };
    }
    return null;
  }

  // Where a pulse lands: a wall, a body, or the end of its range. A burst, sparks and a shove in the smoke,
  // all sized from `impact`, and the damage handed to the resolver.
  const normal = new THREE.Vector3();
  function burst(at, dirX, dirZ, round) {
    const s = round.size ?? size();
    const k = impact() * (0.6 + s * 5);
    glow.emit({ x: at.x, y: at.y, z: at.z, life: 0.08, size: s * k, sizeEnd: s * 2.6 * k, color: flashColour, alpha: 0.85, hot: 1 });
    for (let i = 0; i < 3; i += 1) {
      const vx = dirX + (Math.random() - 0.5) * 1.4;
      const vy = Math.random() * 1.2;
      const vz = dirZ + (Math.random() - 0.5) * 1.4;
      const v = (3 + Math.random() * 5) * k;
      glow.emit({
        x: at.x, y: at.y, z: at.z, vx: vx * v, vy: vy * v + 1, vz: vz * v,
        life: 0.15 + Math.random() * 0.2, size: s * 0.16, stretch: 2.4, color: spark, alpha: 1, hot: 0.9, drag: 2, gravity: 9.8,
      });
    }
    const stir = Math.max(0, Number(CFG.smoke?.stir?.shot ?? 1));
    smokeStir().stamp({
      x: at.x, z: at.z, radius: 0.8 + k * 0.3, out: (1.1 + k * 0.4) * stir,
      alongX: dirX * 1.0 * stir, alongZ: dirZ * 1.0 * stir, clear: 0.28 * stir,
    });
  }

  function land(round, hit) {
    const at = round.pos;
    if (hit.kind === 'wall') {
      const face = wallNormal(at, hit.box);
      normal.set(face.x, 0, face.z);
      at.addScaledVector(round.dir, -0.08);
    } else {
      normal.set(at.x - hit.target.position.x, 0, at.z - hit.target.position.z).normalize();
      onHit?.({
        attacker: round.owner,
        target: hit.target,
        def: { damage: num(cfg.damage, 3), hit: 'gun', knockback: num(cfg.knockback, 0.12) },
        index: 0,
      });
      round.hits.push(hit.target);
      // A piercing pulse carries on through the body it just hit; the rest is left to `contact`.
      if (round.hits.length < pierce()) {
        burst(at, round.dir.x * 0.5, round.dir.z * 0.5, round);
        return;
      }
    }
    burst(at, normal.x, normal.z, round);
    round.alive = false;
    onImpact?.({ kind: hit.kind, x: at.x, y: at.y, z: at.z, dir: round.dir, power: 0.25 * Math.min(1.5, impact()) });
  }

  // Out of range: it comes apart where it is, in embers, instead of blinking out.
  function expire(round) {
    round.alive = false;
    const at = round.pos;
    const s = round.size ?? size();
    glow.emit({ x: at.x, y: at.y, z: at.z, life: 0.12, size: s, sizeEnd: s * 2.4, color: flashColour, alpha: 0.55, hot: 0.8 });
    for (let i = 0; i < 3; i += 1) {
      glow.emit({
        x: at.x, y: at.y, z: at.z,
        vx: (Math.random() - 0.5) * 3, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 3,
        life: 0.25 + Math.random() * 0.25, size: s * 0.16, stretch: 1.6, color: spark, alpha: 0.9, hot: 0.5, drag: 2, gravity: 3,
      });
    }
  }

  // One frame of the gun: `state` is the hero's (position, facing), `held` whether the trigger is down this
  // frame. There is no magazine to run dry, so any frame it is held can fire. Returns how many pulses left.
  function update(dt, state, { held = false, owner = null } = {}) {
    sinceShot += dt;
    const shots = trigger.step(dt, { held });
    for (let i = 0; i < shots; i += 1) fireOne(state, owner ?? { position: state.position, color });

    const v = speed();
    const stirShot = Math.max(0, Number(CFG.smoke?.stir?.shot ?? 1));
    const stir = smokeStir();
    for (const round of pool) {
      if (!round.alive) continue;
      round.last.copy(round.pos);
      round.life -= dt;
      const distance = v * dt;
      const steps = Math.max(1, Math.ceil(distance / ROUND_STEP));
      let hit = null;
      for (let k = 0; k < steps && !hit; k += 1) {
        round.pos.addScaledVector(round.dir, distance / steps);
        round.travelled += distance / steps;
        hit = contact(round);
      }
      stir.line({
        ax: round.last.x, az: round.last.z, bx: round.pos.x, bz: round.pos.z,
        radius: 0.35, drag: v * 0.05 * stirShot, clear: 0.24 * stirShot,
      });
      if (hit) {
        land(round, hit);
        continue;
      }
      if (round.life <= 0) {
        expire(round);
        continue;
      }
      // The pulse: a bright pod with a tail behind it, both sized from the one number, so a fat slow pulse
      // reads as a lob and a thin fast one as a tracer.
      const p = round.pos;
      const s = round.size ?? size();
      const tail = Math.min(round.travelled, 0.5 + s * 6);
      glow.stroke(p.x, p.y, p.z, p.x - round.dir.x * tail, p.y, p.z - round.dir.z * tail, s * 0.5, 0, tracer, 0.55, 0.2);
      glow.stroke(p.x, p.y, p.z, p.x - round.dir.x * s * 1.4, p.y, p.z - round.dir.z * s * 1.4, s, s * 0.55, head, 1, 1);
    }
    return shots;
  }

  return {
    update,
    trigger,
    get sinceShot() {
      return sinceShot;
    },
    get live() {
      let n = 0;
      for (const round of pool) if (round.alive) n += 1;
      return n;
    },
  };
}
