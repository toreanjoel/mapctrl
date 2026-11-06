# MapCtrl Base Spec

Oct 20, 2026 · @Torean Joel

## Overview

MapCtrl is a real-time, top-down, Hades-style co-op action game for 1–2 players, built first as a single test room where movement and attacks are tuned until they feel right. This spec is the reference for everything in that room: characters, enemy, environment, effects, asset pipeline and the test scene. Every number is a starting value to tune unless marked **LOCKED**.

**Pillars**

- **Feel first.** Movement, attacks, hitstop and screen shake are tuned before any game systems are added.
- **Readable from above.** Every character has a unique top-down silhouette, every player has a team color, every enemy attack is telegraphed.
- **Co-op roles that need each other.** The Warden holds the line, the Binder pins enemies down, the Vagrant cleans up.
- **Stylized, never realistic.** Hand-painted, cel-shaded 3D with chunky shapes and flat colors.

**Feel references:** Death's Door is the main reference for how the game plays: committed attacks, a dodge roll and short punish windows. Hades sets the bar for speed and responsiveness, and No Rest for the Wicked for weightier blocking and rolling. The test scene exists to tune toward these by playing, not by guessing numbers.

**In scope now:** one test room, three heroes, one enemy, placeholder-to-final asset swap.

**Not in scope yet:** rooms beyond the test room, runs, bosses and presence (fear/boldness). These return once
the core feel is locked. The card layer (augment/deduct cards) came back early in phase 9 — the base card, the
pool, the deck and its clock are in the room; objectives, rounds, drops and card VFX are still to come.

**How to use this doc:** change a value here first, then in the build, and log it in the changelog at the end.

## Art direction and shared rules

Everything is stylized, hand-painted, cel-shaded 3D with chunky shapes and flat colors, and three colors are reserved for gameplay only.

**Reserved gameplay colors (LOCKED)**

| Color | Hex | Meaning | Never used on |
| --- | --- | --- | --- |
| Amber | `#FF9A3C` | Player 1 | Environment, enemies |
| Cyan | `#3CD6FF` | Player 2 | Environment, enemies |
| Magenta | `#E83A8C` | Enemy glow, telegraphs, spawn sigils | Heroes, environment |

**Team zone:** every hero has one neutral `#D8D8D8` zone (plus its emissive edge) on its own material slot. The engine tints it amber or cyan. The team color belongs to the player, not the character, so two players can pick the same hero.

**Shared materials:** bone `#E8DCC4` and worn brass `#B8925A` appear on every hero and in the environment, so everything reads as one world.

**Top-down silhouettes (LOCKED):** no two characters share a shape seen from above.

| Character | Shape from above | Made by |
| --- | --- | --- |
| Vagrant | Ring and triangle | Rolled hood collar, single right pauldron |
| Warden | Wide block | Two huge pauldrons, tower shield |
| Binder | Disc | Wide flat-brimmed hat |
| Creep | Hunched teardrop | Back hump with spine ridge |

**Cel-shading rules**

- Flat albedo: no baked shadows, highlights, ambient occlusion or specular in textures.
- The shader makes the light: a 2–3 band toon ramp.
- Outlines in engine (inverted hull), about 2–3 px at 1080p, never painted in textures.
- Large color blocks and few small details. Small details vanish from the camera height.
- Brightest values on top surfaces (hair, collars, shoulders), so characters pop against a darker floor.
- Environment glows stay pale and desaturated so the three reserved colors stay unique.

**Proportions and scale:** heroes are 5–6 heads tall, with slightly oversized heads, hands and feet. 1 unit = 1 meter, Y up.

## The Vagrant: wandering blade duelist

Fast melee skirmisher who dashes through groups and finishes wounded enemies; fragile, so positioning matters.

| Stat | Value |
| --- | --- |
| Health | 80 |
| Height / collision radius | 1.8 m / 0.4 m |
| Run speed | 7 m/s, full speed in 0.08 s (hold Run) |
| Walk speed | 3.6 m/s (default, no modifier) |
| Turn rate | 10 rad/s (about 0.3 s for a 180° turn) |
| Proportions | 5.5 heads, broad shoulders, large hands and feet |

**Look, head to toe**

- Short swept-back ash-white hair in 4–6 chunky clumps; the brightest thing on top.
- Lower face wrapped in a bone cloth mask; only eyes and brow show.
- Thick rolled hood collar around neck and shoulders. **Inner lining = team zone.**
- One rounded brass pauldron on the right shoulder only, for facing readability.
- Fitted sleeveless slate-teal tunic to mid-thigh, two short split panels.
- Bare upper arms, bandage-wrapped forearms; brass bracer on the left forearm with a thin team-color line.
- Wide rust-leather belt, satchel on the left hip, scabbard strap across the back.
- Dark trousers, wrapped shins, rust boots with slightly pointed toes.

**Weapon (separate asset):** broad, single-edged curved blade, about 60% of body height. Thick spine, wrapped grip, small brass guard, thin emissive team-color line along the edge.

| Zone | Hex |
| --- | --- |
| Tunic / cloth | `#2F4A4F` |
| Wraps / mask | `#E8DCC4` |
| Leather | `#8A4B2A` |
| Metal (brass) | `#B8925A` |
| Skin | `#C98F6B` |
| Hair | `#D9D4CC` |
| Blade steel | `#9AA6AD` |
| Team zone / emissive | `#D8D8D8` |

**Moveset** (frames at 60 fps)

| Move | Input | Startup | Active | Recovery | Damage | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Light 1 | Attack | 4 | 3 | 10 | 8 | Small forward step |
| Light 2 | Attack | 5 | 3 | 10 | 8 | Opposite-direction slash |
| Light 3 | Attack | 7 | 5 | 18 | 14 | Wide arc, small knockback |
| Heavy lunge | Hold attack 0.4 s | 24 | 6 | 20 | 24 | 3 m forward lunge |
| Dash-strike | Special | 6 | 9 | 14 | 18 first target | Dashes 5 m through enemies; each extra target takes ×0.75 (4th target = 42%). Cooldown 4 s |
| Dash | Dash | 0 | 9 | 0 | – | 4.5 m in 0.15 s, invulnerable first 0.12 s, cooldown 0.35 s |

