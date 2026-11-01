// The tuning lab's feel groups (built by lab.js once main.js hands over the players): the global feel
// multipliers and toggles, the feel presets with the one-key A/B against "Original", each character's
// movement and reaction, and every move's frame data with a live timeline of the move as it plays.
//
// Every slider writes CFG and lands on the next tick or the next swing (moveset.js rebuilds a move on every
// start); nothing here needs a reload. "Reload files" fetches presets/feel/*.json again, so a preset edited
// by hand in the repo is hot-reloaded.

import { CFG } from '../config.js';
import { applyPatch, cloneValue } from '../core/patch.js';
import { stash } from '../core/settings.js';
import { FEEL_PRESETS, feelOf } from '../feel/feelPresets.js';
import { button, note, segmented, slider, toggle } from './fields.js';

const FEEL_MOVES = [
  ['Cut · horizontal', 'light1'],
  ['Cut · overhead', 'light3'],
  ['Cut · finisher', 'light4'],
  ['String', 'special'],
];

const FEEL_COLOURS = { startup: '#c99a3c', active: '#e8475a', recovery: '#59606e', follow: '#8a93a6', combo: '#5fd38a', roll: '#3cd6ff', attack: '#b689ff', hit: '#ffffff', now: '#ffe14d' };

// One move's timeline, drawn on a canvas: the phases to scale, the cancel ticks (combo green, roll blue,
// other attacks violet), the hit events (white) and, while the move plays, where it is (yellow).
function feelTimeline(character, id, frameNow) {
  const canvas = document.createElement('canvas');
  canvas.width = 260;
  canvas.height = 46;
  canvas.style.cssText = 'width:100%;height:46px;display:block;margin:4px 0;background:#0c0e13;border-radius:3px';
  const g = canvas.getContext('2d');
  let lastKey = '';
  function draw() {
    const move = CFG.moves[character]?.[id];
    if (!move) return;
    const f = move.frames;
    const total = Math.max(1, f.startup + f.active + f.recovery);
    const now = frameNow(id);
    const key = JSON.stringify([f, move.cancel, move.hits?.map((h) => h.at), now]);
    if (key === lastKey) return;
    lastKey = key;
    const w = canvas.width;
    const x = (tick) => 4 + ((w - 8) * tick) / total;
    g.clearRect(0, 0, w, canvas.height);
    const bar = (from, to, colour) => {
      g.fillStyle = colour;
      g.fillRect(x(from), 8, Math.max(1, x(to) - x(from)), 14);
    };
    bar(0, f.startup, FEEL_COLOURS.startup);
    bar(f.startup, f.startup + f.active, FEEL_COLOURS.active);
    bar(f.startup + f.active, total, FEEL_COLOURS.recovery);
    if (f.follow > 0) bar(total - f.follow, total, FEEL_COLOURS.follow);
    for (const h of move.hits ?? []) {
      g.fillStyle = FEEL_COLOURS.hit;
      g.fillRect(x(f.startup + Number(h.at ?? 0)) - 1, 4, 2, 22);
    }
    const marks = [['combo', 26], ['roll', 32], ['attack', 38]];
    g.font = '9px monospace';
    for (const [kind, y] of marks) {
      const at = move.cancel?.[kind];
      if (typeof at !== 'number' || at >= total) continue;
      g.fillStyle = FEEL_COLOURS[kind];
      g.fillRect(x(at), y, x(total) - x(at), 4);
      g.fillText(kind[0], x(at) - 7, y + 5);
    }
    g.fillStyle = '#9aa3b5';
    g.fillText(`${f.startup}/${f.active}/${f.recovery} · ${total}t`, 4, 46 - 2);
    if (now !== null) {
      g.fillStyle = FEEL_COLOURS.now;
      g.fillRect(x(now) - 1, 0, 3, 26);
    }
  }
  draw();
  return { canvas, draw };
}

