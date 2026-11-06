// The room: stage, follow camera, mouse aim, the Vagrant moveset, dummies and the tuning lab.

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
import { outlineSync, setSeeThrough } from './render/outline.js';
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
import { createLook } from './vfx/look.js';
import { createVfx, elementsOf } from './game/vfx.js';
import { actives } from './cards/actives.js';
import { resolveSpecial, isBoon, boonFor, BOON_STATUS, specialRadius, PLACED_STYLES } from './cards/specials.js';
import { createUltAim } from './game/ultAim.js';
import { dots } from './game/dot.js';
import { afflict } from './game/afflict.js';
import { smokeStir, stirWalk, stirSlash, stirVortex, stirImpact } from './render/smokeStir.js';
import { setSmokeColumn } from './render/smokeColumn.js';
import { createLab } from './ui/lab.js';
import { createHud } from './ui/hud.js';
import { probeModels, onClipReport } from './assets/paths.js';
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
import { cardById, startDeck, STATUSES } from './cards/shelf.js';

// The room as a callable unit: `main.js` picks the page from `?mode=` and calls this for the room.
export function startRoom() {
const stage = createStage(document.getElementById('app'));
const lights = createLights(stage.scene);
// The clock runs on top of the light rig: it multiplies what the sliders set and drives the sky, so a
// fight can be held at midnight or at noon without touching another value.
const dayNight = createDayNight({ lights, scene: stage.scene });
const post = createPost({ renderer: stage.renderer, scene: stage.scene, lights });
const cameras = createCameraRig();
// The VFX kit (src/vfx/, game/vfx.js): every slash, hit, aura, status and death the fight draws, and the light
// bending and screen grade the post chain runs for it.
const kit = createVfx({ scene: stage.scene, camera: () => cameras.active(), groundAt: (x, z) => (worlds ? worlds.groundAt(x, z) : 0) });
post.useVfx(kit.vfx);
// The room's own floor smoke (render/smokeStir.js) for the specials to move: the kit only says where and how hard
// (vfx.stir?.impact / line / push / spin) and the smoke that is already lying there does the rest — blown off a
// blast, cut along a lane, shoved ahead of a wave, wound round a funnel. Scaled by the slash setting like a cut.
const stirScale = () => Number(CFG.smoke?.stir?.slash ?? 1);
kit.vfx.stir = {
  impact: ({ x, z, radius = 2, strength = 1 }) => stirImpact(smokeStir(), { x, z, radius, strength, scale: stirScale() }),
  line: ({ ax, az, bx, bz, radius = 0.8, drag = 2, clear = 0.7 }) => smokeStir().line({ ax, az, bx, bz, radius, drag: drag * stirScale(), clear: Math.min(1, clear * stirScale()) }),
  push: ({ x, z, radius = 1, dirX = 0, dirZ = 0, strength = 2, clear = 0 }) => smokeStir().stamp({ x, z, radius, alongX: dirX * strength * stirScale(), alongZ: dirZ * strength * stirScale(), out: 0.3 * strength * stirScale(), clear }),
  spin: ({ x, z, radius = 3, spin = 3, pull = 0, dt }) => stirVortex(smokeStir(), { x, z, radius, spin, pull, dt, scale: stirScale() }),
  // a standing column of the same volumetric smoke (render/smokeColumn.js): the tornado's funnel
  column: (o) => setSmokeColumn(o),
};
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
  const result = resolver.hit(payload);
  // The kit's hit grammar on top of the game's own flash and freeze (game/vfx.js): cut lines, sparks, the
  // element's hit, the splat. A blow the guard stopped draws none of it.
  if (!result?.blocked) kit.hit({ ...payload, crit: result?.crit === true });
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
      // The kit's sweep (game/vfx.js): it follows the blade's own pose from here, so a backhand cut comes out a
      // backhand. Each cut in a string is bigger than the last, and the heavy finisher the biggest.
      kit.swing(hero.owner, { heavy: def.hit === 'heavy', facing: state.facing, arc: def.hitbox.arc });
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
const cardHud = createCardHud({
  battle,
  // Shift-click a card pins it, and F fires it (pinCard above). Shift-click the pinned one again to let it go.
  onPin: (card) => pinCard(CFG.cards?.pinned === card.id ? null : card.id),
  isPinned: (card) => CFG.cards?.pinned === card.id,
  // What F fires right now (ultCard above): the pinned card's special, none when nothing is pinned.
  // Drawn in the band, so the special is on screen whether or not a card is pinned.
  special: () => ultCard(),
});
// The vitals in the top left and the foe count in the top right (ui/topOverlay.js).
const topOverlay = createTopOverlay();
// The two pools are not on the HUD: they float over the bodies that own them — the hero's base sigil and its
// two bars, and every Creep's health — projected from the world each frame (ui/nameplates.js).
const nameplates = createNameplates();
// Opening the shrine screen leaves the camera where it is; there is no station move to ease back from.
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
// Why the body is wearing what it is (mapctrl.look() in the console): the whole chain from the settings to the
// blade, and the one step that is stopping it. A body with no card smoke and a blade that never changes colour is
// one of five things — no deck armed, a hand with nothing drawn, every card put out, `vfx.kit.cardSmoke` at 0, or
// `vfx.kit.bladeAura` at 0 — and every one of them looks the same on screen. A hand holding only boon cards is the
// other: their keys land on the body and never on the blade, so `boon` below is what they did.
window.mapctrl.ultLog = () => ultLog;
window.mapctrl.look = () => {
  const hero = players[0]?.hero?.owner ?? null;
  const hand = battle?.deck?.hand ?? [];
  const state = hero ? kit.bladeState(hero) : null;
  const k = CFG.vfx?.kit ?? {};
  const cards = hand.filter((card, i) => i > 0 && !card.base);
  const lit = state?.cards ?? [];
  // The cards whose key does not touch the blade: their special is a boon, so they land on the body (fireActive).
  const boons = cards.filter((card) => boonFor(card)).map((card) => `${card.id} ${boonFor(card).id}`);
  const blade = cards.filter((card) => !boonFor(card)).map((card) => card.id);
  const why = !battle?.deck ? 'no deck: open the shrine (E) and begin'
    : !cards.length ? 'the hand holds only the base card: draw one (R) once the wait has passed'
    : !blade.length ? 'this hand holds only boon cards: their keys land on the body, not the blade'
    : !lit.length ? 'nothing is lit: press 1, 2 or 3 on a card that is not a boon'
    : !(Number(k.bladeAura ?? 1) > 0) ? 'vfx.kit.bladeAura is 0: the sheath has no strength, so the blade cannot show its colour'
    : !(Number(k.cardSmoke ?? 1) > 0) ? 'vfx.kit.cardSmoke is 0: the lit card\'s smoke has no amount'
    : null;
  const look = {
    why: why ?? 'the lit card is on the blade and its smoke is on',
    deck: battle?.deck ? `${hand.length} in hand, ${battle.deck.pile.length} under it` : 'none',
    cards: cards.map((card) => card.id),
    bladeCards: blade,
    boonCards: boons,
    lit,
    blade: state?.imbued ? `${state.elements.join('+') || 'energy'} ${state.main}` : 'bare steel',
    sheath: state?.sheath ?? 0,
    // The last buff a key landed on the body: what it said, in what colour, and how long it is worn (game/vfx.js
    // boon). A boon card's key leaves the blade bare on purpose — this is what it did instead.
    boon: kit.boonState(),
    // The smoke's amount is `vfx.kit.cardSmoke`, set from the settings either way; its gain is what is actually
    // being drawn, and it is 0 while nothing is lit. Two numbers, so an idle body is not mistaken for a dead one.
    smoke: { gain: hero?.vfxActor?.aura?.smoke?.gain ?? 0, amount: hero?.vfxActor?.aura?.smoke?.amount ?? 0 },
    settings: { cardSmoke: k.cardSmoke, bladeAura: k.bladeAura, bodyAura: k.bodyAura },
  };
  if (typeof console !== 'undefined') console.log(look.why, look);
  return look;
};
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

// Keys 1, 2, 3: the drawn card in that place is lit on the blade for its own `imbue` seconds. That is the
// whole of it — no cast, nothing landing anywhere: the card's element, its colour and the marks that element
// leaves on the blade are what the key buys, and a blow that lands while the card is lit leaves that effect
// (game/vfx.js hit). There is no wait: pressing the key again only refreshes the light (cards/actives.js).
// The one card that does not go on the blade is the one whose special is a boon: a buff is worn, not swung, so its
// key lands it on the body — outline, a little smoke, and the word (game/vfx.js boon) — and the blade is left alone.
function drawnCards() {
  return (battle?.deck?.hand ?? []).filter((card, i) => i > 0 && !card.base);
}
function fireActive(index) {
  const card = drawnCards()[index];
  const hero = players[0]?.hero;
  if (!card || !hero || players[0]?.control?.suspended || !actives.hasActive(card)) return false;
  // The pinned card is the special (F), not an imbue: its key does nothing, so a card can never be both the
  // body's signature move and a light on the steel. It says so over the body rather than doing nothing at all.
  if (CFG.cards?.pinned && card.id === CFG.cards.pinned) {
    kit.tag(hero.owner, 'Pinned — F fires it', { color: '#FFD166', glow: 'rgba(255,209,102,0.45)', size: 0.65, px: 128, rise: 0.3, life: 1.8 });
    return false;
  }
  // A boon card (its special is a heal, armour or a buff): the body takes it, the blade does not. Whatever the other
  // cards have lit stays lit — pressing a buff is not a reason to change the steel.
  const boon = boonFor(card);
  if (boon) {
    actives.douse(card);
    return boonRelease(boon, { quiet: true });
  }
  // The light starts on the trigger and drains from there, for the card's own `imbue` seconds. Several cards can
  // be lit at once, each on its own clock, and the blade wears all of them (game/vfx.js refreshBlade).
  actives.light(card, Number(card.imbue ?? CFG.ult?.imbue ?? 8));
  return true;
}

// G: the special. Its card is pinned on the body rather than drawn (cards/specials.js), and it is what decides
// the colour, the shape and the numbers. Held, it charges to the card's stages; let go and it fires the way the
// hero faces. Each of its hit points strikes every body within the card's radius, once per point, for its damage
// × the stage reached (the last point hits twice as hard).
let ultHeld = null;
// What F fires: the pinned card, else the equipped special card (cards/specials.js resolveSpecial).
const ultCard = () => resolveSpecial({
  pinned: CFG.cards?.pinned ?? null,
  special: CFG.cards?.special ?? null,
  pool: CFG.cards?.pool ?? [],
  specials: CFG.cards?.specials,
});
// Pin a card: it becomes the body's signature move, and F fires it. `null` leaves the body with no special at all
// (cards/specials.js resolveSpecial). Pinning a different card puts the last one's light out: the imbue a special
// left on the hand belongs to the card that fired it, so the smoke and the blade are the card pinned now, never
// both — and a charge that was still held is dropped, since its card is no longer the one in hand.
// The hand marks the pinned card on its next frame (ui/cardHud.js), so nothing has to be repainted here.
function pinCard(id) {
  const next = id ?? null;
  const was = CFG.cards?.pinned ?? null;
  CFG.cards.pinned = next;
  // A card that was pinned and is not any more takes its light with it. The first pin (nothing → a card) leaves
  // alone whatever a number key lit, because no card has been replaced.
  if (was && was !== next) {
    actives.lightAll(battle?.deck?.hand ?? [], 0);
    // the held charge belonged to the old card: take it down, or its orb, grey and smoke hang on with no key-up
    ultHeld?.cancel?.();
    ultHeld = null;
  }
  // Whatever it was wearing, a card that becomes the special stops being an imbue: its light goes out on the pin,
  // so the steel never shows the card F fires.
  if (next) {
    const card = (battle?.deck?.hand ?? []).find((c) => c.id === next);
    if (card) actives.douse(card);
  }
  return CFG.cards.pinned;
}
// A pinned card that is no longer in the hand — put back under the deck, discarded, or the deck rebuilt at the
// shrine — leaves its pin behind it. Held, that pin would still fire on F (cards/specials.js resolveSpecial finds
// the card by id in the shelf, not in the hand), so the body would cast a card it is not carrying. Read every
// frame, so the chip goes back to "pin a card" and the light and any held charge go with the card.
function syncPin() {
  const pinned = CFG.cards?.pinned ?? null;
  if (!pinned) return;
  if (!(battle?.deck?.hand ?? []).some((card) => card.id === pinned)) pinCard(null);
}
// One hit point of a special. The panel's special buttons (game/vfx.js devFire) land through here too. The
// element cards in the hand join it: they are what its hits leave behind.
function ultEffects() {
  return [...new Set(elementsOf(battle?.deck?.hand ?? []).map((e) => e.onHit).filter(Boolean))];
}
// What the last release did, for the checks (`.nullrouter/tools/special-area-probe`): the special, the level, the
// area on the floor, and every hit point it landed, in metres from where the body stood. The complaint it answers
// is that a held special goes somewhere a tapped one does not, which is a question about these numbers.
let ultLog = null;
function ultHit(p, last, stage, ground = null, log = null) {
  const S = ultCard(), U = CFG.ult ?? {};
  if (log) log.points.push({ x: +(p.x - log.from.x).toFixed(2), z: +(p.z - log.from.z).toFixed(2), last });
  // The area is the disc the release drew (`ground`: cards/specials.js specialRadius, centred one radius out along
  // the facing) and the hold makes it bigger: `CFG.ult.levelRadius` more for each level after the first. A hit
  // point is WHEN the special lands, not where — so a style's sparks are its rhythm, and everything standing in
  // the circle takes them, at every level. Without a disc (a panel's `devFire`, an older caller) the point's own
  // radius stands.
  const r = ground ? Number(ground.radius) : specialRadius(S, stage, CFG.ult?.levelRadius);
  const cx = ground ? ground.x : p.x, cz = ground ? ground.z : p.z;
  const dmg = Number(S?.damage ?? U.damage ?? 30) * Math.max(1, stage) * (last ? 2 : 1);
  // A card's `stages` are its hit points (cards/specials.js: one point per stage, the last one twice as hard). A
  // shape may throw thirteen sparks, but it is still one special: a body inside the area takes that many points and
  // no more — so a cloud of puffs cannot hit the same body thirteen times and the totals stay what the card says.
  const pulses = Math.max(1, Math.floor(Number(S?.stages ?? 3)));
  const leaving = ultEffects();
  const card = S?.source ? cardById(S.source) : null;
  const dotDps = Number(card?.dps ?? 0) * Number(U.dotMul ?? 3);
  // every point a special lands blows the floor smoke off it; the finisher clears a wide ring
  kit.vfx.stir.impact({ x: p.x, z: p.z, radius: last ? Math.max(2.5, r * 0.9) : 1.4, strength: last ? 1.4 : 0.6 });
  for (const t of targetsNow()) {
    const dx = t.position.x - cx, dz = t.position.z - cz, d = Math.hypot(dx, dz);
    if (d > r + Number(t.radius ?? 0.5)) continue;
    if (log) {
      const taken = log.taken.get(t) ?? 0;
      // the finisher always lands, so the sparks before it leave it a point of its own
      if (last ? taken >= pulses : taken >= pulses - 1) continue;
      log.taken.set(t, taken + 1);
    }
    // A style that drags (a black hole, a collapse: `ground.pull`) pulls its pulses IN to the middle and only the
    // finisher throws them out; every other special knocks outward from the centre.
    const n = d > 1e-3 ? 1 / d : 0, inward = ground?.pull && !last ? -1 : 1;
    t.takeHit({ damage: dmg, flash: 0.12, knockback: last ? 6 : (inward < 0 ? Math.min(2, d) : 3), dirX: dx * n * inward, dirZ: dz * n * inward, reaction: 'heavy', poise: 100 });
    for (const type of leaving) { kit.status(t, type); afflict.land(t, type, { from: players[0]?.hero.owner }); }
    // the special leaves its card's own burn on everything it hits: the card's `dps`, times CFG.ult.dotMul, for the
    // status's seconds (game/dot.js), so a special keeps hurting after it lands
    if (card?.onHit && dotDps > 0) dots.apply(t, { status: card.onHit, dps: dotDps, seconds: Number(STATUSES[card.onHit]?.seconds ?? 3), hex: card.hex });
  }
}
kit.hooks.ultHit = ultHit;

// What a status DOES (game/afflict.js) needs three things only the room has: the words over the body, the bodies
// round a shocked one for its discharge to jump to, and the hero's health for a curse to feed.
afflict.hooks.say = (body, text, color) => kit.tag(body, text, { color, glow: color, size: 0.42, px: 112, rise: 0.35, life: 1.0 });
afflict.hooks.leech = (amount) => { if (battle?.armed) battle.vitals.heal(amount); };
afflict.hooks.discharge = (body) => {
  const near = targetsNow()
    .filter((t) => t !== body && t.alive !== false && t.position)
    .map((t) => ({ t, d: Math.hypot(t.position.x - body.position.x, t.position.z - body.position.z) }))
    .filter((e) => e.d < 4.5)
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);
  // half the hero's blow, to each of the two nearest, and the bolt drawn through them
  const dmg = Math.max(1, Math.round(Number(battle?.stats?.atk ?? 10) * 1.5 * Number(players[0]?.hero.owner.attack ?? 1)));
  kit.zap([body, ...near.map((e) => e.t)]);
  for (const { t, d } of near) {
    const n = d > 1e-3 ? 1 / d : 0;
    t.takeHit({ damage: dmg, flash: 0.1, knockback: 1.5, dirX: (t.position.x - body.position.x) * n, dirZ: (t.position.z - body.position.z) * n, reaction: 'flinch', poise: 20 });
    numbers.spawn(t.position, dmg, '#B9C8FF', Number(t.height ?? 1.8));
    afflict.land(t, 'stun');
  }
};
// A boon (cards/specials.js, kind 'buff'): the specials that land on the body that fired them. A heal and armour
// move the fight's own pools (game/vitals.js); the rest are one of the kit's buffs, and those are looks only — the
// kit's STATUS changes no stat, and a special does not silently rewrite the body's numbers (cards/stats.js does
// that, from the deck). Nothing is charged and nothing is aimed: it lands where you stand. Both roads into it are
// here — a buff card's own number key (fireActive above) and F on a pinned one — and both show the same thing on
// the body: the outline, a little smoke, and a word for what happened.
function boonRelease(S, { quiet = false } = {}) {
  const hero = players[0]?.hero;
  if (!hero || !S) return false;
  const effect = S.effect ?? 'heal';
  // A hand-written settings file can put anything in `amount`: a buff with no share is the library's third, not NaN
  // (which would go straight into the health pool).
  const share = Number(S.amount);
  const amount = Number.isFinite(share) && share > 0 ? share : 0.3;
  const v = battle?.armed ? battle.vitals : null;
  const paid = v ? Math.max(1, Math.round(v.maxHealth * amount)) : 0;
  if (v && effect === 'heal') v.heal(paid);
  if (v && effect === 'armor') v.addArmor(paid);
  // Evade: the one boon that stops the blows instead of paying for them. The window is the body's own (hero.js
  // `evade`), so it runs while the body moves, swings or guards, and a blow inside it is rolled against `amount`.
  if (effect === 'evade') hero.evade?.(Math.max(1, Number(S.dur) || 6), amount);
  // A key press says what it did in its own word (`quiet`) and stops there: the outline, the smoke and the word are
  // the whole of it, with no status look on top of them. F keeps the status, which is the lasting look of the buff.
  kit.boon(hero.owner, S, quiet ? boonWord(S, paid) : '');
  if (quiet) return true;
  const type = BOON_STATUS[effect];
  const held = Number(S.dur);
  if (type) kit.status(hero.owner, type, { dur: Number.isFinite(held) && held > 0 ? Math.max(2, held) : 4, dps: 0 });
  return true;
}
kit.hooks.boonRelease = boonRelease;

