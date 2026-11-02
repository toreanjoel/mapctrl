// Entry: room, follow camera, mouse aim, the Vagrant moveset, dummies and the tuning lab.

import * as THREE from 'three';
import { CFG, PALETTE } from './config.js';
import { createStage } from './core/stage.js';
import { createDevices } from './core/devices.js';
import { createPlayerInput } from './core/input.js';
import { createAim } from './core/aim.js';
import { createClock } from './core/time.js';
import { createFpsMeter } from './core/fps.js';
import { createHitstop } from './core/hitstop.js';
import { createLights } from './lights/lights.js';
import { createDayNight } from './lights/daynight.js';
import { createRooms } from './world/rooms.js';
import { createGrassField } from './world/grass.js';
import { createWorlds } from './world/worlds.js';
import { createDummies } from './combat/dummies.js';
import { createCreeps } from './combat/creeps.js';
import { createResolver } from './combat/resolve.js';
import { createVagrantMoves } from './combat/moveset.js';
import { createHitboxView } from './render/hitboxView.js';
import { createPost } from './render/post.js';
import { toonSync } from './render/toon.js';
import { xraySync } from './render/xray.js';
import { outlineSync } from './render/outline.js';
import { createCameraRig } from './camera/camera.js';
import { createFollowCamera } from './camera/follow.js';
import { createFreeFly } from './camera/freefly.js';
import { createShake } from './camera/shake.js';
import { createKick } from './camera/kick.js';
import { createPunch } from './camera/punch.js';
import { createFixedStep, SIM_DT } from './core/fixedStep.js';
import { buildVagrant } from './characters/vagrant.js';
import { createHero } from './characters/hero.js';
import { createDamageNumbers } from './vfx/damageNumbers.js';
import { createDust } from './vfx/dust.js';
import { createGroundForce } from './vfx/groundForce.js';
import { createDashTrail } from './vfx/dashTrail.js';
import { createSmear } from './vfx/smear.js';
import { createLook } from './vfx/look.js';
import { createAura } from './vfx/aura.js';
import { auraNameOf } from './cards/colour.js';
import { smokeStir, stirWalk, stirSlash } from './render/smokeStir.js';
import { createLab } from './ui/lab.js';
import { createHud } from './ui/hud.js';
import { probeModels, onClipReport } from './assets/paths.js';
import { bootConfig } from './core/boot.js';
import { createTimeControl, DEBUG_TICK } from './debug/timeControl.js';
import { createFeelMeters } from './debug/feelMeters.js';
import { createFeelOverlay } from './debug/feelOverlay.js';
import { createBattle } from './game/battle.js';
import { createShrineMenu } from './ui/shrineMenu.js';
import { createCardHud } from './ui/cardHud.js';
import { createNameplates } from './ui/nameplates.js';
import { createTopOverlay } from './ui/topOverlay.js';
import { installOverlayStyle } from './ui/overlayStyle.js';
import { createDevToggle } from './ui/devToggle.js';
import { edgeRadius } from './world/hub/groundShape.js';
import { cardById, loadShelf, shelfProblems, startDeck } from './cards/shelf.js';
import { showBootNote } from './core/bootNotice.js';

// The run starts from `?config=<file>` when the address names one, and from this browser's saved tuning
// otherwise. Awaited here, before anything is built, so every value the scene reads is the config's — the
// loader covers the page while the file is on its way.
const boot = await bootConfig();

// The card set is part of those settings, so it is read here too — before the shrine screen, the hand on the
// HUD or the deck exists, and after the file has landed. Whatever the settings got wrong is logged (inside
// loadShelf) and said on screen once, so a card that was skipped is not a mystery later.
loadShelf(CFG.cards);
const cardProblems = shelfProblems();
if (cardProblems.length) {
  const line = `cards: ${cardProblems.length} problem${cardProblems.length === 1 ? '' : 's'} — ${cardProblems[0].where} ${cardProblems[0].why}`;
  showBootNote(boot?.note ? `${boot.note} · ${line}` : line, 'warn');
}

const stage = createStage(document.getElementById('app'));
const lights = createLights(stage.scene);
// The clock runs on top of the light rig: it multiplies what the sliders set and drives the sky, so a
// fight can be held at midnight or at noon without touching another value.
const dayNight = createDayNight({ lights, scene: stage.scene });
const post = createPost({ renderer: stage.renderer, scene: stage.scene, lights });
const cameras = createCameraRig();
stage.onResize((width, height) => cameras.resize(width, height));
stage.onResize((width, height) => post.resize(width, height));

