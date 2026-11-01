// The Creep's swing, in time and in space: the frame of its attack clip the blow connects on, when the game
// has to land the hit to be on that frame, and the overlap it tests at that moment.
//
// The frame is not a share of the clip: it is read off the clip itself — the frame the SWINGING hand comes
// round through the body's centre line — and .nullrouter/tools/creep-swing-frame.mjs prints every pass through
// the front for whichever attack.fbx is in place. The clip carries one hand out across the front while the
// other is drawn back behind it, and the blow is the drawn-back hand coming round: `swing.hand` names it, so
// the wind-up's pass (a second earlier) is never mistaken for it. `clipSeconds` is the length of the clip it
// was measured on; a clip swapped in for a different length keeps the contact at the same point of the swing
// rather than the same second.
//
// Nothing here draws or holds state, so a check can run it without a page.

import { hitsBox } from './hitbox.js';

// Seconds into the attack clip the blow lands. `clipSeconds` is the mounted clip's own length, 0 when there
// is no clip to play (the stand-in).
export function contactSeconds(swing, clipSeconds = 0) {
  const fps = Math.max(1, Number(swing?.clipFps ?? 30));
  const at = Math.max(0, Number(swing?.contactFrame ?? 0)) / fps;
  const measured = Number(swing?.clipSeconds ?? 0);
  if (!(clipSeconds > 0) || !(measured > 0)) return at;
  // Never past the last frame: a contact beyond the clip would land no blow at all.
  return Math.min((at / measured) * clipSeconds, Math.max(0, clipSeconds - 1 / 60));
}

// The arc the swing covers at that frame: `reach` metres out of the body, `arc` degrees wide.
export function swingBox(swing, reach) {
  return { radius: Number(reach ?? 3), arc: Number(swing?.arc ?? 140) };
}

// Whether `target` is inside the swing from where `creep` stands, in the same arc and reach the hero's own
// moves are tested in (combat/hitbox.js).
export function inSwing(creep, box, target) {
  return hitsBox(creep.position, creep.facing, box, target);
}