// What a boon says over the body (game/vfx.js boon → the kit's wrap): what just happened, in the words the fight
// uses — the health a heal gave back, the plate it added, the share of blows a dodge turns away, else the buff's own
// name and how long it stays. It is the status word's size, so it reads at a glance and without stopping.
function boonWord(S, paid = 0) {
  const effect = S?.effect ?? 'heal';
  const share = Number(S?.amount);
  const amount = Number.isFinite(share) && share > 0 ? share : 0.3;
  if (effect === 'heal') return `+${paid} health`;
  if (effect === 'armor') return `+${paid} armour`;
  if (effect === 'evade') return `${Math.round(Math.min(1, amount) * 100)}% evade`;
  const dur = Math.max(0, Number(S?.dur ?? 0));
  const name = S?.name ?? 'Buff';
  return dur > 0 ? `${name} ${Math.round(dur)}s` : name;
}

// A lit card is a field as well as a blade. What a card leaves on what it hits — its element's `onHit` status and
// the `dps` that goes with it (cards/starter.js, game/dot.js) — also lands on anything standing inside the aura
// the card wears, once a tick, for as long as the card is lit. A fire card burns what walks into it, not only what
// the steel cuts, and the same is true of every other element: nothing here is a new effect, it is the card's own
// numbers reaching one more way. The radius is the aura's (CFG.cards.auraRadius, metres, off the body).
let fieldAcc = 0, beatAcc = 0;
function passiveField(dt) {
  const hero = players[0]?.hero;
  const lit = hero ? actives.litCards(battle?.deck?.hand ?? []).filter((card) => card.onHit) : [];
  if (!lit.length) { fieldAcc = 0; beatAcc = 0; return; }
  // the aura shows its element on the floor where it reaches: each lit element card, a beat every ~0.3 s
  beatAcc += dt;
  if (beatAcc >= 0.3) {
    beatAcc = 0;
    const R = Number(CFG.cards?.auraRadius ?? 2.4);
    for (const card of lit) if (card.kind === 'element') kit.areaBeat(card.vfx, card.hex, hero.state.position, R);
  }
  fieldAcc += dt;
  if (fieldAcc < dots.STEP) return;
  fieldAcc -= dots.STEP;
  const p = hero.state.position;
  const R = Number(CFG.cards?.auraRadius ?? 2.4);
  for (const t of targetsNow()) {
    if (!t || t.alive === false || !t.position) continue;
    const dx = t.position.x - p.x, dz = t.position.z - p.z;
    if (Math.hypot(dx, dz) > R + Number(t.radius ?? 0.5)) continue;
    for (const card of lit) {
      // the look of it on the body (the kit's status) and the number of it (game/dot.js), both the card's own
      kit.status(t, card.onHit);
      afflict.land(t, card.onHit, { soft: true, from: hero.owner });
      const dps = Number(card.dps);
      if (dps > 0) dots.apply(t, { status: card.onHit, dps, seconds: Number(STATUSES[card.onHit]?.seconds ?? 3), hex: card.hex });
    }
  }
}

