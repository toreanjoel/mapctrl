// Fixed-pitch follow camera: looks north unless the lab's Yaw turns it, reads the Camera group every frame.
//
// It will chase a body anywhere, so the focus is held inside the ground before it is eased toward: `ring`
// is the summit's own outline (camera/clamp.js), and a body walking on past the edge leaves the camera where
// it is instead of pulling the lip up into the bottom of the screen.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { summitClamp } from './clamp.js';

export function createFollowCamera(rig, { ring = null } = {}) {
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

  // A distance change from the panel eases in rather than jumping.
  function update(dt, point, facing, offset = still) {
    const cam = CFG.camera;
    const wanted = THREE.MathUtils.clamp(cam.distance, cam.distanceMin, cam.distanceMax);
    distance += (wanted - distance) * (1 - Math.exp(-dt / 0.12));

    // The focus rides the ground the body stands on. The floor is flat at zero, so nothing moves — but a
    // body lifted by anything (a step, a future slope) takes the frame with it instead of climbing out of
    // the top of it.
    const lift = Math.max(0, Number(point.y) || 0);
    desired.set(
      point.x + Math.sin(facing) * cam.lookAhead,
      cam.focusHeight + lift,
      point.z + Math.cos(facing) * cam.lookAhead,
    );

    // Held inside the summit: past the edge the body keeps walking and the frame does not.
    const hold = cam.edgeHold ?? {};
    if (hold.enabled !== false) {
      const at = summitClamp(desired.x, desired.z, cam, ring, Number(hold.inset ?? 0.6));
      desired.x = at.x;
      desired.z = at.z;
    }

    if (!primed) {
      target.copy(desired);
      primed = true;
    } else {
      target.lerp(desired, 1 - Math.exp(-dt / Math.max(cam.lag, 1e-4)));
    }

    const pitch = THREE.MathUtils.degToRad(cam.pitch);
    const yaw = THREE.MathUtils.degToRad(cam.yaw ?? 0);
    const ground = Math.cos(pitch) * distance;
    position.set(
      target.x + Math.sin(yaw) * ground + offset.x,
      target.y + Math.sin(pitch) * distance + offset.y,
      target.z + Math.cos(yaw) * ground + offset.z,
    );

    focus.copy(target);
    rig.place(position, focus);
  }

  return { update, reset, target: focus };
}
