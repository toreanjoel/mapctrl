// Detached inspection camera: WASD to fly, Q/E down and up, drag to look, Shift to boost.

import * as THREE from 'three';
import { CFG } from '../config.js';

const FLY = {
  KeyW: [0, 0, -1],
  KeyS: [0, 0, 1],
  KeyA: [-1, 0, 0],
  KeyD: [1, 0, 0],
  KeyQ: [0, -1, 0],
  KeyE: [0, 1, 0],
};

export function createFreeFly(rig, dom) {
  const held = new Set();
  const position = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const move = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const lookAt = new THREE.Vector3();
  const euler = { yaw: 0, pitch: -0.6 };
  const state = { active: false };
  let dragging = false;

  function enter() {
    const camera = rig.active();
    const direction = camera.getWorldDirection(new THREE.Vector3());
    euler.pitch = Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1));
    euler.yaw = Math.atan2(direction.x, direction.z);
    position.copy(camera.position);
    state.active = true;
  }

  function exit() {
    state.active = false;
    held.clear();
  }

  function toggle() {
    if (state.active) exit();
    else enter();
    return state.active;
  }

  window.addEventListener('keydown', (event) => {
    if (!state.active || event.target.closest?.('input, textarea, select')) return;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  dom.addEventListener('pointerdown', (event) => {
    if (!state.active) return;
    dragging = true;
    dom.setPointerCapture(event.pointerId);
  });
  dom.addEventListener('pointerup', () => (dragging = false));
  dom.addEventListener('pointermove', (event) => {
    if (!state.active || !dragging) return;
    const sensitivity = CFG.camera.freeFly.look;
    euler.yaw -= event.movementX * sensitivity;
    euler.pitch = THREE.MathUtils.clamp(euler.pitch - event.movementY * sensitivity, -1.5, 1.5);
  });

  // Applies the fly camera when active; returns whether it took this frame.
  function update(dt) {
    if (!state.active) return false;

    const speed = CFG.camera.freeFly.speed * (held.has('ShiftLeft') ? CFG.camera.freeFly.boost : 1);
    forward.set(
      Math.sin(euler.yaw) * Math.cos(euler.pitch),
      Math.sin(euler.pitch),
      Math.cos(euler.yaw) * Math.cos(euler.pitch),
    );
    right.set(Math.cos(euler.yaw), 0, -Math.sin(euler.yaw));

    move.set(0, 0, 0);
    for (const code of held) {
      const axis = FLY[code];
      if (!axis) continue;
      move.addScaledVector(forward, -axis[2]);
      move.addScaledVector(right, axis[0]);
      move.addScaledVector(up, axis[1]);
    }
    if (move.lengthSq() > 1) move.normalize();
    position.addScaledVector(move, speed * dt);

    lookAt.copy(position).add(forward);
    rig.place(position, lookAt);
    return true;
  }

  // Puts the fly camera at a point looking along yaw/pitch (radians), entering fly mode if needed: for
  // scripted views such as the hub overview that the reference image is matched against.
  function place(at, yaw = euler.yaw, pitch = euler.pitch) {
    if (!state.active) enter();
    position.set(at.x, at.y, at.z);
    euler.yaw = yaw;
    euler.pitch = pitch;
  }

  return { state, update, toggle, exit, place, get active() { return state.active; } };
}
