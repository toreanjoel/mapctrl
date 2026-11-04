// The card sandbox: `?mode=cards`.
//
// The selected card on a turntable (drag to turn, space to turn over), every size it is drawn at, the whole
// starter pool at full and mini with each card's blank back, and the rendering controls the template reads —
// including your own picture, run through the anime filter. No room, no scene, no post: this page is the card
// template and nothing else.
//
// Ported from the Style Lab's `src/cards.js`, on this game's card shelf: the cards are the run's own pool
// (ui/card/data.js over cards/shelf.js), so what the sandbox shows is what the hand will deal.
//
// `window.sandbox` is the handle a check drives (tests/feel/modes.mjs): `cards()`, `select()`, `deg()`,
// `turn()`, `artOf()`.

import { CFG } from '../config.js';
import { cardRecords, STATS, fmtMod, typeLabel } from '../ui/card/data.js';
import { cardHtml, backHtml, setOpts } from '../ui/card/card.js';
import { hasUserArt, setUserArt } from '../ui/card/art.js';
import { ensureSprite, icon } from '../ui/card/icons.js';
import { injectStyles } from '../ui/card/styles.js';
import { roles } from '../ui/card/colour.js';
import { createTurntable } from './turntable.js';
import { createCardStyleControls } from './cardStyleControls.js';

