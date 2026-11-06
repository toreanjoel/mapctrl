// The Vagrant as the rigged model (assets/vagrant/vagrant.glb, made in Tripo and rigged on the Mixamo
// skeleton), laid over the stand-in once the file has loaded. It answers the same two calls the stand-in
// does — rig.userData.animate() each frame and rig.userData.roll() — so the hero never knows which body it
// is driving. A missing file leaves the stand-in, so the page never waits on it.
//
// The clips come from the file and are played in layers:
//
//   - the legs always walk, run or stand by the body's speed, so a cut thrown on the move does not slide;
//   - a cut plays on the trunk and arms over running legs, and takes its own legs and hips
//     when the body is standing, so a cut from a stand has its stance and the hips' turn;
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
import {
  characterModel, weaponModel, HERO_CLIP_ROLES, clipNameFromFile, heroClipSlots, resolveClipSlots, setClipReport,
} from '../assets/paths.js';
import { EASE } from '../core/math.js';

const VAGRANT_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const VAGRANT_FBX_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/FBXLoader.js';

// The clips that come as their own files (Mixamo's, downloaded onto this rig without the skin), in
// assets/vagrant/anims/. Which file each role plays is a clip slot (CFG.vagrant.model.clipSlots, read
// through assets/paths.js): one load per file, however many roles point at it.
function loadClipFiles(slots) {
  const files = [...new Set(HERO_CLIP_ROLES.map((role) => slots?.[role]).filter(Boolean))];
  if (!files.length) return Promise.resolve([]);
  return import(VAGRANT_FBX_LOADER).then(({ FBXLoader }) => {
    const loader = new FBXLoader();
    return Promise.all(files.map((file) => loader.loadAsync(`${CFG.assets.root}/vagrant/anims/${encodeURIComponent(file)}`)
      .then((fbx) => {
        const clip = fbx.animations[0];
        if (!clip) return null;
        clip.name = clipNameFromFile(file);
        // FBX lengths are centimetres; the hips' travel is brought back to the model's own units below.
        clip.userData = { fbx: true };
        return clip;
      })
      .catch(() => {
        console.info(`vagrant · assets/vagrant/anims/${file} not loaded — its role keeps the clip it has`);
        return null;
      })));
  }).then((clips) => clips.filter(Boolean));
}

// Moves that are not one strike but a motion from start to end — the spin's whole turn, the roll's tumble —
// play this stretch of their clip — start and end as shares of its length — across the whole move instead of
// being timed round a strike.
const CLIP_SPANS = {
  special: [0.05, 0.9],
  roll: [0, 1],
};
// Moves the whole body plays always; every other attack takes the legs only when standing (`plant`).
const WHOLE_BODY = new Set(['special', 'roll']);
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

// How fast the planted foot goes back under the body, in the model's units a second: at each sample the
// lower of the two feet is the planted one, and its median speed is the ground's. No threshold on what
// counts as planted, so a widened stride (`pose`, laid on after the clip) is measured as fairly as the clip.
function stanceSpeed(root, feet, clip, pose) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  const steps = 120;
  const dt = clip.duration / steps;
  const at = new THREE.Vector3();
  const track = feet.map(() => []);
  for (let i = 0; i <= steps; i += 1) {
    mixer.setTime(i * dt);
    pose?.();
    root.updateMatrixWorld(true);
    feet.forEach((foot, f) => track[f].push(root.worldToLocal(foot.getWorldPosition(at)).clone()));
  }
  action.stop();
  mixer.uncacheRoot(root);
  const speeds = [];
  for (let i = 0; i < steps; i += 1) {
    const f = track[0][i].y <= track[track.length - 1][i].y ? 0 : track.length - 1;
    const a = track[f][i];
    const b = track[f][i + 1];
    speeds.push(Math.hypot(b.x - a.x, b.z - a.z) / dt);
  }
  speeds.sort((x, y) => x - y);
  return speeds[Math.floor(speeds.length / 2)] || 0;
}

