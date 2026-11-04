import { groundRing } from '../meshes.js';
import { ease } from '../curves.js';
import { lin, DUST } from '../palette.js';

export const fade = [[0, 1], [0.7, 1], [1, 0]];
export const popFade = [[0, 0], [0.06, 1], [0.6, 1], [1, 0]];
let dustHex = DUST;
/** Dust/smoke color is a setting; change it at runtime with setDust('#hex'). */
export const setDust = (hex) => (dustHex = hex);
export const dust = () => lin(dustHex);

/** Expanding/contracting ground ring that erodes away. Radii and widths in meters. */
export function ringFx(vfx, pal, pos, { r0 = 0.3, r1 = 3, w0 = 0.2, w1 = 0.02, duration = 0.4, dashes = 0, spin = 0, y = 0.015, curve = ease.outCubic, erodeFrom = 0.45 } = {}) {
  const size = Math.max(r0, r1) * 2 + 1;
  const ring = groundRing(pal, size);
  ring.u.uDash.value = dashes;
  ring.mesh.position.set(pos.x, y, pos.z);
  vfx.scene.add(ring.mesh);
  vfx.tween(duration, (k) => {
    const e = curve(k);
    ring.set(r0 + (r1 - r0) * e, w0 + (w1 - w0) * e);
    ring.u.uErode.value = Math.max(0, (k - erodeFrom) / (1 - erodeFrom)) * 1.1;
    ring.u.uRot.value += spin * 0.016;
  }, () => ring.dispose());
  return ring;
}

/** The 4-point star + radial shards that sell a hit. */
export function hitSpark(vfx, pal, point, dir, { size = 1, shards = 10 } = {}) {
  vfx.emit({ layer: 'star', follow: point, burst: 1, particle: { life: 0.11, size: 1.15 * size, rotation: Math.random() * 0.6 - 0.3, color: pal.main, sizeCurve: [[0, 0.6], [0.25, 1], [1, 0.2]], alpha: fade } });
  vfx.emit({
    layer: 'shard', follow: point, burst: shards,
    velocity: { mode: 'cone', dir, angle: 0.75, speed: [6, 13].map((v) => v * size) },
    particle: { life: [0.14, 0.26], size: [0.06, 0.1].map((v) => v * size), color: [[0, pal.main], [1, pal.deep]], drag: 9, alpha: fade },
  });
  vfx.emit({
    layer: 'mote', follow: point, burst: Math.round(shards * 0.5),
    shape: { type: 'sphere', radius: 0.2 },
    velocity: { mode: 'radial', speed: [1, 3] },
    particle: { life: [0.3, 0.55], size: [0.07, 0.12], color: pal.main, drag: 4, rotVel: [-8, 8], sizeCurve: [[0, 1], [1, 0.2]], alpha: fade },
  });
}

/** Embers: glowing coals that drift and rise smoothly. Amount and size are settings. */
export const EMBER = { amount: 1, size: 1 };
export function emberParticle(pal, { life = [1.4, 2.4], size = [0.18, 0.28], rise = 0.7, flow = 0.35, drag = 0 } = {}) {
  return {
    life,
    get size() { return [size[0] * EMBER.size, size[1] * EMBER.size]; },
    sizeCurve: [[0, 0.6], [0.15, 1], [0.7, 0.85], [1, 0.3]],
    color: [[0, pal.core], [0.25, pal.main], [1, pal.deep]],
    alpha: [[0, 0], [0.1, 1], [0.65, 0.85], [1, 0]],
    flow, rise, flowFollow: 1.4, drag,
  };
}
