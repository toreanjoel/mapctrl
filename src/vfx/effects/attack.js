import * as THREE from 'three';
import { glowOrb } from '../beam.js';
import { FX_SCALE } from '../style.js';
import { CEL_ELEMENTS, strike, star, burstP, flameP, darkFlameP } from './elements.js';
import { cutLines, line } from '../lines.js';
import { circleFx } from '../circles.js';
import { ringFx, dust, fade } from './common.js';

// Weapon-agnostic attacks. Effects never assume a sword: every attack is described by
//   { carrier, elements, power } and plays through the same building blocks.
//
//   carrier  – what delivers it: 'blade' | 'claw' | 'fist' | 'thrust' (spear, rapier, horn, beak)
//              | 'bash' (shield, body, tail) | 'projectile' | 'cast' (no weapon: a spell at a point)
//              | 'aoe' (slam, stomp, nova). A blade/claw/fist/tail uses BladeFX on its own limb
//              (base → tip); everything else uses the functions below.
//   elements – one or more element names (cards stack): the first is primary, the rest merge in
//   power    – 'light' | 'heavy' | 'crit' | 'ult'
//
// hitAt() is the impact for any of them: strike grammar + each element's hit, merged.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const JUICE = { light: 1, heavy: 1.25, crit: 1.45, ult: 1.8 };

/** A minimal "carrier" for element hit recipes that expect a blade: just vfx + palette. */
const host = (vfx, pal) => ({ vfx, pal, tipObj: null });

/**
 * The impact of any attack on any target.
 *   contact: point on the target · center/radius: the target · dir: direction the attack travels
 *   elements: ['fire', 'lightning', …] · pals: element → palette · power: light/heavy/crit/ult
 * The primary element plays at full strength; each merged element plays on top at 65%, a beat later.
 */
export function hitAt(vfx, { contact, center = contact, radius = 0.35, dir, elements = ['energy'], pals, power = 'light', cut = true, juice = true }) {
  const S = (JUICE[power] ?? 1) * FX_SCALE.value;
  const d = contact.clone().sub(center).setY(0);
  if (d.lengthSq() < 1e-6) d.copy(dir).negate().setY(0);
  d.normalize();
  const along = dir.clone().setY(0).normalize();
  const side = Math.sign(d.z * along.x - d.x * along.z) || 1;
  const tangent = V(d.z, 0, -d.x).multiplyScalar(side);
  const ctx = { center, radius, contact, d, dir: side, tangent, swingDir: along, strength: S };
  const pal0 = pals(elements[0]);
  if (cut) strike(vfx, pal0, ctx, elements[0]);
  elements.forEach((el, i) => {
    const E = CEL_ELEMENTS[el];
    if (!E) return;
    const run = () => E.hit(host(vfx, pals(el)), { ...ctx, strength: S * (i === 0 ? 1 : 0.65) });
    i === 0 ? run() : vfx.after(0.03 * i, run);
  });
  // `juice` off: a volley's own balls land without freezing the effects (each hitstop stalls every ball still in
  // the air, so a fan of them stutters); the caller gives its last one the beat
  if (juice) { vfx.hitstop(0.05 * S); vfx.shake(0.18 * S); }
  return ctx;
}

/**
 * Projectile: an element head flying from `from` along `dir` (or to `to`), a trail of the
 * element's own shapes behind it, and hitAt on arrival. Works for arrows, bolts, fireballs,
 * spit, thrown weapons. onHit(point) lets the game apply damage.
 */
