import * as THREE from 'three';
import { fx, SPACE } from '../space.js';
import { CEL_ELEMENTS, star, column, flatArc, crystalCluster, impactLight, smokeP, flameP, burstP, emberP, darkBurstP, wispP, bankP, dropParticle, boltBurst, groundCracks } from './elements.js';
import { jaggedPath, energyShell, columnGeometry } from '../meshes.js';
import { FX_SCALE } from '../style.js';
import { circleFx } from '../circles.js';
import { pillar } from '../pillar.js';
import { cutLines } from '../lines.js';
import { groundLight, groundShadow, scorch, inkSplat } from '../ground.js';
import { boltStrike, spiderBolts } from '../storm.js';
import { ringFx, fade, dust } from './common.js';
import { chain, zoneFx } from './extra.js';
import { spiral, ghostOnce } from '../body.js';
import { glowOrb } from '../beam.js';
import { whirlpool } from '../whirlpool.js';
import { GRADES } from '../VFX.js';
import { linger } from './linger.js';
import { projectile } from './attack.js';

// The "hold strong" hit (the special): hold to charge, release for the chosen STYLE.
// Carrier-agnostic: it needs an anchor (who), a direction and colour sets — a sword, fists, a
// boss with no weapon or a caster all use it.
//
//   const u = chargeUlt(vfx, { anchor, elements, pals, style, move, radius, height });  // on press
//   …u.stage is 0..3 as it charges…
//   u.release({ dir, length: 5, onHitPoint: (p, el, last) => … });                    // on release
//
// STYLES are colour-free: each plays in whatever colours the card set brings. Each has its own
// charge accent, its own trail / impact / finisher and an ACCENT it adds to another special when
// its card is merged in. style 'auto' picks the colour family's default (ELEMENT_STYLE).
//
//   rift        a crescent tears the air, a seam of light bursts open along the line
//   inferno     a widening wall of flame rolls forward, an eruption at the end
//   strikes     bolts from the sky strike down the line, then chain together
//   storm       a storm cloud over a far area: rain, bolts all over it, then one big strike
//   tidal       a whirlpool where it is aimed drags everything to its eye, then bursts up out of it as a geyser
//   tornado     a massive funnel in the middle of the area, blowing everything out, tearing apart at the end
//   gale        a ring of turning smoke, quick slashes all over inside it, then an X cut
//   dash        the attacker slides through everything; every cut lands a beat later
//   glacier     spikes erupt in sequence, the world freezes, all of them shatter
//   bloom       a toxic river spills into a bloom of boils that pop, then burst
//   collapse    a gravity well under the target pulls all in, a dark nova
//   singularity a black hole opens far away, its smoke disk spinning, then collapses
//   meteor      a blazing mass falls at an angle; a wave of smoke rolls out along the floor
//   nova        everything bursts outward from the attacker in waves of light and smoke
//
// Add your own:  STYLES.blood = { charge(c), stage(c, s), release(c), accent(c, p, last) }
//   c = { vfx, pal, pals, el, els, style, lv (charge level 1..3), o (origin on the floor),
//         D (forward), S (side), length, F (FX_SCALE), K, anchor, radius, height,
//         at(k, side) → point k of the way, hit(p, last), move?(to, secs) → slide the attacker }
// Rules: every hit point calls c.hit(p, last) (damage + merged accents happen there); nothing
// floats, nothing ends in a square cut, nothing is a flat opaque disc; time and screen beats
// (slow-mo, pulse, zoom, flash, grade) are shared and already done by chargeUlt.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };
const rnd = (a, b) => a + Math.random() * (b - a);
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const UP = [0, 1, 0];
const sparkP = (pal, o = {}) => ({ life: [0.25, 0.45], size: [0.03, 0.05], sizeVar: 0.5, color: [[0, pal.core], [0.4, pal.main], [1, pal.deep]], gravity: -8, drag: 2, alpha: fade, ...o });

/** Points on an arc opening out from the body at a fraction `k` of the special's line. The arc is centred on the
 *  caster, so it widens as it travels, and its points stay `gap` metres apart however wide it grows: a front
 *  that rolls out over the ground closes up instead of thinning into a few far-apart pieces. */
function fanAt(c, k, { span0 = 0.3, span1 = 0.65, gap = 0.42 } = {}) {
  const half = span0 + (span1 - span0) * k, d = Math.max(0.4, c.length * k);
  const n = Math.max(1, Math.round((2 * half * d) / gap)), out = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * half;
    out.push(c.at(k * Math.cos(a), d * Math.sin(a)));
  }
  return out;
}

/** the giant crescent fanning out ahead (organic tapered arcs from the circle shader) */
function crescent(c, { y = 0.3, span = 0.3 } = {}) {
  const { vfx, pal, o, D, length, K } = c;
  const thD = Math.atan2(-D.z, D.x) / (Math.PI * 2) + 0.5;
  circleFx(vfx, pal, o, { layers: [
    { type: 'arcs', r: 0.9, w: 0.07, count: 1, span, taper: 0.8, spin: 0, phase: span / 2 - thD, tone: 0.95 },
    { type: 'arcs', r: 0.72, w: 0.045, count: 1, span: span * 0.85, taper: 0.85, spin: 0, phase: (span * 0.85) / 2 - thD, tone: 0.7 },
    { type: 'arcs', r: 0.55, w: 0.03, count: 1, span: span * 0.7, taper: 0.9, spin: 0, phase: (span * 0.7) / 2 - thD, tone: 0.5 },
  ], radius: [1.2, length * 0.8 * K], dur: 0.45, draw: 0.06, out: 0.25, y });
}

