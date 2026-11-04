// The template, as the room's HUD wears it (ui/cardHud.js, ui/cardView.js): a drawn card (or the body's own) to
// the template's face, in the look tuned in `?mode=cards` (CFG.cards.style), and the deck's back.
//
// Each face is wrapped in its own `.mcui` box so the template's tokens and fonts reach it without restyling the
// rest of the HUD. `k` scales a layout: the hand slot is the mini face at 126 x 176, the size the old frame was.

import { CFG } from '../../config.js';
import { poolCards } from '../../cards/shelf.js';
import { cardRecord } from './data.js';
import { cardHtml, backHtml, setOpts } from './card.js';
import { ensureSprite } from './icons.js';
import { injectStyles } from './styles.js';

let readied = false;
function readyTemplate() {
  if (readied) return;
  readied = true;
  ensureSprite();
  injectStyles({ faceOnly: true });
}

const DEFAULT_STYLE = { celArt: true, levels: 4, ink: 0.55, border: 0, fade: 'smooth', statIcons: true };
function currentStyle() {
  const style = { ...DEFAULT_STYLE, ...(CFG.cards?.style ?? {}) };
  setOpts({ fade: style.fade, celArt: style.celArt, levels: style.levels, ink: style.ink, statIcons: style.statIcons });
  return style;
}

// A card's number is its place on the run's shelf; a card off the shelf (the body's own) prints 00.
function hudRecord(card, line = null) {
  const no = poolCards().findIndex((entry) => entry.id === card.id) + 1;
  return cardRecord(card, no, line);
}

function wrap(inner, style, k) {
  const bw = Number(style.border) || 0;
  return `<div class="mcui hud-face${bw > 0 ? '' : ' mc-nobw'}" style="--k:${k};--bw:${bw}px">${inner}</div>`;
}

/** One hand or held-up card as the template's face. `layout`: 'mini' | 'full' | 'inspect'. `line` is the body's
 * live stat line, which the inspect face uses to say where each mod leaves it. */
export function hudFaceHtml(card, layout = 'mini', k = 1, line = null) {
  readyTemplate();
  const style = currentStyle();
  return wrap(cardHtml(hudRecord(card, line), layout), style, k);
}

/** The deck: the template's neutral back. */
export function hudBackHtml(layout = 'mini', k = 1) {
  readyTemplate();
  return wrap(backHtml(null, layout), currentStyle(), k);
}
