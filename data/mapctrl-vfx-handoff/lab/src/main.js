import * as THREE from 'three';
import { settings } from './settings.js';
import { buildPanel } from './panel.js';
import { createCombat } from './combat.js';
import { createCards } from './cards.js';
import { createReference } from './reference.js';
import { createSandbox } from './sandbox.js';
import PROMPT from './prompt.txt';
import HUDSPEC from './hudspec.txt';
import DIRECTOR from './prompt-director.txt';

const $ = (s) => document.querySelector(s);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = Math.min(window.innerWidth, window.innerHeight) < 600;

// ── shared renderer for the two 3D tabs ─────────────────────────────────────
const canvas = $('#view');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
} catch {
  $('#err').hidden = false;
}

const scenes = {};
const make = { sandbox: () => createSandbox({ reduceMotion, lowPower }), combat: () => createCombat({ reduceMotion }) };
let active = null, activeKey = '';
const cards = createCards({ reduceMotion });
const reference = createReference({ toast: (m) => toast(m) });

// ── rail + tweak panel ──────────────────────────────────────────────────────
let panelApi = null;
function buildRail(mod) {
  const rail = $('#actions');
  rail.innerHTML = '';
  for (const a of mod.actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    if (a.toggle) b.setAttribute('aria-pressed', String(a.state ?? a.pressed));
    b.addEventListener('click', () => {
      if (a.toggle) {
        a.state = !(a.state ?? a.pressed);
        b.setAttribute('aria-pressed', String(a.state));
        a.run(a.state);
      } else a.run();
      panelApi?.sync();
    });
    rail.appendChild(b);
  }
  // optional single-choice picker (e.g. the Sandbox element)
  const picker = $('#picker');
  picker.innerHTML = '';
  picker.hidden = !mod.picker;
  if (mod.picker) {
    for (const it of mod.picker.items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<i style="background:${it.color}"></i>${it.label}`;
      b.setAttribute('aria-pressed', String(it.key === mod.picker.value));
      b.addEventListener('click', () => {
        mod.picker.value = it.key;
        picker.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        mod.picker.onPick(it.key);
        panelApi = buildPanel($('#panel-body'), mod.panel);
      });
      picker.appendChild(b);
    }
  }
  $('#hint').textContent = mod.hint;
  panelApi = buildPanel($('#panel-body'), mod.panel);
}
const panel = $('#panel'), panelBtn = $('#tweak');
panelBtn.addEventListener('click', () => {
  const open = panel.hidden;
  panel.hidden = !open;
  panelBtn.setAttribute('aria-pressed', String(open));
  resize();
});
$('#panel-close').addEventListener('click', () => panelBtn.click());
$('#reset').addEventListener('click', () => {
  settings.reset();
  panelApi?.sync();
  cards.rerender();
  toast('Settings reset to defaults');
});
async function copy(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label} copied`);
  } catch {
    toast('Copy is blocked here. Select the text and copy it instead.');
  }
}
$('#copy-json').addEventListener('click', () => copy(settings.json(), 'Settings JSON'));
let toastT = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.hidden = true), 2400);
}

