// The M3 tuning lab: Camera, Aim, Movement, every move, Combat feel, Dummies, Time and Presets.

import { CFG } from '../config.js';
import { createPanel } from './panel.js';
import { button, note, onConfigChange, segmented, slider, toggle } from './fields.js';
import { createPresets } from './presets.js';
import { stash } from '../core/settings.js';

const MOVES = [
  ['Light 1', 'light1'],
  ['Light 2', 'light2'],
  ['Light 3', 'light3'],
  ['Heavy lunge', 'heavy'],
  ['Dash-strike', 'special'],
];

export function createLab({ cameras, freefly, dummies }) {
  const panel = createPanel('Tuning lab · M3');
  onConfigChange(stash);

  const camera = panel.group('Camera');
  const projection = segmented({
    label: 'Projection',
    path: 'camera.projection',
    options: [
      { label: 'Perspective', value: 'perspective' },
      { label: 'Ortho', value: 'orthographic' },
    ],
    onChange: () => cameras.sync(),
  });
  const flyLabel = note('Follow camera · press F to inspect');
  const flyButton = button({
    label: 'Free-fly (F)',
    tone: 'wide',
    onClick: () => {
      freefly.toggle();
      syncFly();
    },
  });

  function syncFly() {
    flyLabel.textContent = freefly.active ? 'Free-fly: WASD / QE / drag to look' : 'Follow camera · press F to inspect';
    flyButton.classList.toggle('on', freefly.active);
  }

  camera.add(
    slider({ label: 'Pitch', path: 'camera.pitch', min: 10, max: 85, step: 1, decimals: 0 }),
    slider({ label: 'Field of view', path: 'camera.fov', min: 10, max: 70, step: 1, decimals: 0 }),
    slider({
      label: 'Distance',
      path: 'camera.distance',
      min: CFG.camera.distanceMin,
      max: CFG.camera.distanceMax,
      step: 0.5,
      decimals: 1,
    }),
    slider({ label: 'Follow lag', path: 'camera.lag', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Look-ahead', path: 'camera.lookAhead', min: 0, max: 3, step: 0.1, decimals: 1 }),
    projection,
    flyButton,
    flyLabel,
  );

  panel.group('Aim').add(
    toggle({ label: 'Turn with mouse', path: 'aim.faceCursor' }),
    slider({ label: 'Aim assist (°)', path: 'aim.assist', min: 0, max: 30, step: 1, decimals: 0 }),
    toggle({ label: 'Dash toward cursor (no input)', path: 'aim.dashTowardCursor' }),
    note('The hero turns toward the cursor at Turn speed, moving or standing. With this off he faces the movement direction.'),
    note('A dash always goes the way you are pressing. The toggle above only picks the line when no direction is held.'),
  );

  panel.group('Movement · Vagrant').add(
    slider({ label: 'Walk speed', path: 'vagrant.walkSpeed', min: 1, max: 10, step: 0.1, decimals: 1 }),
    slider({ label: 'Run speed (Shift)', path: 'vagrant.runSpeed', min: 3, max: 20, step: 0.1, decimals: 1 }),
    slider({ label: 'Acceleration', path: 'vagrant.accelTime', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Deceleration', path: 'vagrant.decelTime', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Turn speed', path: 'vagrant.turnRate', min: 1, max: 30, step: 0.5, decimals: 1 }),
    slider({ label: 'Input buffer', path: 'input.buffer', min: 0, max: 0.4, step: 0.01, decimals: 2 }),
    slider({ label: 'Dash distance', path: 'vagrant.dash.distance', min: 1, max: 15, step: 0.1, decimals: 1 }),
    slider({ label: 'Dash time', path: 'vagrant.dash.time', min: 0.05, max: 0.8, step: 0.01, decimals: 2 }),
    slider({ label: 'Dash cooldown', path: 'vagrant.dash.cooldown', min: 0, max: 2, step: 0.01, decimals: 2 }),
  );

  panel.group('Input').add(
    toggle({ label: 'Attacks on (T)', path: 'combat.attacksEnabled' }),
    note('Off, attack and dash-strike are eaten at the press, so walk, run and dash can be tested alone. Dash stays on.'),
    note('Walk by default, hold Shift to run. Jump (C) and block (Q) have no move yet.'),
  );

  for (const [label, id] of MOVES) {
    const group = panel.group(`Move · ${label}`, { open: false });
    const path = (field) => `moves.vagrant.${id}.${field}`;
    group.add(
      slider({ label: 'Startup (frames)', path: path('frames.startup'), min: 0, max: 40, step: 1, decimals: 0 }),
      slider({ label: 'Active (frames)', path: path('frames.active'), min: 0, max: 30, step: 1, decimals: 0 }),
      slider({ label: 'Recovery (frames)', path: path('frames.recovery'), min: 0, max: 40, step: 1, decimals: 0 }),
      slider({ label: 'Damage', path: path('damage'), min: 0, max: 60, step: 1, decimals: 0 }),
      slider({ label: 'Reach', path: path('hitbox.radius'), min: 0.5, max: 6, step: 0.1, decimals: 1 }),
      slider({ label: 'Arc (°)', path: path('hitbox.arc'), min: 20, max: 360, step: 5, decimals: 0 }),
      slider({ label: 'Travel (m)', path: path('move.distance'), min: 0, max: 6, step: 0.05, decimals: 2 }),
    );
    if (id === 'special') {
      group.add(slider({ label: 'Cooldown (s)', path: path('cooldown'), min: 0, max: 10, step: 0.1, decimals: 1 }));
    }
    if (id === 'heavy') {
      group.add(
        slider({ label: 'Hold to charge (s)', path: 'combat.heavyHold', min: 0.1, max: 1.5, step: 0.05, decimals: 2 }),
      );
    }
  }

  panel.group('Combat feel').add(
    slider({ label: 'Hitstop scale', path: 'combat.hitstopScale', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Shake scale', path: 'combat.shakeScale', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Knockback scale', path: 'combat.knockbackScale', min: 0, max: 2, step: 0.05, decimals: 2 }),
    slider({ label: 'Move while attacking', path: 'combat.attackMove', min: 0, max: 1, step: 0.05, decimals: 2 }),
    toggle({ label: 'Damage numbers', path: 'combat.damageNumbers' }),
    toggle({ label: 'Show hitboxes', path: 'combat.hitboxDisplay' }),
  );

  // The first look control: the rest of the Look lab arrives with the post chain's own passes.
  panel.group('Look · fog').add(
    slider({ label: 'Fog density', path: 'room.fogDensity', min: 0, max: 0.2, step: 0.002, decimals: 3 }),
    note('Haze starts 1/density metres out, full at twice that. 0 removes the pass.'),
  );

  panel.group('Effects').add(
    toggle({ label: 'Slashes', path: 'vfx.slash.enabled' }),
    slider({ label: 'Slash life (s)', path: 'vfx.slash.life', min: 0.05, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Slash thickness', path: 'vfx.slash.thickness', min: 0.05, max: 0.8, step: 0.01, decimals: 2 }),
    slider({ label: 'Slash opacity', path: 'vfx.slash.opacity', min: 0.1, max: 1, step: 0.01, decimals: 2 }),
    toggle({ label: 'Dash dust', path: 'vfx.dust.enabled' }),
    slider({ label: 'Dust life (s)', path: 'vfx.dust.life', min: 0.1, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Dust size', path: 'vfx.dust.size', min: 0.05, max: 0.6, step: 0.01, decimals: 2 }),
    slider({ label: 'Dust opacity', path: 'vfx.dust.opacity', min: 0.05, max: 1, step: 0.01, decimals: 2 }),
  );

  panel.group('Dummies').add(
    button({ label: 'Reset dummies', tone: 'wide', onClick: () => dummies.reset() }),
    note('Damage per hit and per second read bottom-left.'),
  );

  panel.group('Time').add(
    segmented({
      label: 'Speed',
      path: 'time.scale',
      options: [
        { label: '10%', value: 0.1 },
        { label: '25%', value: 0.25 },
        { label: '50%', value: 0.5 },
        { label: '100%', value: 1 },
      ],
    }),
    note('Slow motion scales movement, moves and the camera together.'),
  );

  const presets = createPresets({
    refresh: () => {
      panel.refresh();
      cameras.sync();
    },
  });
  panel.group('Presets').add(presets.element);

  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Backquote') panel.toggle();
    if (event.code === 'KeyT') {
      CFG.combat.attacksEnabled = !CFG.combat.attacksEnabled;
      panel.refresh();
      stash();
    }
  });

  return { syncFly };
}
