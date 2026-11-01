// The feel presets: which branches of CFG make up "the feel" of the characters, the shipped one ("Snappy",
// the code's defaults) and "Original", the game as it played before the feel pass, rebuilt inside the new
// system so the two can be swapped on one key (B) and compared. presets/feel/*.json are these, written by
// tests/feel/presets.mjs; the lab can load them back, export the current feel and reload a file edited by
// hand without a restart.

import { DEFAULTS } from '../config.js';
import { cloneValue, getPath } from '../core/patch.js';

// The branches a feel preset carries: every move, every character's movement and reaction, the input
// buffers, the hit feedback and the combat scales. Nothing of the look.
export const FEEL_PATHS = [
  'moves', 'vagrant.accelTime', 'vagrant.decelTime', 'vagrant.sprintAccelTime', 'vagrant.turnRate', 'vagrant.turnEase', 'aim.turn',
  'vagrant.strafeSpeed', 'vagrant.backSpeed', 'vagrant.sprintFacing', 'vagrant.twist', 'vagrant.roll',
  'vagrant.model.runRate', 'vagrant.model.stride', 'vagrant.model.swing', 'vagrant.model.kneeSwing', 'vagrant.model.chainBlend', 'input.bufferTicks', 'aim.faceCursor',
  'combat.chainDelay', 'combat.comboWindow', 'combat.hitstopScale', 'combat.shakeScale', 'combat.knockbackScale',
  'combat.attackMove', 'combat.playerHit', 'combat.queue', 'combat.queueDepth', 'combat.rollCancels', 'combat.openers',
  'combat.finisher', 'combat.chainOverlap', 'feel', 'ground', 'creep.react', 'creep.strikeAt',
];

// The feel branches of `source` as one patch (nested objects), ready for applyPatch.
export function feelOf(source) {
  const out = {};
  for (const path of FEEL_PATHS) {
    const value = getPath(source, path);
    if (value === undefined) continue;
    const keys = path.split('.');
    let node = out;
    for (const key of keys.slice(0, -1)) node = node[key] ??= {};
    node[keys[keys.length - 1]] = cloneValue(value);
  }
  return out;
}

export function snappyPreset() {
  return feelOf(DEFAULTS);
}

// The first pass's feel, measured in FEEL_NOTES.md: every cut 12 / 5 / 19 and played to its end, a 10-tick
// breath before the next, hitstop of 3 (light) or 6 (heavy) ticks, no shove, no shake you can see, a pink
// 2–3 tick flash, no reaction to a light cut, a 43-tick roll with no attack out of it, and the body facing
// where it runs. It is an approximation: the old hitstop froze the whole world, this one freezes the two
// bodies.
export function originalPreset() {
  const p = snappyPreset();
  const strike = (startup, active, recovery) => ({ startup, active, recovery, follow: 0 });
  const quiet = (hitstop) => ({ at: 0, hitstop, knockback: 0, reaction: 'flinch', shake: 0.01, shakeTicks: 4, zoom: 0, flash: hitstop > 3 ? 3 : 2, vibrate: 0, slowmo: [1, 0], poise: hitstop > 3 ? 100 : 0 });
  const oldAnim = { windup: 0.35, follow: 0.5, span: 0.12, hold: 0, startEase: 'linear', stepStartup: 1, stepActive: 1, recoveryEase: 'linear', stepRecovery: 1, cut: 1, blendIn: 3, blendOut: 6 };
  for (const [id, move] of Object.entries(p.moves.vagrant)) {
    const heavy = move.hit === 'heavy';
    move.frames = id === 'special' ? strike(28, 70, 17) : strike(12, 5, 19);
    const total = move.frames.startup + move.frames.active + move.frames.recovery;
    move.cancel = { combo: total, roll: move.frames.startup + move.frames.active, attack: total, onHit: false };
    move.hits = [quiet(heavy ? 6 : 3)];
    move.steer = [1, 1, 1];
    move.magnet = { range: 0, cone: 0, max: 0 };
    move.anim = id === 'special' ? { ...oldAnim, range: [0.05, 0.9], marks: [0.25, 0.85] } : { ...oldAnim };
  }
  Object.assign(p.vagrant, {
    accelTime: 0.08, decelTime: 0.08, sprintAccelTime: 0.08, turnRate: 18, turnEase: 0, strafeSpeed: 1, backSpeed: 1,
    sprintFacing: 'move',
    roll: { distance: 3.8, ticks: 43, invuln: [0, 18], attackFrom: 43, cooldown: 0.45, wishMemory: 0.2, through: false },
  });
  // The clip's own stride at the old pace.
  Object.assign(p.vagrant.model, { runRate: 1.3, swing: 1, kneeSwing: 1, chainBlend: 0 });
  p.input = { bufferTicks: { attack: 36, special: 36, dash: 9 } };
  p.aim = { faceCursor: false, turn: { rate: 0, deadzone: 0, delay: 0, accel: 0, freeAngle: 180 } };
  Object.assign(p.combat, { chainDelay: 10, queue: false, rollCancels: false, chainOverlap: 0 });
  // The spin as it was: no skip and no release.
  const spin = p.moves.vagrant.special;
  delete spin.release;
  delete spin.invuln;
  spin.move = { distance: 2.5, ease: 'out', phasing: true };
  spin.hitbox = { radius: 1.9, arc: 360 };
  spin.falloff = 0.85;
  spin.hits = [quiet(6)];
  Object.assign(p.feel, {
    vibrate: false, knockback: false, squash: false, reaction: false, zoom: false, slowmo: false,
    flashColor: '#FF5FA8', flashFade: 1,
  });
  p.creep.react = { ...p.creep.react, poise: 60 };
  return p;
}

export const FEEL_PRESETS = { Snappy: snappyPreset, Original: originalPreset };
