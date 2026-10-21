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

export function createLab({ cameras, freefly, dummies, post }) {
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

  // The first look controls: the rest arrive as each post pass lands.
  const shafts = panel.group('Look · shafts');
  const stepsNote = note('March 24 steps', 'status');
  shafts.add(
    slider({ label: 'Key shaft strength', path: 'post.shafts.keyStrength', min: 0, max: 1, step: 0.01 }),
    slider({ label: 'Key shaft width (deg)', path: 'post.shafts.keyAngle', min: 1, max: 40, step: 0.5, decimals: 1 }),
    slider({ label: 'Key shaft reach (m)', path: 'post.shafts.keyReach', min: 4, max: 60, step: 0.5, decimals: 1 }),
    slider({ label: 'Brazier shaft strength', path: 'post.shafts.brazierStrength', min: 0, max: 1, step: 0.01 }),
    slider({ label: 'Brazier shaft width (deg)', path: 'post.shafts.brazierAngle', min: 1, max: 40, step: 0.5, decimals: 1 }),
    slider({ label: 'Brazier shaft reach (m)', path: 'post.shafts.brazierReach', min: 1, max: 20, step: 0.1, decimals: 1 }),
    slider({ label: 'Brazier shaft tilt (deg)', path: 'post.shafts.brazierTilt', min: 0, max: 90, step: 1 }),
    slider({ label: 'Brazier lean toward x', path: 'post.shafts.brazierAim.0', min: -12, max: 12, step: 0.2, decimals: 1 }),
    slider({ label: 'Brazier lean toward z', path: 'post.shafts.brazierAim.1', min: -12, max: 12, step: 0.2, decimals: 1 }),
    slider({ label: 'Shaft shadows', path: 'post.shafts.shadow', min: 0, max: 1, step: 0.01 }),
    slider({ label: 'Shaft noise scale', path: 'post.shafts.noiseScale', min: 0, max: 4, step: 0.05 }),
    slider({ label: 'Shaft drift speed', path: 'post.shafts.noiseSpeed', min: 0, max: 3, step: 0.05 }),
    stepsNote,
    note('Strength 0 on both removes the cones; fog stays. Width is the cone half-angle, so wide is a pool and narrow is a beam. Shaft shadows let a dummy or the hero cut the key beam; 0 is pure air light.'),
  );

  panel.group('Look · fog').add(
    slider({ label: 'Fog density', path: 'room.fogDensity', min: 0, max: 0.2, step: 0.002, decimals: 3 }),
    note('Haze starts 1/density metres out, full at twice that. 0 leaves the cones, if any, alone on the frame.'),
  );

  panel.group('Look · bloom').add(
    slider({ label: 'Bloom strength', path: 'post.bloom.strength', min: 0, max: 2, step: 0.01, decimals: 2 }),
    slider({ label: 'Bloom threshold (display)', path: 'post.bloom.threshold', min: 0, max: 1.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Bloom radius (% of frame)', path: 'post.bloom.radius', min: 0, max: 8, step: 0.1, decimals: 1 }),
    note('Threshold is the luma that counts as bright, radius is in half-size texels: 1 is a tight edge glow, 8 a room-wide haze. Strength 0 removes the pass.'),
  );

  panel.group('Look · depth of field').add(
    slider({ label: 'Sharp band height', path: 'post.dof.band', min: 0, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Band centre', path: 'post.dof.centre', min: 0, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Blur amount', path: 'post.dof.blur', min: 0, max: 1, step: 0.01, decimals: 2 }),
    note('Tilt-shift: a horizontal band at Band centre stays sharp and the frame blurs above and below it. Height 1 with centre 0.5 covers the frame and switches the pass off.'),
  );

  // The brazier is a real light as well as a cone of haze: this is what lands on a dummy's face.
  panel.group('Look · lights').add(
    slider({ label: 'Brazier intensity', path: 'lights.brazierIntensity', min: 0, max: 60, step: 0.5, decimals: 1 }),
    slider({ label: 'Brazier reach (m)', path: 'lights.brazierDistance', min: 1, max: 40, step: 0.5, decimals: 1 }),
    slider({ label: 'Brazier falloff', path: 'lights.brazierDecay', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Key intensity', path: 'lights.keyIntensity', min: 0, max: 6, step: 0.05, decimals: 2 }),
    slider({ label: 'Key light x (m)', path: 'lights.keyPosition.0', min: -26, max: 0, step: 0.5, decimals: 1 }),
    slider({ label: 'Key light y (m)', path: 'lights.keyPosition.1', min: 4, max: 32, step: 0.5, decimals: 1 }),
    slider({ label: 'Key light z (m)', path: 'lights.keyPosition.2', min: -26, max: 0, step: 0.5, decimals: 1 }),
    slider({ label: 'Ambient (hemi)', path: 'lights.hemiIntensity', min: 0, max: 3, step: 0.05, decimals: 2 }),
    note('Falloff is the exponent in intensity/d^decay: 2 is a lamp, 1 a slow wash that reaches the back wall. The key light stays aimed at the room centre, so its beam starts wherever you put it.'),
  );

  // The step count the march settled on, read off the chain twice a second.
  if (post) {
    setInterval(() => {
      const count = post.steps;
      const floor = post.stepFloor;
      const fps = Math.round(post.fps || 0);
      const label = `March ${count} steps · ${fps} fps`;
      stepsNote.textContent = count <= floor ? `${label} · floor` : label;
      stepsNote.style.color = count <= floor ? '#e0a34a' : '';
    }, 250);
  }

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
