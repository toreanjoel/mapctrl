import * as THREE from 'three';
import { energyShell } from '../meshes.js';
import { ringFx, dust, fade } from './common.js';

/**
 * Power-up: 0.65s charge (contracting circle, converging streaks, the aura
 * creeping in), a held beat, then the release (hitstop, pillar, double
 * shockwave, dust ring, shards) and the aura settles at full strength.
 */
export function powerUp(vfx, pal, anchor, aura, { charge = 0.65, holdAura = 2.4 } = {}) {
  const at = () => anchor.position.clone();
  const p0 = at();

  // ── Charge ────────────────────────────────────────────────────────────────
  ringFx(vfx, pal, p0, { r0: 2.8, r1: 0.7, w0: 0.012, w1: 0.06, duration: charge, dashes: 30, spin: 2, curve: (t) => t * t, erodeFrom: 0.97 });
  ringFx(vfx, pal, p0, { r0: 2.2, r1: 0.55, w0: 0.01, w1: 0.03, duration: charge * 0.9, curve: (t) => t * t * t, erodeFrom: 0.97 });
  const converge = vfx.emit({
    layer: 'streak', follow: anchor, offset: new THREE.Vector3(0, 1.0, 0), rate: 70, duration: charge * 0.9,
    shape: { type: 'shell', radius: 2.4 },
    velocity: { mode: 'radial', speed: [-8, -5.5] },
    particle: { life: [0.24, 0.32], size: [0.02, 0.035], color: [[0, pal.deep], [0.6, pal.main], [1, pal.core]], alpha: [[0, 0], [0.2, 1], [1, 1]] },
  });
  aura.set(true);
  aura.level = Math.max(aura.level, 0.05);

  // ── Release ───────────────────────────────────────────────────────────────
  vfx.after(charge, () => {
    converge.stop();
    const p = at();
    vfx.hitstop(0.06);
    vfx.shake(0.6);
    aura.flare(1);

    // Pillar: an open cylinder of energy that bursts wide then erodes upward.
    const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true);
    geo.translate(0, 0.5, 0);
    const pillar = energyShell(pal, geo, { speed: 4.5, tongues: 10 });
    pillar.mesh.position.copy(p);
    vfx.scene.add(pillar.mesh);
    vfx.tween(0.55, (k) => {
      const r = 0.35 + 0.65 * (1 - Math.pow(1 - Math.min(1, k * 2.2), 3));
      pillar.mesh.scale.set(r, 3.2 * (0.6 + 0.4 * Math.min(1, k * 4)), r);
      pillar.u.uErode.value = -0.35 + Math.pow(k, 1.3) * 1.2;
      pillar.u.uTime.value = vfx.time;
    }, () => pillar.dispose());

    vfx.emit({ layer: 'star', follow: p.clone().setY(1.1), burst: 1, particle: { life: 0.14, size: 2.6, rotation: 0, color: pal.main, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: fade } });
    ringFx(vfx, pal, p, { r0: 0.5, r1: 4.6, w0: 0.22, w1: 0.015, duration: 0.5 });
    ringFx(vfx, pal, p, { r0: 0.4, r1: 3.2, w0: 0.06, w1: 0.01, duration: 0.38, dashes: 24 });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.2), burst: 20,
      shape: { type: 'ring', radius: 0.8 },
      velocity: { mode: 'radial', flat: true, speed: [4, 7.5], up: [0.2, 1] },
      particle: { life: [0.5, 0.85], size: [0.55, 0.95], sizeCurve: [[0, 0.45], [0.25, 1], [1, 1.1]], color: dust(), drag: 6.5, alpha: fade },
    });
    vfx.emit({
      layer: 'shard', follow: p.clone().setY(0.5), burst: 26,
      shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'cone', dir: [0, 1, 0], angle: 0.55, speed: [7, 14] },
      particle: { life: [0.3, 0.55], size: [0.07, 0.11], color: [[0, pal.main], [1, pal.deep]], drag: 3.5, gravity: -9, alpha: fade },
    });
    vfx.emit({
      layer: 'mote', follow: p.clone().setY(0.6), burst: 18,
      shape: { type: 'disc', radius: 1.2 },
      velocity: { mode: 'none', up: [1.5, 3.5] },
      particle: { life: [0.6, 1.1], size: [0.08, 0.13], color: pal.main, rotVel: [-6, 6], drag: 2, turbulence: 2, sizeCurve: [[0, 1], [1, 0.2]], alpha: fade },
    });

    if (holdAura > 0) vfx.after(holdAura, () => aura.manual || aura.set(false));
  });
}
