// The Vagrant as the rigged model (assets/vagrant/vagrant.glb, made in Tripo and rigged on the Mixamo
// skeleton), laid over the stand-in once the file has loaded. It answers the same two calls the stand-in
// does — rig.userData.animate() each frame and rig.userData.roll() — so the hero never knows which body it
// is driving. A missing file leaves the stand-in, so the page never waits on it.
//
// The clips come from the file and are played in layers:
//
//   - the legs always walk, run or stand by the body's speed, so a cut thrown on the move does not slide;
//   - a light or the lunge plays on the trunk and arms only, over whatever the legs are doing;
//   - the spin and the roll are whole-body moves and take the legs too.
//
// A move is frame data (CFG.moves.vagrant) and a clip is whatever length Tripo made it, so the clip is
// not played at its own pace. Each attack clip's strike — the moment the sword hand moves fastest — is
// found once at load, and the move's frames are mapped onto the clip around it: the startup plays the
// wind-up just before it, the active frames the strike itself, the recovery the follow-through. However
// fast the frames are tuned, the blade is at full swing on the frames that hit.
//
// The clips' hips carry the root's travel; the game moves the body itself, so the horizontal part of it
// is taken out and only the bob is kept.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { toonifyKit } from '../render/toon.js';
import { addSkinnedOutline } from '../render/outline.js';
import { characterModel, weaponModel } from '../assets/paths.js';

const VAGRANT_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const VAGRANT_FBX_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/FBXLoader.js';

