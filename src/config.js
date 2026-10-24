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
    // The training ground is one wall all the way round, one course high: the kit's own pieces, the height
    // they were modelled at. It used to be stacked three courses to hide the apron beyond it, and it had a
    // gate either side of the arch; both are gone. A room the camera can look over is the point — the
    // ground outside is grass now, running out to the rim on every side, so there is nothing to hide.
    wallHeight: { north: 4, east: 4, west: 4, south: 4 },
    // The ground outside the walls: the apron, walked on, centred on the room. North and south run the
    // same 29 m, so the room stands in the middle of the field instead of on its bottom edge.
    apron: { x: 39, north: -29, south: 29 },
    // The arch's own width: the gate_arch piece is 4 m, and the north wall is filled on each side of it.
    archWidth: 4,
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
    // The dodge is a roll: a forward tumble over `time` seconds that covers `distance` metres, easing out
    // so it lands rather than stops, untouchable for its first `invuln` seconds.
    roll: { distance: 3.8, time: 0.42, invuln: 0.3, cooldown: 0.45, wishMemory: 0.2 },
  },

  // The gun on the attack key fires pulses, not bullets: small glowing pods that fly across the room in
  // plain sight, so a shot can be seen coming and misses can be seen to miss. Held, it fires one pulse
  // every `interval` seconds, each `spread` degrees off the line at most, for as long as the trigger is
  // held. There is no magazine and no reload: the interval is the only thing that gates a shot, so a held
  // trigger is a stream that never runs dry. Many and weak: the interval is short and each pulse does
  // `damage`, so lowering it buys more, thinner shots rather than a longer burst.
  gun: {
    interval: 0.07,
    damage: 3,
    spread: 2.5,
    // The pulse itself. `speed` m/s over `range` metres before it comes apart, `size` its diameter in
    // metres, `hitRadius` how close its centre must come to a body to count (kept apart from the size so a
    // fat pulse can be forgiving or exactly as wide as it looks). `pierce` is how many bodies one pulse
    // passes through before it stops, `impact` scales the burst where it lands, `knockback` what it pushes
    // with, all of them panel sliders.
    speed: 40,
    range: 16,
    size: 0.11,
    hitRadius: 0.16,
    pierce: 1,
    impact: 1,
    knockback: 0.12,
    pool: 96,
    // The camera: how far each pulse knocks the frame back, and how much it shakes it.
    kick: 0.014,
    shake: 0.012,
    // Where the pulse leaves the barrel, in metres: shoulder height, off the right side, the gun's length
    // out in front.
    muzzle: { height: 1.42, side: -0.26, forward: 1.12 },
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
    // Charge: the attack key is held to wind up and released to fire. `time` is how long a full charge
    // takes, `min` the power a shot fires at when the key is let go at once, and `slow` how much the body
    // is held back while it winds up. Every one of them is a panel slider.
    charge: { time: 0.9, min: 0.28, slow: 0.45 },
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
      // A gun round: no hitstop, or a burst would freeze the game; a long flash so a stream reads.
      gun: { hitstop: 0, shake: 0.02, knockback: 0.2, flash: 7 },
    },
    // The colour a body flashes when it is hit, fading back to its own over the hit's flash frames.
    hitFlash: '#FF5FA8',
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

  // One shot move. The Vagrant has no blade any more: the attack key winds up and lets go, and what
  // leaves the hand is a bolt of light. `frames` are the wind-up of the throw, `damage` is at full
  // charge (a half charge does half), and the bolt's own numbers are in `bolt` below. `hitbox` is gone:
  // a shot is not an arc any more, it is a body that travels and stops on what it meets.
  moves: {
    vagrant: {
      shot: {
        frames: { startup: 4, active: 2, recovery: 11 },
        damage: 16,
        hit: 'light',
        move: { distance: 0.25, ease: 'out' },
        next: null,
      },
    },
  },

  // The bolt the shot fires. It is a small emissive core with a halo, it carries a real point light that
  // has no shadow map, and it stops on the first wall box or dummy it meets. `power` in the move scales
  // every one of these from `charge.min` at a tapped shot to 1 at a full charge: speed, size, damage and
  // light all grow together, so a charged shot reads heavier than a quick one in every way that shows.
  bolt: {
    speed: 30,
    life: 1.2,
    size: 0.07,
    radius: 0.24,
    damage: 16,
    light: 14,
    lightRange: 7,
    // How many bolts may carry a light at once. Each one is a real point light in the scene, which every
    // lit material pays for, so the pool is short: the newest bolts get the lights and the rest are drawn
    // without, which no eye can catch at 30 m a second.
    lights: 3,
    pool: 24,
    // Where it leaves the body, in metres: the right hand's height, off the middle of the chest.
    muzzle: { height: 1.24, side: -0.26, forward: 0.42 },
    // The tracer behind the head, in metres at full charge, and the share of the light a hit flares to
    // as it lands (2 is twice the bolt's own) before it dies over `flash` seconds.
    trail: 1.6,
    flare: 2.4,
    flash: 0.22,
    // How many sparks a hit throws at full charge, and whether a bolt that hits a body splits into
    // fragments that carry on past it.
    sparks: 18,
    split: 3,
    // The camera: `kick` is how far a full-charge shot knocks the frame back from the facing, in metres,
    // `hit` how hard a landed shot shakes it, and `pull` how far a full charge draws the camera in, as a
    // share of its distance.
    kick: 0.22,
    hit: 0.3,
    pull: 0.07,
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
      // The Vagrant carries nothing: the shot leaves the hand. These are the models a character would be
      // given later, and only the ones still planned are listed.
      vagrant: [],
      warden: ['warden_hammer', 'warden_shield'],
      binder: ['binder_staff'],
      creep: [],
    },
  },

  // What the frame is drawn at. A cel-shaded frame with hard bands and an inverted-hull outline has no
  // fine gradients to lose, so the drawing buffer can be smaller than the window and still read the
  // same: `scale` multiplies the pixel ratio and is the one live quality knob, `ratioCap` is the most
  // device pixels the browser is allowed to ask for (2 draws four device pixels per CSS pixel), and
  // `samples` is the anti-aliasing on the scene target, which the post chain renders into. `shaftsHalf`
  // marches the volumetric cones at half resolution: they are soft and low-frequency, so half size
  // costs nothing on screen and a quarter of the work.
  render: { scale: 1, ratioCap: 1.5, samples: 2, shaftsHalf: true },

  // Cel shading. `bands` are the shades the ramp steps through and `count` is how many of them the
  // ramp uses: raising it past three interpolates levels in between, lowering it samples the list.
  // `softness` widens the step between two bands; at 0 the edges are hard, as phase 1 had them.
  toon: { bands: [0.42, 0.72, 1.0], count: 3, softness: 0 },
  // The inverted hull: width in pixels, its colour, and whether it is drawn at all.
  outline: { px: 2.5, color: OUTLINE_COLOR, on: true },

  // The floor: one flush surface of ground texture for the whole room, the cobble walkway inside it.
  // `metres` is how much ground one texture repeat covers — the ground's scale, and nothing else.
  floor: { metres: 2 },

  // The wind's direction, in degrees from +x, and how much of a blade's motion a blocker takes away at
  // most. One direction, so the lee behind every wall is baked from it when the blades are planted and the
  // shader's own sway is turned onto it: the two cannot disagree about which way the wind blows. `breakScale` is the ceiling: at 1 a blade behind a wall is dead still, which reads
  // as frozen next to its neighbours, so it stops just short of it.
  wind: { dir: 15, breakScale: 0.92 },

  // The blade layer over the grass floor and the apron outside the walls. `count` is the number of
  // blades actually placed, split by area between the grass cells and the apron; height and width are
  // metres at the base of a blade and wind is the wind's reach. Every one of them is a panel slider.
  // `chunk` is the square the field is cut into for culling, and `fade` is how far from the player a
  // blade survives: past it a blade is folded into the ground, so the apron's far field costs nothing.
  // The fade starts at three quarters of this. It is measured from the player, not the camera, so it
  // does not move when the camera pulls back: the far corner of the room is 14.4 m from a player at its
  // centre, so 38 keeps every blade in the room untouched and drops the apron behind it. The ground
  // under the blades is grass itself, so what is left behind is the same colour and texture.
  grass: {
    count: 30000,
    height: 0.45,
    width: 0.11,
    wind: 1.2,
    chunk: 12,
    fade: 38,
    reach: 0,
    detail: 30,
    receiveShadow: true,
  },

  // The portal in the north wall's gate lane. It goes nowhere for now, but it still stands, flows and
  // collides. It is the kit's own gate arch — `gate_arch` out of assets/mapctrl_kit.glb — scaled up, not
  // something modelled here: the door then stands in the walls as the same stone they are, and the room
  // keeps one material language. `scale` is the whole of its size.
  //
  // `model` is that piece's own bounds in metres, measured off the file rather than guessed:
  // .nullrouter/tools/glb_inspect.py for the box, .nullrouter/tools/gate-opening.py for the opening.
  // `width`, `height` and `depth` are the piece; `opening` is the hole through it — its width and how far
  // it sits off the piece's centre, `spring` where its arch starts, `crown` its highest point, and
  // `profile` the soffit itself as [x, y] pairs across the opening. The water is built from that profile,
  // so it covers the arch and not a rectangle inside it: a measured springline alone left the top 0.30 m
  // of the arch empty. The numbers live here so the page and the node tools size the portal from the same
  // ones.
  portal: {
    scale: 3.2,
    model: {
      width: 4,
      height: 2.65,
      depth: 0.92,
      opening: {
        x: 0.15,
        half: 0.73,
        spring: 1.84,
        crown: 2.14,
        profile: [
          [-0.73, 1.10], [-0.67, 1.44], [-0.61, 1.80], [-0.55, 1.88], [-0.49, 1.94], [-0.43, 2.00],
          [-0.37, 2.04], [-0.31, 2.06], [-0.25, 2.10], [-0.19, 2.12], [-0.13, 2.12], [-0.07, 2.14],
          [-0.01, 2.14], [0.05, 2.14], [0.11, 2.12], [0.17, 2.12], [0.23, 2.10], [0.29, 2.08],
          [0.35, 2.04], [0.41, 2.00], [0.47, 1.96], [0.53, 1.90], [0.59, 1.80], [0.65, 1.44],
          [0.71, 1.44],
        ],
      },
    },
    // Where the door stands in the training ground, and how close a body must be for the prompt. The
    // opening sits 0.15 m off the model's centre; the door is shifted so the OPENING lands on x, because
    // the walkway leads to the water, and scaled up half a metre is what that offset would become.
    x: 0,
    z: -7.3,
    reach: 6.4,
    // How fast the surface flows, and how hard it is pushed toward white. Both are panel sliders.
    flow: 0.55,
    brightness: 1,
    // The light the surface throws on the ground in front of it, in candela, and how far it reaches.
    glow: 9,
  },

  // Day and night. `hours` is the clock, 0–24; `speed` is how many hours pass a second while the cycle
  // runs. The sun is a plain arc: up at 6, overhead at 12, down at 18, and the moon takes the same arc
  // through the dark, so the key light always comes from somewhere above the ground. `factor` is written
  // every frame — 0 at night, 1 in full day — and is what the portal's surface reads to know how lit it is.
  daynight: {
    hours: 21.5,
    speed: 0.05,
    on: false,
    factor: 0,
    // Key, ambient and sky at each end. The night values are the room's shipped look; the day ones are
    // a warm sun, a cool sky and a lighter haze.
    night: { key: '#8FB4FF', keyScale: 1, hemi: '#8899B8', hemiScale: 1, sky: '#0E0F14', brazier: 1 },
    day: { key: '#FFE9C8', keyScale: 2.1, hemi: '#CFE2F5', hemiScale: 1.9, sky: '#7FA6C8', brazier: 0.15 },
    // How far the sun travels from the middle of the field, in metres, and how far north of it: the key
    // light has always come from the north-west, which keeps the shadows falling into the camera.
    reach: 34,
  },

  // A slash through the grass. Every hitbox that goes active pushes a gust into the blade layer, and the
  // gust is a WEDGE, not a circle: it is aimed along the body's facing and is as wide as the hitbox's own
  // arc, so a cut stirs the grass in front of the character and leaves the grass behind it standing. A
  // full spin (arc 360) has no front, so its gust falls back to pushing the blades straight out.
  // `scale` is the bend, in metres at a blade's tip, and is a panel slider so a cut can be made to land
  // hard or barely stir the field. `spread` multiplies the move's arc, for tuning. `reach` widens the
  // radius the move's own hitbox gives. Ten slots: `held` of them are kept for held winds (one per
  // player's charge) and never overwritten by a burst of shots, and a held wind eases in and out over
  // `ease` seconds instead of pulsing.
  gust: { max: 10, held: 2, ease: 0.18, scale: 1, life: 0.85, reach: 1.6, spread: 1 },

  // Seeing yourself behind cover. A tree, a bush, a boulder or a log between the camera and the hero is
  // dithered away where it covers them: the fragment is dropped in a screen-door pattern, so the silhouette
  // thins to a mesh instead of vanishing, and a body fighting behind a trunk stays readable. It costs one
  // distance test and one depth compare per fragment of the wood, and nothing else.
  //
  // `radius` is the hole's radius as a share of the frame height, `strength` how much of the cover is
  // dropped at its centre, and `near` the distance in metres from the hero inside which cover is left
  // solid: wood a body is touching is wood they are standing beside, not hiding behind.
  xray: { strength: 0.92, radius: 0.16, near: 1.1 },

  // Smoke lying on the ground. It is a VOLUME — a 3D density field marched in the same pass as the
  // haze and the cones (render/passes/atmosphere.js) and composited front to back, so it has
  // billows, holes, overhangs and a ragged lid, and a ray sees its insides shaded like a cloud
  // rather than a flat wash. Being marched against frame depth also makes it occluded by walls and
  // by a body the way the frame already is.
  //
  // The field is sampled in WORLD space, so the smoke is fixed to the ground: walking through it
  // moves it past you instead of carrying it along. It does not crawl on its own — `drift` is 0, and
  // anything above that is metres a second of slow creep. `height` is the bank's usual top in metres
  // (its tallest billow stands 1.6 of it), `density` how much of the frame it covers, 0 to 1, `scale`
  // how big its rolls are, and `vertical` how much finer the field is read vertically than
  // horizontally — 1 is cubes, above that the rolls are wider than they are tall. `erode` is the low
  // end cut away: 0 is a solid block, 0.42 leaves billows with gaps between them, and much above 0.5
  // tears it into separate clouds. `steps` is the march through the bank.
  //
  // `stir` is how the fight moves it, as a fluid (render/smokeStir.js): a grid of `cell` metres over
  // the room and a `margin` round it, holding the smoke's mass and its velocity. A push carries the
  // mass and lays what it blows out into a ridge along the edge of the hole; velocity dies over
  // `damp`, is smeared by `viscosity`, the carried smoke eases home over `settle` and the room's
  // usual cover creeps back over `refill` (all per second). `walk`, `shot` and `wind` scale what a
  // body, a bolt and a charge each do to it.
  //
  // `glow` is how much a bolt lights the smoke it passes, and `glowReach` the radius of that light.
  smoke: {
    on: true,
    density: 0.6,
    height: 2.1,
    scale: 0.38,
    vertical: 1.9,
    erode: 0.42,
    drift: 0,
    steps: 20,
    colour: '#AEB8C2',
    glow: 2.5,
    glowReach: 1.6,
    // How much the clock takes off in sunlight: 0 ignores the hour, 1 lifts it completely at noon, and
    // the starting 0.6 keeps a thin ground haze in the sun and the full bank at night.
    dayScale: 0.6,
    stir: {
      cell: 0.25,
      margin: 4,
      reach: 3,
      damp: 2.6,
      viscosity: 0.8,
      settle: 0.2,
      // Slow: smoke a fight has blown away stays gone for a good while, and comes back over ~20 s.
      refill: 0.1,
      blur: 2.5,
      walk: 1,
      shot: 1,
      wind: 1,
    },
  },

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
      // The blade layer's own colour: the vertical ramp to the tip is applied in its shader, in three
      // hard steps, so one colour carries the whole field.
      blade: '#4C5B3A',
      wood: '#6B4A32',
      oxblood: '#6E2A2E',
    },

    // The bolt the shot fires: a white core inside a halo of the thrower's own team colour, so a shot
    // reads as theirs. The light it carries takes the team colour too, which is what warms the wall or a
    // dummy it passes.
    bolt: {
      core: '#FFFFFF',
      // How much of the team colour the halo keeps: 1 is the colour itself, 0 a white glow.
      halo: 0.85,
    },

    vagrant: {
      tunic: '#2F4A4F',
      wraps: '#E8DCC4',
      leather: '#8A4B2A',
      metal: '#B8925A',
      skin: '#C98F6B',
      hair: '#D9D4CC',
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

    // The portal's stone, and the cold light its surface throws on the ground in front of it. The
    // surface itself is shader white; these are only what it is set into.
    portal: {
      // Only the stand-in frame uses these two: the door itself is the kit's stone.
      stone: '#2B2F36',
      trim: '#3C424B',
      light: '#DCE8F5',
      // The surface, darkest to brightest, in DISPLAY values. The shader converts them to the linear
      // light the chain renders in; writing display numbers straight out put every band above the
      // bloom threshold, so the halo buried the bands and the surface read as one still white shape.
      // Two bands sit under the threshold and the brightest sits over it, which is what lets the crests
      // spill a little while the body of the water keeps its shape.
      water: ['#3A3F47', '#565D66', '#8A929B', '#E9F1F8'],
    },

  },
};

