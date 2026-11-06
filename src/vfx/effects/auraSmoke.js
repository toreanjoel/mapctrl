import * as THREE from 'three';
import { smokeP } from './elements.js';

// The aura a lit card wears: smoke, not a card.
//
// The kit's old body aura was one camera-facing card standing behind the body (an image). In a room with a floor
// and a low camera that reads as a flat picture hung in the scene, which is wrong next to the ground's own
// smoke. This is the ground smoke's answer, small: the same `puff` layer the atmosphere is made of — soft
// billowing volumes, no edge — rolled up round the body in the card's colour.
//
//   const aura = new SmokeAura(vfx, pal, root, { radius, height });
//   aura.gain = 1;          // 0..1, set every frame by the Aura it belongs to
//   aura.setPalette(pal);    // a new card lit: same volumes, its colour
//   aura.pulse(0.6);         // a hit, a stage of the charge, an imbue
//
// Three pieces, all of them smoke:
//   veil   on the body's outline as the camera sees it, rolling up and outward — the aura itself
//   bank   a low ring of it at the feet, drifting round the body — the aura meeting the floor
//   haze   a few very large, very faint puffs at chest height — depth, so the smoke is not a shell
//
// Nothing here decides when the aura is on: the Aura it hangs off does (effects/aura.js).

const DARK = [0.05, 0.045, 0.05];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export class SmokeAura {
  constructor(vfx, pal, root, { radius = 0.32, height = 1.8 } = {}) {
    this.vfx = vfx;
    this.root = root;
    this.radius = radius;
    this.height = height;
    this.gain = 0;
    this.pulseK = 0;
    // How much smoke there is, 0..1.5: the game dials it (CFG.vfx.kit.cardSmoke, game/vfx.js tune), so the aura
    // can be a stain of colour at the feet or a body's worth of it without touching the shape.
    this.amount = 1;
    this.emitters = [];
    this.pal = pal;
    this._build(pal);
  }

  // One set of emitters per palette: a particle's colour is baked when the emitter is made, and the shape of the
  // smoke (soft, billowing, eroding) is the shape of whatever the card's colour is, so only the colour rebuilds.
  _build(pal) {
    this.stop();
    const R = this.radius;
    const H = this.height;
    const vfx = this.vfx;
    const body = mix(DARK, pal.deep, 0.55); // the smoke's own body: dark, tinted to the card
    const glow = mul(pal.main, 0.9);         // what it glows with, i.e. the card's colour

    // VEIL: born on the visible outline of the body (Emitter's 'silhouette'), rolling up and drifting out, big
    // soft puffs that overlap into one volume. No `front` puffs in the middle of the body: it would hide the hero.
    const veil = vfx.emit({
      layer: 'puff', follow: this.root, rate: 0, duration: Infinity,
      shape: { type: 'silhouette', radius: R * 1.15, height: H * 0.98, y0: 0.08, top: 0.26, front: 0.06 },
      velocity: { mode: 'radial', speed: [0.12, 0.34], up: [0.35, 0.75] },
      particle: smokeP(body, { emit: glow, size: [0.38, 0.62], life: [0.95, 1.5], rise: 0.45, drag: 0.75, flow: 0.6 }),
    });

    // BANK: the same smoke lying at the feet, pushing outward slowly and turning, so the aura has a base and the
    // floor answers it. Flat, low, and wider than the body — it reads as the volume the hero stands in.
    const bank = vfx.emit({
      layer: 'puff', follow: this.root, rate: 0, duration: Infinity,
      shape: { type: 'disc', radius: R * 1.9 },
      velocity: { mode: 'radial', speed: [0.25, 0.55], up: [0.04, 0.16], flat: true },
      particle: { ...smokeP(mix(DARK, pal.deep, 0.4), { emit: mul(glow, 0.55), size: [0.45, 0.7], life: [1.2, 1.9], rise: 0.12, drag: 1.4, flow: 0.3 }), alpha: [[0, 0], [0.18, 0.65], [1, 0]] },
    });
    bank.o.offset = new THREE.Vector3(0, 0.12, 0);

    // HAZE: three huge, faint puffs at chest height, slow, that only show when the aura is strong (a charge).
    // They are what stops the veil reading as a shell: some of the smoke is in front of and behind the body.
    const haze = vfx.emit({
      layer: 'puff', follow: this.root, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: R * 1.5 },
      velocity: { mode: 'none', up: [0.08, 0.22] },
      particle: { ...smokeP(mix(DARK, pal.deep, 0.7), { emit: mul(glow, 0.7), size: [1.1, 1.7], life: [1.4, 2.0], rise: 0.1, drag: 2.2, flow: 0.2 }), alpha: [[0, 0], [0.3, 0.3], [1, 0]] },
    });
    haze.o.offset = new THREE.Vector3(0, H * 0.5, 0);

    this.veil = veil;
    this.bank = bank;
    this.haze = haze;
    this.emitters = [veil, bank, haze];
  }

  /** A new card lit: same volumes in its colour. */
  setPalette(pal) {
    this.pal = pal;
    this._build(pal);
  }

  /** The body moved to a new radius/height (a different body, a reshaped aura). */
  setSize(radius, height) {
    this.radius = radius;
    this.height = height;
    this._build(this.pal);
  }

  /** A hit, a stage of a charge, an imbue: the smoke surges for a moment. */
  pulse(k = 1) {
    this.pulseK = Math.min(1.6, Math.max(this.pulseK, k));
  }

  /** Per frame: `gain` is set by the caller, `pulseK` runs down here. */
  update(dt) {
    this.pulseK = Math.max(0, this.pulseK - dt * 2.2);
    const g = Math.max(0, Math.min(1.4, this.gain));
    const p = this.pulseK;
    if (!this.emitters.length) return;
    // per second: a body's worth of smoke, and more when it surges; the haze only joins in past half. Kept light —
    // the aura is a stain of the card's colour round the feet and the outline, not a bonfire — and scaled by
    // `amount` (the game's cardSmoke), so a full gain is about a third of the first pass over the same body.
    const n = Math.max(0, Math.min(1.5, Number(this.amount) || 0));
    this.veil.rate = (4.5 + 10 * g + 22 * p) * g * n;
    this.bank.rate = (2 + 5 * g + 11 * p) * g * n;
    this.haze.rate = Math.max(0, g - 0.55) * (1.8 + 3 * p) * n;
  }

  stop() {
    for (const e of this.emitters) e.stop();
    this.emitters = [];
  }

  dispose() {
    this.stop();
    this.veil = this.bank = this.haze = null;
  }
}
