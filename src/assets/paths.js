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

// The Vagrant's clips by role, as the Creep's already are: a system asks for a role ('idle', 'light1',
// 'stagger'), and the slot says which file in assets/vagrant/anims/ plays it (CFG.vagrant.model.clipSlots).
// Pointing a slot at another file re-skins that role with no code change, and git keeps the old files, so a
// slot can always be pointed back. The files are Mixamo's, downloaded onto this rig without the skin: a clip
// is known by its file name, lower case with the words joined by '_'.
//
// A slot whose file is not there is not a hole: the role falls back to the clip it plays today
// (HERO_CLIP_FALLBACK, which is also the list tried when a config says nothing about a role), so a missing
// file never leaves the body in a T-pose. What resolved is kept as a report the panel and the HUD read.
export const HERO_CLIP_ROLES = [
  'idle', 'walk', 'run', 'sprint', 'light1', 'light3', 'light4', 'special', 'roll',
  'stagger', 'death',
  // Going down and getting up: the two clips the body really wants — a knocked-down fall and a push back to
  // the feet. Neither exists yet, so both fall back to the react clip and the fall is tipped over by code
  // (characters/hero.js). A file in either slot takes over the moment it is there, with no code change.
  'knockdown', 'getup',
];

export const HERO_CLIP_FALLBACK = {
  idle: 'standing_idle',
  walk: 'standing_walk_forward',
  run: 'standing_run_forward',
  sprint: 'unarmed_run_forward',
  light1: 'standing_melee_attack_horizontal',
  light3: 'standing_melee_attack_downward',
  light4: 'standing_melee_attack_360_low',
  special: 'standing_melee_attack_360_high',
  roll: ['sprinting_forward_roll', 'roll'],
  stagger: 'standing_react_large_gut',
  // No death clip exists yet: the body goes down on the react clip, held (CFG.vagrant.react.deathHold).
  death: ['stand_death', 'death', 'standing_react_large_gut'],
  // Waiting on the asset session: a real knocked-down fall, and a real getting-up. Until they are in their
  // slots the react clip stands in and hero.js tips the body over itself.
  knockdown: ['knockdown', 'knocked_down', 'stand_death', 'standing_react_large_gut'],
  getup: ['getup', 'get_up', 'standing_up', 'standing_react_large_gut'],
};

// A clip file's name as the game knows it: what a role's own file is called once it is loaded.
export function clipNameFromFile(file) {
  return String(file ?? '').replace(/\.fbx$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// The live slot table: role → file name, off the config so the panel and a settings import reach it.
export function heroClipSlots() {
  return CFG.vagrant?.model?.clipSlots ?? {};
}

export function heroClipFile(role) {
  const file = heroClipSlots()[role];
  return file ? `${CFG.assets.root}/vagrant/anims/${encodeURIComponent(file)}` : null;
}

// What each role plays, given the slot table and the clip names the loaded files and the model actually
// have. Pure, so a check can resolve slots without a renderer: `names` is what the hero plays by role, and
// `report` is one line per role for the panel and the HUD (its own file, a fallback, or nothing at all).
export function resolveClipSlots(slots = {}, loaded = []) {
  const have = new Set(loaded.filter(Boolean).map((name) => String(name).toLowerCase()));
  const names = {};
  const report = [];
  for (const role of HERO_CLIP_ROLES) {
    const file = slots[role] ?? null;
    const own = file ? clipNameFromFile(file) : null;
    const fallbacks = [HERO_CLIP_FALLBACK[role]].flat().filter(Boolean);
    let clip = own && have.has(own.toLowerCase()) ? own : null;
    let fellBack = false;
    if (!clip) {
      // The role keeps the clip it plays today when its own file is not there.
      clip = fallbacks.find((name) => have.has(name.toLowerCase())) ?? null;
      fellBack = Boolean(clip);
    }
    if (clip) names[role] = clip;
    report.push({ role, file, clip, fellBack, missing: !clip });
  }
  return { names, report };
}

// The report the model publishes once it mounts, read by the panel's clip group and the HUD's line. The
// subscribers are told on the spot, so neither has to poll for it across the model's async load.
let lastClipReport = [];
const clipReportListeners = new Set();

export function setClipReport(report = []) {
  lastClipReport = report;
  for (const listener of clipReportListeners) listener(report);
}

export function clipReport() {
  return lastClipReport;
}

export function onClipReport(listener) {
  clipReportListeners.add(listener);
  if (lastClipReport.length) listener(lastClipReport);
  return () => clipReportListeners.delete(listener);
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