// Where a special lands. One that comes down somewhere (cards/specials.js PLACED_STYLES) lands on the cursor, held
// inside the card's reach of the body; anything else, or no cursor (a stick, the keys), stands its disc one radius
// out along the facing, so it starts under the body and reaches twice the radius ahead.
const ultAimRing = createUltAim(stage.scene);
function ultGround(S, area, reach) {
  const p = players[0], body = p?.hero.owner.position;
  if (!body) return { radius: area, x: 0, z: 0 };
  if (PLACED_STYLES.has(S?.style) && p.aim?.mode === 'cursor') {
    const dx = p.aim.point.x - body.x, dz = p.aim.point.z - body.z, d = Math.hypot(dx, dz);
    const k = d > reach ? reach / d : 1;
    return { radius: area, x: body.x + dx * k, z: body.z + dz * k, placed: true, clamped: d > reach };
  }
  const f = p.hero.owner.facing;
  return { radius: area, x: body.x + Math.sin(f) * area, z: body.z + Math.cos(f) * area };
}
// Each frame while F is held: the ring where a placed special will land, as big as the hold has made it.
function ultAimTick(dt) {
  const S = ultHeld ? ultCard() : null;
  if (!S || !PLACED_STYLES.has(S.style) || players[0]?.aim?.mode !== 'cursor') return ultAimRing.hide();
  const g = ultGround(S, specialRadius(S, Math.max(1, ultHeld.stage ?? 1), CFG.ult?.levelRadius), Number(S.reach ?? CFG.ult?.length ?? 5));
  ultAimRing.show({ x: g.x, z: g.z, y: worlds ? worlds.groundAt(g.x, g.z) : 0, radius: g.radius, hex: S.hex, dt });
}

