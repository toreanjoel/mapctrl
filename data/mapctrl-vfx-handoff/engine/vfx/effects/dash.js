import * as THREE from 'three';
import { ringFx, dust, fade } from './common.js';
import { flameP } from './elements.js';

const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

/**
 * Dash: kick-off dust (anticipation), body smear + speed lines (motion),
 * skid dust and a ring at the stop (impact), dust lingers (dissipation).
 * Moves `anchor` (any Object3D, e.g. your character root) from its position to `to`.
 */
export function dash(vfx, pal, anchor, to, { duration = 0.17, element = null } = {}) {
  const from = anchor.position.clone();
  const dir = to.clone().sub(from).setY(0).normalize();
  const back = dir.clone().negate().add(new THREE.Vector3(0, 0.35, 0)).normalize();

  // Kick-off: dust thrown backwards and up.
  vfx.emit({
    layer: 'puff', follow: from.clone().setY(0.25), burst: 5,
    shape: { type: 'disc', radius: 0.35 },
    velocity: { mode: 'cone', dir: back, angle: 0.7, speed: [1.4, 3.2] },
    particle: { life: [0.8, 1.2], size: [0.35, 0.55], rotVel: [-0.5, 0.5], sizeCurve: [[0, 0.45], [0.2, 1], [1, 1.15]], color: dust(), drag: 3.2, gravity: 0.25, alpha: [[0, 1], [0.4, 1], [1, 0]] },
  });
  ringFx(vfx, pal, from, { r0: 0.2, r1: 1.4, w0: 0.08, w1: 0.01, duration: 0.25 });

  // While moving: dust along the floor, speed lines, body smear.
  const trailDust = vfx.emit({
    layer: 'puff', follow: anchor, offset: new THREE.Vector3(0, 0.15, 0), rate: 35, duration,
    shape: { type: 'disc', radius: 0.25 },
    velocity: { mode: 'none', up: [0.15, 0.45] },
    particle: { life: [0.6, 0.9], size: [0.22, 0.36], rotVel: [-0.5, 0.5], sizeCurve: [[0, 0.5], [0.25, 1], [1, 1.1]], color: dust(), drag: 2, alpha: [[0, 1], [0.4, 1], [1, 0]] },
  });
  const lines = vfx.emit({
    layer: 'streak', follow: anchor, offset: new THREE.Vector3(0, 0.9, 0), rate: 110, duration: duration + 0.04,
    shape: { type: 'sphere', radius: 0.75 },
    velocity: { mode: 'cone', dir, angle: 0.02, speed: [3.5, 6] },
    particle: { life: [0.16, 0.26], size: [0.025, 0.045], color: [[0, pal.core], [0.4, pal.main], [1, pal.deep]], drag: 9, alpha: fade },
  });
  // no flat smear band: speed lines and dust carry the motion, and a fire dash leaves
  // simulated flames standing on its path
  const flames = element === 'fire' ? vfx.emit({
    layer: 'flame', follow: anchor, offset: new THREE.Vector3(0, 0.05, 0), rate: 55, duration,
    shape: { type: 'disc', radius: 0.3 }, velocity: { mode: 'none' },
    particle: flameP(pal, { life: [0.45, 0.75], size: [0.5, 0.85], rise: 0.15, drag: 6, flow: 0.05 }),
  }) : null;

  let age = 0, stopped = false;
  vfx.add({
    update(dt, time) {
      age += dt;
      const k = Math.min(1, age / duration);
      if (!stopped) {
        anchor.position.lerpVectors(from, to, easeOutQuart(k));

      }
      if (k >= 1 && !stopped) {
        stopped = true;
        trailDust.stop();
        lines.stop();
        // Skid stop: dust pushed forward, a ring, a little shake.
        vfx.emit({
          layer: 'puff', follow: to.clone().setY(0.2), burst: 5,
          shape: { type: 'disc', radius: 0.3 },
          velocity: { mode: 'cone', dir: dir.clone().add(new THREE.Vector3(0, 0.3, 0)).normalize(), angle: 0.9, speed: [0.9, 2.4] },
          particle: { life: [0.8, 1.2], size: [0.32, 0.5], rotVel: [-0.5, 0.5], sizeCurve: [[0, 0.5], [0.2, 1], [1, 1.15]], color: dust(), drag: 3.2, gravity: 0.2, alpha: [[0, 1], [0.4, 1], [1, 0]] },
        });
        ringFx(vfx, pal, to, { r0: 0.3, r1: 1.8, w0: 0.1, w1: 0.01, duration: 0.3 });
        vfx.shake(0.18);
      }
      if (stopped && age > duration + 0.3) {
        flames?.stop();
        return false;
      }
      return true;
    },
  });
}