const rooms = createRooms(stage.scene, stage.renderer);

// The page is covered until the summit is in and its ground is textured, then uncovered a few frames
// later, once every material it draws has compiled. Nothing half-built — no blockout room, no flat-colour
// floor — is ever on screen. A failed kit uncovers the blockout instead; a stuck load gives up after 20 s.
const veil = document.getElementById('veil');
let veilFrames = 0;
const unveil = () => {
  if (veilFrames === 0) veilFrames = 3;
};
rooms.onSelect((mode, ready) => {
  if (ready) Promise.resolve(rooms.floor?.ready).finally(unveil);
  else if (mode === 'placeholder') unveil();
});
setTimeout(unveil, 20000);
const grass = createGrassField(stage.scene);

// The dummies stand where the settings put them, on the summit's own ground once it is up (before that the
// floor is flat, which is where their spots are). The panel moves them without a rebuild (ui/placement.js).
const dummies = createDummies(stage.scene, { groundAt: (x, z) => rooms.hub?.groundAt(x, z) ?? 0 });
// Worlds is built below: it stands the portal in the arch. The hero reads its obstacles through
// this binding, so before it is set the room's dummies answer, exactly as they always have. The Creeps
// stand on the summit's ground through it too, and on the flat floor before.
let worlds = null;
const creeps = createCreeps(stage.scene, {
  groundAt: (x, z) => (worlds ? worlds.groundAt(x, z) : 0),
  obstacles: () => dummies.colliders,
  // A Creep's blow is answered as a cut is: the resolver below is what lands it, once it is built.
  hit: (payload) => landHit(payload),
  // The wind of its swing — its "sing" — goes into the same field the hero's cuts do: the Creep says where
  // and how wide, the grass answers (combat/creepWind.js decides the two beats off its clip).
  gust: (wind) => grass.gust(wind),
});
const numbers = createDamageNumbers();
const dust = createDust(stage.scene);
// The ground's answer to a blow (vfx/groundForce.js): one ring of force in the turf wherever an impact
// lands — blades bent away, smoke shoved out, a breath of dust. Every impact below goes through it.
const groundForce = createGroundForce({ grass, dust, groundAt: (x, z) => (worlds ? worlds.groundAt(x, z) : 0) });
const hitboxes = createHitboxView(stage.scene);
const hitstop = createHitstop();
const shake = createShake();
const kick = createKick();
const punch = createPunch();
const shakeAndKick = kick.offset.clone();
const devices = createDevices(stage.renderer.domElement);
const resolver = createResolver({ hitstop, shake, punch, numbers, onGround: (impact) => groundForce.at(impact) });
const clock = createClock();
// The simulation runs in fixed 60 Hz ticks whatever the screen's rate; the frame draws between them.
const fixed = createFixedStep();
// Pause and single-tick stepping for the feel meters (debug/), and the meters themselves, built once the
// players exist. Every hit passes the meters first, so they know the tick it landed on.
const timeControl = createTimeControl();
let feel = null;
const landHit = (payload) => {
  feel?.beforeHit(payload);
  resolver.hit(payload);
  // The blow's own light, at the point it landed, in the striker's ramp: brightness on an impact comes from a real
  // light rather than a sprite drawn over it (vfx/smear.js). Nothing here draws when no cut is under way.
  for (const player of players) player.smear.hit(payload);
};
const freefly = createFreeFly(cameras, stage.renderer.domElement);
// The summit's own outline, so the frame is never walked out over the lip (camera/clamp.js).
const groundRing = (theta) => edgeRadius(theta);
const follow = createFollowCamera(cameras, { ring: groundRing });
const targetsNow = () => [...dummies.list, ...creeps.targets()];
const lab = createLab({ cameras, freefly, dummies, post, rooms, stage });
// Console handle for checks and scripted views: `mapctrl.freefly.place({ x, y, z }, yaw, pitch)`.
window.mapctrl = { CFG, freefly, stage, cameras, post, creeps, grass, groundForce, smoke: smokeStir() };
const hud = createHud({ capture: () => post.capture() });
const fpsMeter = createFpsMeter();