function ultRelease() {
  const h = ultHeld;
  ultHeld = null;
  const hero = players[0]?.hero;
  if (!h || !hero) return;
  const f = hero.owner.facing;
  const S = ultCard(), U = CFG.ult ?? {};
  // The special is the pinned card's alone: it does not light the rest of the hand. A card is lit only by its own
  // key (fireActive above).
  const reach = Number(S?.reach ?? U.length ?? 5);
  // The area it lands on, in metres, at the level the hold reached: a disc of `specialRadius` centred one radius
  // out along the facing, so it starts under the body and reaches twice the radius ahead. The release draws its
  // floor circle on this disc and keeps every point of its own shape inside it, and ultHit tests bodies against
  // the same disc — the ground shows the area that is hit, and a held special is a bigger area, not a longer shot.
  const area = specialRadius(S, h.stage, CFG.ult?.levelRadius);
  const ground = ultGround(S, area, reach);
  ultAimRing.hide();
  // a special that lands somewhere goes the way it was aimed, not the way the body happens to face
  const gx = ground.x - hero.owner.position.x, gz = ground.z - hero.owner.position.z, gl = Math.hypot(gx, gz);
  const dir = ground.placed && gl > 0.2 ? new THREE.Vector3(gx / gl, 0, gz / gl) : new THREE.Vector3(Math.sin(f), 0, Math.cos(f));
  const log = ultLog = {
    id: S?.id ?? null, style: S?.style ?? null, stage: h.stage, level: h.level,
    ground, reach, from: hero.owner.position.clone(), facing: f, at: performance.now(), points: [], taken: new Map(),
  };
  const out = h.release({
    dir,
    length: reach,
    ground,
    onHitPoint: (p, el, last) => ultHit(p, last, h.stage, ground, log),
  });
  // A style with a well (vfx/effects/ult.js `c.well`: singularity, collapse) drags the bodies in for as long as it
  // runs. Its seconds are the effect's own, and the release opens in slow motion (0.3× for 0.5 + 0.3 × level real
  // seconds), so the real time is longer by what that slow motion stretched.
  if (out) pendingWell = { out, ground, log, lv: Math.max(1, out.lv ?? h.stage), t: 0 };
  // The aftermath (vfx/effects/linger.js): the special's element stays on the ground and the room's own sky and
  // lights lean toward the card's colour until it dies down. Darker elements take more light out.
  const L = out?.linger;
  // the fighters show through the effects (render/outline.js) for as long as the special and its aftermath last
  seeUntil = Math.max(seeUntil, performance.now() + (Number(L?.dur ?? 3) + 1.5) * 1000);
  if (L?.hex) dayNight.mood(L.hex, L.dur, { dim: ({ dark: 0.45, lightning: 0.4, poison: 0.25, fire: 0.1, light: 0 })[L.element] ?? 0.2 });
  // and what the area does to the bodies in it while it lasts (the void drags them in slowly, wind turns them)
  if (L?.field) areaField = { ...L.field, t: 0 };
  // and the ground itself hurts: anything standing in the aftermath burns while it lasts (burnField below)
  const share = Number(U.lingerDps ?? 0.5);
  if (L && out?.centre && share > 0) {
    areaBurn = { x: out.centre.x, z: out.centre.z, radius: Number(out.area ?? ground.radius), dur: Number(L.dur) || 4, t: 0, hex: L.hex,
      dps: Number(S?.damage ?? U.damage ?? 30) * Math.max(1, h.stage) * share, status: `ground-${L.element ?? 'area'}`, spots: L.spots ?? null };
  }
  log.extras = out?.extras ?? [];
}
let pendingWell = null;
// until when the fighters show through effects (ultRelease), and how much they do now (eased in and out)
let seeUntil = 0, seeK = 0;
function startWell(dt) {
  if (!pendingWell) return;
  pendingWell.t += dt;
  const { out, ground, log, lv } = pendingWell;
  if (out.well) {
    ground.pull = true;
    well = { ...out.well, t: 0, real: Number(out.well.dur) + 0.7 * (0.5 + 0.3 * lv) };
    log.well = { x: out.well.x, z: out.well.z, radius: out.well.radius, real: well.real };
    pendingWell = null;
  } else if (pendingWell.t > 3) {
    pendingWell = null;
  }
}

