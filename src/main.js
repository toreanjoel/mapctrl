// M3 entry: room, follow camera, mouse aim, the Vagrant moveset, dummies and the tuning lab.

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
import { buildVagrant } from './characters/vagrant.js';
import { createHero } from './characters/hero.js';
import { createDamageNumbers } from './vfx/damageNumbers.js';
import { createSlashes } from './vfx/slash.js';
import { createDust } from './vfx/dust.js';
import { createDashTrail } from './vfx/dashTrail.js';
import { smokeStir, stirWalk, stirSlash } from './render/smokeStir.js';
import { createLab } from './ui/lab.js';
import { createHud } from './ui/hud.js';
import { probeModels } from './assets/paths.js';
import { restore } from './core/settings.js';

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
const shakeAndKick = kick.offset.clone();
const devices = createDevices(stage.renderer.domElement);
const resolver = createResolver({ hitstop, shake, numbers });
const clock = createClock();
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
      return [...(worlds ? worlds.obstacles() : dummies.colliders), ...creeps.colliders.filter((c) => c.r > 0)];
    },
    targets: targetsNow,
  };
  const hero = createHero(rig, CFG.vagrant, {
    // The model's clips time the moves once it is in (rig.userData.moveTiming); the panel's frames until then.
    moveset: createVagrantMoves({ timing: () => rig.userData.moveTiming, travel: () => rig.userData.moveTravel }),
    world,
    color,
    onHit: resolver.hit,
    onActive: (def, state) => {
      if (!def.hitbox) return;
      slashes.spawn({
        x: state.position.x,
        y: state.position.y,
        z: state.position.z,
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
        x: state.position.x,
        z: state.position.z,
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
        x: state.position.x,
        z: state.position.z,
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

stage.start(() => {
  const dt = clock.tick(performance.now());
  // The panel's resolution slider lands here: a changed pixel ratio resizes the canvas and every
  // offscreen buffer before the frame is drawn, so the buffer never disagrees with the window.
  stage.syncQuality();
  devices.update();
  hitstop.advance(dt);
  const frozen = hitstop.active;
  cameras.sync();

  for (const player of players) {
    player.control.update(dt);
    player.aim.update(player.hero.state.position, player.hero.state.facing, player.control, targetsNow());
    player.aim.reticle.visible = player.aim.reticle.visible && !freefly.active;
  }

  if (!frozen) {
    for (const player of players) {
      player.hero.update(dt, player.control, player.aim);
      player.trail.update(dt, player.hero.state);
      stirSmoke(player, dt);
    }
  }

  dummies.update(dt);
  if (!frozen) creeps.update(dt, players.map((player) => player.hero.state.position));
  // After they have moved, so the field and the smoke answer where the Creeps are now. The blades lean
  // whether or not the fight is frozen; the smoke is only shoved when the world is running.
  const enemyBodies = creeps.bodies();
  grass.bodies(enemyBodies);
  if (!frozen) stirEnemies(enemyBodies, dt);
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

  const wasFlying = freefly.active;
  const flying = freefly.update(dt);
  shakeAndKick.copy(shake.update(dt)).add(kick.update(dt));
  if (!flying) {
    if (wasFlying) follow.reset();
    follow.update(dt, lead.position, lead.facing, shakeAndKick);
  }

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
  hud.update(lead, players[0].aim.mode, dummies.readout(), hitstop.active, {
    fps,
    calls: post.calls,
  });
});
