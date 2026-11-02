// The fight's own hand, in the overlay's look (ui/overlayStyle.js), along the bottom of the screen as one band:
//
//   [stat column] ── rule ── [the drawn cards, then an outline per empty slot] ── rule ── [the deck]
//
// The stat column (ui/statColumn.js) is the body's own card: each stat with what the hand has done to it, and a
// click on it holds that card up. A drawn card is a trading-card frame (ui/cardFace.js): its name and a gem saying
// what it is — + an augment, − a deduct, ± both — the icon of the stat it does most to, and its mods, green for
// what it gives and red for what it costs. Clicking one opens ui/cardView.js, where it can be put back under the
// deck at any time. The deck is the same card face down, its count and wait to its left. The wait only gates:
// once it has passed the deck lights up and the player draws (a click on it, or R — game/battle.js drawCard).
//
// It is DOM, rewritten only when something it shows changes; the wait and the count are touched every frame.
// Nothing here knows what a card does; it reads game/battle.js and nothing else.

import { SUITS } from '../cards/shelf.js';
import { modRows, appliedLines, appliedSummary } from '../cards/labels.js';
import { cardFace, cardClasses } from './cardFace.js';
import { createStatColumn } from './statColumn.js';
import { createCardView } from './cardView.js';

// The rows a card is read by. A pool card is its mods, landed on the body's line as it stands ("+12 HP → 100");
// a base card is the line itself — what the body is now, with what the hand has done to it beside each stat.
// That is the whole point of the hand: a card drawn is not a number in a list, it is a change to the base.
function linesOf(card, line) {
  if (!card) return [];
  if (card.base) return appliedLines(line);
  return modRows(card.mods, line);
}

