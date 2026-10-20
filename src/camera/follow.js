// Fixed-pitch follow camera: looks north, never rotates, reads the Camera group every frame.

import * as THREE from 'three';
import { CFG } from '../config.js';

export function createFollowCamera(rig) {
  const focus = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const still = new THREE.Vector3();
  let distance = CFG.camera.distance;
  let primed = false;

  function reset() {
    primed = false;
    distance = CFG.camera.distance;
  }

  function update(dt, point, facing, offset = still) {
    const cam = CFG.camera;
    const wanted = THREE.MathUtils.clamp(cam.distance, cam.distanceMin, cam.distanceMax);
    distance += (wanted - distance) * (1 - Math.exp(-dt / 0.12));

    desired.set(
      point.x + Math.sin(facing) * cam.lookAhead,
      cam.focusHeight,
      point.z + Math.cos(facing) * cam.lookAhead,
    );

    if (!primed) {
      target.copy(desired);
      primed = true;
    } else {
      target.lerp(desired, 1 - Math.exp(-dt / Math.max(cam.lag, 1e-4)));
    }

    const pitch = THREE.MathUtils.degToRad(cam.pitch);
    position.set(
      target.x + offset.x,
      target.y + Math.sin(pitch) * distance + offset.y,
      target.z + Math.cos(pitch) * distance + offset.z,
    );

    focus.copy(target);
    rig.place(position, focus);
  }

  return { update, reset, target: focus };
}