export const STYLES = {
  // ── ENERGY · Radiant Rift ───────────────────────────────────────────────────────────────
  rift: {
    charge: (c) => c.vfx.emit({ layer: 'mote', follow: c.anchor, offset: V(0, c.height * 0.55, 0), burst: 9, killOnStop: true, orbit: { radius: c.radius + 0.55, speed: 0.75, bob: 0.3, spread: 0.25 }, particle: { life: 600, size: [0.07, 0.11], sizeVar: 0.5, color: c.pal.core, alpha: [[0, 1], [1, 1]] } }),
    // The ground tears open in a straight line: no arcs, no cut lines. The tear runs out from the feet, the floor
    // splitting step by step, smoke shoved out sideways off both lips, rubble kicked up, light welling from inside;
    // every hit sits dead on the line, the last one the big break.
    release(c) {
      const { vfx, pal, lv, F, o, centre, area } = c;
      // Its own line: from the feet straight through the middle of the disc to its far side. Following the facing
      // instead let the far end leave the disc and be slid along its rim, so the tear bent off to one side.
      const D = centre.clone().sub(o).setY(0);
      const toC = D.length();
      if (toC > 1e-3) D.divideScalar(toC); else D.copy(c.D);
      // starts at the feet, or at the disc's near edge when the disc is thrown further out
      const S = V(-D.z, 0, D.x), start = Math.max(0.6, toC - area * 0.85), length = Math.max(1.5, toC + area * 0.85 - start);
      const at = (k) => o.clone().addScaledVector(D, start + length * k).setY(c.lift);
      const soot = mix([0.06, 0.05, 0.07], pal.deep, 0.35), n = 3 + lv, steps = 8 + 2 * lv;
      // the seam of light along the floor, its lens soft at both ends
      const rift = zoneFx(vfx, pal, o.clone().addScaledVector(D, start + length * 0.025), { shape: 'seam', dir: D, length: length * 0.95, width: 0.55, draw: 0.3, hold: 0.7, fill: 0.9, intensity: 1.0 });
      for (let j = 0; j < steps; j++) vfx.after(j * 0.035, () => {
        const p = at((j + 0.5) / steps).setY(0);
        vfx.stir?.impact({ x: p.x, z: p.z, radius: 1.0, strength: 0.8 });
        // the floor splitting: a dark burn with light under it
        scorch(vfx, soot, p, { radius: 0.55 + 0.1 * lv, intensity: 0.5, dur: 3.5 });
        groundLight(vfx, pal.main, p, { radius: 0.9, intensity: 0.55, dur: 0.6, flicker: 0.4 });
        // smoke pushed off both lips of the tear, low along the ground
        for (const s of [1, -1]) vfx.emit({ layer: 'puff', follow: p.clone().addScaledVector(S, 0.25 * s).setY(0.2), burst: 3, velocity: { mode: 'cone', dir: [S.x * s, 0.25, S.z * s], angle: 0.45, speed: [2.2, 3.6] }, particle: smokeP(soot, { emit: mul(pal.main, 0.45), size: [0.55, 0.85].map((x) => x * F), life: [0.9, 1.3], drag: 2.4, rise: 0.15 }) });
        // rubble kicked up out of the crack
        vfx.emit({ layer: 'shard', follow: p.clone().setY(0.1), burst: 4, velocity: { mode: 'cone', dir: UP, angle: 0.6, speed: [3, 5.5] }, particle: { life: [0.5, 0.8], size: [0.05, 0.1], sizeVar: 0.6, rotVel: [-9, 9], color: [[0, mix(soot, pal.main, 0.3)], [1, soot]], gravity: -14, collide: true, bounce: 0.2, alpha: fade } });
      });
      for (let i = 0; i < n; i++) vfx.after(0.08 + i * 0.07, () => {
        const last = i === n - 1, p = at((i + 1) / n);
        // light welling up out of the tear: streaks, a faint shell, tallest at the end
        pillar(vfx, pal, p, { radius: [0.12, last ? 0.45 : 0.25], height: [0.3, last ? 2.6 : 1.4], grow: 0.08, dur: last ? 0.6 : 0.35, out: 0.25, streaks: 12, speed: 3.6, len: 0.5, taper: 1.0, intensity: 1.0, body: 0.3 });
        impactLight(vfx, pal, p, { radius: 2, intensity: 0.7, dur: 0.5, point: last ? 16 : 8 });
        vfx.distort?.(p.clone().setY(0.3), { radius: last ? 2.6 : 1.6, strength: 0.05, dur: 0.3 });
        if (last) {
          vfx.after(0.1, () => rift.fire());
          // the break: a ring of smoke rolling out along the floor, rubble thrown high
          vfx.emit({ layer: 'puff', follow: p.clone().setY(0.25), burst: 16, shape: { type: 'ring', radius: 0.5 }, velocity: { mode: 'radial', flat: true, speed: [3, 5] }, particle: smokeP(soot, { emit: mul(pal.main, 0.5), size: [0.7, 1.05].map((x) => x * F), life: [1.0, 1.4], drag: 2.2, rise: 0.2 }) });
          vfx.emit({ layer: 'shard', follow: p.clone().setY(0.3), burst: 18, velocity: { mode: 'cone', dir: UP, angle: 0.9, speed: [5, 9] }, particle: { life: [0.6, 1.0], size: [0.07, 0.13], sizeVar: 0.6, rotVel: [-9, 9], color: [[0, pal.core], [0.3, mix(soot, pal.main, 0.4)], [1, soot]], gravity: -14, collide: true, bounce: 0.2, alpha: fade } });
          scorch(vfx, soot, p, { radius: 1.4 * F, intensity: 0.5, dur: 4 });
        }
        c.hit(p, last);
      });
    },
    accent(c, p) {
      scorch(c.vfx, mix([0.06, 0.05, 0.07], c.pal.deep, 0.35), p.clone().setY(0), { radius: 0.8, intensity: 0.45, dur: 3 });
      groundLight(c.vfx, c.pal.main, p, { radius: 1.2, intensity: 0.5, dur: 0.5 });
    },
  },

  // ── FIRE · Inferno Wave ─────────────────────────────────────────────────────────────────
  // ── FIRE · Inferno ── flames stand UP and go up. Nothing here turns: no helix of embers, no tongues on a spin,
  // a fire special that twists reads as a wizard's candle rather than a wall of it coming at you.
  inferno: {
    charge(c) {
      const F = c.F, on = { on: true };
      // a ring of plumes standing on the floor round the body, and embers rising straight off it
      const embers = c.vfx.emit({ layer: 'ember', follow: c.anchor, rate: 26, shape: { type: 'ring', radius: c.radius + 0.45 * F }, offset: V(0, 0.06, 0), velocity: { mode: 'radial', flat: false, speed: [0.04, 0.18], up: [2.0, 3.4] }, particle: emberP(c.pal, { life: [0.45, 0.8], size: [0.05, 0.09] }) });
      let acc = 0;
      c.vfx.add({
        update(dt) {
          if (!on.on) { embers.stop?.(); return false; }
          acc += dt;
          if (acc < 0.14) return true;
          acc = 0;
          // fire growing round the feet: the fire hit's own looping flame sim, never flat cut-out flame cards
          const a = Math.random() * Math.PI * 2, r = (c.radius + 0.35 * F) * rnd(0.75, 1.05);
          const p = c.o.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
          c.vfx.emit({ layer: 'flame', follow: p.clone().setY(0.05), burst: 2, shape: { type: 'disc', radius: 0.2 }, velocity: { mode: 'none' }, particle: flameP(c.pal, { life: [0.5, 0.8], size: [0.45 * F, 0.75 * F], rise: 0.6, drag: 4 }) });
          c.vfx.emit({ layer: 'ember', follow: p.clone().setY(0.3), burst: 3, shape: { type: 'ring', radius: 0.2 }, velocity: { mode: 'radial', speed: [0.2, 0.7], up: [1.6, 3.0] }, particle: emberP(c.pal, { life: [0.5, 0.9] }) });
          return true;
        },
      });
      return { stop: () => (on.on = false) };
    },
    stage: (c, s) => {
      c.vfx.distort?.(c.o.clone().setY(1), { radius: 2 + s * 0.5, strength: 0.03 + 0.012 * s, dur: 0.3 });
      // each level of the hold throws a ring of flame up off the floor: the charge is visibly climbing
      const n = 5 + s * 3;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2), r = (c.radius + 0.4 * c.F) * rnd(0.8, 1.1);
        const p = c.o.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
        c.vfx.after(i * 0.012, () => c.vfx.emit({ layer: 'burst', follow: p.clone().setY(0.1), burst: 1, particle: burstP(c.pal, rnd(0.55, 0.8) * c.F, 0.55) }));
      }
      c.vfx.shake(0.05 * s);
    },
    // a wall of fire rolls out over the ground as an arc that opens and grows as it goes, packed tight — flame on
    // flame, no gaps — stops dead at the end of the line, stands there burning, and erupts
    release(c) {
      const { vfx, pal, lv, F } = c;
      vfx.grade?.({ ...GRADES.heat, hold: 1.3 });
      const travel = 0.5 + 0.1 * lv, step = 0.04, k0 = 0.12, steps = Math.ceil(travel / step), hits = 4 + lv;
      // fast off the hands, easing into the stop
      const kOf = (i) => k0 + (1 - k0) * (1 - Math.pow(1 - i / steps, 1.6));
      for (let i = 1; i <= steps; i++) vfx.after(i * step, () => {
        const k = kOf(i), g = 0.75 + 0.9 * k; // the fire is bigger the further it has come
        fanAt(c, k, { gap: 0.3 }).forEach((p, j) => {
          const q = p.setY(0.05);
          vfx.emit({ layer: 'flame', follow: q, burst: 2, shape: { type: 'disc', radius: 0.22 }, velocity: { mode: 'none' }, particle: flameP(pal, { life: [0.7, 1.1], size: [0.55 * g * F, 0.9 * g * F], rise: 0.5, drag: 4 }) });
          if ((i + j) % 3 === 0) vfx.emit({ layer: 'burst', follow: q.clone().setY(0.15), burst: 1, particle: burstP(pal, rnd(0.8, 1.1) * g * F, 0.55) });
        });
        const mid = c.at(k).setY(0.05), wide = (0.3 + 0.35 * k) * c.length * k;
        if (i % 2 === 0) {
          groundLight(vfx, pal.main, mid, { radius: 1 + wide, intensity: 0.6, dur: 0.8, flicker: 0.6 });
          scorch(vfx, [0.05, 0.035, 0.03], mid, { radius: 0.5 + wide, intensity: 0.4, dur: 3.5 });
          vfx.emit({ layer: 'ember', follow: mid.clone().setY(0.5), burst: 6, shape: { type: 'sphere', radius: 0.4 + wide * 0.5 }, velocity: { mode: 'radial', speed: [0.3, 1], up: [1.5, 3] }, particle: emberP(pal, { life: [0.7, 1.2] }) });
        }
        vfx.shake(0.07 + 0.07 * k);
        if (Math.floor(((i - 1) * hits) / steps) !== Math.floor((i * hits) / steps)) c.hit(mid.clone(), false);
      });
      // the stop: the front stands at the end of the line as a wall, burning higher for a moment
      const stopAt = steps * step + 0.04;
      for (let w = 0; w < 5; w++) vfx.after(stopAt + w * 0.08, () => {
        fanAt(c, 1, { gap: 0.3 }).forEach((p, j) => {
          const q = p.setY(0.05);
          vfx.emit({ layer: 'flame', follow: q, burst: 2, shape: { type: 'disc', radius: 0.2 }, velocity: { mode: 'none' }, particle: flameP(pal, { life: [0.8, 1.2], size: [0.95 * F, 1.45 * F], rise: 0.9, drag: 4 }) });
          if ((w + j) % 4 === 0) vfx.emit({ layer: 'burst', follow: q.clone().setY(0.2), burst: 1, particle: burstP(pal, rnd(1.1, 1.4) * F, 0.6) });
        });
        vfx.shake(0.08);
      });
      // the eruption along the wall: every point of it goes up at once, the middle as a climbing column
      vfx.after(stopAt + 0.42, () => {
        const p = c.at(1);
        fanAt(c, 1, { gap: 0.7 }).forEach((q, j) => vfx.after(j * 0.01, () => vfx.emit({ layer: 'burst', follow: q.setY(0.25), burst: 1, particle: burstP(pal, rnd(1.3, 1.7) * F, 0.75) })));
        CEL_ELEMENTS.fire.slam(vfx, pal, p, { grade: false });
        for (let j = 0; j < 4; j++) vfx.after(j * 0.06, () => vfx.emit({ layer: 'burst', follow: p.clone().setY(0.2 + j * 0.75), burst: 1, particle: burstP(pal, (1.7 - j * 0.25) * F, 0.8) }));
        vfx.emit({ layer: 'ember', follow: p.clone().setY(2), burst: 40, shape: { type: 'sphere', radius: 1.6 }, velocity: { mode: 'radial', speed: [1, 3], up: [1, 3] }, particle: emberP(pal, { life: [1.2, 2] }) });
        vfx.distort?.(p.clone().setY(0.6), { radius: 3.8, strength: 0.07, dur: 0.4 });
        vfx.screenFlash(lightRGB(pal.main), 0.14, 0.05);
        vfx.shake(0.4);
        c.hit(p, true);
      });
    },
    accent(c, p) {
      c.vfx.emit({ layer: 'burst', follow: p.clone(), burst: 1, particle: burstP(c.pal, 0.9, 0.5) });
      c.vfx.emit({ layer: 'ember', follow: p.clone().setY(0.5), burst: 8, shape: { type: 'sphere', radius: 0.5 }, velocity: { mode: 'radial', speed: [0.5, 1.5], up: [1, 2] }, particle: emberP(c.pal, { life: [0.8, 1.3] }) });
    },
  },

  // ── LIGHTNING · Sky Strikes ─────────────────────────────────────────────────────────────
  strikes: {
    charge: (c) => c.vfx.emit({ layer: 'zap', follow: c.anchor, rate: 14, shape: { type: 'ring', radius: c.radius + 0.7 }, offset: V(0, 0.12, 0), particle: { life: [0.06, 0.12], size: [0.3, 0.5], color: c.pal.core, alpha: [[0, 1], [1, 1]] } }),
    stage: (c, s) => { c.vfx.screenFlash(lightRGB(c.pal.core), 0.06 + s * 0.02, 0.03); c.vfx.emit({ layer: 'zap', follow: c.o.clone().setY(c.height * 0.6), burst: 4 + s * 2, shape: { type: 'silhouette', radius: c.radius * 1.1, height: c.height }, particle: { life: [0.06, 0.12], size: [0.3, 0.5], color: c.pal.core, alpha: [[0, 1], [1, 1]] } }); },
    release(c) {
      const { vfx, pal, lv } = c;
      const n = 3 + lv, pts = [];
      for (let i = 0; i < n; i++) {
        const p = c.at((i + 1) / n, i === n - 1 ? 0 : rnd(-0.9, 0.9));
        pts.push(p);
        vfx.after(0.05 + i * 0.09, () => {
          CEL_ELEMENTS.lightning.slam(vfx, pal, p, { grade: false }); // a bolt from the sky, rings, scorch
          if (i === 0) vfx.grade?.({ ...GRADES.shock, hold: 0.25 + n * 0.09 });
          vfx.screenFlash(lightRGB(pal.core), 0.07, 0.035);
          vfx.shake(0.18);
          c.hit(p, i === n - 1);
        });
      }
      // once all have struck, arcs chain the strike points together, re-striking
      vfx.after(0.05 + n * 0.09, () => {
        chain(vfx, pal, pts.map((p) => p.clone().setY(0.4)), { dur: 0.5, width: 0.07 });
        vfx.timePulse?.(pts[n - 1].clone().setY(1), { radius: 6, strength: 0.05, dur: 0.5, desat: 0.6 });
      });
    },
    accent(c, p) {
      c.vfx.emit({ layer: 'zap', follow: p.clone().setY(0.4), burst: 6, shape: { type: 'sphere', radius: 0.6 }, particle: { life: [0.08, 0.16], size: [0.3, 0.5], color: c.pal.core, alpha: [[0, 1], [1, 1]] } });
      chain(c.vfx, c.pal, [p.clone().setY(0.4), p.clone().add(V(rnd(-1.4, 1.4), 0.3, rnd(-1.4, 1.4)))], { dur: 0.25, width: 0.05 });
    },
  },

  // ── WATER · Whirlpool ── placed where it is aimed: the floor opens into a turning bowl of water that drags every
  // body in it toward the eye (c.well → room.js), its foam winding into spiral streaks, spray riding round the rim.
  // At the end it closes in on itself, spinning faster, and the held water bursts straight up out of the eye.
  tidal: {
    charge: (c) => c.vfx.emit({ layer: 'drop', follow: c.anchor, offset: V(0, 0.25, 0), burst: 10, killOnStop: true, orbit: { radius: c.radius + 0.6, speed: 0.9, bob: 0.12, spread: 0.2 }, particle: { life: 600, size: [0.07, 0.11], color: [[0, c.pal.core], [1, c.pal.main]], alpha: [[0, 1], [1, 1]] } }),
    // each level of the hold: water welling up round the feet, turning as it splashes off, no rings
    stage: (c, s) => {
      c.vfx.emit({ layer: 'drop', follow: c.o.clone().setY(0.15), burst: 10 + 6 * s, shape: { type: 'ring', radius: c.radius + 0.3 }, velocity: { mode: 'swirl', speed: [1.2, 2.2], up: [1.5, 3] }, particle: dropParticle(c.pal, { life: [0.5, 0.8], size: [0.07, 0.12] }) });
      groundLight(c.vfx, c.pal.main, c.o.clone(), { radius: 1.2 + 0.3 * s, intensity: 0.35, dur: 0.4 });
    },
    release(c) {
      const { vfx, pal, lv, F } = c;
      const P = c.centre.clone().setY(0), R = c.area * 0.95, H = (0.12 + 0.03 * lv) * F;
      const open = 0.35, hold = 1.2 + 0.3 * lv, close = 0.32, end = open + hold + close, hits = 2 + lv;
      const mist = mix(pal.deep, pal.main, 0.6);
      const wp = whirlpool(pal);
      wp.mesh.position.set(P.x, 0.02, P.z);
      vfx.scene.add(wp.mesh);
      c.well = { x: P.x, z: P.z, radius: R * 1.25, dur: open + hold, strength: 0.9 };
      // flotsam riding the current: bits of foam circling the eye, slower out at the rim
      const ride = [0.35, 0.65].map((k, i) => vfx.emit({ layer: 'drop', follow: P.clone().setY(H * (0.4 + 0.5 * k)), burst: 10 + 4 * lv, killOnStop: true, orbit: { radius: R * k, speed: i ? 0.45 : 0.8, bob: 0.03, spread: 0.3 }, particle: { life: 600, size: [0.04, 0.07], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 1], [1, 1]] } }));
      let t = 0, next = 0, hit = 0, burst = false;
      const sm = (x) => { const q = Math.min(1, Math.max(0, x)); return q * q * (3 - 2 * q); };
      vfx.add({ update(dt) {
        t += dt;
        const o = sm(t / open), k = sm((t - open - hold) / close);
        // opens out from the eye, holds (breathing a little), then draws in on itself as it spins up
        const r = R * (0.2 + 0.8 * o) * (1 - 0.85 * k * k) * (1 + 0.03 * Math.sin(t * 7));
        wp.set(r, H * o * (1 - 0.7 * k));
        wp.u.uTime.value = t;
        wp.u.uSpin.value = (1.6 + 0.3 * lv) * (0.4 + 0.6 * o) * (1 + 1.8 * k);
        wp.u.uOut.value = 0.35 * (1 - o) + 0.5 * k;
        // the floor smoke turns with it and is drawn in
        if (t < end) vfx.stir?.spin({ x: P.x, z: P.z, radius: r * 1.3, spin: 5 * o * (1 + k), pull: 0.9 * o, dt });
        if (t >= next && t < open + hold) {
          next = t + 0.06;
          // spray thrown off the turning rim, low mist rolling round it
          vfx.emit({ layer: 'drop', follow: P.clone().setY(H * 0.8), burst: 5 + lv, shape: { type: 'ring', radius: r * 0.9 }, velocity: { mode: 'swirl', inward: -0.25, speed: [2, 3.6], up: [1, 2.4] }, particle: dropParticle(pal, { life: [0.35, 0.6], size: [0.05, 0.09] }) });
          vfx.emit({ layer: 'puff', follow: P.clone().setY(0.2), burst: 1, shape: { type: 'ring', radius: r * 0.95 }, velocity: { mode: 'swirl', inward: 0.3, speed: [1.2, 2] }, particle: { ...smokeP(mist, { emit: mul(pal.main, 0.5), size: [0.55, 0.8].map((x) => x * F), life: [0.7, 1.0], drag: 1.5, rise: 0.05 }), alpha: [[0, 0], [0.25, 0.3], [1, 0]] } });
          vfx.shake(0.04);
        }
        // the hits keep time with the turning, evenly through the hold; the burst out of the eye is the last
        while (hit < hits && t >= open + (hold * (hit + 0.5)) / hits) { hit += 1; c.hit(P.clone(), false); }
        if (!burst && k >= 1) {
          burst = true;
          ride.forEach((e) => e.stop());
          // the geyser: the held water thrown straight up out of the eye, falling back as rain, a ring of splash and
          // mist rolling out low, the floor left wet
          vfx.emit({ layer: 'drop', follow: P.clone().setY(0.2), burst: 50 + 12 * lv, shape: { type: 'disc', radius: 0.3 }, velocity: { mode: 'cone', dir: UP, angle: 0.22, speed: [6, 11 + lv] }, particle: dropParticle(pal, { life: [0.9, 1.4], size: [0.07, 0.14] }) });
          vfx.emit({ layer: 'drop', follow: P.clone().setY(0.15), burst: 30, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', speed: [2.5, 5], up: [2, 4] }, particle: dropParticle(pal, { life: [0.5, 0.8], size: [0.06, 0.11] }) });
          pillar(vfx, pal, P, { radius: [0.2, 0.55], height: [0.6, 2.6 + 0.4 * lv], grow: 0.08, dur: 0.5, out: 0.3, streaks: 14, speed: 5, len: 0.7, taper: 0.9, intensity: 0.9, body: 0.45 });
          vfx.emit({ layer: 'puff', follow: P.clone().setY(0.25), burst: 12, shape: { type: 'ring', radius: 0.5 }, velocity: { mode: 'radial', flat: true, speed: [2.5, 4.5] }, particle: { ...smokeP(mist, { emit: mul(pal.main, 0.6), size: [0.6, 0.9].map((x) => x * F), life: [0.8, 1.2], drag: 2.4, rise: 0.1 }), alpha: [[0, 0], [0.2, 0.4], [1, 0]] } });
          ringFx(vfx, pal, P, { r0: 0.3, r1: R * 1.1, w0: 0.08, w1: 0.01, duration: 0.45 });
          scorch(vfx, mix(pal.deep, [0, 0, 0], 0.55), P, { radius: R * 0.7, intensity: 0.45, dur: 4 });
          groundLight(vfx, pal.main, P, { radius: R * 1.2, intensity: 0.6, dur: 0.7 });
          vfx.stir?.impact({ x: P.x, z: P.z, radius: R * 1.1, strength: 1.3 });
          vfx.distort?.(P.clone().setY(0.6), { radius: 2.6 * F, strength: 0.06, dur: 0.35 });
          vfx.shake(0.45);
          c.hit(P.clone(), true);
        }
        if (t < end + 0.05) return true;
        wp.dispose();
        return false;
      } });
    },
    accent(c, p) {
      c.vfx.emit({ layer: 'drop', follow: p.clone().setY(0.2), burst: 14, shape: { type: 'ring', radius: 0.3 }, velocity: { mode: 'swirl', speed: [1, 2.4], up: [2.5, 4] }, particle: dropParticle(c.pal) });
      ringFx(c.vfx, c.pal, p, { r0: 0.2, r1: 1.4, w0: 0.05, w1: 0.01, duration: 0.35 });
    },
  },

  // ── WIND · Tempest ──────────────────────────────────────────────────────────────────────
  tornado: {
    charge: (c) => spiral(c.vfx, c.pal, c.anchor, { layer: 'streak', radius: c.radius + 0.6, height: c.height * 1.2, arms: 3, turns: 1.8, rise: 2, rate: 40, size: [0.03, 0.05], life: [0.3, 0.45] }),
    stage: (c, s) => c.vfx.emit({ layer: 'puff', follow: c.o.clone().setY(0.15), burst: 3 + s, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1.5, 2.5], up: [0.1, 0.3] }, particle: smokeP(dust(), { size: [0.2, 0.3], life: [0.6, 0.9], drag: 3, rise: 0.1 }) }),
    // a massive tornado stands in the middle of the area: a funnel of spinning wind widening up into the sky, a wall
    // of dust turning round it, debris flung out, and everything round it BLOWN OUT — the grass, the trees, the
    // ground smoke and the bodies (c.well with `out`, room.js) — the black hole's opposite. At the end it lets go:
    // the foot lifts, the rope loosens and thins away, one last push of the floor smoke.
    release(c) {
      const { vfx, pal, lv, F, centre, area } = c;
      const dur = 1.6 + 0.45 * lv, H = Math.min(4.6, 3.2 + 0.5 * lv), P = centre.clone().setY(0.02);
      const tone = mix(dust(), pal.main, 0.4), hits = 5 + 2 * lv;
      c.well = { x: P.x, z: P.z, radius: area * 1.4, dur, strength: 1, out: true };
      vfx.grade?.({ sat: 0.85, con: 1.08, bri: -0.06, hold: dur, release: 0.6 });
      // the funnel is all wind and dust, no solid shells: rings of smoke stacked up a spine, narrow at the floor and
      // flaring into a cloud at the top, each turning faster the lower it is. The spine sways like a rope (the top
      // drifts, the foot wanders), it reaches down from the cloud first, and at the end it flares out and is gone.
      // With the room's smoke there (vfx.stir.column, room.js), the funnel IS that smoke: one volume marched in the
      // atmosphere pass, turning and winding up. Without it (the lab), the rings of puffs stand in.
      const K = 11, rope = [], dark = mix(tone, [0.12, 0.11, 0.1], 0.45), vol = !!vfx.stir?.column;
      // a rope, not a cone: narrow at the floor, only a little wider at the top
      const rAt = (k) => F * (0.3 + 0.85 * Math.pow(k, 1.6));
      for (let i = 0; i < K; i++) {
        const k = i / (K - 1), at = P.clone().setY(0.15 + k * H), r = rAt(k);
        const col = mix(dark, tone, 0.35 + 0.5 * k);
        // many small, faint, overlapping puffs make one smooth band of smoke; few big ones read as separate clumps
        const smoke = vol ? null : vfx.emit({ layer: 'puff', follow: at, rate: (40 + 40 * k) * (1 + 0.15 * lv), duration: Infinity, orbit: { radius: r, speed: 1.9 - 1.1 * k, bob: 0.1 + 0.08 * k, spread: 0.16 }, particle: { ...smokeP(col, { size: [0.13 + 0.14 * r / F, 0.2 + 0.18 * r / F].map((x) => x * F), life: [0.7, 1.0], drag: 0, flow: 0, rise: 0 }), alpha: [[0, 0], [0.25, 0.34 - 0.06 * k], [0.75, 0.26 - 0.05 * k], [1, 0]] } });
        const wind = i % 2 ? null : vfx.emit({ layer: 'streak', follow: at, rate: 26, duration: Infinity, orbit: { radius: r * 1.08, speed: 2.4 - 1.2 * k, bob: 0.08, spread: 0.12 }, particle: { life: [0.2, 0.32], size: [0.025, 0.04], color: [[0, pal.core], [1, tone]], alpha: fade } });
        rope.push({ k, at, r, smoke, wind, ph: Math.random() * 6.28 });
      }
      // the cloud it hangs from: a wide, slow, dark wheel over the top
      const capAt = P.clone().setY(H + 0.35);
      const cap = vol ? null : vfx.emit({ layer: 'puff', follow: capAt, rate: 110, duration: Infinity, orbit: { radius: rAt(1) * 1.3, speed: 0.35, bob: 0.15, spread: 0.5 }, particle: { ...smokeP(dark, { size: [0.36, 0.52].map((x) => x * F), life: [1.0, 1.4], drag: 0, flow: 0, rise: 0 }), alpha: [[0, 0], [0.3, 0.28], [1, 0]] } });
      // debris caught at the foot and carried up and round it
      const lift = vfx.emit({ layer: 'shard', follow: rope[0].at, rate: 30 + 6 * lv, duration: Infinity, orbit: { radius: rAt(0.15) * 1.4, speed: 1.5, bob: 0.1, spread: 0.6 }, velocity: { mode: 'none', up: [1.6, 3.2] }, particle: { life: [0.8, 1.3], size: [0.04, 0.09], color: tone, alpha: fade } });
      const all = [...rope.flatMap((l) => [l.smoke, l.wind]), cap, lift].filter(Boolean);
      const sway = (k, time, ph) => {
        const top = Math.pow(k, 1.3) * 0.7 * F, foot = 0.3 * F;
        return [Math.sin(time * 0.9 + k * 2.2 + ph * 0.1) * top + Math.sin(time * 1.7) * foot, Math.cos(time * 0.7 + k * 1.8) * top + Math.cos(time * 1.3) * foot];
      };
      let t = 0, next = 0, n = 0, stopped = false;
      vfx.add({ update(dt) {
        t += dt;
        // the end is an unwinding, not a blast: the emitters stop at `dur`, the rope loosens and lifts off the floor
        // over the next second while the smoke already in the air thins out where it is
        const g = 1 - Math.pow(1 - Math.min(1, t / 0.5), 3), end = Math.min(1, Math.max(0, (t - dur) / 1.0));
        if (t >= dur && !stopped) { stopped = true; for (const e of all) e.stop(); }
        for (const l of rope) {
          // reaches down from the cloud: the top rings are in first, the foot touches down last
          const reach = Math.min(1, Math.max(0, g * 1.25 - (1 - l.k) * 0.25));
          const [dx, dz] = sway(l.k, t, l.ph);
          l.at.set(P.x + dx, 0.15 + l.k * H + end * (1 - l.k) * 0.8, P.z + dz);
          const r = l.r * (0.25 + 0.75 * reach) * (1 + end * 0.35);
          if (l.smoke) l.smoke.particle.orbit.radius = r;
          if (l.wind) l.wind.particle.orbit.radius = r * 1.08;
        }
        const [cx, cz] = sway(1, t, 0);
        // the floor smoke wound round the foot where it wanders, thrown out as it turns
        if (t < dur) vfx.stir?.spin({ x: rope[0].at.x, z: rope[0].at.z, radius: 2.6 * F, spin: 6 * g, pull: -0.6 * g, dt });
        capAt.set(P.x + cx, H + 0.35, P.z + cz);
        if (cap) cap.particle.orbit.radius = rAt(1) * 1.3 * (1 + end * 0.3);
        if (vol) {
          // reaches down from the sky over the first half second, the foot lifting off again as it lets go
          const at = (k) => { const [dx, dz] = sway(k, t, 0); return [P.x + dx, P.z + dz]; };
          vfx.stir.column({
            on: Math.min(1, t / 0.2) * (1 - end), foot: at(0), mid: at(0.5), top: at(1), H,
            r0: rAt(0) * (1 + end * 0.35), r1: rAt(1) * (1 + end * 0.35), lift: H * 0.9 * (1 - g) + end * H * 0.45,
            spin: 4.5, color: tone, density: 3.2 + 0.4 * lv,
          });
        }
        if (t < dur && t >= next) {
          next = t + 0.07;
          // the wind blowing OUT along the floor is the room's own floor smoke (stir.spin above), not thrown puffs;
          // only fine sand and debris are flung out
          vfx.emit({ layer: 'mote', follow: P.clone().setY(0.2), burst: 6, shape: { type: 'ring', radius: 0.9 * F }, velocity: { mode: 'radial', flat: true, speed: [3, 6], up: [0.2, 0.8] }, particle: { life: [0.4, 0.7], size: [0.02, 0.035], color: tone, drag: 1.5, gravity: -3, alpha: fade } });
          vfx.emit({ layer: 'shard', follow: P.clone().setY(rnd(0.5, 2.5)), burst: 3, shape: { type: 'ring', radius: 1.2 * F }, velocity: { mode: 'radial', speed: [5, 9], up: [0.5, 2] }, particle: { life: [0.5, 0.8], size: [0.04, 0.08], color: tone, gravity: -9, collide: true, bounce: 0.2, alpha: fade } });
          vfx.emit({ layer: 'streak', follow: P.clone().setY(0.5), burst: 4, shape: { type: 'ring', radius: 1.0 * F }, velocity: { mode: 'radial', flat: true, speed: [8, 13] }, particle: { life: [0.18, 0.28], size: [0.025, 0.04], color: pal.core, drag: 1, alpha: fade } });
          // what stands in it is struck over and over
          if (Math.floor((t / dur) * hits) > n) {
            n += 1;
            const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * area * 0.6;
            c.hit(centre.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), false);
            vfx.shake(0.1);
          }
        }
        if (end >= 1 && vol) vfx.stir.column({ on: 0 });
        return end < 1;
      } });
      // the last gust as it lets go: the floor smoke pushed out smoothly from under it, one heavy hit, no burst
      vfx.after(dur, () => {
        vfx.stir?.impact({ x: P.x, z: P.z, radius: area * 1.3, strength: 1.4 });
        vfx.distort?.(P.clone().setY(1), { radius: area * 1.0, strength: 0.05, dur: 0.5 });
        vfx.shake(0.3);
        c.hit(centre.clone(), true);
      });
    },
    accent(c, p) {
      flatArc(c.vfx, c.pal, p.clone(), { radius: 1.1, inner: 0.85, width: 0.6, dur: 0.35, spin: 8 });
      c.vfx.emit({ layer: 'star', follow: p.clone().setY(0.5), burst: 3, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [1.5, 3] }, particle: { life: [0.35, 0.5], size: [0.3, 0.5], rotVel: [-12, 12], color: [[0, c.pal.core], [1, c.pal.main]], sizeCurve: [[0, 0.3], [0.15, 1], [1, 0.4]], drag: 3, alpha: fade } });
    },
  },

  // ── ICE · Glacial Spikes ── spikes erupt along the line in sequence, the world freezes, and they all shatter
  // at once. The hold makes it a forest: more ranks, a wider brood round each spike, taller spikes (kept under
  // ~4 m, the top-down camera's limit), and at the end a crown of spikes standing round the tallest one.
  glacier: {
    charge(c) {
      // frost creeps out over the floor and a crust of crystals grows on the feet
      const items = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.28 + rnd(-0.3, 0.3), r = c.radius + rnd(0.2, 0.55);
        items.push({ p: c.o.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.25, 0.5), r: rnd(0.05, 0.09), tilt: [Math.cos(a), Math.sin(a)], lean: 0.6, delay: i * 0.05 });
      }
      crystalCluster(c.vfx, c.pal, items, { hold: 1.4 });
      scorch(c.vfx, mix(c.pal.main, c.pal.core, 0.6), c.o.clone(), { radius: 1.4, intensity: 0.25, dur: 2 });
      return null;
    },
    release(c) {
      const { vfx, pal, lv } = c;
      vfx.grade?.({ ...GRADES.freeze, hold: 1.4 + 0.3 * lv });
      const n = 4 + lv, step = 0.1, crownAt = 0.06 + n * step + 0.1, shatterAt = crownAt + 0.55 + 0.15 * lv;
      const floor = (p) => p.setY(0);
      for (let i = 0; i < n; i++) vfx.after(0.06 + i * step, () => {
        const k = (i + 1) / n, p = floor(c.at(k));
        // a rank of big sharp shards across a widening arc (the fire's front, in ice), each with a small brood
        // leaning out, all shattering together. About 5 tall to 1 wide: thin spikes read as blades in the floor.
        const items = [];
        for (const q0 of fanAt(c, k, { span0: 0.25, span1: 0.55, gap: 1.15 })) {
          const q = floor(q0.add(V(rnd(-0.2, 0.2), 0, rnd(-0.2, 0.2))));
          items.push({ p: q.clone(), h: Math.min(3.1, (1.4 + k * 0.8 + 0.3 * lv) * rnd(0.8, 1.05)), r: 0.42 * (1 + 0.1 * lv), tilt: [0, 0], lean: 0, delay: rnd(0, 0.04) });
          for (let j = 0; j < 3 + lv; j++) {
            const a = Math.random() * Math.PI * 2, r = rnd(0.35, 0.8);
            items.push({ p: q.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.7, 1.3) * (1 + 0.12 * lv), r: rnd(0.18, 0.28), tilt: [Math.cos(a), Math.sin(a)], lean: rnd(0.45, 0.8), delay: rnd(0.01, 0.07) });
          }
        }
        crystalCluster(vfx, pal, items, { hold: shatterAt - (0.06 + i * step) });
        star(vfx, p.clone().setY(0.5), pal.core, 0.8, 0.08);
        scorch(vfx, mix(pal.main, pal.core, 0.6), p, { radius: 1.3, intensity: 0.24, dur: 4 });
        // cold mist breathing off each rank as it comes up, and the first spray of shards
        vfx.emit({ layer: 'puff', follow: p.clone().setY(0.2), burst: 3, shape: { type: 'disc', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.8] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.5, 0.8], life: [1.2, 1.7], drag: 1.5, rise: 0.05 }) });
        vfx.emit({ layer: 'shard', follow: p.clone().setY(0.3), burst: 12 + 5 * lv, velocity: { mode: 'cone', dir: UP, angle: 0.8, speed: [3, 6.5] }, particle: { life: [0.3, 0.5], size: [0.06, 0.11], color: [[0, pal.core], [1, pal.main]], gravity: -9, drag: 2, alpha: fade } });
        // each shard is a jolt: the frame kicks, the air bends round it
        vfx.shake(0.18 + 0.04 * lv);
        vfx.distort?.(p.clone().setY(0.8), { radius: 2, strength: 0.045, dur: 0.25 });
        c.hit(p, false);
      });
      // the crown: the tallest spike at the end of the line, a ring of spikes round it leaning out
      vfx.after(crownAt, () => {
        const p = floor(c.at(1)), crown = [{ p: p.clone(), h: Math.min(3.8, 2.6 + 0.4 * lv), r: 0.8, tilt: [0, 0], lean: 0, delay: 0 }];
        const ring = 8 + 4 * lv;
        for (let j = 0; j < ring; j++) {
          const a = (j / ring) * 6.28 + rnd(-0.15, 0.15), r = rnd(0.5, 1.0) * (1 + 0.15 * lv);
          crown.push({ p: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(1.2, 2.2) * (1 + 0.12 * lv), r: rnd(0.3, 0.45), tilt: [Math.cos(a), Math.sin(a)], lean: rnd(0.4, 0.75), delay: 0.02 + j * 0.012 });
        }
        crystalCluster(vfx, pal, crown, { hold: shatterAt - crownAt });
        star(vfx, p.clone().setY(1.0), pal.core, 1.4, 0.1);
        vfx.distort?.(p.clone().setY(1), { radius: 3, strength: 0.05, dur: 0.35 });
        vfx.shake(0.25);
      });
      // the shatter: everything breaks at once, a white flash, shards everywhere, cold mist rolls out
      vfx.after(shatterAt, () => {
        const p = floor(c.at(1));
        vfx.screenFlash([0.85, 0.95, 1], 0.25, 0.06);
        vfx.shake(0.4 + 0.1 * lv);
        vfx.timePulse?.(c.at(0.6).setY(1), { radius: 7 + lv, strength: 0.05, dur: 0.7, desat: 0.7 });
        vfx.distort?.(p.clone().setY(1), { radius: 4.5, strength: 0.07, dur: 0.45 });
        vfx.emit({ layer: 'shard', follow: p.clone().setY(1.0), burst: 30 + 14 * lv, shape: { type: 'sphere', radius: 0.8 }, velocity: { mode: 'radial', speed: [3, 7], up: [1, 4.5] }, particle: { life: [0.5, 0.9], size: [0.07, 0.15], sizeVar: 0.5, color: [[0, pal.core], [1, pal.main]], gravity: -11, drag: 1.4, collide: true, bounce: 0.1, alpha: fade } });
        vfx.emit({ layer: 'puff', follow: c.at(0.5).setY(0.15), burst: 12 + 4 * lv, shape: { type: 'disc', radius: 1.8 + 0.3 * lv }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.5] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.55, 0.85], life: [1.4, 2.0], drag: 1.5, rise: 0 }) });
        c.hit(p, true);
      });
    },
    accent(c, p) {
      const items = [];
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, r = rnd(0.1, 0.5); items.push({ p: p.clone().setY(0).add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.5, 0.9), r: rnd(0.07, 0.11), tilt: [Math.cos(a), Math.sin(a)], lean: 0.6, delay: i * 0.02 }); }
      crystalCluster(c.vfx, c.pal, items, { hold: 0.5 });
    },
  },

  // ── POISON · Miasma Bloom ───────────────────────────────────────────────────────────────
  bloom: {
    charge: (c) => c.vfx.emit({ layer: 'bubble', follow: c.anchor, rate: 14, shape: { type: 'disc', radius: c.radius + 0.9 }, offset: V(0, 0.05, 0), particle: { life: [0.5, 0.9], size: [0.08, 0.16], sizeVar: 0.6, color: c.pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.3, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] } }),
    release(c) {
      const { vfx, pal, lv } = c;
      const p = c.centre.clone().setY(c.lift), R = 1.6 + lv * 0.4;
      const river = (k) => c.o.clone().lerp(p, k).setY(c.lift);
      // a toxic river spills along the line into the bloom
      // (thin, see-through fumes: a few big soft ones, never clumps of green balls)
      for (let i = 0; i < 4; i++) vfx.after(i * 0.05, () => vfx.emit({ layer: 'puff', follow: river((i + 0.5) / 4).setY(0.2), burst: 1, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.7] }, particle: { ...smokeP(mul(pal.main, 0.45), { emit: mul(pal.main, 0.6), size: [0.55, 0.8], life: [0.9, 1.2], drag: 2, rise: 0.15 }), alpha: [[0, 0], [0.25, 0.5], [1, 0]] } }));
      // sludge, not circles: shaded globs well up out of the floor, swell and pop, and throw drops that fall back
      const goo = (t) => mix(pal.main, pal.deep, t);
      const glob = (q, size) => vfx.emit({ layer: 'celpuff', follow: q.clone().setY(0.1), burst: 3, shape: { type: 'disc', radius: 0.3 * size }, velocity: { mode: 'none' }, particle: { life: [0.9, 1.4], size: [0.45 * size, 0.8 * size], sizeVar: 0.5, color: goo(rnd(0.2, 0.55)), sizeCurve: [[0, 0.15], [0.3, 1], [0.85, 1.1], [1, 1.25]], rise: 0.06, drag: 6, alpha: [[0, 1], [0.85, 1], [1, 0]] } });
      const n = 6 + lv * 2;
      for (let i = 0; i < n; i++) vfx.after(0.2 + i * 0.07, () => {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.8, q = p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
        glob(q, c.F * rnd(0.85, 1.2));
        inkSplat(vfx, mul(goo(0.7), 0.5), q.clone().setY(0), V(Math.cos(a), 0, Math.sin(a)), { radius: rnd(0.6, 0.95) * c.F, intensity: 0.8, dur: 6, grow: 0.15 });
        vfx.emit({ layer: 'drop', follow: q.clone().setY(0.25), burst: 9, shape: { type: 'ring', radius: 0.15 }, velocity: { mode: 'radial', flat: true, speed: [1, 2.2], up: [2, 3.8] }, particle: { life: [0.5, 0.8], size: [0.1, 0.17], color: [[0, pal.main], [1, goo(0.5)]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
        vfx.emit({ layer: 'bubble', follow: q.clone().setY(0.15), burst: 4, shape: { type: 'disc', radius: 0.3 }, particle: { life: [0.5, 0.8], size: [0.1, 0.18], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.35, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
        c.hit(q, false);
      });
      // then the whole bloom heaves up in one mass of sludge and bursts
      vfx.after(0.25 + n * 0.07, () => {
        star(vfx, p.clone().setY(0.4), pal.core, 1.2, 0.1);
        impactLight(vfx, pal, p.clone().setY(0), { radius: R * 1.2, intensity: 0.4, dur: 0.9, shadow: 0.3, point: 6 });
        for (let j = 0; j < 7; j++) {
          const a = (j / 7) * 6.28 + rnd(-0.3, 0.3), r = j === 0 ? 0 : rnd(0.4, 0.9) * R * 0.6;
          vfx.after(j * 0.03, () => glob(p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), c.F * (j === 0 ? 1.8 : 1.2)));
        }
        vfx.emit({ layer: 'drop', follow: p.clone().setY(0.3), burst: 26 + 6 * lv, shape: { type: 'disc', radius: R * 0.4 }, velocity: { mode: 'radial', speed: [1.5, 3.5], up: [3, 5.5] }, particle: { life: [0.6, 1.0], size: [0.12, 0.2], color: [[0, pal.main], [1, goo(0.5)]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
        vfx.emit({ layer: 'puff', follow: p.clone().setY(0.4), burst: 6, shape: { type: 'disc', radius: R * 0.8 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.4], up: [0.4, 0.9] }, particle: { ...smokeP(mul(pal.main, 0.45), { emit: mul(pal.main, 0.6), size: [0.7, 1.0], life: [1.1, 1.5], drag: 2, rise: 0.25 }), alpha: [[0, 0], [0.2, 0.55], [1, 0]] } });
        vfx.distort?.(p.clone().setY(0.5), { radius: 3, strength: 0.05, dur: 0.35 });
        vfx.shake(0.3 + 0.08 * lv);
        c.hit(p, true);
      });
    },
    accent(c, p) {
      c.vfx.emit({ layer: 'bubble', follow: p.clone().setY(0.1), burst: 8, shape: { type: 'disc', radius: 0.6 }, particle: { life: [0.6, 1], size: [0.08, 0.15], color: c.pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.35, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
      c.vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 2, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [0.2, 0.5], up: [0.3, 0.6] }, particle: smokeP(mul(c.pal.main, 0.5), { size: [0.35, 0.5], life: [0.9, 1.2], drag: 2, rise: 0.2 }) });
    },
  },

  // ── DARK · Void Collapse ────────────────────────────────────────────────────────────────
  collapse: {
    charge: (c) => c.vfx.emit({ layer: 'puff', follow: c.anchor, offset: V(0, c.height * 0.5, 0), rate: 10, shape: { type: 'shell', radius: 2.2 }, velocity: { mode: 'radial', speed: [-3.2, -2.4] }, particle: wispP(c.pal, { size: [0.22, 0.34], life: [0.5, 0.65], rise: 0 }) }),
    stage: (c, s) => c.vfx.distort?.(c.o.clone().setY(1), { radius: 2.2 + s * 0.4, strength: 0.05 + s * 0.01, dur: 0.25, well: true }),
    release(c) {
      const { vfx, pal, lv } = c;
      // the well sits in the middle of the area, and everything standing in it is dragged in (c.well → room.js)
      const p = c.centre.clone().setY(0), top = p.clone().setY(1.1), pull = 0.9 + lv * 0.35;
      vfx.grade?.({ ...GRADES.void, hold: pull + 0.6 });
      c.well = { x: p.x, z: p.z, radius: c.area * 1.35, dur: pull, strength: 1 };
      // 1 · the well: space bends inward, everything is pulled into a growing black sphere
      vfx.distort?.(top, { radius: 3.6 * c.G, strength: 0.09, dur: pull + 0.1, well: true });
      const pullP = vfx.emit({ layer: 'puff', follow: top, rate: 40 + 10 * lv, duration: pull, shape: { type: 'shell', radius: 2.8 * c.G }, velocity: { mode: 'radial', speed: [-6, -4.5] }, particle: bankP(pal, { size: [0.55, 0.85], life: [0.42, 0.55], drag: 0.3, peak: 0.45 }) });
      const pullS = vfx.emit({ layer: 'streak', follow: top, rate: 60, duration: pull, shape: { type: 'shell', radius: 3.2 * c.G }, velocity: { mode: 'radial', speed: [-9, -7] }, particle: { life: [0.3, 0.36], size: [0.025, 0.04], color: [[0, pal.deep], [0.5, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] } });
      // the floor's dust drawn in from the rim, low and slow
      vfx.emit({ layer: 'puff', follow: p.clone().setY(0.2), rate: 16 + 6 * lv, duration: pull, shape: { type: 'ring', radius: c.area * 1.1 }, velocity: { mode: 'radial', flat: true, speed: [-4.5, -3] }, particle: bankP(pal, { size: [0.9, 1.3], life: [0.8, 1.0], drag: 0.3, peak: 0.4 }) });
      const orb = glowOrb(vfx, pal, { dark: true });
      let t = 0;
      vfx.add({ update(dt) {
        t += dt;
        orb.u.uP.value.copy(top);
        orb.u.uTime.value += dt;
        const g = t < pull ? Math.pow(t / pull, 0.7) : Math.max(0, 1 - (t - pull) / 0.08);
        orb.u.uS.value = (0.9 + 0.2 * lv) * g * (1 + 0.06 * Math.sin(t * 40));
        if (t < pull + 0.1) return true;
        orb.m.removeFromParent(); orb.m.material.dispose();
        return false;
      } });
      for (let i = 1; i <= 2; i++) vfx.after((pull * i) / 3, () => c.hit(p, false));
      // 2 · the collapse and the nova: black fire bursts out in a ring, violet shockwave
      vfx.after(pull, () => {
        pullP.stop(); pullS.stop();
        star(vfx, top.clone(), pal.core, 2.0, 0.12);
        CEL_ELEMENTS.dark.slam(vfx, pal, p, { grade: false });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.28 + rnd(-0.2, 0.2), r = rnd(1.4, 2.0);
          vfx.after(0.02 + i * 0.015, () => vfx.emit({ layer: 'burst', follow: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), burst: 1, particle: darkBurstP(pal, rnd(1.0, 1.4), 0.7) }));
        }
        circleFx(vfx, pal, p, { preset: 'crit', radius: [1, 4.2], dur: 0.6, draw: 0.05, out: 0.3 });
        vfx.distort?.(top, { radius: 5, strength: 0.08, dur: 0.45 });
        vfx.timePulse?.(top, { radius: 8, strength: 0.06, dur: 0.6, desat: 0.85 });
        vfx.screenFlash(lightRGB(pal.main), 0.25, 0.06);
        vfx.shake(0.5);
        c.hit(p, true);
      });
    },
    accent(c, p) {
      c.vfx.distort?.(p.clone().setY(0.6), { radius: 1.6, strength: 0.05, dur: 0.2, well: true });
      c.vfx.emit({ layer: 'puff', follow: p.clone().setY(0.2), burst: 3, shape: { type: 'disc', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.6] }, particle: bankP(c.pal, { size: [0.6, 0.9], life: [1.0, 1.4] }) });
    },
  },

  // ── STORM ── a black storm cloud rolls in low over the far area, turning, lit from inside by lightning crawling
  // under it; rain drives down slanted; bolts come down all over it, forked and re-striking, and where each lands the
  // charge runs off over the floor in hopping arcs. Then the big one, in the middle.
  storm: {
    charge: (c) => c.vfx.emit({ layer: 'puff', follow: c.anchor, offset: V(0, 2.4, 0), rate: 8, shape: { type: 'disc', radius: 1.2 }, velocity: { mode: 'swirl', speed: [0.3, 0.6] }, particle: { ...smokeP(mix([0.03, 0.03, 0.04], c.pal.deep, 0.12), { emit: mul(c.pal.main, 0.35), size: [0.5, 0.75], life: [0.8, 1.1], rise: 0.05, drag: 1 }), alpha: [[0, 0], [0.3, 0.5], [1, 0]] } }),
    release(c) {
      const { vfx, pal, F, lv } = c;
      // over the middle of the area (the cursor, when the game aims it there)
      const T = c.centre.clone().setY(c.lift), R = 2.4 * F, cloudY = 2.7;
      const run = 1.5 + 0.45 * lv, black = mix([0.025, 0.025, 0.035], pal.deep, 0.1);
      vfx.grade?.({ sat: 0.32, con: 1.15, bri: -0.2, tint: [0.8, 0.86, 1.1], vig: 0.68, keep: 1, attack: 0.2, hold: run + 0.6, release: 0.7 });
      // the shadow it throws: the ground under it goes dark before anything strikes
      groundShadow(vfx, T, { radius: R * 1.5, intensity: 0.6, dur: run + 1.2 });
      // the cloud: a heavy black mass, low, wider than the area, turning; kept fed the whole time so it churns
      // instead of sitting as one puff, with a darker heart and ragged skirts hanging under it
      vfx.emit({ layer: 'puff', follow: T.clone().setY(cloudY), burst: 34, shape: { type: 'disc', radius: R * 1.05 }, velocity: { mode: 'swirl', inward: 0.15, speed: [0.3, 0.7] }, particle: { ...smokeP(black, { emit: mul(pal.main, 0.18), size: [1.0, 1.5].map((x) => x * F), life: [2.2, 2.8], rise: 0.0, drag: 0.6, flow: 0.3 }), alpha: [[0, 0], [0.15, 0.7], [0.8, 0.65], [1, 0]] } });
      vfx.emit({ layer: 'puff', follow: T.clone().setY(cloudY + 0.2), rate: 16, duration: run, shape: { type: 'disc', radius: R }, velocity: { mode: 'swirl', inward: 0.2, speed: [0.4, 0.9] }, particle: { ...smokeP(black, { emit: mul(pal.main, 0.15), size: [0.9, 1.35].map((x) => x * F), life: [1.6, 2.2], rise: 0.0, drag: 0.6, flow: 0.3 }), alpha: [[0, 0], [0.2, 0.7], [0.8, 0.6], [1, 0]] } });
      vfx.emit({ layer: 'puff', follow: T.clone().setY(cloudY - 0.5), rate: 8, duration: run, shape: { type: 'disc', radius: R * 0.9 }, velocity: { mode: 'none', up: [-0.35, -0.15] }, particle: { ...smokeP(black, { emit: mul(pal.main, 0.1), size: [0.6, 0.9].map((x) => x * F), life: [1.2, 1.6], rise: -0.1, drag: 1 }), alpha: [[0, 0], [0.3, 0.45], [1, 0]] } });
      // rain: driven down at a slant, stopping dead on the floor
      vfx.emit({ layer: 'streak', follow: T.clone().setY(cloudY - 0.4), rate: 200, duration: run, shape: { type: 'disc', radius: R }, velocity: { mode: 'cone', dir: [0.35, -1, 0.15], angle: 0.06, speed: [14, 17] }, inherit: 0, particle: { life: [0.24, 0.3], size: [0.018, 0.026], color: [[0, mix(pal.core, [0.8, 0.85, 0.95], 0.5)], [1, pal.main]], gravity: -4, collide: true, bounce: 0, alpha: [[0, 0], [0.2, 0.6], [1, 0.6]] } });
      // the cloud lit from inside: lightning crawling under it, the mass flashing round it
      const flicker = (n) => {
        spiderBolts(vfx, pal, T, R * 0.9, cloudY - 0.35, { n, width: 0.045 * F });
        vfx.flash?.({ pos: T.clone().setY(cloudY), color: lightRGB(pal.main), intensity: 9, dur: 0.12, radius: R * 2.2 });
        vfx.emit({ layer: 'puff', follow: T.clone().setY(cloudY - 0.1), burst: 2, shape: { type: 'disc', radius: R * 0.7 }, velocity: { mode: 'swirl', speed: [0.3, 0.6] }, particle: { ...smokeP(mix(black, pal.main, 0.25), { emit: mul(pal.core, 0.9), size: [0.8, 1.1].map((x) => x * F), life: [0.25, 0.4], rise: 0, drag: 1 }), alpha: [[0, 0], [0.15, 0.6], [1, 0]] } });
      };
      for (let t = 0.05; t < run; t += rnd(0.14, 0.3)) vfx.after(t, () => flicker(Math.random() < 0.35 ? 2 : 1));
      // bolts all over the area, at uneven times: forked, re-striking, the charge running off over the floor
      const n = 6 + lv * 3;
      const times = Array.from({ length: n }, () => 0.3 + Math.random() * (run - 0.45)).sort((a, b) => a - b);
      for (const at of times) vfx.after(at, () => {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R, p = T.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)).setY(0.04);
        const top = p.clone().add(V(rnd(-1.2, 1.2), cloudY - 0.2, rnd(-1.2, 1.2)));
        boltStrike(vfx, pal, top, p, { width: 0.075 * F, restrikes: Math.random() < 0.5 ? 1 : 2, forkN: 2 + Math.floor(Math.random() * 3), crawlN: 2 + (Math.random() < 0.5 ? 1 : 0), onLand: () => {
          // where it lands: lit smoke rolling out low, the floor and the bodies lit hard for a blink
          vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 4, shape: { type: 'ring', radius: 0.3 }, velocity: { mode: 'radial', flat: true, speed: [0.8, 1.6], up: [0.2, 0.5] }, particle: { ...smokeP(mix([0.08, 0.08, 0.1], pal.deep, 0.3), { emit: mul(pal.main, 0.7), size: [0.5, 0.8].map((x) => x * F), life: [0.9, 1.3], drag: 2, rise: 0.15 }), alpha: [[0, 0], [0.15, 0.55], [1, 0]] } });
          groundLight(vfx, pal.main, p, { radius: 1.6 * F, intensity: 0.75, dur: 0.35, flicker: 0.8 });
          vfx.flash?.({ pos: p.clone().setY(1.5), color: lightRGB(pal.main), intensity: 14, dur: 0.15, radius: 5 });
          vfx.screenFlash(lightRGB(pal.core), 0.05, 0.03);
          vfx.shake(0.08);
          c.hit(p, false);
        } });
      });
      // the last one is the big one, in the middle: a heavy bolt that strikes three times, the charge running off
      // in every direction
      vfx.after(run, () => {
        boltStrike(vfx, pal, T.clone().add(V(rnd(-0.5, 0.5), cloudY, rnd(-0.5, 0.5))), T.clone().setY(0.04), { width: 0.16 * F, restrikes: 2, forkN: 5, crawlN: 6, onLand: () => {
          CEL_ELEMENTS.lightning.slam(vfx, pal, T, { grade: false, bolt: false });
          vfx.shake(0.45);
          c.hit(T, true);
        } });
        flicker(3);
      });
    },
    accent(c, p) { boltStrike(c.vfx, c.pal, p.clone().add(V(rnd(-0.6, 0.6), 4.5, rnd(-0.6, 0.6))), p.clone().setY(0.04), { width: 0.05, restrikes: 1, forkN: 2, crawlN: 2 }); },
  },

  // ── GALE ── the wind closes a ring of turning smoke round the area, and inside it the air cuts: quick slashes
  // all over the circle, one after another, then an X across the middle and the ring blown apart ──
  gale: {
    charge: (c) => spiral(c.vfx, c.pal, c.anchor, { layer: 'streak', radius: c.radius + 0.7, height: 1.6, arms: 4, turns: 2.2, rise: 1.4, rate: 50, size: [0.03, 0.05], life: [0.25, 0.35] }),
    release(c) {
      const { vfx, pal, F, lv, centre, area } = c;
      const dur = 1.0 + 0.2 * lv;
      const P = centre.clone().setY(0.35 + c.lift);
      // the ring: the aura's soft bank smoke turning round the edge of the area, and a thinner haze inside it
      const wall = vfx.emit({ layer: 'puff', follow: P, rate: 26 + 6 * lv, duration: dur, orbit: { radius: area * 0.85, speed: 0.55, bob: 0.08, spread: 0.3 }, particle: bankP(pal, { size: [1.1, 1.6].map((x) => x * F), life: [0.9, 1.3], drag: 0, flow: 0.2, peak: 0.6 }) });
      const haze = vfx.emit({ layer: 'puff', follow: P.clone().setY(0.2 + c.lift), rate: 10 + 2 * lv, duration: dur, orbit: { radius: area * 0.45, speed: 0.4, bob: 0.05, spread: 0.6 }, particle: bankP(pal, { size: [0.9, 1.3].map((x) => x * F), life: [0.9, 1.3], drag: 0, flow: 0.2, peak: 0.3 }) });
      vfx.emit({ layer: 'streak', follow: P.clone().setY(0.7 + c.lift), rate: 50, duration: dur, orbit: { radius: area * 0.8, speed: 1.4, bob: 0.25, spread: 0.25 }, particle: { life: [0.25, 0.4], size: [0.025, 0.04], color: [[0, pal.core], [1, pal.main]], alpha: fade } });
      // the slashes: short sharp cuts at random points and angles inside the ring, fast, a few landing as hits
      const n = Math.round((10 + 4 * lv) * Math.min(1.6, Math.max(0.8, area / 4)));
      const hits = 5 + lv;
      for (let i = 0; i < n; i++) vfx.after(0.08 + (i / n) * (dur - 0.15), () => {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * area * 0.7;
        const p = centre.clone().add(V(Math.cos(a) * r, rnd(0.5, 1.1) + c.lift, Math.sin(a) * r));
        const b = Math.random() * Math.PI * 2, d = V(Math.cos(b), rnd(-0.25, 0.25), Math.sin(b)).normalize();
        cutLines(vfx, p, d, { color: mix(pal.core, [1, 1, 1], 0.5), len: rnd(1.6, 2.6) * F, width: rnd(0.05, 0.08) * F, n: 1 });
        vfx.emit({ layer: 'streak', follow: p, burst: 5, velocity: { mode: 'cone', dir: [d.x, 0, d.z], angle: 0.35, speed: [6, 11] }, particle: sparkP(pal, { gravity: 0, life: [0.12, 0.2], drag: 2 }) });
        if (i % 3 === 0) vfx.shake?.(0.06);
        if (Math.floor((i * hits) / n) !== Math.floor(((i + 1) * hits) / n)) c.hit(p.clone().setY(0), false);
      });
      // the end: an X across the middle, the ring blown out flat
      vfx.after(dur, () => {
        wall.stop(); haze.stop();
        const p = centre.clone().setY(0.7 + c.lift);
        for (const a of [0.6, -0.6]) cutLines(vfx, p, c.D.clone().applyAxisAngle(V(0, 1, 0), a), { color: [1, 1, 1], len: Math.min(4.6, area * 1.4) * F, width: 0.13 * F, n: 2 });
        star(vfx, p, pal.core, 1.6 * F, 0.1);
        vfx.emit({ layer: 'puff', follow: centre.clone().setY(0.25), burst: 18, shape: { type: 'ring', radius: area * 0.6 }, velocity: { mode: 'radial', flat: true, speed: [3, 5] }, particle: bankP(pal, { size: [1.0, 1.4].map((x) => x * F), life: [0.8, 1.2], peak: 0.5 }) });
        vfx.distort?.(p, { radius: area, strength: 0.06, dur: 0.3 });
        vfx.screenFlash([1, 1, 1], 0.12, 0.04);
        vfx.shake?.(0.35);
        c.hit(centre.clone(), true);
      });
    },
    accent(c, p) { cutLines(c.vfx, p.clone().setY(0.7), c.D.clone().applyAxisAngle(V(0, 1, 0), rnd(-1, 1)), { color: c.pal.core, len: 2.2, width: 0.06, n: 1 }); },
  },

  // ── DASH ── the attacker slides through everything in a blink; the cuts land a beat later ──
  dash: {
    charge: (c) => c.vfx.emit({ layer: 'streak', follow: c.anchor, offset: V(0, 0.15, 0), rate: 30, shape: { type: 'disc', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [-2.5, -1.5] }, particle: { life: [0.2, 0.3], size: [0.02, 0.035], color: [[0, c.pal.core], [1, c.pal.main]], alpha: fade } }),
    // The body itself goes through (c.move slides the hero), leaving a wake: afterimages, dust thrown off both
    // sides of the path, a soft seam on the floor. A held beat, then the air along the path gives way where each
    // cut was — puffs of the card's colour bursting, sparks, a ripple — and the whole path blows out in smoke.
    // No white cut lines and no white flash: it is the card's colour and the ground that sell it.
    release(c) {
      const { vfx, pal, F, o, centre, area } = c;
      // its own line, through the middle of the disc (the facing let the far end slide round the rim)
      const D = centre.clone().sub(o).setY(0);
      const toC = D.length();
      if (toC > 1e-3) D.divideScalar(toC); else D.copy(c.D);
      const S = V(-D.z, 0, D.x), length = Math.max(2, toC + area * 0.8);
      const at = (k, side = 0) => o.clone().addScaledVector(D, length * k).addScaledVector(S, side).setY(c.lift);
      const end = at(1), slide = 0.17;
      const soot = mix(dust(), pal.deep, 0.25), haze = mix(pal.main, [1, 1, 1], 0.25);
      c.move?.(end.clone().setY(0), slide);
      // the wake follows the body where it really is (a game slide runs on its own clock); without a body to
      // carry it walks the line on its own
      const body = new THREE.Vector3();
      let t = 0, last = o.clone(), ghost = 0;
      vfx.add({ update(dt) {
        t += dt;
        const p = c.move && c.anchor ? c.anchor.getWorldPosition(body).setY(0) : o.clone().lerp(end, Math.min(1, t / slide)).setY(0);
        const moved = p.distanceTo(last);
        if (moved > 0.02) {
          vfx.stir?.line({ ax: last.x, az: last.z, bx: p.x, bz: p.z, radius: 0.9, drag: 3, clear: 0.85 });
          if (c.anchor && (ghost += moved) > 0.45) { ghost = 0; ghostOnce(vfx, pal, c.anchor, { life: 0.4, opacity: 0.45 }); }
          for (const s of [1, -1]) vfx.emit({ layer: 'puff', follow: p.clone().addScaledVector(S, 0.2 * s).setY(0.12), burst: 1, velocity: { mode: 'cone', dir: [S.x * s, 0.3, S.z * s], angle: 0.4, speed: [1.8, 3] }, particle: smokeP(soot, { size: [0.45, 0.7].map((x) => x * F), life: [0.6, 0.9], drag: 2.6, rise: 0.12 }) });
          vfx.emit({ layer: 'streak', follow: p.clone().setY(0.7), burst: 3, shape: { type: 'sphere', radius: 0.45 }, velocity: { mode: 'cone', dir: D.clone().negate(), angle: 0.12, speed: [6, 10] }, particle: { life: [0.12, 0.2], size: [0.02, 0.035], color: [[0, pal.core], [1, pal.main]], drag: 2, alpha: fade } });
          last.copy(p);
        }
        return t < slide * 4 && p.distanceTo(end.clone().setY(0)) > 0.15;
      } });
      const seam = zoneFx(vfx, pal, o.clone(), { shape: 'seam', dir: D, length, width: 0.45 * F, draw: slide, hold: 0.7, fill: 0.85, intensity: 0.9 });
      // a held beat, then the cuts give way along the path one after another, then the whole path blows out
      const n = 4 + c.lv;
      vfx.after(slide + 0.3, () => {
        vfx.hitstop(0.07);
        for (let i = 0; i < n; i++) {
          const p = at((i + 0.6) / (n + 0.2), rnd(-0.3, 0.3));
          vfx.after(i * 0.04, () => {
            const q = p.clone().setY(0.7);
            vfx.emit({ layer: 'puff', follow: q, burst: 6, shape: { type: 'sphere', radius: 0.2 }, velocity: { mode: 'radial', speed: [1.5, 3] }, particle: { ...smokeP(haze, { emit: pal.main, size: [0.4, 0.6].map((x) => x * F), life: [0.35, 0.5], drag: 4, rise: 0.2 }), alpha: [[0, 0], [0.12, 0.85], [1, 0]] } });
            vfx.emit({ layer: 'streak', follow: q, burst: 10, velocity: { mode: 'radial', speed: [4, 8] }, particle: sparkP(pal) });
            vfx.distort?.(q, { radius: 1.3 * F, strength: 0.05, dur: 0.22 });
            impactLight(vfx, pal, p, { radius: 1.6, intensity: 0.55, dur: 0.35, point: 7 });
            c.hit(p.clone().setY(0), false);
          });
        }
        vfx.after(n * 0.04 + 0.08, () => {
          seam.fire();
          // the path blows out: smoke shoved off both sides along its whole length, the floor lit under it
          for (let j = 0; j <= 6; j++) {
            const p = at(j / 6).setY(0.2);
            for (const s of [1, -1]) vfx.emit({ layer: 'puff', follow: p.clone().addScaledVector(S, 0.3 * s), burst: 3, velocity: { mode: 'cone', dir: [S.x * s, 0.2, S.z * s], angle: 0.5, speed: [3, 5] }, particle: smokeP(soot, { emit: mul(pal.main, 0.5), size: [0.65, 1].map((x) => x * F), life: [0.9, 1.3], drag: 2.4, rise: 0.15 }) });
            groundLight(vfx, pal.main, p, { radius: 1.1, intensity: 0.6, dur: 0.6 });
          }
          vfx.distort?.(at(0.5).setY(0.6), { radius: length * 0.6, strength: 0.05, dur: 0.3 });
          vfx.shake(0.45);
          c.hit(at(1), true);
        });
      });
    },
    accent(c, p) { c.vfx.distort?.(p.clone().setY(0.6), { radius: 1.2, strength: 0.04, dur: 0.2 }); },
  },

  // ── SINGULARITY ── a black hole opens far away, its disk of smoke spinning, pulling all in ──
  singularity: {
    charge: (c) => c.vfx.emit({ layer: 'puff', follow: c.anchor, offset: V(0, 1, 0), rate: 10, shape: { type: 'shell', radius: 2.2 }, velocity: { mode: 'radial', speed: [-3.2, -2.4] }, particle: wispP(c.pal, { size: [0.22, 0.34], life: [0.5, 0.65], rise: 0 }) }),
    release(c) {
      const { vfx, pal, F } = c;
      // the black hole hangs over the middle of the area, longer the longer the hold, and drags in everything
      // standing under it (c.well → room.js pulls the bodies) until it snaps shut
      const P = c.centre.clone().setY(1.3), dur = 1.9 + c.lv * 0.55;
      vfx.grade?.({ ...GRADES.void, hold: dur, release: 0.6 });
      c.well = { x: P.x, z: P.z, radius: c.area * 1.5, dur, strength: 1.2 };
      const orb = glowOrb(vfx, pal, { dark: true });
      // the accretion disk: dark smoke and bright streaks orbiting it, tilted toward the camera
      const disk = vfx.emit({ layer: 'puff', follow: P, burst: 64 + 12 * c.lv, killOnStop: true, orbit: { radius: 1.45 * F, speed: 0.7, bob: 0.12, spread: 0.6 }, particle: { ...bankP(pal, { emit: mul(pal.main, 0.6), size: [0.85, 1.25].map((x) => x * F), drag: 0, flow: 0.15 }), life: 600, alpha: [[0, 0.3], [1, 0.3]] } });
      const ring = vfx.emit({ layer: 'streak', follow: P, burst: 60, killOnStop: true, orbit: { radius: 0.85 * F, speed: 1.5, bob: 0.06, spread: 0.4 }, particle: { life: 600, size: [0.03, 0.05], color: [[0, pal.core], [1, pal.core]], alpha: [[0, 1], [1, 1]] } });
      // the pull: dust and light from all around streaming in
      const pull = vfx.emit({ layer: 'puff', follow: P.clone().setY(0.2), rate: 22 + 8 * c.lv, duration: dur, shape: { type: 'ring', radius: Math.max(c.area * 1.2, 3) }, velocity: { mode: 'radial', flat: true, speed: [-5, -3.5] }, particle: bankP(pal, { size: [0.9, 1.3].map((x) => x * F), life: [0.8, 1.0], drag: 0.3, peak: 0.4 }) });
      const streaks = vfx.emit({ layer: 'streak', follow: P, rate: 70, duration: dur, shape: { type: 'shell', radius: 3.6 * F }, velocity: { mode: 'radial', speed: [-9, -7] }, particle: { life: [0.36, 0.42], size: [0.025, 0.04], color: [[0, pal.deep], [0.5, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] } });
      let t = 0, nextWell = 0, nextHit = 0.2;
      vfx.add({ update(dt) {
        t += dt;
        orb.u.uP.value.copy(P); orb.u.uTime.value += dt;
        const g = t < dur ? Math.min(1, t / 0.4) : Math.max(0, 1 - (t - dur) / 0.08);
        orb.u.uS.value = 1.15 * F * g * (1 + 0.04 * Math.sin(t * 30));
        if (t < dur && t >= nextWell) { nextWell = t + 0.28; vfx.distort?.(P, { radius: 3.4 * F, strength: 0.07, dur: 0.32, well: true }); }
        if (t < dur && t >= nextHit) { nextHit = t + 0.3; c.hit(P.clone().setY(0), false); }
        if (t < dur + 0.1) return true;
        orb.m.removeFromParent(); orb.m.material.dispose();
        return false;
      } });
      // collapse: everything snaps in, then a white star and a bending shockwave
      vfx.after(dur, () => {
        disk.stop(true); ring.stop(true); pull.stop(); streaks.stop();
        star(vfx, P, pal.core, 2.4 * F, 0.12);
        vfx.distort?.(P, { radius: 5.5 * F, strength: 0.09, dur: 0.5, split: 2 });
        vfx.timePulse?.(P, { radius: 9, strength: 0.07, dur: 0.6, desat: 0.85 });
        circleFx(vfx, pal, P.clone().setY(0), { preset: 'crit', radius: [1, 4.5 * F], dur: 0.6, draw: 0.05, out: 0.3 });
        vfx.emit({ layer: 'puff', follow: P.clone().setY(0.2), burst: 14, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [3, 5.5] }, particle: bankP(pal, { size: [0.9, 1.3], life: [1.0, 1.4], peak: 0.6 }) });
        vfx.screenFlash(lightRGB(pal.main), 0.22, 0.06);
        vfx.shake(0.5);
        c.hit(P.clone().setY(0), true);
      });
    },
    accent(c, p) { c.vfx.distort?.(p.clone().setY(0.6), { radius: 1.6, strength: 0.06, dur: 0.25, well: true }); },
  },

  // ── METEOR ── a blazing mass falls from the sky at an angle; the ground erupts in a smoke wave ──
  meteor: {
    charge: (c) => c.vfx.emit({ layer: 'ember', follow: c.anchor, offset: V(0, 0.2, 0), rate: 20, shape: { type: 'disc', radius: 1.2 }, velocity: { mode: 'none', up: [1.5, 3] }, particle: emberP(c.pal, { life: [0.6, 0.9] }) }),
    release(c) {
      const { vfx, pal, D, F } = c;
      // it comes down on the middle of the area, falling in from behind along the way it was thrown
      const T = c.centre.clone().setY(c.lift), from = T.clone().addScaledVector(D, -3.5).add(V(0, 9, 0)), fall = 0.5;
      circleFx(vfx, pal, T, { preset: 'charge', radius: [3 * F, 1.2 * F], dur: fall, draw: 0.1, out: 0.1 });
      const head = new THREE.Object3D();
      const orb = glowOrb(vfx, pal, {});
      const trail = vfx.emit({ layer: 'burst', follow: head, rate: 36, duration: fall, particle: burstP(pal, 0.9 * F, 0.4) });
      const smoke = vfx.emit({ layer: 'puff', follow: head, rate: 24, duration: fall, shape: { type: 'sphere', radius: 0.3 }, particle: { ...smokeP([0.07, 0.055, 0.05], { emit: mul(pal.main, 0.6), size: [0.6, 0.9].map((x) => x * F), life: [0.8, 1.1], rise: 0.2 }) } });
      let t = 0;
      vfx.add({ update(dt) {
        t += dt;
        const k = Math.min(1, t / fall);
        head.position.lerpVectors(from, T, k * k);
        orb.u.uP.value.copy(head.position); orb.u.uS.value = 0.7 * F; orb.u.uTime.value += dt;
        if (k < 1) return true;
        orb.m.removeFromParent(); orb.m.material.dispose();
        return false;
      } });
      vfx.after(fall, () => {
        trail.stop(); smoke.stop();
        // the impact: a huge fireball, a wave of smoke rolling out along the ground, debris flying
        vfx.emit({ layer: 'burst', follow: T.clone(), burst: 1, particle: burstP(pal, 3.2 * F, 1.0) });
        vfx.emit({ layer: 'puff', follow: T.clone().setY(0.25), burst: 22, shape: { type: 'ring', radius: 0.8 }, velocity: { mode: 'radial', flat: true, speed: [3.5, 6.5] }, particle: { ...smokeP([0.08, 0.065, 0.06], { emit: mul(pal.main, 0.55), size: [0.7, 1.1].map((x) => x * F), life: [1.0, 1.5], drag: 2.2, rise: 0.25 }) } });
        vfx.emit({ layer: 'shard', follow: T.clone().setY(0.4), burst: 28, velocity: { mode: 'cone', dir: UP, angle: 1.0, speed: [5, 10] }, particle: { life: [0.6, 1.0], size: [0.07, 0.14], sizeVar: 0.6, rotVel: [-9, 9], color: [[0, pal.core], [0.4, pal.main], [1, mul(pal.deep, 0.5)]], gravity: -14, collide: true, bounce: 0.2, alpha: fade } });
        vfx.emit({ layer: 'ember', follow: T.clone().setY(0.6), burst: 30, shape: { type: 'sphere', radius: 1 }, velocity: { mode: 'radial', speed: [2, 5], up: [1, 4] }, particle: emberP(pal, { life: [1, 1.8] }) });
        circleFx(vfx, pal, T, { preset: 'shock', radius: [0.8, 5 * F], dur: 0.6, draw: 0.04, out: 0.3 });
        scorch(vfx, [0.05, 0.035, 0.03], T, { radius: 2.4 * F, intensity: 0.55, dur: 4 });
        impactLight(vfx, pal, T, { radius: 4.5 * F, intensity: 1, dur: 1.2, flicker: 0.5, point: 22 });
        vfx.distort?.(T.clone().setY(0.5), { radius: 4.5 * F, strength: 0.08, dur: 0.45 });
        vfx.screenFlash(lightRGB(pal.core), 0.2, 0.05);
        vfx.shake(0.7);
        c.hit(T, true);
      });
    },
    accent(c, p) { c.vfx.emit({ layer: 'burst', follow: p.clone(), burst: 1, particle: burstP(c.pal, 1.1, 0.5) }); },
  },

  // ── NOVA ── everything bursts outward from the attacker: a wave of light and smoke on the floor ──
  nova: {
    charge: (c) => c.vfx.emit({ layer: 'mote', follow: c.anchor, offset: V(0, 1, 0), burst: 12, killOnStop: true, orbit: { radius: 1.1, speed: 0.9, bob: 0.4, spread: 0.3 }, particle: { life: 600, size: [0.07, 0.11], color: c.pal.core, alpha: [[0, 1], [1, 1]] } }),
    release(c) {
      const { vfx, pal, o, F } = c;
      for (let w = 0; w < 2; w++) vfx.after(w * 0.16, () => {
        circleFx(vfx, pal, o, { preset: 'shock', radius: [0.6, (5.5 - w * 1.5) * F], dur: 0.6, draw: 0.04, out: 0.3, intensity: 1.2 - w * 0.4 });
        vfx.emit({ layer: 'puff', follow: o.clone().setY(0.25), burst: 18, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [5, 8].map((x) => x * F) }, particle: { ...smokeP(mul(pal.main, 0.45), { emit: pal.main, size: [0.55, 0.85].map((x) => x * F), life: [0.6, 0.85], drag: 2.5, rise: 0.15 }), alpha: [[0, 0], [0.15, 0.8], [1, 0]] } });
        vfx.distort?.(o.clone().setY(0.8), { radius: (6 - w * 2) * F, strength: 0.08, dur: 0.45 });
      });
      pillar(vfx, pal, o, { radius: [0.3, 0.8], height: [0.4, 3.2], grow: 0.08, dur: 0.5, out: 0.25, streaks: 20, speed: 3.5, len: 0.5, taper: 1.1, intensity: 1.1, body: 0.4 });
      vfx.emit({ layer: 'streak', follow: o.clone().setY(0.8), burst: 40, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [9, 15] }, particle: sparkP(pal, { gravity: -2, life: [0.25, 0.4] }) });
      impactLight(vfx, pal, o, { radius: 5 * F, intensity: 0.9, dur: 0.9, point: 20 });
      vfx.screenFlash(lightRGB(pal.core), 0.2, 0.05);
      for (let i = 1; i <= 3; i++) vfx.after(i * 0.08, () => c.hit(o.clone().addScaledVector(c.D, i * 1.5), i === 3));
    },
    accent(c, p) { c.vfx.distort?.(p.clone().setY(0.6), { radius: 1.8, strength: 0.05, dur: 0.25 }); },
  },

  // ── VOLLEY · Fireball ── a fan of the element's own projectiles (attack.js, the dev menu's "shoot") thrown from
  // the body across the area, one after another, each landing where the ground shows; the last is the big one.
  // The hold adds balls and makes them bigger, and they still land inside the disc.
  volley: {
    charge: (c) => c.vfx.emit({ layer: 'ember', follow: c.anchor, offset: V(0, 1.0, 0), rate: 26, shape: { type: 'sphere', radius: 0.5 }, velocity: { mode: 'radial', speed: [0.4, 1], up: [0.4, 1.2] }, particle: emberP(c.pal, { life: [0.4, 0.7] }) }),
    release(c) {
      const { vfx, pal, lv, F, centre, area, D, S, o } = c;
      const n = 3 + 2 * lv, el = c.el ?? 'fire', pals = () => pal;
      const from = o.clone().setY(1.2).addScaledVector(D, 0.5);
      for (let i = 0; i < n; i++) vfx.after(i * 0.09, () => {
        const last = i === n - 1;
        // spread over the disc: a fan from the near edge to the far one, the last ball dead centre
        const k = last ? 0 : (i / Math.max(1, n - 2)) * 2 - 1;
        const fwd = last ? 0 : rnd(-0.55, 0.75);
        const to = centre.clone().addScaledVector(S, k * area * 0.75).addScaledVector(D, fwd * area).setY(0.35);
        projectile(vfx, { from: from.clone().addScaledVector(S, rnd(-0.3, 0.3)), to, speed: 15, elements: [el], pals, power: last ? 'crit' : 'heavy', cut: false, juice: last, size: (last ? 0.95 : 0.55 + 0.08 * lv) * F, onHit: (p) => {
          vfx.emit({ layer: 'burst', follow: p.clone().setY(0.4), burst: 1, particle: burstP(pal, (last ? 2.6 : 1.3) * F, last ? 0.9 : 0.6) });
          // the fire it leaves: a patch round where it landed (the aftermath burns there and nowhere else), and
          // flame splashed out low over that patch at once, so the ground catches as it hits — no ring, no circle
          const pr = (last ? 1.7 : 1.05 + 0.1 * lv) * F;
          c.spots.push({ x: p.x, z: p.z, r: pr });
          vfx.emit({ layer: 'flame', follow: p.clone().setY(0.05), burst: last ? 22 : 10, shape: { type: 'disc', radius: pr * 0.55 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.8] }, particle: flameP(pal, { life: [0.6, 1.0], size: [0.6, 0.95].map((x) => x * F), rise: 0.35, drag: 4 }) });
          scorch(vfx, [0.05, 0.035, 0.03], p.clone().setY(0), { radius: (last ? 1.8 : 0.9) * F, intensity: 0.45, dur: 3 });
          vfx.emit({ layer: 'ember', follow: p.clone().setY(0.4), burst: last ? 24 : 8, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [1.5, 4], up: [1, 3] }, particle: emberP(pal, { life: [0.6, 1.2] }) });
          if (last) { impactLight(vfx, pal, p, { radius: 4 * F, intensity: 1, dur: 0.9, point: 20 }); vfx.shake(0.55); }
          c.hit(p.clone().setY(0), last);
        } });
      });
    },
    accent(c, p) { c.vfx.emit({ layer: 'burst', follow: p.clone(), burst: 1, particle: burstP(c.pal, 1.0, 0.5) }); },
  },
};

