# Phase 7 — One Creep in the hub

[Phase index](../README.md#phase-7) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed
for report, 2026-10-28

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 7, one enemy: the Creep from `SPEC.md`, downloaded from Tripo, animated in Mixamo, fought in the hub |
| Branch | `main` |
| Scored | $5.43 · 31.0M tokens · 416 turns · 11 delivered at $0.49 each. [Source](./score-7dfc2755.svg) |
| Ledger | [`s07`](../../sessions/index.md) — `hit`, closed |
| Video | [`phase-7.mov`](./phase-7.mov) — the Creep in the hub, 36 MB |
| Checks | `build` 107 modules · `hub-smoke` 0 errors · `creep-check` 0 errors · `panel-check` 83/83 · `creep-assets-check` 6/6 real |
| Snapshot | `score-7dfc2755.svg` |

Phase 7 put a single enemy in the hub and made the fight around it feel like the dummies. The Creep is
the stone golem from the user's Tripo account, auto-rigged in Mixamo and given five clips there; it stands
in the hub's east corner until a hero comes close, walks at them, swings, flinches, dies and comes back.
It is one body, three times the Vagrant's height, and it is the first enemy to move the grass and the smoke.

## What is in the hub

### The Creep, as built

| Part | What it is | Measured |
| --- | --- | --- |
| `assets/creep/creep.glb` | Tripo "stone golem", exported with the Mixamo preset, auto-rigged on the Standard Skeleton, downloaded with skin, converted FBX→GLB in headless Chromium | 3.4 MB · 10,523 tris · 1 mesh, 1 material, 1 draw call · 33 joints · 1.27 × 1.50 × 0.92 m, feet at 0.00 |
| `anims/idle.fbx` | Mixamo *Mutant Breathing Idle*, trimmed to 112 frames | 3.70 s |
| `anims/walk.fbx` | *Mutant Walking*, in place, 44 frames | 1.43 s |
| `anims/attack.fbx` | *Mutant Swiping*, trimmed to 76 frames | 2.50 s |
| `anims/hit.fbx` | *Zombie Reaction Hit*, trimmed to 53 frames | 1.73 s |
| `anims/death.fbx` | *Mutant Dying*, trimmed to 117 frames | 3.87 s |

All five clips are FBX Binary, **without skin**, on the golem's own bone names, and all five are in
centimetres as Mixamo exports them. The model keeps Tripo's texture and goes through the same toon ramp and
outline as the Vagrant, so it sits in the frame's shading rather than beside it.

The rig came back from Mixamo with Tripo's +90° X baked into the hips as a Z-up translation; the converter
turns it back to Y-up, bakes the mesh to an identity transform in metres, adds `HeadTop_End` and the toe
ends to the skin (Mixamo ships only the 28 weighted bones), and scales the body to 1.5 m. It was converted
in headless Chromium with three's `FBXLoader` and `GLTFExporter` because there is no Blender on this
machine; the converter is in nullrouter's scratchpad, outside the repo.

### The brain

`src/combat/creeps.js`, one instance, driven from `src/main.js` with the heroes' positions:

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> chase: hero within aggro 7 m
    chase --> attack: inside reach 3 m, cooldown over
    attack --> chase: clip ends
    chase --> home: more than leash 16 m from its spot
    home --> idle: back at its spot
    idle --> hit: heavy cut, or any cut mid-swing
    chase --> hit: heavy cut, or any cut mid-swing
    attack --> hit: any cut (the swing is cancelled)
    hit --> chase: clip ends
    hit --> death: health 0
    death --> dead: clip ends
    dead --> idle: after respawn 6 s, at full health
```

Only `hit` and `death` can be entered from a swing, and only once per `stagger` window for a heavy cut, so a
light combo flashes and counts without freezing the body in a clip that restarts on every cut. Home is kept
walkable by walking straight and letting `resolveCollision` slide the body along what blocks it.

### Settings

| Value | In `CFG.creep` | Why |
| --- | --- | --- |
| `scale` | 3.0 | 4.5 m, three times the Vagrant's rigged 1.5 m: the golem is a boss-sized body, not a mob |
| `health` | 120 | about nine light cuts, four heavy |
| `radius` | 0.9 | the body's width, for collision and for the blade |
| `speed` · `turn` | 2.2 m/s · 7 rad/s | a heavy walk that can be outrun |
| `aggro` · `leash` | 7 m · 16 m | it comes at you from across the room and gives up when outrun |
| `reach` · `cooldown` | 3.0 m · 1.6 s | it swings where its arms reach |
| `stagger` | 1.4 s | the window in which a heavy cut may flinch it again |
| `respawn` · `sink` | 6 s · 1.2 m | it sinks through the floor and stands up at its spot |
| `body` | radius 2.0 · push 1.5 | the grass it holds down as it walks |
| `spots` | `{ x: 6, z: -4 }` | its corner, and one Creep only |

### The rest of the phase, as asked for in play

| Asked for | What changed |
| --- | --- |
| Bigger enemies, more health | scale 2 → 3 (4.5 m), health 60 → 120 |
| No restarting the flinch under a combo | a light cut only flinches the body when its arm is already up; a heavy cut flinches it once per `stagger` window |
| Enemies affect the grass | `grass.js` gained a body field: four bodies, each a radius and a push. `creeps.bodies()` fills it, so any enemy added later gets it by handing itself over |
| Enemies affect the smoke | `creeps.bodies()` also feeds `stirWalk`, heavier (`smoke.stir.enemy` 1.6) than the hero |
| Dummies in open grass | moved from `z −3` to `z 4, 7, 10` on the west lawn; nothing within 3.4 m of them |
| No held attack | the hold-to-lunge is gone from `hero.js`, its panel row and `CFG.combat.heavyHold`; left click is one cut |
| No delay on state changes | every one-shot — swing, flinch, death — now starts at frame 0; a zero fade is a cut, not a zero-length blend |

## Goals

The spec ran seven goals. Five hold, two were carried and are named under **Still open**.

| Goal | State | Evidence |
| --- | --- | --- |
| 1 Assets | holds | the six real files; `creep-assets-check` reads them as downloads, not stand-ins |
| 2 Creep model | holds | loads in the hub, 4.5 m at scale 3, feet 0.03–0.07 m over the ground across idle, walk and attack |
| 3 Brain | holds | idle → chase → attack → hit → death → sink → respawn, leashed, keeps its damage |
| 4 Path finder | carried | no `src/world/pathfind.js`; the body walks straight and slides on collision |
| 5 Death fade and respawn | partial | the sink ships; the dissolve style, `vfx/deathFade.js`, and the per-death dispose/rebuild do not |
| 6 Settings panel | carried | `CFG.creep` is code-only; no panel rows, settings still v14 |
| 7 Phase close | holds | this report, the ledger, the docs, the commit |

## Checks

| Command | Result |
| --- | --- |
| `node build.mjs` | 107 modules, 814.6 kB |
| `node .nullrouter/tools/hub-smoke.mjs` | 0 errors, cover lifted 13.5 s, 2 missing character models (warden, binder — pre-existing) |
| `node .nullrouter/tools/creep-check.mjs` | 0 errors; rests at 6, −4 at 4.5 m at 120 health; five light cuts → 0 flinches, 120 → 64; mid-swing cut → `hit`; heavy cut → `hit`; kill → death clip at 0 s; respawn at idle/120; feet 0.03–0.07 m |
| `node .nullrouter/tools/panel-check.mjs` | 83/83 |
| `python3 .nullrouter/tools/creep-assets-check.py` | 6/6 real downloads; notes only (centimetre hips, one unused root curve) |

`creep-check.mjs` was written this phase and is the one check that walks the enemy through its states in the
built page rather than in node. It prints the state, health, position and height at each step, the grass
field and the smoke density under the body, so a regression shows as a line rather than an error.

## Score

[Score card](./score-7dfc2755.svg) · N° 7DFC2755 · MAPCTRL · BUILD · 2026-10-28 · list prices, subscription.

| | |
| --- | --- |
| Total spend | **$5.43** |
| Tokens | 31.0M · 416 turns |
| Read per written | 93:1 |
| $ per M output | $16.48 |
| $ per 100 lines | $0.24 |
| $ per turn | $0.013 |
| $ per delivered | **$0.49** (11 delivered, 5 carried) |

Where the money went:

| Bucket | Spend | Share |
| --- | --- | --- |
| new context | $2.16 | 40% |
| output | $1.71 | 31% |
| cache reads | $1.41 | 26% |
| uncached input | $0.14 | 3% |

Which models:

| Model | Spend | Share |
| --- | --- | --- |
| `claude-opus-5-5` | $4.73 | 87% |
| `ollama/deepseek-v4.1-flash` | $0.70 | 13% |

The turns are not split by model in the score, so `s07` books all 416 against the first entry, as `s03`
and `s04` did. The cost is exact; the split is not.

### What cost more than it should have

- **Making the golem's rig usable.** Tripo's model, Mixamo's upload and the FBX→GLB conversion cost the
  single largest run of the phase: the rotation survived the round trip as a Z-up hips translation, the mesh
  was not baked, and the skin carried only the weighted bones. Four separate fixes, found one at a time.
- **The floating feet.** The clip fit took its ratio from each clip's first frame, which is true of a
  stand-in and false of a Mixamo clip: idle and attack start crouched at 37 cm against a 49.8 cm rig, so every
  clip was scaled a third too far and the body hovered 0.42 m. Diagnosed from a screenshot and a measurement
  in the built page; the fix is one line and now reads the rest pose from the clip file itself.
- **A check that could not run.** The spec's acceptance table put asset paths in backticks, and the harness
  runs every backticked span, so the check tried to execute a `.glb` and failed three times. Nothing was
  wrong with the assets; the table is fixed.
- **Cheap by comparison:** the grass and smoke hand-off (one `bodies()` list, two consumers) and moving the
  dummies, both small after the first pass.

## Ledger

`s07` in [`sessions/index.md`](../../sessions/index.md), booked measured at $5.43 over 416 turns and closed
`hit`.

| Session | Goal | Spend / cap | Turns | $/turn | Delivered | $/delivered | Carried | Verdict | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `s07` | phase 7: one Creep in the hub — Tripo model, Mixamo clips, brain, hit feedback, grass and smoke | $5.43 / $1.00 | 416 | 0.013 | 11 | $0.49 | 5 | hit | closed |

Delivered: the real golem, the five clips, the fight (aggro, chase, swing, leash, no healing), the hit
feedback, the heavy-only flinch, death and respawn, the grass body field, the smoke shove, the dummies'
new lawn, and the attack key no longer held. Carried: the five items under **Still open** that are work.

## Still open

- **Path finder.** There is no route round a wall: the Creep walks straight at the hero and slides along
  what it hits, which reads well in the open hub and will not once a wall is between them. The spec's
  `src/world/pathfind.js` and its `route(from, to)` are still the design.
- **The other death style.** Only the sink ships. The dissolve, `src/vfx/deathFade.js`, and disposing and
  rebuilding the instance per death (rather than sinking the one instance and standing it up again) are
  not built. The model is cached, so a rebuild would not re-fetch.
- **The Creep in the panel.** `CFG.creep` has no rows in `src/ui/lab.js` and the settings version is still
  14; the spec wanted v15 with the clip list in `SKIP`. Every value above is edited in code today.
- **The source downloads.** Tripo's raw export, `stone+golem+3d+model.zip` and its `.fbx`, stood untracked
  beside the game files and have since been deleted, the model itself being in `creep.glb`. If the golem is
  ever re-exported, that export comes from the user's Tripo account again.
- **The golem's colour.** In game it reads warmer and lighter than the dark brown of the reference sheet's
  `creep_front.png`, and the back spikes are not grey. That is Tripo's texture under the toon pass; whether
  to grade it is the user's call.
- **The Creep's swing does no damage.** Deliberate: the Vagrant has no health in this phase. `SPEC.md`
  still specifies windup, floor telegraph, lunge, recovery and 12 damage; that is a later phase's work.
- **Pre-existing, unchanged:** `smoke-check` is 18/21 because the dusk look turns the smoke volume off,
  and `collide-check`, `depths-check`, `gate-check`, `walls-check` were already failing or unmaintained.

## Snapshot checklist

- [x] Score card copied from nullrouter into this folder.
- [x] Report written: what was built, goals, checks, score, ledger, still open.
- [x] `s07` booked, logged and closed measured; `sessions/index.md` rendered.
- [x] Phase row in [`reports/README.md`](../README.md#phase-7), and the root README updated (status,
      milestones, phase table, controls).
- [x] `SPEC.md` milestones and changelog updated.
- [x] `assets/creep/README.md` and `manifest.json` describe the real files, not the stand-ins.
- [x] Video in this folder.
- [x] Checks run: `build`, `hub-smoke`, `creep-check`, `panel-check`, `creep-assets-check`.
- [x] Committed and pushed.
- [x] Commit table filled.

## Commits

| Commit | Subject |
| --- | --- |
| `bee90eb` | feat: one Creep in the hub — Tripo golem, Mixamo clips, brain, hit feedback, grass and smoke |
| `e2d06e6` | chore: update the system settings |
| `d64dd27` | docs: add the phase 7 report, the video, book `s07`, update the docs |

`bee90eb` carries the enemy and its assets since the phase 6 report: `src/characters/creepModel.js`,
`src/combat/creeps.js`, the grass body field, the smoke hand-off, the dummies' move, the removed hold and the
five clips. `d64dd27` carries this report, the video, the ledger row and the phase rows. The commit that fills
this table cannot name itself, since its hash only exists once it lands.
