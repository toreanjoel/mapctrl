// A perfect deflect, as one rule: the guard was up in the last moment before the blow arrived.
//
// The block key stops blows from `holdFrom` ticks up and holds them for as long as it is held. A blow that
// arrives inside `deflectWindow` ticks of the key going down is not just stopped — the blade turns it, and the
// body behind the blow is thrown out of its swing (combat/resolve.js asks combat/creeps.js to stagger it).
// Hold the guard up and every blow is an ordinary block; raise it as the blow comes and it is a deflect.
//
// The window is counted from the key press, not from the tick the guard starts stopping blows, so `holdFrom`
// eats into it: with holdFrom 3 and a window of 12, nine ticks are left to be perfect in. A window of 0 turns
// the deflect off and every stopped blow is a block again.

// `guardTicks` is how many ticks the block key has been held (characters/hero.js keeps it), `blocking` whether
// the guard stops blows at all on this tick.
export function isDeflect(block, guardTicks, blocking) {
  if (!blocking) return false;
  const window = Number(block?.deflectWindow ?? 0);
  if (!(window > 0)) return false;
  return Number(guardTicks ?? 0) <= window;
}
