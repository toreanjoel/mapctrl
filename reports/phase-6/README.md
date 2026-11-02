# Phase 6 — The hub scene, matched to the reference, with a melee Vagrant

[Phase index](../README.md#phase-6) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed for report, 2026-10-27

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 6, in two parts. **A:** the summit courtyard generated from seeds (ground, cliff, depths, grass, flowers, trees, bushes, rocks, walls, gate, path). **B:** the hub matched to `Autumnal Shrine Island Asset Showcase.png`, the island kit modelled in Tripo, and Vagrant made melee-only with a rigged, animated model |
| Branch | `main` |
| How it ran | Part B: **Claude Code with Opus (`claude-opus-5-5`) only**, not through nullrouter. Part A closed report-only, as agreed at the time |
| Ledger | [`s06`](../../sessions/data/s06.json), booked **unmeasured**: Claude Code on the user's subscription has no per-call record, so the session has no dollar figure and stays out of the money totals. 20 delivered, 6 carried |
| Other spend | Tripo studio credits on the user's subscription, Mixamo (free), and the Nano Banana image model inside Tripo |
| Score | none: no score card, as for every report-only phase |
| Video | [`phase-6.mov`](./phase-6.mov) |
| Snapshot | [`closeup-vs-reference.jpg`](./closeup-vs-reference.jpg) · [`overview-vs-reference.jpg`](./overview-vs-reference.jpg) · [`vagrant-in-map.jpg`](./vagrant-in-map.jpg) |

Part A replaced what the training ground is made of: the summit, the cliff under it, the nature, the walls,
the gate and the path became generated geometry in `src/world/hub/`. Part B took that hub to the reference
sheet: its layout, its stone and props as Tripo models, its look, smoke and depth, and gave Vagrant a real
body and a sword in place of the gun. Where B replaced something A built, the A table says so.

## Part A — the hub, generated from seeds

| Task | Asset | Cost | Since |
| --- | --- | --- | --- |
| 1 | Summit ground with `heightAt`, a turf lip and an earth skirt | 8,996 tris · 1 call | lip now mossy turf, no earth band (B) |
| 2 | Cliff: 360 convex chunks fused into one distance field and meshed, soil draped, islands dropped | 46,428 tris · 1 call | fades into depth haze (B) |
| 3 | Depths: 16 ledges, 700 instanced distant trees, 3 plumes, 10 mist banks | 40,480 tris · 4 calls | sky, smoke wisps and far islands (B) |
| 4 | Grass: the blade layer kept; its colour became three live stops and an accent | unchanged | dusk colours; grows to the stones (B) |
| 5 | Flowers: 2,400 in drifts, off by default, one call | 67,200 tris · 1 call | on, 8,000 in four colours (B) |
| 6 | Trees: three heroes on the same leaf system, with falling leaves and litter | 1,398 tris · 6 calls | ten, crimson and one gold (B) |
| 7 | Bushes: ten at the wall foot and round the lip, same leaves | 2,880 tris · 20 calls | sixty, red, gold and green (B) |
| 8 | Rocks: fourteen boulder groups, merged into one mesh | 4,680 tris · 1 call | Tripo boulders on the rim (B) |
| 9 | Walls: crenellated north, capped sides, broken south run, banners and torches | 5,914 tris · 2 calls | stand-ins for the Tripo walls (B) |
| 10 | Gate: 6.86 m opening in a 10.8 m mass, blocked, with a disabled `hub.gate.enter` hook | 2,556 tris · 2 calls | the Tripo portal arch (B) |
| 11 | Path and gathering floor: 170 flagstones on the walkway's own route | 1,700 tris · 1 call | one painted texture (B) |
| 12 | Final pass: one fog, one wind field, quality knobs, budget re-checked | — | |

The hub is assembled by `src/world/hub/index.js` and built into the kit room's own group, so the room is
rebuilt in place.

Part A added six checks, each building the real generator in node:

| Check | What it holds |
| --- | --- |
| `ground-check.mjs` | `heightAt` answers everywhere, `null` past the edge, level under the room, a real lip and an irregular outline |
| `cliff-check.mjs` | under 200k triangles, one or two draw calls, one fused surface, nothing through the turf, a bottom out of sight |
| `depths-check.mjs` | distant trees under 1.5M triangles, a handful of draw calls, no ledge level with the summit |
| `walls-check.mjs` | five runs with collision, two draw calls, banners, and few enough real lights |
| `gate-check.mjs` | an opening three to four characters tall, over the walls, blocked across the lane, a disabled named hook |
| `path-check.mjs` | stones on the walkway's own span, a gathering floor, one or two draw calls, nothing on the floor that could be a symbol |

## Part B — the reference look, the island kit and a melee Vagrant

### The hub, laid out and lit like the reference

| Area | What changed |
| --- | --- |
| Layout | `src/world/hub/layout.js` rewritten to the reference: the portal moved to the back rim (z −17.5), a curtain of walls round it, braziers either side of the door, an S-curve path, grave markers along it, a statue watching the path, chest and crate props, rubble and broken walls on the rim |
| Shrine | `shrine.js` rewritten; the door masonry is two stacked courses as tall as the arch, the curtain walls step down from 6.2 m, braziers, banner pillars, markers and the statue all scaled up to the reference's proportions |
| Path | the flagstones are one painted, seamless top-down texture made from the reference's own path (Nano Banana in Tripo), laid in world space over the path and the forecourt; `flagstones.js` keeps raised cobbles as the stand-in |
| Portal | water fitted to the Tripo arch's measured opening (`opening.mjs`, `profile.mjs`), blue palette and Voronoi veins; the water follows `CFG.portal` live so it can never stand apart from its arch; it dithers with the arch when the hero is behind it; presets and saves no longer carry the portal's position or measured shape |
| Rim and underside | `rim.js` stone columns and Tripo `cliff_edge` pieces round the lip; the lip is mossy turf that rolls over tightly (no clay band); the cliff, rim and far islands fade into depth haze (`haze.js`) |
| Distance | `distance.js`: a sky dome, horizon clouds, smoke wisps round the base and behind the island, a cloud floor far below, and ten Tripo far islands at summit height, half-hazed and wrapped in their own smoke |
| Plants | ten trees with denser, compact crowns, deep crimson with one gold tree; bushes 70% red / 16% gold / 14% green; flowers in drifts weighted away from the paving; grass grows up to the stones and the rocks |
| Rocks and statue | rocks are the Tripo boulder, 3.1× and on the rim; the statue is a panel slider (`hub.statue.scale`) |
| Look | the "Shrine Dusk" look: warm key light, brazier lights, toon bands, grade, bloom kept under the portal, light shafts off, room fog thinned to 0.008, smoke volume off; the user's look before it is kept as the named preset "My look before Shrine Dusk" |

### The island kit, modelled in Tripo

`island-kit/` holds the spec (`SPEC.md`), the reference crops (`ref/`), the raw Tripo exports (`raw/`), the
game-ready models (`glb/`), the painted path (`tex/`) and the tools that make one from the other.

- **Route:** a crop of the reference sheet, re-painted sharp by Nano Banana → Tripo H3.1 "HD Model" → GLB →
  `tools/process.mjs` (glTF-Transform, meshoptimizer, sharp): join, align, fit to the spec's box, base point,
  simplify to the triangle ceiling, base colour only, and **colour-matched to its own crop of the sheet**
  (`matchRef`) so every stone piece lands on the reference's palette.
- **In the game:** `portal_frame`, `wall_plain`, `pillar`, `brazier_lit`, `marker_cap`, `sign`, `statue`,
  `rocks`, `cliff_edge`, `chest`, `crate_barrel`, `island_tower`, `island_ruin`. The three bush models are
  made but off (`hub.bushes.kit`), since the leaf-card bushes read better.
- **Loader:** `src/world/hub/models.js` swaps each code stand-in for its model when the file arrives, and
  instances the pieces laid many times.

### The Blender kit retired from the hub view

The pieces modelled earlier through the Blender MCP are no longer what the hub shows. The portal's arch is
the Tripo `portal_frame`, not the kit's `gate_arch`. The kit's braziers only appear with the hub off, and its
walls and pillars are replaced by the Tripo pieces. `assets/mapctrl_kit.glb` and `assets/mapctrl.blend` are
still loaded as the base room the hub is built into, so they stay for now (see Still open).

### Vagrant, melee only, with a rigged and animated model

- **Shooting removed.** The gun, the pulse rounds, the charged bolt and its wind and glow are gone
  (`combat/gun.js`, `gunPlan.js`, `bolts.js`, `boltPlan.js`, `vfx/boltFx.js`, `chargeWind.js`, `glow.js`,
  and `gun-check` / `bolt-check`). The HUD, panel and settings follow.
- **The moveset:**
  - **Attack:** a four-cut combo (horizontal → backhand → downward chop → low spin). Presses made during a
    swing queue (up to three), so every swing plays to its end, and a panel slider sets the pause between
    cuts.
  - **Hold attack:** the leaping strike.
  - **Right button:** the high spin.
  - **E:** a kick.
  - **Space:** the roll, which can still cut a swing's follow-through.
- **The model:**
  - Generated in Tripo from the four reference views. The side views must go in the opposite slots to their
    file names, or Tripo paints a face on the back of the head.
  - Rigged in Tripo on the Mixamo skeleton.
  - Animated with Mixamo's one-handed melee pack and a combat roll, onto that same rig.
  - The blade is the reference's scimitar, also made in Tripo.
- **`src/characters/vagrantModel.js`** lays the model over the stand-in rig and keeps its API.
  - Clips play at their own speed times three panel rates (run, attack, roll).
  - The body's run and sprint speeds come from each clip's measured ground speed, so a planted foot stays
    planted (measured slip under 0.06 m/s).
  - Each attack's frames come from its clip's strike, so the damage lands where the blade does.
  - The leap's travel is its clip's own root motion.
  - The feet are grounded every frame; the stride is drawn in by a slider.
  - Each footstep puts a gust through the grass.
  - The blade sits in a grip frame built from the finger bones, and the fingers curl round it.
  - The model faces +z, as the game does.
- **The hero** faces where it runs, turns to the click and strikes that way, and is 2.3 m tall.

### Settings and tooling

- `?defaults` in the address loads the code's values and leaves the browser's saved tuning alone; every
  render in Part B was taken that way.
- Settings migrations v7–v14 bring saved stores onto each change. A skip list keeps code-owned values (the
  model's clip list, the portal's measured shape) out of saves, so an old save can never override a new file.
- Debug hooks: `window.mapctrl` and `freefly.place(at, yaw, pitch)` for scripted views.
- `.nullrouter/tools/session.mjs` gained `new --unmeasured "why"` for sessions with no per-call record. `s06`
  is the first.

## How it was made

- **Claude Code and Opus only** for Part B. No nullrouter harness, no plan modes; the ledger row is booked
  unmeasured.
- **Real views, compared every time.** The page was driven in Chrome on a test port with the user's
  storage untouched (`?defaults`). Each visual change was rendered from fixed cameras and put side by side
  with the reference crop before it was called done.
- **Browser automation for the asset work.** Tripo studio (images, models, rigging, animation) and Mixamo
  (rigging and the animation pack) were both driven in the user's own logged-in Chrome. The user moved
  downloads into the project.
- **One background agent.** It did the melee conversion of the code while the model was being made in
  Tripo, and handed the model loader back to the main thread.

## What cost more than it should have

| Issue | What happened | Fix for next time |
| --- | --- | --- |
| The face on the back | Tripo's multi-view took the side images in the opposite slots, so the first model had a face painted on the back of its head; it was rigged and animated before anyone looked at its back | turn every generated model round in the viewer before rigging it |
| Backwards character | the model loader turned the model 180° on a guess about the file's facing, so Vagrant ran backwards and looked like he was sliding | test facing by walking away from the camera and looking from behind, once, before anything else |
| Tripo's animations | the preset and prompt clips were poor (two presets exported as the same motion), and a day's tuning went into them before Mixamo replaced them | for a humanoid with weapon moves, go to Mixamo first |
| Mixamo's auto-rigger | it failed on the fixed mesh with no clear error | rig in Tripo on the Mixamo skeleton and upload that; Mixamo takes it as is |
| Feet sliding | ground speed was guessed, then mis-measured twice before it was measured in the game itself | measure slip in the running game from the start |
| Saves overriding code | saved settings carried an old portal position (the water stood 10 m from its arch) and an old portal shape (the water stopped short of the arch's top) | the skip list now keeps code-owned values out of saves |
| The fog wall | smoke sprites were drawn over the frame, and the first "smoke" was a flat tint, then bubbly puffs | depth-tested wisps, compared against the reference before shipping |

## Ledger

`s06` in [`sessions/index.md`](../../sessions/index.md). It is booked unmeasured, so it has no spend, turns
or `$/delivered`, and the series totals stay those of `s01`–`s05`:

| Session | Goal | Spend / cap | Turns | $/turn | Delivered | $/delivered | Carried | Verdict | State |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `s06` | phase 6: the hub scene matched to the reference sheet · the island kit in Tripo · Vagrant melee with a rigged Mixamo-animated model | unmeasured | — | — | 20 | — | 6 | unmeasured | closed |

## Still open

- **The Blender kit.** `assets/mapctrl_kit.glb` and `mapctrl.blend` are still the base room under the hub.
  Removing them means building the hub without the kit room first.
- **Not matched to the reference yet:** tree size, how dense the flowers are, how visible the markers are
  from the overview, and the far islands' number and placement.
- **The empty scabbard** on Vagrant's back reads as a second sword from some angles.
- **Checks failing, all from before Part B:**
  - `collide-check`: Node's `vm.SourceTextModule` needs an experimental flag.
  - `depths-check`, `gate-check`, `walls-check`: Part A's checks; they read hub settings Part B removed.
- **`smoke-check` is 18/21.** The three failures measure the smoke volume, which the dusk look turns off.
- **Part A's open items:** the fog banks follow the shared wind direction but not the room's gust wedges;
  opening the gate (`hub.gate.enter`) is a later phase. Part A's written delivery, `HUB_CHANGES.md`, never
  made it into the project, so this report is the record.

## Snapshot checklist

- [x] Report written; no score card.
- [x] `s06` booked and closed, unmeasured, and `sessions/index.md` rendered.
- [x] Video and snapshot renders in this folder.
- [x] Clean-up before the commit: the zip files, superseded character files, 35 unused animations, two
      unused kit models, the obsolete clip tools and `tree-lab-reference/` deleted.
- [x] Phase row in `reports/README.md` and the root README.
- [x] Checks run: `world-check` 26/26, `panel-check` 84/84, `portal-check` 13/13, `shrine-check` ok,
      `hub-smoke` 0 errors.
- [x] Commit table filled.

## Commits

| Commit | Subject | Files |
| --- | --- | --- |
| `878a761` | feat: the reference hub, the Tripo island kit, and a melee Vagrant | 174, +25,195 −5,148 |
| `a82ba44` | docs: add the phase 7 report, a Claude Code + Opus session snapshot | 6, +206 −2 |

Part B was first written up as a separate phase 7. The commit that follows these two merges it into this
report, books `s06` and adds the video. It can't name itself, since its hash only exists once it lands.
