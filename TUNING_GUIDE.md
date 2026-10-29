# Tuning guide

How to tune the combat and movement feel. Everything here is live: open the lab with the backtick key and
change a value, and it applies on the next tick, or on the next swing for a move. All timings are 60 Hz
ticks (1 tick = 16.7 ms) unless they say seconds. The numbers behind each default are in
`FEEL_RESEARCH.md`, and the measurements are in `FEEL_NOTES.md`.

## Tweak these first

1. **Snappiness** (`Feel · global`). This divides every startup and recovery, but not the active frames, so
   reach and hits stay as tuned. At 1.15 everything is a touch quicker and the timings keep their
   proportions. Use it to find the overall tempo before you touch single moves.
2. **Each cut's hitstop** (`Feel · move · Light N` → `Hit · hitstop`). This is the weight of the hit. The
   shipped escalation is 4 → 5 → 6 → 10. Keep each cut a little heavier than the one before, and keep the
   finisher clearly heavier than the rest.
3. **Each cut's wind-up and hold** (`Clip · wind-up`, `Hold anticipation`). These decide how much of the
   clip's wind-up plays, and how long the pose before the strike is held. A shorter wind-up looks faster
   but carries less threat. A longer hold makes the strike read harder.
4. **The chain's rhythm** (`Cancel · combo` and `Buffer · attack`). On a whiff, the combo cancel tick is
   when the next cut may come out. On a hit, the next cut can come out as soon as the hitstop ends. The
   buffer is how early a click may come and still count.
5. **Creep poise** (`Feel · Creep reaction`). How many hits it takes before the Creep is knocked out of
   what it is doing. Every hit shows a reaction regardless of poise; poise only decides whether the hit
   also interrupts it.

Press **B** to swap between your tuning and **Original** (the game before the pass). Press it again to come
back.

## The groups

### Feel · presets

| Control | What it does |
|---|---|
| Snappy / Original | Loads the shipped feel, or the old one rebuilt in the new system |
| A/B (B) | Swaps between your current tuning and Original. The swap is never saved |
| Export feel JSON | Downloads `custom.json` with only the feel branches (moves, movement, buffers, feedback, reactions). Put it in `presets/feel/` to keep it in the repo |
| Load feel JSON… | Applies a feel file from disk |
| Reload files | Fetches `presets/feel/*.json` again, so a file edited by hand applies without a restart (`custom.json` wins if it exists) |

To regenerate `presets/feel/snappy.json` and `original.json` after you change a default in code, run
`node tests/feel/presets.mjs`.

### Feel · global

| Control | What it does |
|---|---|
| Snappiness × | Divides every startup and recovery |
| Hitstop × / Shake × / Knockback × / Vibration × / Zoom punch × | Scale those kinds of feedback for every move |
| Screen shake (accessibility) | The player's own slider, from 0 to 1, applied over every camera shake and zoom |
| Game speed | 25 %, 50 % or 100 %. Ticks keep their length, and fewer of them run each second |
| Toggles | Switch each kind of feedback off for every move: hitstop, vibration, flash, knockback, squash, enemy reaction, camera shake, zoom, finisher slow-down. Interpolation draws the hero between ticks on screens faster than 60 Hz |
| Flash fade | Ticks the flash takes to fade after its full-white ticks |
| Vibrate flip | How many ticks the target holds on each side of its shake |
| Knockback (ticks) | How long the shove takes, eased out |
| Squash amount / ticks | The size of the pop on the hit tick, and how long it takes to settle |

### Feel · overlays

These are the meters with the input buffer (bottom left), the hitbox arc, and the hurtbox rings. A ring
turns cyan while the hero can't be hit. **P** pauses, **.** steps one tick, and `Feel meters` has buttons
for the same.

### Feel · Vagrant movement

