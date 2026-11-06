// Cards tab: the selected card (turntable + every size), the collection, and rendering settings.
// Card UI lives in ./card-ui/* (data, colour, icons, art, card, styles) so a game can lift it as one folder.
import { settings } from './settings.js';
import { buildPanel } from './panel.js';
import { CARDS, byId, STATS, typeLabel, fmtMod } from './card-ui/data.js';
import { cardHtml, backHtml, setOpts, el } from './card-ui/card.js';
import { setUserArt, hasUserArt } from './card-ui/art.js';
import { ensureSprite, icon, ICON_NAMES } from './card-ui/icons.js';
import { injectStyles } from './card-ui/styles.js';
import { roles } from './card-ui/color.js';

export function createCards({ reduceMotion }) {
  const $ = (s) => document.querySelector(s);
  const root = $('#cards');
  const state = { sel: CARDS[0].id };
  const current = () => byId(state.sel) || CARDS[0];
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const rich = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

  const applyStyle = () => {
    const c = settings.get('cards'), h = settings.get('hud');
    setOpts({ fade: c.fade, celArt: c.celArt, levels: c.levels, ink: c.ink, statIcons: h.cardStatIcons !== false });
    root.style.setProperty('--bw', `${c.border}px`);
  };

  let built = false, running = false;

  /* ───────── 02 · the card ───────── */
  function buildShow() {
    $('#show-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">01 · The card</div><h2>Selected card</h2></div>
        <p>Drag to turn it over. Matte face, full-bleed art, one thin outline in the card's own three colours. The back is blank for now.</p></div>
      <div class="show2">
        <div class="turn" tabindex="0" aria-label="Card turntable. Drag or use the arrow keys to turn; space turns it over.">
          <div class="pivot"><div class="spin"></div></div>
          <div class="nav"><button class="lb" data-n="-1" aria-label="Previous card">${icon('arrow-r', '')}</button><button class="lb" data-n="1" aria-label="Next card">${icon('arrow-r', '')}</button></div>
          <div class="nav2"><button class="lb" data-t="turn">Turn over</button><button class="lb" data-t="reset">Face up</button></div>
          <div class="cap"><span class="c1"></span><span>Drag to turn · double-click to flip</span></div>
        </div>
        <aside class="sheet" aria-label="Card data"></aside>
      </div>
      <div class="sizes2" aria-label="Every size"></div>`;
    const nav = $('#show-sec .nav');
    nav.querySelector('[data-n="-1"] .mci').style.transform = 'scaleX(-1)';
    nav.querySelectorAll('.mci').forEach((m) => { m.style.width = '14px'; m.style.height = '14px'; });
    nav.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) step(Number(b.dataset.n)); });
    $('#show-sec .nav2').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; s.base = b.dataset.t === 'turn' ? nearest(s.base) + 180 : 0; });
    const turn = $('#show-sec .turn');
    turn.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      s.drag = { x: e.clientX, y: e.clientY, ry: s.try, rx: s.trx };
      turn.setPointerCapture(e.pointerId); turn.classList.add('dragging');
    });
    turn.addEventListener('pointermove', (e) => {
      if (!s.drag) return;
      s.try = s.drag.ry + (e.clientX - s.drag.x) * 0.45;
      s.trx = Math.max(-25, Math.min(25, s.drag.rx - (e.clientY - s.drag.y) * 0.2));
    });
    const end = () => { if (!s.drag) return; s.drag = null; s.base = nearest(s.try); turn.classList.remove('dragging'); };
    turn.addEventListener('pointerup', end); turn.addEventListener('pointercancel', end);
    turn.addEventListener('dblclick', () => (s.base = nearest(s.base) + 180));
    turn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') s.base -= 15;
      else if (e.key === 'ArrowRight') s.base += 15;
      else if (e.key === ' ') { e.preventDefault(); s.base = nearest(s.base) + 180; }
    });
  }
  const s = { ry: 0, rx: 0, try: 0, trx: 0, drag: null, base: 0 };
  const nearest = (a) => Math.round(a / 180) * 180;
  function spin(t) {
    if (!running) return;
    requestAnimationFrame(spin);
    const rm = reduceMotion || settings.get('hud.reduceMotion');
    if (!s.drag) { s.try = s.base + (rm ? 0 : Math.sin(t / 1600) * 8); s.trx = rm ? 0 : Math.sin(t / 2100) * 3; }
    s.ry += (s.try - s.ry) * 0.12; s.rx += (s.trx - s.rx) * 0.12;
    const sp = $('#show-sec .spin');
    if (sp) sp.style.transform = `rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
  }
  function renderShow() {
    const c = current();
    $('#show-sec .spin').innerHTML = cardHtml(c, 'inspect') + backHtml(c, 'inspect');
    $('#show-sec .c1').textContent = `${String(c.no).padStart(2, '0')} / ${CARDS.length} · ${c.name}`;
    const R = roles(c.hex);
    const row = (m, g) => `<div class="r ${g ? 'gain' : 'deduct'}">${icon(STATS[m.stat].icon)}<span class="l">${STATS[m.stat].name}</span><span class="x"><i class="mc-tri ${g ? 'up' : 'dn'}" style="width:7px;height:6px"></i>${fmtMod(m.value)}</span></div>`;
    $('#show-sec .sheet').innerHTML = `
      <div class="eyebrow">${String(c.no).padStart(2, '0')} · ${esc(typeLabel(c))}</div>
      <div class="t">${esc(c.name)}</div>
      <h4>Gains</h4>${c.gains.map((m) => row(m, true)).join('') || '<div class="r"><span class="l">None, the rule is the gain</span></div>'}
      <h4>Deducts</h4>${c.deducts.map((m) => row(m, false)).join('')}
      <h4>${c.summary ? 'In short' : 'Passive · short'}</h4><p>${rich(c.passiveShort)}</p>
      <h4>Passive · full (inspect)</h4><p>${rich(c.passiveFull)}</p>
      <h4>Flavour</h4><p class="fl">${esc(c.flavor)}</p>
      <div class="grow"></div>
      <h4>Colour</h4><div class="sw">${[['card', c.hex], ['card-ui', c.ui], ['core', R.core], ['main', R.main], ['deep', R.deep]].map(([n, v]) => `<span><i style="background:${v}"></i>${n}</span>`).join('')}</div>`;
    const cap = (b, t) => `<figcaption><b>${b}</b> · ${t}</figcaption>`;
    $('#show-sec .sizes2').innerHTML = `
      <figure>${cardHtml(c, 'mini')}${cap('Mini', '112 × 156 · small slots')}</figure>
      <figure>${cardHtml(c, 'full')}${cap('Full', '240 × 336 · draft, deck, hub')}</figure>
      <figure>${cardHtml(c, 'inspect')}${cap('Inspect', '360 × 504')}</figure>
      <figure>${backHtml(c, 'full')}${cap('Back', 'blank for now')}</figure>`;
  }
  function step(d) {
    const i = CARDS.findIndex((c) => c.id === state.sel);
    select(CARDS[(i + d + CARDS.length) % CARDS.length].id);
  }

  /* ───────── 03 · collection ───────── */
  function buildColl() {
    $('#coll-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">02 · Starter pool</div><h2>Collection</h2></div><p>All ${CARDS.length} cards at full size and at mini size. Click one to select it.</p></div>
      <div class="cgrid"></div><div class="strip" aria-label="Mini cards"></div>`;
    $('#coll-sec').addEventListener('click', (e) => {
      const b = e.target.closest('.cbtn'); if (!b) return;
      select(b.dataset.id);
      if (b.closest('.cgrid')) $('#show-sec').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }
  function renderColl() {
    $('#coll-sec .cgrid').innerHTML = CARDS.map((c) => `<button type="button" class="cbtn" data-id="${c.id}" aria-label="Select ${esc(c.name)}">${cardHtml(c, 'full')}
      <span class="cap"><i class="dia"></i><span class="sel">Selected</span></span></button>`).join('');
    $('#coll-sec .strip').innerHTML = CARDS.map((c) => `<button type="button" class="cbtn" data-id="${c.id}" aria-label="Select ${esc(c.name)}">${cardHtml(c, 'mini')}</button>`).join('');
    markSel();
  }
  const markSel = () => document.querySelectorAll('#coll-sec .cbtn').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === state.sel)));

  /* ───────── 04 · rendering ───────── */
  let panel = null;
  function buildSettings() {
    $('#rset-sec').innerHTML = `
      <div class="sec-head"><div><div class="eyebrow">03 · Rendering</div><h2>Settings</h2></div></div>
      <div class="rset">
        <div class="art"><p>Add a picture to see your own art go through the anime filter: flat tone levels and ink where the bands meet. It goes on the selected card everywhere it shows, and stays in this browser.</p>
          <div class="grp"><label class="lb" for="f-cardart" tabindex="0" id="cardart-label">Try your art</label><input type="file" id="f-cardart" accept="image/*" hidden>
          <button type="button" class="lb" id="cardart-clear" hidden>Remove art</button></div>
          <p class="artfor"></p></div>
        <div class="ctls" id="card-panel"></div>
      </div>
      <div class="sec-head"><div><div class="eyebrow">Icon family</div></div><p>One line-icon family, 16 grid, 1.5 px at 16, 1.25 px at 12, butt caps, miter joins.</p></div>
      <div class="icsheet">${ICON_NAMES.map((n) => `<div><span class="pair">${icon(n, 's12')}${icon(n, 's16')}${icon(n, 's32')}</span><span>${n}</span></div>`).join('')}</div>`;
    panel = buildPanel($('#card-panel'), [
      { key: 'cards.celArt', label: 'Anime filter on art', type: 'toggle' },
      { key: 'cards.levels', label: 'Tone levels', type: 'range', min: 2, max: 8, step: 1 },
      { key: 'cards.ink', label: 'Ink edges', type: 'range', min: 0, max: 1, step: 0.05 },
      { key: 'cards.border', label: 'Outline', type: 'range', min: 0, max: 6, step: 0.5 },
      { key: 'cards.fade', label: 'Background fade', type: 'select', options: ['smooth', 'stepped'], labels: { stepped: 'Stepped (cel)', smooth: 'Smooth' } },
      { key: 'hud.cardStatIcons', label: 'Stat icons on cards', type: 'toggle' },
      { key: 'hud.reduceMotion', label: 'Reduce motion', type: 'toggle' },
    ]);
    $('#cardart-label').addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), $('#f-cardart').click()));
    $('#f-cardart').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => { setUserArt(state.sel, img); refreshAll(); }; img.src = r.result; };
      r.readAsDataURL(f);
      e.target.value = '';
    });
    $('#cardart-clear').addEventListener('click', () => { setUserArt(state.sel, null); refreshAll(); });
  }
  function syncArtUi() {
    const on = hasUserArt(state.sel);
    $('#cardart-clear').hidden = !on;
    $('.rset .artfor').innerHTML = on ? `Your art is on <b>${esc(current().name)}</b>.` : `Selected: <b>${esc(current().name)}</b>, painted placeholder.`;
  }

  function select(id) {
    state.sel = id;
    renderShow();
    markSel();
    syncArtUi();
  }
  function refreshAll() {
    if (!built) return;
    applyStyle();
    renderShow();
    renderColl();
    syncArtUi();
  }

  let t = 0;
  settings.on('cards', (path) => {
    if (path === '*') panel?.sync();
    applyStyle();
    if (path === 'cards.border') return;
    clearTimeout(t);
    t = setTimeout(refreshAll, 80);
  });
  settings.on('hud', (path) => {
    if (path === '*') panel?.sync();
    if (path === 'hud.cardStatIcons' || path === '*') { clearTimeout(t); t = setTimeout(refreshAll, 40); }
  });

  injectStyles();
  ensureSprite();
  const api = {
    show() {
      running = true;
      applyStyle();
      if (!built) {
        built = true;
        buildShow(); buildColl(); buildSettings();
        renderColl(); select(state.sel);
      }
      requestAnimationFrame(spin);
    },
    hide() {
      running = false;
    },
    rerender() {
      if (!built) return;
      refreshAll();
    },
  };
  window.__cardsLab = api;
  return api;
}