// ── tabs (routed on the hash so a tab can be linked) ────────────────────────
const TABS = ['sandbox', 'combat', 'cards', 'reference', 'prompt'];
function show(key) {
  if (!TABS.includes(key)) key = 'sandbox';
  document.querySelectorAll('[role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === key)));
  const is3D = key === 'combat' || key === 'sandbox';
  $('#viewport').hidden = !is3D;
  $('#cards').hidden = key !== 'cards';
  $('#prompt').hidden = key !== 'prompt';
  $('#reference').hidden = key !== 'reference';
  if (key === 'reference') reference.show();
  document.body.classList.toggle('doc', !is3D);
  if (key === 'cards') cards.show(); else cards.hide();
  if (key === 'prompt') renderPrompt();
  if (is3D && renderer) {
    if (!scenes[key]) scenes[key] = make[key]();
    active = scenes[key];
    activeKey = key;
    buildRail(active);
    resize();
  } else {
    active = null;
  }
}
document.querySelectorAll('[role=tab]').forEach((t) => t.addEventListener('click', () => {
  if (location.hash.slice(1) === t.dataset.tab) show(t.dataset.tab);
  else location.hash = t.dataset.tab;
}));
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
// ── prompt tab: the brief for the game repo, with live settings ─────────────
// phase 1: the engine and the cards · phase 2: the VFX director (capture, draw, make)
let promptPhase = 1;
const promptText = () => (promptPhase === 2 ? DIRECTOR : PROMPT.replace('{{SETTINGS_JSON}}', settings.json()) + '\n' + HUDSPEC);
document.querySelectorAll('[data-phase]').forEach((b) => b.addEventListener('click', () => {
  promptPhase = +b.dataset.phase;
  document.querySelectorAll('[data-phase]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  renderPrompt();
}));
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// inline markdown: `code` and **bold**
const inl = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
function renderPrompt() {
  const out = [];
  let list = null, code = null, table = null;
  const close = () => {
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (table) {
      const [head, , ...rows] = table;
      const cells = (r, tag) => r.split('|').slice(1, -1).map((c) => `<${tag}>${inl(c.trim())}</${tag}>`).join('');
      out.push(`<div class="ptable"><table><thead><tr>${cells(head, 'th')}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r, 'td')}</tr>`).join('')}</tbody></table></div>`);
      table = null;
    }
  };
  for (const line of promptText().split('\n')) {
    if (code !== null) {
      if (line.startsWith('```')) { out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; }
      else code.push(line);
      continue;
    }
    if (line.startsWith('```')) { close(); code = []; continue; }
    if (line.startsWith('|')) { if (list) { const l = table; table = null; close(); table = l; } (table ??= []).push(line); continue; }
    if (line.startsWith('# ')) { close(); out.push(`<h2>${inl(line.slice(2))}</h2>`); continue; }
    if (line.startsWith('## ')) { close(); out.push(`<h3>${inl(line.slice(3))}</h3>`); continue; }
    if (line.startsWith('### ')) { close(); out.push(`<h4>${inl(line.slice(4))}</h4>`); continue; }
    const m = line.match(/^(\s*)(?:-|\d+\.) (.*)$/);
    if (m) { if (table) close(); (list ??= []).push(`<li${m[1] ? ' class="sub"' : ''}>${inl(m[2])}</li>`); continue; }
    close();
    if (!line.trim()) continue;
    out.push(line.length < 40 && !/[.:]$/.test(line) ? `<h4>${inl(line)}</h4>` : `<p>${inl(line)}</p>`);
  }
  close();
  $('#prompt-body').innerHTML = out.join('');
}
$('#copy-prompt').addEventListener('click', () => copy(promptText(), 'Prompt'));
$('#copy-json-2').addEventListener('click', () => copy(settings.json(), 'Settings JSON'));

// ── input on the 3D view ────────────────────────────────────────────────────
let down = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!active) return;
  down = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  active.onPointerDown?.(e, canvas.getBoundingClientRect());
});
canvas.addEventListener('pointermove', (e) => active?.onPointerMove?.(e));
canvas.addEventListener('pointerup', (e) => {
  if (!active) return;
  active.onPointerUp?.(e);
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) active.onTap?.(e);
  down = null;
});

// ── loop ────────────────────────────────────────────────────────────────────
function resize() {
  if (!renderer || !active) return;
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  renderer.setSize(r.width, r.height, false);
  active.resize(r.width, r.height);
}
window.addEventListener('resize', resize);
const clock = new THREE.Clock();
renderer?.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (!active) return;
  active.update(dt);
  if (active.render) active.render(renderer);
  else {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.render(active.scene, active.camera);
  }
});

// Card text is measured with the real fonts, so wait for them before the first card render.
const faces = ['italic 700 20px "Chakra Petch"', '700 20px "Chakra Petch"', '600 10px "Chakra Petch"', 'italic 400 12px "Chakra Petch"', '400 12px Archivo', '600 12px Archivo'];
const fontsReady = document.fonts ? Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null))) : Promise.resolve();
Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2500))]).then(() => {
  cards.rerender();
});
show(location.hash.slice(1));

window.__lab = { settings, scenes };
