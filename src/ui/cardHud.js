// The fight's own hand: the cards held along the bottom left, the deck face down at the bottom right.
//
// The hand is the base card plus whatever has been drawn, laid out as cards rather than as a list: each one is
// card-shaped, half off the bottom of the screen so it costs nothing until it is wanted, and it lifts whole on
// hover. Clicking one opens ui/cardView.js — the card, big, in the middle, with the game held — which is where
// a card is read and where a full hand is cut down (the put-back is a decision, so it is offered once, in the
// middle of the screen, not as a click on a card in a row).
//
// The deck sits as far into the bottom right as it can: a stack of backs, the count on it, and the wait to the
// next card above it. The two pools are not here: they float over the body that owns them (ui/nameplates.js).
//
// It is DOM, rewritten only when something it shows changes — the clock's line and the deck's count are the
// only things touched every frame. Nothing here knows what a card does; it reads game/battle.js and nothing
// else.

import { SUITS } from '../cards/shelf.js';
import { modRows, appliedLines, appliedSummary } from '../cards/labels.js';
import { createCardView } from './cardView.js';

// The rows a card is read by. A pool card is its mods, landed on the body's line as it stands ("+12 HP → 100");
// a base card is the line itself — what the body is now, with what the hand has done to it beside each stat.
// That is the whole point of the hand: a card drawn is not a number in a list, it is a change to the base.
function linesOf(card, line) {
  if (!card) return [];
  if (card.base) return appliedLines(line);
  return modRows(card.mods, line);
}

// A card's rows as the little signed chips on its face. A base card's chip is the stat as the body has it now
// with the hand's own change after it; a drawn card's is its own mod with where that leaves the body.
function chipsOf(rows) {
  return rows
    .map((m) => {
      if (m.delta != null) {
        return `<i class="up">${m.name} ${m.shown}<em class="${m.delta >= 0 ? 'up' : 'down'}">${m.delta > 0 ? '+' : ''}${m.delta}</em></i>`;
      }
      if (m.after) return `<i class="${m.good ? 'up' : 'down'}">${m.name} ${m.shown}<em>→${m.after}</em></i>`;
      return `<i class="${m.good ? 'up' : 'down'}">${m.name} ${m.shown}</i>`;
    })
    .join('');
}

export function createCardHud({ battle, onDiscard = null } = {}) {
  const root = document.createElement('div');
  root.id = 'cards';
  root.className = 'hidden';

  // The hand, along the bottom left.
  const hand = document.createElement('div');
  hand.className = 'hand';
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'hand full — open a card and put it under the deck';

  // The deck, into the bottom right corner.
  const pile = document.createElement('div');
  pile.className = 'pile';
  pile.innerHTML =
    '<div class="under"></div>' +
    '<div class="back"><span class="pip"></span></div>';
  const pileUnder = pile.querySelector('.under');
  const backPip = pile.querySelector('.pip');

  // One line of what just happened: a card drawn, a card put back, a blow taken.
  const ticker = document.createElement('div');
  ticker.className = 'ticker';

  root.append(hand, hint, pile, ticker);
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

  function cardNode(card, index, line) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = card.base ? 'card base' : 'card';
    node.dataset.suit = card.suit ?? 'ash';
    node.style.setProperty('--tint', card.hex ?? SUITS[card.suit]?.colour ?? '#8a6fa8');
    node.innerHTML =
      '<span class="cn">' +
      `${card.name}</span>` +
      `<span class="cs">${SUITS[card.suit]?.name ?? ''}${card.base ? ' · base' : ''}</span>` +
      `<span class="cm">${chipsOf(linesOf(card, line))}</span>` +
      `<span class="ct">${card.text ?? ''}</span>` +
      '<span class="frame"></span>';
    node.title = card.base ? 'the body as it stands — open the card' : 'open the card';
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      const deck = battle?.deck;
      const live = battle?.line ?? null;
      view.open({
        card,
        index,
        canDiscard: Boolean(deck && !card.base && index > 0),
        lines: linesOf(card, live),
        after: appliedSummary(battle?.stats),
        foot: card.base
          ? `the body's floor · ${deck ? `${deck.hand.length} of ${deck.capacity} in hand` : ''}`.trim()
          : `drawn · ${deck ? `${deck.hand.length} of ${deck.capacity} in hand` : ''}`.trim(),
      });
    });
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
    const line = battle?.line ?? null;
    for (const [index, card] of deck.hand.entries()) hand.append(cardNode(card, index, line));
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

    const needs = deck.needsDiscard();
    hand.classList.toggle('cutting', needs);
    // Any card but the body's own can go back, so the hint is up whenever there is one to put back — not only
    // when the hand is full.
    hint.classList.toggle('on', deck.hand.length > 1);
    backPip.textContent = String(deck.pile.length);
    pileUnder.textContent = deck.needsDiscard()
      ? 'full'
      : deck.active
        ? `${deck.countdown.toFixed(1)}s`
        : 'the deck waits';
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
