import * as THREE from 'three';
import { fx, SPACE } from '../space.js';
import { slashArc } from '../meshes.js';
import { hitSpark, ringFx, dust, fade } from './common.js';

const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

/**
 * One slash. The arc sweeps in ~30% of its life (fast = sharp), then the tail
 * catches up while noise erodes it into streaks. A thin white echo arc trails
 * by a frame for a layered, hand-drawn look.
 *
 * @param origin  Vector3 on the ground (the character's feet)
 * @param facing  radians around Y; 0 faces +Z
 * @param tilt    radians; rolls the arc plane so it reads diagonal
 * @param dir     +1 sweeps right→left (from the camera's view), -1 the other way
 */
export function slash(vfx, pal, { origin, facing = 0, tilt = 0, height = 1.0, span = 2.3, radius = 1.9, width = 1, dir = 1, duration = 0.3, sparkSize = 1 } = {}) {
  const group = new THREE.Group();
  group.position.copy(origin).setY(origin.y + height);
  group.rotation.y = facing;
  const inner = new THREE.Group();
  inner.rotation.z = tilt;
  group.add(inner);
  vfx.scene.add(group);

  const main = slashArc(pal, { span, radius, width, dir, sweep: 0.3 });
  const echo = slashArc(pal, { span: span * 1.04, radius: radius * 1.1, inner: 0.85, width: 0.5, dir, sweep: 0.36, core: true });
  inner.add(main.mesh, echo.mesh);

  let age = 0;
  vfx.add({
    update(dt) {
      age += dt;
      main.u.uT.value = Math.min(1, age / duration);
      echo.u.uT.value = Math.min(1, Math.max(0, (age - 0.03) / (duration * 0.9)));
      if (age < duration + 0.05) return true;
      main.dispose();
      echo.dispose();
      group.removeFromParent();
      return false;
    },
  });

  // Spark where the head finishes, flying along the sweep tangent.
  vfx.after(duration * 0.26, () => {
    group.updateMatrixWorld(true);
    const a = dir > 0 ? span / 2 : -span / 2;
    const ea = a * 0.82;
    _p.set(Math.sin(ea), 0, Math.cos(ea)).multiplyScalar(radius * 0.92);
    fx(inner.localToWorld(_p));
    _d.set(Math.cos(ea) * dir, 0, -Math.sin(ea) * dir);
    _d.transformDirection(inner.matrixWorld).add(new THREE.Vector3(0, 0.25, 0)).normalize();
    hitSpark(vfx, pal, _p.clone(), _d.clone(), { size: sparkSize });
  });
}

/** Three-hit combo: two diagonal swings and a spinning finisher. */
export function slashCombo(vfx, pal, origin, facing = 0) {
  const o = origin.clone();
  slash(vfx, pal, { origin: o, facing, tilt: -0.22, dir: 1, radius: 1.8 });
  vfx.after(0.26, () => slash(vfx, pal, { origin: o, facing, tilt: 0.26, dir: -1, radius: 1.9, height: 1.1 }));
  vfx.after(0.6, () => {
    slash(vfx, pal, { origin: o, facing, span: 5.9, radius: 2.4, width: 1.1, tilt: 0.06, dir: 1, duration: 0.42, height: 0.8, sparkSize: 1.3 });
    vfx.after(0.11, () => {
      vfx.hitstop(0.07);
      vfx.shake(0.45);
      ringFx(vfx, pal, o, { r0: 0.6, r1: 3.6, w0: 0.16, w1: 0.015, duration: 0.42 });
      ringFx(vfx, pal, o, { r0: 0.4, r1: 2.4, w0: 0.05, w1: 0.01, duration: 0.3, dashes: 18 });
      vfx.emit({
        layer: 'puff', follow: o.clone().setY(0.2), burst: 16,
        shape: { type: 'ring', radius: 0.7 },
        velocity: { mode: 'radial', flat: true, speed: [3.5, 6], up: [0.2, 0.8] },
        particle: { life: [0.45, 0.7], size: [0.5, 0.85], sizeCurve: [[0, 0.5], [0.3, 1], [1, 1.1]], color: dust(), drag: 6, alpha: fade },
      });
    });
  });
}