// The clips that come as their own files (Mixamo's, downloaded onto this rig without the skin), in
// assets/vagrant/anims/, each named in the game by its file name: lower case, words joined by '_'.
function clipName(file) {
  return file.replace(/\.fbx$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function loadClipFiles(files) {
  if (!files.length) return Promise.resolve([]);
  return import(VAGRANT_FBX_LOADER).then(({ FBXLoader }) => {
    const loader = new FBXLoader();
    return Promise.all(files.map((file) => loader.loadAsync(`${CFG.assets.root}/vagrant/anims/${encodeURIComponent(file)}`)
      .then((fbx) => {
        const clip = fbx.animations[0];
        if (!clip) return null;
        clip.name = clipName(file);
        // FBX lengths are centimetres; the hips' travel is brought back to the model's own units below.
        clip.userData = { fbx: true };
        return clip;
      })
      .catch(() => {
        console.info(`vagrant · assets/vagrant/anims/${file} not loaded`);
        return null;
      })));
  }).then((clips) => clips.filter(Boolean));
}

// Which clip each move plays when CFG.vagrant.model.clips does not say: Mixamo's clips, known by their file
// names (see clipName); a list is tried in order, and the first name the files have wins.
const VAGRANT_CLIPS = {
  idle: 'standing_idle',
  walk: 'standing_walk_forward',
  run: 'standing_run_forward',
  sprint: 'unarmed_run_forward',
  light1: 'standing_melee_attack_horizontal',
  light2: 'standing_melee_attack_backhand',
  light3: 'standing_melee_attack_downward',
  light4: 'standing_melee_attack_360_low',
  kick: 'standing_melee_attack_kick_ver_1',
  heavy: 'standing_melee_run_jump_attack',
  special: 'standing_melee_attack_360_high',
  roll: 'sprinting_forward_roll',
};
// Moves that are not one strike but a motion from start to end — the spin's whole turn, the roll's tumble —
// play this stretch of their clip — start and end as shares of its length — across the whole move instead of
// being timed round a strike.
const CLIP_SPANS = {
  special: [0.05, 0.9],
  roll: [0, 1],
};
// Moves the whole body plays; every other attack is the trunk and arms only.
const WHOLE_BODY = new Set(['heavy', 'special', 'roll']);
const LEG_BONE = /(Hips|UpLeg|Leg|Foot|Toe)/;

function findClip(clips, wanted) {
  for (const name of [wanted].flat()) {
    if (!name) continue;
    const key = name.toLowerCase();
    const found = clips.find((clip) => clip.name.toLowerCase() === key);
    if (found) return found;
  }
  return null;
}

function clipPart(clip, keepLegs) {
  const tracks = clip.tracks.filter((track) => LEG_BONE.test(track.name.split('.')[0]) === keepLegs);
  return new THREE.AnimationClip(`${clip.name}|${keepLegs ? 'legs' : 'trunk'}`, clip.duration, tracks);
}

// The hips' steady drift taken out of a clip, and nothing else. The file is exported in place already; what
// can be left is a slow creep from the first key to the last, which is removed as a straight line so the
// clip still loops. The sway is kept: flattening it (as this used to) held the hips still while the feet
// stayed on their marks in the clip, so the feet slid on the ground in every idle.
function pinRoot(clip) {
  for (const track of clip.tracks) {
    if (!/Hips\.position$/.test(track.name)) continue;
    const v = track.values;
    const times = track.times;
    const n = times.length;
    if (n < 2) continue;
    const span = Math.max(1e-6, times[n - 1] - times[0]);
    const dx = v[(n - 1) * 3] - v[0];
    const dz = v[(n - 1) * 3 + 2] - v[2];
    for (let i = 0; i < n; i += 1) {
      const t = (times[i] - times[0]) / span;
      v[i * 3] -= dx * t;
      v[i * 3 + 2] -= dz * t;
    }
  }
}

// How fast the ground goes by under a walking clip, in the model's own units a second. A planted foot
// travels back under the body by the length of its step while it is down, so the ground speed is that step
// over the time the foot spends down: the foot's reach front to back, over the share of the cycle it is
// planted (it is planted while it is within 15% of its lift of the lowest it gets). The walk and the run
// are played at the body's speed over this, so a planted foot stays planted.
function groundSpeed(root, foot, clip) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  const samples = [];
  const at = new THREE.Vector3();
  const steps = 120;
  for (let i = 0; i < steps; i += 1) {
    mixer.setTime((i / steps) * clip.duration);
    root.updateMatrixWorld(true);
    root.worldToLocal(foot.getWorldPosition(at));
    samples.push(at.clone());
  }
  action.stop();
  mixer.uncacheRoot(root);
  const low = Math.min(...samples.map((p) => p.y));
  const high = Math.max(...samples.map((p) => p.y));
  const planted = samples.filter((p) => p.y <= low + (high - low) * 0.15);
  const share = Math.max(0.2, planted.length / samples.length);
  // The reach is measured along whichever ground axis the clip walks on.
  const reach = Math.max(
    Math.max(...samples.map((p) => p.x)) - Math.min(...samples.map((p) => p.x)),
    Math.max(...samples.map((p) => p.z)) - Math.min(...samples.map((p) => p.z)),
  );
  return reach / (share * clip.duration);
}

// The sword hand's own frame, from its finger bones at rest: the grip runs across the palm from the little
// finger to the index (the blade comes out of the thumb side of the fist), the edge leads the way the
// fingers point, and the grip's middle sits in the palm a little in from the knuckles. Returned in the hand
// bone's own space: a position and a turn that put +y along the blade and +z along the edge.
function gripFrame(hand) {
  const child = (pattern) => hand.children.find((bone) => pattern.test(bone.name));
  const index = child(/Index1$/);
  const pinky = child(/Pinky1$/);
  const middle = child(/Middle1$/);
  const thumb = child(/Thumb1$/);
  if (!index || !pinky || !middle) return null;
  const along = index.position.clone().sub(pinky.position).normalize();
  const fingers = middle.position.clone().normalize();
  const edge = fingers.clone().addScaledVector(along, -fingers.dot(along)).normalize();
  const side = new THREE.Vector3().crossVectors(along, edge);
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, along, edge));
  const knuckles = index.position.clone().add(pinky.position).multiplyScalar(0.5);
  const reach = middle.position.length();
  // Toward the palm: the thumb's side of the hand, off the plane of the knuckles.
  let palm = new THREE.Vector3();
  if (thumb) {
    palm = thumb.position.clone();
    palm.addScaledVector(along, -palm.dot(along)).addScaledVector(edge, -palm.dot(edge));
    if (palm.lengthSq() > 1e-12) palm.normalize();
  }
  const position = knuckles.clone().multiplyScalar(0.85).addScaledVector(edge, reach * 0.35).addScaledVector(palm, reach * 0.35);
  return { position, turn, along };
}