// The well a special left open (ultRelease above): every Creep inside it slides toward its middle, harder the
// nearer it is, until the well closes. Dummies are planted (combat/dummies.js) and only lean into it.
let well = null;
// The aftermath's own field (vfx/effects/linger.js FIELD): slow, the whole time the element stays on the ground —
// a black hole's area drags everything toward its middle at a walk, wind and sand turn it round, water shoves out.
let areaField = null;
// A well bends the world toward it, not only the smoke: the grass and the trees lean in (a held inward gust,
// world/gusts.js — the canopies read the same field), and every body near it leans toward its middle as it
// is dragged. `amount` 0..1; 0 lets the blades and the bodies stand back up.
// `out` is a tornado's: the same field the other way, blades and boughs and bodies blown away from the middle.
function voidLean(x, z, radius, amount, out = false) {
  grass.holdGust('void', { x, z, radius: radius * 1.5, strength: (out ? 2.2 : 1.6) * amount, swirl: out ? 0.8 : 0.35, inward: !out });
  if (amount <= 0) return;
  for (const t of creeps.targets()) {
    if (!t?.react?.tug || !t.position) continue;
    const dx = x - t.position.x, dz = z - t.position.z, d = Math.hypot(dx, dz);
    if (d > radius * 1.5 || d < 0.3) continue;
    const way = out ? -1 : 1;
    t.react.tug((way * dx) / d, (way * dz) / d, 0.32 * amount * (0.5 + 0.5 * (1 - d / (radius * 1.5))), t.facing ?? 0);
  }
}
function lingerField(dt) {
  const F = areaField;
  if (!F) return;
  F.t += dt;
  if (F.t < F.delay) return;
  const k = (F.t - F.delay) / F.dur;
  if (k >= 1) { if (F.kind === 'pull' && !well) voidLean(F.x, F.z, F.radius, 0); areaField = null; return; }
  const env = Math.min(1, k * 6) * (1 - Math.max(0, (k - 0.8) / 0.2));
  // the void's aftermath turns the room's own ground smoke round its middle and draws it in
  if (F.kind === 'pull') {
    stirVortex(smokeStir(), { x: F.x, z: F.z, radius: F.radius * 1.1, spin: 1.2 * env, pull: 0.5 * env, dt, scale: CFG.smoke?.stir?.slash ?? 1 });
    if (!well) voidLean(F.x, F.z, F.radius, 0.6 * env);
  }
  for (const t of creeps.targets()) {
    if (!t?.react?.pull || !t.position) continue;
    const dx = F.x - t.position.x, dz = F.z - t.position.z, d = Math.hypot(dx, dz);
    if (d > F.radius || d < 0.5) continue;
    const ux = dx / d, uz = dz / d, step = F.speed * env * dt * (0.5 + 0.5 * (1 - d / F.radius));
    if (F.kind === 'pull') t.react.pull(ux * Math.min(step, d - 0.45), uz * Math.min(step, d - 0.45));
    else if (F.kind === 'push') t.react.pull(-ux * step, -uz * step);
    else t.react.pull((-uz + ux * 0.25) * step, (ux + uz * 0.25) * step); // round the middle, drifting in a little
  }
}

