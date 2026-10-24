// The M3 tuning lab: Room, Camera, Aim, Movement, Shooting, every move, Combat feel, Dummies, Time and
// Presets, then the whole look table below them.

import { CFG, clampLook, lookRange } from '../config.js';
import { createPanel } from './panel.js';
import { button, color, heading, note, onConfigChange, segmented, slider, toggle } from './fields.js';
import { createPresets } from './presets.js';
import { stash } from '../core/settings.js';

const MOVES = [['Shot', 'shot']];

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

  { group: 'Look · resolution', label: 'Resolution scale', path: 'render.scale', step: 0.05, decimals: 2 },
  { group: 'Look · resolution', label: 'Pixel ratio cap', path: 'render.ratioCap', step: 0.05, decimals: 2 },
  { group: 'Look · resolution', label: 'Haze at half size', path: 'render.shaftsHalf', kind: 'bool' },
  { group: 'Look · resolution', note: 'The one place the frame is made cheaper without touching the look. Resolution scale is a share of the device pixels the window asks for — 0.5 quarters the pixel count of 1 — and pixel ratio cap is the most device pixels per CSS pixel that share is measured against, which is what makes a 4K laptop screen expensive. Both land on the next frame. Haze at half size marches the two light cones and the fog at half resolution and stretches the result over the frame: the cones are soft and low-frequency, so it is almost invisible, and it is a quarter of the shader work. Everything else that costs: blade count and view distance in the grass groups, blade detail distance, and the shafts group\'s march steps.' },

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

  { group: 'Look · floor', label: 'Ground repeat (m)', path: 'floor.metres', step: 0.1, decimals: 1 },
  { group: 'Look · floor', note: 'One flush floor of seamless ground texture for the whole room, with the cobble walkway inside it; there are no per-cell pieces and no steps between them. Metres is how much ground one repeat of the texture covers — smaller is a finer ground, larger is a coarser one.' },

  { group: 'Look · bolt', label: 'Speed (m/s)', path: 'bolt.speed', step: 0.5, decimals: 1 },
  { group: 'Look · bolt', label: 'Core size (m)', path: 'bolt.size', step: 0.005, decimals: 3 },
  { group: 'Look · bolt', label: 'Light (candela)', path: 'bolt.light', step: 0.5, decimals: 1 },
  { group: 'Look · bolt', label: 'Light reach (m)', path: 'bolt.lightRange', step: 0.5, decimals: 1 },
  { group: 'Look · bolt', label: 'Flight life (s)', path: 'bolt.life', step: 0.05, decimals: 2 },
  { group: 'Look · bolt', label: 'Tracer (m)', path: 'bolt.trail', step: 0.05, decimals: 2 },
  { group: 'Look · bolt', label: 'Hit sparks', path: 'bolt.sparks', step: 1, decimals: 0 },
  { group: 'Look · bolt', label: 'Camera kick (m)', path: 'bolt.kick', step: 0.01, decimals: 2 },
  { group: 'Look · bolt', label: 'Hit shake', path: 'bolt.hit', step: 0.01, decimals: 2 },
  { group: 'Look · bolt', label: 'Charge pull-in', path: 'bolt.pull', step: 0.005, decimals: 3 },
  { group: 'Look · bolt', note: 'The bolt the shot fires: a small white-hot head in a capsule of the thrower\'s own colour, a tracer tapering behind it, and a real point light. It leaves in a muzzle flash, lands in a flare of light and a spray of sparks thrown back off the wall (or splits into fragments that carry on past a body), and a shot that runs out of flight fizzles into embers instead of vanishing. Camera kick knocks the frame back from the facing on every shot, Hit shake is how hard a landed one shakes it, and Charge pull-in draws the camera in while a charge winds up. Every bright thing here is one draw call.' },

  { group: 'Look · grass', label: 'Blades', path: 'grass.count', step: 1000, decimals: 0 },
  { group: 'Look · grass', label: 'Blade height (m)', path: 'grass.height', step: 0.01 },
  { group: 'Look · grass', label: 'Blade width (m)', path: 'grass.width', step: 0.005, decimals: 3 },
  { group: 'Look · grass', label: 'Wind', path: 'grass.wind', step: 0.05 },
  { group: 'Look · grass', label: 'View distance (m)', path: 'grass.fade', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Detail distance (m)', path: 'grass.detail', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Receives shadows', path: 'grass.receiveShadow', kind: 'bool' },
  { group: 'Look · grass', label: 'Chunk size (m)', path: 'grass.chunk', step: 1, decimals: 0 },
  { group: 'Look · grass', label: 'Attack gust', path: 'gust.scale', step: 0.05 },
  { group: 'Look · grass', label: 'Gust life (s)', path: 'gust.life', step: 0.01, decimals: 2 },
  { group: 'Look · grass', label: 'Gust arc ×', path: 'gust.spread', step: 0.05, decimals: 2 },
  { group: 'Look · grass', note: 'Blades cover every grass cell of the floor and the whole apron outside the walls, at one density; the cobble walkway from the gate takes none. View distance is a radius around the player, not a distance from the camera: past it a blade folds into the ground, so the camera can pull back without the field moving. Count and chunk size rebuild the field, settling a moment after the slider stops, and the rest are live. The console prints the blade count and the density per square metre on every rebuild — over the whole floor and apron, 8000 blades is under 3/m² and reads as bare ground. Every move that goes active also pushes a gust into the blades: a WEDGE aimed the way the body faces and as wide as the move\'s own hitbox arc, so a cut stirs the grass in front of the character and leaves the grass behind it standing — a 360 move has no front and pushes straight out instead. Attack gust is how far a tip moves, Gust life is how long it takes to settle, and Gust arc × opens or closes the wedge against the move\'s arc.' },

  { group: 'Look · sky', label: 'Time of day (h)', path: 'daynight.hours', step: 0.25, decimals: 2 },
  { group: 'Look · sky', label: 'Cycle speed (h/s)', path: 'daynight.speed', step: 0.01, decimals: 2 },
  { group: 'Look · sky', label: 'Cycle running', path: 'daynight.on', kind: 'bool' },
  { group: 'Look · sky', note: 'Time 0 is midnight and 12 is noon; the sun climbs from 06:00 and sets at 18:00, and the moon takes the same arc through the dark. The clock multiplies the key and ambient strengths the Lights group sets, so a fight can be held at any hour without resetting the look. With the cycle running, the key light walks the sky by itself; stopped, its direction stays where the Lights sliders put it and only the colour, strength and sky follow the hour.' },

  { group: 'Look · cover', label: 'See-through strength', path: 'xray.strength', step: 0.01 },
  { group: 'Look · cover', label: 'See-through size', path: 'xray.radius', step: 0.005, decimals: 3 },
  { group: 'Look · cover', note: 'A tree, a bush or a stone standing between the camera and the hero is dithered away where it covers them, so a body fighting behind cover is still readable. Size is the hole\'s radius as a share of the frame height; strength is how much of the cover it takes away at the hole\'s centre. Nothing in front of the hero is touched, and nothing the hero is standing against: cover they are beside is cover they are not hidden behind.' },

  { group: 'Look · portal', label: 'Flow speed', path: 'portal.flow', step: 0.01 },  { group: 'Look · portal', label: 'Surface brightness', path: 'portal.brightness', step: 0.01 },
  { group: 'Look · portal', note: 'The surface is white water noise stepped into four hard bands, so it shades like the room while it flows. Flow speed and brightness are live; the arch\'s size is not a control, because a door that changes size is not a door.' },

  { group: 'Look · fog', label: 'Fog colour', path: 'room.fogColor', kind: 'color' },
  { group: 'Look · fog', label: 'Fog density', path: 'room.fogDensity', step: 0.002, decimals: 3 },
  { group: 'Look · fog', note: 'Haze starts 1/density metres out and is full at twice that. The slider stops at 0.08 because past it the far wall merges into the void and the frame reads flat; 0 leaves the cones alone on the image.' },

  { group: 'Look · smoke', label: 'Smoke', path: 'smoke.on', kind: 'bool' },
  { group: 'Look · smoke', label: 'Thickness', path: 'smoke.density', step: 0.01 },
  { group: 'Look · smoke', label: 'Bank height (m)', path: 'smoke.height', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Roll size', path: 'smoke.scale', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Vertical detail ×', path: 'smoke.vertical', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Cut away (holes)', path: 'smoke.erode', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Drift (m/s)', path: 'smoke.drift', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'March steps', path: 'smoke.steps', step: 1, decimals: 0 },
  { group: 'Look · smoke', label: 'Bolt glow', path: 'smoke.glow', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Glow reach (m)', path: 'smoke.glowReach', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Walk stirs', path: 'smoke.stir.walk', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Shots stir', path: 'smoke.stir.shot', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Wind stirs', path: 'smoke.stir.wind', step: 0.05, decimals: 2 },
  { group: 'Look · smoke', label: 'Thickness of the moving smoke', path: 'smoke.stir.viscosity', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Settles back (/s)', path: 'smoke.stir.settle', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Refills (/s)', path: 'smoke.stir.refill', step: 0.01, decimals: 2 },
  { group: 'Look · smoke', label: 'Fades in daylight', path: 'smoke.dayScale', step: 0.01 },
  { group: 'Look · smoke', label: 'Smoke colour', path: 'smoke.colour', kind: 'color' },
  { group: 'Look · smoke', note: 'Smoke as a volume, not a floor pattern: the density is read at every point in the air, so it has billows, holes, overhangs and a rolling top, and the pass composites it front to back so a billow has a bright edge and a dark core like a cloud. It is sampled in world space, so it stays where it is and you walk through it. It does not crawl on its own (Drift 0) — the fight moves it, and it moves as a fluid: walking shoves the mass aside and piles it into a ridge along the edge of the lane, a bolt cuts a tunnel and drags the air along its line, a charge swirls it round you, a hit blows a hole that closes again. Cut away is how much of the low end is torn out: low is a solid block, high is separate clouds. Thickness of the moving smoke is how syrupy the flow is. Settles back is how fast carried smoke eases home, Refills how fast the room fills back in. Bolts light the smoke they pass (Bolt glow, Glow reach). It is occluded by walls and bodies, because it is marched against the depth of the frame.' },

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