// Each leg bone's mean turn over a walking clip: the pose the stride swings about.
function meanLegPose(root, bones, clip) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  const sums = bones.map(() => new THREE.Vector4());
  const first = [];
  const steps = 60;
  for (let i = 0; i < steps; i += 1) {
    mixer.setTime((i / steps) * clip.duration);
    bones.forEach(({ bone }, b) => {
      const q = bone.quaternion;
      if (!first[b]) first[b] = q.clone();
      const sign = first[b].dot(q) < 0 ? -1 : 1;
      sums[b].x += q.x * sign;
      sums[b].y += q.y * sign;
      sums[b].z += q.z * sign;
      sums[b].w += q.w * sign;
    });
  }
  action.stop();
  mixer.uncacheRoot(root);
  return sums.map((s) => new THREE.Quaternion(s.x, s.y, s.z, s.w).normalize());
}

// The stride widened: each leg bone's turn away from `means` (one per bone) multiplied by its gain — the
// thighs by `swing`, the knees by `knee` — so the feet reach further front and back than the clip's own.
const swingDelta = new THREE.Quaternion();
const swingAxis = new THREE.Vector3();
function widenSwing(bones, means, swing, knee) {
  bones.forEach(({ bone, isKnee }, b) => {
    const gain = isKnee ? knee : swing;
    if (Math.abs(gain - 1) < 1e-3) return;
    swingDelta.copy(means[b]).invert().multiply(bone.quaternion);
    if (swingDelta.w < 0) swingDelta.set(-swingDelta.x, -swingDelta.y, -swingDelta.z, -swingDelta.w);
    const half = Math.acos(Math.min(1, swingDelta.w));
    const s = Math.sin(half);
    if (s < 1e-5) return;
    swingAxis.set(swingDelta.x / s, swingDelta.y / s, swingDelta.z / s);
    bone.quaternion.copy(means[b]).multiply(swingDelta.setFromAxisAngle(swingAxis, 2 * half * gain));
  });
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
// `within` ([start, end] shares of the clip) looks only there, so one combo clip can be cut into several
// moves, each round its own strike.
function strikeTime(root, hand, clip, within = [0, 1]) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  const at = new THREE.Vector3();
  const was = new THREE.Vector3();
  const step = 1 / 30;
  const from = clip.duration * Number(within[0] ?? 0);
  const to = clip.duration * Number(within[1] ?? 1);
  let best = (from + to) * 0.5;
  let fastest = -1;
  for (let t = Math.max(0, from - step); t <= to; t += step) {
    mixer.setTime(t);
    root.updateMatrixWorld(true);
    hand.getWorldPosition(at);
    if (t > Math.max(0.1, from)) {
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

// The clip's own seconds a move's phases are laid over: `start` (where the startup begins), `a` and `b`
// (the stretch the active frames play), `end` (where the follow-through ends) and `settle` (as far as the
// recovery plays: `cut` of the way from b to end). A cut is centred on its strike; a move with `marks`
// (the spin, the roll) is one motion over the `range` of its clip.
function retimeMarks(entry, anim = {}) {
  const d = entry.clip.duration;
  if (entry.strike === null || anim.marks) {
    const range = anim.range ?? CLIP_SPANS[entry.id] ?? [0, 1];
    const marks = anim.marks ?? [0.25, 0.75];
    const start = d * range[0];
    const end = d * range[1];
    const a = start + (end - start) * marks[0];
    const b = start + (end - start) * marks[1];
    return { start, a, b, end, settle: b + (end - b) * Number(anim.cut ?? 1) };
  }
  const span = Math.max(0.01, Number(anim.span ?? 0.1));
  const a = Math.max(0, entry.strike - span / 2);
  const b = Math.min(d, entry.strike + span / 2);
  // Kept inside the move's own stretch of a shared combo clip.
  const within = anim.within ?? [0, 1];
  const start = Math.max(d * within[0], entry.strike - Number(anim.windup ?? 0.35));
  const end = Math.min(d * within[1], entry.strike + Number(anim.follow ?? 0.5));
  return { start, a, b, end, settle: b + (end - b) * Number(anim.cut ?? 1) };
}

// A share through a phase sampled every `step` ticks of its `length`: 1 is smooth, 2 holds each pose for
// two ticks ("on twos"). `lead` samples the end of each step rather than its start, so a stepped strike
// shows the blade through on its first tick.
function steppedShare(u, length, step, lead = false) {
  const s = Number(step ?? 1);
  if (!(s > 1) || !(length > 0)) return u;
  const n = Math.max(1, Math.round(length / s));
  return lead ? Math.min(n, Math.floor(u * n + 1e-6) + 1) / n : Math.floor(u * n + 1e-6) / n;
}

// The clip time a move shows at `frame` of its frame data: the retime segments.
//   startup   start → a, eased `startEase`, reaching a with `hold` of the startup to spare and holding
//             the anticipation pose there
//   active    a → b, `leadActive` ticks ahead and stepped (led) every `stepActive` ticks: the strike
//             compressed into the active frames
//   recovery  b → settle, eased `recoveryEase` (fast out of the strike, easing into the settle)
function retimeClip(marks, frames, anim, frame) {
  const { startup, active, recovery } = frames;
  const curve = (name) => EASE[name] ?? EASE.linear;
  if (frame < startup) {
    const u = steppedShare(frame / startup, startup, anim.stepStartup);
    const hold = Math.min(0.9, Math.max(0, Number(anim.hold ?? 0)));
    const v = curve(anim.startEase)(Math.min(1, u / (1 - hold)));
    return marks.start + (marks.a - marks.start) * v;
  }
  if (frame < startup + active) {
    // `leadActive` ticks ahead, so a smooth strike already has the blade part-way through on the contact
    // tick (the pose hitstop holds) rather than still at the top of the swing.
    const lead = Number(anim.leadActive ?? 0);
    const u = Math.min(1, steppedShare((frame - startup + lead) / Math.max(active, 1e-6), active, anim.stepActive, true));
    return marks.a + (marks.b - marks.a) * u;
  }
  const u = recovery > 0 ? Math.min(1, (frame - startup - active) / recovery) : 1;
  const v = curve(anim.recoveryEase)(steppedShare(u, recovery, anim.stepRecovery));
  return marks.b + (marks.settle - marks.b) * v;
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
        loadClipFiles(heroClipSlots()),
      ]);
    })
    .then(([gltf, extra]) => {
      gltf.animations.push(...extra);
      mountVagrantModel(rig, gltf, { standIn, hand, ring });
    })
    .catch((error) => console.info('vagrant · assets/vagrant/vagrant.glb not loaded, keeping the stand-in', error));
}