export function createCardHud({ battle, onDiscard = null, onDraw = null } = {}) {
  const root = document.createElement('div');
  root.id = 'cards';
  root.className = 'hidden';

  // The band along the bottom: stats, a rule, the hand, a rule, the deck.
  const band = document.createElement('div');
  band.className = 'band';
  const statCol = createStatColumn({ onOpen: () => openBase() });
  const ruleLeft = document.createElement('span');
  ruleLeft.className = 'rule left';
  const hand = document.createElement('div');
  hand.className = 'hand';
  const ruleRight = document.createElement('span');
  ruleRight.className = 'rule right';
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'open a card to put it back under the deck';

  const pile = document.createElement('div');
  pile.className = 'pile';
  pile.innerHTML =
    '<div class="meta">' +
    '<span class="row">DECK<span class="ov-dia"><i></i></span></span>' +
    '<span class="count"></span>' +
    '<span class="under"></span>' +
    '</div>' +
    '<div class="tcg back"><span class="fill"></span><span class="tcg-frame"></span><span class="emblem"></span><span class="call">DRAW · R</span></div>';
  const pileFill = pile.querySelector('.fill');
  const pileCount = pile.querySelector('.count');
  const pileUnder = pile.querySelector('.under');
  // The deck is drawn from by hand once the wait has passed (game/battle.js drawCard).
  pile.addEventListener('click', (event) => {
    event.stopPropagation();
    if (onDraw) onDraw();
    else battle?.drawCard?.();
  });

  // One line of what just happened: a card drawn, a card put back, a blow taken.
  const ticker = document.createElement('div');
  ticker.className = 'ticker';

  band.append(statCol.el,ruleLeft, hand, ruleRight, pile);
  root.append(band, hint, ticker);
  document.body.append(root);

  // The shrine's offer, drawn whether or not there is a deck yet: it is the one thing on screen before the
  // first card exists.
  const promptEl = document.createElement('div');
  promptEl.id = 'shrine-hint';
  promptEl.className = 'off';
  document.body.append(promptEl);

  let handKey = '';
  let lastEvent = null;

  // Reading a card holds the game (main.js), so the viewer is the HUD's to open and close.
  const view = createCardView({
    onDiscard: (index) => {
      const deck = battle?.deck;
      // Any card that is not the body's own floor can go back under the deck at any time, not only when the hand
      // is full: a card you do not want is a card you should not have to carry until the next one arrives.
      if (!deck || index <= 0 || index >= deck.hand.length) return false;
      const card = deck.hand[index];
      onDiscard ? onDiscard(index) : battle.discard(index);
      // The hand behind the viewer is redrawn on the next frame; this only says it went.
      if (card) lastEvent = null;
      return true;
    },
  });

  function openCard(card, index) {
    const deck = battle?.deck;
    const live = battle?.line ?? null;
    view.open({
      card,
      index,
      canDiscard: Boolean(deck && !card.base && index > 0),
      lines: linesOf(card, live),
      after: appliedSummary(battle?.stats),
      foot: card.base
        ? `the body's floor · ${deck ? `${deck.hand.length - 1} of ${deck.capacity - 1} slots` : ''}`.trim()
        : `drawn · ${deck ? `${deck.hand.length - 1} of ${deck.capacity - 1} slots` : ''}`.trim(),
    });
  }

  // The body's own card, held up from the stat column.
  function openBase() {
    const card = battle?.deck?.hand?.[0];
    if (card) openCard(card, 0);
  }

  function cardNode(card, index) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = cardClasses(card);
    node.dataset.suit = card.suit ?? 'ash';
    node.style.setProperty('--tint', card.hex ?? SUITS[card.suit]?.colour ?? '#8a6fa8');
    node.innerHTML = cardFace(card, { lines: linesOf(card, battle?.line ?? null) });
    node.title = `${card.name} — open the card`;
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      openCard(card, index);
    });
    return node;
  }

  function emptyNode() {
    const node = document.createElement('div');
    node.className = 'tcg empty';
    node.title = 'an empty slot — the deck fills it';
    return node;
  }

  // The hand is rebuilt only when its contents change, or when the line they add up to changes: every draw,
  // every put back, a new deck — the base card's own face moves with them, which is the point of it.
  function renderHand() {
    const deck = battle?.deck;
    if (!deck) return;
    const key = `${battle?.rev ?? 0}:${deck.hand.map((card) => card.uid).join(',')}`;
    if (key === handKey) return;
    handKey = key;
    hand.textContent = '';
    // The base card is the stat column; the hand is the drawn cards and the slots still open.
    for (const [index, card] of deck.hand.entries()) if (index > 0 && !card.base) hand.append(cardNode(card, index));
    for (let i = deck.hand.length; i < deck.capacity; i += 1) hand.append(emptyNode());
  }

  // Every frame: the clock, the deck's count, and whether the hand is asking to be cut down.
  function update() {
    const deck = battle?.deck;
    const stats = battle?.stats;
    if (!deck || !stats) {
      root.classList.add('hidden');
      document.body.classList.remove('battle');
      if (view.visible) view.close();
      return;
    }
    root.classList.remove('hidden');
    document.body.classList.add('battle');

    renderHand();
    statCol.update(battle?.line ?? null);

    const needs = deck.needsDiscard();
    hand.classList.toggle('cutting', needs);
    // Any card but the body's own can go back, so the hint is up whenever there is one to put back — not only
    // when the hand is full.
    hint.classList.toggle('on', deck.hand.length > 1);
    const held = deck.hand.filter((card) => !card.base).length;
    pileCount.innerHTML = `${deck.pile.length}<small> / ${deck.pile.length + held}</small>`;
    const wait = Number(deck.wait) || 0;
    const ready = Boolean(deck.ready?.()) && !battle.down;
    const share = ready ? 1 : deck.active && wait > 0 && !deck.full() && deck.pile.length ? 1 - deck.countdown / wait : 0;
    pileFill.style.height = `${(Math.max(0, Math.min(1, share)) * 100).toFixed(1)}%`;
    pile.classList.toggle('ready', ready);
    pileUnder.textContent = deck.needsDiscard()
      ? 'hand full'
      : !deck.pile.length
        ? 'empty'
        : ready
          ? 'ready to draw'
          : deck.active
            ? `ready in ${deck.countdown.toFixed(1)}s`
            : 'waits for the fight';
    pile.classList.toggle('waiting', deck.needsDiscard());

    const event = battle.events[battle.events.length - 1];
    if (event !== lastEvent) {
      lastEvent = event;
      ticker.textContent = event?.text ?? '';
      ticker.className = `ticker show ${event?.kind ?? ''}`;
    } else if (event && performance.now() - event.at > 2400) {
      ticker.classList.remove('show');
    }
  }

  return {
    update,
    // A line under the crosshair: 'E — the shrine', or nothing.
    prompt(text) {
      const show = Boolean(text);
      if (show && promptEl.textContent !== text) promptEl.textContent = text;
      promptEl.classList.toggle('off', !show);
    },
    root,
    view,
    get viewing() {
      return view.visible;
    },
    closeView() {
      return view.close();
    },
    // A rebuilt deck (or none) is a different hand.
    reset() {
      handKey = '';
      lastEvent = battle?.events[battle.events.length - 1] ?? null;
    },
  };
}
