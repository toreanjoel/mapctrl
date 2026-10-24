// Owns both rooms and which one the arena shows: the kit built from assets/mapctrl_kit.glb, or the
// blockout it replaces.
//
// The blockout is on screen the moment the page runs, so the first frame is never empty; the kit room
// swaps in as soon as its file has loaded. Each room carries its own collision set and only the live
// one is handed to collide.js, so the toggle can never leave a mix of the two in force.

import { CFG } from '../config.js';
import { createRoom } from './room.js';
import { loadKit } from './kit.js';
import { createKitRoom } from './kitRoom.js';
import { placeholderCollision, setRoomCollision } from './collide.js';

export function createRooms(scene) {
  const placeholder = createRoom();
  placeholder.name = 'placeholder-room';
  scene.add(placeholder);

  const placeholderSet = placeholderCollision();
  const selectListeners = [];
  const statusListeners = [];

  let kit = null;
  let mode = CFG.room.mode === 'placeholder' ? 'placeholder' : 'kit';
  let status = 'Kit room: loading…';

  function apply() {
    const live = mode === 'kit' && kit ? kit : null;
    placeholder.visible = !live;
    if (kit) kit.group.visible = Boolean(live);
    setRoomCollision(live ? live.collision : placeholderSet);
    for (const listener of selectListeners) listener(mode, Boolean(kit));
  }

  function announce(text) {
    status = text;
    for (const listener of statusListeners) listener(status);
  }

  const rooms = {
    get mode() {
      return mode;
    },
    get ready() {
      return Boolean(kit);
    },
    get status() {
      return status;
    },
    select(next) {
      mode = next === 'placeholder' ? 'placeholder' : 'kit';
      CFG.room.mode = mode;
      apply();
      return mode;
    },
    onSelect(listener) {
      selectListeners.push(listener);
      listener(mode, Boolean(kit));
    },
    onStatus(listener) {
      statusListeners.push(listener);
      listener(status);
    },
  };

  apply();

  loadKit()
    .then(({ templates, names }) => {
      kit = createKitRoom(templates);
      scene.add(kit.group);
      apply();
      announce(`Kit room: ${names.length} pieces from ${CFG.assets.root}/${CFG.assets.kit}`);
    })
    .catch((error) => {
      mode = 'placeholder';
      CFG.room.mode = 'placeholder';
      apply();
      announce(`Kit room failed (${error.message}); placeholder shown`);
      console.warn(`kit room · ${error.message}`);
    });

  return rooms;
}