// The cards: a body's pools and pace, and the deck that moves them. It is armed at the shrine and starts its
// clock when something turns on the hero; until then every one of these answers 1 and the fight is exactly
// what it was before there were cards.
let battle = null;
// How long the hero has been down (game/battle.js `down`), so it can get up on its own.
let downFor = 0;
const heroMods = {
  attack: () => battle?.attackScale() ?? 1,
  pace: () => battle?.paceScale() ?? 1,
  // What the attached cards make of the body's crit (cards/stats.js): the resolver rolls it on every cut that
  // lands, and the attack speed shortens the wait between cuts (characters/hero.js).
  crit: () => battle?.stats ?? null,
  attackSpeed: () => Number(battle?.stats?.as ?? 1),
  // The roll's cooldown, as a share of the body's own: cards shorten or lengthen it (cards/stats.js `dodge`).
  dodge: () => {
    const line = battle?.line;
    if (!line?.from?.dodge) return 1;
    return Number(line.total.dodge ?? line.from.dodge) / line.from.dodge;
  },
};

const players = CFG.players.map((entry, index) => {
  const color = index === 0 ? PALETTE.reserved.p1 : PALETTE.reserved.p2;
  // The body's look: the colour its cards blend to, read live off the fight (vfx/look.js). Every effect it makes
  // is tinted from it, and the aura it wears is the shape of its heaviest card in the same colour.
  const look = createLook({ colour: () => battle?.colour ?? null, glow: CFG.vfx.aura?.glow });
  const rig = buildVagrant(color);
  const aura = createAura({ look, cfg: CFG.vfx.aura });
  rig.add(aura.group);
  // The smear a cut leaves (vfx/smear.js): swept along the blade tip's own path and drawn in the body's ramp, so a
  // card attached mid-fight changes the cut's colour a fade later. `weight` is how much the body is carrying, which
  // the ramp reads to raise its chroma and its light.
  // Read the blade's two ends into these every frame while a cut sweeps, so nothing is allocated in the loop.
  const tipBase = new THREE.Vector3();
  const tipEnd = new THREE.Vector3();
  const smear = createSmear({
    scene: stage.scene,
    look,
    dust,
    weight: () => Number(battle?.colour?.weight ?? 1) || 1,
    // The blade tip's own pose, read every frame while a cut sweeps, so the bands follow the sword rather than a
    // guessed arc (vfx/smear.js). Null until the model is mounted, which falls back to the move's arc.
    tip: () => {
      if (CFG.vfx.smear?.tip === false || !rig.userData.bladeEnds) return null;
      rig.userData.bladeEnds(tipBase, tipEnd, 0.3);
      return [tipEnd.x, tipEnd.y, tipEnd.z];
    },
  });
  // Each footstep of the rigged model puts a small round gust through the grass where the foot lands.
  rig.userData.onStep = (at) => {
    const step = CFG.vagrant.model?.step ?? {};
    const strength = Number(step.strength ?? 0.5);
    if (strength > 0) grass.gust({ x: at.x, z: at.z, radius: Number(step.radius ?? 0.7), strength, arc: 360 });
  };
  rig.position.set(entry.spawn.x, 0, entry.spawn.z);
  stage.scene.add(rig);

  const control = createPlayerInput(devices, entry.scheme, index);
  const aim = createAim({
    cameras,
    scene: stage.scene,
    color,
    ground: (x, z) => (worlds ? worlds.groundAt(x, z) : 0),
  });
  // The bodies a player is pushed out of. A getter, so the hero reads it at the moment it moves.
  const world = {
    get obstacles() {
      return [...this.solid, ...this.enemies];
    },
    // What a roll still stops at, and what it passes through.
    get solid() {
      return worlds ? worlds.obstacles() : dummies.colliders;
    },
    get enemies() {
      return creeps.colliders.filter((c) => c.r > 0);
    },
    targets: targetsNow,
  };
  const hero = createHero(rig, CFG.vagrant, {
    // The frames are the config's; the model retimes its clips onto them.
    moveset: createVagrantMoves(),
    world,
    color,
    onHit: landHit,
    onGround: (impact) => groundForce.at(impact),
    // A blow that got past the guard comes off the pools (game/battle.js), which answer with DEF and armour.
    onHurt: (hurt) => battle?.hurt(hurt.damage, { blocked: hurt.blocked === true, deflected: hurt.deflected === true }),
    mods: heroMods,
    // The breath the guard is paid out of: the fight's own pool, so its ceiling is the deck's, and none at all
    // until a deck is armed (game/vitals.js, characters/hero.js).
    stamina: () => battle?.stamina ?? null,
    // Whether the body is out of the fight (game/battle.js `down`): the hero goes down with the react clip held
    // and lies there until the fight is put back together, then gets up (characters/hero.js).
    downed: () => battle?.down === true,
    onActive: (def, state, travel = {}) => {
      if (!def.hitbox) return;
      // Where the body lands: the move's step still to come, along its angle. A cut that carries the body
      // (the string's skip) answers there and along the way, not where it set off.
      const ahead = Number(travel.remaining ?? 0);
      const way = travel.angle ?? state.facing;
      const land = { x: state.position.x + Math.sin(way) * ahead, z: state.position.z + Math.cos(way) * ahead };
      const pathStep = Number(CFG.gust.pathStep ?? 1.5);
      for (let d = pathStep; pathStep > 0 && d < ahead - pathStep * 0.5; d += pathStep) {
        grass.gust({ x: state.position.x + Math.sin(way) * d, z: state.position.z + Math.cos(way) * d, radius: CFG.gust.pathRadius ?? 1, strength: 0.6, arc: 360 });
      }
      // The banded smear (vfx/smear.js) is the cut's own swipe, and it is the only slash there is: it starts on the
      // active frame and follows the blade tip's own pose, so the bands sweep exactly where the sword went — a
      // backhand cut comes out a backhand. The reach and arc below are only the fallback path, for a body whose
      // blade cannot be read (a model still loading, or the smear's `tip` switched off).
      smear.start({
        x: land.x,
        y: state.position.y,
        z: land.z,
        facing: state.facing,
        radius: def.hitbox.radius,
        arc: def.hitbox.arc,
        shape: def.hitbox.shape,
        // The move's own blade path and direction for the fallback (config moves.*.smear), measured off its clip.
        keys: def.smear?.keys,
        sweep: def.smear?.sweep,
        height: def.smear?.height,
        // No swing clock for a blade that can be read: its own trail is timed by age (smear.js `lifeMs`). The
        // clock below only drives the fallback arc of a body whose blade cannot be read yet.
        strength: def.hit === 'heavy' ? 1.4 : 1,
      });
      // The cut stirs the grass: a gust at the body's feet, as wide as the move reaches, aimed the way the
      // body was facing and as wide as the move's own arc — so the blades in front of the swing move and
      // the ones behind the character are left standing. It is pushed whatever the smear is set to —
      // the grass answers the attack, not the effect.
      grass.gust({
        x: land.x,
        z: land.z,
        radius: def.hitbox.radius * CFG.gust.reach,
        strength: def.hit === 'heavy' ? 1.7 : 1,
        dir: state.facing,
        arc: def.hitbox.arc * CFG.gust.spread,
      });
      // The frame leans into a heavy cut and springs home: the lunge and the overhead, not every light.
      const lean = def.hit === 'heavy' ? 2.4 : def.knockback ? 1.2 : 0;
      if (lean) kick.add(Math.sin(state.facing) * lean, -lean * 0.25, Math.cos(state.facing) * lean);
      // And the ground smoke: the cut blows it out of the arc it sweeps.
      stirSlash(smokeStir(), {
        x: land.x,
        z: land.z,
        facing: state.facing,
        radius: def.hitbox.radius,
        arc: def.hitbox.arc,
        strength: def.hit === 'heavy' ? 1.6 : 1,
        scale: Math.max(0, Number(CFG.smoke?.stir?.slash ?? 1)),
      });
    },
  });

  return {
    hero,
    aim,
    control,
    rig,
    look,
    aura,
    smear,
    trail: createDashTrail(dust, { look, smoke: () => smokeStir() }),
  };
});

