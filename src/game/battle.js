// The fight, as far as the cards are concerned: who is holding what, and when the next one comes up.
//
// It owns a deck (cards/deck.js) and the three pools (game/vitals.js), and it is what the rest of the game
// asks for "how hard does this body hit" and "how fast does it run". The deck is armed at the shrine, before
// there is a fight; the clock only starts when something turns on you — a Creep leaving its idle for the
// chase — and from that moment the hand fills, one card every `drawSeconds`.
//
// Nothing else in the game needs to know a card exists: the hero reads `attackScale()` and `paceScale()`,
// a blow that lands on the body goes through `hurt()`, and the HUD reads the hand and the pools. That
// keeps the card system out of the combat code entirely, which is what lets the VFX on an active card be
// added later without touching a move.

import { CFG } from '../config.js';
import { createDeck, HAND_SIZE, DRAW_SECONDS } from '../cards/deck.js';
import { createVitals, createStamina } from './vitals.js';
import { deriveLine, takeDamage, attackScale } from '../cards/stats.js';
import { createBuildColour } from '../cards/colour.js';
import { playerSlots } from '../cards/slots.js';

// How long a card or a drop of health is called out on screen, in seconds of real time.
const EVENT_LIFE = 2.4;

export function createBattle({ creeps, hero = null, onEvent = null } = {}) {
  const vitals = createVitals();
  // The guard's breath (game/vitals.js): its ceiling is the deck's `stam`, so a card is what makes it bigger,
  // and the hero spends it — a stopped or turned blow here, a landing one as the wind goes out.
  const stamina = createStamina();
  let deck = null;
  let base = null;
  let line = null;
  let stats = null;
  // Bumped every time the line is summed again, so the HUD can redraw the base card only when the hand has
  // actually changed what the body is.
  let rev = 0;
  let started = false;
  let wasReady = false;
  let down = false;
  const events = [];

  const cardsCfg = () => CFG.cards ?? {};
  const drawSeconds = () => Number(cardsCfg().drawSeconds ?? DRAW_SECONDS);
  // The build's colour: the attached cards blended into one, faded over ~0.4 s when a card comes on or goes back
  // (cards/colour.js). It is a readout of the build, and the VFX and particles are tinted from it.
  const colour = createBuildColour({
    fadeSeconds: Number(cardsCfg().colour?.fadeSeconds ?? 0.4),
    weights: cardsCfg().colour?.weights,
    none: cardsCfg().colour?.none,
  });

  function announce(kind, text, amount = 0) {
    const event = { kind, text, amount, at: performance.now() };
    events.push(event);
    if (events.length > 8) events.shift();
    onEvent?.(event);
    return event;
  }

  // The deck as it was built at the shrine: the base card, and the cards chosen out of the pool. Arming does
  // not start the clock — that waits for something to notice you.
  function arm({ base: chosen, cards = [], seed = Number(cardsCfg().seed ?? 1) } = {}) {
    if (!chosen) return null;
    base = chosen;
    // The hand is the body's card plus the player's slots (cards/slots.js), so a slot count in the settings is
    // what a drawn card has to fit into.
    deck = createDeck({ base: chosen, cards, seed, slots: playerSlots(cardsCfg()), drawSeconds, manual: () => cardsCfg().draw !== 'timed', free: () => cardsCfg().devFree === true });
    started = false;
    down = false;
    refresh();
    return deck;
  }

  // What the hand adds up to right now, and the pools that follow from it. Called on every draw and put back,
  // and on a rebuilt deck. A card drawn mid-fight lifts the ceiling and carries the damage with it, so
  // a bigger hand cannot be used as a heal; a deck rebuilt at the shrine fills both pools.
  function refresh(carry = false) {
    line = deriveLine(base, deck ? deck.hand : [], cardsCfg().rules);
    stats = line.total;
    // The build's colour follows what is attached right now, so attaching or putting a card back shifts the body
    // over about 0.4 s and the VFX tinted from it shift with it.
    colour.set((deck ? deck.hand : []).filter((card) => !card.base));
    vitals.set({ hp: stats.hp, armor: stats.armor }, carry);
    // The same rule for the breath: a card drawn mid-fight lifts the ceiling and carries what has been spent,
    // so a bigger tank is not a refill.
    stamina.set({ max: stats.stam }, carry);
    // Cutting a card that was holding health up can take the ceiling below what has already been spent. The
    // body is left on one point rather than dropped: putting a card back is a decision, not a killing blow.
    if (carry && !down && vitals.health <= 0) vitals.heal(1);
    rev += 1;
    return stats;
  }

  function aggroed() {
    return Boolean(creeps?.list?.some((creep) => creep.alive && (creep.state === 'chase' || creep.state === 'attack')));
  }

  function start() {
    if (!deck || started) return false;
    started = true;
    deck.activate();
    announce('start', 'the deck wakes');
    return true;
  }

  // One simulation tick. `dt` is the tick's own seconds, so the 30 s wait is 30 s whatever the frame rate.
  function tick(dt) {
    colour.tick(dt);
    if (!deck || down) return;
    // The breath comes back whether or not the hand is moving, and whether or not anything is on its way: a
    // guard that was broken is only ever got back by standing off and waiting.
    stamina.tick(dt);
    if (!started && aggroed()) start();
    if (!started) return;
    const drawn = deck.tick(dt);
    if (drawn) {
      refresh(true);
      announce('draw', drawn.name);
    }
    if (deck.manual && deck.ready() && !wasReady) announce('ready', 'a card is ready — R or click the deck');
    wasReady = deck.manual && deck.ready();
    if (deck.needsDiscard()) {
      // Said once, not every tick: the HUD reads the flag, so nothing here has to repeat itself.
      if (events[events.length - 1]?.kind !== 'full') announce('full', 'hand full');
    }
  }

  // The player draws (the deck, or R): only once the wait has passed and there is room. The clock only gates.
  function drawCard() {
    if (!deck || down) return null;
    const card = deck.pull();
    if (!card) return null;
    refresh(true);
    announce('draw', card.name);
    return card;
  }

  // A card back under the deck, and the wait starts over.
  function discard(index) {
    if (!deck) return null;
    const card = deck.discard(index);
    if (!card) return null;
    refresh(true);
    announce('discard', `${card.name} under the deck`);
    return card;
  }

  // A blow that got past the guard. `amount` is the attacker's own number, before this body's guard. A blow
  // the guard stopped (`blocked`) never reaches the pools at all: takeDamage's floor of one point is there so
  // a heavy guard cannot make a body untouchable by real blows, and a blocked blow is not a blow that landed.
  // `deflected` says it was turned (combat/deflect.js) rather than held: nothing off the pools either way. The
  // breath is the one pool such a blow does touch, and the hero spends it there (characters/hero.js), where the
  // answer to the blow is decided: a deflect costs far less of it than a hold, and an emptied pool breaks the
  // guard.
  function hurt(amount, { blocked = false, deflected = false } = {}) {
    if (!stats || down) return { absorbed: 0, lost: 0, dead: down };
    if (blocked) return { absorbed: 0, lost: 0, dead: down, blocked: true, deflected: deflected === true };
    const result = vitals.hurt(takeDamage(amount, stats));
    if (result.lost > 0) announce('hurt', `-${result.lost}`, result.lost);
    else if (result.absorbed > 0) announce('guard', `-${result.absorbed} armour`, result.absorbed);
    if (result.dead) {
      down = true;
      announce('down', 'down');
    }
    return result;
  }

  // A body that was down gets up again: a share of its health back and `down` cleared, so the hero rises where
  // it fell (characters/hero.js reads `down`). Lying there is what a death costs — the run goes on, and the
  // shrine is still what puts the deck back together. A body already on its feet is left alone.
  function revive(share = 0.5) {
    if (!down) return false;
    const part = Math.max(0.05, Math.min(1, Number(share) || 0.5));
    vitals.heal(Math.max(1, Math.round(vitals.maxHealth * part)));
    down = false;
    announce('up', 'up');
    return true;
  }

  // The whole deck put back together, for the shrine screen's next visit.
  function reset() {
    deck = null;
    base = null;
    line = null;
    stats = null;
    rev += 1;
    started = false;
    down = false;
    events.length = 0;
    stamina.set({ max: Number(CFG.vagrant.stamina?.max ?? 100) }, false);
  }

  return {
    vitals,
    stamina,
    // The build's colour (cards/colour.js): `hex` what to draw now, `target` where it is going, `accent` the
    // heaviest card's own colour. `set` is called by refresh(), `tick` from the fight's clock.
    colour,
    arm,
    drawCard,
    discard,
    hurt,
    revive,
    tick,
    start,
    reset,
    get deck() {
      return deck;
    },
    get base() {
      return base;
    },
    // The three lines (cards/stats.js): the base card's own, what the hand adds to it, and the total the fight
    // reads. The base card in the hand is printed from this, which is what makes a drawn card visibly land on it.
    get line() {
      return line;
    },
    get stats() {
      return stats;
    },
    get rev() {
      return rev;
    },
    get armed() {
      return Boolean(deck);
    },
    get started() {
      return started;
    },
    get down() {
      return down;
    },
    get events() {
      return events;
    },
    // Read by the hero every tick, so a card drawn mid-fight is felt on the next one.
    attackScale: () => (stats ? attackScale(stats) : 1),
    paceScale: () => (stats ? stats.speed : 1),
  };
}
