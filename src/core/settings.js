// Boot settings: every panel change is stashed in the browser and restored before the scene is built.

import { CFG, DEFAULTS } from '../config.js';

export const STORE_KEY = 'mapctrl.presets.v1';

// Playback values that would make a reload look broken (slow motion) start at spec. `gust.max` sizes a
// shader array that is fixed when the grass module loads, before this runs, so it is never restored.
// The model's clip slots, which clip each role plays and the portal's measured shape are the code's, not
// tuning: they change with the files, so a save never carries an old copy over a new model.
const SKIP = new Set([
  'time.scale', 'gust.max', 'gust.held', 'vagrant.model.clipSlots',
  'portal.model', 'portal.frameModel', 'portal.scale',
]);

// Values whose meaning changed in a later version: a store saved before that version drops them, so the
// new default is what loads. After the first save the store carries the new version and they restore as
// normal. Version 2: the smoke lies still and is stirred instead of drifting, and the bolt is smaller.
export const SETTINGS_VERSION = 29;
const MIGRATIONS = [
  {
    version: 2,
    reset: ['smoke.drift', 'smoke.height', 'bolt.size', 'bolt.speed', 'bolt.life', 'bolt.radius'],
  },
  // The dash became a roll, and the smoke now stays cleared far longer.
  { version: 3, reset: ['vagrant.dash', 'smoke.stir.refill'] },
  // The gun's bullets became visible pulses: shots a second became an interval between them, and a round's
  // radius and life became a size, a hit radius and a range.
  { version: 4, reset: ['gun.rate', 'gun.radius', 'gun.life', 'gun.tracer', 'gun.speed', 'gun.mag', 'gun.damage'] },
  // The smoke became a volume that moves as a fluid: the layer's height and thickness mean a different
  // thing now, the old blur-only stirring no longer exists, and two of its numbers have changed job.
  {
    version: 5,
    reset: ['smoke.height', 'smoke.density', 'smoke.scale', 'smoke.steps', 'smoke.stir.settle', 'smoke.stir.refill', 'smoke.stir.blur'],
  },
  // The gun lost its magazine and reload: the interval is now the only thing between shots.
  { version: 6, reset: ['gun.mag', 'gun.reload'] },
  // The hub was laid out again on the reference image: the portal moved to the back rim, the braziers and
  // pillars moved with it, the round court became a forecourt, and the overlook and the tower came out.
  {
    version: 7,
    reset: [
      'portal.z', 'room.braziers', 'room.pillars', 'post.shafts.brazierPosition', 'post.shafts.brazierAim',
      'hub.shrine', 'hub.overlook', 'hub.landmark', 'hub.ruins', 'hub.trees.count',
    ],
  },
  // The portal turned blue, and the flowers and the path's stones were resized, to the same reference.
  {
    version: 8,
    reset: ['colors.portal.water', 'colors.portal.light', 'hub.flowers.size', 'hub.flowers.count', 'hub.path.stone', 'hub.path.gap'],
  },
  // The shipped look became the hub reference's dusk. The look as it was tuned is kept as a named preset
  // first, so it can be loaded back from the panel.
  {
    version: 9,
    keep: 'My look before Shrine Dusk',
    reset: ['colors.portal', 'portal.brightness', 'hub.flowers', 'hub.bushes.count', 'hub.bushes.size', 'hub.rocks', 'hub.ruins', 'hub.markers', 'hub.distance', 'hub.colors.fog', 'hub.trees.colors', 'hub.colors.turf', 'hub.colors.turfWarm', 'hub.path', 'hub.shrine', 'lights', 'post', 'room.fogColor', 'room.fogDensity', 'daynight', 'smoke.density', 'grass.root', 'grass.mid', 'grass.tip', 'grass.accent', 'grass.accentRatio', 'toon', 'outline'],
  },
  // The boulders and the statue were made the reference's size, and the tree crowns as dense as its.
  { version: 10, reset: ['hub.rocks.size', 'hub.rocks.sink', 'hub.statue.scale', 'hub.trees.spread', 'hub.trees.clump', 'hub.trees.leaves', 'room.fogDensity', 'hub.ground.lip', 'hub.ground.lipStart'] },
  // The Vagrant put the gun down for a blade: the moves are the light chain, the heavy lunge and the spin.
  // Only the moves are reset — a saved gun, bolt or charge has no key left in CFG, so adopt() drops it
  // anyway, and the combat feel the panel tuned is kept.
  { version: 11, reset: ['moves'] },
  // The Vagrant became the rigged model: taller, paced to its clips, and facing where it runs (an attack
  // still turns to the click).
  { version: 12, reset: ['vagrant.height', 'vagrant.radius', 'vagrant.walkSpeed', 'vagrant.runSpeed', 'vagrant.turnRate', 'aim.faceCursor'] },
  // The combo grew a fourth cut and the kick; the model's clips got rates, a narrower stride and footsteps.
  { version: 13, reset: ['vagrant.model', 'moves.vagrant.light3', 'moves.vagrant.light4', 'moves.vagrant.kick', 'vagrant.roll'] },
  // A breath between cuts, and the cuts themselves a little slower.
  { version: 14, reset: ['combat.chainDelay', 'vagrant.model.attackRate'] },
  // The feel pass: frame data, hit events, cancels and retimes per move, a fixed tick, mouse facing, the
  // directional roll and per-body hitstop. Every timing a save carries meant something else before it.
  {
    version: 15,
    reset: [
      'moves', 'combat.chainDelay', 'combat.playerHit', 'input', 'aim.faceCursor', 'vagrant.roll', 'vagrant.turnRate',
      'vagrant.accelTime', 'vagrant.decelTime', 'creep.react', 'feel',
    ],
  },
  // The kick became a straight front push on one body, not an arc.
  { version: 16, reset: ['moves.vagrant.kick'] },
  // The sword trail is the swipe now (the flat streak is off for sword cuts), held a little longer.
  { version: 17, reset: ['vfx.bladeTrail.life', 'vfx.bladeTrail.follow'] },
  // The lunge ships switched off, with the kick.
  { version: 18, reset: ['combat.allow.heavy', 'combat.allow.kick'] },
  // The backhand, the kick and the lunge are gone: the combo is three cuts, each flowing out of the last.
  { version: 19, reset: ['moves.vagrant.light1', 'combat.openers', 'combat.allow', 'input.bufferTicks', 'vfx.bladeTrail.skip'] },
  // The body no longer snaps to the cursor: it turns to it, after a delay and inside a cone it needs its
  // feet to leave. `vagrant.aimTurn` is gone (adopt() drops it) and `aim.turn` holds the whole turn.
  { version: 20, reset: ['aim.turn'] },
  // The guard's hand came down from the chin to the chest: a save that carries the old clip time would hold
  // it up, so the pose is the code's again.
  { version: 21, reset: ['vagrant.model.guard.from', 'vagrant.model.guard.at'] },
  // The feet turn gradually now: a run's 45° is a swing over a few frames. A save that carries the old top
  // speed would still snap it round, so both numbers are the code's again.
  { version: 22, reset: ['vagrant.turnRate', 'vagrant.turnEase'] },
  // The Creep's swing lands on a frame of its clip rather than a share of the clip's length: the share is
  // gone (adopt() drops it) and the swing is the code's own.
  { version: 23, reset: ['creep.swing'] },
  // The blow left the wind-up's pass for the swinging hand's pass through the front (frame 20 -> 39), so a
  // store saved with the old frame drops the swing and takes the code's.
  { version: 24, reset: ['creep.swing'] },
  // A blow that lands now takes a third of the breath and holds the refill, and the body shows the blow (the
  // react block). Both are the code's own from here, so a store saved with the old price and no react drops
  // them and takes the code's.
  { version: 25, reset: ['vagrant.stamina', 'vagrant.react'] },
  // A spot now says what stands on it (a type from CFG.enemies and a level) and the body's worth moved out of
  // the creep block into the enemy line, so a store saved with bare spots takes the code's own again.
  { version: 26, reset: ['creep.spots'] },
  // The guard could never actually run out: the breath came back faster than the Creep swung, so holding block
  // was free. The refill now waits longer than one swing, a block costs a fifth of the pool, and the Creep
  // swings twice as often. A store saved with the old numbers drops them and takes the code's.
  { version: 27, reset: ['vagrant.stamina', 'creep.cooldown'] },
  // The balance pass after it: the wait before the refill comes down to 2 s and the refill slows to 14/s (the
  // bar trickles back instead of pausing for four seconds and then rushing), a landing blow holds it a little
  // shorter, and the roll is paid for out of the same pool (`rollCost`). A store saved with the 27 numbers
  // drops them and takes the code's.
  { version: 28, reset: ['vagrant.stamina'] },
  // The card set is the twenty-card pool on one body, with a colour per card, three kinds instead of four suits
  // and no classes. A store saved with the old four bodies and thirty cards drops the whole set and takes the
  // code's, so a reload cannot play yesterday's cards against today's colours.
  { version: 29, reset: ['cards.suits', 'cards.bases', 'cards.pool', 'cards.start'] },
];

