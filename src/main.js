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
import { createRooms } from './world/rooms.js';
import { createDummies } from './combat/dummies.js';
import { createResolver } from './combat/resolve.js';
import { createVagrantMoves } from './combat/moveset.js';
import { createHitboxView } from './render/hitboxView.js';
import { createPost } from './render/post.js';
import { toonSync } from './render/toon.js';
import { outlineSync } from './render/outline.js';
import { createCameraRig } from './camera/camera.js';
import { createFollowCamera } from './camera/follow.js';
import { createFreeFly } from './camera/freefly.js';
import { createShake } from './camera/shake.js';
import { buildVagrant } from './characters/vagrant.js';
import { createHero } from './characters/hero.js';
import { createDamageNumbers } from './vfx/damageNumbers.js';
import { createSlashes } from './vfx/slash.js';
import { createDust } from './vfx/dust.js';
import { createDashTrail } from './vfx/dashTrail.js';
import { createLab } from './ui/lab.js';
import { createHud } from './ui/hud.js';
import { probeModels } from './assets/paths.js';
import { restore } from './core/settings.js';

restore();

const stage = createStage(document.getElementById('app'));
const lights = createLights(stage.scene);
const post = createPost({ renderer: stage.renderer, scene: stage.scene, lights });
const cameras = createCameraRig();
stage.onResize((width, height) => cameras.resize(width, height));
stage.onResize((width, height) => post.resize(width, height));

const rooms = createRooms(stage.scene);

const dummies = createDummies(stage.scene);
const numbers = createDamageNumbers();
const slashes = createSlashes(stage.scene);
const dust = createDust(stage.scene);
const hitboxes = createHitboxView(stage.scene);
const hitstop = createHitstop();
const shake = createShake();
const devices = createDevices(stage.renderer.domElement);
const resolver = createResolver({ hitstop, shake, numbers });
const clock = createClock();
const freefly = createFreeFly(cameras, stage.renderer.domElement);
const follow = createFollowCamera(cameras);
const lab = createLab({ cameras, freefly, dummies, post, rooms });
const hud = createHud({ capture: () => post.capture() });
const fpsMeter = createFpsMeter();

const players = CFG.players.map((entry, index) => {
  const color = index === 0 ? PALETTE.reserved.p1 : PALETTE.reserved.p2;
  const rig = buildVagrant(color);
  rig.position.set(entry.spawn.x, 0, entry.spawn.z);
  stage.scene.add(rig);

  const control = createPlayerInput(devices, entry.scheme, index);
  const aim = createAim({ cameras, scene: stage.scene, color });
  const hero = createHero(rig, CFG.vagrant, {
    moveset: createVagrantMoves(),
    world: { obstacles: dummies.colliders, targets: () => dummies.list },
    color,
    onHit: resolver.hit,
    onActive: (def, state) => {
      if (!def.hitbox) return;
      slashes.spawn({
        x: state.position.x,
        z: state.position.z,
        facing: state.facing,
        radius: def.hitbox.radius,
        arc: def.hitbox.arc,
        color,
        strength: def.hit === 'heavy' ? 1.4 : 1,
      });
    },
  });

  return { hero, aim, control, rig, trail: createDashTrail(dust) };
});

probeModels().then((results) => hud.setModels(results));

function suspend() {
  for (const player of players) player.control.suspended = freefly.active;
}

window.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyF' || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, select')) return;
  freefly.toggle();
  suspend();
  lab.syncFly();
});

stage.start(() => {
  const dt = clock.tick(performance.now());
  devices.update();
  hitstop.advance(dt);
  const frozen = hitstop.active;
  cameras.sync();

  for (const player of players) {
    player.control.update(dt);
    player.aim.update(player.hero.state.position, player.hero.state.facing, player.control, dummies.list);
    player.aim.reticle.visible = player.aim.reticle.visible && !freefly.active;
  }

  if (!frozen) {
    for (const player of players) {
      player.hero.update(dt, player.control, player.aim);
      player.trail.update(dt, player.hero.state);
    }
  }

  dummies.update(dt);
  numbers.update(dt, cameras.active());
  slashes.update(dt);
  dust.update(dt);

  const lead = players[0].hero.state;
  if (lead.hitbox) hitboxes.show(lead.position, lead.facing, lead.hitbox, lead.phase === 'active');
  else hitboxes.hide();

  const wasFlying = freefly.active;
  const flying = freefly.update(dt);
  const offset = shake.update(dt);
  if (!flying) {
    if (wasFlying) follow.reset();
    follow.update(dt, lead.position, lead.facing, offset);
  }

  lights.sync();
  toonSync();
  outlineSync();
  // One sample a frame, spent twice: the shaft march's step budget and the HUD's readout.
  const fps = fpsMeter.sample();
  post.render(cameras.active(), fps);
  hud.update(lead, players[0].aim.mode, dummies.readout(), hitstop.active, {
    fps,
    calls: post.calls,
  });
});
