import * as THREE from 'three';
import { fx, SPACE } from '../space.js';
import { rimAuraMaterials, attachRim, groundPool, setBands } from '../energy.js';
import { fade, EMBER, emberParticle } from './common.js';
import { auraMotes } from './elements.js';
import { circleFx } from '../circles.js';
import { SmokeAura } from './auraSmoke.js';

const _p = new THREE.Vector3();

/**
 * Character aura: a soft light border that hugs the silhouette.
 *
 *   const aura = new Aura(vfx, pal, { root: player.root, meshes: [bodyMesh, ...], height: 1.8 });
 *   aura.set(true);
 *
 * - Works on your own meshes (including SkinnedMesh): it adds two child passes.
 * - Tracks the root's velocity: the border leans back and wisps are left behind
 *   in world space, so dashing streams the aura like wind.
 * - Fades in and out smoothly; flare() spikes it (power-up, taking a hit).
 */
export class Aura {
  constructor(vfx, pal, { root, meshes = [], height = 1.8, radius = 0.3 } = {}) {
    this.vfx = vfx;
    this.bodyRadius = radius;
    this.root = root;
    this.level = 0;
    this.target = 0;
    this.pulse = 0;
    this.vel = new THREE.Vector3();
    this.prev = fx(root.getWorldPosition(new THREE.Vector3()));
    this.mats = rimAuraMaterials(pal);
    this.mats.u.uHeight.value = height;
    this.parts = meshes.flatMap((m) => attachRim(m, this.mats));
    this.pool = groundPool(pal);
    vfx.scene.add(this.pool.mesh);
    this.height = height;
    this.outlineWidth = 0.022;
    this.poolStrength = 0.12;
    this.around = true;      // foot circle + aura cylinder (the "around" set)
    this.aroundGain = 1;
    // The card's aura: smoke rolled round the body in the lit card's colour (effects/auraSmoke.js). It is not the
    // kit's body aura — that column is off in this game (CFG.vfx.kit.bodyAura) — it is what a lit card wears, and
    // it answers `setCard(true)` from the blade (game/vfx.js refreshBlade) rather than the aura `strength`.
    this.cardLevel = 0;
    this.cardTarget = 0;
    this.cardGain = 1;
    this.smoke = new SmokeAura(vfx, pal, root, { radius, height });
    this.setPalette(pal);
    vfx.add(this);
  }

  /**
   * The around set: a designed circle under the feet and a faint anime cylinder around the
   * body, both in the element's tones. They breathe on their own and pulse with the blade
   * (swing() on every swing start, flare() on hits and power-ups), so blade and aura read
   * as one effect when they join.
   */
  _buildAround() {
    this.footCircle?.release();
    // the foot circle is light on the floor (never a painted disc); the body itself wears smoke, never a card
    // standing behind it (effects/auraSmoke.js): a camera-facing image reads as a flat picture in a room
    const mode = this.element === 'dark' ? 'dark' : this.element === 'fire' ? 'fire' : 'energy';
    this.footCircle = circleFx(this.vfx, this.pal, this.root.position, { preset: 'aura', radius: 1.0, dur: Infinity, draw: 0.4, out: 0.3, follow: this.root, intensity: 0 });
    this.cylinder = null;
    this.mode = mode;
  }

  /** The blade lit a card (or put the last one out): the card's smoke aura on, in the card's colour. */
  setCard(on) {
    this.cardTarget = on ? 1 : 0;
  }

  /** The blade started a swing: the around set answers with a small pulse. */
  swing(k = 0.35) {
    this.footCircle?.pulse(k);
    this.smoke?.pulse(k * 0.5);
  }

