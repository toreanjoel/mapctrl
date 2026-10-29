# assets/creep

The Creep's body and clips: the game loads `assets/creep/creep.glb` and five files in `anims/`, one per
role. **The files here now are real Tripo/Mixamo downloads** (see "What is here now" below). They replaced
the repo-made stand-ins at these exact paths with no code change.

The contract — what each file must be, its bone names, its length, and whether a file is still a stand-in —
is `manifest.json` beside this note. Check the folder against it at any time:

    python3 .nullrouter/tools/creep-assets-check.py

It prints one row per file (`STAND-IN` or `DOWNLOADED`) and every problem it finds: a rig missing a bone the
clips are keyed on, a clip keyed on another skeleton, or hips in centimetres instead of metres.

## Where each file goes

| File | Comes from | What it is |
|---|---|---|
| `creep.glb` | Tripo: the rigged Creep, exported as GLB | the body, about 1.5 m tall at scale 1, feet on y 0, facing +z |
| `anims/idle.fbx` | Mixamo | standing idle |
| `anims/walk.fbx` | Mixamo | walk forward, in place preferred |
| `anims/attack.fbx` | Mixamo | one basic swing, no lunge |
| `anims/hit.fbx` | Mixamo | a short react |
| `anims/death.fbx` | Mixamo | one dying clip |

## How to get them

1. Tripo: download the rigged Creep as GLB, save it as `assets/creep/creep.glb`.
2. Mixamo: upload `creep.glb`, auto-rig it (Mixamo's own skeleton, so the bone names stay `mixamorig:*`),
   then pick a clip for each row above and download it **FBX Binary, Without Skin**.
3. Save each download under the role's file name — rename Mixamo's name to `idle.fbx` and so on. The game
   finds a clip by its role, not by its Mixamo name.
4. Run the check: every row should say `DOWNLOADED` with no problems.

Mixamo exports hips translation in centimetres; the stand-ins are in metres. The game takes either:
`src/characters/creepModel.js` (fitCreepHips) scales each clip's hips onto the model's own, so the check
only notes `CENTIMETRES` and does not fail on it.

The game reads the model from `characterModel('creep')` and each clip from `creepClip(role)`, both in
`src/assets/paths.js`; `src/combat/creeps.js` runs the Creeps and times each state by its clip's length.
`node .nullrouter/tools/creep-check.mjs` loads the built page and walks one Creep through every state.

## What is here now

Real Tripo/Mixamo downloads, not the stand-ins:

- `creep.glb` is the stone golem from Tripo, exported as FBX (Mixamo preset, no skeleton,
  `stone+golem+3d+model.zip`). It was auto-rigged in Mixamo on the Standard Skeleton and downloaded as
  FBX Binary with skin, in T-pose (`stone+golem+3d+model.fbx`). No Blender was available, so the conversion
  to GLB ran in headless Chromium with three's FBXLoader and GLTFExporter. That step did four things:
  - turned the hips' translation back to Y-up (Tripo's +90° X on the mesh had survived Mixamo as a Z-up
    hips offset)
  - baked the mesh to an identity transform in metres
  - added the unweighted end bones (`HeadTop_End`, the toe ends) to the skin
  - scaled the body from Tripo's 1.0 m to 1.5 m
- The clips are Mixamo's, downloaded FBX Binary without skin at 30 fps onto that rig:
  - idle: Mutant Breathing Idle
  - walk: Mutant Walking, in place
  - attack: Mutant Swiping
  - hit: Zombie Reaction Hit (the flinch)
  - death: Mutant Dying

  The idle, attack, hit and death were trimmed in Mixamo to fit their lengths in `manifest.json`.

The two source downloads stay beside this note, so the GLB can be made again from them.

The old stand-ins can still be rebuilt with `.nullrouter/tools/creep_build.py` and `creep_clips.py`.
Rebuilding changes the files' hashes, so update `standinSha256` in `manifest.json` afterwards, or the check
will call them downloads.
