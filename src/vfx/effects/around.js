import * as THREE from 'three';
import { fx, SPACE } from '../space.js';
import { circleFx } from '../circles.js';
import { pillar, domeFx } from '../pillar.js';
import { groundLight } from '../ground.js';
import { fade } from './common.js';
import { bodyAura, spiral, group } from '../body.js';
import { lin } from '../palette.js';

// Effects that play AROUND a character (player, ally or enemy — nothing assumes a weapon):
// heal, armor, level up, cleanse, rage, shield break, revive… One registry, one call:
//
//   playAround(vfx, 'heal', { target, fb, pal? })      target = { obj, radius, height, id }
//   AROUND.myEffect = (vfx, target, ctx) => { … }      add your own; ctx = { fb, pal, palOf }
//
// Each uses the shared blocks (designed circles, cylinders, chevrons, numbers, tags, light,
// distortion), so anything added here keeps the house style.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const palHex = (core, main, deep) => ({ core: lin(core), main: lin(main), deep: lin(deep), hex: { core, main, deep } });
export const AROUND_PALS = {
  heal: palHex('#eaffef', '#5dff7e', '#138a3a'),
  armor: palHex('#fff6d6', '#ffc94a', '#8a5a12'),
  level: palHex('#fffbe8', '#ffd24a', '#c2570e'),
  cleanse: palHex('#ffffff', '#bff4ff', '#3d8fe0'),
  rage: palHex('#ffe0c8', '#ff3a2a', '#5a0a0a'),
  shieldBreak: palHex('#fff6d6', '#ffc94a', '#8a5a12'),
  revive: palHex('#ffffff', '#fff0a8', '#e0a020'),
};
const posOf = (t) => t.obj.getWorldPosition(new THREE.Vector3()).setY(0);
const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };

