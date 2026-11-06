import { settings } from './settings.js';

/**
 * Builds a tweak panel from a list:
 *   { section: 'Blade' }
 *   { key: 'vfx.palette.main', label: 'Main', type: 'color' }
 *   { key: 'world.wind', label: 'Wind', type: 'range', min: 0, max: 2, step: 0.05 }
 */
export function buildPanel(el, items) {
  el.innerHTML = '';
  const syncers = [];
  for (const it of items) {
    if (it.custom) {
      const box = document.createElement('div');
      box.className = 'ctl custom';
      it.custom(box);
      el.appendChild(box);
      continue;
    }
    if (it.section) {
      const h = document.createElement('h3');
      h.textContent = it.section;
      el.appendChild(h);
      continue;
    }
    const id = 'f-' + it.key.replace(/\./g, '-');
    const row = document.createElement('div');
    row.className = 'ctl ' + it.type;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = it.label;
    row.appendChild(label);
    const v = settings.get(it.key);
    if (it.type === 'color') {
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.id = id;
      inp.value = v;
      const hex = document.createElement('span');
      hex.className = 'hex';
      hex.textContent = v;
      inp.addEventListener('input', () => {
        hex.textContent = inp.value;
        settings.set(it.key, inp.value);
      });
      row.append(inp, hex);
      syncers.push(() => { const x = settings.get(it.key); inp.value = x; hex.textContent = x; });
    } else if (it.type === 'toggle') {
      const inp = document.createElement('input');
      inp.type = 'checkbox';
      inp.id = id;
      inp.checked = !!v;
      inp.addEventListener('change', () => settings.set(it.key, inp.checked));
      row.append(inp);
      syncers.push(() => (inp.checked = !!settings.get(it.key)));
    } else if (it.type === 'select') {
      const sel = document.createElement('select');
      sel.id = id;
      for (const o of it.options) {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = it.labels?.[o] ?? o[0].toUpperCase() + o.slice(1);
        sel.appendChild(opt);
      }
      sel.value = v;
      sel.addEventListener('change', () => settings.set(it.key, sel.value));
      row.append(sel);
      syncers.push(() => (sel.value = settings.get(it.key)));
    } else if (it.type === 'range') {
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.id = id;
      Object.assign(inp, { min: it.min, max: it.max, step: it.step });
      inp.value = v;
      const out = document.createElement('output');
      out.htmlFor = id;
      const fmt = (x) => (it.step >= 1 ? String(Math.round(x)) : Number(x).toFixed(it.step < 0.01 ? 3 : 2));
      out.textContent = fmt(v);
      inp.addEventListener('input', () => {
        out.textContent = fmt(inp.value);
        settings.set(it.key, Number(inp.value));
      });
      row.append(inp, out);
      syncers.push(() => { const x = settings.get(it.key); inp.value = x; out.textContent = fmt(x); });
    }
    el.appendChild(row);
  }
  return { sync: () => syncers.forEach((f) => f()) };
}
