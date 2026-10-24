// Boot settings: every panel change is stashed in the browser and restored before the scene is built.

import { CFG, DEFAULTS } from '../config.js';

export const STORE_KEY = 'mapctrl.presets.v1';

// Playback values that would make a reload look broken (slow motion) start at spec. `gust.max` sizes a
// shader array that is fixed when the grass module loads, before this runs, so it is never restored.
const SKIP = new Set(['time.scale', 'gust.max', 'gust.held']);

// Values whose meaning changed in a later version: a store saved before that version drops them, so the
// new default is what loads. After the first save the store carries the new version and they restore as
// normal. Version 2: the smoke lies still and is stirred instead of drifting, and the bolt is smaller.
export const SETTINGS_VERSION = 6;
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
  const store = readStore();
  const saved = store.current;
  const from = Number(store.version) || 1;
  if (saved) {
    for (const step of MIGRATIONS) {
      if (step.version > from) for (const path of step.reset) forget(saved, path);
    }
  }
  adopt(CFG, saved);
  restored = Boolean(saved);
  return restored;
}

export function wasRestored() {
  return restored;
}

// Saves CFG to the browser, delayed so a slider drag writes once.
export function stash() {
  clearTimeout(timer);
  timer = setTimeout(flush, DELAY);
}

export function flush() {
  clearTimeout(timer);
  const store = readStore();
  store.current = snapshot(CFG);
  store.version = SETTINGS_VERSION;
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

window.addEventListener('pagehide', flush);