export const PALETTE = CFG.colors;

// The portal's size in metres, once scaled: the whole of its footprint, and the opening inside it that the
// water fills. Read by the page (portal.js, grassPatch.js) and by the node tools, so a size is set in one
// place and every consumer — collision, cleared grass, the check — agrees on it.
//
// The opening sits `opening.x` off the model's own centre, and the group is placed by the opening, so the
// frame's extents are measured from the opening and not from the piece: frameLeft and frameRight are not
// symmetric. `outline` is the soffit with the scale on it, the water's own top edge, and `crown` is how
// tall the opening is at its highest — not `laneHead`, which is where the arch starts.
export function portalFootprint() {
  const { scale, model } = CFG.portal;
  const { opening } = model;
  return {
    scale,
    halfWidth: (model.width / 2) * scale,
    depth: model.depth * scale,
    height: model.height * scale,
    laneHalf: opening.half * scale,
    laneHead: opening.spring * scale,
    crown: opening.crown * scale,
    outline: opening.profile.map(([x, y]) => [x * scale, y * scale]),
    frameLeft: (-model.width / 2 - opening.x) * scale,
    frameRight: (model.width / 2 - opening.x) * scale,
    // Where the door has to sit inside its own group for the opening to stand on the group's origin.
    doorOffsetX: -opening.x * scale,
  };
}

