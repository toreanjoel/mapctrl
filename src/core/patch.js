// Deep copy and deep merge of config-shaped objects, with no imports so a bare Node check can load
// the same code the Presets panel runs: a preset load, a pasted JSON and an imported file all land
// through applyPatch, and the round-trip check exercises this file rather than a copy of it.

export function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

// Copies every leaf of patch onto target, recursing into plain objects and replacing arrays whole.
// Keys the target does not have yet are written, so an imported file can carry a value this build has
// no control for; settings.js drops those on the next reload.
export function applyPatch(target, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return target;
  for (const [key, value] of Object.entries(patch)) {
    const current = target[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && current && typeof current === 'object' && !Array.isArray(current)) {
      applyPatch(current, value);
    } else {
      target[key] = Array.isArray(value) ? cloneValue(value) : value;
    }
  }
  return target;
}

// Every leaf path under one config branch, so a caller can ask what a preset has to carry.
export function leafPaths(node, prefix = '') {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [prefix];
  return Object.entries(node).flatMap(([key, value]) => leafPaths(value, prefix ? `${prefix}.${key}` : key));
}

export function getPath(source, path) {
  return path.split('.').reduce((node, key) => node?.[key], source);
}