// Puts an already-loaded body and its clips onto the rig: exported so a check can mount it in node, with the
// same code the page runs, rather than a second copy of the clip maths.
export function mountVagrantModel(rig, gltf, { standIn = [], hand = null, ring = null } = {}) {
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
  for (const node of skinned) addSkinnedOutline(node, 'hero');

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
  for (const clip of gltf.animations) pinRoot(clip);
  // The clip slots, resolved against the clips the files and the model actually carry: each role plays its
  // own slot's clip, and a role whose file is not there keeps the clip it plays today (assets/paths.js). The
  // resolution is reported out, so the panel and the HUD can say which slot loaded and which fell back.
  const slots = resolveClipSlots(heroClipSlots(), gltf.animations.map((clip) => clip.name));
  const names = slots.names;
  rig.userData.clipSlots = slots.report;
  setClipReport(slots.report);
  console.info(`vagrant · clips ${slots.report.filter((slot) => slot.clip && !slot.fellBack).length}/${slots.report.length} slots`
    + `${slots.report.some((slot) => slot.fellBack) ? ` · fell back: ${slots.report.filter((slot) => slot.fellBack).map((slot) => slot.role).join(', ')}` : ''}`
    + `${slots.report.some((slot) => slot.missing) ? ` · missing: ${slots.report.filter((slot) => slot.missing).map((slot) => slot.role).join(', ')}` : ''}`);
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
  // The stride is widened past the clip's (cfg.swing on the thighs, cfg.kneeSwing on the knees). A planted
  // foot then goes back under the body faster, so each clip's pace is its measured pace times how much
  // faster its planted foot goes with the stride widened (stanceSpeed, both ways), measured again whenever
  // the swing changes. The body moves at that pace, so a longer stride is also a faster run.
  const legBones = [];
  const feet = [];
  root.traverse((node) => {
    if (node.isBone && /(Left|Right)(Up)?Leg$/.test(node.name)) legBones.push({ bone: node, isKnee: !/UpLeg$/.test(node.name) });
    if (node.isBone && /(Left|Right)Foot$/.test(node.name)) feet.push(node);
  });
  const swingOf = () => Math.max(0.5, Number(cfg.swing ?? 1));
  const kneeOf = () => Math.max(0.5, Number(cfg.kneeSwing ?? 1));
  const swingMean = legBones.map(() => new THREE.Quaternion());
  const loco = {};
  for (const id of ['idle', 'walk', 'run', 'sprint']) {
    const clip = findClip(gltf.animations, names[id]);
    if (!clip) continue;
    const means = legBones.length ? meanLegPose(root, legBones, clip) : [];
    const made = foot && id !== 'idle' ? groundSpeed(root, foot, clip) * scale : 0;
    const measurable = made > 0 && feet.length === 2 && legBones.length;
    const own = measurable ? stanceSpeed(root, feet, clip) : 0;
    const widened = { key: '', ratio: 1 };
    loco[id] = {
      legs: actionOf(clipPart(clip, true)),
      trunk: actionOf(clipPart(clip, false)),
      duration: clip.duration,
      means,
      made,
      get pace() {
        const key = `${swingOf()}|${kneeOf()}`;
        if (measurable && own > 0 && widened.key !== key) {
          widened.key = key;
          widened.ratio = stanceSpeed(root, feet, clip, () => widenSwing(legBones, means, swingOf(), kneeOf())) / own;
        }
        return made * widened.ratio;
      },
    };
  }
  console.info(`vagrant · walk ${loco.walk?.made.toFixed(2)}, run ${loco.run?.made.toFixed(2)}, sprint ${loco.sprint?.made.toFixed(2)} m/s as made; run ${loco.run?.pace.toFixed(2)} at swing ${swingOf()}`);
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

  // Each move's clip and, for a cut, its strike: the moment the sword hand moves fastest, found once here
  // while the model is unseen. The move's frames are the config's (combat/moveset.js); the clip is retimed
  // onto them by the move's `anim` (CFG.moves.vagrant.*.anim), read live, so the panel's sliders play on
  // the next swing.
  const moves = {};
  for (const id of ['light1', 'light3', 'light4', 'special', 'roll']) {
    const clip = findClip(gltf.animations, names[id]);
    if (!clip) continue;
    const whole = WHOLE_BODY.has(id);
    // A move's `anim.within` (read once, here) is the stretch of a shared combo clip its strike is found in.
    const within = CFG.moves.vagrant?.[id]?.anim?.within ?? [0, 1];
    const strike = CLIP_SPANS[id] ? null : handBone ? strikeTime(root, handBone, clip, within) : clip.duration * (within[0] + within[1]) * 0.5;
    // Cloned when whole, so two moves sharing one clip get an action each. A cut's own legs and hips, taken
    // when the body is standing (see `plant` in animate): the stance and the hips' turn into the swing are
    // half of what makes a cut read. Each move has a twin with actions of its own, so the same cut thrown
    // twice running blends out of itself instead of jumping.
    const build = () => {
      const action = actionOf(whole ? clip.clone() : clipPart(clip, false));
      action.timeScale = 0;
      const legs = whole ? null : actionOf(clipPart(clip, true));
      if (legs) legs.timeScale = 0;
      return { id, clip, action, legs, whole, strike };
    };
    moves[id] = build();
    moves[id].twin = build();
    moves[id].twin.twin = moves[id];
  }
  const moveEntries = Object.values(moves).flatMap((entry) => [entry, entry.twin]);
  rig.userData.clipMarks = (id, anim) => (moves[id] ? retimeMarks(moves[id], anim) : null);

  // The body taking a blow: the react clips by role (`stagger`, `death`), played over the whole body. The clip
  // is the model's own from the slots (assets/paths.js), one action each at weight 0, and hero.js says where in
  // it the blow has the body and how much of the body it has — so a flinch cut short, a stagger played through
  // and a body held doubled over while it goes down are the same clip at different times and weights.
  const reacts = {};
  for (const role of ['stagger', 'death', 'knockdown', 'getup']) {
    const clip = findClip(gltf.animations, names[role]);
    if (!clip) continue;
    // `death` falls back to the same file as `stagger` (HERO_CLIP_FALLBACK), so each role gets its own action
    // on the same clip: one may be fading out while the other holds.
    const action = actionOf(clip.clone());
    action.timeScale = 0;
    reacts[role] = { role, clip, action };
  }
  rig.userData.reactSeconds = Object.fromEntries(Object.entries(reacts).map(([role, entry]) => [role, entry.clip.duration]));
  // Whether a role is playing a clip of its own or a fallback: `knockdown` and `getup` answer false until the
  // asset session's files are in their slots, and the body tips itself over only while they are false
  // (characters/hero.js). A slot with a real file switches the fall off with no other change.
  rig.userData.reactOwn = (role) => {
    const slot = slots.report.find((entry) => entry.role === role);
    return Boolean(slot?.clip) && slot.fellBack !== true;
  };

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
  // The blade's two ends in world space, for the blade smear (vfx/smear.js reads this every frame of a cut):
  // `from` of the length up from the pommel, and the tip. The blade runs along the fist's +y with the grip at
  // the origin.
  // The fist the blade is held in, for the VFX kit's weapon (game/vfx.js): the blade runs along its +y.
  rig.userData.hand = hand;
  rig.userData.bladeEnds = (base, tip, from = 0.3) => {
    const length = Number(CFG.vagrant.blade?.length ?? 0.95);
    const grip = Number(CFG.vagrant.blade?.grip ?? 0.1);
    hand.updateWorldMatrix(true, false);
    hand.localToWorld(base.set(0, length * (from - grip), 0));
    hand.localToWorld(tip.set(0, length * (1 - grip), 0));
  };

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
  // lowest toe is back at that height — except during a whole-body move (the spin, the roll), which keeps the height its clip gives on top of the lift it started from.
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

  // The lower body's twist: the hips turned toward where the body runs and the spine turned back by as much,
  // in three even parts, so the legs run that way under a chest that stays on the cursor (CFG.vagrant.twist).
  // Past `backAt` degrees off the facing the legs run backwards instead (the walking clips played in
  // reverse), with `forwardAt` as the way back so the switch does not flicker at the boundary.
  let hipsBone = null;
  const spine = [];
  root.traverse((node) => {
    if (!node.isBone) return;
    if (!hipsBone && /Hips$/.test(node.name)) hipsBone = node;
    if (/Spine[12]?$/.test(node.name)) spine.push(node);
  });
  const twistTurn = new THREE.Quaternion();
  const twistAxis = new THREE.Vector3();
  const twistParent = new THREE.Quaternion();
  const turnAboutUp = (bone, angle) => {
    if (!bone || Math.abs(angle) < 1e-5) return;
    bone.parent.getWorldQuaternion(twistParent);
    holder.getWorldQuaternion(twistTurn);
    twistAxis.set(0, 1, 0).applyQuaternion(twistTurn).applyQuaternion(twistParent.invert());
    bone.quaternion.premultiply(twistTurn.setFromAxisAngle(twistAxis.normalize(), angle));
  };
  let legYaw = 0;
  let backwards = false;
  const twistLegs = (dt, runAngle, moving, free) => {
    const cfgTwist = CFG.vagrant.twist ?? {};
    const deg = Math.PI / 180;
    const off = Math.abs(runAngle);
    if (!backwards && off > Number(cfgTwist.backAt ?? 110) * deg) backwards = true;
    else if (backwards && off < Number(cfgTwist.forwardAt ?? 70) * deg) backwards = false;
    let goal = 0;
    if (moving > 0.2 && !free) goal = backwards ? runAngle - Math.PI * Math.sign(runAngle || 1) : runAngle;
    const ticks = Math.max(0.01, Number(cfgTwist.ticks ?? 3));
    legYaw += (goal - legYaw) * (1 - Math.exp((-dt * 60) / ticks));
    if (free) legYaw = 0;
    turnAboutUp(hipsBone, legYaw);
    for (const bone of spine) turnAboutUp(bone, -legYaw / Math.max(1, spine.length));
  };

  // What plays: the move now (`current`) and the one it is blending away from (`last`, frozen at the pose it
  // was cut at), each with a weight that ramps linearly over the move's blendIn ticks, or the last move's
  // blendOut ticks back to running.
  let current = null;
  let last = null;
  let weight = 0;
  let lastWeight = 0;
  let lastFade = 1;
  let rampIn = 1;
  let plant = 1;
  // The move's frame last update, to see a cut started again.
  let lastRaw = Infinity;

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

  // The guard: the sword arm alone (shoulder to fist) laid over whatever the body is doing, in the pose one
  // move's clip has at `at` of it (CFG.vagrant.model.guard, read live; each clip's arm read the first time it
  // is asked for), then the fist turned so the blade lies flat across the body. The rest of the body runs,
  // twists and breathes as it would without it.
  const GUARD_ARM = /Right(Shoulder|Arm|ForeArm|Hand)$/;
  const guardArms = {};
  const guardArm = () => {
    const from = cfg.guard?.from ?? 'light4';
    if (!(from in guardArms)) {
      const clip = findClip(gltf.animations, names[from]);
      guardArms[from] = clip
        ? {
            clip,
            joints: clip.tracks
              .filter((track) => track.name.endsWith('.quaternion') && GUARD_ARM.test(track.name.split('.')[0]))
              .map((track) => ({ bone: root.getObjectByName(track.name.split('.')[0]), at: track.createInterpolant(), pose: new THREE.Quaternion() }))
              .filter((joint) => joint.bone),
          }
        : null;
    }
    return guardArms[from];
  };
  const raiseArm = (share) => {
    const arm = share > 1e-3 ? guardArm() : null;
    if (!arm) return;
    const time = THREE.MathUtils.clamp(Number(cfg.guard?.at ?? 0.26), 0, 1) * arm.clip.duration;
    for (const joint of arm.joints) joint.bone.quaternion.slerp(joint.pose.fromArray(joint.at.evaluate(time)), share);
  };
  const bladeNow = new THREE.Vector3();
  const bladeGoal = new THREE.Vector3();
  const bladeTurn = new THREE.Quaternion();
  const bladeShare = new THREE.Quaternion();
  const boneParent = new THREE.Quaternion();
  const aimBlade = (share) => {
    if (share < 1e-3 || !handBone) return;
    root.updateMatrixWorld(true);
    hand.getWorldQuaternion(bladeTurn);
    bladeNow.set(0, 1, 0).applyQuaternion(bladeTurn);
    holder.getWorldQuaternion(bladeTurn);
    bladeGoal.fromArray(cfg.guard?.point ?? [1, 0, 0.2]).normalize().applyQuaternion(bladeTurn);
    bladeShare.identity().slerp(bladeTurn.setFromUnitVectors(bladeNow, bladeGoal), share);
    // The turn is the world's; the bone's own is its parent's frame round it.
    handBone.parent.getWorldQuaternion(boneParent);
    handBone.quaternion.premultiply(boneParent.clone().invert().multiply(bladeShare).multiply(boneParent));
  };

  rig.userData.animate = ({ dt, speed, move, runAngle = 0, guard = 0, react = null }) => {
    const ticks = dt * 60;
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

    // The move: its clip at the time the retime puts its frame on, blended in over blendIn ticks from
    // whatever was showing (running, or the last move's pose), and out over blendOut ticks to running.
    // One cut into the next travels: the arm goes from where the last cut left it back up to the new one's
    // wind-up over `chainBlend` of the new cut's startup and its lead (the ticks it started early, out of
    // the last cut's tail), eased, instead of popping to the top.
    // The move's entry, or its twin: the one playing carries on; a cut started again while it plays (its
    // frame falls back), or while it still blends away, takes the other copy so the two can blend.
    const base = move ? moves[move.id] : null;
    const raw = Number(move?.rawFrame ?? move?.frame ?? 0);
    let entry = base;
    if (base) {
      const mine = current === base || current === base.twin;
      if (mine) entry = raw < lastRaw - 0.5 ? current.twin : current;
      else if (last === base || last === base.twin) entry = last.twin;
    }
    lastRaw = move ? raw : Infinity;
    if (entry !== current) {
      // From a cut still showing: the one playing, or one still blending away to running.
      const before = current ?? last;
      const fromCut = Boolean(before && entry && before.id !== 'roll' && entry.id !== 'roll');
      if (current) {
        last = current;
        lastWeight = weight;
        lastFade = entry ? Number(move.def?.anim?.blendIn ?? 2) : Number(current.anim?.blendOut ?? 5);
      }
      current = entry;
      weight = 0;
      rampIn = entry ? Number(move.def?.anim?.blendIn ?? 1) : 0;
      const travel = fromCut ? Number(cfg.chainBlend ?? 1) * (Number(move.def?.frames?.startup ?? 0) + Number(move.lead ?? 0)) : 0;
      if (travel > rampIn) {
        rampIn = travel;
        lastFade = travel;
      }
    }
    if (current) {
      current.anim = move.def?.anim ?? {};
      const marks = retimeMarks(current, current.anim);
      // Through a lead the wind-up is spread over the lead and the startup together, so it moves the whole
      // way rather than holding its first pose.
      const startup = Number(move.def.frames.startup ?? 0);
      const lead = Number(move.lead ?? 0);
      const frame = lead > 0 && raw < startup ? ((raw + lead) * startup) / Math.max(1e-3, startup + lead) : move.frame ?? 0;
      current.action.time = retimeClip(marks, move.def.frames, current.anim, Math.max(0, frame));
      if (current.legs) current.legs.time = current.action.time;
      weight = rampIn > 0 ? Math.min(1, weight + ticks / rampIn) : 1;
    }
    if (last) {
      lastWeight = lastFade > 0 ? Math.max(0, lastWeight - ticks / lastFade) : 0;
      if (current) lastWeight = Math.min(lastWeight, 1 - weight);
      if (lastWeight <= 1e-3) {
        last.action.setEffectiveWeight(0);
        last = null;
      }
    }
    // The blends shown eased (slow out of one pose, slow into the next), so a hand-over reads as a motion.
    const eased = (w) => w * w * (3 - 2 * w);
    // The body taking a blow: the react clip takes the whole body over, and everything else — locomotion, a cut
    // still blending out, the guard — steps back by exactly as much as it has. `kept` is what the rest of the
    // body is left with.
    const reactEntry = react ? reacts[react.role] ?? null : null;
    const reactShare = reactEntry ? eased(THREE.MathUtils.clamp(Number(react.share ?? 0), 0, 1)) : 0;
    const kept = 1 - reactShare;
    const shown = current ? eased(weight) * kept : 0;
    const shownLast = last ? (current ? Math.min(eased(lastWeight), 1 - shown) : eased(lastWeight)) * kept : 0;
    // A cut thrown standing takes its own legs and hips (the stance, the hips' turn into the swing); one
    // thrown on the run leaves the legs running. `plant` eases between the two by the body's speed.
    const [plantFrom, plantTo] = cfg.plant ?? [1.2, 3];
    const plantGoal = 1 - THREE.MathUtils.smoothstep(speed, plantFrom, plantTo);
    plant += (plantGoal - plant) * (1 - Math.exp(-ticks / 3));
    for (const entryOf of moveEntries) {
      const share = entryOf === current ? shown : entryOf === last ? shownLast : 0;
      entryOf.action.setEffectiveWeight(share);
      entryOf.legs?.setEffectiveWeight(share * plant);
    }
    const whole = (current?.whole ? shown : 0) + (last?.whole ? shownLast : 0);
    const trunkTaken = shown + shownLast;
    const legsTaken = Math.min(1, whole + (trunkTaken - whole) * plant);
    const guarded = eased(THREE.MathUtils.clamp(guard, 0, 1)) * Math.max(0, 1 - trunkTaken) * kept;
    for (const [id, pair] of Object.entries(loco)) {
      pair.legs.setEffectiveWeight(shares[id] * (1 - legsTaken) * kept);
      pair.trunk.setEffectiveWeight(shares[id] * (1 - trunkTaken) * kept);
    }

    // The walking clips play at the body's own speed over the pace they blend to, so a foot that is down
    // stays where it is at any speed the body runs (a strafe or a backpedal is slower than the run), and
    // backwards when the legs run backwards.
    const blended = (shares.walk * walkPace + shares.run * runPace + shares.sprint * sprintPace) / Math.max(1e-3, moving);
    // `stride` trims what the measured ground speed misses (tests/feel/slide.mjs sweeps it).
    const stride = Math.max(0.3, Number(cfg.stride ?? 1));
    const matched = moving > 0.05 ? THREE.MathUtils.clamp((speed / Math.max(0.1, blended)) * stride, 0.5, 2) : 1;
    for (const [id, pair] of Object.entries(loco)) {
      const scale = id === 'idle' ? rate : rate * matched * (backwards ? -1 : 1);
      pair.legs.timeScale = scale;
      pair.trunk.timeScale = scale;
    }
    // Where in its clip the blow has the body, and how much of the body it has. Set before the mixer runs, so
    // the pose this tick is the pose the weights ask for; the role's own action is the only one showing.
    for (const entry of Object.values(reacts)) entry.action.setEffectiveWeight(entry === reactEntry ? reactShare : 0);
    if (reactEntry) {
      const at = THREE.MathUtils.clamp(Number(react.time ?? 0), 0, reactEntry.clip.duration);
      reactEntry.action.time = at;
    }
    mixer.update(dt);
    // The longer stride, eased in with the walking clips' share (not over a whole-body move's legs).
    const widen = moving * (1 - legsTaken) * kept;
    if (widen > 0.01 && legBones.length && loco.run) {
      const means = legBones.map((_, b) => {
        const q = swingMean[b].copy((loco.walk ?? loco.run).means[b]).slerp(loco.run.means[b], running);
        return loco.sprint ? q.slerp(loco.sprint.means[b], sprinting) : q;
      });
      widenSwing(legBones, means, 1 + (swingOf() - 1) * widen, 1 + (kneeOf() - 1) * widen);
    }
    // The legs' own trims follow what is left of the body: a body doubled over by a blow is not running, so
    // its legs are not twisted after the run and its thighs are not drawn in.
    twistLegs(dt, runAngle, moving * kept, legsTaken > 0.5 || reactShare > 0.5);
    narrowStride(Number(cfg.legsIn ?? 0) * moving * (1 - legsTaken) * kept);
    raiseArm(guarded);
    aimBlade(guarded);
    groundFeet(dt, whole > 0.5);
    root.updateMatrixWorld(true);
    stepAt(moving * kept > 0.5 || whole > 0.5);
    curlFingers();
  };
}
