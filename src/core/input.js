// One player's actions from a keyboard, mouse or gamepad, with press buffers and hold timers.

import * as THREE from 'three';
import { CFG } from '../config.js';

const ACTIONS = ['attack', 'special', 'alt', 'dash', 'block', 'jump', 'sprint'];

const SCHEMES = {
  mouse: {
    move: { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] },
    attack: ['Mouse0', 'KeyJ'],
    special: ['Mouse2', 'KeyK'],
    alt: ['KeyE', 'KeyL'],
    dash: ['Space'],
    block: ['KeyQ', 'KeyU'],
    jump: ['KeyC'],
    sprint: ['ShiftLeft', 'ShiftRight'],
    pointer: true,
  },
  keys: {
    move: { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] },
    attack: ['Numpad1'],
    special: ['Numpad2'],
    alt: ['Numpad3'],
    dash: ['Numpad0'],
    block: ['Numpad4'],
    jump: ['NumpadEnter'],
    sprint: ['ShiftRight'],
    pointer: false,
  },
  pad: {
    move: null,
    buttons: { attack: 2, special: 3, alt: 1, dash: 0, block: 4, jump: 5 },
    pointer: false,
  },
};

function deadzone(value) {
  const edge = CFG.input.deadzone;
  if (Math.abs(value) < edge) return 0;
  return (value - Math.sign(value) * edge) / (1 - edge);
}

export function createPlayerInput(devices, scheme, padIndex = 0) {
  const map = SCHEMES[scheme] ?? SCHEMES.mouse;
  const wish = new THREE.Vector2();
  const stick = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  const buffer = Object.fromEntries(ACTIONS.map((action) => [action, 0]));
  const held = Object.fromEntries(ACTIONS.map((action) => [action, false]));
  const heldTime = { attack: 0 };

  function press(action) {
    buffer[action] = CFG.input.buffer;
  }

  function readPad(pad) {
    stick.set(deadzone(pad.axes[2] ?? 0), deadzone(pad.axes[3] ?? 0));
    wish.set(deadzone(pad.axes[0] ?? 0), deadzone(pad.axes[1] ?? 0));
    if (wish.lengthSq() > 1) wish.normalize();
    for (const action of ACTIONS) {
      const index = map.buttons[action];
      if (index === undefined) continue;
      if (pad.pressed[index]) press(action);
      if (pad.buttons[index]) held[action] = true;
    }
  }

  function turnToCamera(v) {
    const yaw = THREE.MathUtils.degToRad(CFG.camera.yaw ?? 0);
    if (!yaw) return;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    v.set(v.x * c + v.y * s, -v.x * s + v.y * c);
  }

  function readKeys() {
    for (const [code, axis] of Object.entries(map.move)) {
      if (!devices.has(code)) continue;
      wish.x += axis[0];
      wish.y += axis[1];
    }
    if (wish.lengthSq() > 1) wish.normalize();

    for (const action of ACTIONS) {
      for (const code of map[action]) {
        if (devices.justPressed(code)) press(action);
        if (devices.has(code)) held[action] = true;
      }
    }

    if (map.pointer && devices.pointerActive) {
      pointer.copy(devices.pointer);
      input.pointer = pointer;
    }
  }

  const input = {
    wish,
    stick,
    pointer: null,
    held,
    heldTime,
    sprint: false,
    suspended: false,

    update(dt) {
      for (const action of ACTIONS) buffer[action] = Math.max(0, buffer[action] - dt);
      wish.set(0, 0);
      stick.set(0, 0);
      input.pointer = null;
      input.sprint = false;

      for (const action of ACTIONS) held[action] = false;

      if (input.suspended) {
        heldTime.attack = 0;
        return;
      }

      if (scheme === 'pad') {
        const pad = devices.pads[padIndex];
        if (pad) readPad(pad);
        input.sprint = held.sprint || wish.length() > CFG.input.sprintStick;
      } else {
        readKeys();
        input.sprint = held.sprint;
      }
      // Up on the keys or stick is away from the camera, whichever way it has been turned.
      turnToCamera(wish);
      turnToCamera(stick);

      heldTime.attack = held.attack ? heldTime.attack + dt : 0;
    },

    // True once per buffered press, then cleared.
    take(action) {
      if (buffer[action] <= 0) return false;
      buffer[action] = 0;
      return true;
    },
  };

  return input;
}