// The aftermath's damage (ultRelease `areaBurn`): every body inside the area carries a ground burn (game/dot.js),
// refreshed every frame it stands there, so it ticks every half second while inside and a moment after it leaves.
// `dps` is the special's damage times its level times CFG.ult.lingerDps; it holds until the last 15% of the
// aftermath, when the ground is dying down.
let areaBurn = null;
function burnField(dt) {
  const B = areaBurn;
  if (!B) return;
  B.t += dt;
  if (B.t >= B.dur) { areaBurn = null; return; }
  if (B.t < 0.5 || B.t > B.dur * 0.85) return;
  for (const t of targetsNow()) {
    if (!t?.position || t.alive === false) continue;
    const tr = Number(t.radius ?? 0.5);
    // a fire that landed in places (a fireball volley's `spots`) burns only on its patches
    if (B.spots?.length) { if (!B.spots.some((s) => Math.hypot(t.position.x - s.x, t.position.z - s.z) <= s.r + tr)) continue; }
    else if (Math.hypot(t.position.x - B.x, t.position.z - B.z) > B.radius + tr) continue;
    dots.apply(t, { status: B.status, dps: B.dps, seconds: 0.6, hex: B.hex });
  }
}

function pullField(dt) {
  burnField(dt);
  lingerField(dt);
  startWell(dt);
  if (!well) return;
  well.t += dt;
  if (well.t >= well.real) { voidLean(well.x, well.z, well.radius, 0, well.out); well = null; return; }
  const ramp = Math.min(1, well.t / 0.25);
  // the black hole spins the ground smoke round under it and swallows it, harder than its aftermath does
  // a tornado (`out`) spins it faster and throws it outward instead
  const out = Boolean(well.out);
  stirVortex(smokeStir(), { x: well.x, z: well.z, radius: well.radius, spin: (out ? 4 : 2.5) * ramp, pull: (out ? -1.6 : 1.2) * ramp, dt, scale: CFG.smoke?.stir?.slash ?? 1 });
  voidLean(well.x, well.z, well.radius, ramp, out);
  for (const t of creeps.targets()) {
    if (!t?.react?.pull || !t.position) continue;
    const dx = well.x - t.position.x, dz = well.z - t.position.z, d = Math.hypot(dx, dz);
    if (d > well.radius || d < 0.45) continue;
    // 3.2 m/s at the rim's inside, more as it closes in: the well takes them faster the deeper they are
    const speed = 3.2 * Number(well.strength ?? 1) * ramp * (0.6 + 0.8 * (1 - d / well.radius));
    if (out) {
      // blown out and round: away from the middle, turning with the wind
      const step = speed * 0.8 * dt;
      t.react.pull((-dx / d + (dz / d) * 0.5) * step, (-dz / d - (dx / d) * 0.5) * step);
      continue;
    }
    const step = Math.min(d - 0.4, speed * dt);
    t.react.pull((dx / d) * step, (dz / d) * step);
  }
}
window.addEventListener('keyup', (event) => {
  if (event.code === 'KeyF') ultRelease();
});

