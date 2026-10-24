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

  function apply() {
    const key = lights?.key;
    if (key) {
      key.intensity = (Number(CFG.lights.keyIntensity) || 0) * state.keyScale;
      key.color.set(state.keyColor);
      if (CFG.daynight.on) key.position.set(state.position[0], state.position[1], state.position[2]);
    }
    if (lights?.hemi) {
      lights.hemi.intensity = (Number(CFG.lights.hemiIntensity) || 0) * state.hemiScale;
      lights.hemi.color.set(state.hemiColor);
    }
    // The braziers are the night's light: each one keeps its place and its reach, and the clock takes its
    // brightness down to almost nothing by noon.
    for (const brazier of lights?.braziers ?? []) {
      brazier.intensity = (Number(CFG.lights.brazierIntensity) || 0) * state.brazierScale;
    }
    if (background) background.set(state.skyColor);
    CFG.daynight.factor = state.factor;
  }

  apply();

  return {
    get state() {
      return state;
    },
    update(dt) {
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
