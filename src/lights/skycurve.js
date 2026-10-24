// The sky as plain numbers: where the sun is at a given hour, and what that does to the light.
//
// No three.js here on purpose. daynight.js applies what this returns to the key light, the ambient and
// the sky; .nullrouter/tools/world-check.mjs reads the same function in node, so "midnight is darker
// than noon" is a check and not a claim.
//
// The arc is the simple one: up at 06:00, overhead at 12:00, down at 18:00, and the moon takes the same
// arc through the dark. The key light therefore never comes from below the ground, which would light the
// underside of every hill.

import { CFG } from '../config.js';

function hexToRgb(hex) {
  const value = parseInt(String(hex).slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex([r, g, b]) {
  const part = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

// A palette colour mixed with another. Colours are mixed in the display values they are written as, which
// is where they were chosen; the applier converts the result once, on its way into a material.
export function mixHex(a, b, t) {
  const from = hexToRgb(a);
  const to = hexToRgb(b);
  const k = Math.min(1, Math.max(0, t));
  return rgbToHex([0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * k));
}

function skyRamp(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function skyState(hours) {
  const day = CFG.daynight.day;
  const night = CFG.daynight.night;
  const h = ((Number(hours) || 0) % 24 + 24) % 24;

  // 06:00 is the horizon on the way up, 12:00 the top, 18:00 the horizon on the way down.
  const angle = ((h - 6) / 12) * Math.PI;
  const elevation = Math.sin(angle);
  // Full day once the sun is well up, full night once it is well down; the space between is twilight.
  const factor = skyRamp(-0.12, 0.28, elevation);
  // Warm light only while the sun is low: at the horizon the key goes orange, overhead it goes white.
  const low = Math.max(0, 1 - Math.abs(elevation) / 0.38) * factor;

  // The light's direction: east at dawn (+x), west at dusk (-x), always from above, and always from the
  // north side, so shadows keep falling towards the camera as they did before there was a clock.
  const reach = CFG.daynight.reach;
  const lift = Math.max(0.16, Math.abs(elevation));
  const position = [Math.cos(angle) * reach * 0.9, lift * reach * 1.35 + 4, -reach * 0.55];

  return {
    hours: h,
    elevation,
    factor,
    twilight: low,
    position,
    keyColor: mixHex(mixHex(night.key, day.key, factor), '#FF9A5A', low * 0.75),
    keyScale: night.keyScale + (day.keyScale - night.keyScale) * factor,
    hemiColor: mixHex(night.hemi, day.hemi, factor),
    hemiScale: night.hemiScale + (day.hemiScale - night.hemiScale) * factor,
    skyColor: mixHex(night.sky, day.sky, factor),
    // Firelight is what carries the night: by day the braziers are almost out.
    brazierScale: night.brazier + (day.brazier - night.brazier) * factor,
  };
}
