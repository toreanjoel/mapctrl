// The camera's answer to a hit: a short directional shake along the blow and a zoom punch that eases back.
//
// The shake is not noise. It pushes the frame along the attack's direction, then swings back past where it
// was, flipping side every `period` ticks and dying away as (1 - t)², so it reads as an impact with a
// direction rather than an earthquake. A little of it goes across the blow so a straight push does not
// read as a camera move. The zoom narrows the field of view by its share at once and eases back out.
// Both are scaled by CFG.feel.screenShake, the player's accessibility slider, and switched by its toggles.

import * as THREE from 'three';
import { CFG } from '../config.js';

const PUNCH_PERIOD = 1.5;

export function createPunch() {
  const shakes = [];
  const zooms = [];
  const offset = new THREE.Vector3();

  // `amp` metres along (dirX, dirZ), for `ticks` ticks.
  function shake(dirX, dirZ, amp, ticks) {
    const feel = CFG.feel ?? {};
    const scale = Number(feel.screenShake ?? 1) * Number(CFG.combat.shakeScale ?? 1);
    if (feel.shake === false || !(amp > 0) || !(ticks > 0) || scale <= 0) return;
    const length = Math.hypot(dirX, dirZ) || 1;
    shakes.push({ x: dirX / length, z: dirZ / length, amp: amp * scale, ticks, age: 0 });
    if (shakes.length > 6) shakes.shift();
  }

  // `share` of the field of view in, easing back over `ticks`.
  function zoom(share, ticks = 12) {
    const feel = CFG.feel ?? {};
    const scale = Number(feel.zoomScale ?? 1) * Math.min(1, Number(feel.screenShake ?? 1));
    if (feel.zoom === false || !(share > 0) || scale <= 0) return;
    zooms.push({ share: share * scale, ticks, age: 0 });
    if (zooms.length > 4) zooms.shift();
  }

  // Advances by `dt` seconds and returns the frame's offset (reused) and its zoom factor.
  function update(dt) {
    const ticks = dt * 60;
    offset.set(0, 0, 0);
    for (let i = shakes.length - 1; i >= 0; i -= 1) {
      const s = shakes[i];
      s.age += ticks;
      const t = s.age / s.ticks;
      if (t >= 1) {
        shakes.splice(i, 1);
        continue;
      }
      const swing = Math.cos((Math.PI * s.age) / PUNCH_PERIOD) * (1 - t) * (1 - t) * s.amp;
      const across = Math.sin((Math.PI * s.age) / (PUNCH_PERIOD * 0.7)) * (1 - t) * (1 - t) * s.amp * 0.3;
      offset.x += s.x * swing - s.z * across;
      offset.z += s.z * swing + s.x * across;
      offset.y += swing * 0.25;
    }
    let factor = 1;
    for (let i = zooms.length - 1; i >= 0; i -= 1) {
      const z = zooms[i];
      z.age += ticks;
      const t = z.age / z.ticks;
      if (t >= 1) {
        zooms.splice(i, 1);
        continue;
      }
      factor *= 1 - z.share * (1 - t) * (1 - t);
    }
    return { offset, zoom: factor };
  }

  return {
    shake,
    zoom,
    update,
    get active() {
      return shakes.length > 0 || zooms.length > 0;
    },
  };
}