All light attacks can be cancelled into dash after their active frames.

**Animation clips:** idle, run, dash, light\_1, light\_2, light\_3, heavy\_charge, heavy\_lunge, dash\_strike, hit, death, downed, revive.

**Asset targets:** body 12–15k triangles, blade 2–3k, 2K textures. Reference views: `assets/vagrant/vagrant_front.png`, `assets/vagrant/vagrant_right.png`, `assets/vagrant/vagrant_back.png`, `assets/vagrant/vagrant_left.png`, `assets/vagrant/vagrant_top.png`, `assets/vagrant/vagrant_blade_side.png`.

## The Warden: iron bulwark

Slow, durable protector who blocks, pulls aggro and creates space for the partner.

| Stat | Value |
| --- | --- |
| Health | 140 |
| Height / collision radius | 2.0 m / 0.5 m |
| Run speed | 5 m/s, full speed in 0.15 s |
| Proportions | 5 heads, shoulders 2.6 head-widths, short thick legs, small head |

**Look, head to toe**

- Closed rounded bucket helm with one horizontal eye slit and a short flat crest running front to back.
- Two massive matching rounded pauldrons; from above, a wide flat bar.
- Blackened-iron breastplate over a knee-length oxblood tabard, one solid panel. **Wide horizontal tabard band = team zone.**
- Bone padded collar between helm and breastplate.
- Chunky plated arms, oversized blocky gauntlets with brass knuckle plates.
- Thick leather belt with brass buckle, no pouches.
- Plated thighs and greaves, wide flat sabatons, planted stance.

**Weapons (separate assets)**

- **Hammer:** one-handed, short handle, blocky iron head about helm-sized, brass bands, wrapped grip.
- **Tower shield:** rounded rectangle, shoulder to mid-thigh, iron face, brass rim with a team-zone inner edge, one raised boss. Worn on the left arm.

| Zone | Hex |
| --- | --- |
| Armor | `#3B3A3F` |
| Tabard | `#6E2A2E` |
| Padding | `#E8DCC4` |
| Trim | `#B8925A` |
| Leather | `#5A3A28` |
| Team zone | `#D8D8D8` |

**Moveset** (frames at 60 fps)

| Move | Input | Startup | Active | Recovery | Damage | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Hammer swing | Attack | 8 | 4 | 16 | 14 | Combo hit 1 |
| Shield bash | Attack | 10 | 4 | 20 | 10 | Combo hit 2, strong knockback |
| Overhead slam | Special | 36 (0.6 s charge) | 4 | 24 | 30 | Circular shockwave, 3 m radius, cooldown 5 s |
| Guard | Hold alt | – | – | – | – | Blocks frontal 120° arc, move at 40% speed |
| Taunt | Tap alt twice | 6 | – | 12 | – | Pulls enemy aggro in 6 m for 3 s, cooldown 10 s |
| Shield step | Dash | 0 | 12 | 0 | 6 | 2.5 m in 0.2 s, no invulnerability, takes 70% less damage, knocks Creeps aside, cooldown 0.6 s |

**Animation clips:** idle, run, shield\_step, hammer\_swing, shield\_bash, slam\_charge, slam, guard\_idle, guard\_walk, taunt, hit, death, downed, revive.

**Asset targets:** body 12–15k triangles, hammer 2–3k, shield 1–2k. Reference views: `assets/warden/warden_front.png`, `assets/warden/warden_right.png`, `assets/warden/warden_back.png`, `assets/warden/warden_left.png`, `assets/warden/warden_top.png`, `assets/warden/warden_hammer_side.png`, `assets/warden/warden_shield_front.png`.

## The Binder: lantern caster

Ranged controller who slows and roots groups, setting up kills for the Vagrant's dash-strike. The name is a placeholder.

| Stat | Value |
| --- | --- |
| Health | 90 |
| Height / collision radius | 1.85 m / 0.38 m |
| Run speed | 6 m/s, smooth glide |
| Proportions | 6 heads, tallest and leanest, narrow shoulders, long arms |

**Look, head to toe**

- Wide flat-brimmed hat, brim about 2.5 head-widths, short rounded crown. From above, a clean disc. **Brim underside = team zone.**
- Calm face with narrow eyes, short dark beard, low detail.
- Short stiff ink-indigo shoulder mantle with brass clasps, no hood.
- Long ink-indigo robe split at the front from the waist, stopping above the ankles; solid shape, never flaring away from the legs.
- Wide parchment sash with three thick rectangular seal tags hanging close to the body.
- Elbow-length wide sleeves, bone-wrapped forearms, brass wrist rings.
- Simple low leather shoes.

**Weapon (separate asset):** straight wooden staff the Binder's height, topped by a chunky caged lantern: thick brass frame with four solid bars around a glowing team-color core. Spells fire from the lantern.

| Zone | Hex |
| --- | --- |
| Robe / mantle | `#2E3159` |
| Sash / seals | `#D9CBA8` |
| Wraps | `#E8DCC4` |
| Metal | `#B8925A` |
| Staff wood | `#6B4A32` |
| Skin | `#B57A5A` |
| Team zone / lantern core | `#D8D8D8` |

**Moveset** (frames at 60 fps)

