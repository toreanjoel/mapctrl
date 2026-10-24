// Every tunable and every locked color for the test scene, taken from SPEC.md.

// One literal behind both the palette and the live value, so the outline colour has one source.
const OUTLINE_COLOR = '#12141A';

export const CFG = {
  room: {
    width: 24,
    depth: 16,
    tile: 2,
    tileGap: 0.06,
    floorThickness: 0.2,
    wallThickness: 1,
    wallHeight: { north: 4, east: 1.2, west: 1.2, south: 0 },
    gateWidth: 4,
    pillarSize: 1,
    pillarHeight: 2,
    fogColor: '#0E0F14',
    // Haze starts 1/density metres out and is full at 2/density: 0.026 matches phase 1's Fog(38.4, 81.6).
    fogDensity: 0.026,
    // Which arena is live: 'kit' builds it from assets/mapctrl_kit.glb, 'placeholder' is the blockout.
    mode: 'kit',
    // How many named pieces the kit file holds, so a short load is reported instead of half a room.
    kitPieces: 20,
    pillars: [
      { x: -3, z: -2.2 },
      { x: 3, z: -2.2 },
      // The south-west one has fallen over and lies along the floor.
      { x: -3, z: 2.2, fallen: true },
      { x: 3, z: 2.2 },
    ],
    // Corner braziers: the kit's brazier pieces stand here and a point light sits in each bowl.
    braziers: [
      { x: -9, z: -5.5 },
      { x: 9, z: -5.5 },
      { x: -9, z: 5.5 },
      { x: 9, z: 5.5 },
    ],
  },

  camera: {
    projection: 'perspective',
    fov: 40,
    pitch: 55,
    // Turns the follow camera around the player, degrees; 0 looks north. Movement turns with it.
    yaw: 0,
    distance: 16,
    distanceMin: 16,
    distanceMax: 24,
    lag: 0.12,
    lookAhead: 1,
    focusHeight: 1,
    freeFly: { speed: 9, boost: 4, look: 0.0028 },
  },

  time: { scale: 1, steps: [0.1, 0.25, 0.5, 1] },

  players: [{ hero: 'vagrant', scheme: 'mouse', spawn: { x: 0, z: 1 } }],

  vagrant: {
    health: 80,
    height: 1.8,
    radius: 0.4,
    runSpeed: 7,
    walkSpeed: 3.6,
    accelTime: 0.08,
    decelTime: 0.08,
    turnRate: 10,
    dash: { distance: 4.5, time: 0.15, invuln: 0.12, cooldown: 0.35, wishMemory: 0.2 },
  },

  input: { buffer: 0.15, deadzone: 0.18, sprintStick: 0.85 },

  aim: {
    assist: 12,
    faceCursor: true,
    dashTowardCursor: false,
    soft: { cone: 60, range: 4 },
    reticle: { radius: 0.26, width: 0.05, stickRange: 6 },
  },

  combat: {
    fps: 60,
    attacksEnabled: true,
    heavyHold: 0.4,
    comboWindow: 0.35,
    attackMove: 1,
    hitstopScale: 1,
    shakeScale: 1,
    knockbackScale: 1,
    damageNumbers: true,
    hitboxDisplay: false,
    hitboxColor: '#D8D8D8',
    shakeAmplitude: 0.5,
    traumaDecay: 1.5,
    classes: {
      light: { hitstop: 0.05, shake: 0.15, knockback: 0.5, flash: 2 },
      heavy: { hitstop: 0.1, shake: 0.35, knockback: 2, flash: 3 },
    },
    kill: { hitstop: 0.03, shake: 0.1 },
    playerHit: { hitstop: 0.08, shake: 0.5, knockback: 1, flash: 3, color: '#E83A8C' },
  },

  vfx: {
    slash: {
      enabled: true,
      life: 0.22,
      thickness: 0.14,
      opacity: 0.75,
      lift: 1.05,
      liftPerStrength: 0.1,
    },
    dust: {
      enabled: true,
      color: '#CFC9BC',
      opacity: 0.4,
      life: 0.4,
      size: 0.26,
      height: 0.1,
      grow: 1.9,
      rise: 0.5,
      drift: 1.2,
      drag: 5,
      spread: 0.4,
      startBurst: 3,
      startSize: 1.5,
      every: 0.05,
      streak: { life: 0.14, width: 0.26, length: 1.2, color: '#E8DCC4', opacity: 0.28 },
    },
  },

  moves: {
    vagrant: {
      light1: {
        frames: { startup: 4, active: 3, recovery: 10 },
        damage: 8,
        hit: 'light',
        move: { distance: 0.35, ease: 'out' },
        hitbox: { radius: 2.3, arc: 110 },
        next: 'light2',
      },
      light2: {
        frames: { startup: 5, active: 3, recovery: 10 },
        damage: 8,
        hit: 'light',
        move: { distance: 0.25, ease: 'out' },
        hitbox: { radius: 2.3, arc: 110 },
        next: 'light3',
      },
      light3: {
        frames: { startup: 7, active: 5, recovery: 18 },
        damage: 14,
        hit: 'light',
        knockback: 0.9,
        move: { distance: 0.5, ease: 'out' },
        hitbox: { radius: 2.6, arc: 200 },
        next: null,
      },
      heavy: {
        frames: { startup: 24, active: 6, recovery: 20 },
        damage: 24,
        hit: 'heavy',
        move: { distance: 3, ease: 'in' },
        hitbox: { radius: 2.6, arc: 120 },
        next: null,
      },
      special: {
        frames: { startup: 6, active: 9, recovery: 14 },
        damage: 18,
        hit: 'heavy',
        knockback: 1.2,
        falloff: 0.75,
        move: { distance: 5, ease: 'out', phasing: true },
        hitbox: { radius: 1.7, arc: 360 },
        cooldown: 4,
        next: null,
      },
    },
  },

  dummies: {
    radius: 0.35,
    height: 1.7,
    armoredDamage: 0.5,
    dpsWindow: 3,
    spots: [
      { x: -8.6, z: -3, armored: false },
      { x: -8.6, z: 0, armored: false },
      { x: -8.6, z: 3, armored: true },
    ],
  },

  assets: {
    root: 'assets',
    ext: '.glb',
    // The environment kit, exported from Blender with the "MapCtrl Kit" preset.
    kit: 'mapctrl_kit.glb',
    characters: ['vagrant', 'warden', 'binder', 'creep'],
    weapons: {
      vagrant: ['vagrant_blade'],
      warden: ['warden_hammer', 'warden_shield'],
      binder: ['binder_staff'],
      creep: [],
    },
  },

  // Cel shading. `bands` are the shades the ramp steps through and `count` is how many of them the
  // ramp uses: raising it past three interpolates levels in between, lowering it samples the list.
  // `softness` widens the step between two bands; at 0 the edges are hard, as phase 1 had them.
  toon: { bands: [0.42, 0.72, 1.0], count: 3, softness: 0 },
  // The inverted hull: width in pixels, its colour, and whether it is drawn at all.
  outline: { px: 2.5, color: OUTLINE_COLOR, on: true },

  // The chain's own knobs. Nothing here reaches a material: render/post.js and its passes read it.
  post: {
    // Volumetric cones: one from the brazier, one from the key light, marched against the depth
    // texture. Strengths are per emitter; steps is where the march starts and stepFloor is the clamp
    // post.js never drops below (under 12 the cones shimmer).
    shafts: {
      keyStrength: 0.5,
      brazierStrength: 0.9,
      // Measured, not guessed: #CFE0FF was 81% white, so where the beam reaches the floor it lifted all
      // three channels together — a pale wash that bloom then whitened further. This keeps the brightness
      // in blue and puts 43 levels of cool over red.
      keyColor: '#8FB4FF',
      brazierColor: '#FFE2A8',
      // The north-west corner brazier: the shaft is marched from the same flame its point light is in.
      brazierPosition: [-9, 1.25, -5.5],
      // Half-angles in degrees, so the panel can widen the beam: 7 deg pools a 3 m disc on the floor
      // from the key light 24 m out, 22 deg lifts a soft column from the brazier to the top of the wall.
      keyAngle: 7,
      brazierAngle: 22,
      // Degrees off vertical. 0 is a column straight up, which reads as a lamp on a stick; the lean is
      // spent towards brazierAim, so 32 spills the glow over the dummies instead of over the room centre.
      brazierTilt: 32,
      // The floor point the brazier's cone leans towards, as [x, z]. It sits on the dummy line at
      // x = -8.6, which is the only surface the orange is there to light.
      brazierAim: [-8.6, 0],
      // Metres from the emitter. The brazier's stops at the north wall's height rather than fading
      // out in the void above it.
      keyReach: 40,
      brazierReach: 4.6,
      // How much the key light's shadow map blocks the cone: 0 is pure air light, 1 lets a dummy or
      // the hero cut a hole in the beam.
      shadow: 0.85,
      noiseScale: 1.4,
      noiseSpeed: 0.6,
      steps: 24,
      stepFloor: 12,
    },

    // Bloom: the bright cores of the frame spill into a halo drawn at half size. threshold is the
    // DISPLAY brightness that counts as bright, 0–2, not a linear value: the frame inside the chain is
    // linear, where the room's brightest large surface is 0.065 (display 0.28), so a threshold meant as
    // display has to be converted before the shader sees it. 0.3 sits just above the wall caps, so the
    // glow, the hero and the dummies spill and the flat floor does not. strength is how much halo lands
    // on the frame, radius how wide it is as a percent of the frame height. Strength 0 drops the pass.
    bloom: {
      threshold: 0.3,
      strength: 0.45,
      radius: 3,
    },

    // Tilt-shift depth of field: a sharp band across the middle, blur above and below it. band is the
    // sharp height as a fraction of the frame, centre where it sits (0.5 is the middle), blur how wide
    // the defocus reaches. Blur 0, or a band that covers the frame, drops the pass.
    dof: {
      band: 0.34,
      centre: 0.5,
      blur: 0.55,
    },

    // The grade, and the last pass of the chain. exposure is in stops (0 is neutral) and white
    // balance is two -1..1 axes, temperature warm/cool and tint magenta/green; those three act while
    // the frame is linear. contrast pivots around mid-grey, saturation around luminance, and vignette
    // and grain are added with the frame already in display space. Vignette 0.35 darkens the corners
    // by a third and leaves the fighting plane alone; grain 0.03 is about four levels of 255.
    grade: {
      exposure: 0,
      contrast: 1.05,
      saturation: 1.05,
      temperature: 0,
      tint: 0,
      vignette: 0.35,
      grain: 0.03,
    },
  },

  lights: {
    keyIntensity: 2.0,
    keyColor: '#CFE0FF',
    hemiIntensity: 0.65,
    keyPosition: [-11, 18, -12],
    shadowMapSize: 2048,
    // Softness is how coarse the shadow map is: 0 keeps phase 1's 2048, negative sharpens to 4096,
    // positive softens to 512. Coarseness is the lever because three's PCFSoft filter (the one the
    // stage enables) steps its taps by one texel and ignores shadow.radius, so radius alone does nothing.
    shadowSoftness: 0,
    // A rim light from the far side of the room, aimed at the room centre like the key. Off at spec so
    // the shipped image is untouched; raise it for the lab presets.
    rimIntensity: 0,
    rimColor: '#8FB4FF',
    rimPosition: [11, 12, 10],
    // A real point light in the brazier bowl, so its glow lands on the dummies and the floor instead
    // of hanging in the air as haze alone. Physical units: irradiance falls as 1/d^decay, so 20 is
    // warm at 3 m and gone by the room's middle. Distance caps the reach in metres. One light per
    // corner brazier shares these four values.
    brazierIntensity: 20,
    brazierColor: '#FFE2A8',
    brazierDistance: 18,
    brazierDecay: 1.3,
    // Height of the flame in the bowl, so the light and the kit's brazier piece agree.
    brazierHeight: 1.25,
  },

  colors: {
    reserved: { p1: '#FF9A3C', p2: '#3CD6FF', enemy: '#E83A8C' },
    bone: '#E8DCC4',
    brass: '#B8925A',
    teamZone: '#D8D8D8',
    outline: OUTLINE_COLOR,

    room: {
      floor: '#3A3D45',
      seam: '#2A2C33',
      floorWorn: '#4B4F58',
      wall: '#2F3038',
      wallCap: '#55565E',
      void: '#0E0F14',
      // The ground the nature pieces outside the walls stand on: dark earth against the void.
      apron: '#262A22',
      moss: '#4E5A3E',
      wood: '#6B4A32',
      oxblood: '#6E2A2E',
    },

    vagrant: {
      tunic: '#2F4A4F',
      wraps: '#E8DCC4',
      leather: '#8A4B2A',
      metal: '#B8925A',
      skin: '#C98F6B',
      hair: '#D9D4CC',
      blade: '#9AA6AD',
      trousers: '#2B2E33',
      eye: '#1B1D22',
    },

    dummy: {
      wood: '#6B4A32',
      cloth: '#E8DCC4',
      stone: '#4B4F58',
      iron: '#3B3A3F',
      trim: '#B8925A',
    },
  },
};

