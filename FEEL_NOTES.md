# Feel pass · notes

The working log of the combat and movement feel pass (branch `feel-pass`). Decisions taken without asking
are marked **Decision**; numbers come from the feel meters and the harness, never from estimates.

- Meters in the game: the lab's **Feel meters** group and the overlay bottom left (`src/debug/`).
- Harness: `node build.mjs && node tests/feel/measure.mjs <name>` → `tests/feel/results/<name>.json`.
- Frame strips: `node tests/feel/strip.mjs <name>` → `tests/feel/strips/`.
- Checks: `node tests/feel/verify.mjs` (26 checks, exit 1 on a failure), the scripted playtest
  `node tests/feel/playtest.mjs`, `node tests/feel/perf.mjs [page]`, `node tests/feel/slide.mjs [stride]`.
- Phases 0 and 1 describe the game as it was; from Phase 2 on, the game as it is now.

## Phase 0 · the stack as it is

| Part | What it is | Where |
| --- | --- | --- |
| Engine | three.js r170 from jsDelivr through an import map; no bundler, `build.mjs` joins `src/` into one script scope in `index.html` (top-level names must be unique across modules) | `index.template.html`, `build.mjs` |
| Loop | `renderer.setAnimationLoop`: one variable step per display frame, `dt` clamped to 1/20 s and multiplied by `CFG.time.scale`. No fixed timestep: on a 144 Hz screen everything runs 144 small steps a second | `src/main.js`, `src/core/time.js` |
| Frame data | the move runner counts `frame += dt × 60`, so "frames" are 60ths of a second advanced by a variable `dt`, not ticks | `src/combat/moves.js` |
| Hero animation | one `AnimationMixer`. Walk, run and sprint clips are split into a legs clip and a trunk clip by bone name (a regex mask), weighted by speed. An attack scrubs its clip (`action.time` set each frame, `timeScale 0`) over a stretch around the sword hand's fastest moment, found at load; trunk-only for the cuts and kick, whole body for spin, lunge and roll. Fade in `1 − e^(−40 dt)`, out `1 − e^(−12 dt)` | `src/characters/vagrantModel.js` |
| Who sets a move's frames | **the clip, not the panel**: with the rigged model loaded, `moveset.js` replaces every move's startup/active/recovery with the clip-derived ones (`rig.userData.moveTiming`), divided by *Attack speed ×*. The per-move frame sliders in the lab do nothing while the model is in | `src/combat/moveset.js` |
| Creep animation | its own mixer per Creep; one-shots (attack, hit, death) cut in at once, loops cross-fade 0.1–0.2 s; each state lasts its clip's length | `src/characters/creepModel.js`, `src/combat/creeps.js` |
| Input | `devices.js` turns DOM events into per-frame press edges; `input.js` gives each action a press buffer of `CFG.input.buffer` (0.15 s ≈ 9 ticks) consumed with `take()` | `src/core/devices.js`, `src/core/input.js` |
| Attack flow | a press during a move goes into a queue (max 3) that only starts after the move has *fully ended*, plus a `chainDelay` pause (0.16 s ≈ 10 ticks). Roll may cut a move once its active frames are over | `src/characters/hero.js` |
| Hit detection | every tick of the active frames: an arc test against every target, once per target per move; contact calls the resolver on that same tick | `src/combat/moves.js`, `src/combat/hitbox.js` |
| Damage and reaction | `resolve.js` applies damage, a 2–3 frame emissive flash, global hitstop and a trauma shake on the contact tick; the target's `takeHit` decides its own reaction | `src/combat/resolve.js` |
| Hitstop | **global**: while active, every hero and every Creep skips its update (dummies, grass and effects keep running). Light 0.05 s, heavy 0.1 s | `src/core/hitstop.js`, `src/main.js` |
| Camera feel | trauma shake (noise, not directional, amplitude ∝ trauma²) and a spring "kick" on heavy activations | `src/camera/shake.js`, `src/camera/kick.js` |
| Tuning panel | `lab.js` builds groups of sliders bound to `CFG` paths (`ui/fields.js`); every change is stashed to localStorage (`core/settings.js`, with migrations), named presets and JSON copy/apply in `ui/presets.js` | `src/ui/` |

### Where your notes and the code disagree

- **The mouse does not turn the hero by default.** `CFG.aim.faceCursor` is `false` (since settings v12): the
  hero faces where it runs, and only an attack snaps to the cursor. "Turn with mouse" in the Aim group turns
  it on.
