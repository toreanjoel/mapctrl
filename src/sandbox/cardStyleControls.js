// The card sandbox's own controls: the template's look, written straight into `CFG.cards.style` and redrawn on
// the page, so a value tuned here is the value the hand and the deck will wear. A `?config=` file that names
// `cards.style.*` boots the sandbox with it already set.
//
// Ported from the Style Lab's card tab (`buildPanel` over `cards.*`), cut down to plain DOM: no panel chrome,
// no store — the sandbox is the one page where these are turned.

export const CARD_STYLE = [
  { key: 'celArt', label: 'Anime filter on art', type: 'toggle' },
  { key: 'levels', label: 'Tone levels', type: 'range', min: 2, max: 8, step: 1 },
  { key: 'ink', label: 'Ink edges', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: 'border', label: 'Outline', type: 'range', min: 0, max: 6, step: 0.5 },
  { key: 'fade', label: 'Background fade', type: 'select', options: ['smooth', 'stepped'] },
  { key: 'statIcons', label: 'Stat icons on cards', type: 'toggle' },
];

const labelText = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// `style` is the live object (CFG.cards.style); `onChange` is called after each edit.
export function createCardStyleControls(host, style, onChange) {
  host.innerHTML = CARD_STYLE.map((control) => {
    const value = style?.[control.key];
    const id = `cs-${control.key}`;
    if (control.type === 'toggle') {
      return `<label class="ctl" for="${id}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;height:30px">`
        + `<span style="font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--bone-dim)">${labelText(control.label)}</span>`
        + `<input type="checkbox" id="${id}" data-key="${control.key}"${value ? ' checked' : ''}></label>`;
    }
    if (control.type === 'select') {
      return `<label class="ctl" for="${id}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;height:30px">`
        + `<span style="font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--bone-dim)">${labelText(control.label)}</span>`
        + `<select id="${id}" data-key="${control.key}">${control.options.map((o) => `<option value="${o}"${o === value ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
    }
    return `<label class="ctl" for="${id}" style="display:block;height:44px">`
      + `<span style="display:flex;justify-content:space-between;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--bone-dim)">`
      + `${labelText(control.label)}<b data-out="${control.key}" style="color:var(--bone)">${value}</b></span>`
      + `<input type="range" id="${id}" data-key="${control.key}" min="${control.min}" max="${control.max}" step="${control.step}" value="${value}" style="width:100%"></label>`;
  }).join('');

  const read = (input) => (input.type === 'checkbox' ? input.checked
    : input.type === 'range' ? Number(input.value) : input.value);

  host.addEventListener('input', (event) => {
    const input = event.target.closest('[data-key]');
    if (!input) return;
    const key = input.dataset.key;
    if (!style) return;
    style[key] = read(input);
    const out = host.querySelector(`[data-out="${key}"]`);
    if (out) out.textContent = style[key];
    onChange?.(key);
  });

  return {
    sync() {
      for (const input of host.querySelectorAll('[data-key]')) {
        const key = input.dataset.key;
        if (input.type === 'checkbox') input.checked = Boolean(style?.[key]);
        else input.value = style?.[key] ?? '';
        const out = host.querySelector(`[data-out="${key}"]`);
        if (out) out.textContent = style?.[key];
      }
    },
  };
}
