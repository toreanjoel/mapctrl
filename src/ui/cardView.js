// The card, looked at: one card, big, in the middle of the screen, while the game stands still.
//
// Clicking a card in the hand opens this. It is a card in the hand's own face, drawn several times larger and
// given a few degrees of lean that follows the cursor, so the card is a thing you are holding up rather than a
// row of numbers — there is no art on it yet, and the stats are what the lean is there to show off.
//
// While it is open the fight is held (main.js stops stepping the simulation), which is the point: reading a
// card costs no time on the draw clock. The one thing it can do is put the card under the deck, and only when
// the hand is full and waiting to be cut down — that decision is the deck's, so it is offered here rather than
// as a click on the card itself.

import { SUITS } from '../cards/shelf.js';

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
  card.className = 'bigcard';
  card.innerHTML =
    '<span class="frame"></span>' +
    '<span class="sheen"></span>' +
    '<span class="bigtitle"></span>' +
    '<span class="bigsuit"></span>' +
    '<span class="bighead"></span>' +
    '<span class="bigmods"></span>' +
    '<span class="bigtext"></span>' +
    '<span class="bigfoot"></span>';
  tilt.append(card);

  const acts = document.createElement('div');
  acts.className = 'acts';
  const put = document.createElement('button');
  put.type = 'button';
  put.className = 'ghost put';
  put.textContent = 'Put it under the deck';
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'ghost shut';
  shut.textContent = 'Back to the fight';
  const note = document.createElement('div');
  note.className = 'note';
  acts.append(put, shut);
  board.append(tilt, acts, note);

  root.append(scrim, board);
  document.body.append(root);

  const title = card.querySelector('.bigtitle');
  const suit = card.querySelector('.bigsuit');
  const head = card.querySelector('.bighead');
  const mods = card.querySelector('.bigmods');
  const text = card.querySelector('.bigtext');
  const foot = card.querySelector('.bigfoot');

  let visible = false;
  let current = null;
  let index = -1;

  function render(next) {
    current = next.card;
    index = next.index ?? -1;
    const colour = next.card.hex ?? SUITS[next.card.suit]?.colour ?? '#8a6fa8';
    card.dataset.suit = next.card.suit ?? 'ash';
    title.textContent = next.card.name;
    suit.textContent = `${SUITS[next.card.suit]?.name ?? 'Card'} · ${next.card.base ? 'body' : 'attached'}`;
    // Two readings of the same card. A drawn card is its own mods on the left and where they leave the body on
    // the right; the base card is the body itself as it stands, with what the hand has changed beside each stat.
    head.textContent = next.card.base ? 'the body, as it stands now' : 'this card → in hand';
    mods.textContent = '';
    for (const line of next.lines ?? []) {
      const row = document.createElement('i');
      row.className = line.good ? 'up' : 'down';
      const tail = line.delta != null
        ? `<em class="d ${line.delta >= 0 ? 'up' : 'down'}">${line.delta > 0 ? '+' : ''}${line.delta}</em>`
        : line.after
          ? `<em class="d">${line.after}</em>`
          : '';
      row.innerHTML = `<span>${line.name}</span><b>${line.shown}</b>${tail}`;
      mods.append(row);
    }
    text.textContent = next.card.text ?? '';
    foot.textContent = [next.foot, next.after ? `the body now — ${next.after}` : ''].filter(Boolean).join(' · ');
    // The put-back is the deck's question, and only for a card that is not the body's own floor.
    put.hidden = !next.canDiscard;
    put.textContent = `Put ${next.card.name} under the deck`;
    note.textContent = next.canDiscard
      ? 'the hand is full. putting it back sends it to the bottom and starts the 30 s again'
      : 'the fight is held while you read';
    root.style.setProperty('--tint', colour);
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