  setPalette(pal) {
    this.pal = pal;
    this._buildAround();
    this.smoke?.setPalette(pal);
    setBands(this.mats.u, pal);
    setBands(this.pool.u, pal);
    this.wisps?.stop();
    this.motes?.stop();
    this.wisps = this.vfx.emit({
      layer: 'ribbon', follow: this.root, rate: 0, duration: Infinity,
      shape: { type: 'silhouette', radius: this.bodyRadius, height: this.height * 0.95, y0: this.height * 0.2, top: 0.15 },
      velocity: { mode: 'radial', speed: [0.05, 0.15], up: [0.5, 0.9] },
      particle: { life: [0.8, 1.2], size: [0.03, 0.05], sizeCurve: [[0, 0.4], [0.3, 1], [1, 0.3]], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], drag: 0.8, turbulence: 0.5, alpha: [[0, 0], [0.2, 0.7], [1, 0]] },
    });
    const el = auraMotes(this.element, pal);
    this.moteRate = el ? el.rate : 1;
    this.motes = this.vfx.emit({
      layer: el ? el.layer : 'ember', follow: this.root, rate: 0, duration: Infinity,
      // born on the body's outline (as the camera sees it), not in a ball round the chest
      shape: { type: 'silhouette', radius: this.bodyRadius * 1.1, height: this.height, y0: 0.1, top: 0.12, front: 0.12 },
      velocity: { mode: 'none', up: [0.3, 0.6] },
      particle: el ? el.particle : emberParticle(pal, { life: [1.6, 2.6], rise: 0.55, flow: 0.3 }),
    });
  }

  /** 'energy' or a cel element: the motes rising off the aura take its shape. */
  setElement(el, pal = this.pal) {
    this.element = el;
    this.setPalette(pal);
  }

  set(on) {
    this.target = on ? 1 : 0;
  }

  flare(amount = 1) {
    this.pulse = Math.max(this.pulse, amount);
    this.footCircle?.pulse(amount);
    this.smoke?.pulse(amount);
  }

  setVisible(v) {
    for (const p of this.parts) p.visible = v;
  }

  update(dt, time) {
    const speed = this.target > this.level ? 3 : 1.8;
    this.level += Math.sign(this.target - this.level) * Math.min(Math.abs(this.target - this.level), dt * speed);
    this.pulse = Math.max(0, this.pulse - dt * 2.5);

    // Smoothed velocity, clamped so a dash leans the aura without tearing it apart.
    fx(this.root.getWorldPosition(_p));
    if (dt > 0) {
      const v = _p.clone().sub(this.prev).divideScalar(dt);
      if (v.length() > 9) v.setLength(9);
      this.vel.lerp(v, Math.min(1, dt * 10));
    }
    this.prev.copy(_p);

    // strength 0..1 scales the whole aura (outline, pool, foot circle, body aura, motes): a game
    // with its own outline shader can turn it down or off
    const S = this.strength ?? 1;
    const L = this.level * S;
    const breathe = 0.9 + 0.1 * Math.sin(time * 2.4);
    const u = this.mats.u;
    u.uTime.value = time;
    u.uI.value = L * breathe + this.pulse * 0.8;
    u.uThick.value = (this.outlineWidth + this.outlineWidth * 0.6 * this.pulse) * Math.min(1, L * 1.5);
    u.uVel.value.copy(this.vel);
    u.uBaseY.value = _p.y;
    for (const p of this.parts) p.visible = L > 0.001 && (p.parent?.visible ?? true);

    // Ground pool lags slightly and stretches backwards while moving.
    this.pool.mesh.position.lerp(_p.clone().setY(0.012), Math.min(1, dt * 12));
    this.pool.u.uTime.value = time;
    this.pool.u.uI.value = (L + this.pulse * 0.6) * this.poolStrength;
    this.pool.u.uStretch.value.set(this.vel.x, -this.vel.z).multiplyScalar(-0.05);
    this.pool.mesh.visible = L > 0.001;

    // around set follows the aura level; the smoke thins while dashing (it would smear)
    const moving = Math.min(1, this.vel.length() / 4);
    const ag = this.around ? L * this.aroundGain : 0;
    // The card's own aura (a lit card, set from the blade): it does not answer `strength`, which is the kit's body
    // aura and is off in this game. It fades in over a beat and runs on its own level, so a card coming lit shows
    // the smoke at once even with the kit's aura at 0.
    const cardSpeed = this.cardTarget > this.cardLevel ? 5 : 1.6;
    this.cardLevel += Math.sign(this.cardTarget - this.cardLevel) * Math.min(Math.abs(this.cardTarget - this.cardLevel), dt * cardSpeed);
    const cg = this.cardLevel * this.cardGain;
    if (this.footCircle) this.footCircle.gain = Math.max(ag * 0.9, cg * 0.8);
    if (this.smoke) {
      this.smoke.gain = Math.max(ag * 0.8, cg * (1 - moving * 0.3));
      this.smoke.update(dt);
    }
    this.wisps.rate = (8 + 22 * moving + 20 * this.pulse) * L;
    this.motes.rate = (7 + 8 * moving + 14 * this.pulse) * L * EMBER.amount * (this.moteRate ?? 1);
    return true;
  }
}