| Move | Input | Startup | Active | Recovery | Damage | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Lantern bolt | Attack (hold to repeat) | 6 | – | 12 | 7 | Projectile 18 m/s, 12 m range, max 3 per second |
| Bind | Special | 10 | 90 (1.5 s root) | 14 | – | Area 2 m radius up to 8 m away; roots after 0.4 s; rooted enemies take +20% damage. Cooldown 6 s |
| Lantern pulse | Hold alt 0.5 s | 30 | 6 | 18 | 6 | 5 m cone, 70° wide, slows 40% for 3 s. Cooldown 4 s |
| Blink | Dash | 3 | 3 | 3 | – | 4 m teleport in 0.1 s, invulnerable, cooldown 0.5 s |

**Animation clips:** idle, run, blink\_out, blink\_in, cast\_bolt, cast\_bind, pulse\_charge, pulse\_release, hit, death, downed, revive. Robe sway is animated, not simulated.

**Before generating:** thicken the hat brim and the lantern bars on the reference images; thin parts come out with holes.

**Asset targets:** body 12–15k triangles, staff 2–3k. Reference views: `assets/binder/binder_front.png`, `assets/binder/binder_right.png`, `assets/binder/binder_back.png`, `assets/binder/binder_left.png`, `assets/binder/binder_top.png`, `assets/binder/binder_staff_full.png`, `assets/binder/binder_lantern_side.png`.

## The Creep: basic enemy

The most common enemy: comes in groups of 3–8, telegraphs every attack, and dies satisfyingly. It must never be mistaken for a hero.

| Stat | Value |
| --- | --- |
| Health | 30 |
| Height / collision radius | 1.5 m / 0.35 m (smaller than every hero) |
| Walk speed | 3.5 m/s, side-to-side shuffle |
| Contact damage | None; only the lunge hurts |

**Look**

- Hollow clay husk: dark fired-clay surface with cracks, smooth sculpted shapes, no clothing.
- Small eyeless, faceless head with one glowing magenta vertical crack.
- Hunched forward, head low in front of the shoulders.
- Pronounced back hump with a ridge of 3–4 blunt stone spines; from above, a teardrop pointing at its target.
- Large glowing magenta crack in the chest center. It flashes before every attack.
- Long arms with oversized club-like forearms almost reaching the ground, ash-grey knuckles.
- Short bowed legs.

| Zone | Hex |
| --- | --- |
| Clay body | `#4A3B36` |
| Spines / knuckles | `#8C8178` |
| Core / cracks (emissive) | `#E83A8C` |

**Behavior**

| State | Duration | What happens |
| --- | --- | --- |
| Spawn | 0.6 s | Rises out of a spawn sigil; cannot be hit |
| Chase | – | Walks toward the nearest standing player (or the Warden if taunted) |
| Windup | 0.5 s | Triggers within 2.6 m. Arms raise, core flashes, telegraph fills on the floor. Tracks the target until the last 0.15 s |
| Lunge | 0.1 s | Moves 2.5 m forward, 12 damage on contact |
| Recovery | 0.8 s | Stands still; this is the punish window |
| Hit react | 0.2 s | Strong flinch and knockback; interrupts chase and windup, not the lunge |
| Death | – | Crumbles into 6–10 chunks (engine shatter effect) |

Attack cooldown: 1.5 s after recovery ends. Rooted Creeps can still wind up and lunge in place.

**Animation clips:** idle, walk, windup, lunge, recovery, hit, death (optional; the shatter effect can replace it), spawn.

**Rigging note:** the hunch and long arms can confuse humanoid auto-rigging. If it fails, generate it more upright and add the hunch in animation.

**Asset targets:** about 8k triangles. Reference views: `assets/creep/creep_front.png`, `assets/creep/creep_right.png`, `assets/creep/creep_back.png`, `assets/creep/creep_left.png`, `assets/creep/creep_top.png`.

## Combat and feel systems

These rules apply to every character; per-character numbers live in the hero sections.

**Camera**

- Perspective, 40° field of view, pitched about 55° down, looking north.
- Follows the midpoint of the active players, with a small look-ahead (about 1 m) in the facing direction.
- Zooms out to keep both players on screen: 16 m distance minimum, 24 m maximum.
- Smooth follow, about 0.12 s lag. Never rotates.

**Controls**

| Action | P1 keyboard | P2 keyboard | Gamepad |
| --- | --- | --- | --- |
| Move | WASD | Arrow keys | Left stick |
| Run (hold) | Shift | Shift (right) | Left stick past 85% |
| Attack | J | Numpad 1 | X / Square |
| Special | K | Numpad 2 | Y / Triangle |
| Alt (hold) | L | Numpad 3 | B / Circle |
| Dash | Space | Numpad 0 | A / Cross |
| Jump | C | Numpad Enter | RB |

Player 2 joins by pressing any of their buttons. Each gamepad takes the next free player slot.

**Movement**

- Analog movement; walk by default, hold Run for 7 m/s, full speed in 0.08 s.
- Facing turns toward the aim rather than snapping to it (`aim.turn`, `src/core/turn.js`): the aim has to hold past a 6° deadzone for 50 ms before the body starts, the turn leans up to 900°/s and settles into the aim over 50 ms, and standing still the body only turns 150° either way from where its feet are planted — past that it has to move, and running turns it all the way round. A rate of 0 is the old snap. Attacks still take the aim on startup.
- Attack aim: input direction if held; otherwise soft aim toward the nearest enemy within a 60° cone and 4 m.
- Input buffer: a press up to 0.15 s early is kept and fires at the first allowed frame.
- Dash cancels any attack after its active frames.
- Attacks do not root the hero: the held direction keeps carrying him through startup, active and recovery, on top of each move's scripted travel, at the lab's move-while-attacking scale (1 = full walk or run speed, 0 = rooted). Dash is the exception, since its scripted travel is its whole movement.
- Dash travels the direction held on the stick or keys, even opposite the way the hero faces; the cursor picks the line only when no direction is held, or within 0.2 s of letting go.
- Characters push each other apart softly; players never block each other completely.

**Hit feel**