const escText = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const richText = (s) => escText(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const pad = (n) => String(n).padStart(2, '0');

export function startCardSandbox() {
  ensureSprite();
  injectStyles();

  const page = document.createElement('div');
  page.className = 'mcui';
  page.id = 'card-lab';
  page.style.cssText = 'position:fixed;inset:0;overflow:auto;background:var(--ink-0);padding:22px 28px 64px;z-index:20';
  page.innerHTML = `
    <div class="sec-head"><div><div class="eyebrow">?mode=cards</div><h2>Card sandbox</h2></div>
      <p>One card, every size it is drawn at, and its blank back. Drag the card to turn it, or press space.
      The pool below is the run's own — what the hand will deal.</p></div>
    <section id="show-sec"></section>
    <section id="coll-sec"></section>
    <section id="rset-sec"></section>`;
  document.body.appendChild(page);
  document.body.style.overflow = 'auto';
  document.getElementById('veil')?.remove();

  const $ = (s) => page.querySelector(s);
  const records = cardRecords();
  const state = { sel: records[0]?.id ?? null };
  const current = () => records.find((card) => card.id === state.sel) ?? records[0];
  const style = CFG.cards.style ?? (CFG.cards.style = { celArt: true, levels: 4, ink: 0.55, border: 2, fade: 'smooth', statIcons: true });
  let turn = null;

  // The template's shared options: what the sandbox tunes is what every face is drawn with.
  const applyStyle = () => {
    setOpts({ fade: style.fade, celArt: style.celArt, levels: style.levels, ink: style.ink, statIcons: style.statIcons });
    page.style.setProperty('--bw', `${style.border}px`);
  };

  /* ───────── the selected card: turntable, sheet, every size ───────── */
  function buildShow() {
    $('#show-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">01 · The card</div><h2>Selected card</h2></div>
        <p>Matte face, full-bleed art, one thin outline in the card's own three colours. The back is blank for now.</p></div>
      <div class="show2">
        <div class="turn" tabindex="0" role="img" aria-label="Card turntable. Drag or use the arrow keys to turn; space turns it over.">
          <div class="pivot"><div class="spin"></div></div>
          <div class="nav"><button class="lb" data-n="-1" aria-label="Previous card">${icon('arrow-r')}</button><button class="lb" data-n="1" aria-label="Next card">${icon('arrow-r')}</button></div>
          <div class="nav2"><button class="lb" data-t="turn">Turn over</button><button class="lb" data-t="reset">Face up</button></div>
          <div class="cap"><span class="c1"></span><span>Drag to turn · double-click to flip</span></div>
        </div>
        <aside class="sheet" aria-label="Card data"></aside>
      </div>
      <div class="sizes2" aria-label="Every size"></div>`;

    const nav = $('#show-sec .nav');
    nav.querySelector('[data-n="-1"] .mci').style.transform = 'scaleX(-1)';
    nav.addEventListener('click', (event) => {
      const button = event.target.closest('[data-n]');
      if (button) step(Number(button.dataset.n));
    });
    $('#show-sec .nav2').addEventListener('click', (event) => {
      const button = event.target.closest('[data-t]');
      if (button) (button.dataset.t === 'turn' ? turn.turn() : turn.reset());
    });
    turn = createTurntable({ spin: $('#show-sec .spin') });
  }

  function renderShow() {
    const card = current();
    if (!card) return;
    $('#show-sec .spin').innerHTML = cardHtml(card, 'inspect') + backHtml(card, 'inspect');
    $('#show-sec .c1').textContent = `${pad(card.no)} / ${records.length} · ${card.name}`;

    const R = roles(card.hex);
    const row = (m, good) => `<div class="r ${good ? 'gain' : 'deduct'}">${icon(STATS[m.stat].icon)}`
      + `<span class="l">${escText(STATS[m.stat].name)}</span>`
      + `<span class="x"><i class="mc-tri ${good ? 'up' : 'dn'}" style="width:7px;height:6px"></i>${fmtMod(m.stat, m.value)}</span></div>`;
    $('#show-sec .sheet').innerHTML = `
      <div class="eyebrow">${pad(card.no)} · ${escText(typeLabel(card))}</div>
      <div class="t">${escText(card.name)}</div>
      <h4>Gains</h4>${card.gains.map((m) => row(m, true)).join('') || '<div class="r"><span class="l">None, the rule is the gain</span></div>'}
      <h4>Deducts</h4>${card.deducts.map((m) => row(m, false)).join('') || '<div class="r"><span class="l">None</span></div>'}
      <h4>${card.summary ? 'In short' : 'Rule · short'}</h4><p>${richText(card.passiveShort || card.flavor)}</p>
      <h4>Rule · full (inspect)</h4><p>${richText(card.passiveFull)}</p>
      <h4>Flavour</h4><p class="fl">${escText(card.flavor)}</p>
      <div class="grow"></div>
      <h4>Colour</h4><div class="sw">${[['card', card.hex], ['card-ui', card.ui], ['core', R.core], ['main', R.main], ['deep', R.deep]]
        .map(([name, value]) => `<span><i style="background:${value}"></i>${name}</span>`).join('')}</div>`;

    const cap = (name, text) => `<figcaption><b>${name}</b> · ${text}</figcaption>`;
    $('#show-sec .sizes2').innerHTML = `
      <figure>${cardHtml(card, 'mini')}${cap('Mini', '112 × 156 · small slots')}</figure>
      <figure>${cardHtml(card, 'full')}${cap('Full', '240 × 336 · draft, deck, hand')}</figure>
      <figure>${cardHtml(card, 'inspect')}${cap('Inspect', '360 × 504')}</figure>
      <figure>${backHtml(card, 'full')}${cap('Back', 'blank for now')}</figure>`;
  }

  function step(delta) {
    const index = records.findIndex((card) => card.id === state.sel);
    select(records[(index + delta + records.length) % records.length].id);
  }

  /* ───────── the collection: every card, at every size, and every back ───────── */
  function buildCollection() {
    $('#coll-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">02 · Starter pool</div><h2>Collection</h2></div>
        <p>All ${records.length} cards at full size, then all of them at inspect size and at mini size, with each
        card's blank back under them. Click one to put it on the turntable.</p></div>
      <div class="cgrid"></div>
      <div class="cgrid igrid" style="grid-template-columns:repeat(auto-fill,minmax(380px,1fr))" aria-label="Inspect size"></div>
      <div class="strip" aria-label="Mini cards"></div>
      <div class="strip backs" aria-label="Card backs, mini"></div>`;
    $('#coll-sec').addEventListener('click', (event) => {
      const button = event.target.closest('.cbtn');
      if (!button) return;
      select(button.dataset.id);
      $('#show-sec').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function renderCollection() {
    const button = (card, layout, extra = '') => `<button type="button" class="cbtn" data-id="${card.id}" aria-label="Select ${escText(card.name)}">`
      + `${cardHtml(card, layout, extra)}<span class="cap"><i class="dia"></i><span class="sel">Selected</span></span></button>`;
    $('#coll-sec .cgrid:not(.igrid)').innerHTML = records.map((card) => button(card, 'full')).join('');
    $('#coll-sec .igrid').innerHTML = records.map((card) => button(card, 'inspect')).join('');
    $('#coll-sec .strip:not(.backs)').innerHTML = records
      .map((card) => `<button type="button" class="cbtn" data-id="${card.id}" aria-label="Select ${escText(card.name)}">${cardHtml(card, 'mini')}</button>`).join('');
    $('#coll-sec .strip.backs').innerHTML = records
      .map((card) => `<button type="button" class="cbtn" data-id="${card.id}" aria-label="Select ${escText(card.name)}, back">${backHtml(card, 'mini')}</button>`).join('');
    markSelected();
  }

  function markSelected() {
    for (const node of page.querySelectorAll('#coll-sec .cbtn')) {
      node.setAttribute('aria-current', String(node.dataset.id === state.sel));
    }
  }

  /* ───────── rendering: the controls, and your own picture ───────── */
  function buildSettings() {
    $('#rset-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">03 · Rendering</div><h2>Settings</h2></div>
        <p>A picture of yours goes on the selected card everywhere it shows, through the anime filter: flat tone
        levels and ink where the bands meet. Everything here is the template's own look, and the hand reads it too.</p></div>
      <div class="rset">
        <div class="art">
          <div class="grp">
            <label class="lb" for="f-cardart" tabindex="0" id="cardart-label">Try your art</label>
            <input type="file" id="f-cardart" accept="image/*" hidden>
            <button type="button" class="lb" id="cardart-clear" hidden>Remove art</button>
          </div>
          <p class="artfor"></p>
        </div>
        <div class="ctls" id="card-panel"></div>
      </div>`;

    const input = $('#f-cardart');
    $('#cardart-label').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          setUserArt(state.sel, image);
          refreshAll();
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    });
    $('#cardart-clear').addEventListener('click', () => {
      setUserArt(state.sel, null);
      refreshAll();
    });
    createCardStyleControls($('#card-panel'), style, () => refreshAll());
  }

  function syncArt() {
    const card = current();
    if (!card) return;
    const on = hasUserArt(card.id);
    $('#cardart-clear').hidden = !on;
    $('#rset-sec .artfor').innerHTML = on
      ? `Your art is on <b>${escText(card.name)}</b>.`
      : `Selected: <b>${escText(card.name)}</b>, painted placeholder.`;
  }

  function select(id) {
    state.sel = id;
    renderShow();
    markSelected();
    syncArt();
  }

  function refreshAll() {
    applyStyle();
    renderShow();
    renderCollection();
    syncArt();
  }

  applyStyle();
  buildShow();
  buildCollection();
  buildSettings();
  renderCollection();
  select(state.sel);

  const api = {
    mode: 'cards',
    cards: () => records.map((card) => card.id),
    names: () => Object.fromEntries(records.map((card) => [card.id, card.name])),
    select,
    selected: () => state.sel,
    deg: () => turn.deg(),
    turn: () => turn.turn(),
    reset: () => turn.reset(),
    faceDown: () => turn.faceDown(),
    artOf: (id) => hasUserArt(id),
    style: () => ({ ...style }),
  };
  window.sandbox = api;
  return api;
}