export const PALETTE = CFG.colors;

// The range each look control moves within, kept beside the values rather than in the panel so the
// pass that clamps and the slider that writes read the same numbers. DEFAULTS says where a control
// starts; this says how far it goes.
export const LOOK_RANGES = {
  room: {
    // Haze is only legible between about 0.03 and 0.08: past 0.08 the far wall merges into the void
    // and the frame goes flat (0.2 is a single flat colour), so the slider stops at the useful end.
    fogDensity: [0, 0.08],
  },
  toon: {
    count: [2, 5],
    softness: [0, 1],
    bands: [0, 1],
  },
  outline: {
    px: [0, 8],
  },
  lights: {
    keyIntensity: [0, 6],
    // One pair per axis, because the light moves over the room and each axis has its own bounds.
    keyPosition: [[-26, 0], [4, 32], [-26, 0]],
    shadowSoftness: [-0.5, 1],
    hemiIntensity: [0, 3],
    brazierIntensity: [0, 60],
    brazierDistance: [1, 40],
    brazierDecay: [0, 3],
    rimIntensity: [0, 4],
    rimPosition: [[-24, 24], [2, 30], [-24, 24]],
  },
  post: {
    shafts: {
      keyStrength: [0, 1],
      brazierStrength: [0, 1],
      keyAngle: [1, 40],
      brazierAngle: [1, 40],
      brazierTilt: [0, 90],
      brazierAim: [-12, 12],
      keyReach: [4, 60],
      brazierReach: [1, 20],
      shadow: [0, 1],
      noiseScale: [0, 4],
      noiseSpeed: [0, 3],
      steps: [8, 64],
    },
    bloom: {
      threshold: [0, 1.5],
      strength: [0, 2],
      radius: [0, 6],
    },
    dof: {
      band: [0, 1],
      centre: [0, 1],
      blur: [0, 1],
    },
    grade: {
      exposure: [-2, 2],
      contrast: [0, 2],
      saturation: [0, 2],
      temperature: [-1, 1],
      tint: [-1, 1],
      vignette: [0, 1],
      grain: [0, 0.15],
    },
  },
};

