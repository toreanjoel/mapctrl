// Model URLs for the spec's assets/<character>/ layout, resolved from the served project root.

import { CFG } from '../config.js';

export function characterModel(name) {
  return `${CFG.assets.root}/${name}/${name}${CFG.assets.ext}`;
}

// The environment kit GLB, fetched from the served project root alongside the character files.
export function kitModel() {
  return `${CFG.assets.root}/${CFG.assets.kit}`;
}

// The Creep's clips: one file per role, named by the role, in assets/creep/anims/. The model itself comes
// from characterModel('creep'). What each file has to be is written down in assets/creep/manifest.json and
// checked by .nullrouter/tools/creep-assets-check.py.
export const CREEP_CLIP_ROLES = ['idle', 'walk', 'attack', 'hit', 'death'];

export function creepClip(role) {
  return `${CFG.assets.root}/creep/anims/${role}.fbx`;
}

export function weaponModel(name, weapon) {
  return `${CFG.assets.root}/${name}/${weapon}${CFG.assets.ext}`;
}

export function characterWeapons(name) {
  return (CFG.assets.weapons[name] ?? []).map((weapon) => weaponModel(name, weapon));
}

// Reports which GLBs exist yet, so the panel can say placeholder or loaded.
export async function probeModels() {
  const results = await Promise.all(
    CFG.assets.characters.map(async (name) => {
      const url = characterModel(name);
      try {
        const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
        return { name, url, found: response.ok };
      } catch {
        return { name, url, found: false, blocked: true };
      }
    }),
  );
  return results;
}