| Control | What it does | Default |
|---|---|---|
| Face the cursor | Off, the body faces where it runs, and only an attack turns it | on |
| Aim turn (°/s) | How fast the body turns to the cursor. 0 snaps to it on the tick | 0 |
| Run turn (rad/s) | How fast the body turns to its run when it isn't facing the cursor | 30 |
| Accelerate / Stop (s) | Time to full speed and to a stop | 0.07 / 0.06 |
| Sprint accelerate (s) | The sprint's own ramp | 0.10 |
| Strafe / Backpedal speed × | Shares of the forward pace at 90° and 180° off the facing, blended on the angle between | 0.95 / 0.80 |
| Sprint faces | Run: the sprint turns the body to its run. Mouse: the body stays on the cursor | Run |
| Leg twist (ticks) | How fast the legs turn toward the run under the chest | 3 |
| Legs run backwards past (°) | Past this angle off the facing, the legs play the run in reverse | 110 |
| Run pace × | The walking clips' speed. The body's speed follows it, so the feet stay planted | 1.45 |
| Stride swing × / Knee swing × | Widens each thigh's (and knee's) swing past the clip's own, for a longer stride. The planted foot's speed is measured with it, so the body runs faster to match: 1.4 / 1.1 runs at 4.98 m/s against 3.73 at 1 / 1. Costs some foot slide on strafes | 1.4 / 1.1 |
| Stride match × | Trims the playback rate if the feet slide (`node tests/feel/slide.mjs <value>` measures it) | 1 |
| Roll (ticks) / distance | How long and how far the roll goes | 22 / 3.8 m |
| Roll untouchable from / to | The roll's invulnerable ticks | 1 – 12 |
| Roll → attack from | The tick the roll may cut into an attack | 16 |
| Roll through (`vagrant.roll.through`) | The roll passes through enemies; walls and props still stop it. One it ends inside, it carries on out of the far side at the roll's pace | on |
| Buffer · attack, kick, spin, roll | How many ticks a press waits to be used. The buffer stops counting down while the hero is in hitstop | 10 / 10 / 10 / 8 |
| Hold for lunge | Ticks the attack key has to be held before the lunge comes out. With the queue on, it comes out after the cut playing ends | 14 |
| Breath between cuts | A forced pause after a move before the next attack. Original has 10 | 0 |
| Combo window (s) | How long after a cut ends the chain stays on its next cut | 0.3 |
| Cuts play to the end (queue) | On: every attack plays to its end, and a press during one waits in a queue and comes out the tick it ends. Off: presses cut in on each move's cancel windows | on |
| Queue depth | How many presses wait. More presses than this run out of their buffer | 2 |
| Roll cancels anything | The roll cuts any move on the tick it's pressed (not while stunned or on cooldown) and empties the queue | on |
| `combat.openers` | A new chain opens on one of these at random, never the same one twice running | light1, light2, light3 |

### Feel · Creep reaction

| Control | What it does | Default |
|---|---|---|
| Poise / Poise back | Hit poise the Creep can take before a hit interrupts it, and how fast that poise comes back each second | 15 / 20 |
| Mass | Divides every shove | 1.6 |
| Lean / Lean back | How far it leans away from the cut on the hit tick (radians), and how many ticks it takes to come back | 0.22 / 10 |
| Flinch starts at / weight | Where in the hit clip the additive flinch starts (so tick 0 already shows it), and how strong it is | 0.12 s / 0.9 |
| Held · flinch, stagger | How long an interrupting hit holds it in its reaction | 14 / 28 |
| Swing lands at | When in its swing the Creep strikes the hero | 0.45 |
| Hero hitstop | How long the hero freezes when the Creep's swing lands | 6 |

### Feel · move · *each move*

The timeline at the top is drawn to scale: amber startup, red active, grey recovery, with the lighter grey
being the follow-through. White ticks are hit events. Coloured bars start at each cancel tick: **c** combo,
**r** roll, **a** any other attack. The yellow line shows where the move is while it plays.

| Control | What it does |
|---|---|
| Startup / Active / Recovery | The frame data. The hit lands on the move's `startup`-th tick, counting the press tick as 1 |
| Follow-through | The last ticks of the recovery, where pressing a direction breaks out into running |
| Cancel · combo / roll / other attack | The tick from the move's start each kind of action may cut in. If the cut connected, the combo cancel opens as soon as its hitstop ends instead |
| Damage, Reach, Arc, Step in | The usual |
| Magnet range / cone / most | At the start of the move, the hero snaps its aim to the nearest enemy in the cone and steps up to *most* metres toward it. The lunge uses the gap to the target instead, stopping 1.4 m short |
| Run kept · startup / active / recovery | How much of the run the body keeps in each phase (0 roots it) |
| Hit · at | The active tick the event opens on. The spin has three |
| Hit · hitstop | Both bodies freeze for this many ticks |
| Hit · knockback | Metres the target is shoved once its hitstop ends |
| Cut flows into next (ticks) | A queued cut starts this many ticks before the last one ends, as a lead in front of its startup; its strike lands on the same tick, and the arm travels out of one cut into the next over the lead and the startup (0 stops, then snaps) |
| Hit · reaction | Flinch, stagger or launch: how long an interrupting hit holds the target |
| Hit · shake / shake ticks | The camera's jolt along the blow, in metres |
| Hit · zoom | A share of the field of view to punch in. Keep it to heavy hits |
| Hit · flash | Ticks of full white on the target |
| Hit · vibrate | Metres the target shakes along the blow while it's frozen |
| Hit · slow-down scale / ticks | A global slow-down after the hit (the finisher uses 0.5 × for 4 ticks) |
| Hit · poise damage | How much of the target's poise the hit spends |
| Clip · wind-up / follow / strike span | Which stretch of the clip plays: *wind-up* seconds before the strike (the moment the sword hand moves fastest), *follow* seconds after it, with *span* seconds of it across the active frames |
| Clip · active from / to | For the spin: the shares of its clip the active frames play |
| Hold anticipation | The share of the startup spent holding the pose just before the strike |
| Startup ease / Recovery ease | How the clip is played through those phases. *Out* gets there fast and eases in |
| Step · startup / strike / recovery | A new pose every N ticks. 2 plays the phase on twos, and the strike is led, so the blade is already through on its first tick |
| Lead · strike | Ticks the strike is played ahead, so a smooth strike has the blade part-way through on the contact tick, the pose hitstop holds | 1 |
| Follow-through played | How much of the clip's follow-through the recovery plays before it blends out |
| Blend in / out | Ticks to blend into the move, from running or from the last cut's pose, and back out to running |