// The portal standing in the north wall's gate, and the blade layer's ground. Built after the players so
// it can hand them their obstacles; there is no crossing, so nothing here moves a body.
worlds = createWorlds({
  scene: stage.scene,
  rooms,
  grass,
  dummies,
});

probeModels().then((results) => hud.setModels(results));
// The clip slots the rig resolved, on the HUD the moment the model mounts (assets/paths.js).
onClipReport((report) => hud.setClips(report));

feel = createFeelMeters({ players, targets: () => [...dummies.list, ...creeps.list], hitstop });
const feelOverlay = createFeelOverlay({ meters: feel, time: timeControl, player: players[0] });
window.mapctrl.feel = feel;
window.mapctrl.time = timeControl;
window.mapctrl.players = players;
window.mapctrl.dummies = dummies;
lab.feel({ time: timeControl, meters: feel, players });

// ---- the shrine, the deck, and the fight's HUD -------------------------------------------------------
//
// Walking up to the shrine and pressing E opens the card screen: the camera eases to the station the shrine
// itself gives out, the body stops taking input, and what comes back is a deck. The deck is the only thing the
// fight needs to know about cards: game/battle.js turns it into the two pools, the pace and the damage behind
// every cut, and starts its clock the moment a Creep comes for the hero.
battle = createBattle({ creeps });
// The deck as it was built last: the screen opens on it, so a rebuild between rounds is a matter of changing
// two cards rather than picking twenty again.
let lastDeck = null;
const shrineMenu = createShrineMenu({
  onBegin: ({ base, cardIds }) => {
    const cards = cardIds.map((id) => cardById(id)).filter(Boolean);
    lastDeck = { base, cardIds: cardIds.slice() };
    // One body, and no classes: whatever the screen hands back, the line the fight builds on is the character's
    // own, so a stale deck cannot carry an old body's stats in with it.
    battle.arm({ base: cardById(base?.id ?? '') ?? startDeck().base, cards });
    cardHud.reset();
    // The clock does not start here. It starts when something comes for the hero: until then the hand is the
    // base card alone, and the deck waits face down.
    suspend();
  },
  onClose: () => suspend(),
});
installOverlayStyle();
// The developer's overlays behind one switch (button at the top centre, or H).
const devToggle = createDevToggle();
const cardHud = createCardHud({ battle });
// The vitals in the top left and the foe count in the top right (ui/topOverlay.js).
const topOverlay = createTopOverlay();
// The two pools are not on the HUD: they float over the bodies that own them — the hero's base sigil and its
// two bars, and every Creep's health — projected from the world each frame (ui/nameplates.js).
const nameplates = createNameplates();
// Where the shrine's camera stands while the screen is open, and how far it has eased toward it (0 to 1).
let shrineShot = 0;
const shrineStation = { position: null, target: null };
// The nearest shrine's answer: whether the body is standing in front of it, close enough to be offered.
let atShrine = false;

