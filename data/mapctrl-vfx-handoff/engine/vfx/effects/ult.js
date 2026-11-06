import * as THREE from 'three';
import { CEL_ELEMENTS, star, column, flatArc, crystalCluster, impactLight, smokeP, burstP, emberP, darkBurstP, wispP, dropParticle, boltBurst, groundCracks } from './elements.js';
import { jaggedPath } from '../meshes.js';
import { FX_SCALE } from '../style.js';
import { circleFx } from '../circles.js';
import { pillar } from '../pillar.js';
import { cutLines } from '../lines.js';
import { groundLight, scorch } from '../ground.js';
import { ringFx, fade, dust } from './common.js';
import { chain, zoneFx } from './extra.js';
import { spiral, ghostOnce } from '../body.js';
import { glowOrb } from '../beam.js';
import { GRADES } from '../VFX.js';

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
//   tidal       a breaking wave surges forward and crowns in a splash
//   tornado     a tornado travels down the line, pulling dust, and bursts in a gust
//   gale        a flurry of huge wind blades flies out, then an X cut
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
    release(c) {
      const { vfx, pal, D, length, lv } = c;
      crescent(c);
      cutLines(vfx, c.at(0.5).setY(0.6), D, { color: pal.core, len: length * 1.3, width: 0.09, n: 3 });
      // the rift itself: a seam of light torn open along the floor (light, rounded, never a hard bar)
      const rift = zoneFx(vfx, pal, c.o.clone().addScaledVector(D, 0.4), { shape: 'seam', dir: D, length: length * 0.95, width: 0.7, draw: 0.12, hold: 0.55, fill: 0.9, intensity: 1.2 });
      const n = 3 + lv;
      for (let i = 0; i < n; i++) vfx.after(0.06 + i * 0.06, () => {
        const last = i === n - 1, p = c.at((i + 1) / n, last ? 0 : rnd(-0.35, 0.35));
        // a light pillar bursts out of the rift, tallest at the end
        // light bursting up out of the rift: mostly streaks, a faint shell (never a glass tube)
        pillar(vfx, pal, p, { radius: [0.15, last ? 0.5 : 0.32], height: [0.4, last ? 3.0 : 2.0], grow: 0.08, dur: last ? 0.6 : 0.4, out: 0.25, streaks: 16, speed: 3.6, len: 0.55, taper: 1.0, intensity: 1.15, body: 0.35 });
        if (last) vfx.after(0.1, () => rift.fire());
        star(vfx, p.clone().setY(0.6), pal.core, last ? 1.8 : 1.0, 0.1);
        circleFx(vfx, pal, p, { preset: last ? 'crit' : 'shock', radius: [0.3, last ? 3 : 1.6], dur: 0.45, draw: 0.04, out: 0.22 });
        impactLight(vfx, pal, p, { radius: 2.2, intensity: 0.75, dur: 0.5, point: last ? 18 : 9 });
        vfx.emit({ layer: 'streak', follow: p.clone().setY(0.3), burst: last ? 24 : 12, shape: { type: 'ring', radius: 0.2 }, velocity: { mode: 'radial', speed: [3, 7], up: [2, 5] }, particle: sparkP(pal) });
        vfx.distort?.(p.clone().setY(0.4), { radius: last ? 3 : 2, strength: 0.05, dur: 0.3 });
        c.hit(p, last);
      });
    },
    accent(c, p) {
      star(c.vfx, p.clone().setY(0.8), c.pal.core, 0.9, 0.08);
      circleFx(c.vfx, c.pal, p, { preset: 'crit', radius: [0.5, 1.6], dur: 0.35, draw: 0.04, out: 0.2 });
    },
  },

  // ── FIRE · Inferno Wave ─────────────────────────────────────────────────────────────────
  inferno: {
    charge: (c) => spiral(c.vfx, c.pal, c.anchor, { layer: 'ember', radius: c.radius + 0.45, height: c.height * 1.3, arms: 3, turns: 1.3, rise: 2.4, rate: 34, size: [0.05, 0.09], life: [0.5, 0.7] }),
    stage: (c, s) => c.vfx.distort?.(c.o.clone().setY(1), { radius: 2 + s * 0.4, strength: 0.03 + s * 0.01, dur: 0.3 }),
    release(c) {
      const { vfx, pal, lv } = c;
      vfx.grade?.({ ...GRADES.heat, hold: 0.7 });
      const rows = 4 + lv;
      for (let i = 0; i < rows; i++) vfx.after(0.04 + i * 0.07, () => {
        const k = (i + 0.6) / (rows + 0.6), wide = 0.5 + k * 1.7; // the wall widens as it rolls out
        const n = 2 + Math.round(k * 3);
        for (let j = 0; j < n; j++) {
          const off = (j / (n - 1) - 0.5) * wide * 2;
          vfx.emit({ layer: 'burst', follow: c.at(k, off).add(V(rnd(-0.15, 0.15), 0, rnd(-0.15, 0.15))), burst: 1, particle: burstP(pal, rnd(1.0, 1.35) * (0.8 + k * 0.5), 0.6) });
        }
        vfx.emit({ layer: 'flame', follow: c.at(k), burst: 5, shape: { type: 'disc', radius: wide * 0.7 }, velocity: { mode: 'none' }, particle: { life: [0.6, 1.0], size: [0.4, 0.7], sizeVar: 0.5, rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 1], [0.6, 0.9], [1, 0]], rise: 0.1, drag: 6 } });
        groundLight(vfx, pal.main, c.at(k), { radius: 1.2 + wide, intensity: 0.6, dur: 0.7, flicker: 0.6 });
        scorch(vfx, [0.05, 0.035, 0.03], c.at(k), { radius: 0.6 + wide * 0.6, intensity: 0.4, dur: 3 });
        vfx.shake(0.12);
        c.hit(c.at(k), false);
      });
      // the eruption at the end: a fire column, a fireball, embers raining
      vfx.after(0.06 + rows * 0.07, () => {
        const p = c.at(1);
        CEL_ELEMENTS.fire.slam(vfx, pal, p, { grade: false });
        column(vfx, pal, p.clone(), { r0: 0.75, r1: 0.35, h: 3.2, tongues: 7, speed: 3, dur: 0.85, grow: 0.1, erodeFrom: 0.3 });
        vfx.emit({ layer: 'ember', follow: p.clone().setY(2), burst: 30, shape: { type: 'sphere', radius: 1.2 }, velocity: { mode: 'radial', speed: [1, 3], up: [1, 3] }, particle: emberP(pal, { life: [1.2, 2] }) });
        vfx.distort?.(p.clone().setY(0.6), { radius: 3.4, strength: 0.07, dur: 0.4 });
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

  // ── WATER · Tidal Crash ─────────────────────────────────────────────────────────────────
  tidal: {
    charge: (c) => c.vfx.emit({ layer: 'drop', follow: c.anchor, offset: V(0, 0.25, 0), burst: 10, killOnStop: true, orbit: { radius: c.radius + 0.6, speed: 0.9, bob: 0.12, spread: 0.2 }, particle: { life: 600, size: [0.07, 0.11], color: [[0, c.pal.core], [1, c.pal.main]], alpha: [[0, 1], [1, 1]] } }),
    stage: (c, s) => flatArc(c.vfx, c.pal, c.o.clone(), { radius: 1.0 + s * 0.25, inner: 0.72, dur: 0.4, spin: 5 }),
    release(c) {
      const { vfx, pal, D, lv } = c;
      const rows = 4 + lv;
      for (let i = 0; i < rows; i++) vfx.after(0.04 + i * 0.065, () => {
        const k = (i + 0.7) / (rows + 0.7), wide = 0.6 + k * 1.3;
        // the wave front: water sheets across the path, rising taller as it surges forward
        for (let j = -1; j <= 1; j++) column(vfx, pal, c.at(k, j * wide * 0.75), { r0: 0.45, r1: 0.8, h: 0.9 + k * 1.0, tongues: 8, speed: 2, dur: 0.45, grow: 0.07, erodeFrom: 0.15 });
        vfx.emit({ layer: 'drop', follow: c.at(k).setY(0.4), burst: 16, shape: { type: 'sphere', radius: wide * 0.5 }, velocity: { mode: 'cone', dir: D.clone().add(V(0, 0.9, 0)).normalize(), angle: 0.7, speed: [2.5, 5] }, particle: dropParticle(pal, { life: [0.5, 0.8], size: [0.08, 0.14] }) });
        // spray mist, thin and blue (never white balls of foam)
        vfx.emit({ layer: 'puff', follow: c.at(k).setY(0.3), burst: 1, shape: { type: 'sphere', radius: wide * 0.4 }, velocity: { mode: 'radial', speed: [0.4, 1], up: [0.3, 0.6] }, particle: { ...smokeP(mix(pal.deep, pal.main, 0.6), { emit: pal.main, size: [0.35, 0.5], life: [0.5, 0.7], drag: 3, rise: 0.2 }), alpha: [[0, 0], [0.25, 0.45], [1, 0]] } });
        ringFx(vfx, pal, c.at(k), { r0: 0.3, r1: wide + 0.6, w0: 0.06, w1: 0.01, duration: 0.4 });
        c.hit(c.at(k), false);
      });
      // the crown: the wave breaks into a tall splash with droplets raining down
      vfx.after(0.06 + rows * 0.065, () => {
        const p = c.at(1);
        CEL_ELEMENTS.water.slam(vfx, pal, p, { grade: false });
        column(vfx, pal, p.clone(), { r0: 0.3, r1: 0.22, h: 3.2, tongues: 5, speed: 3.2, dur: 0.6, grow: 0.06, erodeFrom: 0.25 });
        vfx.emit({ layer: 'drop', follow: p.clone().setY(0.3), burst: 50, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1, 2.6], up: [5, 8] }, particle: dropParticle(pal, { life: [0.9, 1.3], size: [0.08, 0.14] }) });
        c.hit(p, true);
      });
    },
    accent(c, p) {
      c.vfx.emit({ layer: 'drop', follow: p.clone().setY(0.2), burst: 14, shape: { type: 'ring', radius: 0.3 }, velocity: { mode: 'radial', flat: true, speed: [1, 2.4], up: [2.5, 4] }, particle: dropParticle(c.pal) });
      ringFx(c.vfx, c.pal, p, { r0: 0.2, r1: 1.4, w0: 0.05, w1: 0.01, duration: 0.35 });
    },
  },

  // ── WIND · Tempest ──────────────────────────────────────────────────────────────────────
  tornado: {
    charge: (c) => spiral(c.vfx, c.pal, c.anchor, { layer: 'streak', radius: c.radius + 0.6, height: c.height * 1.2, arms: 3, turns: 1.8, rise: 2, rate: 40, size: [0.03, 0.05], life: [0.3, 0.45] }),
    stage: (c, s) => c.vfx.emit({ layer: 'puff', follow: c.o.clone().setY(0.15), burst: 3 + s, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1.5, 2.5], up: [0.1, 0.3] }, particle: smokeP(dust(), { size: [0.3, 0.45], life: [0.6, 0.9], drag: 3, rise: 0.1 }) }),
    release(c) {
      const { vfx, pal, lv } = c;
      const dur = 0.5 + lv * 0.1;
      let t = 0, next = 0;
      // a tornado travels down the line: spinning wind shells, dust kicked out, streaks drawn up
      vfx.add({ update(dt) {
        t += dt;
        const k = Math.min(1, t / dur), p = c.at(k);
        if (t >= next) {
          next = t + 0.05;
          column(vfx, pal, p.clone(), { r0: 0.35, r1: 1.15, h: 2.8, tongues: 4, speed: 3, dur: 0.32, grow: 0.05, fresnel: 1, spin: 12, erodeFrom: 0.2 });
          if ((t * 20 | 0) % 2 === 0) vfx.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 1, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1.5, 3], up: [0.2, 0.6] }, particle: { ...smokeP(dust(), { size: [0.4, 0.6], life: [0.6, 0.9], drag: 3, rise: 0.15 }), alpha: [[0, 0], [0.2, 0.7], [1, 0]] } });
          vfx.emit({ layer: 'streak', follow: p.clone().setY(0.6), burst: 5, shape: { type: 'ring', radius: 1.0 }, velocity: { mode: 'radial', flat: true, speed: [-2.5, -1.5], up: [2.5, 4] }, particle: sparkP(pal, { gravity: 0, life: [0.2, 0.3] }) });
        }
        return k < 1;
      } });
      const n = 3 + lv;
      for (let i = 0; i < n; i++) vfx.after((dur * (i + 1)) / n, () => c.hit(c.at((i + 1) / n), i === n - 1));
      // it bursts in a gust at the end
      vfx.after(dur, () => {
        const p = c.at(1);
        CEL_ELEMENTS.wind.slam(vfx, pal, p, { grade: false });
        ringFx(vfx, pal, p, { r0: 0.4, r1: 3.6, w0: 0.08, w1: 0.01, duration: 0.45 });
        flatArc(vfx, pal, p, { radius: 2.2, inner: 0.88, width: 0.6, dur: 0.5, spin: 7 });
        vfx.distort?.(p.clone().setY(0.6), { radius: 3.2, strength: 0.06, dur: 0.35 });
      });
    },
    accent(c, p) {
      flatArc(c.vfx, c.pal, p.clone(), { radius: 1.1, inner: 0.85, width: 0.6, dur: 0.35, spin: 8 });
      c.vfx.emit({ layer: 'star', follow: p.clone().setY(0.5), burst: 3, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [1.5, 3] }, particle: { life: [0.35, 0.5], size: [0.3, 0.5], rotVel: [-12, 12], color: [[0, c.pal.core], [1, c.pal.main]], sizeCurve: [[0, 0.3], [0.15, 1], [1, 0.4]], drag: 3, alpha: fade } });
    },
  },

  // ── ICE · Glacial Spikes ────────────────────────────────────────────────────────────────
  glacier: {
    charge(c) {
      // frost creeps out over the floor and a crust of crystals grows on the feet
      const items = [];
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28 + rnd(-0.3, 0.3), r = c.radius + rnd(0.2, 0.5); items.push({ p: c.o.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.2, 0.4), r: rnd(0.05, 0.08), tilt: [Math.cos(a), Math.sin(a)], lean: 0.6, delay: i * 0.05 }); }
      crystalCluster(c.vfx, c.pal, items, { hold: 1.2 });
      scorch(c.vfx, mix(c.pal.main, c.pal.core, 0.6), c.o.clone(), { radius: 1.4, intensity: 0.25, dur: 2 });
      return null;
    },
    release(c) {
      const { vfx, pal, S, lv } = c;
      vfx.grade?.({ ...GRADES.freeze, hold: 0.9 });
      const n = 4 + lv, step = 0.06, shatterAt = 0.04 + n * step + 0.55;
      for (let i = 0; i < n; i++) vfx.after(0.04 + i * step, () => {
        const k = (i + 1) / n, last = i === n - 1, p = c.at(k, last ? 0 : rnd(-0.3, 0.3));
        // a big spike and its brood, leaning outward from the line, all shattering together
        const items = [{ p: p.clone(), h: (last ? 2.2 : 1.2) + k * 0.6, r: last ? 0.28 : 0.18, tilt: [0, 0], lean: 0, delay: 0 }];
        for (let j = 0; j < 5; j++) {
          const sd = (Math.random() < 0.5 ? -1 : 1) * rnd(0.3, 0.8), q = p.clone().addScaledVector(S, sd).add(V(rnd(-0.25, 0.25), 0, rnd(-0.25, 0.25)));
          const out = S.clone().multiplyScalar(Math.sign(sd));
          items.push({ p: q, h: rnd(0.5, 1.0), r: rnd(0.08, 0.13), tilt: [out.x, out.z], lean: rnd(0.4, 0.8), delay: rnd(0.01, 0.05) });
        }
        crystalCluster(vfx, pal, items, { hold: shatterAt - (0.04 + i * step) });
        star(vfx, p.clone().setY(0.4), pal.core, last ? 1.5 : 0.9, 0.08);
        ringFx(vfx, pal, p, { r0: 0.2, r1: 1.4, w0: 0.06, w1: 0.01, duration: 0.35 });
        scorch(vfx, mix(pal.main, pal.core, 0.6), p, { radius: 1.2, intensity: 0.22, dur: 3.5 });
        vfx.emit({ layer: 'shard', follow: p.clone().setY(0.3), burst: 10, velocity: { mode: 'cone', dir: UP, angle: 0.8, speed: [3, 6] }, particle: { life: [0.25, 0.4], size: [0.06, 0.1], color: [[0, pal.core], [1, pal.main]], gravity: -9, drag: 2, alpha: fade } });
        vfx.shake(0.1);
        c.hit(p, false);
      });
      // the shatter: everything breaks at once, white flash, cold mist rolls out
      vfx.after(shatterAt, () => {
        const p = c.at(1);
        vfx.screenFlash([0.85, 0.95, 1], 0.25, 0.06);
        vfx.shake(0.35);
        vfx.timePulse?.(c.at(0.6).setY(1), { radius: 7, strength: 0.05, dur: 0.55, desat: 0.7 });
        vfx.emit({ layer: 'puff', follow: c.at(0.5).setY(0.15), burst: 10, shape: { type: 'disc', radius: 1.6 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.4] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.45, 0.7], life: [1.1, 1.6], drag: 1.5, rise: 0 }) });
        c.hit(p, true);
      });
    },
    accent(c, p) {
      const items = [];
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = rnd(0.1, 0.5); items.push({ p: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.4, 0.8), r: rnd(0.07, 0.11), tilt: [Math.cos(a), Math.sin(a)], lean: 0.6, delay: i * 0.02 }); }
      crystalCluster(c.vfx, c.pal, items, { hold: 0.5 });
    },
  },

  // ── POISON · Miasma Bloom ───────────────────────────────────────────────────────────────
  bloom: {
    charge: (c) => c.vfx.emit({ layer: 'bubble', follow: c.anchor, rate: 14, shape: { type: 'disc', radius: c.radius + 0.9 }, offset: V(0, 0.05, 0), particle: { life: [0.5, 0.9], size: [0.08, 0.16], sizeVar: 0.6, color: c.pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.3, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] } }),
    release(c) {
      const { vfx, pal, lv } = c;
      const p = c.at(0.78), R = 1.6 + lv * 0.4;
      // a toxic river spills along the line into the bloom
      // (thin, see-through fumes: a few big soft ones, never clumps of green balls)
      for (let i = 0; i < 4; i++) vfx.after(i * 0.05, () => vfx.emit({ layer: 'puff', follow: c.at(((i + 0.5) / 4) * 0.78).setY(0.2), burst: 1, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.7] }, particle: { ...smokeP(mul(pal.main, 0.45), { emit: mul(pal.main, 0.6), size: [0.55, 0.8], life: [0.9, 1.2], drag: 2, rise: 0.15 }), alpha: [[0, 0], [0.25, 0.5], [1, 0]] } }));
      const z = zoneFx(vfx, pal, p, { shape: 'disc', radius: R, draw: 0.25, hold: Infinity, fill: 0.5 });
      // boils swell and pop all over it
      const n = 6 + lv * 2;
      for (let i = 0; i < n; i++) vfx.after(0.2 + i * 0.07, () => {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.8, q = p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
        column(vfx, pal, q, { r0: 0.28, r1: 0.42, h: 0.55, tongues: 6, speed: 1.4, dur: 0.45, grow: 0.08, erodeFrom: 0.3 });
        vfx.emit({ layer: 'drop', follow: q.clone().setY(0.2), burst: 8, shape: { type: 'ring', radius: 0.15 }, velocity: { mode: 'radial', flat: true, speed: [1, 2], up: [2, 3.5] }, particle: { life: [0.5, 0.8], size: [0.07, 0.11], color: [[0, pal.main], [1, mix(pal.main, pal.deep, 0.5)]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
        vfx.emit({ layer: 'bubble', follow: q.clone().setY(0.1), burst: 4, shape: { type: 'disc', radius: 0.3 }, particle: { life: [0.5, 0.8], size: [0.1, 0.18], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.35, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
        c.hit(q, false);
      });
      // then the whole bloom bursts
      vfx.after(0.25 + n * 0.07, () => {
        CEL_ELEMENTS.poison.slam(vfx, pal, p, { grade: false });
        z.fire();
        vfx.emit({ layer: 'puff', follow: p.clone().setY(0.4), burst: 6, shape: { type: 'disc', radius: R * 0.8 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.4], up: [0.4, 0.9] }, particle: { ...smokeP(mul(pal.main, 0.45), { emit: mul(pal.main, 0.6), size: [0.7, 1.0], life: [1.1, 1.5], drag: 2, rise: 0.25 }), alpha: [[0, 0], [0.2, 0.55], [1, 0]] } });
        vfx.distort?.(p.clone().setY(0.5), { radius: 3, strength: 0.05, dur: 0.35 });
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
      vfx.grade?.({ ...GRADES.void, hold: 1.1 });
      const p = c.at(0.8), top = p.clone().setY(1.1), pull = 0.55 + lv * 0.05;
      // 1 · the well: space bends inward, everything is pulled into a growing black sphere
      vfx.distort?.(top, { radius: 3.6, strength: 0.09, dur: pull + 0.1, well: true });
      ringFx(vfx, pal, p, { r0: 3.6, r1: 0.4, w0: 0.03, w1: 0.1, duration: pull, curve: (t) => t * t });
      const pullP = vfx.emit({ layer: 'puff', follow: top, rate: 40, duration: pull, shape: { type: 'shell', radius: 2.8 }, velocity: { mode: 'radial', speed: [-6, -4.5] }, particle: wispP(pal, { size: [0.25, 0.4], life: [0.42, 0.5], rise: 0 }) });
      const pullS = vfx.emit({ layer: 'streak', follow: top, rate: 60, duration: pull, shape: { type: 'shell', radius: 3.2 }, velocity: { mode: 'radial', speed: [-9, -7] }, particle: { life: [0.3, 0.36], size: [0.025, 0.04], color: [[0, pal.deep], [0.5, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] } });
      const orb = glowOrb(vfx, pal, { dark: true });
      let t = 0;
      vfx.add({ update(dt) {
        t += dt;
        orb.u.uP.value.copy(top);
        orb.u.uTime.value += dt;
        const g = t < pull ? Math.pow(t / pull, 0.7) : Math.max(0, 1 - (t - pull) / 0.08);
        orb.u.uS.value = 0.9 * g * (1 + 0.06 * Math.sin(t * 40));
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
      c.vfx.emit({ layer: 'puff', follow: p.clone().setY(0.4), burst: 4, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [0.2, 0.5], up: [0.3, 0.6] }, particle: wispP(c.pal, { size: [0.3, 0.45], life: [0.8, 1.1] }) });
    },
  },

  // ── STORM ── a storm cloud gathers over the far area; rain, then bolts strike all over it ──
  storm: {
    charge: (c) => c.vfx.emit({ layer: 'puff', follow: c.anchor, offset: V(0, 2.4, 0), rate: 8, shape: { type: 'disc', radius: 1.2 }, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.6] }, particle: { ...smokeP(mix([0.06, 0.06, 0.075], c.pal.deep, 0.18), { emit: mul(c.pal.main, 0.5), size: [0.5, 0.75], life: [0.8, 1.1], rise: 0.05, drag: 1 }), alpha: [[0, 0], [0.3, 0.45], [1, 0]] } }),
    release(c) {
      const { vfx, pal, F } = c;
      const T = c.at(0.8), R = 2.3 * F, cloudY = 3.0;
      vfx.grade?.({ sat: 0.45, con: 1.08, bri: -0.12, tint: [0.85, 0.9, 1.1], vig: 0.5, keep: 1, attack: 0.15, hold: 1.4, release: 0.6 });
      // the cloud: big, slow, dark puffs lit from within by the colour, churning over the area
      vfx.emit({ layer: 'puff', follow: T.clone().setY(cloudY), burst: 26, shape: { type: 'disc', radius: R * 0.95 }, velocity: { mode: 'radial', flat: true, speed: [0.15, 0.45] }, particle: { ...smokeP(mix([0.06, 0.06, 0.075], pal.deep, 0.18), { emit: mul(pal.main, 0.55), size: [0.8, 1.25].map((x) => x * F), life: [1.9, 2.4], rise: 0.03, drag: 1, flow: 0.25 }), alpha: [[0, 0], [0.18, 0.55], [0.75, 0.5], [1, 0]] } });
      // rain: slanted streaks that stop dead on the floor
      vfx.emit({ layer: 'streak', follow: T.clone().setY(cloudY - 0.4), rate: 140, duration: 1.4, shape: { type: 'disc', radius: R }, velocity: { mode: 'none', up: [-15, -12] }, inherit: 0, particle: { life: [0.28, 0.34], size: [0.02, 0.03], color: [[0, pal.core], [1, pal.main]], gravity: -4, collide: true, bounce: 0, alpha: [[0, 0], [0.2, 0.7], [1, 0.7]] } });
      // bolts all over the area, one after another, each cracking the ground after it lands
      const n = 6 + c.lv * 2;
      for (let i = 0; i < n; i++) vfx.after(0.25 + i * (1.1 / n) + rnd(0, 0.05), () => {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R, p = T.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
        const top = p.clone().add(V(rnd(-0.8, 0.8), cloudY, rnd(-0.8, 0.8)));
        boltBurst(vfx, pal, (k) => [{ pts: jaggedPath(top, p.clone().setY(0.02), { depth: 5, rough: 0.2 }), width: 0.1 * F * (1 - k * 0.5), taper: false }], { dur: 0.22 });
        groundCracks(vfx, pal, p, { delay: 0.06, n: 3, reach: [0.6, 1.2].map((x) => x * F), grow: 0.25, hold: 0.25 });
        star(vfx, p.clone().setY(0.4), pal.core, 1.1 * F, 0.07);
        groundLight(vfx, pal.main, p, { radius: 1.6 * F, intensity: 0.7, dur: 0.35, flicker: 0.8 });
        vfx.flash?.({ pos: p.clone().setY(1.5), color: lightRGB(pal.main), intensity: 12, dur: 0.15, radius: 5 });
        vfx.screenFlash(lightRGB(pal.core), 0.05, 0.03);
        c.hit(p, false);
      });
      // the last one is the big one, in the middle
      vfx.after(1.45, () => { CEL_ELEMENTS.lightning.slam(vfx, pal, T, { grade: false }); vfx.shake(0.4); c.hit(T, true); });
    },
    accent(c, p) { const top = p.clone().add(V(0, 5, 0)); boltBurst(c.vfx, c.pal, () => [{ pts: jaggedPath(top, p.clone().setY(0.02), { depth: 4, rough: 0.2 }), width: 0.06 }], { dur: 0.18 }); },
  },

  // ── GALE ── a flurry of huge wind blades flying out and through, then an X cut at the end ──
  gale: {
    charge: (c) => spiral(c.vfx, c.pal, c.anchor, { layer: 'streak', radius: c.radius + 0.7, height: 1.6, arms: 4, turns: 2.2, rise: 1.4, rate: 50, size: [0.03, 0.05], life: [0.25, 0.35] }),
    release(c) {
      const { vfx, pal, D, S, F, length } = c;
      const thD = Math.atan2(-D.z, D.x) / (Math.PI * 2) + 0.5;
      const n = 5 + c.lv;
      for (let i = 0; i < n; i++) vfx.after(i * 0.055, () => {
        // one blade: a see-through crescent flying forward, tilted left or right, leaving dust
        const side = (i % 2 ? 1 : -1) * rnd(0.2, 0.8), span = rnd(0.2, 0.28), R = rnd(2.3, 3.1) * F;
        const blade = circleFx(vfx, pal, c.o, { mode: 'designed', layers: [
          { type: 'arcs', r: 0.9, w: 0.1, count: 1, span, taper: 0.7, spin: 0, phase: span / 2 - thD, tone: 0.9 },
          { type: 'arcs', r: 0.8, w: 0.04, count: 1, span: span * 0.8, taper: 0.8, spin: 0, phase: (span * 0.8) / 2 - thD, tone: 1 },
          { type: 'arcs', r: 0.7, w: 0.025, count: 1, span: span * 0.6, taper: 0.9, spin: 0, phase: (span * 0.6) / 2 - thD, tone: 0.6 },
        ], radius: R, dur: 0.5, draw: 0.04, out: 0.22, y: rnd(0.4, 1.0), cover: 0.35 });
        const from = c.o.clone().addScaledVector(S, side).addScaledVector(D, -R * 0.6), to = c.at(1.1, side * 2).addScaledVector(D, -R * 0.6);
        const head = new THREE.Object3D();
        vfx.tween(0.5, (k) => { const e = 1 - Math.pow(1 - k, 2); blade.mesh.position.lerpVectors(from, to, e).setY(blade.mesh.position.y); head.position.copy(blade.mesh.position).addScaledVector(D, R * 0.9); });
        // the blade's wake: wind streaks peeling off its edge, a thin veil of dust under it
        vfx.emit({ layer: 'streak', follow: head, rate: 70, duration: 0.4, shape: { type: 'sphere', radius: 0.5 * F }, velocity: { mode: 'cone', dir: D.clone().negate(), angle: 0.3, speed: [3, 6] }, particle: { life: [0.18, 0.28], size: [0.025, 0.04], color: [[0, pal.core], [1, pal.main]], drag: 2, alpha: fade } });
        vfx.emit({ layer: 'puff', follow: head, offset: V(0, -0.6, 0), rate: 9, duration: 0.35, velocity: { mode: 'none', up: [0.1, 0.3] }, particle: { ...smokeP(mix(dust(), pal.main, 0.25), { size: [0.6, 0.9].map((x) => x * F), life: [0.5, 0.7], drag: 2, rise: 0.1, flow: 0.3 }), alpha: [[0, 0], [0.25, 0.3], [1, 0]] } });
        vfx.emit({ layer: 'streak', follow: from.clone().setY(0.6), burst: 6, velocity: { mode: 'cone', dir: D.clone(), angle: 0.25, speed: [10, 16] }, particle: sparkP(pal, { gravity: 0, life: [0.15, 0.25], drag: 1 }) });
        vfx.after(0.2, () => c.hit(c.at(0.55, side), false));
      });
      // the end: two long cut lines crossing in an X, a white flash, the wind bursting out
      vfx.after(n * 0.055 + 0.25, () => {
        const p = c.at(1).setY(0.7);
        for (const a of [0.6, -0.6]) {
          const d = D.clone().applyAxisAngle(V(0, 1, 0), a);
          cutLines(vfx, p, d, { color: [1, 1, 1], len: 4.6 * F, width: 0.13 * F, n: 2 });
        }
        star(vfx, p, pal.core, 1.8 * F, 0.1);
        CEL_ELEMENTS.wind.slam(vfx, pal, c.at(1), { grade: false });
        vfx.distort?.(p, { radius: 2.8 * F, strength: 0.06, dur: 0.3 });
        vfx.screenFlash([1, 1, 1], 0.12, 0.04);
        c.hit(c.at(1), true);
      });
    },
    accent(c, p) { cutLines(c.vfx, p.clone().setY(0.7), c.D.clone().applyAxisAngle(V(0, 1, 0), rnd(-1, 1)), { color: c.pal.core, len: 2.2, width: 0.06, n: 1 }); },
  },

  // ── DASH ── the attacker slides through everything in a blink; the cuts land a beat later ──
  dash: {
    charge: (c) => c.vfx.emit({ layer: 'streak', follow: c.anchor, offset: V(0, 0.15, 0), rate: 30, shape: { type: 'disc', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [-2.5, -1.5] }, particle: { life: [0.2, 0.3], size: [0.02, 0.035], color: [[0, c.pal.core], [1, c.pal.main]], alpha: fade } }),
    release(c) {
      const { vfx, pal, D, F } = c;
      const end = c.at(1.05), slide = 0.17;
      c.move?.(end, slide);
      // the slide: afterimages, a skid of dust and light on the floor, speed lines streaming back
      let t = 0;
      vfx.add({ update(dt) {
        t += dt;
        const p = c.o.clone().lerp(end, Math.min(1, t / slide));
        if (c.anchor && (t * 60 | 0) % 2 === 0) ghostOnce(vfx, pal, c.anchor, { life: 0.35, opacity: 0.4 });
        vfx.emit({ layer: 'puff', follow: p.clone().setY(0.08), burst: 1, velocity: { mode: 'none', up: [0.1, 0.3] }, particle: { ...smokeP(dust(), { size: [0.35, 0.55], life: [0.5, 0.8], drag: 2, rise: 0.1 }), alpha: [[0, 0], [0.2, 0.6], [1, 0]] } });
        vfx.emit({ layer: 'streak', follow: p.clone().setY(0.7), burst: 3, shape: { type: 'sphere', radius: 0.5 }, velocity: { mode: 'cone', dir: D.clone().negate(), angle: 0.15, speed: [6, 10] }, particle: { life: [0.15, 0.25], size: [0.025, 0.04], color: [[0, pal.core], [1, pal.main]], drag: 2, alpha: fade } });
        return t < slide;
      } });
      zoneFx(vfx, pal, c.o.clone(), { shape: 'seam', dir: D, length: c.length * 1.05, width: 0.35 * F, draw: slide, hold: 0.55, fill: 0.8, intensity: 1 });
      // a held beat of silence, then every cut along the path lands at once, then the long one
      const n = 4 + c.lv;
      vfx.after(slide + 0.28, () => {
        vfx.hitstop(0.08);
        vfx.screenFlash([1, 1, 1], 0.14, 0.05);
        for (let i = 0; i < n; i++) {
          const p = c.at((i + 0.6) / (n + 0.2), rnd(-0.4, 0.4)).setY(0.75);
          vfx.after(i * 0.025, () => {
            cutLines(vfx, p, D.clone().applyAxisAngle(V(0, 1, 0), rnd(-1.2, 1.2)), { color: [1, 1, 1], len: rnd(2.8, 3.8) * F, width: 0.11 * F, n: 2 });
            vfx.distort?.(p, { radius: 1.4 * F, strength: 0.05, dur: 0.22 });
            star(vfx, p, pal.core, 0.9 * F, 0.07);
            vfx.emit({ layer: 'streak', follow: p, burst: 8, velocity: { mode: 'radial', speed: [4, 8] }, particle: sparkP(pal) });
            c.hit(p.clone().setY(0), false);
          });
        }
        vfx.after(n * 0.025 + 0.05, () => {
          cutLines(vfx, c.at(0.5).setY(0.75), D, { color: [1, 1, 1], len: c.length * 1.25, width: 0.12 * F, n: 3 });
          vfx.distort?.(c.at(0.5).setY(0.6), { radius: 3 * F, strength: 0.05, dur: 0.3 });
          vfx.shake(0.45);
          c.hit(c.at(1), true);
        });
      });
    },
    accent(c, p) { star(c.vfx, p.clone().setY(0.8), c.pal.core, 0.8, 0.07); },
  },

  // ── SINGULARITY ── a black hole opens far away, its disk of smoke spinning, pulling all in ──
  singularity: {
    charge: (c) => c.vfx.emit({ layer: 'puff', follow: c.anchor, offset: V(0, 1, 0), rate: 10, shape: { type: 'shell', radius: 2.2 }, velocity: { mode: 'radial', speed: [-3.2, -2.4] }, particle: wispP(c.pal, { size: [0.22, 0.34], life: [0.5, 0.65], rise: 0 }) }),
    release(c) {
      const { vfx, pal, F } = c;
      const P = c.at(1.2).setY(1.2), dur = 1.6 + c.lv * 0.15;
      vfx.grade?.({ ...GRADES.void, hold: dur, release: 0.6 });
      const orb = glowOrb(vfx, pal, { dark: true });
      // the accretion disk: dark smoke and bright streaks orbiting it, tilted toward the camera
      const disk = vfx.emit({ layer: 'puff', follow: P, burst: 44, killOnStop: true, orbit: { radius: 1.45 * F, speed: 0.7, bob: 0.12, spread: 0.6 }, particle: { ...smokeP(mix(pal.deep, pal.main, 0.35), { emit: pal.core, size: [0.45, 0.7].map((x) => x * F) }), life: 600, alpha: [[0, 0.5], [1, 0.5]] } });
      const ring = vfx.emit({ layer: 'streak', follow: P, burst: 60, killOnStop: true, orbit: { radius: 0.85 * F, speed: 1.5, bob: 0.06, spread: 0.4 }, particle: { life: 600, size: [0.03, 0.05], color: [[0, pal.core], [1, pal.core]], alpha: [[0, 1], [1, 1]] } });
      // the pull: dust and light from all around streaming in
      const pull = vfx.emit({ layer: 'puff', follow: P.clone().setY(0.3), rate: 22, duration: dur, shape: { type: 'ring', radius: 4.2 * F }, velocity: { mode: 'radial', flat: true, speed: [-5, -3.5] }, particle: { ...smokeP(mix(dust(), pal.deep, 0.5), { size: [0.6, 0.9].map((x) => x * F), life: [0.8, 1.0], drag: 0.3, rise: 0.3, flow: 0.3 }), alpha: [[0, 0], [0.3, 0.3], [1, 0]] } });
      const streaks = vfx.emit({ layer: 'streak', follow: P, rate: 70, duration: dur, shape: { type: 'shell', radius: 3.6 * F }, velocity: { mode: 'radial', speed: [-9, -7] }, particle: { life: [0.36, 0.42], size: [0.025, 0.04], color: [[0, pal.deep], [0.5, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] } });
      let t = 0, nextWell = 0, nextHit = 0.2;
      vfx.add({ update(dt) {
        t += dt;
        orb.u.uP.value.copy(P); orb.u.uTime.value += dt;
        const g = t < dur ? Math.min(1, t / 0.4) : Math.max(0, 1 - (t - dur) / 0.08);
        orb.u.uS.value = 1.15 * F * g * (1 + 0.04 * Math.sin(t * 30));
        if (t < dur && t >= nextWell) { nextWell = t + 0.32; vfx.distort?.(P, { radius: 3.4 * F, strength: 0.06, dur: 0.3, well: true }); }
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
        vfx.emit({ layer: 'puff', follow: P.clone().setY(0.4), burst: 12, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [3, 5.5] }, particle: wispP(pal, { size: [0.5, 0.8], life: [0.7, 1.0], rise: 0.1 }) });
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
      const T = c.at(0.85), from = T.clone().addScaledVector(D, -3.5).add(V(0, 9, 0)), fall = 0.5;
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
};

// Specials are STYLES, not elements: any style plays in any colour set. A card set without a
// chosen style gets the one its colour family suggests (ELEMENT_STYLE); ULTS keeps the old
// element-keyed lookup working.
export const ELEMENT_STYLE = { energy: 'rift', fire: 'inferno', lightning: 'storm', water: 'tidal', wind: 'gale', ice: 'glacier', poison: 'bloom', dark: 'collapse' };
export const ULTS = new Proxy({}, { get: (_, k) => STYLES[ELEMENT_STYLE[k] ?? k], has: (_, k) => !!STYLES[ELEMENT_STYLE[k] ?? k], ownKeys: () => Object.keys(ELEMENT_STYLE), getOwnPropertyDescriptor: (_, k) => ({ enumerable: true, configurable: true, value: STYLES[ELEMENT_STYLE[k] ?? k] }) });
const styleOf = (el) => STYLES[ELEMENT_STYLE[el] ?? el];

export function chargeUlt(vfx, { anchor, elements = ['energy'], pals, aura, style = 'auto', move = null, stages = 3, stageTime = 0.32, radius = 0.32, height = 1.65 }) {
  const els = elements.length ? elements : ['energy'];
  const el0 = els[0];
  const key = STYLES[style] ? style : (ELEMENT_STYLE[el0] ?? 'rift');
  const ST = STYLES[key];
  const pal0 = pals(els[0]);
  const F = FX_SCALE.value;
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
  const h = { stage: 0, t: 0, released: false, style: key };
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
    const s = Math.min(stages, Math.floor(h.t / stageTime)), k = Math.min(1, h.t / (stageTime * stages));
    const hp = anchor.getWorldPosition(new THREE.Vector3()); hp.y += handY;
    orb.u.uP.value.copy(hp);
    orb.u.uS.value = (0.12 + 0.3 * k) * F * (1 + 0.06 * Math.sin(h.t * 40));
    circle.mesh.scale.setScalar((1.2 + 0.35 * k) * 2);
    circle.gain = 0.5 + 0.5 * k;
    if (s > h.stage) {
      h.stage = s;
      // a stage pop in the next card's colour (merged cards take turns): a puff of smoke and light
      const el = els[(s - 1) % els.length], pal = pals(el);
      vfx.emit({ layer: 'puff', follow: at().setY(0.2), burst: 8 + s * 2, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [2.5, 3.5 + s] }, particle: { ...smokeP(mix([0.05, 0.05, 0.06], pal.deep, 0.3), { emit: mul(pal.main, 0.8), size: [0.35, 0.5].map((x) => x * F), life: [0.45, 0.6], drag: 3, rise: 0.3 }), alpha: [[0, 0], [0.2, 0.5], [1, 0]] } });
      star(vfx, hp.clone(), pal.core, (0.7 + s * 0.25) * F, 0.08);
      vfx.zoomPunch(0.02 * s, { inT: 0.03, hold: 0.02, outT: 0.2 });
      vfx.flash({ pos: at(), color: lightRGB(pal.main), intensity: 4 + s * 3, dur: 0.3, radius: 4 });
      groundLight(vfx, pal.main, at(), { radius: 1.6 + s * 0.4, intensity: 0.4 + 0.15 * s, dur: 0.4 });
      (styleOf(el)?.stage ?? (() => {}))({ ...base, pal, el }, s);
      circle.pulse(1);
      aura?.flare(0.4 + 0.2 * s);
      vfx.shake(0.05 * s);
    }
    return true;
  } });

  h.release = ({ dir, length = 5, onHitPoint } = {}) => {
    if (h.released) return;
    h.released = true;
    orbOut = 0;
    converge.stop();
    smoke.stop();
    own?.stop?.();
    circle.gain = 0.35; // it retracts quietly: the release belongs to the special, not to a bright ring
    circle.release();
    grade?.release();
    const lv = Math.max(1, h.stage), K = (0.7 + 0.15 * lv) * F;
    const o = at(), D = dir.clone().setY(0).normalize(), S = V(-D.z, 0, D.x);
    length *= 0.6 + 0.4 * F;
    // time bends: slow motion, a space-time pulse, a zoom, a flash (shared by every special)
    vfx.slowMo(0.25, 0.35 + 0.1 * lv);
    vfx.timePulse?.(o.clone().setY(1), { radius: 7 + lv * 2, strength: 0.06, dur: 0.75, desat: 0.75 });
    vfx.zoomPunch(0.06 + 0.02 * lv, { inT: 0.04, hold: 0.1, outT: 0.45 });
    vfx.screenFlash(lightRGB(pal0.core), 0.22 + 0.04 * lv, 0.07);
    vfx.hitstop(0.06);
    vfx.shake(0.4 + 0.1 * lv);
    aura?.flare(1);
    const c = {
      ...base, lv, K, o, D, S, length,
      at: (k, side = 0) => o.clone().addScaledVector(D, length * k).addScaledVector(S, side),
      // a hit point: damage + statuses (the caller), and every merged card adds its accent here
      hit: (p, last = false) => {
        onHitPoint?.(p, el0, last);
        for (const m of els.slice(1)) if (m !== el0) styleOf(m)?.accent?.({ ...c, pal: pals(m), el: m }, p, last);
      },
    };
    ST.release(c);
  };
  return h;
}
