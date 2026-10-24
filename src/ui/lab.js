// The M3 tuning lab: Camera, Aim, Movement, every move, Combat feel, Dummies, Time and Presets.

import { CFG, clampLook, lookRange } from '../config.js';
import { createPanel } from './panel.js';
import { button, color, note, onConfigChange, segmented, slider, toggle } from './fields.js';
import { createPresets } from './presets.js';
import { stash } from '../core/settings.js';

const MOVES = [
  ['Light 1', 'light1'],
  ['Light 2', 'light2'],
  ['Light 3', 'light3'],
  ['Heavy lunge', 'heavy'],
  ['Dash-strike', 'special'],
];

// Every look control, in panel order: the group, the label, the CFG path and the widget. Bounds are
// not written here on purpose — lookField reads them from LOOK_RANGES by the same path, so there is
// one set of numbers behind the slider and the pass that clamps.
const LOOK_CONTROLS = [
  { group: 'Look · shading', label: 'Shading bands', path: 'toon.count', step: 1, decimals: 0 },
  { group: 'Look · shading', label: 'Band 1', path: 'toon.bands.0', step: 0.01 },
  { group: 'Look · shading', label: 'Band 2', path: 'toon.bands.1', step: 0.01 },
  { group: 'Look · shading', label: 'Band 3', path: 'toon.bands.2', step: 0.01 },
  { group: 'Look · shading', label: 'Band softness', path: 'toon.softness', step: 0.01 },
  { group: 'Look · shading', note: 'Bands are the shades the ramp steps through, as fractions of the surface colour: three bands at a count of three is the shipped look. A count of two keeps the ends, five fills in between. Softness 0 is a hard step; raise it to round the edges.' },

  { group: 'Look · outlines', label: 'Outline width (px)', path: 'outline.px', step: 0.1, decimals: 1 },
  { group: 'Look · outlines', label: 'Outline colour', path: 'outline.color', kind: 'color' },
  { group: 'Look · outlines', label: 'Outlines on', path: 'outline.on', kind: 'bool' },
  { group: 'Look · outlines', note: 'Width is in screen pixels at any distance. Every part carries its own hull, so 0 is a clean silhouette and 8 a heavy ink line.' },

  { group: 'Look · lights', label: 'Key intensity', path: 'lights.keyIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Key colour', path: 'lights.keyColor', kind: 'color' },
  { group: 'Look · lights', label: 'Key direction x (m)', path: 'lights.keyPosition.0', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Key direction y (m)', path: 'lights.keyPosition.1', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Key direction z (m)', path: 'lights.keyPosition.2', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Shadow softness', path: 'lights.shadowSoftness', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Ambient (hemi)', path: 'lights.hemiIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Brazier intensity', path: 'lights.brazierIntensity', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Brazier colour', path: 'lights.brazierColor', kind: 'color' },
  { group: 'Look · lights', label: 'Brazier reach (m)', path: 'lights.brazierDistance', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Brazier falloff', path: 'lights.brazierDecay', step: 0.05 },
  { group: 'Look · lights', label: 'Rim intensity', path: 'lights.rimIntensity', step: 0.05 },
  { group: 'Look · lights', label: 'Rim colour', path: 'lights.rimColor', kind: 'color' },
  { group: 'Look · lights', label: 'Rim light x (m)', path: 'lights.rimPosition.0', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Rim light y (m)', path: 'lights.rimPosition.1', step: 0.5, decimals: 1 },
  { group: 'Look · lights', label: 'Rim light z (m)', path: 'lights.rimPosition.2', step: 0.5, decimals: 1 },
  { group: 'Look · lights', note: 'The key light stays aimed at the room centre, so its x/y/z move the light and its beam together. Shadow softness coarsens the shadow map: 0 is the shipped 2048, -0.5 is 4096 and crisp, 1 is 512 and very soft. The rim is a cool light from the far side, off until you raise it.' },

  { group: 'Look · fog', label: 'Fog colour', path: 'room.fogColor', kind: 'color' },
  { group: 'Look · fog', label: 'Fog density', path: 'room.fogDensity', step: 0.002, decimals: 3 },
  { group: 'Look · fog', note: 'Haze starts 1/density metres out and is full at twice that. The slider stops at 0.08 because past it the far wall merges into the void and the frame reads flat; 0 leaves the cones alone on the image.' },

  { group: 'Look · shafts', label: 'Key shaft strength', path: 'post.shafts.keyStrength', step: 0.01 },
  { group: 'Look · shafts', label: 'Key shaft width (deg)', path: 'post.shafts.keyAngle', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Key shaft reach (m)', path: 'post.shafts.keyReach', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft strength', path: 'post.shafts.brazierStrength', step: 0.01 },
  { group: 'Look · shafts', label: 'Brazier shaft width (deg)', path: 'post.shafts.brazierAngle', step: 0.5, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft reach (m)', path: 'post.shafts.brazierReach', step: 0.1, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier shaft tilt (deg)', path: 'post.shafts.brazierTilt', step: 1, decimals: 0 },
  { group: 'Look · shafts', label: 'Brazier lean toward x', path: 'post.shafts.brazierAim.0', step: 0.2, decimals: 1 },
  { group: 'Look · shafts', label: 'Brazier lean toward z', path: 'post.shafts.brazierAim.1', step: 0.2, decimals: 1 },
  { group: 'Look · shafts', label: 'Shaft shadows', path: 'post.shafts.shadow', step: 0.01 },
  { group: 'Look · shafts', label: 'Shaft noise scale', path: 'post.shafts.noiseScale', step: 0.05 },
  { group: 'Look · shafts', label: 'Shaft drift speed', path: 'post.shafts.noiseSpeed', step: 0.05 },
  { group: 'Look · shafts', label: 'March steps (ceiling)', path: 'post.shafts.steps', step: 1, decimals: 0 },
  { group: 'Look · shafts', note: 'Strength 0 on both removes the cones; fog stays. Width is the cone half-angle, so wide is a pool and narrow is a beam. Shaft shadows let a dummy or the hero cut the key beam. March steps is the most the frame-rate watcher will spend; it starts there and settles lower.' },

  { group: 'Look · bloom', label: 'Bloom strength', path: 'post.bloom.strength', step: 0.01 },
  { group: 'Look · bloom', label: 'Bloom threshold (display)', path: 'post.bloom.threshold', step: 0.01 },
  { group: 'Look · bloom', label: 'Bloom radius (% of frame)', path: 'post.bloom.radius', step: 0.1, decimals: 1 },
  { group: 'Look · bloom', note: 'Threshold is display brightness, not linear light: it sits just above the wall caps so the glow, the hero and the dummies spill and the flat floor does not. Radius is a share of the frame height. Strength 0 removes the pass.' },

  { group: 'Look · depth of field', label: 'Sharp band height', path: 'post.dof.band', step: 0.01 },
  { group: 'Look · depth of field', label: 'Band centre', path: 'post.dof.centre', step: 0.01 },
  { group: 'Look · depth of field', label: 'Blur amount', path: 'post.dof.blur', step: 0.01 },
  { group: 'Look · depth of field', note: 'Tilt-shift: a horizontal band at Band centre stays sharp and the frame blurs above and below it. Height 1 with centre 0.5 covers the frame and switches the pass off.' },

  { group: 'Look · grade', label: 'Exposure (stops)', path: 'post.grade.exposure', step: 0.05 },
  { group: 'Look · grade', label: 'Contrast', path: 'post.grade.contrast', step: 0.01 },
  { group: 'Look · grade', label: 'Saturation', path: 'post.grade.saturation', step: 0.01 },
  { group: 'Look · grade', label: 'Temperature', path: 'post.grade.temperature', step: 0.01 },
  { group: 'Look · grade', label: 'Tint', path: 'post.grade.tint', step: 0.01 },
  { group: 'Look · grade', label: 'Vignette', path: 'post.grade.vignette', step: 0.01 },
  { group: 'Look · grade', label: 'Grain', path: 'post.grade.grain', step: 0.001, decimals: 3 },
  { group: 'Look · grade', note: 'Exposure, temperature and tint act on the light; contrast, saturation, vignette and grain act on the finished image. Contrast pivots at mid-grey, vignette at the corners, grain drifts with the clock.' },
];

export function createLab({ cameras, freefly, dummies, post, rooms }) {
  const panel = createPanel('Tuning lab · M3');
  onConfigChange(stash);

  // A save or a preset can carry a look value from before its slider had these bounds, so everything
  // ranged is pulled back inside the panel's reach before a widget is built from it.
  clampLook();

  // Which room the arena shows. Both rooms exist at once; the switch also swaps the collision set, so
  // the characters walk the walls of the room they are standing in.
  const arena = panel.group('Room');
  const arenaStatus = note('', 'status');
  arena.add(
    segmented({
      label: 'Arena',
      path: 'room.mode',
      options: [
        { label: 'Kit', value: 'kit' },
        { label: 'Placeholder', value: 'placeholder' },
      ],
      onChange: (value) => rooms?.select(value),
    }),
    arenaStatus,
    note('The kit room is built from assets/mapctrl_kit.glb at its modelled size and carries its own collision. The placeholder is the blockout it replaced. Switching rooms leaves characters, dummies and traps where they are.'),
  );
  rooms?.onStatus((text) => {
    arenaStatus.textContent = text;
  });
  rooms?.onSelect(() => panel.refresh());
  // A loaded slot or a reset can change room.mode behind the switch's back; the refresh that follows
  // brings the live room in line with it.
  arena.sync(() => {
    if (rooms && CFG.room.mode !== rooms.mode) rooms.select(CFG.room.mode);
  });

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
    slider({ label: 'Yaw', path: 'camera.yaw', min: -180, max: 180, step: 15, decimals: 0 }),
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

  // The step count the march settled on, read off the chain twice a second. Declared here because the
  // table-driven build adds it to the shafts group once that group exists.
  const stepsNote = note('March 24 steps', 'status');

  // One widget per table row: a colour, a toggle, or a slider whose bounds come from LOOK_RANGES. A
  // look path with no range is a mistake in the table, so it throws while the panel is being built
  // rather than sitting there doing nothing.
  function lookField(control) {
    if (control.note) return note(control.note);
    if (control.kind === 'color') return color({ label: control.label, path: control.path });
    if (control.kind === 'bool') return toggle({ label: control.label, path: control.path });
    const range = lookRange(control.path);
    if (!range) throw new Error(`look control "${control.label}" has no range for ${control.path}`);
    return slider({
      label: control.label,
      path: control.path,
      min: range[0],
      max: range[1],
      step: control.step ?? 0.01,
      decimals: control.decimals ?? 2,
    });
  }

  // Every look control comes from the table: the group it belongs to, its label, the CFG path it
  // writes and the widget it needs. The range is read from LOOK_RANGES by that same path, so a slider
  // cannot offer a value the pass that clamps cannot honour.
  const lookGroups = new Map();
  for (const control of LOOK_CONTROLS) {
    let group = lookGroups.get(control.group);
    if (!group) {
      group = panel.group(control.group);
      lookGroups.set(control.group, group);
    }
    group.add(lookField(control));
  }
  // The step count is not a control but a reading, so it is added to its group after the table.
  lookGroups.get('Look · shafts')?.add(stepsNote);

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
      clampLook();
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
