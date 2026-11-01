// Slots: how many cards a body can carry, and which ones its tier is allowed to take.
//
// The player's slots are the hand (cards/deck.js) — a card attaches as it is drawn, and when they are all full a
// card has to be put back before another can come up. A foe's slots come from its type's tier, and the tier is
// what stops enemies scaling: a basic creep never gets a card, a card creep carries one or two, an elite two or
// three, and a boss plays by the player's rules.
//
// Some cards are held back from the small tiers, because on a basic creep they read as unfair rather than as a
// build: Riposte needs a dodge to work, Second Wind, Thorns and Umbra feel like cheating on a body you kill in
// three cuts, and Last Stand doubles as a boss's final-phase enrage. The list is data (CFG.cards.limits).

export const TIERS = {
  basic: { slots: 0, draws: false },
  card: { slots: 2, draws: true },
  elite: { slots: 3, draws: true, startsWith: 1 },
  boss: { slots: 6, draws: true },
};

// A tier as the game reads it: unknown tiers are basic, and `slots` on the type wins over the tier's own.
export function tierOf(type) {
  const name = String(type?.tier ?? '').toLowerCase();
  const base = TIERS[name] ?? TIERS.basic;
  const slots = Math.max(0, Math.floor(Number(type?.slots ?? base.slots) || 0));
  return { name: TIERS[name] ? name : 'basic', slots, draws: slots > 0 && (base.draws !== false), startsWith: Math.max(0, Math.floor(Number(base.startsWith ?? 0))) };
}

// May this tier carry this card? No limits entry at all means any tier may.
export function mayCarry(card, tier, limits = {}) {
  const allowed = limits?.[card?.id];
  if (!Array.isArray(allowed) || !allowed.length) return true;
  return allowed.includes(tier);
}

// The cards off a pool a tier may draw from, in shelf order.
export function allowedFor(tier, pool = [], limits = {}) {
  return pool.filter((card) => mayCarry(card, tier, limits));
}

// The player's slots: how many cards the hand holds. Read from the settings each time, so a dragged number is
// felt on the next hand.
export function playerSlots(cardsCfg) {
  const slots = Math.floor(Number(cardsCfg?.slots ?? (Number(cardsCfg?.handSize ?? 3) + 1)));
  return Math.max(1, Math.min(12, slots));
}
