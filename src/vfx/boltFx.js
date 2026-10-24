// The look of a bolt, from the hand to its end, drawn through vfx/glow.js: the flash it leaves the hand
// in, its head and tracer each frame, the motes it sheds, and the three ways it ends — a flare and a spray
// of sparks thrown back off a wall's face, a split into fragments that carry on past a body, and a fizzle
// into embers when it runs out of flight. combat/bolts.js decides what happens; this decides how it looks.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';

export function createBoltFx(glow, color) {
  const cfg = CFG.bolt;
  // The glow's colours, pushed past 1 so the bloom picks them up: the head runs hottest, the tracer
  // below it, the embers dimmest. The halo keeps PALETTE.bolt.halo of the team colour, the rest white.
  const halo = new THREE.Color(color).lerp(new THREE.Color(PALETTE.bolt.core), 1 - Number(PALETTE.bolt.halo));
  const white = new THREE.Color('#FFFFFF');
  const head = halo.clone().multiplyScalar(3.2);
  const tracer = halo.clone().multiplyScalar(1.8);
  const spark = halo.clone().lerp(white, 0.45).multiplyScalar(2.6);
  const ember = halo.clone().multiplyScalar(1.3);
  const flash = halo.clone().lerp(white, 0.6).multiplyScalar(3);

  // A cheap direction on the unit sphere.
  const scatter = new THREE.Vector3();
  function randomDirection() {
    const z = Math.random() * 2 - 1;
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    return scatter.set(r * Math.cos(angle), z, r * Math.sin(angle));
  }

  // A bright bloom at the muzzle, a cone of quick sparks forward, and a few slow motes off the sides.
  function muzzle(at, dir, power) {
    glow.emit({
      x: at.x, y: at.y, z: at.z, life: 0.09, size: 0.16 + 0.22 * power, sizeEnd: 0.32 + 0.4 * power,
      color: flash, alpha: 1, hot: 1,
    });
    const count = Math.round(4 + 8 * power);
    for (let i = 0; i < count; i += 1) {
      const spread = randomDirection().multiplyScalar(0.35);
      const speed = 6 + Math.random() * 10 * (0.5 + power);
      glow.emit({
        x: at.x, y: at.y, z: at.z,
        vx: (dir.x + spread.x) * speed, vy: spread.y * speed * 0.6, vz: (dir.z + spread.z) * speed,
        life: 0.08 + Math.random() * 0.12, size: 0.018 + 0.012 * power, stretch: 3,
        color: spark, alpha: 0.9, hot: 0.8, drag: 7,
      });
    }
    for (let i = 0; i < 4; i += 1) {
      const side = (i % 2 ? 1 : -1) * (0.8 + Math.random());
      glow.emit({
        x: at.x, y: at.y, z: at.z,
        vx: -dir.z * side + dir.x * 0.6, vy: 0.3 + Math.random() * 0.6, vz: dir.x * side + dir.z * 0.6,
        life: 0.35 + Math.random() * 0.3, size: 0.02, color: ember, alpha: 0.6, hot: 0.2, drag: 3,
      });
    }
  }

  // The bolt's look this frame: the tracer from where it has been, a hot capsule for the head, a wide
  // faint halo round it. A charged shot has the longer tracer, and the head pulses a touch as it flies
  // so it reads as energy and not a lit bead.
  function flight(bolt) {
    const s = bolt.stats.size;
    const p = bolt.stats.power;
    const at = bolt.pos;
    const length = Math.min(bolt.travelled, Math.max(0, Number(cfg.trail) || 0) * (0.45 + 0.55 * p));
    const flicker = 0.85 + 0.15 * Math.sin(bolt.age * 70);
    if (length > 0.01) {
      glow.stroke(at.x, at.y, at.z, at.x - bolt.dir.x * length, at.y, at.z - bolt.dir.z * length, s * 1.5, 0, tracer, 0.6, 0);
    }
    const neck = Math.min(bolt.travelled, s * 3.5);
    glow.stroke(at.x, at.y, at.z, at.x - bolt.dir.x * neck, at.y, at.z - bolt.dir.z * neck, s * 1.4, s, head, flicker, 1);
    glow.dot(at.x, at.y, at.z, s * 5, tracer, 0.22 * flicker, 0);
  }

  // One mote shed along the way.
  function shed(bolt) {
    const d = randomDirection();
    glow.emit({
      x: bolt.pos.x, y: bolt.pos.y, z: bolt.pos.z,
      vx: bolt.vel.x * 0.08 + d.x * 0.5, vy: d.y * 0.5, vz: bolt.vel.z * 0.08 + d.z * 0.5,
      life: 0.18 + Math.random() * 0.2, size: bolt.stats.size * 0.45, sizeEnd: 0.002,
      color: ember, alpha: 0.7, hot: 0.3, drag: 4, floor: false,
    });
  }

  // A flare where the bolt ended, and the sparks of it. `normal` is the face it hit, pointing back out
  // into the room; the sparks are thrown along the bolt's own line reflected off that face, scattered by
  // `spread` (0 a clean ricochet, 1 a full hemisphere). Then embers: slow, dim, lifting a little.
  const bounce = new THREE.Vector3();
  function burst(bolt, normal, sparks, spread) {
    const p = bolt.stats.power;
    const at = bolt.pos;
    glow.emit({
      x: at.x, y: at.y, z: at.z, life: 0.14, size: 0.22 + 0.3 * p, sizeEnd: 0.55 + 0.6 * p,
      color: flash, alpha: 1, hot: 1,
    });
    // A soft afterglow, wider and slower than the flash, so the spot holds light a moment.
    glow.emit({
      x: at.x, y: at.y, z: at.z, life: 0.4, size: 0.4 + 0.4 * p, sizeEnd: 0.9 + 0.6 * p,
      color: tracer, alpha: 0.35, hot: 0,
    });
    bounce.copy(bolt.dir).addScaledVector(normal, -2 * bolt.dir.dot(normal));
    for (let i = 0; i < sparks; i += 1) {
      const d = randomDirection();
      // Keep the scatter on the room's side of the face.
      if (d.dot(normal) < 0) d.addScaledVector(normal, -2 * d.dot(normal));
      d.lerp(bounce, 1 - spread).normalize();
      const speed = 3 + Math.random() * 9 * (0.5 + 0.5 * p);
      glow.emit({
        x: at.x, y: at.y, z: at.z, vx: d.x * speed, vy: d.y * speed + 1.5, vz: d.z * speed,
        life: 0.22 + Math.random() * 0.4, size: 0.016 + 0.014 * p, stretch: 2.6,
        color: spark, alpha: 1, hot: 0.9, drag: 1.6, gravity: 9.8,
      });
    }
    for (let i = 0; i < 4 + Math.round(4 * p); i += 1) {
      const d = randomDirection();
      glow.emit({
        x: at.x, y: at.y, z: at.z,
        vx: normal.x * 0.8 + d.x * 0.7, vy: 0.3 + Math.random() * 0.7, vz: normal.z * 0.8 + d.z * 0.7,
        life: 0.6 + Math.random() * 0.6, size: 0.022 + 0.01 * p, sizeEnd: 0.005,
        color: ember, alpha: 0.7, hot: 0.15, drag: 2.5, floor: false,
      });
    }
  }

  // A bolt that hits a body comes apart: `count` fragments carry on past it, fanned out from the line it
  // was flying, short-lived and fading, as if the shot broke on the body and went through in pieces.
  function split(bolt, count) {
    const p = bolt.stats.power;
    const base = Math.atan2(bolt.dir.x, bolt.dir.z);
    for (let i = 0; i < count; i += 1) {
      const fan = count > 1 ? (i / (count - 1) - 0.5) * 1.2 : 0;
      const angle = base + fan + (Math.random() - 0.5) * 0.25;
      const speed = bolt.stats.speed * (0.35 + Math.random() * 0.2);
      glow.emit({
        x: bolt.pos.x, y: bolt.pos.y, z: bolt.pos.z,
        vx: Math.sin(angle) * speed, vy: (Math.random() - 0.3) * 2, vz: Math.cos(angle) * speed,
        life: 0.16 + Math.random() * 0.12, size: bolt.stats.size * (0.7 + 0.3 * p), sizeEnd: 0.004,
        stretch: 4, color: head, alpha: 1, hot: 0.9, drag: 4, floor: false,
      });
    }
  }

  // The bolt ran out of flight: a soft puff where it was, and motes that keep a little of its speed and
  // fade, so it comes apart instead of switching off.
  function fizzle(bolt) {
    const p = bolt.stats.power;
    const s = bolt.stats.size;
    glow.emit({
      x: bolt.pos.x, y: bolt.pos.y, z: bolt.pos.z, life: 0.3, size: s * 2, sizeEnd: s * 5,
      color: tracer, alpha: 0.5, hot: 0.2, floor: false,
    });
    for (let i = 0; i < 6 + Math.round(4 * p); i += 1) {
      const d = randomDirection();
      glow.emit({
        x: bolt.pos.x, y: bolt.pos.y, z: bolt.pos.z,
        vx: bolt.vel.x * 0.12 + d.x * 0.9, vy: d.y * 0.6 + 0.25, vz: bolt.vel.z * 0.12 + d.z * 0.9,
        life: 0.35 + Math.random() * 0.4, size: s * 0.6, sizeEnd: 0.003,
        color: ember, alpha: 0.8, hot: 0.3, drag: 3, floor: false,
      });
    }
  }

  return { halo, muzzle, flight, shed, burst, split, fizzle };
}