function shrineNow() {
  return rooms.hub?.altar ?? null;
}

function openShrine() {
  const altar = shrineNow();
  if (!altar) return false;
  // The deck as it was built, or — on the first visit of a run — the one the settings start this run with
  // (CFG.cards.start, authored in the file or the panel's export). Either way the screen opens on a deck.
  shrineMenu.open(lastDeck ?? startDeck());
  suspend();
  return true;
}

function closeShrine() {
  shrineMenu.close();
  suspend();
}

window.mapctrl.battle = battle;
window.mapctrl.shrine = shrineMenu;
window.mapctrl.cardHud = cardHud;
window.mapctrl.nameplates = nameplates;
window.mapctrl.topOverlay = topOverlay;
window.mapctrl.devToggle = devToggle;
// The shelf's lookups, so a check can arm a deck without walking to the shrine.
window.mapctrl.cards = { cardById, startDeck };
// A body moving through the ground smoke (render/smokeStir.js stirWalk); a roll is just a faster walk
// and parts the smoke harder. The body's motion is read from where it went this frame, not its velocity,
// because a roll moves the body without one.
function stirSmoke(player, dt) {
  const state = player.hero.state;
  const walk = Math.max(0, Number(CFG.smoke?.stir?.walk ?? 1));
  const was = player.was ?? { x: state.position.x, z: state.position.z };
  const vx = dt > 0 ? (state.position.x - was.x) / dt : 0;
  const vz = dt > 0 ? (state.position.z - was.z) / dt : 0;
  player.was = { x: state.position.x, z: state.position.z };
  stirWalk(smokeStir(), { x: state.position.x, z: state.position.z, vx, vz, dt, scale: walk });
}

// Every enemy walking the world moves the two things that are alive around it: the grass leans away from the
// body it passes (grass.bodies, set each frame below), and the ground smoke is shoved out of its footprint
// into a wake. The Creeps hand themselves over as bodies (combat/creeps.js bodies()), so a second kind of
// enemy is answered here too rather than the effect having to know what a Creep is.
function stirEnemies(bodies, dt) {
  const scale = Math.max(0, Number(CFG.smoke?.stir?.walk ?? 1) * Number(CFG.smoke?.stir?.enemy ?? 1));
  for (const body of bodies) {
    stirWalk(smokeStir(), { x: body.x, z: body.z, vx: body.vx, vz: body.vz, dt, scale });
  }
}