// A key-up that lands outside the window never arrives: a hold left that way is dropped, not left charging.
window.addEventListener('blur', () => {
  ultHeld?.cancel?.();
  ultHeld = null;
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyF' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey && !shrineMenu.visible && !ultHeld) {
    // A pinned card whose special is a boon (a heal, armour, a buff) fires on the press: there is nothing to aim
    // and nothing to charge. Anything else charges to its stages and fires on the release, below. With nothing
    // pinned there is no special at all (cards/specials.js resolveSpecial) — the moves are the cards, so F says so
    // over the body rather than firing something the body does not carry.
    const S = ultCard();
    if (!S) {
      kit.tag(players[0]?.hero.owner, 'Pin a card', { color: '#FFD166', glow: 'rgba(255,209,102,0.45)', size: 0.7, px: 128, rise: 0.3, life: 1.8 });
      return;
    }
    if (isBoon(S)) {
      boonRelease(S);
      return;
    }
    // `move`: a special that carries the body (the dash) slides the hero itself, not just its effects
    const hero = players[0]?.hero;
    ultHeld = kit.ultCharge(hero?.owner, null, { move: (to, secs) => hero?.slide?.(to.x, to.z, secs) }) ?? null;
  }
  if (event.target.closest?.('input, textarea, select')) return;
  // A card held up is closed before anything else it might sit behind.
  if (event.code === 'Escape' && cardHud.viewing) {
    cardHud.closeView();
    suspend();
    return;
  }
  // 1, 2, 3: the drawn cards' own spells (fireActive above). Held keys do not repeat, or the cast would stutter.
  const slotKey = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[event.code];
  if (slotKey !== undefined && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) {
    fireActive(slotKey);
    return;
  }
  if (event.code === 'KeyG' && !event.metaKey && !event.ctrlKey && !event.altKey) {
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

// Dev card buttons (ui/lab.js): each bumps a counter in CFG.cards.dev, and the frame answers it once.
const devSeen = {};
function devCards() {
  const dev = CFG.cards?.dev;
  if (!dev || !battle?.deck) return;
  const hit = (k) => { const n = dev[k] ?? 0; const fire = devSeen[k] !== undefined && devSeen[k] !== n; devSeen[k] = n; return fire; };
  const hand = () => battle.deck.hand;
  if (hit('draw')) battle.drawCard();
  if (hit('fill')) while (battle.drawCard());
  if (hit('discardLast') && hand().length > 1) battle.discard(hand().length - 1);
  if (hit('discardAll')) while (hand().length > 1 && battle.discard(hand().length - 1));
}

// The panel's card buttons (ui/lab.js "Cards (dev)"): firing a drawn card's spell by hand, clearing the waits, and
// lighting a card on the blade without firing it.
globalThis.__cardsDev = {
  fire: (slot) => fireActive(Number(slot) || 0),
  clear: () => actives.clear(),
  // pin the drawn card in a slot, or clear the pin
  pin: (slot) => pinCard(drawnCards()[Number(slot)]?.id ?? null),
  unpin: () => pinCard(null),
  pinned: () => ultCard(),
  // what is lit on the blade right now, and lighting one card by hand (0 puts it out)
  lit: () => actives.litCards(drawnCards()).map((card) => card.id),
  light: (slot, seconds) => actives.light(drawnCards()[Number(slot) ?? 0], seconds),
};

// The panel's blade lines (ui/lab.js "Effects"): light every element card in the hand for a spell, put them out,
// and read back what the blade is actually showing — so a wrong colour is seen rather than guessed at.
globalThis.__bladeDev = {
  imbue: (seconds) => kit.imbue(players[0]?.hero?.owner, seconds),
  clear: () => kit.imbue(players[0]?.hero?.owner, 0),
  state: () => kit.bladeState(players[0]?.hero?.owner),
};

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
  // The cards' spells run their waits on the game clock, so a held frame or a read card charges nothing.
  actives.tick(tickDt);
  // What a lit card's aura does to what stands in it (passiveField above), on the same clock.
  passiveField(tickDt);
  pullField(tickDt);
  // What the cards left on what they hit (game/dot.js): a lit card's `dps`, ticking on the same clock. A body out
  // of the fight is dropped without being hit.
  dots.tick(tickDt, (body) => body?.alive !== false);
  afflict.tick(tickDt);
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
    // The kit attaches once the model has a hand to hold the blade by, then follows the hand's element cards.
    if (kit.attachHero(player.hero.owner, player.rig)) {
      syncPin();
      kit.carry(player.hero.owner, battle?.deck?.hand ?? [], battle?.colour?.target ?? null);
    }
    const own = player.hero.time.take(dt);
    if (own > 0) {
      player.hero.update(own, player.control, player.aim);
      player.trail.update(own, player.hero.state);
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
  devCards();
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
  ultAimTick(dt);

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

  // The shrine's station. The screen opened over the room leaves the camera where the player left it: no step
  // in, no cut, nothing to come back from. (The shrine still offers a station — world/hub/altar.js — for a
  // photograph of itself; nothing in play uses it.)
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
  // The kit runs on the frame's real seconds (its flashes last through the game's hitstop), after the bodies moved.
  kit.update(dt);
  // After sync, so the clock multiplies the sliders' values rather than being overwritten by them.
  dayNight.update(dt);
  toonSync();
  outlineSync();
  seeK += ((performance.now() < seeUntil ? 1 : 0) - seeK) * Math.min(1, dt * 6);
  setSeeThrough(seeK);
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

}
