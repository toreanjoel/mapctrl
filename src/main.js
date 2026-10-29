// Entry: room, follow camera, mouse aim, the Vagrant moveset, dummies and the tuning lab.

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
import { createSlashes } from './vfx/slash.js';
import { createDust } from './vfx/dust.js';
import { createDashTrail } from './vfx/dashTrail.js';
import { createBladeTrail } from './vfx/bladeTrail.js';
import { smokeStir, stirWalk, stirSlash } from './render/smokeStir.js';
import { createLab } from './ui/lab.js';
import { createHud } from './ui/hud.js';
import { probeModels } from './assets/paths.js';
import { restore } from './core/settings.js';
import { createTimeControl, DEBUG_TICK } from './debug/timeControl.js';
import { createFeelMeters } from './debug/feelMeters.js';
import { createFeelOverlay } from './debug/feelOverlay.js';

restore();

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

const dummies = createDummies(stage.scene);
// Worlds is built below: it stands the portal in the arch. The hero reads its obstacles through
// this binding, so before it is set the room's dummies answer, exactly as they always have. The Creeps
// stand on the summit's ground through it too, and on the flat floor before.
let worlds = null;
const creeps = createCreeps(stage.scene, {
  groundAt: (x, z) => (worlds ? worlds.groundAt(x, z) : 0),
  obstacles: () => dummies.colliders,
});
const numbers = createDamageNumbers();
const slashes = createSlashes(stage.scene);
const dust = createDust(stage.scene);
const hitboxes = createHitboxView(stage.scene);
const hitstop = createHitstop();
const shake = createShake();
const kick = createKick();
const punch = createPunch();
const shakeAndKick = kick.offset.clone();
const devices = createDevices(stage.renderer.domElement);
const resolver = createResolver({ hitstop, shake, punch, numbers });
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
};
const freefly = createFreeFly(cameras, stage.renderer.domElement);
const follow = createFollowCamera(cameras);
const targetsNow = () => [...dummies.list, ...creeps.targets()];
const lab = createLab({ cameras, freefly, dummies, post, rooms, stage });
// Console handle for checks and scripted views: `mapctrl.freefly.place({ x, y, z }, yaw, pitch)`.
window.mapctrl = { CFG, freefly, stage, cameras, post, creeps, grass, smoke: smokeStir() };
const hud = createHud({ capture: () => post.capture() });
const fpsMeter = createFpsMeter();

const players = CFG.players.map((entry, index) => {
  const color = index === 0 ? PALETTE.reserved.p1 : PALETTE.reserved.p2;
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
      const trail = CFG.vfx.bladeTrail ?? {};
      const bladed = trail.enabled !== false && !(trail.skip ?? []).includes(def.id);
      if (def.hitbox.shape !== 'line' && (!bladed || CFG.vfx.slash.onBlade)) slashes.spawn({
        x: land.x,
        y: state.position.y,
        z: land.z,
        facing: state.facing,
        radius: def.hitbox.radius,
        arc: def.hitbox.arc,
        color,
        strength: def.hit === 'heavy' ? 1.4 : 1,
      });
      // The cut stirs the grass: a gust at the body's feet, as wide as the move reaches, aimed the way the
      // body was facing and as wide as the move's own arc — so the blades in front of the swing move and
      // the ones behind the character are left standing. It is pushed whatever the slash effect is set to
      // — the grass answers the attack, not the effect.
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
    trail: createDashTrail(dust),
    blade: createBladeTrail(stage.scene, rig, color),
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

feel = createFeelMeters({ players, targets: () => [...dummies.list, ...creeps.list], hitstop });
const feelOverlay = createFeelOverlay({ meters: feel, time: timeControl, player: players[0] });
window.mapctrl.feel = feel;
window.mapctrl.time = timeControl;
window.mapctrl.players = players;
window.mapctrl.dummies = dummies;
lab.feel({ time: timeControl, meters: feel, players });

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

function suspend() {
  for (const player of players) player.control.suspended = freefly.active;
}

window.addEventListener('keydown', (event) => {
  if (event.target.closest?.('input, textarea, select')) return;
  if (event.code === 'KeyF' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    freefly.toggle();
    suspend();
    lab.syncFly();
  }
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

// `dt` is the frame's game time (null while held with no step queued), `real` the clock's own.
function runFrame(dt, real) {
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
    const own = player.hero.time.take(dt);
    if (own > 0) {
      player.hero.update(own, player.control, player.aim);
      player.trail.update(own, player.hero.state);
      player.blade.update(own, player.hero.state);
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
  numbers.update(dt, cameras.active());
  slashes.update(dt);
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
}