function isRange(node) {
  return Array.isArray(node) && typeof node[0] === 'number' && typeof node[1] === 'number';
}

// The range a dotted CFG path moves within. A leaf pair covers everything below it, so `toon.bands.0`
// reads the `toon.bands` pair, and a list of pairs picks one per index, so `lights.keyPosition.1` gets
// the height bounds rather than the width ones.
export function lookRange(path) {
  let node = LOOK_RANGES;
  for (const key of path.split('.')) {
    if (isRange(node)) return node;
    node = node?.[key];
    if (node === undefined) return null;
  }
  return isRange(node) ? node : null;
}

// Pulls every ranged look value back inside its slider, so a stale save or an imported preset cannot
// leave CFG somewhere the panel has no way to show. Colours and toggles carry no range and are left be.
export function clampLook(cfg = CFG) {
  const walk = (ranges, target) => {
    for (const [key, entry] of Object.entries(ranges)) {
      const value = target?.[key];
      const clamp = (number) => Math.min(entry[1], Math.max(entry[0], number));
      if (isRange(entry)) {
        // A single pair covers a number, or every number in an array under it such as toon.bands.
        if (typeof value === 'number' && Number.isFinite(value)) target[key] = clamp(value);
        else if (Array.isArray(value)) {
          value.forEach((item, index) => {
            if (typeof item === 'number' && Number.isFinite(item)) value[index] = clamp(item);
          });
        }
      } else if (Array.isArray(entry) && Array.isArray(value)) {
        value.forEach((item, index) => {
          const pair = entry[index];
          if (isRange(pair) && typeof item === 'number' && Number.isFinite(item)) {
            value[index] = Math.min(pair[1], Math.max(pair[0], item));
          }
        });
      } else if (entry && typeof entry === 'object' && value && typeof value === 'object') {
        walk(entry, value);
      }
    }
  };
  walk(LOOK_RANGES, cfg);
  return cfg;
}