// When the sword hand moves fastest in a clip: sampled once, on the model itself, before it is shown.
function strikeTime(root, hand, clip) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  const at = new THREE.Vector3();
  const was = new THREE.Vector3();
  const step = 1 / 30;
  let best = clip.duration * 0.5;
  let fastest = -1;
  for (let t = 0; t <= clip.duration; t += step) {
    mixer.setTime(t);
    root.updateMatrixWorld(true);
    hand.getWorldPosition(at);
    if (t > 0.1) {
      const speed = at.distanceTo(was);
      if (speed > fastest) {
        fastest = speed;
        best = t;
      }
    }
    was.copy(at);
  }
  action.stop();
  mixer.uncacheRoot(root);
  return best;
}

// Lays the blade model (assets/vagrant/vagrant_blade.glb) in the fist: `length` metres long along +y,
// the middle of its grip at the origin (`grip` is that point's share of the length in from the pommel), and
// its edge along +z. The file lies along its longest side with the pommel at the low end; `flip` turns it end
// for end if a file has it the other way, and `roll` turns the edge about the blade's own line.
function fitBlade(model) {
  const cfg = CFG.vagrant.blade ?? {};
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
  // The blade's width is the larger of the other two sides; its flat faces the third.
  const others = ['x', 'y', 'z'].filter((k) => k !== axis);
  const wide = size[others[0]] >= size[others[1]] ? others[0] : others[1];
  const flip = Boolean(cfg.flip);
  const share = Number(cfg.grip ?? 0.1);
  const gripAt = centre.clone();
  gripAt[axis] = flip ? box.max[axis] - size[axis] * share : box.min[axis] + size[axis] * share;
  model.position.sub(gripAt);
  const unit = (k, sign) => new THREE.Vector3(k === 'x' ? sign : 0, k === 'y' ? sign : 0, k === 'z' ? sign : 0);
  const tip = unit(axis, flip ? -1 : 1);
  const edge = unit(wide, Number(cfg.edge ?? -1));
  const side = new THREE.Vector3().crossVectors(tip, edge);
  // The file's (side, tip, edge) onto (x, y, z).
  const inner = new THREE.Group();
  inner.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, tip, edge)).invert();
  inner.add(model);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.scale.setScalar(Number(cfg.length ?? 0.95) / Math.max(1e-4, size[axis]));
  outer.rotation.y = Number(cfg.roll ?? 0);
  return outer;
}

export function attachVagrantModel(rig, { standIn, hand, ring }) {
  import(VAGRANT_LOADER)
    .then(({ GLTFLoader }) => {
      const loader = new GLTFLoader();
      // The blade is optional: a missing file keeps the stand-in blade in the fist.
      loader.loadAsync(weaponModel('vagrant', 'vagrant_blade'))
        .then((gltf) => {
          toonifyKit(gltf.scene);
          gltf.scene.traverse((node) => {
            if (node.isMesh) node.castShadow = true;
          });
          for (const child of [...hand.children]) child.visible = false;
          hand.add(fitBlade(gltf.scene));
        })
        .catch(() => {});
      return Promise.all([
        loader.loadAsync(characterModel('vagrant')),
        loadClipFiles(CFG.vagrant.model?.clipFiles ?? []),
      ]);
    })
    .then(([gltf, extra]) => {
      gltf.animations.push(...extra);
      mount(rig, gltf, { standIn, hand, ring });
    })
    .catch((error) => console.info('vagrant · assets/vagrant/vagrant.glb not loaded, keeping the stand-in', error));
}