| Effect | Light hit | Heavy hit | Kill | Player takes damage |
| --- | --- | --- | --- | --- |
| Hitstop (whole game freezes) | 0.05 s | 0.10 s | +0.03 s | 0.08 s |
| Screen shake (trauma 0–1) | 0.15 | 0.35 | +0.1 | 0.5 |
| Knockback | 0.5 m | 1.5–2.5 m | – | 1 m |
| Target flash | White, 2 frames | White, 3 frames | – | Red, 3 frames |

Shake trauma decays at 1.5 per second and offset scales with trauma squared. Damage numbers pop above the target in the attacker's team color.

**Co-op rules**

- Friendly fire is off.
- At 0 health with a partner standing: **downed**. Crawl at 1 m/s; the partner revives by standing within 1.6 m for 1.5 s, returning at 40% health.
- Both down, or solo: respawn at the gate after 2.5 s with full health.
- Knocked into the void: fall, respawn at the gate after 1 s, lose 10% max health. Enemies in the void die.
- Walking and dashing cannot cross the ledge; only knockback can.

**Move framework**

Every move (attacks, dash, roll, jump, block) is data, not hard-coded logic, so new moves are added and tuned without rewriting the game. Each move defines:

| Field | What it sets |
| --- | --- |
| Startup / active / recovery | Frames at 60 fps |
| Movement | Distance and curve over the move (ease in, ease out, linear), or player-steered speed |
| Cancel windows | Which moves can cancel it, from which frame |
| Invulnerability | Frame range where no damage is taken |
| Armor | Damage reduction or no-flinch over a frame range |
| Hitbox | Shape (arc, circle, line, cone, projectile), size, active frames |
| Hit effects | Damage, knockback, hitstop, shake, effects, sound |
| Animation | Clip name, playback speed, blend-in time |
| Cost | Cooldown, and stamina when stamina is on |

**Planned universal moves** (added in M5; values are starting points)

| Move | Input (P1 / P2 / gamepad) | Starting values | Notes |
| --- | --- | --- | --- |
| Roll | Dash button, per-hero toggle | 0.35 s, 3.5 m, invulnerable 0.05–0.25 s, 0.1 s recovery | Death's Door-style dodge roll; compare against each hero's signature dash in the lab |
| Jump | C / Numpad Enter / RB | 0.5 s airtime, 1.2 m apex, keeps 80% move speed | Clears spikes and shockwaves while airborne; no air attacks until one is designed |
| Block | U / Numpad 4 / LB (hold) | Frontal 120°, 40% move speed, takes 20% damage | The Warden's guard becomes this move with full protection |
| Parry | Block pressed up to 0.15 s before a hit | No damage, attacker staggered 1 s | Window tunable in the lab |
| Stamina (optional) | – | 100 max, regen 40/s after 0.6 s, roll 25, blocked hit 15 | Off by default; on for a heavier, No Rest for the Wicked-style feel |