export const AROUND = {
  /** Heal: a soft green column, motes spiralling up, a calm petal circle, "+n". */
  heal(v, t, { fb, pal, amount = 40 }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    circleFx(v, pal, p, { preset: 'power', radius: [r + 0.4, r + 1.0], dur: 1.2, draw: 0.25, out: 0.35, follow: t.obj, intensity: 0.8 });
    pillar(v, pal, p, { radius: [r + 0.1, r + 0.35], height: [0.3, h * 1.5], grow: 0.25, dur: 1.0, out: 0.35, streaks: 12, speed: 1.4, len: 0.4, taper: 1.2, intensity: 0.7, follow: t.obj });
    // motes rise on a spiral (two arms)
    let a = 0, k = 0;
    v.add({ update: (dt) => {
      k += dt; a += dt * 7;
      const c = fx(t.obj.getWorldPosition(new THREE.Vector3()));
      for (let i = 0; i < 2; i++) {
        const ang = a + i * Math.PI, y = (k * 2.2) % h;
        v.layers.mote.spawn(MOTE(pal), c.x + Math.cos(ang) * (r + 0.2), y + 0.1, c.z + Math.sin(ang) * (r + 0.2), 0, 0.6, 0);
      }
      return k < 0.9;
    } });
    groundLight(v, pal.main, p, { radius: 1.8, intensity: 0.45, dur: 1.0 });
    fb?.number(p.clone().setY(h), amount, { heal: true });
  },
  /** Armor: golden plates snap in from above, a golden barrier snaps on round the outline with light running down it. */
  armor(v, t, { fb, pal }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    v.emit({ layer: 'shard', follow: p.clone().setY(h + 1.2), burst: 10, shape: { type: 'ring', radius: r + 0.5 }, velocity: { mode: 'radial', speed: [-1.2, -0.6], up: [-6, -4] }, particle: { life: [0.18, 0.24], size: [0.12, 0.18], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 1], [1, 1]] } });
    v.after(0.18, () => {
      // the barrier snaps on round the outline, its light running down it (no dome from above: a
      // dome reads as a flat bright disc from a top-down camera)
      const d = bodyAura(v, pal, t.obj, { radius: r, height: h, mode: 'energy', intensity: 1, width: 0.14, reach: 0.15, shell: true, bands: -1, dur: 1.1, grow: 0.06 });
      d.pulse(1);
      circleFx(v, pal, p, { preset: 'shock', radius: [r + 0.2, r + 1.4], dur: 0.35, draw: 0.05, out: 0.2 });
      v.emit({ layer: 'star', follow: p.clone().setY(h * 0.6), burst: 1, particle: { life: 0.1, size: 1.0, color: pal.core, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: fade } });
      v.shake(0.15);
    });
    fb?.tag(p, 'Armor Up', { color: pal.hex.main, glow: pal.hex.core });
  },
  /** Level up: anticipation, a big gold pillar, rings rising up the body, a star burst, LEVEL UP. */
  level(v, t, { fb, pal }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    circleFx(v, pal, p, { preset: 'charge', radius: [2.4, 0.8], dur: 0.35, draw: 0.1, out: 0.1, ease: (x) => x * x });
    v.after(0.3, () => {
      v.zoomPunch(0.08, { inT: 0.04, hold: 0.08, outT: 0.4 });
      v.grade?.('holy');
      v.screenFlash(lightRGB(pal.core), 0.35, 0.08);
      v.timePulse?.(p.clone().setY(1), { radius: 6, strength: 0.05, dur: 0.6, desat: 0.4 });
      v.flash({ pos: p, color: lightRGB(pal.main), intensity: 16, dur: 0.8, radius: 8 });
      groundLight(v, pal.main, p, { radius: 3.4, intensity: 0.9, dur: 1.3 });
      pillar(v, pal, p, { radius: [0.3, 0.8], height: [0.5, 4.0], grow: 0.12, dur: 1.0, out: 0.4, streaks: 24, speed: 2.8, len: 0.45, taper: 1.0, intensity: 1.1 });
      pillar(v, pal, p, { radius: [0.5, 2.8], height: [0.6, 0.15], grow: 0.45, dur: 0.5, out: 0.2, streaks: 30, speed: 1.4, len: 0.6, taper: 0.8 });
      circleFx(v, pal, p, { preset: 'power', radius: [1.2, 2.2], dur: 1.6, draw: 0.2, out: 0.4 });
      // three rings climb the body, one after another
      for (let i = 0; i < 3; i++) v.after(0.08 + i * 0.12, () => {
        const ring = circleFx(v, pal, p, { preset: 'shock', radius: r + 0.5, dur: 0.5, draw: 0.05, out: 0.2, y: 0.1 });
        v.tween(0.5, (k) => (ring.mesh.position.y = 0.1 + k * h * 1.2));
      });
      v.emit({ layer: 'star', follow: p.clone().setY(h * 0.6), burst: 10, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [3, 6], up: [1, 3] }, particle: { life: [0.4, 0.7], size: [0.18, 0.3], rotVel: [-8, 8], color: [[0, pal.core], [1, pal.main]], drag: 3, alpha: fade } });
      fb?.tag(p.clone().setY(0.5), 'LEVEL UP', { color: pal.hex.main, glow: pal.hex.core });
    });
  },
  /** Cleanse: a white ring sweeps up the body and lifts the statuses off as sparkles. */
  cleanse(v, t, { fb, pal }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    const ring = circleFx(v, pal, p, { preset: 'crit', radius: r + 0.5, dur: 0.6, draw: 0.05, out: 0.2 });
    v.tween(0.6, (k) => (ring.mesh.position.y = 0.05 + k * h * 1.3));
    // the statuses lift off the body's outline as sparkles, following the ring up
    v.emit({ layer: 'star', follow: t.obj, rate: 30, duration: 0.5, shape: { type: 'silhouette', radius: r * 1.05, height: h, top: 0.15 }, velocity: { mode: 'none', up: [1, 2] }, particle: { life: [0.3, 0.5], size: [0.1, 0.16], color: pal.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], alpha: fade } });
    fb?.status?.clear?.(t.id);
    fb?.tag(p, 'Cleansed', { color: pal.hex.main, glow: pal.hex.core });
  },
  /**
   * Rage: red flames WRAP the body — rooted on the feet line, rising off the outline as the camera
   * sees it, a low skirt of fire over the feet for depth — tongues licking off the silhouette,
   * embers streaming up, the floor under it lit and flickering, a heat shock and a red screen edge
   * as it ignites. Nothing in a ring at the feet, no tube round the body.
   */
  rage(v, t, { fb, pal, dur = 4 }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    v.screenFlash(lightRGB(pal.main), 0.25, 0.1);
    v.zoomPunch(0.05);
    v.distort?.(p.clone().setY(h * 0.5), { radius: 2.2, strength: 0.05, dur: 0.4 });
    v.flash({ pos: p.clone().setY(1), color: lightRGB(pal.main), intensity: 10, dur: 0.5, radius: 5 });
    const aura = bodyAura(v, pal, t.obj, { radius: r, height: h, mode: 'fire', dur, intensity: 1, width: 0.34, reach: 0.55, grow: 0.12 });
    aura.pulse(1);
    const licks = v.emit({ layer: 'flame', follow: t.obj, rate: 14, duration: dur, shape: { type: 'silhouette', radius: r * 1.05, height: h * 0.95, y0: h * 0.3, top: 0.18 }, velocity: { mode: 'none', up: [0.7, 1.2] }, particle: { life: [0.22, 0.36], size: [0.2, 0.36], sizeVar: 0.5, rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 1], [0.55, 0.9], [1, 0]], rise: 0.6 } });
    const embers = v.emit({ layer: 'ember', follow: t.obj, rate: 22, duration: dur, shape: { type: 'silhouette', radius: r * 1.1, height: h, front: 0.25, top: 0.1 }, velocity: { mode: 'none', up: [1.2, 2.6] }, particle: { life: [0.5, 0.9], size: [0.05, 0.1], sizeVar: 0.6, sizeCurve: [[0, 0.6], [0.2, 1], [1, 0.2]], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], alpha: [[0, 0], [0.1, 1], [1, 0]], flow: 0.4, flowFollow: 1.4, drag: 0.5 } });
    // the floor under the fire: overlapping flickering pools that follow the body
    let k = 0, next = 0;
    const light = { on: true, stop() { this.on = false; } };
    v.add({ update: (dt) => {
      k += dt;
      if (k >= next && light.on) { next = k + 0.22; groundLight(v, pal.main, posOf(t), { radius: r + 1.3, intensity: 0.32, attack: 0.08, dur: 0.5, flicker: 0.6 }); }
      return light.on && k < dur;
    } });
    fb?.tag(p, 'RAGE', { color: pal.hex.main, glow: pal.hex.core });
    return group(aura, licks, embers, light);
  },
  /** Shield break: the dome cracks into shards that fall, a white flash, a heavy shake. */
  shieldBreak(v, t, { fb, pal }) {
    const p = posOf(t), r = t.radius ?? 0.4, h = t.height ?? 1.8;
    v.whiteFlash(t.obj, 0.1);
    v.shake(0.4);
    v.zoomPunch(0.06);
    // the barrier breaks where it was: shards burst off the outline (not from a ball in the air)
    v.emit({ layer: 'shard', follow: t.obj, burst: 28, shape: { type: 'silhouette', radius: r + 0.12, height: h, top: 0.2, front: 0.15 }, velocity: { mode: 'radial', flat: true, speed: [2, 5], up: [0.5, 2.5] }, particle: { life: [0.4, 0.8], size: [0.1, 0.18], color: [[0, pal.core], [1, pal.main]], gravity: -10, drag: 1.5, collide: true, bounce: 0.2, alpha: fade } });
    circleFx(v, pal, p, { preset: 'shock', radius: [r + 0.5, r + 2.2], dur: 0.4, draw: 0.04, out: 0.2 });
    fb?.tag(p, 'Break!', { color: '#ffffff', glow: pal.hex.main });
  },
  /** Revive: a beam from above, the body builds back in, a time pulse. */
  revive(v, t, { fb, pal }) {
    const p = posOf(t), h = t.height ?? 1.8;
    // a brief bright wash (not a white-out: the frame must never wash out) that keeps the effect
    v.grade?.({ sat: 0.7, con: 0.95, bri: 0.12, keep: 0.9, fade: 0.35, fadeColor: [1, 0.98, 0.92], attack: 0.12, hold: 0.05, release: 0.5 });
    pillar(v, pal, p.clone(), { radius: [0.15, 0.6], height: [5.5, 5.5], grow: 0.15, dur: 0.9, out: 0.4, streaks: 16, speed: -3, len: 0.5, taper: 0.2, intensity: 1 });
    v.timePulse?.(p.clone().setY(1), { radius: 7, strength: 0.05, dur: 0.7, desat: 0.5 });
    circleFx(v, pal, p, { preset: 'power', radius: [1.6, 1.2], dur: 1.4, draw: 0.3, out: 0.4 });
    fb?.tag(p.clone().setY(h * 0.3), 'Revived', { color: pal.hex.main, glow: pal.hex.core });
  },
};

/** Play a registered around-effect on any character. */
export function playAround(vfx, name, { target, fb, pal, ...rest }) {
  const fn = AROUND[name];
  if (!fn) return null;
  return fn(vfx, target, { fb, pal: pal ?? AROUND_PALS[name] ?? AROUND_PALS.heal, ...rest });
}

const _m = new Map();
function MOTE(pal) {
  const k = pal.hex?.main ?? String(pal.main);
  if (!_m.has(k)) _m.set(k, { _life: () => 0.5, _sizeBase: () => 0.09, _rotVel: () => 0, _size: (t) => 1 - t * 0.8, _alpha: (t) => 1 - t, _color: (t, o) => ((o[0] = pal.main[0]), (o[1] = pal.main[1]), (o[2] = pal.main[2]), o), _compiled: true });
  return _m.get(k);
}
