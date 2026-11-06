// The clock, applied: a day and a night running over the room and the field.
//
// It reads the sky as numbers (skycurve.js) and puts them where the lights actually are — so the key
// light swings from east to west, its colour goes from moonlight to warm sun to dusk orange, the ambient
// follows, the sky behind everything turns from near-black to daylight, and the braziers go out by day.
//
// It is applied AFTER lights.sync(), which reads the panel's values every frame: this multiplies what the
// sliders set instead of overwriting them, so key intensity stays the slider's number and the clock is a
// factor on top of it. With the cycle off, the direction stays where the key-direction sliders put it and
// only the colour, strength and sky follow the hour.
//
// `CFG.daynight.factor` is written every frame — 0 at night, 1 in full day. The portal's surface reads it,
// because a ShaderMaterial has no light to be lit by.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { skyState } from './skycurve.js';

export function createDayNight({ lights, scene }) {
  let hours = Number(CFG.daynight.hours) || 0;
  const background = scene?.background instanceof THREE.Color ? scene.background : null;
  let state = skyState(hours);
  // A mood laid over the hour for a few seconds (a special's aftermath): the key, the ambient and the sky lean
  // toward a colour and dim by `dim`, fading in over `attack`, holding, and fading back out over `release`.
  // `env` is how far in it is right now, 0..1.
  let mood = null;
  const _mc = new THREE.Color();
  function moodEnv() {
    if (!mood) return 0;
    const { t, attack, hold, release } = mood;
    if (t < attack) return t / attack;
    if (t < attack + hold) return 1;
    return Math.max(0, 1 - (t - attack - hold) / release);
  }

  function apply() {
    const e = moodEnv(), m = mood;
    const key = lights?.key;
    if (key) {
      key.intensity = (Number(CFG.lights.keyIntensity) || 0) * state.keyScale * (1 - (m?.dim ?? 0) * e);
      key.color.set(state.keyColor);
      if (e > 0) key.color.lerp(_mc.set(m.color), m.amount * e);
      if (CFG.daynight.on) key.position.set(state.position[0], state.position[1], state.position[2]);
    }
    if (lights?.hemi) {
      lights.hemi.intensity = (Number(CFG.lights.hemiIntensity) || 0) * state.hemiScale * (1 - (m?.dim ?? 0) * 0.6 * e);
      lights.hemi.color.set(state.hemiColor);
      if (e > 0) lights.hemi.color.lerp(_mc.set(m.color), m.amount * e);
    }
    // The braziers are the night's light: each one keeps its place and its reach, and the clock takes its
    // brightness down to almost nothing by noon.
    for (const brazier of lights?.braziers ?? []) {
      brazier.intensity = (Number(CFG.lights.brazierIntensity) || 0) * state.brazierScale;
    }
    if (background) {
      background.set(state.skyColor);
      if (e > 0) background.lerp(_mc.set(m.color).multiplyScalar(0.35), m.amount * 0.8 * e);
    }
    CFG.daynight.factor = state.factor;
  }

  apply();

  return {
    get state() {
      return state;
    },
    /** Lean the sky toward `color` for `hold` seconds: { amount 0..1, dim 0..1, attack, release }. */
    mood(color, hold, { amount = 0.45, dim = 0.2, attack = 0.6, release = 1.4 } = {}) {
      mood = { color, hold: Math.max(0, hold), amount, dim, attack, release, t: 0 };
    },
    update(dt) {
      if (mood) {
        mood.t += dt;
        if (mood.t > mood.attack + mood.hold + mood.release) mood = null;
      }
      if (CFG.daynight.on) {
        hours = (hours + dt * (Number(CFG.daynight.speed) || 0)) % 24;
        // Written back so the panel's hour slider shows the clock rather than drifting from it.
        CFG.daynight.hours = hours;
      } else {
        hours = Number(CFG.daynight.hours) || 0;
      }
      state = skyState(hours);
      apply();
    },
  };
}