**Parked for later:** presence (enemies get fear or boldness from the team's combined stats) and the multi-target falloff as a general rule for cleave cards.

## Test room

One 24 × 16 m arena on a 2 m grid (12 × 8 tiles), with a zone for every system to test. Big enough for 2 players and 6–8 Creeps.

| Zone | Contents | Tests |
| --- | --- | --- |
| North wall | Gate (4 m wide) with portcullis; reward pedestal in front | Room entry, respawn point, pickups |
| West | 3 dummies in a row (2 standard, 1 armored) | Combo timing, hit feedback, damage numbers |
| East | 3 magenta spawn sigils | Creep spawns, group fights |
| Center | 4 broken pillars, 2 m tall | Moving around obstacles, dashing through gaps |
| Southwest | Urns, pot clusters, crates | Breakables, shatter |
| Southeast | 3 spike trap plates (2 × 2 m) | Hazards, knocking enemies into traps |
| South edge | Open ledge to a dark void | Knockback, falling, respawn |
| Corners | 4 braziers | Light sources |

**Wall heights:** north 4 m, east and west 1.2 m, south none. Walls never hide characters.

**Spike trap cycle:** down 2.0 s, warning (spike tips show) 0.5 s, up 0.8 s. Rising spikes deal 10 damage once per cycle to anything on the plate, players and Creeps alike.

**Breakables:** one hit breaks them into 6–10 chunks; they respawn after 6 s in the test room.

**Pedestal pickup:** a floating bone-white crystal shard heals 25 and respawns after 8 s.

**Gate:** the portcullis lowers when a wave spawns and raises when the room is clear.

**Environment palette**

| Use | Hex |
| --- | --- |
| Floor stone | `#3A3D45` |
| Floor seams | `#2A2C33` |
| Floor worn edges | `#4B4F58` |
| Wall stone | `#2F3038` |
| Wall caps | `#55565E` |
| Void | `#0E0F14` |
| Moss (sparingly) | `#4E5A3E` |
| Brass | `#B8925A` |
| Bone | `#E8DCC4` |
| Oxblood | `#6E2A2E` |
| Wood | `#6B4A32` |
| Fire / environment glow | `#FFE2A8` |

**Hand-built kit** (simple boxes textured with the trim sheet; image-to-3D is weak at exact-size, tileable pieces)

- Floor tile 2 × 2 m, 3–4 flagstones per tile; floor edge tile with a broken lip for the ledge.
- North wall segment 2 × 4 × 1 m; low wall segment 2 × 1.2 × 0.8 m; corner pieces for both.
- Trim sheet bands, top to bottom: floor flagstones (tileable both axes), wall bricks, cap stone, brass rivet strip, base plinth with moss seams.

**Props (Tripo)**

| Prop | Size | Notes |
| --- | --- | --- |
| Training dummy | 1.7 m | Wooden post wrapped in bone cloth, brass target plate, stone base; wobbles on hit |
| Armored dummy | 1.7 m | Iron plates, bucket helmet; takes 50% damage, white sparks |
| Broken pillar | 1 × 1 m, 2 m tall | Dark slate, snapped top, brass band |
| Brazier | 1.2 m | Brass bowl on three legs, pale-gold coals; flames are an engine effect |
| Tall urn | 0.9 m | Breakable, dark clay, bone band |
| Pot cluster | 0.5 m | Breakable, three small pots |
| Crate | 1 m cube | Breakable, brass corners |
| Gate arch | 4 m wide | Slate blocks, keystone, brass inner trim |
| Portcullis | 4 m wide | Separate mesh, slides down |
| Reward pedestal | 1 m | Stone plinth, brass bowl, bone cloth |
| Spike plate | 2 × 2 m | Flat stone plate with holes; spikes are a separate mesh |
| Wall banner | 1 × 3 m | Oxblood cloth on brass rod, bone emblem, hangs flat |
| Rubble pile | 1 m | Filler |
| Crystal shard | 0.5 m | Pickup, bone white, on a brass ring |

Breakables are generated whole, then fractured into 6–10 chunks (Blender Cell Fracture, or done by Claude through the Blender connector).

**Prop prompt suffix** (add to every prop prompt):

```
Hand-painted stylized game prop, flat colors, bold chunky shapes, slightly exaggerated proportions, clean silhouette. Flat even lighting, plain light grey background, three-quarter top view.
```

**Lighting**

- Key: one cool, soft directional light from the upper left (north-west), low intensity, casting shadows.
- Braziers: 4 warm pale-gold point lights with slight flicker, about 8 m reach.
- Void: fades to near black beyond the south ledge, framing the room.
- Characters: subtle rim light to separate them from the floor.

## VFX and decals

All effects are white shapes on transparency, tinted in engine, so one set serves every character: the tint says whose effect it is.

**Style:** hard edges, 2–3 value steps, no soft gradients except the glow dot. Effects are short (0.1–0.3 s) and bold rather than long and wispy.

**VFX atlas** (1024 × 1024, 4 × 4 cells of 256 px)

| Row | Cell 1 | Cell 2 | Cell 3 | Cell 4 |
| --- | --- | --- | --- | --- |
| 1. Slashes | Thin arc | Wide arc | Full-circle swipe | Thrust streak |
| 2. Impacts | Spark star | Hit flash burst | Ring | Ground crack splat |
| 3. Dust | Puff, small | Puff, large | Puff, breaking up | Puff, fading |
| 4. Misc | Soft glow dot | Spark streak | Rune circle | Shadow blob |

**Decal atlas** (1024 × 1024, 2 × 2 or 4 × 4)

- Floor cracks, scorch mark, dark stain.
- Spawn sigil: circular rune pattern, tinted magenta.
- Player ring: thick ring under each player, tinted amber or cyan.
- Telegraph shapes: filled circle, filled rectangle and filled cone, for where enemy attacks will land (they fill up over the windup).

**Which effect fires when**

| Event | Effects |
| --- | --- |
| Light attack | Thin or wide arc in team color |
| Hit on enemy | Spark star + hit flash, white flash on target |
| Heavy / slam | Ring + ground crack, dust puffs |
| Dash / blink | Dust puff at start, short streak; blink adds glow dot at both ends |
| Bind | Rune circle on the floor, tinted team color |
| Creep windup | Telegraph decal filling magenta, core glow pulse |
| Death / break | Shatter chunks + dust |
| Player hit | Red flash, small spark star |

## Asset pipeline

Tripo makes the character models, Claude does the setup through code; no 3D experience is required for the first pass.

**Environment (changed in phases 3b and 4).** The room, ground and nature are not made in Tripo. They are built as geometry in Blender through MCP for Blender, driven by Claude from the reference views. The source file is `assets/mapctrl.blend`, and the "MapCtrl Kit" export preset writes every piece into one `assets/mapctrl_kit.glb`: 20 named pieces at modelled size, with no lights or cameras. To get MCP for Blender working, Blender runs on a second machine and the files were moved into `assets/` at the project root. The steps below are for the characters only.

**Steps per character**

1. **Generate in Tripo with Multi View.** Upload the front, left, back and right images from `assets/<character>/` (Tripo takes 4 views; skip the top view). If the result looks twisted, swap the left and right images.
2. **Pick the best mesh.** Try Tripo 3.1 and P1 (cleaner topology); keep whichever deforms better when rigged.
3. **Texture with Delight on** (texture v3.5), which removes baked lighting from the reference.
4. **Retopology v3** with Smart UV: heroes 12–15k faces, Creep about 8k.
5. **Auto-rig as biped** in Tripo. Add its preset animations (walk, slash) for a first test.
6. **Generate weapons separately** from the weapon views.
7. **Export GLB** into the same `assets/<character>/` folder, named per the conventions below.
8. **Load in the test scene.** Code handles shading, outlines, team tint, weapon-to-hand attachment, and most of the feel (lunges, hitstop, shake, trails).
9. **Upgrade animations later**, only for attacks that still feel weak: Mixamo for basic motion, Cascadeur for custom attacks.

**Tools**

| Tool | Used for | Cost | Notes |
| --- | --- | --- | --- |
| Tripo | Models, retopology, rigging, preset animations | Free tier is non-commercial; paid plan needed to ship | Multi View takes up to 4 views |
| Mixamo | Idle, run, hit, death, revive | Free with Adobe ID | Humanoids only |
| Cascadeur | Custom attack animations | Free version can't export; Indie about $8/month (annual) | Indie allows commercial use under $100k revenue |
| Blender + MCP for Blender | Environment models and the kit export; cleanup, merging clips, fracture, export | Free | Blender 5.1+ open, here on a second machine; runs code without safeguards |

**Export conventions**

- Format: GLB, 1 unit = 1 m, Y up, character facing +Z, feet at origin.
- One GLB per character with all clips inside; weapons as separate GLBs.
- File names: `vagrant.glb`, `vagrant_blade.glb`, `warden.glb`, `warden_hammer.glb`, `warden_shield.glb`, `binder.glb`, `binder_staff.glb`, `creep.glb`.
- Clip names: lowercase with underscores, matching the clip lists in each character section.
- Materials: team zone on its own material named `team`; emissive parts on a material named `glow`.
- Right-hand bone keeps a recognizable name (for example `RightHand` or `hand_r`) so weapons attach automatically.

**Project folder layout**

```
project/
  SPEC.md                 this spec, exported as Markdown
  index.html              the test scene
  assets/
    mapctrl.blend         environment source (room, ground, nature)
    mapctrl_kit.glb       environment kit the arena is built from
    ground/               seamless ground tile images
    vagrant/              reference views, vagrant.glb, vagrant_blade.glb
    warden/               reference views, warden.glb, warden_hammer.glb, warden_shield.glb
    binder/               reference views, binder.glb, binder_staff.glb
    creep/                reference views, creep.glb
    room/                 props, trim sheet, VFX and decal atlases
```

- The test scene loads each character's GLB from its folder automatically when the file exists, and falls back to the placeholder body when it doesn't. Drag-and-drop still overrides it for quick tests.
- Run the scene through a local web server (for example `python3 -m http.server` or `npx serve` in the project folder). Browsers block loading model files when the HTML is opened directly from disk.

Sources: [Tripo Family guide](https://help.scenario.com/articles/4692888910-tripo-family-the-complete-guide), [Mixamo and alternatives](https://app.cinevva.com/guides/free-character-animations-rigging), [Cascadeur review 2026](https://aisotools.com/blog/cascadeur-review-2026), [Blender MCP comparison](https://www.strayspark.studio/blog/official-blender-mcp-server-comparison-2026).

## Test scene build plan

The test scene is a single HTML file using three.js: it runs in a browser with no install and grows into the game. Placeholder bodies (built from simple shapes in each character's palette and silhouette) stand in until the Tripo models are dropped in.

**Must have**

- The full test room from this spec, lit and rendered through the post-processing stack.
- All three heroes playable with every move, built on the move framework, and Creeps with full behavior.
- 1–2 players on one keyboard or gamepads.
- Model loader: drag a `.glb` onto the page, or pick it per character. It scales to the spec height, converts materials to the project's shading, tints the `team` material, attaches weapons to the right hand, and maps clips by name.
- The tuning lab below, available at all times.
- Spawn controls: spawn 3 or 6 Creeps, clear room, reset dummies.
- Dummy readout: damage per hit and damage per second over the last 3 s.

**Tuning lab**

A side panel where every value changes live while playing, with no reload. It is how look and feel get tuned.

| Group | Controls |
| --- | --- |
| Camera | Pitch, field of view, distance, follow lag, look-ahead, zoom limits, perspective or orthographic, free-fly camera for inspecting |
| Lighting | Key light direction, color, intensity, shadow softness; ambient color and intensity; brazier color, intensity, range, flicker; rim light |
| Atmosphere | Fog color and density, height fog falloff, light shafts strength, floating dust amount |
| Post-processing | Bloom threshold, strength, radius; depth of field focus and blur (tilt-shift); exposure, contrast, saturation, temperature, tint; vignette; film grain; tone mapping; anti-aliasing |
| Materials | Shading bands and softness, outline width, color and on/off, team colors |
| Movement | Per hero: walk speed, run speed, acceleration, deceleration, turn speed, and every field of every move |
| Input | Attacks on/off (so movement can be tested alone), input buffer |
| Animation | Clip picker, speed, blend time, scrub, pause, frame step, loop, root motion on/off |
| Combat feel | Hitstop scale, shake scale, knockback scale, move while attacking scale, damage numbers, hitbox display |
| Time | Slow motion at 10, 25, 50, 100% |
| Room | Show or hide props, spawn controls, reset |

- **Presets:** save, load and copy all settings as JSON; export and import a `.json` file independently of browser storage; saved presets persist in the browser.
- **Boot:** the page starts on the last saved settings, so a refresh keeps the tuning; time speed is the one value that always starts at 100%. Reset to spec returns every value to this doc without touching saved presets.
- **A/B compare:** hold two presets and switch between them with one key to feel the difference.
- **Copy to spec:** outputs the current values as a table to paste into this doc when something feels right.
- **Screenshot** button and a frame-rate and draw-call readout.

**Milestones** (each is done when its check passes)

**Build order.** The milestones keep their numbers, but they are not built in number order. After
M2 the work moved to models first: the environment models for the main scene (built in phase 3b,
put into the game in phase 4), then the character models. Enemy work (M4) opened in phase 7 with
one Creep; traps, hazards and the full attack telegraph are still to come. Order so far and
planned: M1 → M3 → M2 → M6a → M6b → M4 → M5 → M7.

- [x] **M1 Room, camera and movement:** room blockout, one hero running and dashing, the tuning lab with Camera, Movement, Time and presets. Check: movement feels responsive at 7 m/s with no sliding, and camera changes show instantly.
- [x] **M2 Look lab:** lighting, fog, light shafts, bloom, depth of field, color grade, vignette, shading and outline controls. Check: the room can go from bright to deep gloom using only the panel.
- [x] **M3 Attacks and hit feel:** move framework, full Vagrant moveset, hitstop, shake, damage numbers, dummies, Combat feel group. Check: a 3-hit combo on a dummy reads clearly with sound off. *Re-tuned in phase 8, the feel pass: fixed tick, per-body hitstop, three-cut combo, held-attack string, guard, roll through enemies, verify suite.*
- [ ] **M4 Enemies and hazards:** Creeps with telegraphs, spike traps, void, breakables. Check: every Creep hit can be avoided by watching the telegraph. *Started in phase 7: one Creep, at 3× size and 120 health, with aggro, chase, a basic swing, leash, death and respawn, hit feedback, and its effect on the grass and the smoke. The telegraph, windup, lunge and damage are not built; the void fall and respawn exist since phase 4.*
- [ ] **M5 All heroes, co-op and universal moves:** Warden and Binder movesets, Player 2, downed and revive, roll, jump, block, parry, optional stamina. Check: Bind followed by Vagrant dash-strike kills a group of 3 Creeps, and a parry staggers a lunging Creep.
- [ ] **M6 Real models and animation**, in two parts, built before M4 and M5:
  - [x] **M6a Environment models:** the room, ground and nature built in Blender and exported as one kit (`assets/mapctrl_kit.glb`) that builds the arena at run time, with collision measured from the pieces. Check: the arena is built from the kit at modelled size, walls and pillars block, and the lab switches back to the placeholder room. *Phase 3b (models) and phase 4 (in the game); the layout is a first pass, to be rearranged.*
  - [ ] **M6b Character models and animation:** Tripo GLBs replace the placeholder bodies, weapons attached, clips mapped, Animation group live. Check: all four models animate in the room with team tint, and clips can be scrubbed frame by frame. *Vagrant (phase 6) and the Creep (phase 7) are in, both rigged in Mixamo; Warden and Binder are not.*
- [ ] **M7 Effects and final look:** VFX and decal atlases, final lighting preset. Check: a 2-player fight against 6 Creeps stays readable from the camera. *Started in phase 12: the Style Lab's VFX engine is in the game (`src/vfx/`, catalog green), the blade wears each element, and every pinned card's special plays in the room with its aftermath, burns and statuses. Captures against the refs and the VFX director are still to come.*

## Open decisions and changelog

**Open decisions**

- [ ] Final name for the Binder.
- [ ] Engine after the test room: stay in three.js, or move to Godot for the full game.
- [ ] Health and damage balance; all current values are first guesses.
- [ ] Second enemy type for the test room (from the MapCtrl roster: Shard, Spike, Clip, Damper).
- [ ] Whether the Vagrant's dash-strike can cross the void.
- [ ] When presence (fear/boldness) returns, and whether objectives become a second card type beside the stat cards.

**Changelog** (newest first)

| Date | Change |
| --- | --- |
| 2026-11-06 | Phase 12, the VFX engine in the game (spec-86703e goals 1–2). The Style Lab's engine replaces the old aura, slash smear and slash ramp, behind one bridge (`src/game/vfx.js`). Only the pinned card's special plays. Its charge buys size, never reach, and placed styles aim at the cursor within the card's reach. Every special was reshaped in the room: the burning floor in uneven patches over an ember bed, the Cinder volley, glacier, gale, a tornado made of the room's own smoke, a straight rift, a throughline the hero slides along, a whirlpool in place of the tide wave, and a storm with forked re-striking bolts. Special hits leave the card's burn, statuses act on bodies (`game/afflict.js`), and creeps take ring slots and attack tokens. Scored at $55.17 over 2,616 turns, 16 items, ledger `s12` `overrun`; uncommitted. |
| 2026-10-30 | Phase 9, the shrine and the deck: the run now has a card layer. The summit's robed figure (`statue.glb`) stands at 4.6× — 12.85 m on a 4.4 m plinth — on the court's east lawn, and `E` at it opens a screen where one of four **base cards** (absolute HP, ATK, SPD, DEF, ARM) is chosen with twenty of thirty pool cards. Every pool card trades: it adds to some stats and takes from others. The base card **is** the body; the hand is summed onto it (`cards/stats.js`, `from` + `add` = `total`), and the HP and ARM pools, the hero's pace and every cut's damage read that total. The deck sits face down until something aggros, then hands over one card every 30 s up to base + 3; a full hand must put one under the deck, which restarts the wait. Armour is its own pool, spent before health; DEF comes off each blow first. Hand and deck are drawn as cards (half off screen, hover lift), and clicking one holds it up with the game paused. Also: the follow camera's focus is clamped so the world's lip cannot enter the frame; the body turns to the cursor through a 6° deadzone, a 50 ms hold, 900 °/s and a 150° cone; every impact leaves one weighted ring of force in the turf (hit, heavy, block, hurt, fall); and the base card's sigil with both pools floats over the hero. A draw-rate limit (a 30 Hz stutter) was built and removed inside the phase. Objectives, rounds, enemy card drops and card VFX are still to come. Scored at $1.13 over 672 turns, 13 delivered at $0.087, `s09` `overrun`. |
| 2026-10-29 | Phase 8, the feel pass: M3 rebuilt and re-tuned. The simulation runs on a fixed 60 Hz tick with a clock per body, so hitstop freezes only the attacker and the target, and the struck body reacts on the contact tick. Every move is data played by one runner. The Vagrant's set changes from the spec: the combo is three cuts (horizontal and overhead in random order, then a low spin finisher) that blend into each other; the backhand, the lunge and the kick are removed; the string is thrown by holding the attack key; the right button is a guard that stops blows within 150° of the front (no parry and no stamina yet); the roll follows the held direction and passes through enemies. Run 4.98 m/s. Camera punch and shake with an accessibility slider, a 2-tick flash, a blade trail on the real blade, a tuning lab with Snappy and Original presets, and a 28-check verify suite. Scored at $26.87 over 421 turns, 16 delivered at $1.68, `s08` `overrun`. | The simulation runs on a fixed 60 Hz tick with a clock per body, so hitstop freezes only the attacker and the target, and the struck body reacts on the contact tick. Every move is data played by one runner. The Vagrant's set changes from the spec: the combo is three cuts (horizontal and overhead in random order, then a low spin finisher) that blend into each other; the backhand, the lunge and the kick are removed; the string is thrown by holding the attack key; the right button is a guard that stops blows within 150° of the front (no parry and no stamina yet); the roll follows the held direction and passes through enemies. Run 4.98 m/s. Camera punch and shake with an accessibility slider, a 2-tick flash, a blade trail on the real blade, a tuning lab with Snappy and Original presets, and a 28-check verify suite. Scored at $26.87 over 421 turns, 16 delivered at $1.68, `s08` `overrun`. |
| 2026-10-28 | Phase 7: the Creep, the first enemy in the room. Its model is the stone golem from Tripo, auto-rigged in Mixamo on the Standard Skeleton and given five clips (idle, walk, attack, hit, death), converted to GLB in headless Chromium because there is no Blender here; it stands in the hub's east corner at 4.5 m, three times the Vagrant, with 120 health. It aggros at 7 m, swings at 3 m, leashes home at 16 m keeping its damage, and on death plays its clip, sinks and respawns after 6 s. Hits resolve as on a dummy, but a light cut only flinches it when its arm is already up, so a combo no longer freezes it; a heavy cut flinches it once per 1.4 s. Enemies part the grass and shove the smoke through one `bodies()` list. The attack key is a press only: the hold-to-lunge is removed. This departs from the Creep section's windup, telegraph, lunge and 12 damage, which are still to come, and it has no path finder yet: the body walks straight and slides on collision. Scored at $5.43 over 416 turns, 11 delivered at $0.49, `s07` `hit`. |
| 2026-10-24 | Phase 5 scored: $11.46 over 1,627 turns and 148.6M tokens, 14 items delivered at $0.82 each and 8 carried, verdict overrun against the $1.00 cap. It is the most expensive phase in money and the cheapest per unit of output; escalation to the flash model and sonnet came to 29% of the spend, the first session over the 25% share. |
| 2026-10-24 | The gun loses its magazine and its reload: the interval between pulses is the only thing that gates a shot, so a held trigger streams until it is let go, and the reload key is unbound. |
| 2026-10-24 | Phase 5, the playable pass, in place of new milestones: feel work that M3 and M7 had parked. The sword is gone — the attack key is a gun of many weak pulses, and the alternate key winds up and fires the charged bolt, power scaling its speed, size, damage and light. Dash became a roll. Smoke is now a 3D volume that holds mass and velocity, so bodies, shots and wind move it as water and it settles by itself, never drifting on its own. The room gets its portal, a ground apron with grass, one wall course and no gates; the battleground is deleted. The frame costs 73.5M of work against 433.4M before the quality levers. Scored on 2026-10-24 at $11.46. |
| 2026-10-24 | Build order changed: models come before enemies. Environment models (M6a) are done across phase 3b and phase 4, which builds the arena from `assets/mapctrl_kit.glb` at run time, with a camera yaw control. Character models (M6b) are next, and enemies and hazards (M4) have not started apart from the void fall. The environment pipeline is now Blender through MCP for Blender, not Tripo; the Blender files were moved into `assets/` to get it working. M1–M3 are marked done. |
| 2026-10-21 | M2 Look lab delivered as phase 2: the frame is now built by a post chain (atmosphere fog and volumetric shafts, bloom, tilt-shift, grade) instead of a direct render, the shadows and outlines are live, every look value is a panel control in 8 groups, and Bright/Gloom exist as lab presets rather than a shipping look. Fog is no longer `THREE.Fog`; haze comes from the scene depth. Lighting a surface *from* a beam is left to M7. Phase 2 ran to its own goal-by-goal spec, kept outside the repo in `.nullrouter/specs/spec-e58e33.md`; this file remains the design record for the room, the heroes and the game. |
| 2026-10-24 | The body no longer snaps to the cursor: it turns to it, through a deadzone, a delay, an eased rate and a cone it needs its feet to leave (Feel · turning). A cut still takes the aim at once. The delay and the rate are visible in the feel meters' turn reading. |
| 2026-10-23 | Phase 3b: every non-character asset (nature, six ground tiles, the room props and the floor, wall and trim tiles) built as geometry in Blender, which is now the export source for non-character assets. Built in nullrouter non-spec mode through MCP for Blender. Nothing is wired into the game yet; `src/world/room.js` still builds the floor from flat boxes. Characters (3a) are planned through Tripo. |
| 2026-10-21 | Attacks no longer root the hero: the held direction keeps him moving through every attack frame at the lab's new Move while attacking scale (default 1 = full speed, 0 = the old rooted feel), and starting an attack no longer kills existing momentum. The move's scripted travel still adds on top; dash is unchanged because its travel is its whole movement. This departs from the Death's Door "committed attacks" reference in favour of always-on footwork, tunable rather than fixed. |
| 2026-10-21 | Sword rest pose points forward out of the fist instead of down and back. Slash VFX simplified: the full hitbox arc appears at once as one thin, soft streak that fades, replacing the swept crescent, mirror and follow-through. Dash dust is now flat soft ground discs rather than faceted balls, with the streak kept light. Effects group gains slash and dust opacity sliders. |
| 2026-10-21 | Dash follows the held direction, overriding facing and the cursor; the "dash toward cursor" toggle now applies only when no direction is held, with a 0.2 s memory after release. |
| 2026-10-21 | Slash arcs are swept crescent ribbons with a hot leading edge, mirrored for light 2; the dash lays faceted dust puffs and a short light streak, both tuneable under Effects. |
| 2026-10-21 | Facing always follows the cursor, standing or moving, opposite to travel included; above-horizon cursor holds the last aim instead of falling back to movement. |
| 2026-10-21 | Run moved to Shift with a 3.6 m/s walk default, jump rebound to C; turn rate default 10 rad/s so facing sweeps visibly; attacks on/off toggle; settings export/import as a JSON file. |
| 2026-10-20 | Asset paths moved to `assets/<character>/`; added project folder layout and auto-loading of GLBs. |
| 2026-10-20 | Added feel references, the move framework, planned roll, jump, block, parry and optional stamina, the tuning lab, and a Look lab milestone (now M1–M7). |
| 2026-10-20 | Spec created: three heroes, the Creep, test room, VFX, pipeline and build plan. Character sheets and Tripo views made. |