export function projectile(vfx, { from, to, dir, speed = 14, range = 10, elements = ['energy'], pals, power = 'light', size = 0.5, onHit, cut = true, juice = true }) {
  const pal = pals(elements[0]), el = elements[0];
  const p = from.clone();
  const D = (to ? to.clone().sub(from) : dir.clone()).normalize();
  const dist = to ? to.distanceTo(from) : range;
  const head = new THREE.Object3D();
  head.position.copy(p);
  // the head: a looping sim flame for fire/dark, a star core for the rest; the trail: element shapes
  const headLayer = el === 'fire' || el === 'dark' ? 'flame' : 'star';
  const hp = el === 'dark' ? darkFlameP(pal, { life: [0.12, 0.16], size: [size, size * 1.2], rise: 0 })
    : el === 'fire' ? flameP(pal, { life: [0.12, 0.16], size: [size, size * 1.2], rise: 0 })
    : { life: [0.06, 0.08], size: [size * 0.9, size * 1.1], rotation: 0, color: pal.core, alpha: [[0, 1], [1, 1]] };
  const he = vfx.emit({ layer: headLayer, follow: head, rate: el === 'fire' || el === 'dark' ? 60 : 24, particle: el === 'fire' || el === 'dark' ? hp : { ...hp, size: [size * 0.5, size * 0.65] } });
  // a soft glowing core (hot centre, rays, no hard edge) rides inside the head
  const orb = glowOrb(vfx, pal, { dark: el === 'dark' });
  const tr = vfx.emit({ layer: 'streak', follow: head, rate: 90, inherit: -0.15, shape: { type: 'sphere', radius: size * 0.2 }, particle: { life: [0.12, 0.2], size: [0.03, 0.05].map((v) => v * size * 2), color: [[0, pal.core], [0.5, pal.main], [1, pal.deep]], drag: 4, alpha: fade } });
  const extra = CEL_ELEMENTS[el]?.shed?.({ vfx, pal, tipObj: head }) ?? [];
  extra.forEach((x) => (x.e.rate = x.rate(speed) * 0.6));
  let t = 0;
  const T = dist / speed;
  vfx.add({
    update(dt) {
      t += dt;
      head.position.copy(from).addScaledVector(D, Math.min(dist, t * speed));
      orb.u.uP.value.copy(head.position);
      orb.u.uS.value = size * (el === 'fire' || el === 'dark' ? 0.45 : 0.7) * (1 + 0.08 * Math.sin(t * 40));
      orb.u.uTime.value += dt;
      if (t < T) return true;
      orb.m.removeFromParent(); orb.m.material.dispose();
      he.stop(); tr.stop(); extra.forEach((x) => x.e.stop());
      const hitP = head.position.clone();
      hitAt(vfx, { contact: hitP, center: hitP.clone().addScaledVector(D, 0.3), radius: 0.3, dir: D, elements, pals, power, cut, juice });
      onHit?.(hitP);
      return false;
    },
  });
  // launch: a small muzzle star and a ring at the feet of whoever fired it
  star(vfx, from.clone().addScaledVector(D, 0.3), pal.core, 0.6 * size * 2, 0.06);
}

/** Pierce / thrust: a straight lance of light along the thrust, a narrow cone burst out the far side. */
export function pierce(vfx, { from, dir, length = 3, elements = ['energy'], pals, power = 'heavy' }) {
  const pal = pals(elements[0]);
  const D = dir.clone().setY(0).normalize();
  const a = from.clone(), b = from.clone().addScaledVector(D, length);
  line(vfx, a, b, { color: pal.main, width: 0.22, grow: 0.05, hold: 0.04, fade: 0.14 });
  line(vfx, a, b, { color: [1, 1, 1], width: 0.06, grow: 0.04, hold: 0.04, fade: 0.1 });
  vfx.emit({ layer: 'streak', follow: b, burst: 12, velocity: { mode: 'cone', dir: D, angle: 0.25, speed: [8, 14] }, particle: { life: [0.12, 0.22], size: [0.03, 0.05], color: [[0, pal.core], [1, pal.main]], drag: 6, alpha: fade } });
  circleFx(vfx, pal, b.clone().setY(0), { preset: 'shock', radius: [0.3, 1.4], dur: 0.3, draw: 0.05, out: 0.15 });
  return { tip: b };
}

/** Bash: a shield, a body or a tail shoving forward: a flat arc of force, a shock, dust pushed ahead. */
export function bash(vfx, { at, dir, elements = ['energy'], pals, width = 2 }) {
  const pal = pals(elements[0]);
  const D = dir.clone().setY(0).normalize();
  const p = at.clone().addScaledVector(D, 0.6).setY(0);
  ringFx(vfx, pal, p, { r0: 0.3, r1: width, w0: 0.08, w1: 0.02, duration: 0.3 });
  cutLines(vfx, p.clone().setY(0.7), V(-D.z, 0, D.x), { color: pal.core, len: width * 1.4, width: 0.07, n: 2 });
  vfx.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 5, shape: { type: 'disc', radius: 0.4 }, velocity: { mode: 'cone', dir: D.clone().setY(0.2).normalize(), angle: 0.6, speed: [1.5, 3] }, particle: { life: [0.6, 0.9], size: [0.25, 0.4], rotVel: [-0.5, 0.5], sizeCurve: [[0, 0.5], [0.3, 1], [1, 1.1]], color: dust(), drag: 3, alpha: [[0, 1], [0.4, 1], [1, 0]] } });
}

/** Cast: a spell at a point with no weapon (a caster, a totem, a trap): anticipation circle, then the element's slam. */
export function castAt(vfx, { at, elements = ['energy'], pals, delay = 0.35 }) {
  const pal = pals(elements[0]);
  circleFx(vfx, pal, at.clone().setY(0), { preset: 'charge', radius: [2.2, 1.0], dur: delay + 0.1, draw: 0.1, out: 0.1, ease: (t) => t * t });
  vfx.after(delay, () => elements.forEach((el, i) => vfx.after(i * 0.05, () => CEL_ELEMENTS[el]?.slam(vfx, pals(el), at.clone().setY(0)))));
}
