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

// The inspect face is 360 x 504; it takes the window's height less the buttons under it, within reason.
const inspectScale = () => Math.max(0.56, Math.min(1.12, (window.innerHeight - 230) / 504));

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

  const foot = document.createElement('div');
  foot.className = 'foot';
  const acts = document.createElement('div');
  acts.className = 'acts';
  const put = document.createElement('button');
  put.type = 'button';
  put.className = 'put';
  put.textContent = 'Put under the deck';
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'shut';
  shut.textContent = 'Back to the fight';
  const note = document.createElement('div');
  note.className = 'note';
  acts.append(put, shut);
  board.append(tilt, foot, acts, note);

  root.append(scrim, board);
  document.body.append(root);

  let visible = false;
  let current = null;
  let index = -1;

  // The template's inspect face, big: every mod, the full rule and the flavour.
  function render(next) {
    current = next.card;
    index = next.index ?? -1;
    card.className = 'hcard big';
    card.dataset.suit = next.card.suit ?? 'ash';
    card.style.setProperty('--tint', next.card.hex ?? SUITS[next.card.suit]?.colour ?? '#8a6fa8');
    card.innerHTML = hudFaceHtml(next.card, 'inspect', inspectScale(), next.line ?? null) + '<span class="sheen"></span>';
    foot.textContent = [next.foot, next.after ? `the body now — ${next.after}` : ''].filter(Boolean).join(' · ');
    // The put-back is the deck's question, and only for a card that is not the body's own floor.
    put.hidden = !next.canDiscard;
    note.textContent = next.canDiscard
      ? 'it goes to the bottom of the deck and the wait starts again · esc to close'
      : 'the fight is held while you read · esc to close';
  }

  function open(next) {
    if (!next?.card) return false;
    render(next);
    visible = true;
    root.classList.remove('hidden');
    return true;
  }

  function close() {
    if (!visible) return false;
    visible = false;
    root.classList.add('hidden');
    onClose?.();
    return true;
  }

  // The lean: where the cursor is over the board, in halves of its width and height, turned into a few degrees
  // of turn about both axes and a pan of the card's own sheen. At the middle the card stands square.
  function lean(event) {
    if (!visible) return;
    const box = tilt.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / (box.width * 0.75)));
    const dy = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / (box.height * 0.75)));
    tilt.style.transform = `perspective(1100px) rotateX(${(-dy * 9).toFixed(2)}deg) rotateY(${(dx * 12).toFixed(2)}deg) translate3d(${(dx * 6).toFixed(1)}px, ${(dy * 4).toFixed(1)}px, 0)`;
    card.style.setProperty('--sheenX', `${(50 + dx * 42).toFixed(1)}%`);
    card.style.setProperty('--sheenY', `${(50 + dy * 42).toFixed(1)}%`);
  }

  function square() {
    tilt.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    card.style.setProperty('--sheenX', '50%');
    card.style.setProperty('--sheenY', '50%');
  }

  root.addEventListener('pointermove', lean);
  root.addEventListener('pointerleave', square);
  scrim.addEventListener('click', () => close());
  shut.addEventListener('click', () => close());
  put.addEventListener('click', () => {
    if (!current || index < 0) return;
    const done = onDiscard?.(index, current);
    if (done !== false) close();
  });

  return {
    open,
    close,
    lean,
    get visible() {
      return visible;
    },
    get card() {
      return current;
    },
    get index() {
      return index;
    },
  };
}
