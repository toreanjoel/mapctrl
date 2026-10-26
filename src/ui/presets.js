// Presets: named snapshots in localStorage, JSON copy, and A/B compare on one key.

import { CFG, lookPreset, lookPresetNames } from '../config.js';
import { SETTINGS_VERSION, STORE_KEY, flush, resetDefaults, wasRestored } from '../core/settings.js';
import { applyPatch, cloneValue } from '../core/patch.js';
import { button, note, select, text } from './fields.js';

// Bright and Gloom ship with the page: they are table entries in config.js, not saved snapshots, so
// they are in the list from the first load and cannot be overwritten or deleted from the panel.
const BUILT_IN = lookPresetNames();

function clone(value) {
  return cloneValue(value);
}

function merge(target, patch) {
  return applyPatch(target, patch);
}

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
    return { ...data, named: data.named ?? {}, a: data.a ?? null, b: data.b ?? null };
  } catch {
    return { named: {}, a: null, b: null };
  }
}

export function createPresets({ refresh }) {
  const store = read();
  const status = note('', 'status');
  const nameInput = text({ placeholder: 'preset name' });
  const saved = select({ label: 'Saved', onChange: (name) => (status.textContent = name) });
  const json = document.createElement('textarea');
  json.className = 'json';
  json.spellcheck = false;
  json.rows = 5;
  json.placeholder = 'Paste settings JSON here and press Apply, or use Copy to fill it.';
  let slot = 'a';

  function write() {
    store.current = clone(CFG);
    store.version = SETTINGS_VERSION;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      status.textContent = 'browser storage is blocked — presets last only this session';
    }
  }

  function flash(message) {
    status.textContent = message;
  }

  // Built-in names first, then the ones saved here. A name can only be in one place, because save()
  // refuses a built-in name.
  function names() {
    return [...BUILT_IN, ...Object.keys(store.named).filter((name) => !BUILT_IN.includes(name)).sort()];
  }

  function list(selected) {
    saved.setOptions(names(), selected);
  }

  function isBuiltIn(name) {
    return BUILT_IN.includes(name);
  }

  // A preset is a look, not a layout: where the portal stands is the map's, so an older preset that saved
  // the door somewhere else does not carry it there.
  function apply(data) {
    const look = clone(data);
    if (look.portal) {
      delete look.portal.x;
      delete look.portal.z;
    }
    merge(CFG, look);
    refresh();
    flush();
  }

  function save() {
    const name = nameInput.input.value.trim();
    if (!name) return flash('give the preset a name first');
    if (isBuiltIn(name)) return flash(`“${name}” is built in — name yours something else`);
    store.named[name] = clone(CFG);
    write();
    list(name);
    flash(`saved “${name}”`);
  }

  function load() {
    const name = saved.select.value;
    const data = store.named[name] ?? lookPreset(name);
    if (!data) return flash('nothing saved yet');
    apply(data);
    flash(isBuiltIn(name) ? `loaded “${name}” (built in)` : `loaded “${name}”`);
  }

  // The two lab presets: one click each, no reload, no name to type.
  function loadBuiltIn(name) {
    const data = lookPreset(name);
    if (!data) return flash(`no built-in preset called “${name}”`);
    apply(data);
    list(name);
    flash(`loaded “${name}” (built in)`);
  }

  function remove() {
    const name = saved.select.value;
    if (isBuiltIn(name)) return flash(`“${name}” is built in — it cannot be deleted`);
    if (!store.named[name]) return;
    delete store.named[name];
    write();
    list();
    flash(`deleted “${name}”`);
  }

  function capture(target) {
    store[target] = clone(CFG);
    write();
    flash(`slot ${target.toUpperCase()} holds the current values`);
  }

  function use(target) {
    if (!store[target]) return flash(`slot ${target.toUpperCase()} is empty — press Set ${target.toUpperCase()}`);
    slot = target;
    apply(store[target]);
    flash(`slot ${slot.toUpperCase()}`);
  }

  // One-key compare: loads the other captured slot.
  function swap() {
    if (!store.a || !store.b) return flash('capture both A and B to compare');
    use(slot === 'a' ? 'b' : 'a');
  }

  function copyJson() {
    const data = JSON.stringify(CFG, null, 2);
    json.value = data;
    json.focus();
    json.select();
    navigator.clipboard?.writeText(data).then(
      () => flash('JSON copied'),
      () => flash('JSON selected — press ⌘/Ctrl+C'),
    );
  }

  // Reads settings JSON from a string; used by the file picker and the paste box.
  function ingest(raw, label) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return flash(`${label} is not valid JSON`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return flash(`${label} is not a settings object`);
    apply(data);
    json.value = JSON.stringify(data, null, 2);
    flash(`loaded ${label}`);
  }

  function exportFile() {
    const blob = new Blob([JSON.stringify(CFG, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mapctrl-settings.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    flash('exported mapctrl-settings.json');
  }

  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'application/json,.json';
  picker.hidden = true;
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (file) file.text().then((raw) => ingest(raw, file.name));
    picker.value = '';
  });

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyB' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.closest?.('input, textarea, select')) return;
    swap();
  });

  // Returns the lab to the spec values without touching named presets or slots.
  function reset() {
    resetDefaults();
    refresh();
    flash('back to spec defaults');
  }

  const saveButton = button({ label: 'Save', onClick: save, tone: 'primary' });
  const loadButton = button({ label: 'Load', onClick: load });
  const deleteButton = button({ label: 'Delete', onClick: remove });
  const brightButton = button({ label: 'Bright', onClick: () => loadBuiltIn('Bright') });
  const gloomButton = button({ label: 'Gloom', onClick: () => loadBuiltIn('Gloom') });
  const copyButton = button({ label: 'Copy JSON', onClick: copyJson });
  const exportButton = button({ label: 'Export file', onClick: exportFile });
  const importButton = button({ label: 'Import file', onClick: () => picker.click() });
  const applyButton = button({ label: 'Apply pasted', onClick: () => ingest(json.value, 'pasted JSON') });
  const setA = button({ label: 'Set A', onClick: () => capture('a') });
  const setB = button({ label: 'Set B', onClick: () => capture('b') });
  const loadA = button({ label: 'A', onClick: () => use('a') });
  const loadB = button({ label: 'B', onClick: () => use('b') });
  const swapHint = button({ label: 'Swap (B key)', onClick: swap, tone: 'wide' });
  const resetButton = button({ label: 'Reset to spec', onClick: reset, tone: 'wide' });
  const bootNote = note('Every change is kept in this browser and reloads with the page. Time speed always starts at 100%.');

  const element = document.createElement('div');
  element.className = 'presets';
  const rowLook = document.createElement('div');
  rowLook.className = 'buttons';
  rowLook.append(brightButton, gloomButton);
  const lookNote = note('Bright and Gloom are built in: each sets every look value at its end of the range, and nothing else — your camera and combat feel stay as they are. Both are lab presets, not the game’s look.');
  const rowA = document.createElement('div');
  rowA.className = 'buttons';
  rowA.append(setA, loadA, setB, loadB);
  const rowSaved = document.createElement('div');
  rowSaved.className = 'buttons';
  rowSaved.append(saveButton, loadButton, deleteButton);
  const rowJson = document.createElement('div');
  rowJson.className = 'buttons';
  rowJson.append(exportButton, importButton, copyButton, applyButton);
  element.append(rowLook, lookNote, nameInput, rowSaved, saved, rowA, swapHint, rowJson, json, status, resetButton, bootNote, picker);

  list();
  if (wasRestored()) flash('started with your last saved settings');
  return { element };
}
