import * as THREE from 'three';
import { rimAuraMaterials, attachRim, groundPool, setBands } from '../energy.js';
import { fade, EMBER, emberParticle } from './common.js';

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
  constructor(vfx, pal, { root, meshes = [], height = 1.8 } = {}) {
    this.vfx = vfx;
    this.root = root;
    this.level = 0;
    this.target = 0;
    this.pulse = 0;
    this.vel = new THREE.Vector3();
    this.prev = root.getWorldPosition(new THREE.Vector3());
    this.mats = rimAuraMaterials(pal);
    this.mats.u.uHeight.value = height;
    this.parts = meshes.flatMap((m) => attachRim(m, this.mats));
    this.pool = groundPool(pal);
    vfx.scene.add(this.pool.mesh);
    this.height = height;
    this.outlineWidth = 0.022;
    this.poolStrength = 0.12;
    this.setPalette(pal);
    vfx.add(this);
  }

  setPalette(pal) {
    this.pal = pal;
    setBands(this.mats.u, pal);
    setBands(this.pool.u, pal);
    this.wisps?.stop();
    this.motes?.stop();
    this.wisps = this.vfx.emit({
      layer: 'ribbon', follow: this.root, offset: new THREE.Vector3(0, this.height * 0.4, 0), rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.3 },
      velocity: { mode: 'radial', speed: [0.05, 0.15], up: [0.5, 0.9] },
      particle: { life: [0.8, 1.2], size: [0.03, 0.05], sizeCurve: [[0, 0.4], [0.3, 1], [1, 0.3]], color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], drag: 0.8, turbulence: 0.5, alpha: [[0, 0], [0.2, 0.7], [1, 0]] },
    });
    this.motes = this.vfx.emit({
      layer: 'ember', follow: this.root, offset: new THREE.Vector3(0, this.height * 0.45, 0), rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.38 },
      velocity: { mode: 'none', up: [0.3, 0.6] },
      particle: emberParticle(pal, { life: [1.6, 2.6], rise: 0.55, flow: 0.3 }),
    });
  }

  set(on) {
    this.target = on ? 1 : 0;
  }

  flare(amount = 1) {
    this.pulse = Math.max(this.pulse, amount);
  }

  setVisible(v) {
    for (const p of this.parts) p.visible = v;
  }

  update(dt, time) {
    const speed = this.target > this.level ? 3 : 1.8;
    this.level += Math.sign(this.target - this.level) * Math.min(Math.abs(this.target - this.level), dt * speed);
    this.pulse = Math.max(0, this.pulse - dt * 2.5);

    // Smoothed velocity, clamped so a dash leans the aura without tearing it apart.
    this.root.getWorldPosition(_p);
    if (dt > 0) {
      const v = _p.clone().sub(this.prev).divideScalar(dt);
      if (v.length() > 9) v.setLength(9);
      this.vel.lerp(v, Math.min(1, dt * 10));
    }
    this.prev.copy(_p);

    const L = this.level;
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

    const moving = Math.min(1, this.vel.length() / 4);
    this.wisps.rate = (8 + 22 * moving + 20 * this.pulse) * L;
    this.motes.rate = (7 + 8 * moving + 14 * this.pulse) * L * EMBER.amount;
    return true;
  }
}