- **Shift is "run", not "sprint".** Unshifted is the run clip's pace (3.7 m/s); Shift is the sprint clip's
  (5.2 m/s). The walk clip is only passed through while accelerating.
- **Holding LMB does nothing.** The lunge lost its binding when hold was taken off the attack key; the HUD
  hint still says "hold to lunge". The chain is four cuts (light1–light4), the fourth a 360° finisher.
- **Roll i-frames are not implemented.** The roll carries `invuln` frames in its data but nothing reads them:
  the hero has no health and the Creep's swing hurts nobody yet.

### Tools

- **No Blender in this pass** (owner's call). Clips are fixed in-engine only: retime segments and stepped /
  held-pose sampling. Any clip that needs new or re-keyed animation goes on the shopping list for a
  separate Claude session that does the Tripo and Mixamo work; nothing here is re-keyed or exported.
- Node 25, Playwright (Chromium, software GL), ImageMagick and ffmpeg are available; the harness runs on them.

## Phase 0 · the measuring tools

All in `src/debug/`, wired in `src/main.js`; permanent.

- **Time control** (`timeControl.js`): **P** pauses and resumes, **.** steps one 60 Hz tick while paused;
  slow motion is the existing Time group (10/25/50/100 %). Paused, the frame still draws, so free-fly works.
- **Feel meters** (`feelMeters.js`) read the hero and every target each tick as a handful of world points
  (root, hands, head, hips, feet, blade). An answer is the first tick a point leaves the path it was on — its
  own motion over the two ticks before, carried on — by more than **2 cm** (about a pixel at the play
  camera), within **10 ticks**. Calibration: a press of nothing on an idle hero first drifts past 2 cm after
  11–13 ticks, so the window is 10 and anything later is reported as "none".
  - input latency per action: `seen` (first visible change) and `start` (the move begins in logic);
  - hit → reaction on the target in three channels: `flash` (emissive), `pose` (points against its own
    root) and `push` (the root moving), plus a 16-tick profile of how far the pose is off its path, in cm;
  - per-move timeline as played: startup, active, recovery ticks, hitstop ticks, the ticks it hit on, the
    total, and how long the body stood free before the next move;
  - locomotion: time to top speed (95 %), time to stop (5 %), turn time and rate, and the foot slide (a
    toe's speed along the ground while it is down).
- **Overlay** (`feelOverlay.js`) bottom left, toggled by *Show meters* in the lab's **Feel meters** group.
- **Harness** (`tests/feel/`): headless Chromium holds the game, presses real keys and clicks, and steps it
  tick by tick. `?defaults` in the URL, so a browser's saved tuning never leaks in.

## Phase 0 · why the enemy's reaction is late

Measured on the Creep standing idle, hit from 2.4 m (`tests/feel/results/baseline.json`, `hit` rows). The
pose column is how far the Creep's points are off the path they were on, in cm, tick by tick from contact.

| Hit | Flash | Pose reacts | Pushed | Pose, cm off path, ticks 0 → 15 |
| --- | --- | --- | --- | --- |
| light1, light2, light3, kick | 0 | **never** | never | 0 0.5 0.9 1.4 1.4 1.4 1.4 1.5 … 2.3 (the idle's own drift) |
| light4 (finisher) | 0 | 0, as a snap | never | 148 148 147 147 147 147 147 **147** 148 149 150 152 … 161 |
| spin | 0 | 0, as a snap | never | 151 151 152 152 153 153 154 154 155 157 … 171 |
| light1 into a swing | 0 | 0, as a snap | never | 396 398 402 … 477 |

Four causes, in the order they cost:

1. **Most hits get no reaction at all.** `creeps.js` `takeHit` only flinches the Creep on a `heavy` hit or
   while it is mid-swing, and at most once per `stagger` (1.4 s). The three cuts and the kick — four of the
   five things you hit with — produce a 2-tick emissive flash (33 ms) and nothing else. In a mashed chain the
   first visible flinch is the finisher's, **147 ticks (2.45 s) after the first cut connected**. That is
   the delay you are seeing.
2. **When it does flinch, it pops and then freezes.** The hit clip is cut in at its first frame (fade 0), a
   pose 1.5 m away from the idle's, so tick 0 is a snap rather than a recoil. Then the **global hitstop**
   stops the Creep's update with everyone else's (`main.js` skips `creeps.update` while frozen): the profile
   sits flat at ~147 cm for 7 ticks and the recoil's motion only starts on **tick 8 (133 ms)**.
3. **Nothing is ever knocked back.** `resolve.js` hands a `knockback` to `takeHit`; the Creep ignores it and
   the dummies only use it to size their wobble. `push` never fires on any hit.
4. **The flash is too short to carry it alone.** 2 ticks (light) or 3 (heavy) of emissive tint toward pink,
   fading from the first third — under the toon ramp it barely reads.

Not a cause: damage and the flinch decision both land on the contact tick (the arc test runs inside the
active frames and calls the resolver at once), and the dummy answers on tick 0 (it wobbles from the hit).

## Phase 0 · baseline

Code defaults (`?defaults`), the rigged Vagrant and Creep loaded, 60 Hz ticks. `seen` is press → first
visible change; `start` is press → the move begins. Calibration: idle probes on the hero read `– – 10`, on the
Creep and dummy `–`, so readings of 0–9 are real answers.

### Moves (as played; the clip sets these, not the panel)

| Move | Startup | Active | Recovery | Hitstop | Total | Press → seen / start | Earliest roll |
| --- | --- | --- | --- | --- | --- | --- | --- |
| light1 | 12 | 5 | 19 | 4 on hit | 36 | 0 / 0 | 18 |
| light2 | 12 | 5 | 19 | 4 on hit | 36 | (buffered) | 18 (same data as light1) |
| light3 | 12 | 5 | 19 | 4 on hit | 36 | (buffered) | 18 (same data) |
| light4 | 12 | 5 | 19 | 7 on hit | 36 | (buffered) | 18 (same data) |
| kick | 10 | 5 | 19 | 4 on hit | 34 | 1 / 0 | 16 |
| spin | 28 | 70 | 17 | 7 on hit | 115 | 0 / 0 | 99 |
| roll | 0 | 43 | 0 | — | 43 | 0 / 0 | — |

The panel's own frames (light1 3/2/7, light2 3/2/8, light3 5/3/12, light4 5/4/12, kick 4/3/9, spin 4/7/10)
are overridden by the clip timing whenever the model is loaded. Every cut is 36 ticks because the stretch
of clip is a fixed 0.35 s before the sword hand's fastest moment to 0.5 s after it, at *Attack speed ×* 1.4.

### The chain

| | light1 | light2 | light3 | light4 | 1 → 3 done |
| --- | --- | --- | --- | --- | --- |
| Starts at, in the air (10 clicks/s) | 0 | 46 | 92 | 138 | 128 ticks · **2.13 s** |
| Starts at, on the Creep | 0 | 49 | 98 | 147 | 137 ticks · **2.28 s** |

Each cut plays to its end before the next can start, then waits `chainDelay` (10 ticks) on top: 36 + 10 per
link in the air, 36 + 4 hitstop + 9–10 on the Creep. Nothing cancels into the next cut. Target: ~1 s.

### Locomotion

| Measure | Walk (default) | Run (Shift) |
| --- | --- | --- |
| Press → seen | 0 | 0 |
| Top speed | 3.73 m/s | 5.17 m/s |
| Time to 95 % of top | 0.083 s | 0.083 s |
| Time to stop (5 %) | 0.067 s | 0.083 s |
| Foot slide while planted (median) | 0.53 m/s (14 % of body speed) | 0.65 m/s (13 %) |

Turning (`turnRate` 18 rad/s, no smoothing beyond it): 90° in 0.100 s, a 180° reversal in 0.183 s, a 173°
mouse flick with *Turn with mouse* on in 0.167 s — about 900–1040°/s, first change on tick 0. The default
does not face the mouse at all.

### Hit feedback

| | Now |
| --- | --- |
| Hitstop | global (both bodies and every other hero and Creep): light 4 ticks, heavy 7 |
| Target during hitstop | frozen, no vibration |
| Flash | light 2 ticks, heavy 3, pink emissive |
| Knockback | none on any target |
| Camera | non-directional trauma noise; light hit 0.15 trauma → 0.011 m offset at the defaults (invisible), heavy 0.35 → 0.06 m; a spring kick on heavy activations whether or not they hit |

### Frame strips

`tests/feel/strips/baseline-*.jpg`, one tick per frame: a light cut into the idle Creep, the finisher into
it, a roll, and a run starting.

## Phase 2 · timing

- **Fixed 60 Hz tick** (`core/fixedStep.js`). Each frame's time goes into an accumulator and comes out as
  whole ticks, at most 6 a frame. The hero is drawn between its last two ticks (`hero.interpolate`), and
  the camera follows that drawn position. Slow motion feeds the accumulator less time, so a tick is always
  1/60 s of game time. `verify.mjs` drives the real frame loop at 60, 120 and 144 Hz: one second is 60
  ticks at every rate, and a light cut is tick-for-tick identical.
- **Per-body clocks** (`core/bodyTime.js`). The hero, each Creep and each dummy has its own clock.
  `hold(n)` during tick T skips the body's next n updates (T+1 to T+n), whether it ran before the hit (the
  attacker) or runs after it (the target, which also holds on T). A frozen body isn't updated at all, so
  its mixer, move and timers all stop. The old whole-world freeze is gone. What's left in `hitstop.js` is a
  finisher's global slow-down (0.5× for 4 ticks after the light4 hitstop).
- **Moves as data** (`CFG.moves.vagrant`, documented at the top of that block in `config.js`). Each move
  has frames (startup, active, recovery, follow-through), hit events (tick, damage share, hitstop,
  knockback, reaction, shake, zoom, flash, vibration, slow-down, poise damage), cancel ticks (combo, roll,
  attack), movement kept per phase, magnetism, an optional lunge, and the clip retime (`anim`, with blend
  in and out). `combat/moveset.js` builds a move on every start, so a change in the lab lands on the next
  swing. **Decision:** the frames are always the config's now. Before, the clip set them and the panel's
  frame sliders did nothing while the model was loaded.
- **Hits on the contact tick.** The arc test runs on every active tick. The first tick it touches a target,
  the resolver applies damage, both hitstops, the reaction, flash, shake and zoom, all on that same tick.
  Checked by `verify.mjs`: light1 strikes on its 5th tick on the Creep and on a dummy.

## Phase 3 · locomotion

- **The hero faces the cursor** on the tick, by default (`aim.faceCursor`, `vagrant.aimTurn` 0 = snap).
  The facing reads the cursor's own direction (`aim.raw`). The aim assist only bends the attack's aim, so
  the hero doesn't twitch toward a target while running. *Face the cursor* off brings back the old
  behaviour (the hero faces its run).
- **Directional running.** Speed is shared out on the angle between the run and the facing: 1 forward,
  0.95 strafing, 0.80 backpedalling. Measured under the scripted playtest: 3.73 / 3.41 / 2.99 m/s. The
  strafe reads 0.91 rather than 0.95 because the cursor's ground point trails the following camera, which
  puts the run about 100° off the facing.
- **No strafe or backpedal clips exist, so the interim is a lower-body twist.** **Decision**, flagged: the
  hips turn toward the run, and Spine, Spine1 and Spine2 turn back by a third each, so the legs run the way
  the body is moving while the chest stays on the cursor. Past 110° off the facing, the legs run backwards:
  the run clip reversed, with the twist measured from the back. The way back is 70°, so it doesn't flicker
  at the boundary. The upper and lower body were already split by bone (trunk and legs actions), so a cut
  thrown on the run plays over running legs.
- **Foot sliding: one approach, everywhere.** The walking clips play at the body's actual speed divided by
  the ground speed they blend to (measured from each clip at load), reversed when running backwards. Root
  motion is not used. Slide by the meter, planted-toe median: forward walk 0.53 m/s (14 %), run 0.56–0.66
  (11–13 %), strafe 0.53 (16 %). That's no worse than the baseline, and it now covers strafing too. A
  stride sweep (0.8, 1, 1.25) found 1 best, and the reading itself is noisy (see Known issues).
- **Sprint** has its own ramp (0.10 s) and, by default, faces its run (`sprintFacing`).
- **Directional roll.** The roll goes the held way, or along the facing when nothing is held. It lasts 22
  ticks, with the body turned into it and snapped back to the cursor on the tick it ends. It's
  invulnerable on ticks 1–12, can cut into an attack from tick 16, and can cancel a cut from the end of the
  cut's active frames. Scripted playtest: all 8 directions relative to the facing go the held way (0° off),
  face the roll, and come back on the cursor. The roll clip is the old one played over 22 ticks instead of
  43.

- **Facing the cursor is a turn, not a snap** (`aim.turn`, `core/turn.js`). The aim has to hold 6° or more
  off the facing for 50 ms before the body starts; the turn then leans up to 900°/s over 50 ms and settles
  into the aim the same way out. Standing still, the body turns at most 150° either way from where its feet
  are planted — past that it has to move, and a running body turns all the way round. Measured on the model
  at 60 Hz: 20° off starts at 50 ms and is done at 117 ms, 90° at 217 ms, 180° while running at 317 ms; a 5°
  wander does nothing at all. An attack still takes the facing at once, and a rate of 0 in the panel is the
  old snap (the Original preset carries it).

## Phase 4 · attacks

| Move | Startup / active / recovery (follow) | Hitstop | Knockback | Combo / roll / attack cancel |
|---|---|---|---|---|
| light1 | 5 / 2 / 12 (6) | 4 | 0.4 m | 8 / 7 / 9 |
| light2 | 4 / 2 / 12 (6) | 5 | 0.5 m | 7 / 6 / 8 |
| light3 | 6 / 2 / 14 (6) | 6 | 0.8 m | 9 / 8 / 10 |
| light4 (finisher) | 10 / 3 / 20 (8) | 10, then 0.5× for 4 | 1.6 m | – / 13 / 16 |
| kick | 7 / 3 / 16 (6) | 7 | 2.2 m | – / 10 / 12 |
| lunge (hold) | 10 / 4 / 16 (6) | 9 | 1.4 m | – / 14 / 18 |
| spin | 8 / 9 (hits on active ticks 0, 3, 6) / 16 (6) | 2, 2, 3 | 0.3, 0.3, 1.2 m | – / 17 / 22 |

- **Retime, not re-keying** (no Blender). Each cut's clip is laid onto its frame data in three segments:
  - **Startup** plays from `windup` seconds before the strike to just before it, eased *out*, and holds
    the anticipation pose for its last 25–40 %.
  - **Active** plays the strike `span` (0.10–0.14 s of clip), stepped *on twos* and led, so the blade is
    already through on the contact tick.
  - **Recovery** plays 85 % of the follow-through, eased *out*, then blends to running over 5–6 ticks.
  The strike is still found the old way, as the sword hand's fastest moment in the clip. The spin and the
  roll are single motions, played as shares of their clip.
- **Blends:**
  - into a cut: 1 tick (light1, kick, lunge, spin) or 2 ticks (light2–4);
  - cut to cut: a 2-tick crossfade from the last cut's pose;
  - out to running: 5–6 ticks;
  - running itself: unchanged.
- **Buffer and cancels.** A press waits 10 ticks (attacks) or 8 (roll), and its buffer doesn't run down
  while the hero is in hitstop. The next cut comes out on the first tick after the hitstop on a hit, or on
  the move's combo tick on a whiff. Movement input breaks out of the follow-through. The old queue of three
  presses and the 10-tick breath between cuts are gone (the breath is still a slider, set to 10 in
  Original).
- **Magnetism.** At the start of every cut, the nearest enemy inside the move's cone (70–90°, 3–3.8 m)
  takes the aim, and the hero steps up to 0.7–0.9 m toward it. The lunge (hold attack for 14 ticks) leaps
  at the nearest enemy in a 60° cone within 7 m and stops 1.4 m short. Playtest: from 5.5 m it closed
  3.75 m and hit.
- **Escalation:** hitstop goes 4 → 5 → 6 → 10, shake 5 → 6 → 8 → 14 cm, zoom 0 → 0 → 1 → 4 %, and the
  finisher adds the slow-down.
- **Snap facing on frame 0:** every move takes its aim on the tick it starts.

## Phase 5 · hit feedback

All of this lands on the hit tick, and none of it is a particle:

- **Hitstop** freezes the attacker and the target. The target **vibrates** along the blow while frozen,
  flipping side every tick and fading to 40 %; the attacker holds still.
- **The target's reaction** (`combat/react.js`, the Creep's `takeHit`):
  - a full-white **flash** for the event's 2 ticks, then a 2-tick fade;
  - a **squash pop** (8 %, settling over 6 ticks);
  - a **lean** away from the cut;
  - the Creep's hit clip as an **additive flinch** over whatever it is doing. It starts 0.12 s in, so tick
    0 already shows it, and the pose is applied on the hit tick even though the body is about to freeze.
- **Poise** (15, back at 20 a second) decides whether a hit also interrupts the Creep. A light cut spends
  10, so the second cut of a chain stops its swing or its walk. Every hit shows a reaction regardless.
- **Knockback** is carried out when the target's hitstop ends, eased over 6 ticks and divided by the
  Creep's mass. Measured: light1 (hitstop 4) shoves on tick 5. The finisher (hitstop 10) holds the Creep
  still through tick 20, then moves it 1 m over ticks 21–27.
- **Camera** (`camera/punch.js`): a directional shake along the attack, swinging back past centre and
  dying as (1 − t)², and a zoom punch that eases back over 14 ticks. *Screen shake (accessibility)* scales
  both.
- **The Creep's swing now lands on the hero**, at 45 % of the swing, inside its reach and in front. The
  roll's invulnerable ticks take it whole. Otherwise the hero flashes, freezes for 6 ticks, drops its move
  and is shoved 0.8 m. There's no damage yet (health is M5).
- **The ground answers every one of them** (`vfx/groundForce.js`). A blow that only moves the body it hit
  reads light; a heavy one reads heavy because the world takes it. So each impact — a cut landing on an
  enemy, an enemy's blow landing on the hero, that blow stopped on the guard, a body going down — pushes one
  ring of force into the turf at the point it lands: the blades inside it bend away and spring back, the
  ground smoke is shoved out along it (`stirImpact`, one stamp), and a breath of dust comes up off the
  grass. It runs on the world's clock, so the ring opens while the two bodies are still frozen — the pause is
  the blow stopping, and this is what it costs. Weight is told only by force, never by more effects: a light
  cut reaches 1.96 m with a 0.47 bend, a blocked blow 2.91 m with 0.72 (the blade is stopped dead, so all of
  it goes into the turf), a Creep going down 5.24 m with 1.21 and a second, wider ring as it spreads. The
  canopies take it too: the hub's trees and bushes read the same gust field. `node
  .nullrouter/tools/ground-ring-check.mjs` plays all four and checks the ring, the gusts and the smoke.

## Phase 6 · the tuning lab

`src/ui/feelLab.js` builds the feel groups at the top of the panel:

- presets: Snappy, Original, the B swap, export, load, and reload of `presets/feel/*.json`;
- global multipliers and toggles;
- overlays: meters with the input buffer, hitbox, and hurtboxes (one instanced mesh, drawn only when on);
- Vagrant movement;
- Creep reaction;
- one group per move, with a live timeline canvas.

Panel widgets now find their CFG value by path on every read and write, so they stay bound after a preset
replaces the objects or arrays they point into. Settings are version 15: a save from before the pass drops
every timing it carried, because each meant something different then. `TUNING_GUIDE.md` covers every
parameter.

**Decision:** *Original* is the old feel rebuilt inside the new system, not the old code kept alongside
it:

- cuts 12 / 5 / 19, played to the end;
- 10-tick breath between cuts;
- hitstop 3 / 6;
- no shove, shake, reaction or slow-down;
- pink flash;
- 43-tick roll;
- the hero faces its run.

On the Creep it chains every 48 ticks; the baseline was 49. The one difference is that its hitstop
freezes the two bodies, not the world.

## Phase 7 · verification

`tests/feel/verify.mjs`, 26 / 26 passing:

| Check | Result |
|---|---|
| Frame data, 7 moves | Each move's first active tick, active count and free tick match its config |
| Contact tick | light1 strikes on tick 5 on the Creep and on a dummy |
| Reaction | Flash 0, pose 0 ticks after the hit, on both. Creep shove on tick 5 (hitstop 4) |
| Buffered cut on a whiff | light2 on tick 9 (combo cancel 8) |
| Roll cancel | On tick 8 (roll cancel 7) |
| Stale press | A press older than its 10-tick buffer is dropped |
| Cut into cut on a hit | light2 on tick 10 = contact 5 + hitstop 4 + 1 |
| Roll invulnerability | Ticks 1–12. A swing inside is dodged, one outside lands |
| Fixed tick | 60 ticks a second at 60, 120 and 144 Hz; the move is identical tick for tick |
| Press → seen | slash 0, roll 0, kick 0, move 0 |
| Presets | B goes to Original (light1 startup 12) and back |
| Page errors | None |

Scripted playtest (`tests/feel/playtest.mjs`):

| Item | Result |
|---|---|
| Circle round the cursor | Facing within 1.1° of the cursor throughout (sub-tick) |
| Strafe / backpedal | 3.41 / 2.99 m/s against 3.73 forward (0.91× / 0.80×) |
| Roll × 8 | Every direction 0° off, faces the roll, back on the cursor |
| Full combo, dummy and Creep | 4 cuts, 8 hits each, every reaction at 0 / 0 ticks, light1 → end of light4 in 77 ticks (1.28 s) |
| Combo → roll | The roll comes out on light2's roll cancel, 6 ticks after the press |
| Lunge | 1 hit, closed 3.75 of 5.5 m |
| Spin | 3 hits, all on the dummy its travel carried it to (it travels 2.5 m in its startup) |
| Kick | 1 hit, reaction 0 / 0 |

### Before and after

| | Before (Phase 0) | After | Target (Phase 1) |
|---|---|---|---|
| Hit → first visible reaction, light cut on the Creep | never. First flinch 147 ticks into a chain | **0 ticks** (flash and pose) | 0–1 |
| Hit → shove | never | when hitstop ends (tick 5 for light1) | after hitstop |
| Press → seen: slash / roll / kick / move | 0 / 0 / 1 / 0 | 0 / 0 / 0 / 0 | ≤ 1 |
| light1 / light2 / light3 | 12/5/19 each | 5/2/12 · 4/2/12 · 6/2/14 | 5/2/12 · 4/2/12 · 6/2/14 |
| Finisher (light4) | 12/5/19 | 10/3/20 | 10/3/20 |
| Kick | 10/5/19 | 7/3/16 | 7/3/16 |
| Spin | 28/70/17, once per target | 8, 3 hits × 3 ticks, 16 | 8, 3 × 3, 16 |
| Roll | 43 ticks, no invulnerability, no attack out | 22, invulnerable 1–12, attack from 16 | 22, 1–12, 16 |
| Earliest roll out of light1 | tick 18 | tick 8 | end of active |
| Chain on the Creep, light1 → light3 done | 137 ticks (2.28 s) | 45 ticks (0.75 s) | ~1 s |
| Chain on the Creep, light1 → finisher done | — | 77 ticks (1.28 s) | — |
| Hitstop | whole world, 4 / 7 | per body, 4 → 5 → 6 → 10, kick 7, spin 2/2/3 | same |
| Turn to the mouse | ~1000°/s, off by default | on, instant (168° in one tick) | instant |
| Time to top / stop | 0.083 / 0.067 s | walk 0.067 / 0.050 s, run 0.100 / 0.067 s | 0.06–0.10 / 0.05–0.08 |
| Strafe / backpedal | – | 0.91× / 0.80× measured | 0.95 / 0.80 |
| Foot slide (planted toe, median) | 0.53 m/s walk, 0.65 run | 0.53 walk, 0.56–0.66 run, 0.53 strafe | lower (not met) |
| Draw calls near the Creep | 209 | 213. Same meshes drawn; the difference is camera framing | no increase |
| Simulation cost | 0.74 ms a tick | 0.64 ms a tick | – |

`measure.mjs` counts a phase in the ticks it was showing at the end of each tick, so its "startup" column
reads one under the config (4 for 5). Its results are in `tests/feel/results/after.json`, next to
`baseline.json`. The `after-*.jpg` frame strips are next to the `baseline-*.jpg` ones in
`tests/feel/strips/`. Frame rate can't be judged here: the harness renders through software GL. Draw calls
and the time per tick are the performance numbers.

## Animation shopping list (for the Claude session doing the Tripo and Mixamo work)

Mixamo, onto the existing Vagrant rig (`assets/vagrant/vagrant.glb`):

- **Without Skin**, 30 fps, **In Place**, FBX;
- put them in `assets/vagrant/anims/`;
- add the file names to `CFG.vagrant.model.clipFiles`.

Mixamo's terms allow its animations in commercial games (not redistributed as raw files). That's from
memory; check the current terms when downloading.

| Clip (Mixamo search) | Role | Priority |
|---|---|---|
| "Strafe Left" and "Strafe Right" (the sword-and-shield or standard run set, matching the run's pace) | strafe | high |
| "Running Backward" / "Jog Backward" | backpedal | high |
| "Jog Forward Diagonal" left and right, "Jog Backward Diagonal" left and right | 8-way (optional) | low |
| "Standing Dodge Backward", "Standing Dodge Left", "Standing Dodge Right" | directional roll or dodge (only if the turned roll reads wrong) | low |
| A short upper-body "Hit Reaction" for the Creep (on the Creep's own rig, In Place) | a lighter flinch than "react large gut" | low |

When the strafe and backpedal clips land, the locomotion needs a 4-way directional blend to replace the
twist. **That isn't built yet**: the code plays only the forward clips today.

### Attacks (2026-10-29: the user wants attacks that look a lot better; top priority)

The current attack clips are generic one-off "standing melee" swings: each starts and ends in a neutral
stance, so a chain of them reads as three separate moves, not a combo. Get one-handed sword clips that
flow into each other. The Vagrant holds a one-handed 0.95 m blade with an empty off hand, so avoid
two-handed "Great Sword" clips (the left hand grips air) and check that "Sword And Shield" clips don't
hold the left arm up for a shield that isn't there. The names below are Mixamo searches: take whatever
is closest.

Same settings as above (Without Skin, 30 fps, **In Place**), plus **Character Arm-Space** raised until
the sword arm clears the body. Leave **Overdrive** at default: the game sets the speed itself.

| Clip (Mixamo search) | Role | Priority |
|---|---|---|
| "Standing Melee Combo Attack Ver. 1" / "Ver. 2" / "Ver. 3" (pick the one with three clean one-handed cuts) | light1–light3 from one clip: each move takes its own stretch with `anim.within` | high |
| "Sword And Shield Slash" (all variants) | single cuts, if the combos don't work out: light1, light2 | high |
| "Sword And Shield Attack", "Sword And Shield Power Up" | light3 overhead / downward | medium |
| A spinning one-handed slash ("Sword And Shield Spin", "Standing Melee Attack 360") with the blade held out | light4 finisher | high |
| A leaping one-handed strike ("Sword And Shield Jump Attack", "Jump Attack") | heavy lunge | medium |
| A front kick or shove that keeps the sword arm still | kick | low |

**Wiring them in** (this session or the next): add the file names to `CFG.vagrant.model.clipFiles` and
map them in `CFG.vagrant.model.clips`. For a combo clip, point light1–3 at the same clip and give each
move `anim.within: [start, end]` (shares of the clip) around its own cut. The strike is found inside that
stretch when the model loads, so a `within` change needs a reload. Then retune `windup` and `follow`
against `node tests/feel/strip.mjs`. The frame data doesn't change, and `tests/feel/verify.mjs` must stay
at 26/26.

## Known issues

- **Strafing is a twist, not a strafe clip.** At a pure 90° strafe the hips turn a full 90° under the
  chest. It reads at play distance but not up close. Backpedalling is the forward run in reverse.
- **Foot slide is no better than before.** It's now consistent across strafe and backpedal, but the meter
  is noisy: on some runs a 2.5 s run never gathers 0.5 s of planted samples, and it reads null.
- **The roll clip plays twice as fast** (22 ticks against 43). If it looks hurried, raise *Roll (ticks)*,
  or use the dodge clips on the list.
- **Creep vibration is small** for its 4.5 m body (3.5–7 cm). Raise *Vibration ×* if it doesn't read.
- **The spin travels 2.5 m in its startup**, so it hits what it arrives at, not what it started next to.
  *Step in* on the spin changes that.
- **Original is an approximation**: per-body hitstop, not a world freeze.
- **The hero has no health** (M5). A landed Creep swing flashes it, freezes it, stuns it for 8 ticks and
  shoves it.
- **The stand-in body** (no model loaded) runs the new frame data, but only the rigged model was checked
  by eye-free tests.
- **Not committed.** At the owner's request the work is staged, not committed per phase as the brief
  asked.

## The five parameters to tweak first

1. **`feel.snappiness`**: the overall tempo.
2. **The cuts' hitstop** (`moves.vagrant.light1–4.hits[0].hitstop`, or `combat.hitstopScale` for all of
   them): the weight of each cut.
3. **The cuts' `anim.windup` and `anim.hold`**: how the swing reads, and how much threat the wind-up
   carries.
4. **`cancel.combo` with `input.bufferTicks.attack`**: the rhythm of the chain.
5. **`creep.react.poise`**: how often a hit takes the Creep out of what it's doing.
