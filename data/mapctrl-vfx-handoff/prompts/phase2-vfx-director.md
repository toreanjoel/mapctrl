# Phase 2: the VFX director (capture a moment, draw on it, get the effect)

You are working inside a game repository that already has the VFX engine from phase 1: the `vfx/` kit, `attach()` on every character, recipes, the registries (`STYLES`, `STATUS`, `AROUND`, `DEATHS`, `RECIPES`, `VERBS`), `vfx/CATALOG.md`, the settings file and the headless capture script. If any of that is missing, stop and say what is missing; do not build this on top of hand-wired effects.

Add a dev-only tool to the game, the VFX director. At any moment while playing, the developer presses a key and the game freezes. They can scrub back through the last few seconds, look from any angle, draw crudely over frames (dots, smoke, arcs, arrows, glow, colour) with notes and reference images, and say whose effect it is: a card, an enemy attack, a weapon, a status, a death. That capture, with the game's own context (what was pressed, which cards were equipped, what each effect was, where everyone stood), is turned into a real effect in the engine, then played back in the same moment so the drawing and the result can be compared.

The developer is building the game in phases and uses captures to record each phase, so every capture is kept and the collection becomes the history of the game's look.

## 0. How to work

- Read the codebase first: game loop, time step, input, actors and animation, cards and how they bind effects, camera, save and settings formats, debug tooling. Follow its structure.
- Everything here is dev-only. Gate it behind a build flag so none of it ships in release builds, and so release builds pay no cost for the recorder.
- Build in this order: the recorder (1), capture mode with scrub and free camera (2), drawing (3), the capture bundle (4), the make-it path (5), hot reload and replay (6), the library (7). Each step must work and be checked before the next.
- Verify everything with the existing capture script: open a test scene, play a scripted sequence with a fixed seed, trigger capture mode, scrub, draw strokes programmatically, export a bundle, and check its contents and images. After the make-it step, capture the replayed moment and put it beside the drawing.

## 1. The recorder: always keep the last few seconds

A fixed-size ring buffer of the last N seconds of play (default 6 s, a setting). It records every simulation tick:
- Inputs with their tick and real time: buttons, sticks, taps, aim direction, which card or ability was triggered.
- Actors: id, kind (player, enemy, boss, prop, projectile), name or type, world transform, facing, current animation clip and its time, weapon base and tip points, hp, active statuses with stacks.
- Effect events: every effect the engine played, with the effect's name (recipe, style, status, death, around), the card or ability that caused it, its colours, origin, direction, target and start time.
- Cards: the equipped set and order, merges, each card's effect binding (style, recipe, colours), cooldowns.
- Camera: position, target, field of view, any shake or zoom.
- World: random seed, tick index, current settings (look, palettes, softness, effect scale), the level or area.

Keep it cheap: preallocated arrays, no allocation per tick, compact numbers, under ~0.3 ms per frame and a fixed memory cap. Store a full snapshot every second and only changes in between.

## 2. Capture mode: freeze, scrub, look around

- A hotkey (and a touch gesture on mobile dev builds) enters capture mode: the game and the VFX freeze (time scale 0), and a timeline appears over the last N seconds with markers for inputs and effect events.
- Scrubbing shows the scene at any recorded tick. Implement it by RESTAGING first: put every actor at its recorded transform and animation pose, and replay the recorded effect events from a short lead-in so effects show their real state at that tick. If the game simulation is deterministic (fixed time step, seeded random numbers, no frame-rate-dependent logic), add exact resimulation from the nearest snapshot plus recorded inputs; say plainly which mode is in use.
- Free camera while frozen: orbit, pan, zoom, a top view, a side view, and one key back to the exact game camera. Every drawn frame remembers the camera it was drawn from.
- Isolate: hide everything except the selected actor, or the selected weapon, with a slow turntable; useful for blade and character effects.
- Pick the subject: click an actor (player, any enemy, a boss), a projectile, a weapon, or a card in a card strip. That decides what the result binds to.

## 3. Drawing over frames

- Keyframes: add a drawing frame at any tick on the timeline. Earlier and later frames show faintly as onion skin. Frames can be added, moved, duplicated, deleted.
- Brushes, each a TAG as well as a mark: particles (dots; density from how many you draw), smoke, arc or slash, arrow (motion: direction, and speed from length and the time to the next frame), glow or light, crack or ground mark, area (a zone on the floor), beam or line, eraser. Crude is fine: the tag carries the meaning.
- Colour: a picker plus the subject card's current colours (core, main, deep) as swatches.
- Every stroke is stored twice: as screen points, and as world points. Find world points by raycasting onto the floor plane by default, onto the subject's body when drawn over it, or onto a vertical plane through the subject when drawn from a side view (for height: pillars, falls, rising smoke).
- Notes: one per frame ("smoke rolls out and fades", "these get sucked in", "flash here"), and optionally one per stroke.
- References: attach any images (other games, concept art, video frames) to the capture, each with a note saying what to take from it ("this smoke texture", "this timing", "this black hole, in our colours").
- Binding: say what the result is for: a card's effect (trail, hit, special, status it applies), an enemy's attack, telegraph, projectile or death, a weapon's idle or swing, a status, an around-effect. It may be new ("this new card has no effect yet").

