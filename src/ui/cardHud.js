// The fight's own hand, in the overlay's look (ui/overlayStyle.js), along the bottom of the screen as one band:
//
//   [stat column] ── rule ── [the drawn cards, spaced] ── rule ── [the deck]
//
// The band is three columns, the two sides equal and the hand in the middle, so the hand is centred on the screen
// whatever it holds, with a rule drawn to its middle on either side. The drawn cards stand apart from one another
// and lean a few degrees each way, in a fixed order derived from the card itself, so a hand reads as a hand of
// cards and never reshuffles under the eye. The stat column
// (ui/statColumn.js) is the body's own card: each stat with what the hand has done to it, and a click on it holds
// that card up. A drawn card is the card template's mini face (ui/card/hud.js): its art, its name and its first
// gain and deduct, in the look tuned in `?mode=cards`. Clicking one opens ui/cardView.js, where it can be put back
// under the deck at any time. The deck is the template's back, its count and wait to its left. The wait only
// gates: once it has passed the deck lights up and the player draws (a click on it, or R — game/battle.js drawCard).
//
// It is DOM, rewritten only when something it shows changes; the wait and the count are touched every frame.
// Nothing here knows what a card does; it reads game/battle.js and nothing else.

import { SUITS } from '../cards/shelf.js';
import { hudFaceHtml, hudBackHtml } from './card/hud.js';
import { createStatColumn } from './statColumn.js';
import { createCardView } from './cardView.js';
import { actives } from '../cards/actives.js';
import { keyLine } from './card/data.js';

// The template's mini face (112 x 156) scaled to the hand slot the band was laid out for (176 x 245); the deck is
// the same card at the smaller 150 x 209 it has always been.
const HAND_K = 176 / 112;
const DECK_K = 150 / 112;

// A card's lean in the hand, from where it stands in the fan: one card stands upright and centred, two tip apart
// one each way, three or more fan evenly about the middle. The outer cards sit a touch lower, so the fan reads as
// one shape. Its z runs from the edge of the fan in, so no card hides the middle one's face.
function leanOf(index, count) {
  if (count < 2) return { rot: 0, dy: 0, z: 4 };
  const half = (count - 1) / 2;
  const spread = count === 2 ? 4 : Math.min(7, 3.2 + count * 0.9);
  const off = (index - half) / half;
  return { rot: off * spread, dy: Math.round(Math.abs(off) * 7), z: 4 - Math.round(Math.abs(off) * 2) };
}

export function createCardHud({ battle, onDiscard = null, onDraw = null, onPin = null, isPinned = null, special = null } = {}) {
  const root = document.createElement('div');
  root.id = 'cards';
  root.className = 'hidden';

  // The band along the bottom: stats, a rule, the hand, a rule, the deck — the sides equal, the hand in the middle.
  const band = document.createElement('div');
  band.className = 'band';
  const statCol = createStatColumn({ onOpen: () => openBase() });
  const hand = document.createElement('div');
  hand.className = 'hand';
  // The hand sits between two rules drawn to the hand's middle, the same line the top corners use.
  const mid = document.createElement('div');
  mid.className = 'mid';
  const ruleLeft = document.createElement('span');
  ruleLeft.className = 'rule left';
  const ruleRight = document.createElement('span');
  ruleRight.className = 'rule right';
  mid.append(ruleLeft, hand, ruleRight);

  const pile = document.createElement('div');
  pile.className = 'pile';
  pile.innerHTML =
    '<div class="meta">' +
    '<span class="row">DECK<span class="ov-dia"><i></i></span></span>' +
    '<span class="count"></span>' +
    '<span class="under"></span>' +
    '</div>' +
    `<div class="tcg back">${hudBackHtml('mini', DECK_K)}<span class="fill"></span><span class="call">DRAW · R</span></div>`;
  const pileFill = pile.querySelector('.fill');
  const pileCount = pile.querySelector('.count');
  const pileUnder = pile.querySelector('.under');
  // The deck is drawn from by hand once the wait has passed (game/battle.js drawCard).
  pile.addEventListener('click', (event) => {
    event.stopPropagation();
    if (onDraw) onDraw();
    else battle?.drawCard?.();
  });

  // No chip for what F fires: the pinned card is marked in the hand, and that is all the screen says about it.
  band.append(statCol.el, mid, pile);
  root.append(band);
  document.body.append(root);

  // The shrine's offer, drawn whether or not there is a deck yet: it is the one thing on screen before the
  // first card exists.
  const promptEl = document.createElement('div');
  promptEl.id = 'shrine-hint';
  promptEl.className = 'off';
  document.body.append(promptEl);

  let handKey = '';

  // Reading a card holds the game (main.js), so the viewer is the HUD's to open and close.
  const view = createCardView({
    onDiscard: (index) => {
      const deck = battle?.deck;
      // Any card that is not the body's own floor can go back under the deck at any time, not only when the hand
      // is full: a card you do not want is a card you should not have to carry until the next one arrives.
      if (!deck || index <= 0 || index >= deck.hand.length) return false;
      onDiscard ? onDiscard(index) : battle.discard(index);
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
      line: live,
    });
  }

  // The body's own card, held up from the stat column.
  function openBase() {
    const card = battle?.deck?.hand?.[0];
    if (card) openCard(card, 0);
  }

  function cardNode(card, index, at, count) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'hcard';
    node.__card = card;
    // Every card carries a light, so every card shows the number that lights it (1, 2, 3 — room.js), and its
    // title says what that light does and what F fires with it pinned — the same two lines its reading face prints.
    node.dataset.key = String(at + 1);
    node.title = `${card.name} · ${keyLine(card)}`;
    node.dataset.suit = card.suit ?? 'ash';
    node.style.setProperty('--tint', card.hex ?? SUITS[card.suit]?.colour ?? '#8a6fa8');
    const lean = leanOf(at, count);
    node.style.setProperty('--rot', `${lean.rot.toFixed(2)}deg`);
    node.style.setProperty('--dy', `${lean.dy}px`);
    node.style.setProperty('--z', String(lean.z));
    node.innerHTML = hudFaceHtml(card, 'mini', HAND_K);
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      // Shift-click pins the card: it becomes the body's signature move and F fires it (room.js pinCard).
      // A plain click still opens the card.
      if (event.shiftKey && onPin) { onPin(card); return; }
      openCard(card, index);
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
    // The base card is the stat column; the hand is the drawn cards only. A slot still open is nothing on screen:
    // the hand is as wide as what it holds, and grows a card when one is drawn.
    const drawn = deck.hand.filter((card, i) => i > 0 && !card.base);
    for (const [at, card] of drawn.entries()) hand.append(cardNode(card, deck.hand.indexOf(card), at, drawn.length));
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
    // A card that is lit glows in its own tint, and the light on the blade wears that colour (cards/actives.js).
    for (const node of hand.children) {
      const card = node.__card;
      if (!card) continue;
      // the pinned card: the one F fires, marked whenever the hand holds it
      node.classList.toggle('pinned', Boolean(isPinned?.(card)));
      node.classList.toggle('lit', actives.isLit(card));
    }
    statCol.update(battle?.line ?? null);
    const needs = deck.needsDiscard();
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
    },
  };
}