// Specials are STYLES, not elements: any style plays in any colour set. A card set without a
// chosen style gets the one its colour family suggests (ELEMENT_STYLE); ULTS keeps the old
// element-keyed lookup working.
export const ELEMENT_STYLE = { energy: 'rift', fire: 'inferno', lightning: 'storm', water: 'tidal', wind: 'gale', ice: 'glacier', poison: 'bloom', dark: 'collapse', light: 'nova', sand: 'tornado' };
export const ULTS = new Proxy({}, { get: (_, k) => STYLES[ELEMENT_STYLE[k] ?? k], has: (_, k) => !!STYLES[ELEMENT_STYLE[k] ?? k], ownKeys: () => Object.keys(ELEMENT_STYLE), getOwnPropertyDescriptor: (_, k) => ({ enumerable: true, configurable: true, value: STYLES[ELEMENT_STYLE[k] ?? k] }) });
const styleOf = (el) => STYLES[ELEMENT_STYLE[el] ?? el];

// What a style does to the ROOM, as opposed to what it draws (STYLES): `light` is how hard it lights the floor
// and the bodies round it, `dark` (1) whether it takes the sky down (GRADES.overcast) while it runs. A release
// reads this next to its own shape, so a storm darkens the world and a bloom barely lights it. `pull` marks a
// style that drags bodies to its middle (it sets `c.well`, and room.js moves them).
export const STYLE_WORLD = {
  rift: { light: 0.8, dark: 0 },
  inferno: { light: 1.3, dark: 0 },
  strikes: { light: 1.6, dark: 1 },
  tidal: { light: 0.7, dark: 0 },
  tornado: { light: 0.6, dark: 0 },
  glacier: { light: 1.0, dark: 0 },
  bloom: { light: 0.45, dark: 0 },
  collapse: { light: 0.4, dark: 1, pull: 1 },
  storm: { light: 1.7, dark: 1 },
  gale: { light: 0.5, dark: 0 },
  dash: { light: 0.7, dark: 0 },
  singularity: { light: 0.55, dark: 1, pull: 1 },
  meteor: { light: 1.4, dark: 0 },
  nova: { light: 1.5, dark: 0 },
  volley: { light: 1.2, dark: 0 },
};
// The kit as an extra special sees it (chargeUlt `extras`): the same runtime, with the calls that own the whole
// screen — grade, slow motion, time pulse, zoom, hitstop — made silent, and its flashes and shakes softened.
function quietVfx(vfx) {
  const mute = {
    grade: () => ({ release() {} }),
    slowMo() {}, timePulse() {}, zoomPunch() {}, hitstop() {},
    screenFlash: (rgb, i = 0.2, s) => vfx.screenFlash(rgb, i * 0.35, s),
    shake: (a = 0.2) => vfx.shake(a * 0.5),
  };
  return new Proxy(vfx, {
    get(t, k) {
      if (k in mute) return mute[k];
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

export function chargeUlt(vfx, { anchor, elements = ['energy'], pals, aura, style = 'auto', move = null, stages = 3, stageTime = 0.32, radius = 0.32, height = 1.65, extras = [] }) {
  const els = elements.length ? elements : ['energy'];
  const el0 = els[0];
  const key = STYLES[style] ? style : (ELEMENT_STYLE[el0] ?? 'rift');
  const ST = STYLES[key];
  const pal0 = pals(els[0]);
  const F = FX_SCALE.value;
  // A special works a little above the ground: at floor level every style reads as a decal, and the smoke and the
  // blades of light have nowhere to stand. `at()` lifts what a style draws by this much, while the floor circle —
  // the area, which IS on the ground — stays where the ground is.
  const LIFT = 0.3 * F;
  const at = () => anchor.getWorldPosition(new THREE.Vector3()).setY(0);
  const base = { vfx, pals, els, el: el0, style: key, pal: pal0, anchor, radius, height, F, move, get o() { return at(); } };
  // the hold: a soft circle of light under the feet, smoke and light drawn in from all round into
  // a growing orb of power at the hands, the world greying out. No body wrap: the game outlines it.
  const circle = circleFx(vfx, pal0, at(), { preset: 'power', radius: 1.2, dur: Infinity, draw: 0.3, out: 0.3, follow: anchor, intensity: 0.5 });
  const orb = glowOrb(vfx, pal0, { rings: 0 });
  const handY = height * 0.55;
  const smoke = vfx.emit({ layer: 'puff', follow: anchor, offset: V(0, handY, 0), rate: 16, shape: { type: 'shell', radius: 2.1 * F }, velocity: { mode: 'radial', speed: [-4.2, -3.2] }, particle: { ...smokeP(mix([0.05, 0.05, 0.06], pal0.deep, 0.3), { emit: mul(pal0.main, 0.8), size: [0.28, 0.42].map((x) => x * F), life: [0.48, 0.56], rise: 0, drag: 0.2, flow: 0.3 }), alpha: [[0, 0], [0.35, 0.5], [1, 0]], sizeCurve: [[0, 1], [1, 0.3]] } });
  const converge = vfx.emit({ layer: 'streak', follow: anchor, offset: V(0, handY, 0), rate: 40, shape: { type: 'shell', radius: 1.8 * F }, velocity: { mode: 'radial', speed: [-7, -5] }, particle: { life: [0.2, 0.28], size: [0.02, 0.035], color: [[0, pal0.deep], [0.6, pal0.main], [1, pal0.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] } });
  const own = ST.charge?.(base) ?? null;
  aura?.set(true);
  const grade = vfx.grade?.('ult'); // the world greys while the hold builds; the effect keeps its colour
  // THE THREE LEVELS. The hold climbs three of them, one per third of the charge, pulsing at each; the release
  // plays at whichever level it reached. `h.set(0..1)` drives the same three off something other than the clock —
  // a bar, a resource, a cutscene — and from then on the clock stops moving the stage, so the release reads the
  // driver. `h.level` is the continuous 0..1 the stage is taken from, for a gauge to draw.
  const levels = 3;
  const h = { stage: 0, t: 0, level: 0, levels, driven: null, released: false, style: key };
  /** Drive the charge from a value (0..1) rather than the clock: the stage pops land on the thirds. */
  h.set = (v) => { h.driven = Math.max(0, Math.min(1, Number(v) || 0)); };
  /** Back to the card's own timing. */
  h.free = () => { h.driven = null; };
  let orbOut = -1;
  vfx.add({ update: (dt) => {
    orb.u.uTime.value += dt;
    if (orbOut >= 0) {
      // the orb bursts into the release, then is gone
      orbOut += dt;
      orb.u.uS.value *= 1 + dt * 6; orb.u.uOut.value = Math.min(1, orbOut / 0.12);
      if (orbOut < 0.12) return true;
      orb.m.removeFromParent(); orb.m.material.dispose();
      return false;
    }
    if (h.released) return true;
    h.t += dt;
    // one level per third of the card's own `charge` seconds
    const perLevel = (stageTime * Math.max(1, stages)) / levels;
    const k = h.driven != null ? h.driven : Math.min(1, h.t / (perLevel * levels));
    h.level = k;
    const s = Math.min(levels, Math.floor(k * levels + 1e-4));
    const hp = fx(anchor.getWorldPosition(new THREE.Vector3())); hp.y += handY;
    orb.u.uP.value.copy(hp);
    orb.u.uS.value = (0.12 + 0.3 * k) * F * (1 + 0.06 * Math.sin(h.t * 40));
    circle.mesh.scale.setScalar((1.2 + 0.35 * k) * 2);
    circle.gain = 0.5 + 0.5 * k;
    if (s > h.stage) {
      h.stage = s;
      // a stage pop in the next card's colour (merged cards take turns): a puff of smoke and light
      // with other cards riding on the special (`extras`), the pops take turns through their colours
      const turn = extras.length ? (s - 1) % (extras.length + 1) : 0, x = turn > 0 ? extras[turn - 1] : null;
      const el = x ? (x.element ?? 'energy') : els[(s - 1) % els.length], pal = x ? x.pal : pals(el);
      const popStage = x ? STYLES[x.style]?.stage : styleOf(el)?.stage;
      const G = 1 + 0.4 * (s - 1); // each level is a bigger bang than the one before it
      vfx.emit({ layer: 'puff', follow: at().setY(0.2), burst: Math.round((10 + s * 5) * G), shape: { type: 'ring', radius: 0.45 * G }, velocity: { mode: 'radial', flat: true, speed: [2.5 * G, (3.5 + s) * G] }, particle: { ...smokeP(mix([0.05, 0.05, 0.06], pal.deep, 0.3), { emit: mul(pal.main, 0.8), size: [0.4, 0.58].map((x) => x * F * G), life: [0.45, 0.6], drag: 3, rise: 0.3 }), alpha: [[0, 0], [0.2, 0.5], [1, 0]] } });
      star(vfx, hp.clone(), pal.core, (0.8 + s * 0.4) * F * G, 0.08);
      vfx.zoomPunch(0.02 * s, { inT: 0.03, hold: 0.02, outT: 0.2 });
      vfx.flash({ pos: at(), color: lightRGB(pal.main), intensity: 4 + s * 3, dur: 0.3, radius: 4 });
      groundLight(vfx, pal.main, at(), { radius: (1.6 + s * 0.6) * G, intensity: 0.4 + 0.18 * s, dur: 0.4 });
      (popStage ?? (() => {}))({ ...base, pal, el }, s);
      circle.pulse(1);
      aura?.flare(0.4 + 0.2 * s);
      vfx.shake(0.05 * s);
    }
    return true;
  } });

  /** Drop the hold without firing: its card left the pin (or the key-up never came). Everything the hold put up
   *  comes down — the orb, the drawn-in smoke, the style's own charge, the floor circle, the grey — and nothing plays. */
  h.cancel = () => {
    if (h.released) return;
    h.released = true;
    h.cancelled = true;
    orbOut = 0;
    converge.stop();
    smoke.stop();
    own?.stop?.();
    circle.release();
    grade?.release();
  };

  h.release = ({ dir, length = 5, onHitPoint, ground = null } = {}) => {
    if (h.released) return;
    h.released = true;
    orbOut = 0;
    converge.stop();
    smoke.stop();
    own?.stop?.();
    circle.gain = 0.35; // it retracts quietly: the release belongs to the special, not to a bright ring
    circle.release();
    grade?.release();
    // The release plays at the level the hold reached, and the level is what makes it big: 1.2× the kit's own size
    // at one third, 2× at three thirds. `F` is what every style sizes itself by, so scaling it here grows the
    // whole special — the rings, the smoke, the blades of light — not just its ring.
    const lv = Math.max(1, h.stage), G = 0.8 + 0.4 * lv, K = (0.7 + 0.15 * lv) * F * G, Fr = F * G;
    const o = at(), D = dir.clone().setY(0).normalize(), S = V(-D.z, 0, D.x);
    // time bends: slow motion, a breath of stopped colour, a zoom, a flash (shared by every special). The blast's
    // own ring is drawn on the floor — a circle in the room leans with the ground, where the screen-space pulse
    // reads as a flat disc pasted over an angled floor.
    // The longer the hold, the longer the world hangs in it: the opening of the release plays slowed, longest at
    // the full hold, so a special has the time to look like the biggest moment in the fight.
    vfx.slowMo(0.3, 0.5 + 0.3 * lv);
    // WHAT IT LANDS ON. `ground` is the area, in metres, at the level the hold reached (room.js ultRelease,
    // cards/specials.js specialRadius): its `radius` is the disc, and its centre stands one radius out along the
    // facing, so the disc starts under the body and reaches twice its radius ahead. Everything the style draws
    // happens INSIDE that disc (the `at` clamp below), and the floor circle is drawn on it — so the ground shows
    // the area the special covers, at every level. A hold makes the disc bigger, never further away: `length` used
    // to stretch with the level, which is what turned a held special into a shot down the line.
    const area = Number(ground?.radius) > 0 ? Number(ground.radius) : (5 + 1.4 * lv) * F * G;
    const centre = Number.isFinite(ground?.x) && Number.isFinite(ground?.z)
      ? V(ground.x, 0, ground.z)
      : o.clone().addScaledVector(D, area);
    // The card's own reach still says how much of the disc its shape fills, but nothing is drawn outside it.
    length = Math.min(length, area * 1.6);
    // One point on the floor inside the disc: past its edge, slid back onto it.
    const within = (p) => {
      const dx = p.x - centre.x, dz = p.z - centre.z, d = Math.hypot(dx, dz);
      if (d > area && d > 1e-4) { p.x = centre.x + (dx / d) * area; p.z = centre.z + (dz / d) * area; }
      return p;
    };
    vfx.timePulse?.(centre.clone().setY(1), { radius: area * 1.6, strength: 0.03, dur: 0.6, desat: 0.35 });
    circleFx(vfx, pal0, centre, {
      preset: 'power',
      radius: [Math.min(0.8, area * 0.3), Math.max(0.6, area)],
      dur: 0.7, draw: 0.04, out: 0.4, intensity: 0.9, y: 0.02,
    });
    vfx.zoomPunch(0.08 + 0.04 * lv, { inT: 0.04, hold: 0.12, outT: 0.5 });
    // a soft flash: a hard white-hot one reads harsh, and the special's own colour does the work
    vfx.screenFlash(mix(lightRGB(pal0.core), [1, 1, 1], 0.2).map((v) => v * 0.8), 0.13 + 0.04 * lv, 0.06);
    vfx.hitstop(0.06 + 0.025 * lv);
    vfx.shake(0.5 + 0.22 * lv);
    aura?.flare(1);
    // The world is lit by it (a real light, not a decal): fire and light burn into the ground around the area for
    // a moment, which is what makes a spell feel like it is standing in the room rather than painted on it.
    const W = STYLE_WORLD[key] ?? {};
    if (W.light) {
      vfx.flash({ pos: centre.clone(), color: lightRGB(pal0.main), intensity: (5 + 3 * lv) * W.light, dur: 0.9 + 0.2 * lv, radius: area * 2.4, flicker: 0.45 });
      groundLight(vfx, pal0.main, centre, { radius: area * 1.3, intensity: 0.7 * W.light, dur: 0.9, flicker: 0.5 });
    }
    const c = {
      ...base, F: Fr, G, lv, K, o, D, S, length, area, centre, lift: LIFT, dark: !!W.pull,
      // a style that drags bodies in (a black hole, a collapse) says where and for how long here; the release hands
      // it back to the game (room.js ultRelease), which moves the bodies — the kit only draws
      well: null,
      // a point on the floor inside the area: the style's own line, kept to the disc the ground shows, and held a
      // little above it — a spell that sits on the floor reads as a decal, however bright it is
      // where a style's element came down (a fireball's impacts, [{ x, z, r }]): the aftermath burns there only
      spots: [],
      at: (k, side = 0) => { const p = within(o.clone().addScaledVector(D, length * k).addScaledVector(S, side)); p.y += LIFT; return p; },
      // a hit point: damage + statuses (the caller), and every merged card adds its accent here. A style may work
      // out a point of its own (storm drops its bolts over a cloud of its own size, nova walks the facing line), so
      // the point is brought inside the area here as well: what the ground shows is what can be hit.
      hit: (p, last = false) => {
        within(p);
        onHitPoint?.(p, el0, last);
        for (const m of els.slice(1)) if (m !== el0) styleOf(m)?.accent?.({ ...c, pal: pals(m), el: m }, p, last);
      },
    };
    ST.release(c);
    // THE AFTERMATH. The special does not end when its last hit lands: its element stays on the ground it struck
    // for a few seconds (longer at a higher level) and the sky holds the card's colour until it dies down
    // (effects/linger.js). The storm's darkened sky and the black hole's drained one are this too.
    const after = linger(vfx, el0, pal0, centre, area, { lv, delay: 0.5 + 0.08 * lv, spots: key === 'volley' ? c.spots : null });
    const res = { style: key, lv, centre: centre.clone(), area, well: c.well, extras: [], linger: { element: el0, dur: after.dur, tint: after.tint, field: after.field, hex: pal0.hex?.main ?? null, spots: after.spots ?? null } };
    // EVERY OTHER CARD'S SPECIAL. The pinned card leads; each other element card in the hand plays its own style on
    // the same area, in its own colour, a beat after the one before. The screen belongs to the lead (one grade, one
    // slow motion, one zoom), so an extra's grade, time and zoom calls are muted and its flashes and shakes are
    // softened: three specials stacked must not wash the frame out. Its hit points land as the special's own, never
    // as its finisher.
    const quiet = quietVfx(vfx);
    extras.slice(0, 4).forEach((x, i) => {
      const XS = STYLES[x.style];
      if (!XS?.release) return;
      vfx.after(0.24 * (i + 1), () => {
        const xc = {
          ...c, vfx: quiet, pal: x.pal, pals: () => x.pal, els: [x.element ?? 'energy'], el: x.element ?? 'energy', style: x.style,
          F: c.F * 0.85, K: c.K * 0.85, move: null, well: null, dark: !!STYLE_WORLD[x.style]?.pull,
          hit: (p) => { within(p); onHitPoint?.(p, x.element, false); },
        };
        XS.release(xc);
        res.extras.push(x.style);
        if (xc.well && !res.well) res.well = xc.well;
      });
    });
    return res;
  };
  return h;
}
