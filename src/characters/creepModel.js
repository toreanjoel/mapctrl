// The Creep as the rigged model (assets/creep/creep.glb on the Mixamo skeleton) and its five clips
// (assets/creep/anims/<role>.fbx, Mixamo's, downloaded without the skin). What each file must be is written
// down in assets/creep/manifest.json and checked by .nullrouter/tools/creep-assets-check.py.
//
// The files are fetched once and every Creep is a clone of them, with its own skeleton, its own materials
// (so one flashes on a hit and the others do not) and its own mixer. A missing file leaves whoever asked
// with the stand-in they already have: loadCreep() resolves to null rather than failing.
//
// The idle and the walk loop and cross-fade; the attack, the hit and the death play once and say when they
// end. The hips carry the clip's height only: the game moves the body, so a clip's drift along the ground is
// taken out of the loops.

import * as THREE from 'three';
import { CFG } from '../config.js';
import { toonifyKit } from '../render/toon.js';
import { addSkinnedOutline } from '../render/outline.js';
import { characterModel, creepClip, CREEP_CLIP_ROLES } from '../assets/paths.js';

const CREEP_GLTF_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const CREEP_FBX_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/FBXLoader.js';
const SKELETON_UTILS = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';

const CREEP_LOOPS = new Set(['idle', 'walk']);

let creepLoading = null;