// Free flight, the shrine screen and a card being read all take the hero's hands away: no swinging at a menu.
function suspend() {
  const held = freefly.active || shrineMenu.visible || cardHud.viewing;
  for (const player of players) player.control.suspended = held;
}

window.addEventListener('keydown', (event) => {
  if (event.target.closest?.('input, textarea, select')) return;
  // A card held up is closed before anything else it might sit behind.
  if (event.code === 'Escape' && cardHud.viewing) {
    cardHud.closeView();
    suspend();
    return;
  }
  if (event.code === 'KeyF' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    freefly.toggle();
    suspend();
    lab.syncFly();
  }
  // The shrine: E opens the card screen when the body is standing in front of it, Escape backs out of it.
  if (event.code === 'KeyE' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    if (shrineMenu.visible) closeShrine();
    else if (atShrine) openShrine();
  }
  if (event.code === 'Escape' && shrineMenu.visible) closeShrine();
  // R draws the next card once the wait has passed (game/battle.js drawCard); the deck can be clicked as well.
  if (event.code === 'KeyR' && !event.metaKey && !event.ctrlKey && !event.altKey && !shrineMenu.visible) battle?.drawCard();
  // H hides or shows the developer overlays (ui/devToggle.js).
  if (event.code === 'KeyH' && !event.metaKey && !event.ctrlKey && !event.altKey) devToggle.toggle();
});

// One frame: whole 60 Hz ticks of simulation (core/fixedStep.js), unless the debug time control is holding
// it, then the presentation with each hero drawn between its last two ticks. Held, the key and mouse edges
// wait for the next step rather than being spent, and only the free-fly camera moves. Slow motion (the Time
// group) feeds the accumulator less time, so the ticks themselves keep their length.
stage.start(() => {
  const real = clock.tick(performance.now());
  if (timeControl.quiet) return;
  // The panel's resolution slider lands here: a changed pixel ratio resizes the canvas and every
  // offscreen buffer before the frame is drawn, so the buffer never disagrees with the window.
  stage.syncQuality();
  const dt = timeControl.take(real);
  runFrame(dt, real);
});

// Each frame is drawn at the screen's own rate, so the picture is as smooth as the display. The stutter
// that sells an impact is the simulation's: hitstop freezes the bodies (core/hitstop.js, core/bodyTime.js)
// while the camera shake, flash and the smear already in the air keep running over the frozen pose.

// `dt` is the frame's game time (null while held with no step queued), `real` the clock's own.
let wasReading = false;
function runFrame(dt, real) {
  // A card held up holds the fight: no tick runs while it is read, so reading costs nothing on the draw clock.
  // The frame is still drawn, so the card leans and the shrine behind it keeps its light.
  if (cardHud.viewing) {
    wasReading = true;
    suspend();
    cameras.sync();
    present(0, real);
    return;
  }
  // The click that closed the card is not a swing: the held buttons are read once, and spent, on the way out.
  if (wasReading) {
    wasReading = false;
    devices.update();
  }
  suspend();
  let alpha = 1;
  if (dt === null) cameras.sync();
  else if (timeControl.paused) simulate(SIM_DT);
  else {
    const ticks = fixed.advance(dt);
    for (let i = 0; i < ticks; i += 1) simulate(SIM_DT);
    alpha = fixed.alpha;
  }
  if (CFG.feel?.interpolate !== false) for (const player of players) player.hero.interpolate(alpha);
  present(dt ?? 0, dt === null ? real : dt);
}

