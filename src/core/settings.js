// Boot settings: every panel change is stashed in the browser and restored before the scene is built.

import { CFG, DEFAULTS } from '../config.js';

export const STORE_KEY = 'mapctrl.presets.v1';

// Playback values that would make a reload look broken (slow motion) start at spec.
const SKIP = new Set(['time.scale']);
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
  const saved = readStore().current;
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