function mount(rig, gltf, { standIn, hand, ring }) {
  const cfg = CFG.vagrant.model ?? {};
  const root = gltf.scene;
  toonifyKit(root);
  const skinned = [];
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    // A skinned body's bounds are its bind pose; a swing reaches out of them, so it is never culled.
    node.frustumCulled = false;
    if (node.isSkinnedMesh) skinned.push(node);
  });
  // Outlined after the walk: the outline is a mesh added under the body, which the walk would otherwise
  // visit and outline again, without end.
  for (const node of skinned) addSkinnedOutline(node);

  const box = new THREE.Box3().setFromObject(root);
  const height = Math.max(1e-3, box.max.y - box.min.y);
  const scale = Number(CFG.vagrant.height ?? 1.8) / height;
  const holder = new THREE.Group();
  holder.name = 'vagrant-model';
  // The file faces +z, as the game's facing 0 does (checked by walking toward the portal and looking from
  // behind: the back is what shows). `yaw` turns it if a later file faces another way.
  holder.rotation.y = Number(cfg.yaw ?? 0);
  holder.scale.setScalar(scale);
  holder.position.y = -box.min.y * scale;
  holder.add(root);

  let handBone = null;
  root.traverse((node) => {
    if (!handBone && node.isBone && /RightHand$/.test(node.name)) handBone = node;
  });

  // The clips by move, their roots pinned, and each attack's strike found while the model is still
  // unseen. A clip from an FBX carries the hips' height in centimetres: it is scaled onto the model's own
  // hips, whose rest height is the measure.
  let hips = null;
  root.traverse((node) => {
    if (!hips && node.isBone && /Hips$/.test(node.name)) hips = node;
  });
  for (const clip of gltf.animations) {
    if (!clip.userData?.fbx || !hips) continue;
    const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
    if (!track || Math.abs(track.values[1]) < 1e-6) continue;
    const ratio = hips.position.y / track.values[1];
    for (let i = 0; i < track.values.length; i += 1) track.values[i] *= ratio;
  }
  // Each clip's forward travel, kept before the roots are pinned: the hips' z (the model faces +z) at each
  // key, so a move can carry the body as far as its clip does.
  const hipsTravel = new Map();
  for (const clip of gltf.animations) {
    const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
    if (!track) continue;
    hipsTravel.set(clip, { times: Array.from(track.times), z: Array.from(track.values).filter((_, i) => i % 3 === 2) });
  }
  const travelAt = (clip, t) => {
    const h = hipsTravel.get(clip);
    if (!h) return 0;
    const { times, z } = h;
    if (t <= times[0]) return z[0];
    for (let i = 1; i < times.length; i += 1) {
      if (t <= times[i]) {
        const u = (t - times[i - 1]) / Math.max(1e-6, times[i] - times[i - 1]);
        return z[i - 1] + (z[i] - z[i - 1]) * u;
      }
    }
    return z[z.length - 1];
  };
  for (const clip of gltf.animations) pinRoot(clip);
  const names = { ...VAGRANT_CLIPS, ...(cfg.clips ?? {}) };
  const mixer = new THREE.AnimationMixer(root);
  const actionOf = (clip) => {
    const action = mixer.clipAction(clip);
    action.enabled = true;
    action.setEffectiveWeight(0);
    action.play();
    return action;
  };

  // The legs and the trunk of each walking clip, as two actions kept in step, and the ground speed each
  // walking clip was made at, in metres a second.
  let foot = null;
  root.traverse((node) => {
    if (!foot && node.isBone && /LeftFoot$/.test(node.name)) foot = node;
  });
  const loco = {};
  for (const id of ['idle', 'walk', 'run', 'sprint']) {
    const clip = findClip(gltf.animations, names[id]);
    if (!clip) continue;
    const pace = foot && id !== 'idle' ? groundSpeed(root, foot, clip) * scale : 0;
    loco[id] = { legs: actionOf(clipPart(clip, true)), trunk: actionOf(clipPart(clip, false)), duration: clip.duration, pace };
  }
  console.info(`vagrant · walk ${loco.walk?.pace.toFixed(2)}, run ${loco.run?.pace.toFixed(2)}, sprint ${loco.sprint?.pace.toFixed(2)} m/s as made`);
  // The body walks and runs at those speeds (hero.js reads them), so the clips play at their own pace.
  // Ordinary movement is the run (the walk is only passed through on the way up to it and down from it),
  // and the sprint key is the sprint clip at its own pace.
  // Both are times the run rate (CFG.vagrant.model.runRate), read live, as the clips' playback is.
  const runRate = () => Math.max(0.1, Number(CFG.vagrant.model?.runRate ?? 1));
  rig.userData.paces = {
    get walk() {
      return (loco.run?.pace || loco.walk?.pace || 0) * runRate() || undefined;
    },
    get run() {
      return (loco.sprint?.pace || loco.run?.pace || 0) * runRate() || undefined;
    },
  };

  // Each move plays a stretch of its clip at the clip's own speed: from `windup` seconds before the strike
  // (the moment the sword hand moves fastest) to `follow` seconds after it, or a fixed stretch for a move
  // that is one motion from start to end (the spin's turn, the roll). The move's frames are set from that
  // stretch (rig.userData.moveTiming, read by combat/moveset.js): the startup is the wind-up, the active
  // frames sit on the strike, the recovery is the follow-through.
  const fps = Number(CFG.combat.fps) || 60;
  const moves = {};
  const timing = {};
  const travel = {};
  rig.userData.moveTravel = travel;
  for (const id of ['light1', 'light2', 'light3', 'light4', 'kick', 'heavy', 'special', 'roll']) {
    const clip = findClip(gltf.animations, names[id]);
    if (!clip) continue;
    const whole = WHOLE_BODY.has(id);
    const span = cfg.spans?.[id] ?? CLIP_SPANS[id] ?? null;
    const d = clip.duration;
    let start;
    let end;
    let strike;
    if (span) {
      start = d * span[0];
      end = d * span[1];
      strike = start + (end - start) * (id === 'roll' ? 0 : 0.25);
    } else {
      strike = handBone ? strikeTime(root, handBone, clip) : d * 0.5;
      start = Math.max(0, strike - Number(cfg.windup ?? 0.35));
      end = Math.min(d, strike + Number(cfg.follow ?? 0.5));
    }
    const length = Math.max(0.1, end - start);
    if (id === 'roll') {
      timing[id] = { startup: 0, active: length * fps, recovery: 0 };
    } else if (span) {
      timing[id] = { startup: (strike - start) * fps, active: length * 0.6 * fps, recovery: Math.max(0, length * 0.4 - (strike - start)) * fps };
    } else {
      const active = Math.min(0.12, length * 0.3);
      timing[id] = { startup: Math.max(0, strike - start - active / 2) * fps, active: active * fps, recovery: Math.max(0, end - strike - active / 2) * fps };
    }
    const action = actionOf(whole ? clip : clipPart(clip, false));
    action.timeScale = 0;
    moves[id] = { clip, action, whole, start, end };
    // The clip's own travel over the stretch it plays, in metres, and its shape: kept when it is more than a
    // step, so the leap goes as far as it looks and no faster.
    const from = travelAt(clip, start);
    const total = travelAt(clip, end) - from;
    if (Math.abs(total * scale) > 0.3) {
      travel[id] = {
        distance: total * scale,
        curve: (u) => (travelAt(clip, start + (end - start) * Math.min(1, Math.max(0, u))) - from) / total,
      };
    }
  }
  // The frames as the panel's rates have them now: an attack's or the roll's frames are its clip's own,
  // divided by its rate, so a faster rate is a shorter move and a quicker clip together.
  Object.defineProperty(rig.userData, 'moveTiming', {
    configurable: true,
    get() {
      const m = CFG.vagrant.model ?? {};
      const out = {};
      for (const [id, t] of Object.entries(timing)) {
        const rate = Math.max(0.1, Number(id === 'roll' ? m.rollRate ?? 1 : m.attackRate ?? 1));
        out[id] = { startup: t.startup / rate, active: t.active / rate, recovery: t.recovery / rate };
      }
      return out;
    },
  });

  // The fist takes the blade: the stand-in's hand group moves onto the bone, set in the grip frame the
  // fingers give (gripFrame) and counter-scaled so the blade keeps its size in metres. The fingers are curled
  // round it every frame, after the clips have posed them.
  const curl = [];
  if (handBone) {
    holder.updateMatrixWorld(true);
    const frame = gripFrame(handBone);
    // The bone's world scale is the holder's and the armature's together; the blade is sized in metres.
    const boneScale = handBone.getWorldScale(new THREE.Vector3()).x;
    hand.removeFromParent();
    if (frame) {
      hand.position.copy(frame.position);
      hand.quaternion.copy(frame.turn);
    }
    hand.scale.setScalar(1 / Math.max(1e-6, boneScale));
    handBone.add(hand);
    if (frame) {
      // Each finger joint turns about the grip's own line, expressed in that joint's frame at rest.
      const along = frame.along.clone().applyQuaternion(handBone.getWorldQuaternion(new THREE.Quaternion()));
      handBone.traverse((bone) => {
        const which = bone.isBone && /(Index|Middle|Ring|Pinky)([123])$/.exec(bone.name);
        if (!which) return;
        const axis = along.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
        curl.push({ bone, axis, joint: Number(which[2]), rest: bone.quaternion.clone() });
      });
    }
  }
  // Which bones the clips move: the others are put back to rest before the curl is laid on them, so the
  // curl does not pile up frame after frame.
  const animated = new Set();
  for (const clip of gltf.animations) for (const track of clip.tracks) animated.add(track.name.split('.')[0]);
  const curlTurn = new THREE.Quaternion();
  const curlFingers = () => {
    const amount = Number(cfg.curl ?? 1.25);
    for (const c of curl) {
      if (!animated.has(c.bone.name)) c.bone.quaternion.copy(c.rest);
      const share = c.joint === 1 ? 0.75 : c.joint === 2 ? 1 : 0.7;
      c.bone.quaternion.multiply(curlTurn.setFromAxisAngle(c.axis, amount * share));
    }
  };

  // The feet on the ground. A clip's hips sit at whatever height its own skeleton had, which is not quite
  // this model's, so the body can float or sink by a hand's breadth. At rest the lowest toe is measured in
  // the rig's space; every frame after the clips have posed the body the model is lifted or lowered so the
  // lowest toe is back at that height — except during a whole-body move (the lunge's leap, the spin, the
  // roll), which keeps the height its clip gives on top of the lift it started from.
  const toes = [];
  root.traverse((node) => {
    if (node.isBone && /(Left|Right)ToeBase$/.test(node.name)) toes.push(node);
  });
  const baseY = holder.position.y;
  holder.updateMatrixWorld(true);
  const toeAt = new THREE.Vector3();
  const lowestToe = () => Math.min(...toes.map((toe) => {
    toe.getWorldPosition(toeAt);
    return holder.parent ? holder.parent.worldToLocal(toeAt).y : toeAt.y;
  }));
  const restToe = toes.length ? lowestToe() : 0;
  let lift = 0;
  const groundFeet = (dt, free) => {
    holder.position.y = baseY + lift;
    // A whole-body move holds the lift it started with, so its leap or tumble rises from the ground.
    if (!toes.length || free) return;
    root.updateMatrixWorld(true);
    const target = THREE.MathUtils.clamp(restToe - lowestToe() + lift, -0.6, 0.6);
    lift += (target - lift) * (1 - Math.exp(-dt * 30));
    holder.position.y = baseY + lift;
  };

  for (const part of standIn) part.visible = false;
  rig.add(holder);
  // The tumble is in the roll clip; the hero stops turning the whole rig over when this is set.
  rig.userData.ownsRoll = Boolean(moves.roll);

  let current = null;
  let last = null;
  let weight = 0;
  let lastTime = 0;

  rig.userData.roll = (share) => {
    ring.visible = share <= 0;
  };

  // The thighs, drawn in toward each other while the body moves: each turns about the body's own forward
  // line, in its parent's frame, after the clips have posed it.
  const thighs = [];
  root.traverse((node) => {
    const side = node.isBone && /(Left|Right)UpLeg$/.exec(node.name);
    if (side) thighs.push({ bone: node, sign: side[1] === 'Left' ? -1 : 1 });
  });
  const forward = new THREE.Vector3();
  const parentTurn = new THREE.Quaternion();
  const inTurn = new THREE.Quaternion();
  const narrowStride = (amount) => {
    if (Math.abs(amount) < 1e-4) return;
    holder.getWorldQuaternion(parentTurn);
    forward.set(0, 0, 1).applyQuaternion(parentTurn);
    for (const t of thighs) {
      t.bone.parent.getWorldQuaternion(parentTurn);
      const local = forward.clone().applyQuaternion(parentTurn.clone().invert());
      t.bone.quaternion.premultiply(inTurn.setFromAxisAngle(local, t.sign * amount));
    }
  };

  // A footstep: a toe coming down to the ground from a lift, once per landing, tells the room
  // (rig.userData.onStep, set by main.js) where it landed — the grass answers it.
  const stepWorld = new THREE.Vector3();
  const footUp = toes.map(() => true);
  const stepAt = (moving) => {
    toes.forEach((toe, i) => {
      toe.getWorldPosition(stepWorld);
      const y = holder.parent ? holder.parent.worldToLocal(stepWorld.clone()).y : stepWorld.y;
      const down = y < restToe + 0.04;
      if (down && footUp[i] && moving) rig.userData.onStep?.(stepWorld.clone());
      footUp[i] = y > restToe + 0.09 ? true : down ? false : footUp[i];
    });
  };

  rig.userData.animate = ({ dt, speed, move }) => {
    // The walk: idle, walk, run and sprint by speed. The clips' own ground speeds, measured at load, times
    // the run rate the clips are played at: the body moves at these, so a planted foot stays planted.
    const rate = runRate();
    const walkPace = (loco.walk?.pace || 1.6) * rate;
    const runPace = (loco.run?.pace || 4.2) * rate;
    const moving = THREE.MathUtils.smoothstep(speed, 0.15, 0.9);
    // The run takes over from the walk between the two clips' own speeds, so neither is played much faster
    // than it was made: a planted foot stays planted at any pace the body moves.
    const running = THREE.MathUtils.smoothstep(speed, walkPace * 1.05, Math.max(walkPace * 1.2, runPace * 0.95));
    const sprintPace = (loco.sprint?.pace || 0) * rate || runPace * 1.4;
    const sprinting = loco.sprint ? THREE.MathUtils.smoothstep(speed, runPace * 1.05, Math.max(runPace * 1.1, sprintPace * 0.95)) : 0;
    const shares = { idle: 1 - moving, walk: moving * (1 - running), run: moving * running * (1 - sprinting), sprint: moving * running * sprinting };

    // The move: its clip at the time its frames map to, faded in fast and out a little slower.
    const entry = move ? moves[move.id] : null;
    if (entry !== current) {
      if (entry) {
        // A cut that follows a cut snaps straight to its own clip rather than blending the two swings.
        if (current) current.action.setEffectiveWeight(0);
        last = null;
      } else {
        last = current;
      }
      current = entry;
    }
    if (current) {
      // Its own speed: the move lasts exactly as long as the stretch of clip it plays.
      lastTime = Math.min(current.clip.duration, current.start + (current.end - current.start) * (move.progress ?? 0));
      current.action.time = lastTime;
      weight += (1 - weight) * (1 - Math.exp(-dt * 40));
    } else {
      weight += (0 - weight) * (1 - Math.exp(-dt * 12));
      if (weight < 0.01) last = null;
    }
    const showing = current ?? last;
    for (const entryOf of Object.values(moves)) {
      if (entryOf !== showing) entryOf.action.setEffectiveWeight(0);
    }
    if (showing) {
      showing.action.time = current ? lastTime : showing.action.time;
      showing.action.setEffectiveWeight(weight);
    }
    const whole = showing?.whole ? weight : 0;
    const trunkTaken = showing ? weight : 0;
    for (const [id, pair] of Object.entries(loco)) {
      pair.legs.setEffectiveWeight(shares[id] * (1 - whole));
      pair.trunk.setEffectiveWeight(shares[id] * (1 - trunkTaken));
    }

    // The walking clips run at the run rate, as the body's speeds do.
    for (const pair of Object.values(loco)) {
      pair.legs.timeScale = runRate();
      pair.trunk.timeScale = runRate();
    }
    mixer.update(dt);
    narrowStride(Number(cfg.legsIn ?? 0) * moving * (1 - whole));
    groundFeet(dt, Boolean(showing?.whole && weight > 0.5));
    root.updateMatrixWorld(true);
    stepAt(moving > 0.5 || Boolean(showing?.whole));
    curlFingers();
  };
}