// Every body with a pool, as the plates over it: the hero — its base card's sigil and the two pools, once a deck
// is armed — and every living Creep. A hero with no deck has nothing to show, which is right: the bars are what
// the cards build.
function bodyPlates() {
  const plates = [];
  const lead = players[0].hero.state;
  if (battle?.armed && battle.stats) {
    const live = battle.vitals;
    plates.push({
      id: 'hero',
      kind: 'hero',
      suit: battle.base?.suit,
      name: battle.base?.name,
      position: lead.position,
      height: Number(CFG.vagrant.height ?? 2.3),
      health: live.health,
      maxHealth: live.maxHealth,
      armor: live.armor,
      maxArmor: live.maxArmor,
      // The guard's breath, drawn thin under health: the third pool the body owns.
      stamina: battle.stamina.value,
      maxStamina: battle.stamina.max,
      staminaBroken: battle.stamina.broken,
    });
  }
  for (const [i, creep] of creeps.list.entries()) {
    plates.push({
      id: `creep-${i}`,
      kind: 'foe',
      // Its own line (game/enemyScale.js): a level or a type above the first is worth saying on the plate.
      name: creep.line && creep.line.level > 1 ? `${creep.line.name} ${creep.line.level}` : (creep.line?.name ?? 'Creep'),
      position: creep.position,
      height: creep.height,
      health: creep.health,
      maxHealth: creep.maxHealth,
      armor: creep.armor,
      maxArmor: creep.line?.armor ?? 0,
      alive: creep.alive,
    });
  }
  return plates;
}

// Every body with its own clock, so each one's hitstop runs down at the top of the tick.
function bodyClocks() {
  return [...players.map((player) => player.hero.time), ...creeps.list.map((c) => c.time), ...dummies.list.map((d) => d.time)];
}

// One 60 Hz tick. A finisher's slow-down shortens the tick's game time for everyone; a body in hitstop is
// not updated at all (its own clock, core/bodyTime.js), while the rest of the world runs on.
function simulate(tickDt) {
  devices.update();
  const dt = tickDt * hitstop.advance(tickDt);
  for (const time of bodyClocks()) time.tick();
  cameras.sync();

  for (const player of players) {
    player.control.update(dt, player.hero.time.frozen);
    player.aim.update(player.hero.state.position, player.hero.state.facing, player.control, targetsNow());
    player.aim.reticle.visible = player.aim.reticle.visible && !freefly.active;
  }

  for (const player of players) {
    // The build's colour, on the body and on everything it draws (vfx/look.js). Read every frame, so a card
    // attached mid-fight reaches the band at the chest, the trail tail, the roll smoke and the aura as the blend
    // fades over its 0.4 s.
    player.rig.userData.recolour?.(player.look.core, player.look.glow);
    player.aura.setCard(auraNameOf(battle?.deck?.hand?.filter((card) => !card.base) ?? []));
    player.aura.update(dt);
    const own = player.hero.time.take(dt);
    if (own > 0) {
      player.hero.update(own, player.control, player.aim);
      player.trail.update(own, player.hero.state);
      // The smear is the cut's only swipe: the blade tip is read inside it (vfx/smear.js), so there is no second
      // ribbon to disagree with it about which way the sword went.
      player.smear.update(own);
      stirSmoke(player, own);
    }
    player.hero.settle();
  }

  dummies.update(dt);
  creeps.update(dt, players.map((player) => player.hero.owner));
  // After they have moved, so the field and the smoke answer where the Creeps are now.
  const enemyBodies = creeps.bodies();
  grass.bodies(enemyBodies);
  stirEnemies(enemyBodies, dt);
  // The deck's clock runs on the tick's own seconds, not the world's: a finisher's slow-down is the bodies
  // pausing, and a card coming up must not wait on it.
  battle?.tick(tickDt);
  // A body that is down gets up on its own after `downSeconds`, with `reviveShare` of its health back: the lying
  // there is what the death costs, and the run goes on. The shrine still rebuilds the deck.
  if (battle?.down) {
    downFor += tickDt;
    if (downFor >= Number(CFG.vagrant.react?.downSeconds ?? 2.5)) {
      downFor = 0;
      battle.revive(Number(CFG.vagrant.react?.reviveShare ?? 0.5));
    }
  } else {
    downFor = 0;
  }
  numbers.update(dt, cameras.active());
  dust.update(dt);
  smokeStir().update(dt);

  const lead = players[0].hero.state;
  rooms.floor?.update();
  rooms.update(dt);
  grass.update(dt, lead.position);
  worlds.update(dt);
  if (lead.hitbox) hitboxes.show(lead.position, lead.facing, lead.hitbox, lead.phase === 'active');
  else hitboxes.hide();
  hitboxes.hurt([...players.map((player) => player.hero.owner), ...targetsNow()]);
  if (feel.enabled) feel.tick();
}

