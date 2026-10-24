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
import { createResolver } from './combat/resolve.js';
import { createBolts } from './combat/bolts.js';
import { createGun } from './combat/gun.js';
import { muzzlePoint } from './combat/boltPlan.js';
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
import { createGlow } from './vfx/glow.js';
import { createChargeWind } from './vfx/chargeWind.js';
import { smokeStir, stirWalk } from './render/smokeStir.js';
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
const grass = createGrassField(stage.scene);

const dummies = createDummies(stage.scene);
const numbers = createDamageNumbers();
const slashes = createSlashes(stage.scene);
const dust = createDust(stage.scene);
const hitboxes = createHitboxView(stage.scene);
const hitstop = createHitstop();
const shake = createShake();
const kick = createKick();
const shakeAndKick = kick.offset.clone();
// Every bright thing a shot makes — head, tracer, flash, sparks, embers, the charge's wind — in one call.
const glow = createGlow(stage.scene);
const devices = createDevices(stage.renderer.domElement);
const resolver = createResolver({ hitstop, shake, numbers });
// The Vagrant's shots. Built before the players so each one can fire into it, and it takes the same
// resolver the melee used to: a bolt that lands is a hit like any other.
const bolts = createBolts({
  scene: stage.scene,
  color: PALETTE.reserved.p1,
  onHit: resolver.hit,
  targets: () => dummies.list,
  glow,
  onImpact: landed,
});

// A landed shot — bolt or round — jolts the camera toward where it went and shakes it: hard on a body,
// less on a wall, and less the further from the player it landed. The resolver adds its own shake on a
// body hit.
function landed({ kind, x, z, dir, power }) {
  const lead = players[0].hero.state.position;
  const near = 1 / (1 + Math.hypot(x - lead.x, z - lead.z) / 8);
  const hit = Math.max(0, Number(CFG.bolt.hit) || 0) * power * near * (kind === 'body' ? 1 : 0.55);
  shake.add(hit * 0.6);
  kick.add(dir.x * hit * 6, -hit * 2, dir.z * hit * 6);
  grass.gust({ x, z, radius: 1 + power * 1.4, strength: 0.5 + power * 0.8, arc: 360 });
}
const clock = createClock();
const freefly = createFreeFly(cameras, stage.renderer.domElement);
const follow = createFollowCamera(cameras);
// Worlds is built below: it stands the portal in the arch. The hero reads its obstacles through
// this binding, so before it is set the room's dummies answer, exactly as they always have.
let worlds = null;
const targetsNow = () => dummies.list;
const lab = createLab({ cameras, freefly, dummies, post, rooms, stage });
const hud = createHud({ capture: () => post.capture() });
const fpsMeter = createFpsMeter();

const players = CFG.players.map((entry, index) => {
  const color = index === 0 ? PALETTE.reserved.p1 : PALETTE.reserved.p2;
  const rig = buildVagrant(color);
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
      return worlds ? worlds.obstacles() : dummies.colliders;
    },
    targets: targetsNow,
  };
  const hero = createHero(rig, CFG.vagrant, {
    moveset: createVagrantMoves(),
    world,
    color,
    onHit: resolver.hit,
    onActive: (def, state) => {
      // The shot's active frame is where the bolt leaves the hand. Its power is the charge the key was
      // let go at, so a tapped shot is small and dim and a full one is wide and bright.
      if (def.id === 'shot') {
        bolts.fire({
          position: state.position,
          facing: state.facing,
          power: state.power,
          owner: { position: state.position, color },
          move: def,
        });
        const at = muzzlePoint(state.position, state.facing);
        grass.gust({
          x: at.x,
          z: at.z,
          radius: 1.5 + state.power * 1.4,
          strength: 0.55 + state.power * 0.8,
          dir: state.facing,
          arc: 70,
        });
        // The kick: the frame is knocked back from the facing and up a touch, and springs home.
        const back = Math.max(0, Number(CFG.bolt.kick) || 0) * 22 * (0.3 + 0.7 * state.power);
        kick.add(-Math.sin(state.facing) * back, back * 0.3, -Math.cos(state.facing) * back);
        shake.add(0.04 + state.power * 0.12);
      }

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
    },
  });

  return {
    hero,
    aim,
    control,
    rig,
    trail: createDashTrail(dust),
    // The pulse gun on the attack key: its rounds and the interval between them.
    gun: createGun({ glow, color, onHit: resolver.hit, onImpact: landed, targets: () => dummies.list }),
    // How far the gun is raised, 0 to 1, eased so it comes up fast and goes down slow.
    gunUp: 0,
    wind: createChargeWind({ glow, grass, color, key: `p${index + 1}` }),
    // The charge as the camera reads it, eased so the pull-in does not snap back on the release frame.
    pull: 0,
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

// The gun for one player this frame: rounds out, the kick and shake each one gives, the grass it stirs
// at the barrel, and the arm's pose.
function fireGun(player, dt) {
  const state = player.hero.state;
  const gun = player.gun;
  const shots = gun.update(dt, state, { held: state.trigger, owner: player.hero.owner });
  if (shots > 0) {
    const back = Math.max(0, Number(CFG.gun.kick) || 0) * 22 * shots;
    kick.add(-Math.sin(state.facing) * back, back * 0.2, -Math.cos(state.facing) * back);
    shake.add(Math.max(0, Number(CFG.gun.shake) || 0) * shots);
    const at = muzzlePoint(state.position, state.facing, CFG.gun.muzzle);
    grass.gust({ x: at.x, z: at.z, radius: 1.2, strength: 0.35, dir: state.facing, arc: 50 });
  }
  const raised = state.trigger || gun.sinceShot < 0.5 ? 1 : 0;
  player.gunUp += (raised - player.gunUp) * (1 - Math.exp(-dt * (raised ? 22 : 5)));
  player.rig.userData.gunPose?.({ up: player.gunUp });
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
      fireGun(player, dt);
      // The wind a charge makes: the held vortex in the grass, the wind lines and motes, the smoke.
      player.wind.update(dt, player.hero.state);
      stirSmoke(player, dt);
    }
  }

  dummies.update(dt);
  numbers.update(dt, cameras.active());
  slashes.update(dt);
  bolts.update(dt);
  glow.update(dt);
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
  // A charge draws the camera in a little; it eases back out on its own after the release.
  const wanted = lead.charging ? lead.charge * Math.max(0, Number(CFG.bolt.pull) || 0) : 0;
  players[0].pull += (wanted - players[0].pull) * (1 - Math.exp(-dt / (lead.charging ? 0.35 : 0.12)));
  if (!flying) {
    if (wasFlying) follow.reset();
    follow.update(dt, lead.position, lead.facing, shakeAndKick, players[0].pull);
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
  glow.flush();
  post.render(cameras.active(), fps);
  hud.update(lead, players[0].aim.mode, dummies.readout(), hitstop.active, {
    fps,
    calls: post.calls,
  });
});
