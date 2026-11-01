// The look a body wears: the colour its cards blend to, and the accent of the heaviest one (cards/colour.js).
//
// An effect is built once and drawn in whatever colour this hands back, so the same slash, the same smoke and
// the same aura read as fire on one body and ice on another without a second copy of the effect. Nothing here
// draws: it answers three colours and hands them out.
//
//   core  the blend — the body of a slash, an aura's ring, the dust behind a roll
//   edge  the heaviest card's own colour — trail tails, smoke edges, flame tips
//   glow  the blend pushed towards white, for the bright core of an additive streak
//
// An effect that belongs to whoever dealt it asks for that body's look (`of(other)`): a burn on a Creep is the
// striker's colour, not the Creep's, so you can read who set it alight.

import { NO_CARD_COLOUR, mixColour } from '../cards/colour.js';

// How far the glow is pushed towards white. Enough to sit above the core in an additive pass, not so far that
// every build's slash is white.
export const GLOW_SHARE = 0.4;

export function createLook({ colour = null, fallback = NO_CARD_COLOUR, glow = GLOW_SHARE, weights = null } = {}) {
  const share = Math.max(0, Math.min(1, Number(glow) || 0));

  // `colour` is a cards/colour.js build colour (a live handle reading out `hex` and `accent`), a one-off blend
  // from colourOf() (`primary` and `accent`), or a function returning either — the fight's colour is created
  // after the body that wears it, so a getter is the usual form.
  function source() {
    const found = typeof colour === 'function' ? colour() : colour;
    if (!found) return null;
    if (found.hex !== undefined || found.primary === undefined) return found;
    return { hex: found.primary, accent: found.accent };
  }

  const look = {
    get core() {
      return source()?.hex ?? fallback;
    },
    get edge() {
      return source()?.accent ?? look.core;
    },
    get glow() {
      return mixColour(look.core, '#ffffff', share);
    },
    // A body carrying nothing, for an effect with no owner to ask.
    get bare() {
      return !source()?.hex || look.core === fallback;
    },
    // Whose colour an effect takes: the dealer's, falling back to this body's own.
    of(other) {
      const found = typeof other === 'function' ? other() : other;
      if (!found) return look;
      if (found.core && found.edge) return found;
      return createLook({ colour: found, fallback, glow: share });
    },
    // The weights the blend uses, so a check can read back what the body is blending with.
    weights,
  };

  return look;
}