// `flyDt` is the clock's own delta while the game is held, so the free-fly camera still flies.
function placeCamera(dt, flyDt) {
  const lead = players[0].hero.state;
  const wasFlying = freefly.active;
  const flying = freefly.update(flyDt);
  const hit = punch.update(dt);
  shakeAndKick.copy(shake.update(dt)).add(kick.update(dt)).add(hit.offset);
  cameras.zoom = hit.zoom;
  cameras.sync();
  if (!flying) {
    if (wasFlying) follow.reset();
    follow.update(dt, players[0].hero.view ?? lead.position, lead.facing, shakeAndKick);
  }

  // Is the body standing in front of the shrine? That is the whole condition for being offered it — no key,
  // no region, no trigger box: the piece knows where its own door is and how far out it counts.
  const altar = shrineNow();
  atShrine = Boolean(altar) && !flying && altar.offers(lead.position);

  // The shrine's station. While the card screen is open the camera steps out of the follow frame and stands in
  // front of the shrine looking up at it, then eases back behind the hero when the screen closes. The blend is
  // on real time, so it reads at any frame rate.
  const want = shrineMenu.visible && altar ? 1 : 0;
  shrineShot += (want - shrineShot) * Math.min(1, Math.max(0, dt) * 7);
  if (Math.abs(want - shrineShot) < 0.002) shrineShot = want;
  if (shrineShot > 0.002 && altar && !flying) {
    // Smoothstep, so the camera leaves and arrives without a kick at either end.
    const t = shrineShot * shrineShot * (3 - 2 * shrineShot);
    const stationPos = altar.station.position;
    const stationAt = altar.station.target;
    const position = cameras.active().position.clone().lerp(new THREE.Vector3(stationPos.x, stationPos.y, stationPos.z), t);
    const target = follow.target.clone().lerp(new THREE.Vector3(stationAt.x, stationAt.y, stationAt.z), t);
    cameras.place(position, target);
  }
}

// The feel harness (tests/feel/) drives the game from here while the time control holds it: `count`
// simulation ticks of 1/60 s each, the camera following, nothing drawn.
window.mapctrl.tick = (count = 1) => {
  for (let i = 0; i < count; i += 1) {
    simulate(DEBUG_TICK);
    placeCamera(DEBUG_TICK, DEBUG_TICK);
  }
  return feel.now;
};
// And the frame loop itself at a chosen render rate: `frames` frames of `1 / hz` seconds through the fixed
// step, as a 60, 120 or 144 Hz screen would run it (tests/feel/verify.mjs checks the ticks agree).
window.mapctrl.frames = (hz, frames, onFrame) => {
  for (let i = 0; i < frames; i += 1) {
    const ticks = fixed.advance(1 / hz);
    for (let k = 0; k < ticks; k += 1) {
      simulate(SIM_DT);
      placeCamera(SIM_DT, SIM_DT);
    }
    onFrame?.(i);
  }
  return feel.now;
};
window.mapctrl.fixed = fixed;
window.mapctrl.resolver = resolver;
// And one frame drawn as the game stands, for the harness's frame strips.
window.mapctrl.draw = () => present(0, 0);

function present(dt, flyDt) {
  const lead = players[0].hero.state;
  placeCamera(dt, flyDt);

  // Where the hero is on screen, for the wood that would otherwise hide them: after the camera has moved,
  // before the render that reads it.
  xraySync(cameras.active(), lead.position, stage.renderer);

  lights.sync();
  // After sync, so the clock multiplies the sliders' values rather than being overwritten by them.
  dayNight.update(dt);
  toonSync();
  outlineSync();
  // One sample a frame, spent twice: the shaft march's step budget and the HUD's readout.
  const fps = fpsMeter.sample();
  post.render(cameras.active(), fps);
  if (veilFrames > 0 && (veilFrames -= 1) === 0) veil?.classList.add('gone');
  hud.update(lead, players[0].aim.mode, dummies.readout(), players[0].hero.time.frozen || hitstop.slowed, {
    fps,
    calls: post.calls,
  });
  feelOverlay.update();
  // The fight's own HUD: the two pools, the hand, the deck and the wait to the next card. It is drawn from
  // the simulation's state, so it says the same thing at any frame rate.
  cardHud.update();
  // The bars over the bodies, from the camera that has just been placed: the base card's sigil and the two
  // pools over the hero, and a Creep's health over the Creep.
  nameplates.update(cameras.active(), bodyPlates());
  topOverlay.update(battle, creeps.list);
  cardHud.prompt(atShrine && !shrineMenu.visible ? 'E — the shrine' : null);
}