export function createLab({ cameras, freefly, dummies, post, rooms, stage = null }) {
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
    toggle({ label: 'Roll toward cursor (no input)', path: 'aim.dashTowardCursor' }),
    note('The hero turns toward the cursor at Turn speed, moving or standing. With this off he faces the movement direction.'),
    note('A roll always goes the way you are pressing. The toggle above only picks the line when no direction is held.'),
  );

  panel.group('Movement').add(
    slider({ label: 'Walk speed', path: 'vagrant.walkSpeed', min: 1, max: 10, step: 0.1, decimals: 1 }),
    slider({ label: 'Run speed (Shift)', path: 'vagrant.runSpeed', min: 3, max: 20, step: 0.1, decimals: 1 }),
    slider({ label: 'Acceleration', path: 'vagrant.accelTime', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Deceleration', path: 'vagrant.decelTime', min: 0, max: 0.5, step: 0.01, decimals: 2 }),
    slider({ label: 'Turn speed', path: 'vagrant.turnRate', min: 1, max: 30, step: 0.5, decimals: 1 }),
    slider({ label: 'Input buffer', path: 'input.buffer', min: 0, max: 0.4, step: 0.01, decimals: 2 }),
    slider({ label: 'Roll distance', path: 'vagrant.roll.distance', min: 1, max: 10, step: 0.1, decimals: 1 }),
    slider({ label: 'Roll time', path: 'vagrant.roll.time', min: 0.15, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Roll cooldown', path: 'vagrant.roll.cooldown', min: 0, max: 2, step: 0.01, decimals: 2 }),
  );

  // One group for both weapons. The gun's pulse and the charged bolt answer the same questions — how
  // big, how fast, how hard, what it does on contact — so they are asked in the same place, in the same
  // order, and a change to one can be judged against the other. The gun is many and weak; the bolt is
  // one, charged, and worth what the charge reached.
  panel.group('Shooting').add(
    heading('Gun · the shot'),
    note('Hold the left button. One pulse every Interval seconds, each for Damage, for as long as you hold it: no magazine, no reload. Shorten the interval for more shots a second and drop Damage to keep the stream as weak as you want it.'),
    slider({ label: 'Interval s', path: 'gun.interval', min: 0.02, max: 0.6, step: 0.005, decimals: 3 }),
    slider({ label: 'Damage', path: 'gun.damage', min: 1, max: 40, step: 1, decimals: 0 }),
    slider({ label: 'Spread °', path: 'gun.spread', min: 0, max: 10, step: 0.1, decimals: 1 }),

    heading('Gun · the pulse'),
    note('A pulse is a flying pod, not a hitscan: it takes time to arrive and can be walked out of.'),
    slider({ label: 'Speed m/s', path: 'gun.speed', min: 5, max: 120, step: 1, decimals: 0 }),
    slider({ label: 'Range m', path: 'gun.range', min: 2, max: 60, step: 0.5, decimals: 1 }),
    slider({ label: 'Size m', path: 'gun.size', min: 0.02, max: 0.5, step: 0.005, decimals: 3 }),
    slider({ label: 'Hit radius m', path: 'gun.hitRadius', min: 0.02, max: 0.8, step: 0.01, decimals: 2 }),
    slider({ label: 'Pierce bodies', path: 'gun.pierce', min: 1, max: 5, step: 1, decimals: 0 }),
    slider({ label: 'Impact burst', path: 'gun.impact', min: 0, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Knockback', path: 'gun.knockback', min: 0, max: 3, step: 0.02, decimals: 2 }),

    heading('Bolt · the charge'),
    note('Hold E or the right button to wind up, let go to fire. Least power is what a tap fires at; a full charge is 1, and speed, size, damage and light all scale between the two. The body walks at Speed while winding.'),
    slider({ label: 'Full charge s', path: 'combat.charge.time', min: 0.1, max: 3, step: 0.05, decimals: 2 }),
    slider({ label: 'Least power', path: 'combat.charge.min', min: 0.05, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Speed while winding', path: 'combat.charge.slow', min: 0.05, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Damage at full charge', path: 'moves.vagrant.shot.damage', min: 0, max: 60, step: 1, decimals: 0 }),

    heading('Bolt · the flight'),
    note('The bolt is one body that travels and stops on what it meets. Its light is a real point light, so it is the most expensive thing on this list.'),
    slider({ label: 'Speed m/s', path: 'bolt.speed', min: 5, max: 120, step: 1, decimals: 0 }),
    slider({ label: 'Life s', path: 'bolt.life', min: 0.2, max: 4, step: 0.05, decimals: 2 }),
    slider({ label: 'Size m', path: 'bolt.size', min: 0.02, max: 0.5, step: 0.005, decimals: 3 }),
    slider({ label: 'Hit radius m', path: 'bolt.radius', min: 0.02, max: 1, step: 0.01, decimals: 2 }),
    slider({ label: 'Light', path: 'bolt.light', min: 0, max: 60, step: 0.5, decimals: 1 }),
    slider({ label: 'Trail m', path: 'bolt.trail', min: 0, max: 6, step: 0.05, decimals: 2 }),
    slider({ label: 'Sparks on a hit', path: 'bolt.sparks', min: 0, max: 60, step: 1, decimals: 0 }),
  );

  panel.group('Input').add(
    toggle({ label: 'Attacks on (T)', path: 'combat.attacksEnabled' }),
    note('Off, the gun and the charged bolt are eaten at the press, so walk, run and roll can be tested alone. The roll stays on.'),
    note('Walk by default, hold Shift to run. Space rolls. Jump (C) and block (Q or U) have no move yet.'),
  );

  for (const [label, id] of MOVES) {
    const group = panel.group(`Move · ${label}`, { open: false });
    const path = (field) => `moves.vagrant.${id}.${field}`;
    group.add(
      slider({ label: 'Startup (frames)', path: path('frames.startup'), min: 0, max: 40, step: 1, decimals: 0 }),
      slider({ label: 'Active (frames)', path: path('frames.active'), min: 0, max: 30, step: 1, decimals: 0 }),
      slider({ label: 'Recovery (frames)', path: path('frames.recovery'), min: 0, max: 40, step: 1, decimals: 0 }),
      // Damage is not here: it belongs with the bolt it fires, in Shooting.
      slider({ label: 'Step in (m)', path: path('move.distance'), min: 0, max: 3, step: 0.05, decimals: 2 }),
    );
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

  // The step count the march settled on, read off the chain twice a second, beside what the frame is
  // actually drawn at — so a resolution change can be seen rather than guessed at.
  if (post) {
    const resolutionNote = note('', 'status');
    lookGroups.get('Look · resolution')?.add(resolutionNote);
    setInterval(() => {
      const { width, height } = post.size;
      const megapixels = (width * height) / 1e6;
      const ratio = stage ? stage.ratio.toFixed(2) : '—';
      resolutionNote.textContent =
        `Buffer ${width}×${height} · ${megapixels.toFixed(1)} Mpx · ratio ${ratio} · haze ${post.marchType}`;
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