// How soft a shadow edge is, expressed as how coarse the shadow map is: each half-stop doubles or
// halves it, and 0 is the shipped base. Coarseness is the lever because three's PCFSoft filter, the
// one the stage enables, steps its taps by a single texel and ignores shadow.radius (r170
// shadowmap_pars_fragment), so radius alone would move nothing.
export function shadowMapSizeFor(softness, base = CFG.lights.shadowMapSize) {
  const steps = Math.max(-1, Math.min(2, Math.round((Number(softness) || 0) * 2)));
  return Math.max(512, Math.min(4096, Math.round(base) * 2 ** -steps));
}

// Frozen copy of the values above, used by the lab's Reset button.
export const DEFAULTS = JSON.parse(JSON.stringify(CFG));

// Two lab presets, one at each end of the range, so a fight can be judged in flat light and in the
// dark without a code edit. Each one carries EVERY look value — every leaf under toon, outline, lights
// and post, and both fog values — and none of the camera, movement or combat values, so loading one
// changes the look and nothing else, and no value is left over from the other. stepFloor and
// shadowMapSize are deliberately absent: the first is a safety clamp the frame-rate watcher obeys, the
// second is derived from shadowSoftness.
// Gloom holds a playable floor rather than turning the lights down: the key stays high enough to shape
// the dummies, the brazier carries the room, and the outline goes heavy so every subject keeps a
// silhouette when the surfaces go dark.
export const LOOK_PRESETS = {
  Bright: {
    toon: { bands: [0.5, 0.78, 1], count: 3, softness: 0.25 },
    outline: { px: 2.2, color: '#1A1D24', on: true },
    lights: {
      keyIntensity: 2.5,
      keyColor: '#EAF1FF',
      keyPosition: [-11, 18, -12],
      shadowSoftness: -0.5,
      hemiIntensity: 1.05,
      brazierIntensity: 38,
      brazierColor: '#FFB066',
      brazierDistance: 24,
      brazierDecay: 1.3,
      rimIntensity: 1.1,
      rimColor: '#A8C6FF',
      rimPosition: [11, 12, 10],
    },
    room: { fogColor: '#151922', fogDensity: 0.014 },
    post: {
      shafts: {
        keyStrength: 0.6,
        brazierStrength: 0.8,
        keyColor: '#A9C4FF',
        brazierColor: '#FFC089',
        brazierPosition: [-9, 1.25, -5.5],
        keyAngle: 9,
        brazierAngle: 24,
        brazierTilt: 30,
        brazierAim: [-8.6, 0],
        keyReach: 40,
        brazierReach: 5.2,
        shadow: 0.85,
        noiseScale: 1.4,
        noiseSpeed: 0.6,
        steps: 24,
      },
      bloom: { threshold: 0.35, strength: 0.55, radius: 3.5 },
      dof: { band: 0.4, centre: 0.5, blur: 0.4 },
      grade: { exposure: 0.3, contrast: 1.02, saturation: 1.1, temperature: 0.08, tint: 0, vignette: 0.15, grain: 0.015 },
    },
  },

  Gloom: {
    toon: { bands: [0.3, 0.62, 1], count: 3, softness: 0.12 },
    outline: { px: 3.4, color: '#05060A', on: true },
    lights: {
      keyIntensity: 1.6,
      keyColor: '#A9C0E8',
      keyPosition: [-11, 18, -12],
      shadowSoftness: 0.5,
      hemiIntensity: 0.45,
      brazierIntensity: 44,
      brazierColor: '#FF9A4E',
      brazierDistance: 26,
      brazierDecay: 1.25,
      rimIntensity: 1.2,
      rimColor: '#8FB4FF',
      rimPosition: [11, 12, 10],
    },
    room: { fogColor: '#0B0C11', fogDensity: 0.06 },
    post: {
      shafts: {
        keyStrength: 0.18,
        brazierStrength: 1,
        keyColor: '#7FA6FF',
        brazierColor: '#FF9A4E',
        brazierPosition: [-9, 1.25, -5.5],
        keyAngle: 6,
        brazierAngle: 26,
        brazierTilt: 34,
        brazierAim: [-8.6, 0],
        keyReach: 40,
        brazierReach: 5.4,
        shadow: 0.85,
        noiseScale: 1.6,
        noiseSpeed: 0.5,
        steps: 24,
      },
      bloom: { threshold: 0.22, strength: 0.7, radius: 4 },
      dof: { band: 0.32, centre: 0.5, blur: 0.7 },
      grade: { exposure: -0.2, contrast: 1.15, saturation: 0.92, temperature: -0.1, tint: 0, vignette: 0.6, grain: 0.05 },
    },
  },
};
// A built-in preset by name, as a fresh patch, or null when the name is not one of ours.
export function lookPreset(name) {
  return Object.prototype.hasOwnProperty.call(LOOK_PRESETS, name)
    ? JSON.parse(JSON.stringify(LOOK_PRESETS[name]))
    : null;
}

export function lookPresetNames() {
  return Object.keys(LOOK_PRESETS);
}
