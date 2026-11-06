// The card, looked at: one card, big, in the middle of the screen, while the game stands still.
//
// Clicking a card in the hand (or the stat column, for the body's own card) opens this: the card template's
// inspect face (ui/card/hud.js) — every mod, the full rule and the flavour — sized to the window and leaning a
// few degrees with the cursor. Where the card leaves the body is the line under it.
//
// While it is open the fight is held (main.js stops stepping the simulation), so reading a card costs no time
// on the draw clock. A drawn card can be put back under the deck from here at any time.

import { SUITS } from '../cards/shelf.js';
import { hudFaceHtml } from './card/hud.js';
import { createFullArt } from './card/fullArt.js';

// The inspect face is 360 x 504; held up it takes the window's height less the buttons under it, within reason —
// and never more than a third of the window's width, so the card is read as a card and not as a panel.
const inspectScale = () => {
  const byHeight = (window.innerHeight - 190) / 504;
  const byWidth = (window.innerWidth * 0.33) / 360;
  return Math.max(0.62, Math.min(1.5, byHeight, byWidth));
};

export function createCardView({ onDiscard = null, onClose = null } = {}) {
  const root = document.createElement('div');
  root.id = 'cardview';
  root.className = 'hidden';

  const scrim = document.createElement('div');
  scrim.className = 'scrim';

  const board = document.createElement('div');
  board.className = 'board';

  const tilt = document.createElement('div');
  tilt.className = 'tilt';
  const card = document.createElement('div');
  tilt.append(card);

  const acts = document.createElement('div');
  acts.className = 'acts';
  // The one button that belongs to the screen that opened the card (the shrine's take-it/put-it-back): absent
  // everywhere else, so a card read in the fight has only the two buttons under it that it always had.
  const act = document.createElement('button');
  act.type = 'button';
  act.className = 'pick';
  act.hidden = true;
  const put = document.createElement('button');
  put.type = 'button';
  put.className = 'put';
  put.textContent = 'Put under the deck';
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'shut';
  shut.textContent = 'Back to the fight';
  acts.append(act, put, shut);
  board.append(tilt, acts);

  // Full art is its own button in the top right of the screen, out of the row under the card, where it reads as
  // the picture rather than as one more thing to do to the card.
  const art = document.createElement('button');
  art.type = 'button';
  art.className = 'art';
  art.textContent = 'Full art';

  // Full art: the same card's picture to the edges, its text along the bottom (ui/card/fullArt.js).
  const fullArt = createFullArt();

  root.append(scrim, board, art);
  document.body.append(root);

  let visible = false;
  let current = null;
  let index = -1;
  let action = null;

  // The template's inspect face, big: every mod and the full rule, on the card and nowhere else.
  function render(next) {
    current = next.card;
    index = next.index ?? -1;
    action = next.action ?? null;
    card.className = 'hcard big';
    card.dataset.suit = next.card.suit ?? 'ash';
    card.style.setProperty('--tint', next.card.hex ?? SUITS[next.card.suit]?.colour ?? '#8a6fa8');
    card.innerHTML = hudFaceHtml(next.card, 'inspect', inspectScale(), next.line ?? null);
    // The put-back is the deck's question, and only for a card that is not the body's own floor.
    put.hidden = !next.canDiscard;
    // The screen's own button: the shrine's take-it / put-it-back.
    act.hidden = !action;
    if (action) act.textContent = action.label ?? 'Take it';
    fullArt.hide();
  }

  function open(next) {
    if (!next?.card) return false;
    render(next);
    visible = true;
    root.classList.remove('hidden');
    return true;
  }

  function close() {
    if (fullArt.visible) return fullArt.hide();
    if (!visible) return false;
    visible = false;
    root.classList.add('hidden');
    onClose?.();
    return true;
  }

  // The lean: where the cursor is over the board, turned into a couple of degrees about each axis. Only the
  // card moves, and only a little — it is being read, not panned.
  function lean(event) {
    if (!visible || fullArt.visible) return;
    const box = tilt.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / (box.width * 0.75)));
    const dy = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / (box.height * 0.75)));
    tilt.style.transform = `perspective(1400px) rotateX(${(-dy * 3.5).toFixed(2)}deg) rotateY(${(dx * 5).toFixed(2)}deg)`;
  }

  function square() {
    tilt.style.transform = 'perspective(1400px) rotateX(0deg) rotateY(0deg)';
  }

  root.addEventListener('pointermove', lean);
  root.addEventListener('pointerleave', square);
  scrim.addEventListener('click', () => close());
  shut.addEventListener('click', () => close());
  art.addEventListener('click', (event) => {
    event.stopPropagation();
    if (current) fullArt.show(current);
  });
  put.addEventListener('click', () => {
    if (!current || index < 0) return;
    const done = onDiscard?.(index, current);
    if (done !== false) close();
  });
  // The screen's own action (the shrine's take-it/put-it-back): it answers with false to keep the card up, so a
  // pick can redraw the button without the card being closed and opened again.
  act.addEventListener('click', () => {
    if (!current || !action) return;
    if (action.run?.(index, current) !== false) close();
  });

  return {
    open,
    close,
    lean,
    fullArt,
    get visible() {
      return visible || fullArt.visible;
    },
    get card() {
      return current;
    },
    get index() {
      return index;
    },
  };
}
