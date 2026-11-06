// Card(card, layout): one record, three layouts (full 240x336, inspect 360x504, mini 112x156), plus the blank back.
// Matte, full-bleed art, the card's dark body fading up over the lower art, a thin static outline in the card's
// own three colour bands. Every size is written in calc(var(--k) * Npx) so the HUD can scale it with --ui.
//
// Ported from the Style Lab's `src/card-ui/card.js`; the only change is where the record comes from — this
// game's own card shelf (ui/card/data.js) instead of the lab's starter table — and how a mod's unit prints.
import { STATS, typeLabel, fmtMod } from './data.js';
import { roles } from './colour.js';
import { icon } from './icons.js';
import { artUrl } from './art.js';

export const LAYOUT = {
  full: { W: 240, H: 336 },
  inspect: { W: 360, H: 504 },
  mini: { W: 112, H: 156 },
};

/** Shared render options (set by the lab from settings). */
export const OPTS = { fade: 'smooth', celArt: true, levels: 4, ink: 0.55, statIcons: true };
export const setOpts = (o) => Object.assign(OPTS, o);

/* ---------- text measuring (canvas, real fonts) ---------- */
const mctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
export const FONT_DISPLAY = '"Chakra Petch"';
export const FONT_BODY = 'Archivo';
function tw(text, font, ls = 0) {
  if (!mctx) return text.length * 7;
  mctx.font = font;
  return mctx.measureText(text).width + ls * Math.max(0, [...text].length - 1);
}
const fName = (px) => `italic 700 ${px}px ${FONT_DISPLAY}, sans-serif`;
const fLabel = (px) => `600 ${px}px ${FONT_BODY}, sans-serif`;
/** Largest size <= max at which the name fits on one line. */
function fitName(name, maxW, max, min) {
  let f = max;
  while (f > min && tw(name, fName(f), f * 0.01) > maxW) f -= 0.5;
  return f;
}
/** Word wrap with **bold** runs; returns line count at this size. */
function lineCount(text, maxW, px, italic = false) {
  const plain = text.replace(/\*\*/g, '');
  const font = italic ? `italic 400 ${px}px ${FONT_DISPLAY}, sans-serif` : `400 ${px}px ${FONT_BODY}, sans-serif`;
  const words = plain.split(/\s+/).filter(Boolean), sp = tw(' ', font);
  let lines = 1, w = 0;
  for (const wd of words) {
    const x = tw(wd, font) * 1.03; // bold runs are a touch wider
    if (w && w + sp + x > maxW) { lines++; w = x; } else w += (w ? sp : 0) + x;
  }
  return lines;
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const tri = (up) => `<i class="mc-tri ${up ? 'up' : 'dn'}" aria-hidden="true"></i>`;

/** CSS custom properties that carry the card's identity. */
export function cardVars(card) {
  const R = roles(card.hex);
  return `--card:${card.hex};--card-ui:${card.ui};--r-core:${R.core};--r-main:${R.main};--r-deep:${R.deep}`;
}

function rowsHtml(card, layout) {
  const mods = [...card.gains.map((m) => ({ ...m, g: true })), ...card.deducts.map((m) => ({ ...m, g: false }))];
  const W = layout === 'inspect' ? 360 - 44 : 240 - 32;
  const lfs = layout === 'inspect' ? 11 : 10;
  return mods.map((m) => {
    const s = STATS[m.stat];
    // the inspect face prints where the mod leaves the body, so it needs that much more beside the value
    const after = layout === 'inspect' && m.after
      ? `<span class="mc-after">→ ${esc(m.after)}</span>`
      : '';
    let label = s.name.toUpperCase(), ls = 0.14;
    // the label gets what's left after the icon, the value and the landing figure; tighten the tracking first
    const room = W - (OPTS.statIcons ? 22 : 0) - 64 - (after ? 30 : 0);
    if (tw(label, fLabel(lfs), lfs * ls) > room) ls = 0.06;
    if (tw(label, fLabel(lfs), lfs * ls) > room) label = s.abbr;
    return `<div class="mc-row ${m.g ? 'gain' : 'deduct'}">${OPTS.statIcons ? icon(s.icon, 'mc-ic') : ''}<span class="mc-lbl" style="letter-spacing:${ls}em">${esc(label)}</span><span class="mc-val">${tri(m.g)}${fmtMod(m.stat, m.value)}</span>${after}</div>`;
  }).join('');
}

function miniRows(card) {
  const out = [];
  const g = card.gains[0], d = card.deducts[0];
  const row = (m, good) => { const s = STATS[m.stat]; return `<div class="mc-row ${good ? 'gain' : 'deduct'}">${icon(s.icon, 'mc-ic')}<span class="mc-lbl${s.abbr.length > 4 ? ' long' : ''}">${s.abbr}</span><span class="mc-val">${tri(good)}${fmtMod(m.stat, m.value)}</span></div>`; };
  if (g) out.push(row(g, true));
  else out.push(`<div class="mc-row passive"><i class="mc-dia" aria-hidden="true"></i><span class="mc-lbl">Passive</span></div>`);
  if (d) out.push(row(d, false));
  else if (card.gains[1]) out.push(row(card.gains[1], true));
  return out.join('');
}

// The two halves of a card's key, one line each: what the number keys light on the blade, and what F fires with
// the card pinned. Every card has both (cards/specials.js), so the reading face always says what it does.
function actsHtml(card) {
  const lines = [card.imbue, card.special].filter(Boolean);
  if (!lines.length) return '';
  return `<div class="mc-acts">${lines.map((line) => `<div class="mc-act">`
    + `<span class="mc-key">${esc(line.key)}</span>`
    + `<span class="mc-who">${esc(line.label)}</span>`
    + `<span class="mc-what">${esc(line.text)}</span></div>`).join('')}</div>`;
}

/** HTML string for one card face. */
export function cardHtml(card, layout = 'full', extra = '') {
  const art = artUrl(card, OPTS);
  const fade = OPTS.fade === 'stepped' ? 'stepped' : 'smooth';
  const head = `<div class="mc-card mc-${layout} fade-${fade} ${extra}" data-id="${card.id}" style="${cardVars(card)}" role="img" aria-label="${esc(card.name)} card">`
    + `<div class="mc-face"><div class="mc-art" style="background-image:url('${art}')"></div><div class="mc-fade"></div><div class="mc-grain"></div>`;
  const no = String(card.no).padStart(2, '0');
  if (layout === 'mini') {
    const fs = fitName(card.name, 96, 14, 10);
    return head + `<div class="mc-txt"><div class="mc-name" style="font-size:calc(var(--k) * ${fs}px)">${esc(card.name)}</div><div class="mc-rows">${miniRows(card)}</div></div></div></div>`;
  }
  const insp = layout === 'inspect';
  const cw = insp ? 360 - 44 : 240 - 32;
  const fs = insp ? fitName(card.name, cw, 34, 22) : fitName(card.name, cw, 24, 17);
  const nrows = card.gains.length + card.deducts.length;
  let body = '', foot = '';
  const acts = insp ? actsHtml(card) : '';
  if (insp) {
    // inspect: what the keys do, the full rule and the flavour line, sized to fit the space under the rows
    const actsH = acts ? 44 : 0;
    const top = 312 + nrows * 28 + 10 + actsH + 10, bottom = 504 - 20;
    let pfs = 14, plh = 20, lines = lineCount(card.passiveFull, cw, pfs);
    const flLines = card.flavor ? lineCount(card.flavor, cw, 13, true) : 0;
    const need = () => lines * plh + (flLines ? 10 + flLines * 18 : 0);
    while (top + need() > bottom && pfs > 12) { pfs -= 0.5; plh = Math.round(pfs * 1.42); lines = lineCount(card.passiveFull, cw, pfs); }
    const showFlavor = flLines && top + need() <= bottom;
    body = acts
      + `<div class="mc-rule"></div><p class="mc-passive" style="font-size:calc(var(--k) * ${pfs}px);line-height:calc(var(--k) * ${plh}px)">${rich(card.passiveFull)}</p>`
      + (showFlavor ? `<p class="mc-flavor">${esc(card.flavor)}</p>` : '');
  } else if (!card.summary && card.passiveShort) {
    body = `<div class="mc-rule"></div><p class="mc-passive">${rich(card.passiveShort)}</p>`;
  } else if (card.flavor) {
    foot = `<p class="mc-flavor bottom">${esc(card.flavor)}</p>`;
  }
  return head
    + `<div class="mc-txt"><div class="mc-name" style="font-size:calc(var(--k) * ${fs}px)">${esc(card.name)}</div>`
    + `<div class="mc-type"><span>${esc(typeLabel(card))}</span><span class="mc-no">${no}</span></div>`
    + `<div class="mc-rows">${rowsHtml(card, layout)}</div>${body}</div>${foot}</div></div>`;
}

/** The back: blank for now, the body colour and the outline. `card` null = a neutral (deck) back. */
export function backHtml(card, layout = 'full', extra = '') {
  const vars = card ? cardVars(card) : '--r-core:#E8DCC4;--r-main:#B8925A;--r-deep:#5A452A';
  const id = card ? ` data-id="${esc(card.id)}"` : '';
  return `<div class="mc-card mc-${layout} mc-back ${extra}"${id} style="${vars}" role="img" aria-label="Card back"><div class="mc-face"><div class="mc-grain"></div></div></div>`;
}

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
