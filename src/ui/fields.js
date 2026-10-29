// Panel widgets bound to dotted paths in CFG; every widget can resync after a preset load.

import { CFG } from '../config.js';

let notify = () => {};

// Called after any widget writes to CFG, so the lab can persist the change.
export function onConfigChange(fn) {
  notify = fn;
}

function resolve(path) {
  const keys = path.split('.');
  const key = keys.pop();
  let target = CFG;
  for (const step of keys) target = target?.[step];
  return { target, key };
}

// A live handle on one CFG value: the path is walked on every read and write, so a widget stays bound
// after a preset or a pasted JSON replaces the object (or the array) it sits in.
function bind(path) {
  return {
    get value() {
      const { target, key } = resolve(path);
      return target?.[key];
    },
    set value(v) {
      const { target, key } = resolve(path);
      if (target) target[key] = v;
    },
  };
}

function row(label) {
  const field = document.createElement('div');
  field.className = 'field';
  const head = document.createElement('div');
  head.className = 'line';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = label;
  const value = document.createElement('span');
  value.className = 'value';
  head.append(name, value);
  field.append(head);
  return { line: field, value };
}

export function slider({ label, path, min, max, step, decimals = 2, scale = 1, onChange }) {
  const ref = bind(path);
  const { line, value } = row(label);
  const input = document.createElement('input');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;

  const sync = () => {
    input.value = Number(ref.value) / scale;
    value.textContent = Number(input.value).toFixed(decimals);
  };

  input.addEventListener('input', () => {
    ref.value = Number(input.value) * scale;
    sync();
    notify();
    onChange?.();
  });

  sync();
  line.append(input);
  line.sync = sync;
  return line;
}

// A hex colour with a swatch: the browser's picker writes the string straight into CFG.
export function color({ label, path, onChange }) {
  const ref = bind(path);
  const { line, value } = row(label);
  const input = document.createElement('input');
  input.type = 'color';

  const sync = () => {
    const hex = String(ref.value ?? '');
    input.value = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#000000';
    value.textContent = input.value;
  };

  input.addEventListener('input', () => {
    ref.value = input.value;
    sync();
    notify();
    onChange?.();
  });

  sync();
  line.append(input);
  line.sync = sync;
  return line;
}

export function toggle({ label, path, onChange }) {
  const ref = bind(path);
  const wrap = document.createElement('label');
  wrap.className = 'toggle';

  const input = document.createElement('input');
  input.type = 'checkbox';
  const name = document.createElement('span');
  name.textContent = label;
  wrap.append(input, name);

  const sync = () => {
    input.checked = Boolean(ref.value);
  };

  input.addEventListener('change', () => {
    ref.value = input.checked;
    notify();
    onChange?.(input.checked);
  });

  sync();
  wrap.sync = sync;
  return wrap;
}

export function segmented({ label, path, options, onChange }) {
  const ref = bind(path);
  const wrap = document.createElement('div');
  wrap.className = 'segmented';
  if (label) {
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = label;
    wrap.append(name);
  }

  const buttons = options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.dataset.value = option.value;
    button.addEventListener('click', () => {
      ref.value = option.value;
      sync();
      notify();
      onChange?.(option.value);
    });
    wrap.append(button);
    return button;
  });

  const sync = () => {
    for (const button of buttons) button.classList.toggle('on', button.dataset.value === String(ref.value));
  };

  sync();
  wrap.sync = sync;
  return wrap;
}

export function text({ label, placeholder, value = '' }) {
  const wrap = document.createElement('label');
  wrap.className = 'text';
  if (label) {
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = label;
    wrap.append(name);
  }
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = placeholder ?? '';
  input.value = value;
  wrap.append(input);
  wrap.input = input;
  return wrap;
}

export function button({ label, onClick, tone }) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'button';
  if (tone) element.classList.add(tone);
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}

export function select({ label, options = [], onChange }) {
  const wrap = document.createElement('label');
  wrap.className = 'text';
  if (label) {
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = label;
    wrap.append(name);
  }
  const element = document.createElement('select');
  wrap.append(element);
  wrap.select = element;
  wrap.setOptions = (list, selected) => {
    element.replaceChildren();
    for (const item of list) {
      const option = document.createElement('option');
      option.value = item;
      option.textContent = item;
      element.append(option);
    }
    if (selected) element.value = selected;
  };
  wrap.setOptions(options);
  element.addEventListener('change', () => onChange?.(element.value));
  return wrap;
}

export function note(text, className = '') {
  const element = document.createElement('div');
  element.className = `note ${className}`.trim();
  element.textContent = text;
  return element;
}

// A small heading inside a group, so one group can hold two sets of controls without them running
// together — the Shooting group reads as the gun, then the bolt.
export function heading(text) {
  return note(text, 'head');
}
