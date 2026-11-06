// Every tunable and every locked color for the test scene, taken from SPEC.md.

// The card set ships as data (cards/starter.js) and lives here, in the settings, so it is in every export: the
// one body, the pool a deck is drawn from, the suits they belong to, and the deck a run starts with.
import {
  DEFAULT_BASES,
  DEFAULT_LIMITS,
  DEFAULT_PASSIVES,
  DEFAULT_POOL,
  DEFAULT_START,
  DEFAULT_STATUSES,
  DEFAULT_SUITS,
} from './cards/starter.js';
import { DEFAULT_SPECIALS } from './cards/specials.js';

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
    fogColor: '#2B3651',
    // Haze starts 1/density metres out and is full at 2/density: 0.026 matches phase 1's Fog(38.4, 81.6).
    fogDensity: 0.008,
    // The most the haze ever covers, 0–1. It thickens without end past the near edge but stops here, so
    // the valley's far ridges still stand out of it as shapes rather than going to one flat colour.
    fogMax: 0.9,
    // Which arena is live: 'kit' builds it from assets/mapctrl_kit.glb, 'placeholder' is the blockout.
    mode: 'kit',
    // How many named pieces the kit still supplies, so a short load is reported instead of half a room.
    // Phase 6 builds the floor's path and all the nature in src/world/hub/ (and no walls at all), so the
    // room keeps three pieces out of the file — the broken pillar, the brazier and the gate arch, which is
    // the portal's door — and the rest are dropped at load rather than cut out of the GLB.
    kitPieces: 3,
    // Broken pillars stand among the ruins on the back rim, either side of the walls round the portal, as in
    // the hub reference; the west one nearest the front has fallen and lies in the grass.
    pillars: [
      { x: -12.4, z: -12.6 },
      { x: -15.2, z: -6.8, fallen: true },
      { x: 12.8, z: -12.2 },
      { x: 17.2, z: -2.6 },
    ],
    // The kit's braziers, a point light in each bowl. Two flank the portal on the shrine's court, so the door
    // and its fires are the brightest things on the summit; the third stands beside the path halfway up, on
    // its east side, as in the hub reference.
    braziers: [
      { x: -3.7, z: -13.9 },
      { x: 3.7, z: -13.9 },
      { x: 4.6, z: 1.2 },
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
    // Keeps the frame on the summit (camera/clamp.js). The focus is held far enough inside the ground's
    // outline that the bottom edge of the screen never reaches the lip, so a body walking south past that
    // point walks on with the world standing still rather than dragging the drop into frame. `inset` is
    // metres of slack on top of the frame's own reach, for the roll of the lip and the fog over it.
    edgeHold: { enabled: true, inset: 0.6 },
    freeFly: { speed: 9, boost: 4, look: 0.0028 },
  },

  time: { scale: 1, steps: [0.1, 0.25, 0.5, 1] },

  // The feel meters' overlay (debug/feelMeters.js): input and hit latencies, frame data as played, and the
  // locomotion numbers, in 60 Hz ticks. P holds the game and resumes it, `.` steps one tick while held.
  // `hurtboxes` rings every body that can be struck (cyan while a roll makes the hero untouchable).
  debug: { meters: true, hurtboxes: false },

  players: [{ hero: 'vagrant', scheme: 'mouse', spawn: { x: 0, z: 1 } }],

  // The special (F, room.js). The damage and size now come from the pinned special card (cards/specials.js);
  // these are the fallback for a build with no card at all. `imbue` is the default number of seconds a card
  // stays lit on the blade: a card's own `imbue` (cards/starter.js) wins, and this is what is used when it
  // does not say. The blade is bare steel until a card is lit (cards/actives.js, game/vfx.js).
  // `levelRadius` is how much more floor a special covers for each level of the hold after the first: the card's
  // own radius on a tap, 1.35x at level 2 and 1.7x at level 3 at 0.35, and the release's ring is drawn at whatever
  // that comes to, so the circle on the ground is the area that is hit.
  // dotMul: a special's hits leave the pinned card's `dps` times this as a burn; lingerDps: the aftermath on the
  // ground burns what stands in it for the special's damage × level × this, a second (room.js burnField)
  ult: { damage: 30, radius: 2.2, length: 5, imbue: 8, imbueOn: true, levelRadius: 0.35, dotMul: 3, lingerDps: 0.5 },

  vagrant: {
    health: 80,
    height: 2.3,
    radius: 0.5,
    runSpeed: 5.5,
    walkSpeed: 3.0,
    accelTime: 0.07,
    decelTime: 0.06,
    // The sprint's own ramp up to its pace (it is faster, so it takes a touch longer to reach).
    sprintAccelTime: 0.1,
    // The feet's turn, while the keys are what carry the body: the top speed of the swing in radians a
    // second, and the seconds it leans into it out of the last swing and settles out of the last degrees
    // (core/turnFeet.js). A 45° change in the keys is a swing of a few frames, not a snap on the tick; a
    // rate of 0 is the old snap.
    turnRate: 12,
    turnEase: 0.09,
    // Turning to face the cursor is the aim's, not the body's: see `aim.turn`.
    // Run speed while strafing (90° off the facing) and backpedalling (180°), as shares of the forward pace;
    // in between it is blended on the angle.
    strafeSpeed: 0.95,
    backSpeed: 0.8,
    // What a sprint faces: 'move' turns the body to where it runs, 'mouse' keeps it on the cursor.
    sprintFacing: 'move',
    // The lower body's twist toward the run while the chest stays on the cursor: how fast it follows, in
    // ticks, and the angle off the facing (degrees) past which the legs run backwards instead.
    twist: { ticks: 3, backAt: 110, forwardAt: 70 },
    // The dodge is a roll in the held direction (the facing when nothing is held): `ticks` long, covering
    // `distance` metres, untouchable from tick invuln[0] to invuln[1], and able to cut into an attack from
    // `attackFrom`. The body faces the roll and snaps back to the cursor as it ends. `through` rolls through
    // enemies (walls and props still stop it); one it ends inside, it carries on out of the far side.
    roll: { distance: 3.8, ticks: 22, invuln: [1, 12], attackFrom: 16, cooldown: 0.4, wishMemory: 0.2, through: true },
    // The guard (right button held): the blade lifted flat across the body. It comes up over `raise` ticks
    // and down over `lower`, and stops blows from `holdFrom` ticks raised. The body moves at `move` of its
    // pace and does not sprint. A blow inside `arc` degrees of the facing is stopped: no stun, a `hitstop`
    // tick freeze, a `push` metre shove and a `flash` tick white flash; one from behind lands as ever.
    //
    // A blow that arrives within `deflectWindow` ticks of the key going down is a perfect deflect instead
    // (combat/deflect.js): the blade rings, the freeze is `deflectHitstop` ticks, the shove only
    // `deflectPush` metres, and the body behind the blow is thrown out of its swing (CFG.creep.deflect). The
    // guard still has to be up past `holdFrom` for any of it, so the window has to be longer than that to
    // mean anything, and a window of 0 turns the deflect off.
    block: {
      raise: 4, lower: 6, holdFrom: 3, move: 0.45, arc: 150, hitstop: 4, push: 0.3, flash: 2,
      deflectWindow: 12, deflectHitstop: 9, deflectPush: 0.12, deflectFlash: 4,
    },
    // The breath the guard is paid out of (game/vitals.js, characters/hero.js): a blow stopped on the blade
    // costs `blockCost` plus `blockPerDamage` of its own damage; one turned costs `deflectCost` and
    // `deflectPerDamage`, so a deflect is cheaper than a hold; one that lands takes `hitCost` plus
    // `hitPerDamage` as the wind goes out of the body. A heavy blow multiplies the cost by `heavyScale`.
    // It comes back `regenDelay` seconds after the last spend, at `regen` points a second, and at zero the
    // guard breaks: it drops, stays down `breakStun` ticks at the least, and cannot be raised again until the
    // pool is back to `recoverShare` of its ceiling. All of that is the guard's; the body keeps its limbs —
    // a roll or a cut is always theirs to ask for, at 0 breath as much as at 100. `max` is only the ceiling
    // when no deck says one (a card's `stam`).
    //
    // A blow that lands is the heaviest thing that happens to the pool — a third of it from one Creep blow, and
    // `hitRegenDelay` seconds before any of it comes back — because a body that just took one has had the wind
    // knocked out of it, not merely paid for a guard it held.
    //
    // What keeps a held guard from paying for itself between blows is not the delay alone but the arithmetic:
    // in the gap before the next blow the pool is refilling for only `cycle - regenDelay` seconds (a swing is
    // `creep.cooldown` plus the clip's 2.5 s: 3.1 s), which at the shipped numbers is 1.1 s × 14/s = 15 points
    // back against a ~30-point block. So the bar still falls blow after blow, and only slowly — a held guard
    // lasts about seven blows, and breaking off for two seconds is worth doing. A deflect (a sixth of a block)
    // is what keeps the breath for the whole fight.
    stamina: {
      max: 100,
      regen: 14,
      regenDelay: 2.0,
      blockCost: 14,
      blockPerDamage: 0.8,
      deflectCost: 2,
      deflectPerDamage: 0.15,
      // Swinging costs breath too: every cut in the string takes `attackCost`, a finisher or the special takes
      // `attackHeavyCost`, and a roll takes `rollCost`. A body that spends its wind on cuts cannot block with
      // what is left — that trade is the point of the pool, so a cut is paid for even when it misses, and a
      // roll is paid for because it is travel, not a free dodge (its invuln ticks are still the answer to a
      // blow; they just are not free).
      attackCost: 7,
      attackHeavyCost: 12,
      rollCost: 12,
      hitCost: 16,
      hitPerDamage: 1,
      hitRegenDelay: 2.5,
      heavyScale: 1.3,
      recoverShare: 0.35,
      breakStun: 20,
    },
    // The body taking a blow (characters/hero.js, characters/vagrantModel.js): the react clip plays over the
    // whole body for as long as the blow holds it, and nothing the body was doing shows through. A light blow
    // is a `flinchTicks` flinch — the clip's first doubling and back; a heavy one is a `staggerTicks` stagger,
    // which is most of the gut reaction. The pose takes the body over in `blendIn` ticks and hands it back in
    // `blendOut`, both eased. `stagger` is the slot the clip comes from (model.clipSlots).
    //
    // Death is the same body going down: the react clip held at `deathHold` seconds — doubled over — while the
    // body tips forward `fall` degrees about its feet over `deathTicks`. It lies there for `downSeconds`, then
    // gets up on its own over `riseTicks` with `reviveShare` of its health back, so a death costs the fight a
    // few seconds rather than the run (main.js, game/battle.js revive).
    react: {
      flinchTicks: 14,
      staggerTicks: 30,
      blendIn: 3,
      blendOut: 6,
      deathTicks: 26,
      deathHold: 0.47,
      deathFall: 78,
      // How far over to one side it goes as it falls, so it is a body going down and not a plank on a hinge.
      deathSide: 8,
      downSeconds: 2.5,
      reviveShare: 0.5,
      riseTicks: 22,
      // Getting up off the ground: a beat gathering itself for `riseGather` of the rise, then a push up that
      // overshoots upright by `riseOver` before it settles. Only used while the get-up slot has no clip.
      riseGather: 0.18,
      riseOver: 0.04,
    },
    // How the blade model (assets/vagrant/vagrant_blade.glb) sits in the fist. The fist's own frame comes
    // from the finger bones (grip across the palm, blade out of the thumb side, edge the way the fingers
    // point); the blade is scaled to `length` metres with the point `grip` of the way in from the pommel in
    // the palm. `flip` turns it end for end if a file has the pommel at the other end, `edge` (±1) picks which
    // long side leads, and `roll` turns it about its own line.
    blade: { length: 0.95, grip: 0.1, flip: false, edge: -1, roll: 0 },
    // The rigged model's clip slots (assets/paths.js, characters/vagrantModel.js): one role to one file in
    // assets/vagrant/anims/, the way the Creep's clips already work. The files are Mixamo's, downloaded onto
    // this rig without the skin, and a clip is known by its file name in lower case with the words joined by
    // '_'. A role whose file is not there falls back to the clip it plays today, so a missing file never
    // leaves the body in a T-pose. The walk and the run set the body's own speeds and every clip plays at its
    // own pace. `stagger` is the flinch; the death, sit and get-up slots come with their goals.
    model: {
      clipSlots: {
        idle: 'standing idle.fbx',
        walk: 'standing walk forward.fbx',
        run: 'standing run forward.fbx',
        sprint: 'unarmed run forward.fbx',
        light1: 'standing melee attack horizontal.fbx',
        light3: 'standing melee attack downward.fbx',
        light4: 'standing melee attack 360 low.fbx',
        special: 'standing melee attack 360 high.fbx',
        roll: 'sprinting forward roll.fbx',
        stagger: 'standing react large gut.fbx',
        // No death clip has been made for this body yet, so the slot is empty and the role falls back to the
        // react clip (assets/paths.js HERO_CLIP_FALLBACK), held while the body goes down. A file dropped into
        // assets/vagrant/anims/ and named here takes over with nothing else to change. The same goes for the
        // two the fall really wants: `knockdown` (a body going over) and `getup` (a body pushing itself up),
        // both pending on the asset session. While they are empty the body is tipped over by code
        // (characters/hero.js, CFG.vagrant.react.deathFall/deathSide and the rise curves).
        death: '',
        knockdown: '',
        getup: '',
      },
      // How fast the walking clips play, and the body with it: the run's rate also scales the speed the body
      // moves at, so a planted foot stays planted at any rate. The moves' clips are timed by their frame data
      // and retime segments (CFG.moves.vagrant.*.anim), not by a rate.
      runRate: 1.45,
      // The stride widened past the clip's: each thigh's swing about its mean multiplied by `swing`, each
      // knee's by `kneeSwing`. The body's pace is measured with it, so a longer stride is also a faster run.
      swing: 1.4,
      kneeSwing: 1.1,
      // Radians the thighs are drawn in toward each other while the body moves, for a narrower stride than
      // the clip's own; and the gust each foot puts through the grass where it lands.
      legsIn: 0.14,
      step: { radius: 0.75, strength: 0.55 },
      // One cut into the next: the share of the new cut's startup the arm takes to travel from the last
      // cut's end pose up into the new wind-up (0 pops it there over the move's own blendIn).
      chainBlend: 1,
      // The guard pose: the sword arm of move `from`'s clip as it is at `at` of it, and the fist turned so the
      // blade lies along `point` (the body's own frame: +x its left, +y up, +z ahead). `light1` at 0.55 puts
      // the fist at chest height (1.62 m on the 2.3 m body), 0.3 m right of the middle and 0.5 m ahead, so the
      // blade comes down flat across the chest; `.nullrouter/tools/guard-pose.mjs` reads the pose without a
      // browser and the panel's "Pose · clip time" slides it.
      guard: { from: 'light1', at: 0.55, point: [1, 0, 0.2] },
    },
  },

  // `bufferTicks` is how long a press waits to be used, per action, in 60 Hz ticks; `buffer` (seconds) is
  // for the actions it does not name. A buffered press does not run down while the body is in hitstop.
  input: {
    buffer: 0.15,
    bufferTicks: { attack: 10, special: 10, dash: 8 },
    deadzone: 0.18,
    sprintStick: 0.85,
  },

  aim: {
    assist: 12,
    // The body faces the cursor at all times; off, it faces where it runs and only an attack turns it.
    faceCursor: true,
    dashTowardCursor: false,
    // The body does not snap round to the cursor: it turns to it (core/turn.js). `rate` is the top speed of
    // the turn in degrees a second (0 snaps on the tick, as it used to); the aim has to hold `deadzone`
    // degrees off the facing for `delay` seconds before the body starts, and the turn leans in and settles
    // out over `accel` seconds. A body standing still only turns `freeAngle` degrees either way from where
    // its feet are planted — past that it has to move, which plants and turns as it goes. Everything here is
    // in the lab's Feel · turning group and travels in the feel presets.
    turn: { rate: 900, deadzone: 6, delay: 0.05, accel: 0.05, freeAngle: 150 },
    soft: { cone: 60, range: 4 },
    reticle: { radius: 0.26, width: 0.05, stickRange: 6 },
  },

  combat: {
    fps: 60,
    attacksEnabled: true,
    // A press inside `comboWindow` seconds of the last light carries the chain on to the next one.
    comboWindow: 0.3,
    // Holding the attack key `stringHold` ticks throws the string, once per hold: the click's cut comes out
    // as ever and the string follows it the tick the cut's active frames end.
    stringHold: 18,
    // Ticks the body waits after a move has ended before a buffered attack may start: the breath between
    // cuts. 0 lets the next cut cancel straight in (the "Original" preset has the old 10).
    chainDelay: 0,
    // Each attack plays to its end: a press while one plays waits in a queue of `queueDepth` and comes out
    // the tick it ends (off, presses cut in on the moves' cancel windows instead). `rollCancels` lets the roll
    // cut any move at any tick, and empties the queue. A combo is three cuts: every one of `openers` in a
    // random order (never opening on the same one twice running), then the `finisher`. `chainOverlap` lets
    // a queued cut start that many ticks before the last one ends, as a lead in front of its startup — its
    // strike lands on the same tick as without — so the arm travels out of one cut into the next over the
    // lead and the startup instead of stopping and snapping (0 waits for the very end).
    queue: true,
    queueDepth: 2,
    rollCancels: true,
    openers: ['light1', 'light3'],
    finisher: 'light4',
    chainOverlap: 6,
    // Each attack on or off, to try one at a time. A combo steps over a cut that is off; off, the string's
    // key does nothing.
    allow: { light1: true, light3: true, light4: true, special: true },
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
    // The colour a body flashes when it is hit, fading back to its own over the hit's flash frames.
    hitFlash: '#FF5FA8',
    kill: { hitstop: 0.03, shake: 0.1 },
    // A Creep's swing landing on a hero who is not rolling: the hero's hitstop and flash in ticks, the shove
    // in metres and the camera's shake.
    playerHit: { hitstop: 6, shake: 0.08, knockback: 0.8, flash: 3, color: '#E83A8C' },
    // The ring off a perfect deflect, on the camera where an ordinary block barely moves it: metres of shake
    // and its ticks (combat/resolve.js). The blow's own shake still runs; this is the blade turning it.
    deflect: { shake: 0.12, shakeTicks: 8 },
    // A blow that broke the guard (game/vitals.js: the breath ran out) rings harder than either of the two
    // that stop on the blade — the guard is gone and the body is open (combat/resolve.js).
    guardBreak: { shake: 0.22, shakeTicks: 10 },
  },

  // Hit feedback, every piece of it switchable and scaled here for all moves at once; each move's hit
  // events (CFG.moves.*.hits) carry their own amounts. No particles: all of it is time, pose, colour and
  // camera.
  //
  //   snappiness   divides every move's startup and recovery (not its active frames): 1.25 is a quarter faster
  //   hitstop      both bodies freeze for the event's ticks (× scale); the target shakes along the hit
  //   vibrate      that shake, in metres at the event's `vibrate`, flipping side every `vibrateRate` ticks
  //   flash        the target goes `flashColor` for the event's ticks, then fades over `flashFade`
  //   knockback    the target is shoved the event's metres over `knockbackTicks`, once its hitstop ends
  //   squash       the target pops out of scale by `squashAmount` on the hit and settles over `squashTicks`
  //   reaction     the target flinches on the hit tick (Creeps: an additive flinch and a lean)
  //   shake        the camera jolts along the hit, the event's metres for its ticks; `screenShake` is the
  //                player's accessibility slider over all of it
  //   zoom         the camera punches in by the event's share of its field of view and eases back
  //   slowmo       the event's global slow-down (finishers), as [time scale, ticks]
  feel: {
    snappiness: 1,
    hitstop: true,
    vibrate: true,
    vibrateScale: 1,
    vibrateRate: 1,
    flash: true,
    flashColor: '#FFFFFF',
    flashFade: 2,
    knockback: true,
    knockbackTicks: 6,
    squash: true,
    squashAmount: 0.08,
    squashTicks: 6,
    reaction: true,
    shake: true,
    screenShake: 1,
    zoom: true,
    zoomScale: 1,
    slowmo: true,
    // The body's position and turn drawn between the last two ticks on screens faster than 60 Hz.
    interpolate: true,
  },

  vfx: {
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
      // A roll leaves the ground smoke behind it: `smokeShove` is the strength of the one push at the start, over
      // `rollRadius` metres, against `stir.roll` times a footstep's grip on the field.
      smokeShove: 3,
      rollRadius: 1.3,
    },
    // The build colour's glow: how far the bright core is pushed towards white on the body band and the dash
    // trail (vfx/look.js).
    aura: { glow: 0.4 },
    // The VFX kit's look (src/vfx/, game/vfx.js): the Style Lab's values as it handed them over. Palettes are the
    // fallback for elements no card colours; a card's own hex wins. `looks` are per-element shader knobs.
    kit: {
      palette: {
        core: "#f2fdff",
        main: "#55d6ff",
        deep: "#1d4fe0"
      },
      dust: "#bdb3a6",
      // The body aura: the kit's column of light, foot ring and rising wisps. Off — the body is lit by the room,
      // not by an aura of its own, and a special charging must not flare one back on.
      bodyAura: false,
      auraStrength: 0,
      // How much element sits on the blade while a card is lit: the sheath along the steel, and the small marks
      // (a trickle of tiny particles, vfx/effects/wear.js) that say which element it is.
      bladeAura: 0.34,
      wear: 1,
      // Everything the game says on screen, as a multiple of the size it was written at: the damage numbers and
      // the words over a body (a hit's tag, a buff or a debuff landing, "Backstab!"). Above 1 is bigger everywhere
      // at once, and the sizes stay in proportion to each other — a crit still reads bigger than a plain hit.
      say: 2.3,
      // How far card colours are calmed before effects draw them (0 = as printed on the card, 1 = grey): saturation
      // comes down by this much and the brightest tones are kept off white, so a neon card never reads harsh.
      soften: 0.3,
      // The circles' `petals` layer — lens-shaped leaves lying on the floor — off: they read as flower petals,
      // not as light, and the game draws none of them. On puts them back on every circle that asks for them.
      petals: false,
      // How much of the card's smoke aura there is (vfx/effects/auraSmoke.js), 0..1.5: a lit card's body veil, the
      // bank at the feet and the chest haze. Kept under 1 — the hero has to read through it — and the panel can
      // take it further down without changing its shape.
      cardSmoke: 1,
      // What a buff looks like on a body (vfx/feedback.js StatusFX buffLook): 'smoke', the same smoke a lit card
      // wears — soft puffs on the outline and a bank at the feet; 'kit', the kit's own envelope of light round the
      // model, which on a 3D character reads as a costume stuck over it; 'off', the tag and the floor ring only.
      // Debuffs and element statuses keep their own looks whatever this says.
      buffLook: "smoke",
      // How much of the blade's own width the element's sheath covers (1 is the kit's table, which is already
      // small): the lit element clings to the steel instead of burning in a cloud around it.
      sheathWidth: 0.42,
      // Flames at a share of the kit's own size: a special burns at the floor for a moment, it does not billow.
      flameScale: 0.6,
      // The one size the specials and casts are built at (effects/ult.js numbers are metres times this). Kept at
      // 1: a special is a burst of light and grit, not a firestorm.
      fxScale: 1,
      smokeSoft: 0.75,
      circles: "soft",
      specialStyle: "auto",
      pullOut: 1.45,
      outlineWidth: 0.022,
      footGlow: 0.12,
      embers: 0.1,
      emberSize: 0.6,
      trailLife: 0.18,
      sweepReach: 1.8,
      sweepExact: false,
      arcTrail: false,
      roundTrail: false,
      trailSmooth: 0,
      edge: 0.8,
      edgeWidth: 0.05,
      arcSpan: 0,
      arcHeight: 1.0,
      arcTime: 0.12,
      preview: "cards",
      ultStyle: "auto",
      statusFloor: false,
      statusRim: false,
      previewMerge: "none",
      sweepLife: 1.5,
      hitstop: 0.055,
      shake: 0.22,
      ink: "#6e1020",
      element: "fire",
      merge: "none",
      elements: {
        fire: {
          core: "#fff3b0",
          main: "#ff8a1f",
          deep: "#d1301b"
        },
        lightning: {
          core: "#ffffff",
          main: "#9fb6ff",
          deep: "#6a3df0"
        },
        water: {
          core: "#effcff",
          main: "#3cb8ff",
          deep: "#1748c9"
        },
        wind: {
          core: "#ffffff",
          main: "#8ff5cf",
          deep: "#2fae8e"
        },
        ice: {
          core: "#ffffff",
          main: "#a9ecff",
          deep: "#3d8fe0"
        },
        poison: {
          core: "#efffa8",
          main: "#86e534",
          deep: "#2f8f1e"
        },
        dark: {
          core: "#efe2ff",
          main: "#9b5cff",
          deep: "#1c0a33"
        }
      },
      looks: {
        energy: {
          noise: 1,
          noiseScale: 1,
          tongue: 1,
          curl: 0.4,
          flow: 1,
          glow: 1.2,
          shade: 0.6,
          soft: 0.3,
          fill: 0.38,
          smear: 0
        },
        fire: {
          noise: 1.2,
          noiseScale: 1,
          tongue: 1.3,
          curl: 0.7,
          flow: 1.2,
          glow: 1.6,
          shade: 0.6,
          soft: 0.35,
          fill: 0.3,
          smear: 0
        },
        lightning: {
          noise: 1,
          noiseScale: 1,
          tongue: 1,
          curl: 0.3,
          flow: 1.4,
          glow: 1.8,
          shade: 0.5,
          soft: 0.15,
          fill: 0.3,
          smear: 0
        },
        water: {
          noise: 1,
          noiseScale: 1,
          tongue: 1.1,
          curl: 0.6,
          flow: 1,
          glow: 1.2,
          shade: 0.7,
          soft: 0.35,
          fill: 0.34,
          smear: 0
        },
        wind: {
          noise: 0.8,
          noiseScale: 1,
          tongue: 1,
          curl: 1,
          flow: 1.3,
          glow: 1.2,
          shade: 0.5,
          soft: 0.3,
          fill: 0.3,
          smear: 0
        },
        ice: {
          noise: 0.8,
          noiseScale: 1,
          tongue: 1.1,
          curl: 0.2,
          flow: 0.6,
          glow: 1.4,
          shade: 0.7,
          soft: 0.2,
          fill: 0.32,
          smear: 0
        },
        poison: {
          noise: 1.2,
          noiseScale: 1,
          tongue: 1,
          curl: 0.5,
          flow: 0.8,
          glow: 1.1,
          shade: 0.7,
          soft: 0.45,
          fill: 0.3,
          smear: 0
        },
        dark: {
          noise: 1.1,
          noiseScale: 1,
          tongue: 1.2,
          curl: 0.8,
          flow: 0.9,
          glow: 1.4,
          shade: 0.5,
          soft: 0.3,
          fill: 0.32,
          smear: 0
        },
        // Radiance: the energy look, brighter and softer.
        light: {
          noise: 1,
          noiseScale: 1,
          tongue: 1,
          curl: 0.4,
          flow: 1,
          glow: 1.6,
          shade: 0.6,
          soft: 0.45,
          fill: 0.38,
          smear: 0
        },
        // Dune: the wind look, a little denser.
        sand: {
          noise: 0.8,
          noiseScale: 1,
          tongue: 1,
          curl: 1,
          flow: 1.3,
          glow: 1.2,
          shade: 0.6,
          soft: 0.3,
          fill: 0.36,
          smear: 0
        }
      },
      bloom: 0.45,
      chainGap: 0.9
    },
  },

  // The Vagrant's blade, every move as data (combat/moves.js runs it, combat/moveset.js builds it). The left
  // button chains three cuts — the horizontal and the overhead in either order, then the low spinning
  // finisher; holding the attack key throws the string. Every number is in 60 Hz ticks unless it says otherwise.
  //
  //   frames    startup / active / recovery; `follow` is the tail of the recovery that running breaks out of
  //   hits      hit events: `at` ticks into the active frames, then the event's damage share (`damage` × the
  //             move's), hitstop, knockback (m), reaction (flinch, stagger, launch), camera shake (m) and its
  //             ticks, zoom (share of the field of view), flash ticks, the target's vibration (m), slowmo
  //             ([scale, ticks]) and poise damage
  //   cancel    the tick from the start each kind of action may cut in: combo (the next cut, on a whiff; a
  //             cut that lands opens it the tick its hitstop ends), roll, attack (any other attack)
  //   steer     the share of the run the body keeps in [startup, active, recovery]
  //   magnet    the step toward an enemy in a `cone` (degrees) within `range` m at the start, up to `max` m
  //   anim      the retime of the clip onto the frames (characters/vagrantModel.js): the clip from `windup`
  //             s before its strike to `follow` s after it, `span` s of it across the active frames; the
  //             startup holds the anticipation pose for its last `hold` share, eased `startEase`; each
  //             phase samples a new pose every `step*` ticks (2 is "on twos"); the recovery plays `cut` of
  //             the follow-through, eased `recoveryEase`; `blendIn` / `blendOut` ticks into the move and
  //             back to running. A move with `marks` is one motion (the spin): the clip's [start, end] shares
  //             in `range`, and `marks` the shares of it the active frames start and end on.
  moves: {
    vagrant: {
      light1: {
        frames: { startup: 5, active: 2, recovery: 12, follow: 6 },
        damage: 8,
        hit: 'light',
        move: { distance: 0.35, ease: 'out' },
        steer: [0.25, 0, 0.5],
        magnet: { range: 3.6, cone: 70, max: 0.8 },
        hitbox: { radius: 2.3, arc: 110 },
        // The blade tip's path through the strike, measured in the page off the clip (.nullrouter/tools/
        // smear-page-probe.mjs): [degrees from facing, height, radius]. The smear draws it when the blade itself is
        // not followed, so a horizontal rises as it crosses left to right.
        smear: { keys: [[-30, 1.3, 1.75], [25, 1.7, 1.8], [95, 1.85, 1.45], [150, 1.6, 1.0]] },
        hits: [{ at: 0, hitstop: 4, knockback: 0.4, reaction: 'flinch', shake: 0.05, shakeTicks: 5, zoom: 0, flash: 2, vibrate: 0.035, slowmo: [1, 0], poise: 10 }],
        cancel: { combo: 8, roll: 7, attack: 9 },
        anim: { windup: 0.3, follow: 0.6, span: 0.1, hold: 0.35, startEase: 'out', stepStartup: 1, stepActive: 1, leadActive: 1, recoveryEase: 'out', stepRecovery: 1, cut: 0.9, blendIn: 1, blendOut: 7 },
        next: 'light3',
      },
      light3: {
        frames: { startup: 6, active: 2, recovery: 14, follow: 6 },
        damage: 12,
        hit: 'light',
        move: { distance: 0.5, ease: 'out' },
        steer: [0.25, 0, 0.5],
        magnet: { range: 3.8, cone: 70, max: 0.9 },
        hitbox: { radius: 2.6, arc: 200 },
        // The overhead: from above the head down to the front right, not a flat ring round the body.
        smear: { keys: [[-40, 2.7, 0.85], [-6, 2.05, 1.75], [22, 0.85, 1.72], [55, 0.85, 1.5]] },
        hits: [{ at: 0, hitstop: 6, knockback: 0.8, reaction: 'flinch', shake: 0.08, shakeTicks: 6, zoom: 0.01, flash: 2, vibrate: 0.05, slowmo: [1, 0], poise: 15 }],
        cancel: { combo: 9, roll: 8, attack: 10 },
        anim: { windup: 0.32, follow: 0.65, span: 0.1, hold: 0.35, startEase: 'out', stepStartup: 1, stepActive: 1, leadActive: 1, recoveryEase: 'out', stepRecovery: 1, cut: 0.9, blendIn: 2, blendOut: 7 },
        next: 'light4',
      },
      // The finisher: a low spin that takes everything round the body, held longest.
      light4: {
        frames: { startup: 10, active: 3, recovery: 20, follow: 8 },
        damage: 16,
        hit: 'heavy',
        move: { distance: 0.4, ease: 'out' },
        steer: [0.2, 0, 0.4],
        magnet: { range: 3.8, cone: 90, max: 0.9 },
        hitbox: { radius: 2.5, arc: 360 },
        // The low spin turns the other way from the lights, close to the ground.
        smear: { sweep: -1, height: 0.9 },
        hits: [{ at: 0, hitstop: 10, knockback: 1.6, reaction: 'stagger', shake: 0.14, shakeTicks: 9, zoom: 0.04, flash: 2, vibrate: 0.07, slowmo: [0.5, 4], poise: 40 }],
        cancel: { combo: 33, roll: 13, attack: 16 },
        anim: { windup: 0.4, follow: 0.7, span: 0.14, hold: 0.4, startEase: 'out', stepStartup: 1, stepActive: 1, leadActive: 1, recoveryEase: 'out', stepRecovery: 1, cut: 0.9, blendIn: 2, blendOut: 8 },
        next: null,
      },
      // The string (the attack key held): a slow draw, a held pause, a skip, and the impact at the end. The startup
      // draws slowly and holds the last `hold` of it still; the active frames are the skip, `move.distance`
      // metres in a blink through every enemy in the way (untouchable through it), each body passed marked
      // with a light cut that does not freeze anyone; `release.after` ticks after landing every marked body
      // is struck at once with the `release` event, hard.
      special: {
        frames: { startup: 22, active: 5, recovery: 30, follow: 6 },
        damage: 10,
        hit: 'heavy',
        falloff: 1,
        move: { distance: 6, ease: 'inOut', phasing: 'enemies', during: 'active' },
        invuln: [22, 27],
        steer: [0, 0, 0],
        magnet: { range: 0, cone: 0, max: 0 },
        hitbox: { radius: 1.6, arc: 360 },
        hits: [
          { at: 0, damage: 0.3, hitstop: 0, knockback: 0, reaction: 'flinch', shake: 0.02, shakeTicks: 3, zoom: 0, flash: 2, vibrate: 0, slowmo: [1, 0], poise: 5 },
        ],
        release: { after: 12, damage: 2.4, hitstop: 12, knockback: 2.2, reaction: 'stagger', shake: 0.2, shakeTicks: 12, zoom: 0.06, flash: 3, vibrate: 0.08, slowmo: [0.4, 8], poise: 60 },
        cancel: { combo: 57, roll: 0, attack: 57 },
        anim: { range: [0.05, 0.9], marks: [0.22, 0.7], hold: 0.4, startEase: 'inOut', stepStartup: 1, stepActive: 1, leadActive: 1, recoveryEase: 'out', stepRecovery: 1, cut: 1, blendIn: 2, blendOut: 8 },
        cooldown: 2.5,
        next: null,
      },
    },
  },

  dummies: {
    radius: 0.35,
    height: 1.7,
    armoredDamage: 0.5,
    dpsWindow: 3,
    // Down the west lawn: the open turf south of the forecourt, where the blades are thickest and nothing
    // stands within 3 m of the row (hub/placement.js keeps that ground clear of bushes and stones).
    spots: [
      { x: -12, z: 4, armored: false },
      { x: -12, z: 7, armored: false },
      { x: -12, z: 10, armored: true },
    ],
  },

  // The enemy line (game/enemyScale.js): each kind of foe as data — base stats in the units a card is written
  // in, the file its body is built from, its size, and how many cards it brings to the fight (none to three
  // for a common body, more for a boss). A spot in CFG.creep.spots names a `type` and a `level`; the level
  // raises hp, atk, speed and stam by `level.<stat>` a level above the first, and def and armor flat. The body
  // then draws `deckSize` cards off the run's own pool (cards/deck.js drawCards), seeded by `seed` and the
  // spot's index, and cards/stats.js adds them on — the same sum a player's deck goes through.
  //
  // `scale` multiplies the model's own size (1.2–1.8 m at scale 1), `radius` is the ring it is held off by and
  // the swing's reach is CFG.creep.reach. The shipped Creep at level 1 with no cards is exactly what it was
  // before there was a table: 120 hp (now 360), an 11-point blow, 2.2 m/s, at scale 3.
  enemies: {
    seed: 911,
    level: { max: 10, hp: 0.22, atk: 0.12, speed: 0.02, def: 0.5, armor: 0.35, stam: 0.1 },
    types: {
      // The three in the room. A Creep is the line every other is measured against; a Stalker is small and quick
      // and swings again almost at once, but a cut or two more puts it down; a Crusher is slow, armoured and its
      // blow takes a third of a bar. `tint` pulls the model toward a colour so they read apart; `cooldown` is the
      // stand-off after each swing (CFG.creep.cooldown when it has none).
      creep: {
        name: 'Creep',
        model: 'creep',
        color: '#C2456A',
        scale: 3.0,
        radius: 0.9,
        // The tier is what stops an enemy scaling: a basic creep never gets a card, a card creep carries one or
        // two, an elite two or three, and a boss plays by the player's rules (cards/slots.js). `slots` on a type
        // wins over its tier's own, and `limits` in CFG.cards keeps the unfair cards off the small tiers.
        tier: 'basic',
        deckSize: 0,
        cooldown: 0.6,
        base: { hp: 480, atk: 14, speed: 2.2, def: 2, armor: 0, dr: 0, stam: 100 },
      },
      stalker: {
        name: 'Stalker',
        model: 'creep',
        color: '#5FA8C8',
        tint: '#4F9FC4',
        scale: 2.3,
        radius: 0.75,
        tier: 'basic',
        deckSize: 0,
        cooldown: 0.15,
        base: { hp: 380, atk: 10, speed: 3.9, def: 1, armor: 0, dr: 0, stam: 100 },
      },
      crusher: {
        name: 'Crusher',
        model: 'creep',
        color: '#8A5A2E',
        tint: '#7A4A22',
        scale: 3.7,
        radius: 1.3,
        tier: 'basic',
        deckSize: 0,
        cooldown: 1.3,
        base: { hp: 720, atk: 28, speed: 1.6, def: 3, armor: 30, dr: 0, stam: 140 },
      },
      // Not placed yet: the line it would fight on is read by .nullrouter/tools/enemy-deck-check.mjs, and a
      // spot with `type: 'brute'` puts one in the room.
      brute: {
        name: 'Brute',
        model: 'creep',
        color: '#7E3350',
        scale: 3.6,
        radius: 1.4,
        tier: 'boss',
        slots: 4,
        deckSize: 4,
        boss: true,
        base: { hp: 220, atk: 16, speed: 1.8, def: 2, armor: 40, dr: 0, stam: 140 },
      },
    },
  },

  // The Creep (combat/creeps.js, characters/creepModel.js): assets/creep/creep.glb and its five clips in
  // assets/creep/anims/ (assets/creep/manifest.json says what they must be). It stands at its spot until a
  // hero comes within `aggro` metres, walks at them at its line's speed, swings when inside `reach`, flinches
  // on a hit and dies when its line's health runs out. What it is worth (health, damage, speed, size) is the
  // enemy line above, not here. A dead one sinks `sink` metres over its last second and stands up again at
  // its spot after `respawn` seconds.
  //
  // `stagger` is how many seconds a hit may take the body out of its swing again: a heavy cut flinches it at
  // most once in that window, and a hit whatever its size takes it out of a swing it has already started —
  // the arm is up, so that arm is open. Light cuts into an idle or a flinch only flash and count, so the
  // body can be hacked at without being frozen in a hit clip that restarts on every cut. `body` is the grass
  // round it: the radius the blades are held down over, and how hard it leans them as it walks.
  //
  // Three foes (CFG.enemies.types): a Creep at 4.5 m, a quick Stalker, a slow heavy Crusher.
  creep: {
    turn: 7,
    aggro: 7,
    leash: 16,
    reach: 3.0,
    // The stand-off after a swing: the clip runs its 2.5 s (the blow lands at 1.3 s of it) and then `cooldown`
    // seconds pass before the next one, so a blow comes every 3.1 s. The breath's `regenDelay` is longer than
    // that on purpose (vagrant.stamina) — blocking a blow must never be cheaper than the wait for the next.
    cooldown: 0.6,
    stagger: 1.4,
    // How it answers a hit, on the hit tick, every hit: an additive flinch over whatever it is doing and a
    // lean away from the cut (radians). `poise` is how much hit poise it takes before a hit interrupts what
    // it is doing (its swing, its walk) and holds it in the reaction for that reaction's ticks; it comes
    // back at `poiseRegen` a second. `mass` divides every shove. `clipStart` is how far into the hit clip
    // (seconds) the flinch starts, so tick 0 already shows it; `clipWeight` is its strength.
    react: {
      poise: 15,
      poiseRegen: 20,
      mass: 1.6,
      lean: 0.22,
      leanTicks: 10,
      clipStart: 0.12,
      clipWeight: 0.9,
      ticks: { flinch: 14, stagger: 28, launch: 40 },
    },
    // Its swing lands on the frame of its attack clip the swinging hand comes round on, not on a share of the
    // clip's length. The clip winds the body up and then spins: in the wind-up the RIGHT hand is carried out
    // across the front (it passes straight ahead at frame 19.75, 2.96 m up, and again at 32.36), while the
    // LEFT hand is drawn back behind the body — and the blow is that drawn-back hand coming round through the
    // front at frame 39.03: 3.38 m out, 2.4 m up, 745° a second round the body. `hand` names which one, so a
    // check can prove the shipped frame is that hand's pass and not the wind-up's.
    // All of it read off assets/creep/anims/attack.fbx by .nullrouter/tools/creep-swing-frame.mjs, which
    // prints every pass through straight ahead for whichever clip is in place. `clipSeconds` is the length
    // that frame was measured on, so a clip swapped in for a different length keeps the blow at the same point
    // of the swing. `arc` is how wide the swing covers at that frame (degrees, the same measure a move's
    // hitbox uses), out to `reach` above.
    swing: { contactFrame: 39, hand: 'left', clipFps: 30, clipSeconds: 2.5, arc: 140 },
    // A swing that comes off a perfect deflect (CFG.vagrant.block, combat/deflect.js) is thrown out of its
    // swing: the body is held in the reaction for `ticks` (a longer opening than any poise break), the hit
    // clip plays straight from its first frame, and it takes `stop` ticks of freeze where the blade rang. It
    // then stands off for `cooldown` seconds before it swings again, so a deflect buys a real opening.
    deflect: { ticks: 40, cooldown: 1.2, stop: 5, lean: 0.34, vibrate: 0.09, flashColor: '#BFE9FF' },
    // Where they stand, and what each one is: a `type` from CFG.enemies.types and a `level` (1 to that table's
    // `max`). A spot with no type is a Creep at level 1 — the room as it was before the enemy line existed.
    //
    // The field around it (combat/creepWind.js). `body` is the patch of grass a Creep holds down as it walks —
    // and, once it is going over and lying there, one that spreads to `lyingRadius` and eases to `lyingPush`,
    // dimming as the body sinks under the blades, so the grass answers a dying Creep until it is gone. `sing`
    // is the wind its swing throws, on the clip's own frames: the wind-up when the arm comes round on `frame`
    // (the frame the RIGHT hand passes straight ahead, the wind-up's pass), a burst at the blow, and one round
    // gust at the feet as it falls.
    body: { radius: 2.0, push: 1.5, lyingRadius: 2.8, lyingPush: 0.9 },
    sing: {
      frame: 19.75,
      windUp: { radius: 2.7, strength: 0.9, arc: 200 },
      blow: { radius: 3.2, strength: 1.7, arc: 160 },
      fall: { radius: 2.6, strength: 1.1 },
    },
    respawn: 6,
    sink: 1.2,
    spots: [
      { x: 6, z: -4, type: 'creep', level: 1 },
      { x: -6, z: -4, type: 'stalker', level: 1 },
      { x: 0, z: -6.5, type: 'crusher', level: 1 },
    ],
  },

  // The cards (src/cards, src/game/battle.js). `handSize` is how many cards the hand holds *besides* the base
  // card, so a full hand is the base plus three. From the moment something turns on the body, `drawSeconds`
  // brings one card up until the hand is full, and then drawing stops until a card has been put back under
  // the deck. `seed` is the shuffle's: the same seed is the same deck, so a check can play one without a
  // browser. `deckSize` is how many cards a deck is built from — the shrine screen insists on exactly that.
  //
  // `suits`, `bases`, `pool` and `start` are the card set itself, authored here rather than in code: a base
  // card is `{ id, name, suit, text, stats: { hp, atk, speed, def, armor, stam } }`, a pool card is
  // `{ id, name, suit, text, mods: { hp, atk, spd, def, armor, stam } }` (`spd` in percent points, the rest in
  // the base's units), and `start` is `{ base, cards: [ids] }` — the deck the shrine opens on. cards/shelf.js
  // reads it through cards/authoring.js at boot, logs whatever is wrong with it, and plays what is valid.
  cards: {
    handSize: 3,
    drawSeconds: 30,
    // How far a lit card's aura reaches: what stands inside this many metres of the body takes the card's passive
    // (its `onHit` status and `dps`, room.js passiveField), not only what the blade cuts.
    auraRadius: 2.4,
    // 'manual': the wait only says when a card may be drawn, and the player draws it (R, or a click on the deck).
    // 'timed': the deck draws on its own when the wait runs out.
    draw: 'manual',
    // Dev: draw with no wait and no fight needed; the panel's Cards buttons draw and put back.
    devFree: true,
    dev: { draw: 0, fill: 0, discardLast: 0, discardAll: 0 },
    deckSize: 10,
    seed: 7,
    // The card template's own look (ui/card/*), read by every face it draws and tuned live in the sandbox at
    // `?mode=cards`: the anime filter over the art, how many tone levels it keeps, how hard its ink edges are,
    // the width of the card's outline, how the body fades up under the art, and whether a row carries its
    // stat's icon.
    style: { celArt: true, levels: 4, ink: 0.55, border: 0, fade: 'smooth', statIcons: true },
    suits: DEFAULT_SUITS,
    bases: DEFAULT_BASES,
    pool: DEFAULT_POOL,
    start: DEFAULT_START,
    // The special cards (cards/specials.js) and which one this character carries, if any. A special card is never
    // drawn: it is equipped, one per character, and it is what F charges and fires. Its card sets the colour, the
    // burst style and the numbers, and the element cards in the hand tint it. `null` — the default — means the body
    // carries no special of its own: its moves are the cards it pins, and with nothing pinned F does nothing.
    specials: DEFAULT_SPECIALS,
    special: null,
    // The element effects and the effect cards' named passives, as data: what each does and how big, for the
    // combat side when a status lands and for the VFX and particle systems (goals 15 and 16) when it is drawn.
    statuses: DEFAULT_STATUSES,
    passives: DEFAULT_PASSIVES,
    // Which tier of foe may carry which card. Anything not named here works on any tier.
    limits: DEFAULT_LIMITS,
    // The bodies' slots. The player's hand is these slots; a foe's is its type's `slots`.
    slots: 4,
    // The build's colour (cards/colour.js): each kind's weight in the blend, the colour of a body carrying no
    // cards, and how long the shift takes when a card is attached or put back.
    colour: { weights: { element: 3, effect: 2, stat: 1 }, none: '#d8dee6', fadeSeconds: 0.4 },
    // The floors a stack of deducts cannot go under, and the one cap: damage reduction tops out here however
    // many cards push it.
    rules: { floorShare: 0.25, drCap: 60, critCap: 100, minDodge: 0.4, minCritDamage: 100 },
  },

  // The shrine the deck is built at (world/hub/altar.js): the summit's own robed figure, grown to eleven
  // metres, standing in the open field at the bottom right of the summit and facing the middle. `scale` is
  // the figure's own multiplier (island-kit/glb/statue.glb is 2.6 m tall, so 4.6 is twelve), `stationDistance`
  // how far out in front the menu's camera stands to look at it, `reach` how close the body has to be for it
  // to offer itself, and `glow` the light at the robe's hem.
  //
  // Bottom right means the bottom right of the picture, not of the disc: the follow camera looks north at 55
  // degrees from 16 m back, so the ground it can see stops about 6.7 m south of the body and the island's own
  // south-east corner (19.6 m out) projects to ndc 2.2 — behind the camera, which is why a shrine sited there
  // was never on screen. The spot is the court's east lawn instead: in grass, 7.1 m off the path, the nearest
  // trunk 10.3 m, shrub 4.4 m and boulder 5.1 m away, and it lands at ndc (0.68, -0.59) — bottom right of the
  // opening frame, plinth whole in it.
  // .nullrouter/tools/altar-screen.mjs scores the grass in that frame; altar-frame.mjs prints where a spot
  // lands on screen, altar-neighbours.mjs what stands near it.
  altar: {
    x: 7.0,
    z: 3.0,
    // Facing the middle of the summit. Left off, it is worked out from where the piece stands.
    yaw: Math.atan2(-7.0, -3.0),
    // Open ground round the piece, past the plinth's own edge: nothing planted, no tombstone, within this of
    // the stone, so the figure stands alone in its own field instead of under a clump of bushes. The blades are
    // not held back by it — only the things that stand up — so the open ground is grass, not a bald ring.
    clearance: 4.4,
    scale: 4.6,
    seed: 4409,
    stationDistance: 18.5,
    reach: 7,
    glow: '#f0a850',
    enabled: true,
  },

  assets: {
    root: 'assets',
    ext: '.glb',
    // The environment kit, exported from Blender with the "MapCtrl Kit" preset.
    kit: 'mapctrl_kit.glb',
    characters: ['vagrant', 'warden', 'binder', 'creep'],
    weapons: {
      // The models a character carries. The Vagrant's blade loads into the right hand when its file is
      // there (characters/vagrant.js), and the stand-in blade is kept until then.
      vagrant: ['vagrant_blade'],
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
  toon: { bands: [0.3, 0.66, 1.0], count: 3, softness: 0 },
  // The inverted hull: width in pixels, its colour, and whether it is drawn at all.
  outline: { px: 2.5, color: OUTLINE_COLOR, on: true },

  // The floor: one flush surface of ground texture for the whole room, the cobble walkway inside it.
  // `metres` is how much ground one texture repeat covers — the ground's scale, and nothing else.
  floor: { metres: 2 },

  // The wind's direction, in degrees from +x, and how much of a blade's motion a blocker takes away at
  // most. One direction, so the lee behind every wall is baked from it when the blades are planted and the
  // shader's own sway is turned onto it: the two cannot disagree about which way the wind blows. `breakScale` is the ceiling: at 1 a blade behind a wall is dead still, which reads
  // as frozen next to its neighbours, so it stops just short of it.
  wind: { dir: 15, breakScale: 0.92, gust: 1, gustScale: 0.05, gustSpeed: 4 },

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
    // The blade's own ramp, root to tip, plus the accent blades. These used to be the single shade
    // PALETTE.room.blade with three fixed steps baked into the shader; they are uniforms now, so the
    // field can be re-tinted live without rebuilding a blade. The defaults are the olive the field has
    // always been.
    root: '#222C14',
    mid: '#46542A',
    tip: '#7A8538',
    // Blades that take a second colour, and which colour: the orange and gold in the brief.
    accent: '#B9772F',
    accentRatio: 0.03,
  },

  // The hub: the summit courtyard phase 6 builds over the training ground. Every generator reads its
  // seed, size and density from here, and every one of these is a panel slider, so a look can be tuned
  // live instead of rebuilt. The summit is the whole world: the portal stands alone in the north with no
  // wall or gate round it, the path keeps the walkway's route, and nothing is built past the lip.
  hub: {
    enabled: true,

    // Task 1. The summit's top: irregular outline, gently uneven outside the buildings, dead level under
    // them, and a rounded turf lip before the drop. `heightAt` answers for all of it.
    ground: { seed: 6317, radius: 27, undulation: 0.34, lip: 0.35, lipStart: 0.94, irregular: 0.13, rings: 54, segments: 132 },

    // Task 2. The rock under the lip: the lab's floating-island underside (lab/islandRock.js) built round the
    // summit's outline — plane-cut blocks, spikes to one tip, soil draped over the top, one mesh and one draw
    // call. `voxel` is its mesh grain in metres: smaller is finer and dearer. `enabled` off leaves the turf
    // standing alone.
    cliff: { seed: 4, voxel: 0.32, depth: 34, enabled: true },

    // The rim (rim.js): the wall of squared stone columns round the lip, between the turf and the rock.
    rim: { seed: 5153, outset: 0.25, enabled: true },

    // Past the summit (distance.js): the dusk sky's gradient, mist round the base, far islands in the haze.
    distance: { seed: 7351, islands: 0, kitIslands: 10, mist: 110, clouds: 34, zenith: '#0F1526', horizon: '#33405E', below: '#222B42', mistColour: '#8794B4', enabled: true },

    // How the trees, the bushes and the leaves give to the one wind (CFG.grass.wind, CFG.wind's direction and
    // gusts): `sway` scales the trunk and limb movement, `flutter` the leaf cards' shake, and `attack` how hard
    // a swing, a shot or a charge that bends the grass shakes the boughs it passes. All live.
    wind: { sway: 1, flutter: 1.2, attack: 2 },

    // Task 5. Flowers in the blades. Off by default; when on, they grow in drifts and share the gust.
    flowers: { seed: 5521, count: 8000, size: 0.5, gold: '#E2B84E', cream: '#EDE8DE', orange: '#DD8A48', pink: '#D8606E', orangeShare: 0.22, pinkShare: 0.16, drift: 7, enabled: true },

    // Task 6. Hero trees: one seed each, limbs forked, sprig cards strung along the outer branches.
    trees: {
      seed: 3109, height: 7.2, limbs: 5, spread: 4.1, gnarl: 0.35, clump: 1.9, leaves: 1.5, count: 10, falling: 26,
      // The panel's five tree colours: darkest leaf, crown body, lit edge, accent leaves, bark. The distant
      // forest and the leaf litter take them too. A change repaints the plants without rebuilding the rock.
      colors: { leafDark: '#560C16', leafMid: '#961B22', leafLight: '#CC4428', accent: '#E0692C', bark: '#6E5446' },
    },

    // Task 7. Bushes on the same leaf system as the trees, 1.6 m at size 1.
    bushes: {
      seed: 8807, count: 60, size: 1.45, kit: false, stems: 9, leaves: 0.7,
      colors: { leafDark: '#5C1424', leafMid: '#932535', leafLight: '#C0583E', accent: '#E8A040', bark: '#806452' },
    },

    // Task 8. Loose rock on the summit: one big rock with smaller ones round it, sunk into the turf.
    rocks: { seed: 2213, count: 14, size: 3.1, sink: 0.3 },

    // The shrine round the portal (layout.js, shrine.js): a round flagstone court centred a little south of
    // the door, the path curving up to it from the south lip (`curve` is how far it swings, in metres), four
    // ruined wall sections framing the door, and the broken slabs lying round both.
    shrine: { x: 0, z: -13.2, radius: 3.8, pathWidth: 5.0, curve: 1.6 },
    overlook: { radius: 3.2, enabled: false },
    ruins: { seed: 7717, count: 0 },
    // The one landmark: a broken stone tower over the court's north-east shoulder.
    landmark: { x: 12.5, z: -16, width: 3.2, height: 9.5, seed: 31, enabled: false },
    // Grave markers along the path and in a loose field west of it, and the hooded statue watching the path.
    markers: { seed: 3391, count: 32 },
    statue: { x: -11.6, z: -1.4, yaw: 1.05, scale: 2.1, enabled: true },

    // Task 11. The path: flagstones on the walkway's route, ragged edges, a wider apron at the gate.
    path: { seed: 6607, stone: 0.62, gap: 0.06, apron: 8, width: 4.2 },

    // The hub's stone, brass, soil and canopy, on the brief's own targets.
    colors: {
      stone: '#1B2030',
      stoneWarm: '#3C3F52',
      stoneDark: '#0E111B',
      trim: '#A56B34',
      soil: '#2A2419',
      turf: '#3E4A22',
      turfWarm: '#6C7230',
      moss: '#5A6B33',
      canopy: '#A11B22',
      canopyWarm: '#D6432A',
      canopyGold: '#E8702E',
      canopyShadow: '#2C0B1F',
      bark: '#3A2E26',
      mortar: '#2C2E30',
      flag: '#8A6E5C',
      flagWarm: '#C59572',
    },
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
    // The door's own bounds and opening, in the units `scale` multiplies. They are the island kit's
    // portal_frame (island-kit/glb, the reference sheet's portal made in Tripo) at `frameModel.scale`,
    // measured off the file with island-kit/tools/profile.mjs: the water is built from `profile`, so it
    // fills the arch the model actually leaves.
    model: {
      width: 3.34,
      height: 2.95,
      depth: 0.875,
      opening: {
        x: 0,
        half: 0.743,
        spring: 1.734,
        crown: 2.391,
        profile: [
          [-0.728, 1.641], [-0.722, 1.703], [-0.703, 1.766], [-0.69, 1.828], [-0.676, 1.891], [-0.655, 1.953],
          [-0.624, 2.016], [-0.587, 2.078], [-0.545, 2.141], [-0.478, 2.203], [-0.398, 2.266], [-0.273, 2.328],
          [0, 2.391], [0.135, 2.375], [0.307, 2.312], [0.412, 2.25], [0.49, 2.187], [0.551, 2.125],
          [0.592, 2.062], [0.628, 2], [0.658, 1.937], [0.676, 1.875], [0.689, 1.812], [0.7, 1.75],
          [0.716, 1.687],
        ],
      },
    },
    // The model the hub stands at the door, its size, and how far it is shifted so its opening lands on x.
    frameModel: { name: 'portal_frame', scale: 1.05, offsetX: 0.052 },
    // Where the door stands, at the back of the summit, and how close a body must be for the prompt. The
    // opening stands on x: the path leads to the water.
    x: 0,
    z: -17.5,
    // Who draws the door's stone: 'kit' clones gate_arch out of the kit, 'hub' leaves it to the hub, which
    // stands frameModel at the door, with a code arch round the same opening until the file has loaded
    // (hub/shrine.js). The water and the collision are this footprint's either way.
    frame: 'hub',
    reach: 6.4,
    // How fast the surface flows, and how hard it is pushed toward white. Both are panel sliders.
    flow: 0.55,
    brightness: 0.55,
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
    night: { key: '#FFDDB8', keyScale: 1.1, hemi: '#B4BCD8', hemiScale: 1.15, sky: '#141B2E', brazier: 1 },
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
  // A cut that carries the body answers where it lands; past `pathStep` m of travel still to come, a
  // round gust `pathRadius` m wide every `pathStep` m along the way too (0 for none).
  gust: { max: 10, held: 2, ease: 0.18, scale: 1, life: 0.85, reach: 1.6, spread: 1, pathStep: 2, pathRadius: 1 },

  // The ground's answer to a blow (vfx/groundForce.js). A cut landing on an enemy, a blow landing on the
  // hero, that blow stopped on the guard, a body going down: each puts ONE ring of force into the turf at
  // the point it lands, and only that. The blades inside the ring bend away from the point and spring
  // back, the ground smoke is shoved out along the same ring, and a breath of dust lifts off the grass.
  // Nothing else — no second effect, no flash — because the weight has to be told by the ground giving,
  // not by more going on. It runs on the world's clock, not the bodies', so the ring opens while the two
  // bodies are still frozen in hitstop: the pause is the blow stopping, and this is what it costs.
  //
  // `force` is how hard each kind of impact drives the ring, before `strength`. A blocked blow is heavier
  // than one that landed on flesh — the blade is stopped dead and all of it goes into the turf — and a
  // body going down is the heaviest thing in the fight. `radius` is the ring's reach at force 1 in metres
  // and it grows a little with the weight, so a finisher reaches further than a light cut; `grass` is the
  // bend at the blade tips, `smoke` the share of the smoke's own shove a ring is given, and `dust` how many
  // puffs come up off the turf at force 1. `wide` is the second, wider and weaker ring a heavy impact
  // pushes outside the first, as [radius ×, force ×]: the thump spreading through the field.
  ground: {
    on: true,
    strength: 1,
    reach: 1,
    radius: 2.6,
    grass: 0.55,
    smoke: 0.7,
    dust: 2,
    wide: [1.55, 0.45],
    force: { hit: 0.85, heavy: 1.7, hurt: 1, block: 1.3, deflect: 1.9, fall: 2.2 },
  },

  // Seeing yourself behind cover. A tree, a bush, a boulder or a log between the camera and the hero is
  // dithered away where it covers them: the fragment is dropped in a screen-door pattern, so the silhouette
  // thins to a mesh instead of vanishing, and a body fighting behind a trunk stays readable. It costs one
  // distance test and one depth compare per fragment of the wood, and nothing else.
  //
  // `radius` is the hole's radius as a share of the frame height, `strength` how much of the cover is
  // dropped at its centre, and `near` the distance in metres from the hero inside which cover is left
  // solid: wood a body is touching is wood they are standing beside, not hiding behind.
  xray: { strength: 0.92, radius: 0.16, near: 1.1, floor: 0.7 },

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
  // usual cover creeps back over `refill` (all per second). `walk` and `slash` scale what a body moving
  // through it and a cut each do to it.
  smoke: {
    on: true,
    density: 0,
    height: 2.1,
    scale: 0.38,
    vertical: 1.9,
    erode: 0.42,
    drift: 0,
    steps: 20,
    colour: '#AEB8C2',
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
      // An enemy walking through it shoves it as a hero does. A Creep is heavier and wider than the
      // Vagrant, so its own step is `enemy` times the hero's.
      enemy: 1.6,
      // A cut blows the smoke out of its arc.
      slash: 1,
      // A roll shoves the smoke off the spot it left, harder than a walk parts it.
      roll: 2.2,
    },
  },

  // The chain's own knobs. Nothing here reaches a material: render/post.js and its passes read it.
  post: {
    // Volumetric cones: one from the brazier, one from the key light, marched against the depth
    // texture. Strengths are per emitter; steps is where the march starts and stepFloor is the clamp
    // post.js never drops below (under 12 the cones shimmer).
    shafts: {
      keyStrength: 0,
      brazierStrength: 0,
      // Measured, not guessed: #CFE0FF was 81% white, so where the beam reaches the floor it lifted all
      // three channels together — a pale wash that bloom then whitened further. This keeps the brightness
      // in blue and puts 43 levels of cool over red.
      keyColor: '#8FB4FF',
      brazierColor: '#FF9A3C',
      // The north-west corner brazier: the shaft is marched from the same flame its point light is in.
      brazierPosition: [-3.7, 1.25, -13.9],
      // Half-angles in degrees, so the panel can widen the beam: 7 deg pools a 3 m disc on the floor
      // from the key light 24 m out, 22 deg lifts a soft column from the brazier to the top of the wall.
      keyAngle: 7,
      brazierAngle: 22,
      // Degrees off vertical. 0 is a column straight up, which reads as a lamp on a stick; the lean is
      // spent towards brazierAim, so 32 spills the glow over the dummies instead of over the room centre.
      brazierTilt: 20,
      // The floor point the brazier's cone leans towards, as [x, z]. It sits on the dummy line at
      // x = -8.6, which is the only surface the orange is there to light.
      brazierAim: [-1.6, -11.5],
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
      threshold: 0.5,
      strength: 0.15,
      radius: 3,
    },

    // Tilt-shift depth of field: a sharp band across the middle, blur above and below it. band is the
    // sharp height as a fraction of the frame, centre where it sits (0.5 is the middle), blur how wide
    // the defocus reaches. Blur 0, or a band that covers the frame, drops the pass.
    dof: {
      band: 0.34,
      centre: 0.5,
      blur: 0,
    },

    // The grade, and the last pass of the chain. exposure is in stops (0 is neutral) and white
    // balance is two -1..1 axes, temperature warm/cool and tint magenta/green; those three act while
    // the frame is linear. contrast pivots around mid-grey, saturation around luminance, and vignette
    // and grain are added with the frame already in display space. The shipped grade is the hub
    // reference's dusk ('Shrine Dusk'): a little over neutral exposure, cool and a touch saturated, a
    // light vignette and almost no grain.
    grade: {
      exposure: 0.32,
      contrast: 1.1,
      saturation: 1.18,
      temperature: 0.04,
      tint: 0,
      vignette: 0.3,
      grain: 0.01,
    },
  },

  lights: {
    keyIntensity: 3.1,
    keyColor: '#FFDDB8',
    hemiIntensity: 1.0,
    keyPosition: [-11, 18, -12],
    shadowMapSize: 2048,
    // Softness is how coarse the shadow map is: 0 keeps phase 1's 2048, negative sharpens to 4096,
    // positive softens to 512. Coarseness is the lever because three's PCFSoft filter (the one the
    // stage enables) steps its taps by one texel and ignores shadow.radius, so radius alone does nothing.
    shadowSoftness: 0,
    // A rim light from the far side of the room, aimed at the room centre like the key: a cool edge on the
    // dusk side of every shape, as the hub reference lights them.
    rimIntensity: 0.8,
    rimColor: '#8FB4FF',
    rimPosition: [11, 12, 10],
    // A real point light in the brazier bowl, so its glow lands on the dummies and the floor instead
    // of hanging in the air as haze alone. Physical units: irradiance falls as 1/d^decay, so 20 is
    // warm at 3 m and gone by the room's middle. Distance caps the reach in metres. One light per
    // corner brazier shares these four values.
    brazierIntensity: 18,
    brazierColor: '#FF9A3C',
    brazierDistance: 9,
    brazierDecay: 1.3,
    // Height of the flame in the bowl, so the light and the kit's brazier piece agree.
    brazierHeight: 1.8,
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

    vagrant: {
      tunic: '#2F4A4F',
      wraps: '#E8DCC4',
      leather: '#8A4B2A',
      metal: '#B8925A',
      // The curved blade: bright steel, so a cut reads against the dusk.
      steel: '#C9D2DA',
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
      light: '#8FB2FF',
      // The surface, darkest to brightest, in DISPLAY values. The shader converts them to the linear
      // light the chain renders in; writing display numbers straight out put every band above the
      // bloom threshold, so the halo buried the bands and the surface read as one still white shape.
      // Two bands sit under the threshold and the brightest sits over it, which is what lets the crests
      // spill a little while the body of the water keeps its shape.
      // As the hub reference's portal: a pale periwinkle body, lavender-white cells and white veins.
      water: ['#28357E', '#4654AC', '#7E8CD6', '#F2F5FF'],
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
    fogMax: [0.4, 1],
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
    stir: {
      settle: [0.02, 2],
      refill: [0.02, 2],
      // How syrupy the flow is: 0 is thin and quick to smear, 3 holds the shape a push gave it.
      viscosity: [0, 3],
      walk: [0, 3],
      slash: [0, 3],
    },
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
  // The one wind's gusts: how much they add, and how fast a patch rolls downwind in metres a second.
  wind: { gust: [0, 3], gustSpeed: [0.5, 12] },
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
    accentRatio: [0, 0.5],
  },
  // The hub's own generators. Each asset's size, seed and density, so a look is tuned live.
  hub: {
    ground: { seed: [1, 99999], radius: [20, 40], undulation: [0, 0.8], lip: [0.2, 2], lipStart: [0.6, 0.95], irregular: [0, 0.3] },
    cliff: { seed: [1, 9999], voxel: [0.25, 0.8], depth: [12, 50] },
    wind: { sway: [0, 4], flutter: [0, 8], attack: [0, 6] },
    flowers: { seed: [1, 99999], count: [0, 30000], size: [0.2, 2.5], orangeShare: [0, 0.5], pinkShare: [0, 0.5], drift: [1, 20] },
    trees: { seed: [1, 99999], height: [3, 14], limbs: [2, 9], spread: [2, 9], gnarl: [0, 1], clump: [0.5, 3], leaves: [0.1, 2], count: [0, 10], falling: [0, 80] },
    bushes: { seed: [1, 99999], count: [0, 120], size: [0.4, 2.5], stems: [4, 18], leaves: [0.1, 1.5] },
    rim: { outset: [0, 1] },
    distance: { islands: [0, 30], kitIslands: [0, 30], mist: [0, 240], clouds: [0, 80] },
    rocks: { seed: [1, 99999], count: [0, 90], size: [0.3, 5], sink: [0, 1] },
    statue: { scale: [0.5, 4] },
    shrine: { radius: [3, 9], pathWidth: [2, 6], curve: [0, 3] },
    overlook: { radius: [2, 5] },
    ruins: { seed: [1, 99999], count: [0, 60] },
    markers: { seed: [1, 99999], count: [0, 60] },
    landmark: { height: [4, 16], width: [2, 5] },
    path: { seed: [1, 99999], stone: [0.3, 1.6], gap: [0, 0.25], apron: [0, 16], width: [2, 12] },
  },
  // Seeing yourself behind cover: the hole's size and how much of the cover it takes away.
  xray: {
    strength: [0, 1],
    radius: [0.04, 0.36],
    floor: [0, 2],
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
    // The one shadow caster's map, in pixels: the lever a low-end machine pulls instead of the whole look.
    shadowMapSize: [512, 4096],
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
  // The hub reference (Autumnal Shrine Island Asset Showcase.png): a cool blue dusk, the fires the only
  // warm light, no smoke on the summit and no blur. Past the look values it also sets the hour, the night
  // sky, the summit's smoke and the grass's colours, which the reference fixes too.
  'Shrine Dusk': {
    toon: { bands: [0.3, 0.66, 1.0], count: 3, softness: 0 },
    outline: { px: 2.5, color: '#12141A', on: true },
    lights: {
      keyIntensity: 2.5,
      keyColor: '#FFDDB8',
      keyPosition: [-11, 18, -12],
      shadowSoftness: 0,
      hemiIntensity: 1.6,
      brazierIntensity: 18,
      brazierColor: '#FF9A3C',
      brazierDistance: 9,
      brazierDecay: 1.3,
      rimIntensity: 0.8,
      rimColor: '#8FB4FF',
      rimPosition: [11, 12, 10],
    },
    room: { fogColor: '#2B3651', fogDensity: 0.008 },
    post: {
      shafts: {
        keyStrength: 0,
        brazierStrength: 0,
        keyColor: '#8FB4FF',
        brazierColor: '#FF9A3C',
        brazierPosition: [-3.7, 1.25, -13.9],
        keyAngle: 7,
        brazierAngle: 22,
        brazierTilt: 20,
        brazierAim: [-1.6, -11.5],
        keyReach: 40,
        brazierReach: 4.6,
        shadow: 0.85,
        noiseScale: 1.4,
        noiseSpeed: 0.6,
        steps: 24,
      },
      bloom: { threshold: 0.5, strength: 0.15, radius: 3 },
      dof: { band: 0.5, centre: 0.5, blur: 0 },
      grade: { exposure: 0.32, contrast: 1.1, saturation: 1.18, temperature: 0.04, tint: 0, vignette: 0.3, grain: 0.01 },
    },
    daynight: {
      on: false,
      hours: 21.5,
      night: { key: '#FFDDB8', keyScale: 1.1, hemi: '#B4BCD8', hemiScale: 1.15, sky: '#141B2E', brazier: 1 },
    },
    smoke: { density: 0 },
    grass: { root: '#222C14', mid: '#46542A', tip: '#7A8538', accent: '#B9772F', accentRatio: 0.05 },
  },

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
        brazierPosition: [-3.7, 1.25, -13.9],
        keyAngle: 9,
        brazierAngle: 24,
        brazierTilt: 30,
        brazierAim: [-1.6, -11.5],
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
        brazierPosition: [-3.7, 1.25, -13.9],
        keyAngle: 6,
        brazierAngle: 26,
        brazierTilt: 34,
        brazierAim: [-1.6, -11.5],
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