function forget(saved, path) {
  const keys = path.split('.');
  let node = saved;
  for (const key of keys.slice(0, -1)) {
    node = node?.[key];
    if (!node || typeof node !== 'object') return;
  }
  delete node[keys[keys.length - 1]];
}
const DELAY = 300;

let timer = 0;
let restored = false;
// The named config this run started from and the exact data it carried. The browser's store is layered on top
// of the file only while the file has not changed since that store was saved: a panel drag then survives a
// refresh, and a hand-edited file still wins over whatever was dragged before it was edited.
let named = null;

// `?defaults` in the page's address loads the code's own values and leaves the browser's store alone — read
// nothing, write nothing — so a look can be checked against the spec without touching anyone's tuning.
const DEFAULTS_ONLY = typeof location !== 'undefined' && new URLSearchParams(location.search).has('defaults');

function snapshot(value) {
  return JSON.parse(JSON.stringify(value));
}

function readStore() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// Copies saved values onto live config, keeping only keys the spec still defines and matching their types.
function adopt(target, saved, prefix = '') {
  if (!saved || typeof saved !== 'object') return;
  for (const [key, value] of Object.entries(saved)) {
    if (!(key in target)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (SKIP.has(path)) continue;
    const current = target[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && current && typeof current === 'object' && !Array.isArray(current)) {
      adopt(current, value, path);
    } else if (value !== null && typeof value === typeof current) {
      target[key] = value;
    }
  }
}

// Puts the last stashed settings in CFG; call before anything reads config.
export function restore() {
  // No file this time, so nothing for the store to be layered on.
  named = null;
  if (DEFAULTS_ONLY) return false;
  const store = readStore();
  const saved = store.current;
  const from = Number(store.version) || 1;
  if (saved) {
    for (const step of MIGRATIONS) {
      if (step.version <= from) continue;
      if (step.keep) {
        store.named = store.named ?? {};
        if (!store.named[step.keep]) store.named[step.keep] = snapshot(saved);
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(store));
        } catch {
          // Storage blocked: the old look is only lost if it could not have been kept anyway.
        }
      }
      for (const path of step.reset) forget(saved, path);
    }
  }
  adopt(CFG, saved);
  restored = Boolean(saved);
  return restored;
}

