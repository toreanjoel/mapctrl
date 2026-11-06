// The deck, and the clock it is drawn on.
//
// The base card is in the hand from the moment the deck is built and never leaves it: the hand is the base
// plus up to `handSize` drawn cards. From the moment the fight is joined, a card comes up every
// `drawSeconds` until the hand is full; then the clock stops and it is a decision — put a card back under the
// deck (the bottom, so it is the last one you will see again) and the clock starts over, or fight on with
// what is in your hand. Nothing here knows what a card does: cards/stats.js adds them up and game/battle.js
// applies them to the body.
//
// Time is passed in by the caller as seconds off the fixed 60 Hz tick, so the clock cannot drift with the
// frame rate. The shuffle is seeded: the same base, the same cards and the same seed are the same deck,
// which is what lets a check play one without a browser.

export const HAND_SIZE = 3;
export const DRAW_SECONDS = 30;

// The one random number generator the deck uses (the hub's own: same sequence, same seed, same deck).
export function deckRng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, seed) {
  const rng = deckRng(seed);
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// `count` cards off a pool, shuffled by `seed`: the hand a foe brings to the fight (game/enemyScale.js). It is
// the same pool the player's own deck is built from, so a card is authored once and played by both sides.
export function drawCards(pool = [], count = 0, seed = 1) {
  const size = Math.min(Math.max(0, Math.floor(Number(count) || 0)), pool.length);
  return size ? shuffled(pool, seed).slice(0, size) : [];
}

// `manual`: the clock does not draw. It charges to the wait and holds there, and the player pulls the card
// (`pull`) once it is ready; the wait starts again from the pull. Without it the clock draws on its own, as an
// enemy's deck or a check may want.
export function createDeck({ base, cards = [], seed = 1, slots = null, handSize = HAND_SIZE, drawSeconds = DRAW_SECONDS, manual = false, free = false } = {}) {
  if (!base) throw new Error('createDeck needs a base card');
  let uid = 0;
  const stamp = (card) => {
    uid += 1;
    return { ...card, uid };
  };

  // The base is not a copy from the pool any more: it is this body's floor, and it is marked so stats.js
  // leaves it out of the additions.
  const baseCard = stamp({ ...base, base: true });
  const hand = [baseCard];
  const pile = shuffled(cards, seed).map(stamp);
  // The slots are the whole hand, the body's own card included (cards/slots.js): four slots carry the body and
  // three attached cards. `handSize` is only read when no slot count is given.
  const capacity = Math.max(1, Math.floor(Number(slots ?? (1 + Math.max(0, Math.floor(Number(handSize) || 0))))));
  let active = false;
  let clock = 0;
  let drawn = 0;
  let discarded = 0;

  // Dev: `free` draws on demand with no wait and no fight to start, and the clock never draws on its own.
  const isFree = () => (typeof free === 'function' ? free() : free) === true;
  const isManual = () => (typeof manual === 'function' ? manual() : manual) === true;
  const wait = () => Math.max(0.5, Number(typeof drawSeconds === 'function' ? drawSeconds() : drawSeconds));

  function full() {
    return hand.length >= capacity;
  }

  // One card off the top of the pile into the hand. Returns it, or null when there is nothing to draw.
  function draw() {
    if (full() || !pile.length) return null;
    const card = pile.shift();
    hand.push(card);
    drawn += 1;
    return card;
  }

  // Joined: the clock starts. From here the first card is `drawSeconds` away — the base card stands alone at
  // the top of a fight, and the deck catches up on it.
  function activate() {
    if (active) return;
    active = true;
    clock = 0;
  }

  // `dt` seconds. Runs the clock only while the fight is on and there is room in the hand.
  function tick(dt) {
    if (isFree() || !active || full() || !pile.length) return null;
    clock += Math.max(0, Number(dt) || 0);
    if (isManual()) {
      clock = Math.min(clock, wait());
      return null;
    }
    let last = null;
    // A while loop, not an if: a long frame (or a harness stepping 60 ticks at once) still draws what it owes.
    while (clock >= wait() && !full() && pile.length) {
      clock -= wait();
      last = draw();
    }
    return last;
  }

  // Whether the player may draw now: the fight is on, there is room and a card, and the wait has passed.
  function ready() {
    if (isFree()) return !full() && pile.length > 0;
    return active && !full() && pile.length > 0 && clock >= wait() - 1e-6;
  }

  // The player's draw: one card off the top once the wait has passed, and the wait starts again.
  function pull() {
    if (!ready()) return null;
    clock = 0;
    return draw();
  }

  // Hand full and cards left under it: the player has to put one back before another can come up.
  function needsDiscard() {
    return active && full() && pile.length > 0;
  }

  // A card from the hand back under the deck — the bottom, so it is the last one drawn again — which also
  // starts the wait over. The base card (index 0) cannot be put back.
  function discard(index) {
    const at = Math.floor(Number(index));
    if (!Number.isFinite(at) || at <= 0 || at >= hand.length) return null;
    const [card] = hand.splice(at, 1);
    pile.push(card);
    discarded += 1;
    clock = 0;
    return card;
  }

  return {
    get base() {
      return baseCard;
    },
    hand,
    get pile() {
      return pile;
    },
    get capacity() {
      return capacity;
    },
    get active() {
      return active;
    },
    get drawn() {
      return drawn;
    },
    get discarded() {
      return discarded;
    },
    // Seconds until the next card, and the whole wait it is measured against.
    get countdown() {
      return active && !full() && pile.length ? Math.max(0, wait() - clock) : 0;
    }, get wait() {
      return wait();
    },
    get manual() {
      return isManual();
    },
    full,
    ready,
    pull,
    needsDiscard,
    draw,
    discard,
    activate,
    tick,
  };
}