export function createFeelLab({ panel, players, notify = () => {} }) {
  const hero = players?.[0]?.hero ?? null;
  const frameNow = (id) => (hero?.state.move === id ? hero.state.frame : null);
  const refresh = () => {
    panel.refresh();
    notify();
    stash();
  };

  // ---- Presets and A/B -------------------------------------------------------------------------------------
  const status = note('Snappy (shipped)', 'status');
  let held = null;
  let showing = 'Snappy';
  const loadPreset = (name, patch) => {
    applyPatch(CFG, cloneValue(patch));
    showing = name;
    status.textContent = `${name}${held ? ' · B returns to your tuning' : ''}`;
    refresh();
  };
  // B: the tuning as it stands against "Original", and back.
  function swapOriginal() {
    if (held) {
      const back = held;
      held = null;
      loadPreset('Your tuning', back);
    } else {
      held = feelOf(CFG);
      loadPreset('Original', FEEL_PRESETS.Original());
    }
  }
  const files = {};
  async function reloadFiles() {
    const loaded = [];
    for (const name of ['snappy', 'original', 'custom']) {
      try {
        const response = await fetch(`presets/feel/${name}.json`, { cache: 'no-store' });
        if (response.ok) {
          files[name] = await response.json();
          loaded.push(name);
        }
      } catch {
        // No file: the built-in stands.
      }
    }
    status.textContent = loaded.length ? `files: ${loaded.join(', ')}` : 'no preset files found under presets/feel/';
    return loaded;
  }
  function exportFeel() {
    const blob = new Blob([JSON.stringify(feelOf(CFG), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'custom.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    status.textContent = 'exported custom.json — put it in presets/feel/ to keep it';
  }
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.style.display = 'none';
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    if (!file) return;
    try {
      loadPreset(file.name, JSON.parse(await file.text()));
    } catch (error) {
      status.textContent = `could not read ${file.name}: ${error.message}`;
    }
    picker.value = '';
  });

  panel.group('Feel · presets', { top: true }).add(
    status,
    button({ label: 'Snappy (shipped)', tone: 'wide', onClick: () => { held = null; loadPreset('Snappy', FEEL_PRESETS.Snappy()); } }),
    button({ label: 'Original (before the pass)', tone: 'wide', onClick: () => { held = null; loadPreset('Original', FEEL_PRESETS.Original()); } }),
    button({ label: 'A/B against Original (B)', tone: 'wide', onClick: swapOriginal }),
    button({ label: 'Export feel JSON', tone: 'wide', onClick: exportFeel }),
    button({ label: 'Load feel JSON…', tone: 'wide', onClick: () => picker.click() }),
    button({
      label: 'Reload files (presets/feel)',
      tone: 'wide',
      onClick: async () => {
        const loaded = await reloadFiles();
        const name = loaded.includes('custom') ? 'custom' : showing === 'Original' ? 'original' : 'snappy';
        if (files[name]) loadPreset(`${name}.json`, files[name]);
      },
    }),
    picker,
    note('Only the feel is in a feel preset: moves, movement, buffers, hit feedback, reactions. B swaps between what you have tuned and Original; press it again to come back.'),
  );

  // ---- Global ------------------------------------------------------------------------------------------------
  panel.group('Feel · global', { top: true }).add(
    slider({ label: 'Snappiness ×', path: 'feel.snappiness', min: 0.5, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Hitstop ×', path: 'combat.hitstopScale', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Shake ×', path: 'combat.shakeScale', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Screen shake (accessibility)', path: 'feel.screenShake', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Knockback ×', path: 'combat.knockbackScale', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Vibration ×', path: 'feel.vibrateScale', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Zoom punch ×', path: 'feel.zoomScale', min: 0, max: 3, step: 0.05, decimals: 2 }),
    segmented({ label: 'Game speed', path: 'time.scale', options: [{ label: '25%', value: 0.25 }, { label: '50%', value: 0.5 }, { label: '100%', value: 1 }] }),
    toggle({ label: 'Hitstop', path: 'feel.hitstop' }),
    toggle({ label: 'Target vibration', path: 'feel.vibrate' }),
    toggle({ label: 'Flash', path: 'feel.flash' }),
    toggle({ label: 'Knockback', path: 'feel.knockback' }),
    toggle({ label: 'Squash pop', path: 'feel.squash' }),
    toggle({ label: 'Enemy reaction', path: 'feel.reaction' }),
    toggle({ label: 'Camera shake', path: 'feel.shake' }),
    toggle({ label: 'Zoom punch', path: 'feel.zoom' }),
    toggle({ label: 'Finisher slow-down', path: 'feel.slowmo' }),
    toggle({ label: 'Interpolate (>60 Hz screens)', path: 'feel.interpolate' }),
    slider({ label: 'Flash fade (ticks)', path: 'feel.flashFade', min: 0, max: 8, step: 1, decimals: 0 }),
    slider({ label: 'Vibrate flip (ticks)', path: 'feel.vibrateRate', min: 1, max: 4, step: 1, decimals: 0 }),
    slider({ label: 'Knockback (ticks)', path: 'feel.knockbackTicks', min: 1, max: 20, step: 1, decimals: 0 }),
    slider({ label: 'Squash amount', path: 'feel.squashAmount', min: 0, max: 0.3, step: 0.01, decimals: 2 }),
    slider({ label: 'Squash (ticks)', path: 'feel.squashTicks', min: 1, max: 20, step: 1, decimals: 0 }),
    note('Snappiness divides every startup and recovery (not the active frames). Every toggle here switches that feedback off for every move; each move\'s own amounts are in its group.'),
  );

  // ---- The ground's answer (vfx/groundForce.js) ---------------------------------------------------------------
  panel.group('Feel · ground force', { top: true }).add(
    toggle({ label: 'Ground answers blows', path: 'ground.on' }),
    slider({ label: 'Force ×', path: 'ground.strength', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Ring reach ×', path: 'ground.reach', min: 0.4, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Ring radius (m)', path: 'ground.radius', min: 0.5, max: 6, step: 0.1, decimals: 1 }),
    slider({ label: 'Grass bend', path: 'ground.grass', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Smoke shove', path: 'ground.smoke', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Dust puffs', path: 'ground.dust', min: 0, max: 6, step: 1, decimals: 0 }),
    slider({ label: 'Force · cut landing', path: 'ground.force.hit', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Force · heavy cut', path: 'ground.force.heavy', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Force · blow on you', path: 'ground.force.hurt', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Force · blow blocked', path: 'ground.force.block', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Force · body going down', path: 'ground.force.fall', min: 0, max: 4, step: 0.05, decimals: 2 }),
    note('Every impact puts one ring of force into the turf where it lands: the blades bend away and spring back, the ground smoke is shoved out along the ring, a little dust comes up. It runs while the bodies are frozen in hitstop, so the ring opens over the pause. A blocked blow is weighted heavier than one that landed, and a body going down is the heaviest thing here. The same gust bends the trees and bushes, so the canopies answer a body dropping in the grass.'),
  );

  // ---- Attacks on / off --------------------------------------------------------------------------------------
  panel.group('Feel · attacks on', { top: true }).add(
    toggle({ label: 'Cut · horizontal', path: 'combat.allow.light1' }),
    toggle({ label: 'Cut · overhead', path: 'combat.allow.light3' }),
    toggle({ label: 'Cut · finisher', path: 'combat.allow.light4' }),
    toggle({ label: 'String (hold attack)', path: 'combat.allow.special' }),
    note('Switch attacks off to try one at a time. The chain steps over a cut that is off; with only one cut on, every click is that cut.'),
    slider({ label: 'String hold (ticks)', path: 'combat.stringHold', min: 6, max: 40, step: 1, decimals: 0 }),
  );

  // ---- Guard (right button held) -----------------------------------------------------------------------------
  panel.group('Feel · guard', { top: true }).add(
    slider({ label: 'Raise (ticks)', path: 'vagrant.block.raise', min: 1, max: 12, step: 1, decimals: 0 }),
    slider({ label: 'Blocks from (ticks up)', path: 'vagrant.block.holdFrom', min: 0, max: 12, step: 1, decimals: 0 }),
    slider({ label: 'Move while guarding ×', path: 'vagrant.block.move', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Front arc (°)', path: 'vagrant.block.arc', min: 60, max: 360, step: 5, decimals: 0 }),
    slider({ label: 'Deflect window (ticks)', path: 'vagrant.block.deflectWindow', min: 0, max: 30, step: 1, decimals: 0 }),
    slider({ label: 'Deflect hitstop (ticks)', path: 'vagrant.block.deflectHitstop', min: 0, max: 20, step: 1, decimals: 0 }),
    slider({ label: 'Pose · clip time', path: 'vagrant.model.guard.at', min: 0, max: 1, step: 0.01, decimals: 2 }),
    note('A blow that arrives within the deflect window of the key going down is a perfect deflect: no damage either way, but the blade rings and the Creep is thrown out of its swing. The window has to be longer than "blocks from", or the guard is only ever a block; 0 turns the deflect off.'),
  );

  // ---- Stamina (the breath the guard is paid out of) ---------------------------------------------------------
  panel.group('Feel · stamina', { top: true }).add(
    slider({ label: 'Block costs', path: 'vagrant.stamina.blockCost', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: '… + per damage', path: 'vagrant.stamina.blockPerDamage', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Deflect costs', path: 'vagrant.stamina.deflectCost', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: '… + per damage', path: 'vagrant.stamina.deflectPerDamage', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'A blow landing costs', path: 'vagrant.stamina.hitCost', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: '… + per damage', path: 'vagrant.stamina.hitPerDamage', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'A cut costs', path: 'vagrant.stamina.attackCost', min: 0, max: 30, step: 1, decimals: 0 }),
    slider({ label: 'A finisher costs', path: 'vagrant.stamina.attackHeavyCost', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'A roll costs', path: 'vagrant.stamina.rollCost', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Heavy blow ×', path: 'vagrant.stamina.heavyScale', min: 0.5, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Comes back (per second)', path: 'vagrant.stamina.regen', min: 0, max: 60, step: 1, decimals: 0 }),
    slider({ label: 'After (seconds)', path: 'vagrant.stamina.regenDelay', min: 0, max: 6, step: 0.05, decimals: 2 }),
    slider({ label: 'After a blow lands (s)', path: 'vagrant.stamina.hitRegenDelay', min: 0, max: 4, step: 0.05, decimals: 2 }),
    slider({ label: 'Guard back at (share)', path: 'vagrant.stamina.recoverShare', min: 0, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Guard locked after a break (ticks)', path: 'vagrant.stamina.breakStun', min: 0, max: 60, step: 1, decimals: 0 }),
    note('A stopped blow spends the breath, a turned one spends far less, and a blow that lands takes the wind out of the body — a third of the pool from one Creep blow, and nothing comes back for a beat after it. At zero the guard breaks: the blade drops, the body is open for the break stun, and nothing raises the guard again until the pool is back to its recover share. The ceiling is the deck\'s STAM, so it is a card that makes the tank bigger.'),
  );

  // ---- Taking a blow (the body's reaction) --------------------------------------------------------------------
  panel.group('Feel · taking a blow', { top: true }).add(
    slider({ label: 'Flinch (ticks, light)', path: 'vagrant.react.flinchTicks', min: 0, max: 60, step: 1, decimals: 0 }),
    slider({ label: 'Stagger (ticks, heavy)', path: 'vagrant.react.staggerTicks', min: 0, max: 90, step: 1, decimals: 0 }),
    slider({ label: 'Takes the body in (ticks)', path: 'vagrant.react.blendIn', min: 1, max: 12, step: 1, decimals: 0 }),
    slider({ label: 'Hands it back in (ticks)', path: 'vagrant.react.blendOut', min: 1, max: 20, step: 1, decimals: 0 }),
    slider({ label: 'Going down in (ticks)', path: 'vagrant.react.deathTicks', min: 4, max: 90, step: 1, decimals: 0 }),
    slider({ label: 'Falls (degrees)', path: 'vagrant.react.deathFall', min: 0, max: 100, step: 1, decimals: 0 }),
    slider({ label: 'Down for (seconds)', path: 'vagrant.react.downSeconds', min: 0.5, max: 8, step: 0.1, decimals: 1 }),
    slider({ label: 'Gets up with (share)', path: 'vagrant.react.reviveShare', min: 0.05, max: 1, step: 0.05, decimals: 2 }),
    slider({ label: 'Gets up in (ticks)', path: 'vagrant.react.riseTicks', min: 4, max: 90, step: 1, decimals: 0 }),
    note('A blow that lands plays the react clip over the whole body: a light one is a flinch, a heavy one a stagger, and the body cannot act until the pose lets go of it. On zero health it holds the pose doubled over while it tips forward about its feet and lies there for a beat, then gets up with part of its health back — the run goes on; the shrine is still what rebuilds the deck. The clip is the `stagger` slot (Feel · clips); there is no death clip yet, so the role falls back to it.'),
  );

  // ---- Turning to the cursor ---------------------------------------------------------------------------------
  panel.group('Feel · turning', { top: true }).add(
    toggle({ label: 'Face the cursor', path: 'aim.faceCursor' }),
    slider({ label: 'Turn rate (°/s, 0 snaps)', path: 'aim.turn.rate', min: 0, max: 1800, step: 20, decimals: 0 }),
    slider({ label: 'Deadzone (°)', path: 'aim.turn.deadzone', min: 0, max: 45, step: 1, decimals: 0 }),
    slider({ label: 'Delay (ms)', path: 'aim.turn.delay', min: 0, max: 400, step: 10, decimals: 0, scale: 0.001 }),
    slider({ label: 'Ease in and out (s)', path: 'aim.turn.accel', min: 0, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Free cone standing (°)', path: 'aim.turn.freeAngle', min: 20, max: 180, step: 5, decimals: 0 }),
    note('The body turns to the cursor instead of snapping to it. The aim has to hold outside the deadzone for the delay before the body starts, then it leans up to the rate and settles into the aim over the ease. Standing still it only turns inside the free cone from where its feet are planted; past that it has to move, and running turns it all the way round at full rate. A rate of 0 is the old snap. An attack still takes the facing at once — the cut goes where the cursor is.'),
  );

  // ---- Overlays ----------------------------------------------------------------------------------------------
  panel.group('Feel · overlays', { top: true }).add(
    toggle({ label: 'Meters and input buffer', path: 'debug.meters' }),
    toggle({ label: 'Hitbox', path: 'combat.hitboxDisplay' }),
    toggle({ label: 'Hurtboxes', path: 'debug.hurtboxes' }),
    note('The meters (bottom left) show press → response and hit → reaction latency in ticks, the last move\'s frames as played, the locomotion numbers and every press waiting in the buffer. P pauses, . steps one tick.'),
  );

  // ---- Characters --------------------------------------------------------------------------------------------
  panel.group('Feel · Vagrant movement', { top: true }).add(
    toggle({ label: 'Face the cursor', path: 'aim.faceCursor' }),
    slider({ label: 'Run turn (rad/s)', path: 'vagrant.turnRate', min: 2, max: 60, step: 1, decimals: 0 }),
    slider({ label: 'Run turn ease (s)', path: 'vagrant.turnEase', min: 0, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Accelerate (s)', path: 'vagrant.accelTime', min: 0, max: 0.4, step: 0.01, decimals: 2 }),
    slider({ label: 'Stop (s)', path: 'vagrant.decelTime', min: 0, max: 0.4, step: 0.01, decimals: 2 }),
    slider({ label: 'Sprint accelerate (s)', path: 'vagrant.sprintAccelTime', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Strafe speed ×', path: 'vagrant.strafeSpeed', min: 0.4, max: 1.2, step: 0.01, decimals: 2 }),
    slider({ label: 'Backpedal speed ×', path: 'vagrant.backSpeed', min: 0.4, max: 1.2, step: 0.01, decimals: 2 }),
    segmented({ label: 'Sprint faces', path: 'vagrant.sprintFacing', options: [{ label: 'Run', value: 'move' }, { label: 'Mouse', value: 'mouse' }] }),
    slider({ label: 'Leg twist (ticks)', path: 'vagrant.twist.ticks', min: 0.5, max: 12, step: 0.5, decimals: 1 }),
    slider({ label: 'Legs run backwards past (°)', path: 'vagrant.twist.backAt', min: 90, max: 170, step: 5, decimals: 0 }),
    slider({ label: 'Run pace ×', path: 'vagrant.model.runRate', min: 0.5, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Stride swing ×', path: 'vagrant.model.swing', min: 0.8, max: 1.8, step: 0.05, decimals: 2 }),
    slider({ label: 'Knee swing ×', path: 'vagrant.model.kneeSwing', min: 0.8, max: 1.5, step: 0.05, decimals: 2 }),
    slider({ label: 'Cut → cut travel (× startup)', path: 'vagrant.model.chainBlend', min: 0, max: 1.5, step: 0.05, decimals: 2 }),
    slider({ label: 'Roll (ticks)', path: 'vagrant.roll.ticks', min: 8, max: 50, step: 1, decimals: 0 }),
    slider({ label: 'Roll distance (m)', path: 'vagrant.roll.distance', min: 1, max: 10, step: 0.1, decimals: 1 }),
    slider({ label: 'Roll untouchable from', path: 'vagrant.roll.invuln.0', min: 0, max: 20, step: 1, decimals: 0 }),
    slider({ label: 'Roll untouchable to', path: 'vagrant.roll.invuln.1', min: 0, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Roll → attack from', path: 'vagrant.roll.attackFrom', min: 0, max: 50, step: 1, decimals: 0 }),
    slider({ label: 'Roll cooldown (s)', path: 'vagrant.roll.cooldown', min: 0, max: 2, step: 0.01, decimals: 2 }),
    slider({ label: 'Buffer · attack (ticks)', path: 'input.bufferTicks.attack', min: 1, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Buffer · string (ticks)', path: 'input.bufferTicks.special', min: 1, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Buffer · roll (ticks)', path: 'input.bufferTicks.dash', min: 1, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Cut flows into next (ticks)', path: 'combat.chainOverlap', min: 0, max: 12, step: 1, decimals: 0 }),
    slider({ label: 'Breath between cuts (ticks)', path: 'combat.chainDelay', min: 0, max: 30, step: 1, decimals: 0 }),
    slider({ label: 'Combo window (s)', path: 'combat.comboWindow', min: 0.05, max: 1, step: 0.01, decimals: 2 }),
    toggle({ label: 'Cuts play to the end (queue)', path: 'combat.queue' }),
    slider({ label: 'Queue depth', path: 'combat.queueDepth', min: 1, max: 4, step: 1, decimals: 0 }),
    toggle({ label: 'Roll cancels anything', path: 'combat.rollCancels' }),
    note('All in 60 Hz ticks unless marked. Strafe and backpedal are shares of the forward pace; the legs twist toward the run under a chest that stays on the cursor, and run backwards past the angle above.'),
  );

  panel.group('Feel · Creep reaction', { top: true }).add(
    slider({ label: 'Poise', path: 'creep.react.poise', min: 0, max: 100, step: 1, decimals: 0 }),
    slider({ label: 'Poise back (/s)', path: 'creep.react.poiseRegen', min: 0, max: 100, step: 1, decimals: 0 }),
    slider({ label: 'Mass (÷ shove)', path: 'creep.react.mass', min: 0.2, max: 5, step: 0.1, decimals: 1 }),
    slider({ label: 'Lean (rad)', path: 'creep.react.lean', min: 0, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Lean back (ticks)', path: 'creep.react.leanTicks', min: 1, max: 30, step: 1, decimals: 0 }),
    slider({ label: 'Flinch starts at (s)', path: 'creep.react.clipStart', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Flinch weight', path: 'creep.react.clipWeight', min: 0, max: 1.5, step: 0.05, decimals: 2 }),
    slider({ label: 'Held · flinch (ticks)', path: 'creep.react.ticks.flinch', min: 0, max: 60, step: 1, decimals: 0 }),
    slider({ label: 'Held · stagger (ticks)', path: 'creep.react.ticks.stagger', min: 0, max: 90, step: 1, decimals: 0 }),
    slider({ label: 'Hero hitstop (ticks)', path: 'combat.playerHit.hitstop', min: 0, max: 20, step: 1, decimals: 0 }),
    note('Every hit shows on its tick (flash, shake, lean, flinch). Poise decides whether it also stops what the Creep is doing: each hit spends its event\'s poise.'),
  );
  panel.group('Feel · Creep swing', { top: true }).add(
    slider({ label: 'Swing lands at (frame)', path: 'creep.swing.contactFrame', min: 1, max: 90, step: 1, decimals: 0 }),
    slider({ label: 'Swing arc (deg)', path: 'creep.swing.arc', min: 40, max: 360, step: 5, decimals: 0 }),
    slider({ label: 'Deflect · reels it for (ticks)', path: 'creep.deflect.ticks', min: 0, max: 90, step: 1, decimals: 0 }),
    slider({ label: 'Deflect · stands it off (s)', path: 'creep.deflect.cooldown', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Between swings (s)', path: 'creep.cooldown', min: 0, max: 3, step: 0.05, decimals: 2 }),
    note('The frame the SWINGING hand comes round on, not a share of the clip and not the wind-up\'s pass: the clip carries one hand out across the front while the other is drawn back, and the blow is the drawn-back hand coming through (frame 39 of 75, the left hand). The hit comes on the first tick the playhead reaches it, on whatever is inside the arc and the Creep\'s reach from where it stands. .nullrouter/tools/creep-swing-frame.mjs prints every pass through the front on the clip in place.'),
    note('How often it swings: the clip runs its whole 2.5 s (the blow lands 1.3 s into it) and then "Between swings" passes, so a blow comes every 3.1 s. What keeps a held guard from paying for itself is the arithmetic, not the wait alone: the breath gets (3.1 s − "After (seconds)") × "Comes back" between blows, about 15 points against a ~30-point block. Raising "Comes back" or lowering "Block costs" past that break-even makes blocking free and the guard never breaks.'),
  );

  // ---- Moves -------------------------------------------------------------------------------------------------
  const timelines = [];
  for (const [label, id] of FEEL_MOVES) {
    const path = (field) => `moves.vagrant.${id}.${field}`;
    const group = panel.group(`Feel · move · ${label}`);
    const line = feelTimeline('vagrant', id, frameNow);
    timelines.push(line);
    const move = CFG.moves.vagrant[id];
    group.add(
      line.canvas,
      note('Amber startup · red active · grey recovery (light: follow-through) · white hits · bars from each cancel tick: c combo, r roll, a attack · yellow: now.'),
      slider({ label: 'Startup', path: path('frames.startup'), min: 0, max: 40, step: 1, decimals: 0 }),
      slider({ label: 'Active', path: path('frames.active'), min: 1, max: 30, step: 1, decimals: 0 }),
      slider({ label: 'Recovery', path: path('frames.recovery'), min: 0, max: 50, step: 1, decimals: 0 }),
      slider({ label: 'Follow-through (run cancels)', path: path('frames.follow'), min: 0, max: 30, step: 1, decimals: 0 }),
      slider({ label: 'Cancel · combo (whiff)', path: path('cancel.combo'), min: 0, max: 60, step: 1, decimals: 0 }),
      slider({ label: 'Cancel · roll', path: path('cancel.roll'), min: 0, max: 60, step: 1, decimals: 0 }),
      slider({ label: 'Cancel · other attack', path: path('cancel.attack'), min: 0, max: 60, step: 1, decimals: 0 }),
      slider({ label: 'Damage', path: path('damage'), min: 0, max: 60, step: 1, decimals: 0 }),
      slider({ label: 'Reach (m)', path: path('hitbox.radius'), min: 0.5, max: 6, step: 0.1, decimals: 1 }),
      slider({ label: 'Arc (°)', path: path('hitbox.arc'), min: 20, max: 360, step: 5, decimals: 0 }),
      slider({ label: 'Step in (m)', path: path('move.distance'), min: 0, max: 6, step: 0.05, decimals: 2 }),
      slider({ label: 'Magnet range (m)', path: path('magnet.range'), min: 0, max: 10, step: 0.1, decimals: 1 }),
      slider({ label: 'Magnet cone (°)', path: path('magnet.cone'), min: 0, max: 180, step: 5, decimals: 0 }),
      slider({ label: 'Magnet most (m)', path: path('magnet.max'), min: 0, max: 8, step: 0.1, decimals: 1 }),
      slider({ label: 'Run kept · startup', path: path('steer.0'), min: 0, max: 1, step: 0.05, decimals: 2 }),
      slider({ label: 'Run kept · active', path: path('steer.1'), min: 0, max: 1, step: 0.05, decimals: 2 }),
      slider({ label: 'Run kept · recovery', path: path('steer.2'), min: 0, max: 1, step: 0.05, decimals: 2 }),
    );
    (move.hits ?? []).forEach((hit, index) => {
      const h = (field) => path(`hits.${index}.${field}`);
      const tag = move.hits.length > 1 ? `Hit ${index + 1} · ` : 'Hit · ';
      group.add(
        slider({ label: `${tag}at (active tick)`, path: h('at'), min: 0, max: 20, step: 1, decimals: 0 }),
        slider({ label: `${tag}hitstop`, path: h('hitstop'), min: 0, max: 30, step: 1, decimals: 0 }),
        slider({ label: `${tag}knockback (m)`, path: h('knockback'), min: 0, max: 5, step: 0.05, decimals: 2 }),
        segmented({ label: `${tag}reaction`, path: h('reaction'), options: [{ label: 'Flinch', value: 'flinch' }, { label: 'Stagger', value: 'stagger' }, { label: 'Launch', value: 'launch' }] }),
        slider({ label: `${tag}shake (m)`, path: h('shake'), min: 0, max: 0.4, step: 0.005, decimals: 3 }),
        slider({ label: `${tag}shake (ticks)`, path: h('shakeTicks'), min: 1, max: 20, step: 1, decimals: 0 }),
        slider({ label: `${tag}zoom`, path: h('zoom'), min: 0, max: 0.12, step: 0.005, decimals: 3 }),
        slider({ label: `${tag}flash (ticks)`, path: h('flash'), min: 0, max: 8, step: 1, decimals: 0 }),
        slider({ label: `${tag}vibrate (m)`, path: h('vibrate'), min: 0, max: 0.2, step: 0.005, decimals: 3 }),
        slider({ label: `${tag}slow-down scale`, path: h('slowmo.0'), min: 0.1, max: 1, step: 0.05, decimals: 2 }),
        slider({ label: `${tag}slow-down (ticks)`, path: h('slowmo.1'), min: 0, max: 30, step: 1, decimals: 0 }),
        slider({ label: `${tag}poise damage`, path: h('poise'), min: 0, max: 100, step: 1, decimals: 0 }),
      );
    });
    const a = (field) => path(`anim.${field}`);
    if (move.anim?.marks) {
      group.add(
        slider({ label: 'Clip · active from (share)', path: a('marks.0'), min: 0, max: 1, step: 0.01, decimals: 2 }),
        slider({ label: 'Clip · active to (share)', path: a('marks.1'), min: 0, max: 1, step: 0.01, decimals: 2 }),
      );
    } else {
      group.add(
        slider({ label: 'Clip · wind-up (s before strike)', path: a('windup'), min: 0.05, max: 1, step: 0.01, decimals: 2 }),
        slider({ label: 'Clip · follow (s after strike)', path: a('follow'), min: 0.05, max: 1.2, step: 0.01, decimals: 2 }),
        slider({ label: 'Clip · strike span (s)', path: a('span'), min: 0.02, max: 0.4, step: 0.01, decimals: 2 }),
      );
    }
    group.add(
      slider({ label: 'Hold anticipation (share)', path: a('hold'), min: 0, max: 0.8, step: 0.05, decimals: 2 }),
      segmented({ label: 'Startup ease', path: a('startEase'), options: [{ label: 'Lin', value: 'linear' }, { label: 'Out', value: 'out' }, { label: 'In', value: 'in' }] }),
      slider({ label: 'Step · startup (ticks/pose)', path: a('stepStartup'), min: 1, max: 4, step: 1, decimals: 0 }),
      slider({ label: 'Step · strike (ticks/pose)', path: a('stepActive'), min: 1, max: 4, step: 1, decimals: 0 }),
      slider({ label: 'Lead · strike (ticks)', path: a('leadActive'), min: 0, max: 3, step: 0.5, decimals: 1 }),
      slider({ label: 'Step · recovery (ticks/pose)', path: a('stepRecovery'), min: 1, max: 4, step: 1, decimals: 0 }),
      segmented({ label: 'Recovery ease', path: a('recoveryEase'), options: [{ label: 'Lin', value: 'linear' }, { label: 'Out', value: 'out' }, { label: 'In', value: 'in' }] }),
      slider({ label: 'Follow-through played (share)', path: a('cut'), min: 0.2, max: 1, step: 0.05, decimals: 2 }),
      slider({ label: 'Blend in (ticks)', path: a('blendIn'), min: 0, max: 10, step: 1, decimals: 0 }),
      slider({ label: 'Blend out (ticks)', path: a('blendOut'), min: 0, max: 20, step: 1, decimals: 0 }),
    );
  }
  setInterval(() => {
    for (const line of timelines) if (line.canvas.offsetParent) line.draw();
  }, 50);

  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'KeyB') swapOriginal();
  });
  // The A/B swap is a comparison, never a save: the tuning it stands in for is put back before the page
  // writes its settings on the way out.
  window.addEventListener('beforeunload', () => {
    if (held) applyPatch(CFG, held);
  });

  return {
    swapOriginal,
    get showing() {
      return held ? 'Original' : showing;
    },
  };
}
