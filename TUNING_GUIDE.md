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

### Feel · ground force

Every impact puts one ring of force into the turf where it lands — a cut landing on an enemy, a blow landing
on you, that blow stopped on the guard, a body going down. The blades inside the ring bend away from the point
and spring back, the ground smoke is shoved out along it, and a little dust comes up off the grass. The ring
runs on the world's clock, so it opens while the two bodies are frozen in hitstop. The same gust field bends
the trees and bushes, so canopies answer a body dropping in the grass too.

| Control | What it does | Default |
|---|---|---|
| Ground answers blows | The whole effect on or off | on |
| Force × | Multiplies every kind of impact at once | 1 |
| Ring reach × / radius (m) | How far the ring reaches, before the weight opens it a little further (a heavy impact reaches about half again as far as a light cut) | 1 / 2.6 |
| Grass bend | How far the blade tips bend at force 1 (the gust's own pulse springs them back) | 0.55 |
| Smoke shove | The share of the ground smoke's own shove a ring is given: a light cut carries the smoke about 10 cm at 1 m out, a body going down about 0.5 m | 0.7 |
| Dust puffs | How many puffs come up at force 1, on the ring's inner edge, drifting outward | 2 |
| Force · cut landing / heavy cut | A light cut, and the finisher and the string's release | 0.85 / 1.7 |
| Force · blow on you | An enemy's swing landing on the hero | 1.0 |
| Force · blow blocked | The same swing stopped on the guard: the highest of the three, because a stopped blade's force all goes into the turf | 1.3 |
| Force · body going down | The blow that kills a Creep. The heaviest ring in the fight | 2.2 |

Force also sets the second, wider ring a heavy impact pushes (`ground.wide`, as `[radius ×, force ×]`): at
1.55 × the radius and 0.45 × the bend, the thump running out through the field.

### Feel · overlays

These are the meters with the input buffer (bottom left), the hitbox arc, and the hurtbox rings. A ring
turns cyan while the hero can't be hit. **P** pauses, **.** steps one tick, and `Feel meters` has buttons
for the same.

### Feel · turning

| Control | What it does | Default |
|---|---|---|
| Turn rate (°/s) | Top speed of the body's turn to the cursor. 0 snaps to it on the tick, as it used to | 900 |
| Deadzone (°) | The aim has to be this far off the facing before a turn starts at all; inside it a turn already running still finishes | 6 |
| Delay (ms) | How long the aim has to hold outside the deadzone before the body starts | 50 |
| Ease in and out (s) | The turn leans up to the rate and settles into the aim over this | 0.05 |
| Free cone standing (°) | Standing still, the body turns at most this far either way from where its feet are planted; past that it has to move, and running turns it all the way round | 150 |

The turn is `aim.turn` (`core/turn.js`) and it travels in the feel presets, so **B** on the Original preset
gives the snap back. An attack still takes the facing at once: the cut goes where the cursor is. The feel
meters' turn reading (bottom left) is the delay plus the turn in milliseconds, so this is visible as it plays.

### Feel · Vagrant movement

| Control | What it does | Default |
|---|---|---|
| Face the cursor | Off, the body faces where it runs, and only an attack turns it | on |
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
From behind it lands as ever. The pose (`vagrant.model.guard`) is the sword arm alone (shoulder to fist) of the
opener's clip at `at` 0.55, laid over the running body (the fist down at 1.62 m — chest height on the 2.3 m body
— and 0.5 m ahead), with the fist turned so the blade lies along `point` [1, 0, 0.2]: flat, across to the left, a
little forward. No new clip; any clip and time can be tried, and `.nullrouter/tools/guard-pose.mjs` reads the
resulting fist and blade without a browser.

### Look · sword trail and attack stance

Not in the panel; in `src/config.js`.

| Setting | What it does | Default |
|---|---|---|
| `vfx.bladeTrail` | The ribbon the blade sweeps through a cut's active frames and its first `follow` ticks of recovery, from `from` of the blade to the tip, each sample lasting `life` s. Swung round the chest between ticks so a one-tick strike still reads as an arc. Hangs through hitstop. `skip` lists moves with no blade (the kick) | on, 0.14 s, 5 ticks |
| `vagrant.model.plant` | Body speeds (m/s) between which a cut stops taking its own legs and hips (stance, the hips' turn into the swing) and leaves the legs running | 1.2 – 3 |

## The deck, the shrine and the edge of the summit

None of this is on the tuning panel yet: it is in `src/config.js`, in three blocks.

| Setting | What it does | Default |
|---|---|---|
| `cards.handSize` | Cards held *besides* the base card, so a full hand is the base plus this | 3 |
| `cards.drawSeconds` | Seconds between draws once the fight is joined. Putting a card back restarts it | 30 |
| `cards.deckSize` | How many of the pool a deck is built from; the shrine screen insists on exactly this | 20 |
| `cards.seed` | The shuffle. Same base, same cards, same seed is the same deck | 7 |
| `altar.x` / `altar.z` | Where the shrine stands on the summit — the open field at the bottom right, clear of the tree line | 7.0, 3.0 |
| `altar.yaw` | Which way the figure looks; left off, it faces the middle of the summit | atan2(−x, −z) |
| `altar.clearance` | The open ring past the plinth's edge that nothing standing keeps: no bush, boulder, slab or tombstone. Grass is not held back by it | 4.4 |
| `altar.scale` | The figure's own multiplier: `island-kit/glb/statue.glb` is 2.6 m tall, so 4.6 is twelve, plinth and all | 4.6 |
| `altar.stationDistance` | How far out in front the menu's camera stands to look at it | 16 |
| `altar.reach` | How close a body has to be for the shrine to offer itself | 7 |
| `altar.glow` | The ring of light at the robe's hem | `#f0a850` |

The figure's plinth is `0.36 · scale + 0.55` metres across, and that one number is what the rest of the
summit reads: `layout.js`'s `altarSpot()` holds the ground level over it, keeps every bush, rock, slab and
marker out of the plinth *and* out of the `clearance` ring beyond it — so the figure stands alone in grass
rather than in a clump of bushes — and gives the blade layer a bare patch exactly the plinth's size, so the
grass stands right against the stone instead of a clearing being cut round it. Move the shrine and all of
that follows.
| `camera.edgeHold.inset` | Metres of slack on top of the frame's own reach, keeping the lip out of shot | 0.6 |
| `camera.edgeHold.enabled` | Off, the camera follows a body over the edge again and the lip comes into frame | true |

The pools answer a blow in this order: the Creep's swing (`CFG.creep.damage`, 11) less the deck's `def`,
then armour, then health. `cards/pool.js` is the shelf — thirty cards, four base cards — and every card in
it carries at least one minus, which `node .nullrouter/tools/cards-check.mjs` holds it to.

What a card is worth is summed in `cards/stats.js` as three lines — the base card's `from`, the hand's `add`
and the `total` the fight plays — so a card's numbers are edited in `cards/pool.js` and nowhere else. The
base cards' own lines (`stats: { hp, atk, speed, def, armor }`) are the floor of every run: `speed` is a
multiplier on the vagrant's paces, `atk` is in the same units the moves were authored at (10 is ×1.00 on
every cut), and `def` is taken off each blow before either pool.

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