## 4. The capture bundle

Export writes one folder per capture under `vfx-captures/<date>-<short-name>/`:
- `capture.json`: game and build id, time, subject and binding, the drawn frames (tick, time, camera, strokes with brush, colour, width, screen and world points, notes), the recorder slice (inputs, actors, effect events, card state, camera path, seed), the settings at that moment, the catalog version, and the reference notes.
- `frames/`: for each drawn frame, a clean game frame (no overlay) from its camera AND from the game camera, the drawing alone on transparency, and the two composited.
- `refs/`: the attached reference images.
- `contact.jpg`: every drawn frame in order, labelled with time and notes.

Keep the format documented in `vfx-captures/README.md`, versioned, so later tools can read old captures.

## 5. Making the effect

Default path: a Claude Code session on this repository. Add a project skill or command `make-vfx <capture folder>` that:
1. Loads the `topdown-anime-vfx` skill and `vfx/CATALOG.md`, reads `capture.json`, looks at the frames, the drawings and the references.
2. Says in plain words what it understands: the subject, the beats in time order, the shapes, motion, colours and timing, and what each reference contributes.
3. Writes the effect as data in the engine: a recipe, or a new or changed entry in the right registry (a special style, a status, an around-effect, a death, an enemy attack), bound to the subject the capture names. It reuses the card's colours unless the drawing says otherwise, follows every rule in the skill, and updates the catalog.
4. Renders the same moment with the capture script (restaged or resimulated from the recorder slice, at the drawn frames' ticks and cameras), builds a side-by-side of drawing and result per frame, judges it against the drawing, the references and the skill's checklist, and fixes it until it matches.
5. If the drawing asks for something the engine cannot do with its blocks, it says so and proposes the new block (a new particle shape, motion or shader) before writing it.
6. Reports: what was made, where it lives, the side-by-side sheet, and anything that does not match yet.

How drawings translate (keep this table in the skill and the README, and extend it):
| drawing | engine |
|---|---|
| dots | particles: count from density, birth shape from their spread (point, ring, disc, along a line, on a body's outline), layer from the look (motes, embers, sparks, wisps) |
| arrow | velocity: direction and speed; arrows toward a point = pulled in; curved arrows = orbit or spiral |
| smoke | sim smoke puffs, soft, with colour and how it moves (rolls out, rises, swirls) |
| arc or slash | a sweep, crescent or wind blade along the stroke |
| glow | floor light, a point light, a glowing orb, a flash |
| crack or mark | ground cracks (a beat after the hit), scorch, splat |
| area | a zone on the floor |
| beam or line | a beam, chain or cut lines |
| frame times | the timing of each beat; gaps between frames are filled smoothly |
| references | style traits (softness, motion, colour ramps, timing), never copies of another game's characters or logos |

Optional later path: an in-game "Make it" button. It sends the bundle to a small local dev server that calls the Claude API with the skill's rules and the catalog (the API key never lives in the game client), gets back a recipe as JSON, validates it against the verbs, and hot-reloads it. This path makes recipes only; new building blocks still go through the repository session.

## 6. Hot reload and replay

- Recipes, registry data and settings load from data files at runtime; when a file changes, the game reloads it without restarting.
- Replay: play the captured moment again with the new effect (restaged or resimulated). Toggles: the drawing over the replay (onion skin), before and after (the old effect versus the new one), the game camera versus the drawing's camera, and slow motion.
- Keep the old version, so a new effect can be rolled back.

## 7. The library: phases of the game

- A browser in the dev menu lists every capture with its thumbnail, date, subject, binding and status (drawn, made, kept, rejected).
- Each kept effect links back to its capture, so any effect can be traced to the drawing and moment it came from.
- Captures are grouped by game phase (a tag the developer sets, such as "prototype", "act 1", "boss pass"), so the history of the game's look stays readable.

## 8. Acceptance checks

- The recorder runs every frame in dev builds within budget and does not exist in release builds.
- Capture mode freezes the game at any moment and scrubs the last N seconds, with inputs and effect events marked on the timeline.
- The free camera, side view, isolate and turntable work, and one key returns to the exact game camera.
- Strokes land at the right world positions from any camera (check by drawing on a known point and reading its world position).
- An exported bundle has everything in section 4, and reopens in capture mode.
- `make-vfx` on a test capture produces an effect bound to the right card, enemy, weapon or status, plays it in the same moment, and gives a side-by-side that matches the drawing's beats, positions and timing.
- It works for the player, an enemy, a boss with no weapon, a weapon in isolation, and a new card with no effect yet.
- Hot reload and replay work without restarting the game, and the old version can be restored.
- Every made effect obeys the rules in the skill and appears in `vfx/CATALOG.md`.
