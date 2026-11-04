import * as THREE from 'three';
import { Ribbon } from '../meshes.js';
import { ringFx, dust, fade } from './common.js';

const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

/**
 * Dash: kick-off dust (anticipation), body smear + speed lines (motion),
 * skid dust and a ring at the stop (impact), dust lingers (dissipation).
 * Moves `anchor` (any Object3D, e.g. your character root) from its position to `to`.
 */
export function dash(vfx, pal, anchor, to, { duration = 0.17 } = {}) {
  const from = anchor.position.clone();
  const dir = to.clone().sub(from).setY(0).normalize();
  const back = dir.clone().negate().add(new THREE.Vector3(0, 0.35, 0)).normalize();

  // Kick-off: dust thrown backwards and up.
  vfx.emit({
    layer: 'puff', follow: from.clone().setY(0.25), burst: 9,
    shape: { type: 'disc', radius: 0.35 },
    velocity: { mode: 'cone', dir: back, angle: 0.7, speed: [1.4, 3.2] },
    particle: { life: [0.9, 1.35], size: [0.5, 0.85], sizeCurve: [[0, 0.45], [0.2, 1], [1, 1.12]], color: dust(), drag: 3.2, gravity: 0.25, alpha: fade },
  });
  ringFx(vfx, pal, from, { r0: 0.2, r1: 1.4, w0: 0.08, w1: 0.01, duration: 0.25 });

  // While moving: dust along the floor, speed lines, body smear.
  const trailDust = vfx.emit({
    layer: 'puff', follow: anchor, offset: new THREE.Vector3(0, 0.15, 0), rate: 70, duration,
    shape: { type: 'disc', radius: 0.25 },
    velocity: { mode: 'none', up: [0.15, 0.45] },
    particle: { life: [0.7, 1.05], size: [0.3, 0.5], sizeCurve: [[0, 0.5], [0.25, 1], [1, 1.05]], color: dust(), drag: 2, alpha: fade },
  });
  const lines = vfx.emit({
    layer: 'streak', follow: anchor, offset: new THREE.Vector3(0, 0.9, 0), rate: 110, duration: duration + 0.04,
    shape: { type: 'sphere', radius: 0.75 },
    velocity: { mode: 'cone', dir, angle: 0.02, speed: [3.5, 6] },
    particle: { life: [0.16, 0.26], size: [0.025, 0.045], color: [[0, pal.core], [0.4, pal.main], [1, pal.deep]], drag: 9, alpha: fade },
  });
  const ribbon = new Ribbon(pal, { h0: 0.2, h1: 1.6, life: 0.2 });
  vfx.scene.add(ribbon.mesh);
  const ribbon2 = new Ribbon(pal, { h0: 0.7, h1: 1.1, life: 0.3 });
  ribbon2.u.uMain.value.copy(ribbon2.u.uCore.value);
  vfx.scene.add(ribbon2.mesh);

  let age = 0, stopped = false;
  vfx.add({
    update(dt, time) {
      age += dt;
      const k = Math.min(1, age / duration);
      if (!stopped) {
        anchor.position.lerpVectors(from, to, easeOutQuart(k));
        ribbon.push(anchor.position, time);
        ribbon2.push(anchor.position, time);
      }
      if (k >= 1 && !stopped) {
        stopped = true;
        trailDust.stop();
        lines.stop();
        // Skid stop: dust pushed forward, a ring, a little shake.
        vfx.emit({
          layer: 'puff', follow: to.clone().setY(0.2), burst: 8,
          shape: { type: 'disc', radius: 0.3 },
          velocity: { mode: 'cone', dir: dir.clone().add(new THREE.Vector3(0, 0.3, 0)).normalize(), angle: 0.9, speed: [0.9, 2.4] },
          particle: { life: [0.85, 1.3], size: [0.45, 0.75], sizeCurve: [[0, 0.5], [0.2, 1], [1, 1.12]], color: dust(), drag: 3.2, gravity: 0.2, alpha: fade },
        });
        ringFx(vfx, pal, to, { r0: 0.3, r1: 1.8, w0: 0.1, w1: 0.01, duration: 0.3 });
        vfx.shake(0.18);
      }
      const a = ribbon.update(time), b = ribbon2.update(time);
      if (stopped && !a && !b) {
        ribbon.dispose();
        ribbon2.dispose();
        return false;
      }
      return true;
    },
  });
}
