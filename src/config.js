// Every tunable and every locked color for the test scene, taken from SPEC.md.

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
    pillars: [
      { x: -3, z: -2.2 },
      { x: 3, z: -2.2 },
      { x: -3, z: 2.2 },
      { x: 3, z: 2.2 },
    ],
  },

  camera: {
    projection: 'perspective',
    fov: 40,
    pitch: 55,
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
    characters: ['vagrant', 'warden', 'binder', 'creep'],
    weapons: {
      vagrant: ['vagrant_blade'],
      warden: ['warden_hammer', 'warden_shield'],
      binder: ['binder_staff'],
      creep: [],
    },
  },

  toon: { bands: [0.42, 0.72, 1.0] },
  outline: { px: 2.5 },

  // The chain's own knobs. Nothing here reaches a material: render/post.js and its passes read it.
  post: {
    // Volumetric cones: one from the brazier, one from the key light, marched against the depth
    // texture. Strengths are per emitter; steps is where the march starts and stepFloor is the clamp
    // post.js never drops below (under 12 the cones shimmer).
    shafts: {
      keyStrength: 0.5,
      brazierStrength: 0.9,
      keyColor: '#CFE0FF',
      brazierColor: '#FFB066',
      brazierPosition: [-5.5, 1.2, -6],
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
  },

  lights: {
    keyIntensity: 2.0,
    hemiIntensity: 0.65,
    keyPosition: [-11, 18, -12],
    shadowMapSize: 2048,
    // A real point light in the brazier bowl, so its glow lands on the dummies and the floor instead
    // of hanging in the air as haze alone. Physical units: irradiance falls as 1/d^decay, so 24 is
    // warm at 8 m and hot within 3 m. Distance 20 caps the reach in metres.
    brazierIntensity: 32,
    brazierColor: '#FFB066',
    brazierDistance: 22,
    brazierDecay: 1.3,
  },

  colors: {
    reserved: { p1: '#FF9A3C', p2: '#3CD6FF', enemy: '#E83A8C' },
    bone: '#E8DCC4',
    brass: '#B8925A',
    teamZone: '#D8D8D8',
    outline: '#12141A',

    room: {
      floor: '#3A3D45',
      seam: '#2A2C33',
      floorWorn: '#4B4F58',
      wall: '#2F3038',
      wallCap: '#55565E',
      void: '#0E0F14',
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

// Frozen copy of the values above, used by the lab's Reset button.
export const DEFAULTS = JSON.parse(JSON.stringify(CFG));
