// Raw devices shared by every player: keyboard, mouse and gamepads, with per-frame press edges.

import * as THREE from 'three';
import { createGamepads } from './gamepad.js';

const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export function createDevices(canvas) {
  const held = new Set();
  let pending = new Set();
  let pressed = new Set();

  const pointer = new THREE.Vector2();
  let pointerActive = true;
  const mouseHeld = { 0: false, 2: false };
  const mousePressed = { 0: false, 2: false };
  const mousePending = { 0: false, 2: false };

  const gamepads = createGamepads();
  let pads = [];

  const typing = (event) => event.target.closest?.('input, textarea, select');
  const overUi = (event) => event.target.closest?.('#panel');

  function trackPointer(event) {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
  }

  window.addEventListener('keydown', (event) => {
    if (typing(event)) return;
    if (!event.repeat) pending.add(event.code);
    held.add(event.code);
    if (PREVENT.has(event.code)) event.preventDefault();
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  const forgetInput = () => {
    held.clear();
    mouseHeld[0] = false;
    mouseHeld[2] = false;
  };
  window.addEventListener('blur', forgetInput);
  // A window out of sight gets no key-ups and no pointer-ups, so nothing may be left held while it is away.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) forgetInput();
  });

  // A button let go is not always heard about — released outside the window, or taken by the browser as a
  // drag or a context menu — so what is held is also read off the pointer itself: `buttons` is the truth on
  // every pointer event, and every one of them can end or cancel a press. Without this a guard held down
  // stayed up after the button was let go, until the button was pressed and released again.
  const MASK = { 0: 1, 2: 2 };
  const reconcile = (event) => {
    if (typeof event.buttons !== 'number') return;
    for (const button of [0, 2]) {
      if (mouseHeld[button] && !(event.buttons & MASK[button])) mouseHeld[button] = false;
    }
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    mouseHeld[event.button] = true;
    mousePending[event.button] = true;
    pointerActive = true;
    trackPointer(event);
  });

  window.addEventListener('pointerup', (event) => {
    if (event.button === 0 || event.button === 2) mouseHeld[event.button] = false;
    reconcile(event);
  });
  window.addEventListener('pointercancel', forgetInput);

  window.addEventListener('pointermove', (event) => {
    reconcile(event);
    if (overUi(event)) return;
    pointerActive = true;
    trackPointer(event);
  });

  window.addEventListener('pointerdown', (event) => {
    if (overUi(event)) return;
    trackPointer(event);
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    pointer,
    get pointerActive() {
      return pointerActive;
    },
    get pads() {
      return pads;
    },
    has(code) {
      if (code.startsWith('Mouse')) return mouseHeld[Number(code.slice(5))] === true;
      return held.has(code);
    },
    justPressed(code) {
      if (code.startsWith('Mouse')) return mousePressed[Number(code.slice(5))] === true;
      return pressed.has(code);
    },
    // Swaps this frame's key and mouse edges in and polls the pads; call once per frame before any player reads.
    update() {
      pressed = pending;
      pending = new Set();
      mousePressed[0] = mousePending[0];
      mousePressed[2] = mousePending[2];
      mousePending[0] = false;
      mousePending[2] = false;
      pads = gamepads.poll();
    },
  };
}