export function wasRestored() {
  return restored;
}

// The paths a named config actually changed, so the boot can say what it started from.
function changed(before, after, prefix = '', into = []) {
  for (const [key, value] of Object.entries(after)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const was = before?.[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) changed(was, value, path, into);
    else if ((Array.isArray(value) || Array.isArray(was))
      ? JSON.stringify(was) !== JSON.stringify(value)
      : was !== value) into.push(path);
  }
  return into;
}

// A named config file (`?config=<file>`) is applied the way the store is — only keys the spec still
// defines, matched types, never a value the code owns — and before the scene is built, so it is the run's
// start. Returns what it set and which top-level keys it carried that CFG has no place for.
export function applyNamed(data, name = null) {
  const before = snapshot(CFG);
  adopt(CFG, data);
  named = name ? { name, base: snapshot(data) } : null;
  const unknown = Object.keys(data).filter((key) => !(key in CFG));
  return { applied: changed(before, CFG), unknown };
}

// The same object with its keys in one order, so two copies of one settings file compare equal however
// their editors ordered them.
function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = sorted(value[key]);
  return out;
}

const sameJson = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// The values a panel drag left behind, when this run started from the same file and that file has not been
// edited since. Layered on the file after applyNamed, so the run starts from what was dragged last time.
export function layerStore() {
  if (DEFAULTS_ONLY || !named) return false;
  const store = readStore();
  if (store.from !== named.name) return false;
  if (!store.current || !store.base || !sameJson(store.base, named.base)) return false;
  adopt(CFG, store.current);
  restored = true;
  return true;
}

// Saves CFG to the browser, delayed so a slider drag writes once.
export function stash() {
  clearTimeout(timer);
  timer = setTimeout(flush, DELAY);
}

export function flush() {
  clearTimeout(timer);
  if (DEFAULTS_ONLY) return;
  const store = readStore();
  store.current = snapshot(CFG);
  store.version = SETTINGS_VERSION;
  // What the store was dragged on top of, so the next boot can tell a file that was edited since from one
  // that was not.
  if (named) {
    store.from = named.name;
    store.base = named.base;
  } else {
    delete store.from;
    delete store.base;
  }
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Storage blocked: tuning survives only this session.
  }
}

// Returns every value to the spec defaults; named presets and slots stay.
export function resetDefaults() {
  adopt(CFG, DEFAULTS);
  CFG.time.scale = DEFAULTS.time.scale;
  flush();
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
