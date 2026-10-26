# Phase 6 — The hub scene

[Phase index](../README.md#phase-6) · [Project README](../../README.md) · [Spec](../../SPEC.md) · Status: closed
for report, 2026-10-26

| | |
| --- | --- |
| Project | mapctrl (`nullhaven`) |
| Phase | 6 — the summit courtyard: ground, cliff, depths, grass, flowers, trees, bushes, rocks, walls, gate, path |
| Branch | `main` |
| Delivery | [`HUB_CHANGES.md`](../../HUB_CHANGES.md) at the project root — every task's files, parameters, cost, wind hook and omissions |
| Score | none. The phase closes report only, as agreed: no ledger row and no score card |

Phase 6 replaces what the training ground is made of, not where anything stands. The room keeps its 24×16 m
footprint, its gate at the back, its wall runs, its flagstone path and its pillars and braziers; the walls,
the arch, the path and all the nature are now generated in `src/world/hub/` from seeds, in the browser, in
the project's own engine.

## What was built

| Task | Asset | Cost |
| --- | --- | --- |
| 1 | Summit ground with `heightAt`, a turf lip and an earth skirt | 8,996 tris · 1 call |
| 2 | Cliff: 360 convex chunks fused into one distance field and meshed, soil draped, islands dropped | 46,428 tris · 1 call |
| 3 | Depths: 16 ledges, 700 instanced distant trees, 3 plumes, 10 mist banks | 40,480 tris · 4 calls |
| 4 | Grass: the blade layer kept; its colour became three live stops and an accent | unchanged |
| 5 | Flowers: 2,400 in drifts, off by default, one call | 67,200 tris · 1 call |
| 6 | Trees: three heroes on the same leaf system, with falling leaves and litter | 1,398 tris · 6 calls |
| 7 | Bushes: ten at the wall foot and round the lip, same leaves | 2,880 tris · 20 calls |
| 8 | Rocks: fourteen boulder groups, merged into one mesh | 4,680 tris · 1 call |
| 9 | Walls: crenellated north, capped sides, broken south run, banners and torches | 5,914 tris · 2 calls |
| 10 | Gate: 6.86 m opening in a 10.8 m mass, blocked, with a disabled `hub.gate.enter` hook | 2,556 tris · 2 calls |
| 11 | Path and gathering floor: 170 flagstones on the walkway's own route | 1,700 tris · 1 call |
| 12 | Final pass: one fog, one wind field, quality knobs, budget re-checked | — |

The whole hub is assembled by `src/world/hub/index.js` and built into the kit room's own group: the room is
rebuilt in place, and the placeholder room and its control stay as they were.

## How it is checked

Six new checks, each building the real generator in node and asserting the task's done-when:

| Check | What it holds |
| --- | --- |
| `ground-check.mjs` | `heightAt` answers everywhere, `null` past the edge, level under the room, a real lip and an irregular outline |
| `cliff-check.mjs` | under 200k triangles, one or two draw calls, one fused surface, nothing through the turf, a bottom out of sight |
| `depths-check.mjs` | distant trees under 1.5M triangles, a handful of draw calls, no ledge level with the summit |
| `walls-check.mjs` | five runs with collision, two draw calls, banners, and few enough real lights |
| `gate-check.mjs` | an opening three to four characters tall, over the walls, blocked across the lane, a disabled named hook |
| `path-check.mjs` | stones on the walkway's own span, a gathering floor, one or two draw calls, nothing on the floor that could be a symbol |

The existing suite was re-pointed where the room changed: `world-check.mjs` now measures the hub's walls and
gate instead of the kit's pieces, and `grass-check.mjs` counts the hub's clearings as bare patches. The rest
(`wind-check`, `xray-check`, `smoke-check`, `panel-check`, `look-range-check`, `perf-budget`, `portal-check`,
`floor-check`, `name-collide`) pass unchanged.

## What it costs, and what is missing

Draw calls in the room run at roughly fifty: the hub's own twenty-odd, the blades' chunks, the kit's props and
the effect layers. `perf-budget.mjs` still reports the frame under 60% of the phase 5 figure with the three
quality levers.

Not done, and written up in `HUB_CHANGES.md`: roots hanging from the cliff soil; grass leaning over the lip;
baked occlusion and per-clump canopy normals; texture and normal maps on stone, rock and flagstone; the smoke
plumes and mist taking the live gust direction; shadows from the leaf cards; and particle torch flames.

## Still open

- The fog banks and the plumes follow the shared wind direction (`uHubDir`, written every frame from
  `windDirection()`), but not the room's gust wedges: those are packed against the fighting floor, and past
  the lip there is nothing for them to bend. Extending the gust field over the drop is what it would take.
- The gate's opening holds the portal as it stands; opening the gate is a later phase, through
  `hub.gate.enter`.
