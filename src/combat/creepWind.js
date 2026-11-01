// The wind a Creep puts through the grass.
//
// Two things the field has to answer that the Creep's body knows nothing about: the patch of grass it holds
// down, and the wind its swing throws. The patch used to end the moment a Creep's health did — the blades
// stood straight again while the body was still going over and lying there, which read as the field not
// seeing it. Now the press follows the body all the way down: wider and softer as it goes over, dimming as
// it sinks under the blades, and gone only when the body is.
//
// The wind of a swing comes in two beats, both read off the clip so they stay on the pose: the wind-up, when
// the arm comes round and the body "sings", and the blow, on the swing's contact frame (combat/swing.js). A
// gust is a wedge — `dir` is the way the body faces and `arc` how wide the sweep opens — so the blades in
// front of it move and the ones behind its heels are left standing.
//
// Plain numbers, no three.js: combat/creeps.js calls these each tick, main.js owns the grass they are handed
// to, and .nullrouter/tools/grass-check.mjs asks the same questions in node.

import { contactSeconds } from './swing.js';

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

// The patch of grass a body holds down, as { radius, strength }.
//
// Standing — any state but going down — it is the body's own radius and push. Going over and lying there
// (`state` death or dead, `down` 0 to 1 how far into the fall it is) the press spreads to `lyingRadius` and
// eases to `lyingPush`: a body on the ground covers more of the field and presses it less hard than one
// standing on it. Sinking (`sunk` 0 to 1) takes the press away in step with the body going under, so the
// blades lift back up as it goes, and nothing is left pressing a body that is not there.
export function pressOf({ state = 'idle', down = 0, sunk = 0 } = {}, body = {}) {
  const radius = Math.max(0.1, Number(body.radius ?? 2));
  const push = Math.max(0, Number(body.push ?? 1.5));
  if (state !== 'death' && state !== 'dead') return { radius, strength: push };
  const lying = clamp01(down);
  const wide = Math.max(radius, Number(body.lyingRadius ?? radius * 1.4));
  const soft = Math.max(0, Number(body.lyingPush ?? push * 0.6));
  return {
    radius: radius + (wide - radius) * lying,
    strength: (push + (soft - push) * lying) * (1 - clamp01(sunk)),
  };
}

// How far into the fall a body is, 0 standing and 1 down: read from the state it is in and the seconds the
// death has left of the seconds it started with. A body that never had a death clock (`seconds` 0) is
// already down the frame it dies.
export function downShare({ state = 'idle', timer = 0, seconds = 0 } = {}) {
  if (state === 'dead') return 1;
  if (state !== 'death') return 0;
  const total = Number(seconds) || 0;
  if (!(total > 0)) return 1;
  return clamp01(1 - Math.max(0, Number(timer) || 0) / total);
}

// The two gusts of a swing, in the order they happen: { beat, at, radius, strength, arc }, `at` in seconds
// into the attack clip. Both are placed by the clip's own frame and scaled to the clip that is mounted, so a
// longer or shorter attack.fbx keeps the wind on the arm (combat/swing.js does the same for the blow).
//
// The wind-up is the loud half a second before anything lands, so it is the wider, softer one and the blow
// is the burst; a missing `sing` block leaves a swing with no wind rather than an error.
export function swingWind(swing = {}, sing = {}, duration = 0) {
  const windUp = sing.windUp;
  const blow = sing.blow;
  if (!windUp && !blow) return [];
  const fps = Math.max(1, Number(swing.clipFps ?? 30));
  const measured = Number(swing.clipSeconds ?? 0);
  const length = Number(duration) || 0;
  const scaled = (seconds) => (length > 0 && measured > 0 ? Math.min((seconds / measured) * length, length) : seconds);
  const beats = [];
  if (windUp) {
    beats.push({
      beat: 'windUp',
      at: scaled(Math.max(0, Number(sing.frame ?? 0)) / fps),
      radius: Math.max(0.2, Number(windUp.radius ?? 2.6)),
      strength: Math.max(0, Number(windUp.strength ?? 0.9)),
      arc: Math.min(360, Math.max(1, Number(windUp.arc ?? 200))),
    });
  }
  if (blow) {
    beats.push({
      beat: 'blow',
      at: contactSeconds(swing, length),
      radius: Math.max(0.2, Number(blow.radius ?? 3.2)),
      strength: Math.max(0, Number(blow.strength ?? 1.7)),
      arc: Math.min(360, Math.max(1, Number(blow.arc ?? 160))),
    });
  }
  // The wind-up first even if the two are set to land on the same second: the arm comes round before it hits.
  return beats.sort((a, b) => a.at - b.at);
}

// A body going down throws one round gust — every blade round it gives at once, as turf does under a weight.
// Null when the fall is set to no wind, so the caller can call it unconditionally.
export function fallWind(fall = {}) {
  if (!fall || fall.radius === 0 || fall.strength === 0) return null;
  return {
    beat: 'fall',
    at: 0,
    radius: Math.max(0.2, Number(fall.radius ?? 2.4)),
    strength: Math.max(0, Number(fall.strength ?? 0.9)),
    arc: 360,
  };
}