### The string (attack key held)

Holding the attack key `combat.stringHold` (18) ticks throws the string once per hold: the click's cut comes
out as ever and the string follows the tick that cut's active frames end. K throws it straight away.
In `src/config.js`, `moves.vagrant.special`. The startup (22 ticks) is the slow draw; `anim.hold` 0.4 holds
its last share still (the pause). The active frames (5) are the skip: `move.distance` 6 m with
`during: 'active'`, through enemies (`phasing: 'enemies'`), untouchable over `invuln`. Every body passed takes
the light `hits[0]` cut, which freezes nobody. `release.after` (12) ticks after the skip, every body it cut is
struck again with the `release` event: damage ×2.4, hitstop 12, shake 0.2, zoom 0.06, slow-down 0.4× for 8.

### Feel · guard (right button held)

`vagrant.block`: up over `raise` (4) ticks, stops blows from `holdFrom` (3) ticks up, `move` 0.45 of the pace
and no sprint, `arc` 150° in front. A stopped blow: no stun, `hitstop` 4, `push` 0.3 m, `flash` 2 ticks white.
From behind it lands as ever. The pose (`vagrant.model.guard`) is the sword arm alone (shoulder to fist) of the finisher's clip at
`at` 0.26, laid over the running body (the fist at 1.85 m, 0.7 m ahead), with the fist turned so the blade lies along
`point` [1, 0, 0.2]: flat, across to the left, a little forward. No new clip; any clip and time can be tried.

### Look · sword trail and attack stance

Not in the panel; in `src/config.js`.

| Setting | What it does | Default |
|---|---|---|
| `vfx.bladeTrail` | The ribbon the blade sweeps through a cut's active frames and its first `follow` ticks of recovery, from `from` of the blade to the tip, each sample lasting `life` s. Swung round the chest between ticks so a one-tick strike still reads as an arc. Hangs through hitstop. `skip` lists moves with no blade (the kick) | on, 0.14 s, 5 ticks |
| `vagrant.model.plant` | Body speeds (m/s) between which a cut stops taking its own legs and hips (stance, the hips' turn into the swing) and leaves the legs running | 1.2 – 3 |

## Adding a character

The pieces that run a move are character-agnostic:

- `combat/moves.js` runs a move.
- `combat/moveset.js` builds a move from config: `createMoveset('<name>')` reads `CFG.moves.<name>` and
  `CFG.<name>.roll`.
- `combat/resolve.js` resolves a hit event.
- `combat/react.js` handles a target's shake, pop, lean and shove.
- `core/bodyTime.js` is each body's clock.

For a new hero:

1. Add a `CFG.<name>` block with the movement fields `CFG.vagrant` has (accel, decel, turn, strafe and back
   speeds, twist, roll).
2. Add `CFG.moves.<name>`, one entry per move, in the shape the Vagrant's use.
3. Point the model at its clips, as `CFG.vagrant.model.clips` does. Clip timing comes from each move's
   `anim`, so nothing is timed in code.
4. In `main.js`, build it with `createHero(rig, CFG.<name>, { moveset: createMoveset('<name>'), … })`.
   Today `characters/hero.js` binds the Vagrant's keys (the four-cut chain, hold to lunge, spin, kick). A
   hero with a different move list needs its own `act()` there.

For a new enemy: give it `position`, `radius`, `height`, `time: createBodyTime()`, `react:
createReaction(<visual node>)`, and a `takeHit()` that calls `react.hit()`. Then copy `CFG.creep.react`
for its poise and reaction. `combat/creeps.js` is the worked example.