// The range each look control moves within, kept beside the values rather than in the panel so the
// pass that clamps and the slider that writes read the same numbers. DEFAULTS says where a control
// starts; this says how far it goes.
export const LOOK_RANGES = {
  room: {
    // Haze is only legible between about 0.03 and 0.08: past 0.08 the far wall merges into the void
    // and the frame goes flat (0.2 is a single flat colour), so the slider stops at the useful end.
    fogDensity: [0, 0.08],
  },
  // The smoke on the ground: how much of the frame it covers, how tall the layer stands, how big its
  // curls are and how fast it crawls.
  smoke: {
    density: [0, 1],
    height: [0.2, 4],
    scale: [0.05, 1.5],
    // How much finer the field is read vertically: 1 is cubes, and past about 4 the rolls are so wide
    // they flatten into strata, so the slider stops short of that.
    vertical: [0.25, 4],
    // The low end cut away. 0 is a solid block; past 0.6 the bank breaks into separate clouds and by
    // 0.9 there is little left to stand in.
    erode: [0, 0.9],
    drift: [0, 2],
    dayScale: [0, 1],
    steps: [4, 32],
    glow: [0, 6],
    glowReach: [0.4, 5],
    stir: {
      settle: [0.02, 2],
      refill: [0.02, 2],
      // How syrupy the flow is: 0 is thin and quick to smear, 3 holds the shape a push gave it.
      viscosity: [0, 3],
      walk: [0, 3],
      shot: [0, 3],
      wind: [0, 3],
    },
  },
  // The bolt's flight and its light. Speed in metres a second, size in metres at the core, light in
  // candela and reach in metres. None of these reach a material: render passes and the bolt system read
  // them, so a slider can change them while the scene is running.
  bolt: {
    speed: [6, 60],
    size: [0.02, 0.4],
    light: [0, 60],
    lightRange: [1, 20],
    life: [0.2, 4],
    trail: [0, 5],
    sparks: [0, 48],
    kick: [0, 1],
    hit: [0, 1],
    pull: [0, 0.3],
  },
  // The drawing buffer's size, as a share of the device pixels the window reports, and the most device
  // pixels per CSS pixel that share is measured against. 0.5 is a quarter of the pixels of 1 and is the
  // fastest the frame ever gets; 1.5 is above native on a standard screen.
  render: {
    scale: [0.5, 1.5],
    ratioCap: [0.75, 2],
  },
  toon: {
    count: [2, 5],
    softness: [0, 1],
    bands: [0, 1],
  },
  // A blade layer that covers the grass cells and the whole apron is a lot of ground: the test page's
  // density over 88 m² is about 630k blades here, so the slider reaches well past the starting 30k.
  // The floors of count and fade are set so the field can never be emptied by accident: below about
  // 8000 blades the density over 2791 m² is under 3/m², which reads as bare ground, and fade is a
  // radius around the player, so 6 m still draws the tufts underfoot.
  grass: {
    count: [8000, 400000],
    height: [0.1, 1.2],
    width: [0.03, 0.3],
    wind: [0, 3],
    chunk: [4, 40],
    // How far from the player a blade keeps its three segments. Past it a whole chunk is drawn as a
    // one-segment card: the same field, a third of the triangles. Below about 15 m the swap shows on
    // blades underfoot, which is why the slider stops there.
    detail: [15, 200],
    fade: [6, 90],
    // The room's field has no radial edge: it fills the floor and the apron, and the apron's own rim and
    // the view distance are what end it.
    reach: [0, 120],
  },
  // Seeing yourself behind cover: the hole's size and how much of the cover it takes away.
  xray: {
    strength: [0, 1],
    radius: [0.04, 0.36],
  },
  // The clock: 24 hours around the dial, and a cycle that can run from stopped to four hours a second.
  daynight: {
    hours: [0, 24],
    speed: [0, 4],
  },
  // A gust's bend at a blade's tip, how long it takes to die out, and how far the wedge it bends opens
  // past the move's own arc.
  gust: {
    scale: [0, 4],
    life: [0.15, 2],
    spread: [0.25, 2],
  },
  portal: {
    flow: [0, 3],
    // The surface's brightest band is already near white in linear light, so the slider stops where the
    // water still has bands in it: past about 1.6 the whole face crosses the bloom threshold and the
    // shape washes out — the state this control used to start in.
    brightness: [0, 1.6],
  },
  floor: {
    metres: [0.5, 8],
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