// The hips' steady drift along the ground taken out of a loop, as a straight line from the first key to the
// last, so the clip still loops and the sway is kept.
function pinCreepRoot(clip) {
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

// A Mixamo FBX keys the hips in centimetres and the stand-ins in metres; either is brought onto the model's
// own hips by the ratio of the two rest heights: the model's hips over the clip file's own hips at rest
// (`restY`). A clip does not start at rest — Mixamo's mutant idle opens crouched at 37 cm on a 49.8 cm rig —
// so its first key is only the measure when the file carries no rest pose.
function fitCreepHips(clip, hips, restY) {
  const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (!track || !hips) return;
  const measure = Math.abs(restY ?? 0) > 1e-6 ? restY : track.values[1];
  if (Math.abs(measure) < 1e-6) return;
  const ratio = hips.position.y / measure;
  if (Math.abs(ratio - 1) < 0.05) return;
  for (let i = 0; i < track.values.length; i += 1) track.values[i] *= ratio;
}

// The model and the clips, fetched once for every Creep. Null when the model is not there; a clip that is
// not there is left out, and the role it would have played is skipped.
export function loadCreep() {
  if (creepLoading) return creepLoading;
  creepLoading = Promise.all([import(CREEP_GLTF_LOADER), import(CREEP_FBX_LOADER), import(SKELETON_UTILS)])
    .then(([{ GLTFLoader }, { FBXLoader }, SkeletonUtils]) => {
      const fbx = new FBXLoader();
      return Promise.all([
        new GLTFLoader().loadAsync(characterModel('creep')),
        Promise.all(CREEP_CLIP_ROLES.map((role) => fbx.loadAsync(creepClip(role))
          .then((file) => {
            const clip = file.animations[0] ?? null;
            let rest = null;
            file.traverse((node) => {
              if (!rest && /Hips$/.test(node.name)) rest = node;
            });
            if (clip) clip.userData = { restY: rest?.position.y };
            return clip;
          })
          .catch(() => {
            console.info(`creep · ${creepClip(role)} not loaded`);
            return null;
          }))),
        SkeletonUtils,
      ]);
    })
    .then(([gltf, files, SkeletonUtils]) => {
      const template = gltf.scene;
      toonifyKit(template);
      let hips = null;
      template.traverse((node) => {
        if (!hips && node.isBone && /Hips$/.test(node.name)) hips = node;
      });
      const clips = {};
      CREEP_CLIP_ROLES.forEach((role, i) => {
        const clip = files[i];
        if (!clip) return;
        clip.name = role;
        fitCreepHips(clip, hips, clip.userData?.restY);
        if (CREEP_LOOPS.has(role)) pinCreepRoot(clip);
        clips[role] = clip;
      });
      // The flinch as a layer: the hit clip made relative to its own first frame, so it bends whatever pose
      // the body is in rather than replacing it (combat/creeps.js plays it on every hit).
      if (clips.hit) {
        const layer = clips.hit.clone();
        layer.name = 'flinch';
        THREE.AnimationUtils.makeClipAdditive(layer);
        clips.flinch = layer;
      }
      template.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(template);
      console.info(`creep · model in, clips: ${Object.keys(clips).join(', ') || 'none'}`);
      return { template, clips, box, clone: SkeletonUtils.clone };
    })
    .catch((error) => {
      console.info('creep · assets/creep/creep.glb not loaded, keeping the stand-in', error);
      return null;
    });
  return creepLoading;
}

// One Creep's body from the loaded files: a holder standing on y 0 and facing +z at `scale` (the enemy line's
// own size, game/enemyScale.js — CFG.creep.scale before the line existed), and play(role) to change what it
// does. `onEnd(role)` is called when a one-shot clip finishes.
export function mountCreep(asset, { onEnd, scale: wanted = null, tint = null } = {}) {
  const root = asset.clone(asset.template);
  const skinned = [];
  // A type's own tint (CFG.enemies.types.*.tint): the skin pulled 45% toward it, so the three foes read apart.
  const toward = tint ? new THREE.Color(tint) : null;
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map((m) => m.clone()) : node.material.clone();
    if (toward) for (const m of [node.material].flat()) m.color?.lerp(toward, 0.45);
    node.castShadow = true;
    node.receiveShadow = true;
    // A skinned body's bounds are its bind pose; a swing reaches out of them, so it is never culled.
    node.frustumCulled = false;
    if (node.isSkinnedMesh) skinned.push(node);
  });

  const scale = Number(wanted ?? CFG.enemies?.types?.creep?.scale ?? 1);
  const holder = new THREE.Group();
  holder.name = 'creep-model';
  holder.scale.setScalar(scale);
  holder.position.y = -asset.box.min.y * scale;
  holder.add(root);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const [role, clip] of Object.entries(asset.clips)) {
    if (role === 'flinch') continue;
    const action = mixer.clipAction(clip);
    if (!CREEP_LOOPS.has(role)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions[role] = action;
  }
  mixer.addEventListener('finished', (event) => onEnd?.(event.action.getClip().name));

  // The additive flinch, on its own layer over whatever plays.
  let flinchAction = null;
  if (asset.clips.flinch) {
    flinchAction = mixer.clipAction(asset.clips.flinch);
    flinchAction.blendMode = THREE.AdditiveAnimationBlendMode;
    flinchAction.setLoop(THREE.LoopOnce, 1);
    flinchAction.clampWhenFinished = false;
  }
  let flinchFading = false;
  // Starts the flinch `start` seconds in, so the hit tick already shows it, at `weight`.
  function flinch(start = 0.12, weight = 1) {
    if (!flinchAction) return;
    flinchAction.stop();
    flinchAction.reset();
    flinchAction.setEffectiveTimeScale(1.4);
    flinchAction.setEffectiveWeight(Math.max(0, weight));
    flinchAction.time = Math.min(start, asset.clips.flinch.duration * 0.5);
    flinchAction.play();
    flinchFading = false;
    // Posed now, on the hit tick: the body is about to be held in hitstop and would not update until after.
    mixer.update(0);
  }

  let current = null;
  // A fade of 0 is a cut: the last clip stops and this one is running from its first frame on this very
  // frame, with no weight to blend up from. A zero-length fadeIn is not that — three divides by the fade's
  // length — so it is written out here rather than passed through.
  function play(role, fade = 0.15) {
    const next = actions[role];
    if (!next) return false;
    if (next === current && CREEP_LOOPS.has(role)) return true;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    if (fade > 0) next.fadeIn(fade);
    next.play();
    if (current && current !== next) {
      if (fade > 0) current.fadeOut(fade);
      else current.stop();
    }
    current = next;
    return true;
  }

  return {
    holder,
    // The materials as they are before the outline is added, so the hit flash takes the body only; the
    // outline hull goes on with outline() once the flash has read them.
    outline() {
      for (const node of skinned) addSkinnedOutline(node, 'foe');
    },
    play,
    has: (role) => Boolean(actions[role]),
    duration: (role) => asset.clips[role]?.duration ?? 0,
    // What the mixer is running, and how far into it: the role's name and its time in seconds. Read by the
    // checks, which want to see a clip at its first frame on the frame its state changed.
    playing: () => current?.getClip().name ?? null,
    time: () => current?.time ?? 0,
    flinch,
    update(dt) {
      // The flinch eases out over its last fifth rather than stopping on a pose.
      if (flinchAction?.isRunning() && !flinchFading && flinchAction.time > asset.clips.flinch.duration * 0.55) {
        flinchAction.fadeOut(0.18);
        flinchFading = true;
      }
      mixer.update(dt);
    },
  };
}
