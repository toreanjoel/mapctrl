---
name: "topdown-anime-vfx"
description: "Use when making, changing or reviewing VFX for the user's fast top-down 3D action games: slashes, hits, crits, spells, specials (ults), power-ups, buffs/debuffs, zones, beams, deaths, numbers, screen grades, in the Chosen by Odin / Blade of Wiz look, on any model."
---

# Top-down anime VFX engine

This skill builds effects for the user's fast top-down 3D action games, for players, enemies, bosses and props alike, in the look of **Chosen by Odin** and **Blade of Wiz**, with the sword crescents of **Slash Zero** and the 2D smear from the user's swing sheet.

The look: crisp but soft-edged, saturated, see-through, loose and wavy, never rigid, never hard-cut, and it has to pop. It stays readable on a high 3/4 camera with a full screen of enemies, co-op players and spells. The bar is that every effect holds up next to a reference frame at the game's own camera. "It renders" is not the bar.

Five rules above all:
- **Nothing assumes a sword.** Every effect works from a point, a direction and a list of elements. A brawler, a spear, a shield, an archer, a caster, a beast and a weaponless boss all get the same quality.
- **Effects are described, not coded.** A new effect is a recipe (JSON steps). Code is only for a new building block.
- **Skills are additive.** Cards stack, so attacks carry several elements and modifiers, and every effect merges.
- **Nothing floats, nothing is hard-cut, nothing is a flat disc.** Effects hug the body or wrap the weapon; every stroke tapers; floor marks are light. Section 1a has the full rules, and they apply to every effect, old or new.
- **Styles, not elements. Smoke and light, not drawings.** The game never says "element": cards bring many colours, so what must differ is the STYLE (where it happens, its trail, its impact, its finisher), and any style plays in any colour set. Power-ups, auras, charges and circles are smooth smoky light, physics-like; ticks, petals, symbols and crisp vector shapes look corny and are opt-in only.

References live in the MapCtrl Style Lab artifact, Reference tab: Odin sweep + white hit, Odin full screen readability, Odin trailer stills, Slash Zero crescents, Blade of Wiz crit numbers, Blade of Wiz light and swirls, the 2D smear swing sheet. The same frames are in `refs-new/` in `mapctrl-style-lab-source.zip`. Copy them into the repo under `vfx-review/refs/` first.

## 0. Set up

1. Read the repo: renderer, scene, update loop, hit detection, camera, settings format, debug scenes, and how cards, skills, characters and enemies are defined. Follow its structure.
2. Install the kit: copy `vfx/` from `mapctrl-style-lab-source.zip`, or ask the user to attach it. It's three.js r160+. For another engine, port the blocks in section 2 and keep their parameters. Read `vfx/CATALOG.md` first: it lists everything the engine can play and the rules.
3. Add the post chain: bloom (threshold 0.9) then the distortion/grade pass (`DistortShader` + `updateDistortPass` and `renderEffectMask(renderer, vfx, camera, w, h, pass)` each frame before rendering), and call `vfx.applyShake(camera, base, look)`.
4. Set `vfx.camera = camera`. Body-hugging effects (silhouette spawning, body auras) align to it.
5. Camera: a high 3/4 view, about 60° pitch, with a character about a tenth of the screen's height. Judge everything at that size. The game is seen zoomed out on small characters and blades, so effects need oomph: `FX_SCALE.value` (default about 1.35) draws every hit and special bigger. The camera pulls back (about 1.45× its distance, a setting) while a special or power-up plays, then eases back.
6. The game draws its own thin outline shader on characters: the character aura's strength defaults to 0 (`aura.strength`), and the blade sheath to about 0.35 (`blade.sheathStrength`). Both are settings. Smoke softness (`STYLE.uSmoke`, default about 0.75) blends sim puffs from cel-cut toward smooth soft volumes; if the game has its own smoke system, it replaces the `puff` layer.
7. Build a test scene with the real characters, their real carriers and enemies, with a recipe text box (paste and click to play) and a capture script, before any effect work (section 6).

## 1. The grammar (match this first)

**Attach, don't hand-wire.** `attach(vfx, model, { element, merges, pals, weapon, feedback })` measures the model without its weapon (bounds give radius, height and feet), finds its meshes (skinned or not), wires a weapon or limb from an object with base/tip points or from a bone with a length, and returns a handle with everything: `swing`, `hit`, `shoot`, `pierce`, `bash`, `cast`, `ult`, `status`, `around`, `number`, `die`, `spawn`, `setElements`, `update`. Every character goes through it.

**Every attack is { carrier, elements, power }.**
- Carrier: blade, claw, fist, thrust, bash, projectile, cast or aoe.
- Elements: one or more. The first is primary and the rest merge in.
- Power: light, heavy, crit or ult.

The carrier decides the delivery shape:
- blade, claw, fist or tail: the trail and sweep from its own limb (base to tip), and the element wrapping the limb itself
- thrust: a straight lance of light with a cone burst
- bash: a flat arc of force with dust
- projectile: an element head (a soft glowing core, sim flames for fire and dark) with its shed shapes behind
- cast: a charge circle, then the element's slam
- aoe: a slam

The impact is always the same hit grammar.

**The element wraps the weapon.** A sheath strip along the blade (base → tip), facing the camera round the blade's own axis, tapering to nothing at hilt and tip: fire and dark are sim flames rooted on the blade, lightning crawling arcs, water a flowing skin with drips, wind a calm see-through current with thin gusts along its edges (never lines criss-crossing the blade), ice a frost crust of teeth with mist, poison a slime coat with drips and bubbles, energy a current with wisps. Shed particles come off along the blade only while it moves fast. Nothing floats beside the weapon.

**The slash is a sweep.**
- A wide, mostly see-through fan that follows the real limb motion in any direction and reaches about 1.8 limb lengths.
- Near clear at the hand, about 0.3 opacity at its edge (never above ~0.45, however big the hit), saturated, never milky.
- One crisp rim, and a thin white line where the limb is. It fades in at the start of the swing, so there is never a block end.
- Its fill (and the trail) age by the angle swept as well as time, so a spin or a slow-motion ult swing is a crescent, never a filled disc or a closed ring.
- The element's shape rides on it. An optional smear (0 to 1) turns it into a solid 2D ribbon with sawtooth teeth that tears into spikes.

**Every slice is different and the combo builds.**
- Each swing gets its own seed, reach (±15%), fill, rim width and tone, and some get a second inner rim.
- Each hit in a combo is bigger and hotter than the last (reach, rim, tone, the hit). The finisher is the heaviest: a double rim, a crit, a stun.

**Soft and loose, never rigid.**
- Edge softness is one global setting that every shader's edge function respects: 0 hard cel, 1 smooth. Default about 0.45. Only ink splats stay crisp.
- Looseness is one global setting: trails wander sideways and up along the swing, shells and domes breathe and wave, circle arcs wobble and curl, particles drift on a slow field, vary in size (a few big, many small) and in hue. Nothing in a burst matches its neighbour.
- Particles can orbit (rings of motes, stun stars, shards circling a target) with radius spread and bob, and keep orbiting as the target moves.

**Anticipation before heavy attacks:** a glint at the tip, charge arcs drawing in under the attacker, streaks converging, the aura leaning in.

**A hit, in order (any carrier):**
1. The target turns pure white for 0.08 s and squashes and springs back, in real time through the hitstop.
2. Two or three straight white cut lines, about 3 m, run along the attack (tapered at both ends, soft sides).
3. Gold spark dashes fly off.
4. Each element's hit plays, merged.
5. An ink splat lands, thrown away from the attacker: crimson with a dark heart and droplets, about 1.4 m, staying about 5 s. Fire and lightning leave char, and other elements a dark shade of their deep tone.
6. The damage number pops.
7. Each element's status lands.
8. Hitstop of about 0.05 s and a small shake.

**Merging (cards stack).**
- The primary element owns the trail and the main shapes.
- Each merged element:
  - takes over the sweep's rim and inner rim colour
  - adds its shed shapes at about 60%
  - plays its own hit on top, a beat later at about 65%
  - applies its status
- Specials: the chosen style plays; every merged card adds its accent at each hit point and pops a charge stage in its colour.
- Deaths combine: the killing element sets the dissolve, and every other element adds its burst and mark.
- A new element or modifier must plug in with no changes anywhere else.

**The hold strong hit (the special): STYLES, any colour** (`STYLES` registry, `{ charge, stage, release, accent }`; `ELEMENT_STYLE` gives each colour family a default, `ULTS[element]` still resolves; `chargeUlt(..., { style, move })`).
- No two styles share a ground trail, a hit or an explosion. Each has its own PLACE (along the line, a far area, in the air, the attacker itself), its own trail, impact and finisher.
- Holding charges through up to three stages: a soft circle of light under the feet; coloured smoke and light drawn in from all round into a growing orb at the hands; converging streaks; the style's own charge accent; each stage pops a puff of smoke and light, a star at the hands, a light spike and a small zoom in the next merged card's colour. No body wrap. The `ult` grade drains the world to grey while the effect keeps its colour.
- Release, shared: slow motion (about 25% for 0.35 to 0.65 s, easing back), a space-time pulse, a zoom punch, a short flash, the colour snapping back, the camera pulled out.
- The styles:
  - rift: a crescent, a seam of light torn along the floor, light pillars bursting out of it
  - inferno: a wall of flame widens as it rolls forward, erupts in a column
  - strikes: bolts from the sky down the line, then arcs chain them
  - storm: a dark storm cloud over a far area, lit from inside; slanted rain that stops dead on the floor; bolts all over the area, each cracking the floor a beat later (`groundCracks`: delayed, growing outward, lingering, fading); one big strike in the middle
  - tidal: a breaking wave surges forward and crowns in a splash (drops die where they land, never skid)
  - tornado: travels the line pulling dust, bursts in a gust
  - gale: a flurry of huge see-through wind blades flying out left and right, dust under each, then two long cuts crossing in an X
  - dash: the attacker slides through everything (`c.move(to, secs)`: afterimages, skid dust, speed lines, a seam along the path), a held beat of silence, then every cut along the path lands at once and one long cut
  - glacier: spikes erupt in sequence, the world freezes, all shatter at once
  - bloom: a toxic river into boils that pop, then burst
  - collapse: a gravity well under the target pulls all into a black sphere, a dark nova
  - singularity: a distant black hole in the air: a dark orb, a disk of smoke and light orbiting it, dust pulled in, the image pinching again and again; it snaps shut in a star and a bending shockwave
  - meteor: falls at an angle with a fire and smoke trail; a fireball, a wave of smoke rolling out along the floor, debris, a scorch
  - nova: two waves of light and rolling smoke burst out from the attacker, a short pillar pop
- Every damage moment calls `c.hit(p, last)`, where damage, statuses and merged accents happen. `c.F` is the effect scale.

**Crits and finishers add:**
- a zoom punch (7% toward the action in 0.035 s, hold 0.05 s, back over 0.3 s)
- a screen flash (2 to 4 frames, at most about 0.35)
- a crit circle
- a light-bending shockwave
- a longer hitstop

The frame must never wash out to white.

**The screen is part of the effect (screen grade).**
- A grade changes the world's saturation, contrast, brightness, tint and vignette, or fades it to a colour, with an attack, hold and release envelope, while the effects keep their colour. Every effect lives under `vfx.root`; while a grade is live, `renderEffectMask` renders that group alone into a ¼-size mask the grade reads, so translucent effects (sweeps, mist, glows) keep colour too. Grade in perceptual space so dark floors never go black. An ult grades once, not once per repeated slam (slams take `{ grade: false }`).
- Presets: ult (grey and dark while the hold charges), void (a cold drained beat), heat (warm, punchier), freeze (cool, pale), shock (a hard bright snap), holy (bright, warm, washed), fadeOut (drain and fade to black), whiteOut (a white fade). fadeOut and whiteOut are full transitions; inside an effect use a partial fade with `keep` so the frame never washes out. Several grades combine.
- Use them on big moments only: a powerful spell drains the world, pops, and gives the colour back on release.

**Time and light are the wow.**
- Bright effects light the floor (additive pools) and the characters (pooled point lights). Dark effects drain the light first.
- The distortion pass bends light: shockwave rings with a colour split, gravity wells that pinch inward with a rainbow fringe where the light bends (the user loves this on dark effects), and space-time pulses. A dark orb is a black hole: an opaque black heart with a thin hot rim.
- In a space-time pulse, a ring expands. Inside it the world drains to grey with a cold tint while the effects keep their colour, and its edge refracts strongly.
- Slow motion is a scale for a time, easing back.

**Circles are soft by default** (`CIRCLE_STYLE.mode`: `soft`, `designed` or `off`).
- Soft (the default): every circle is a smoky noisy ring of light with wisps and a mottled pool, derived from the preset's radius, width and fill. No ticks, petals or symbols: they read as vector drawings.
- Designed (opt-in, per call `mode: 'designed'`, for crisp shapes like gale's wind blades): stacked layers of arcs, ticks, dots, a faint ring, petals and a fill, every line a brush stroke pointed at both ends. Never runes, pentagrams or demonic symbols.
- Either way a circle is light on the floor: premultiplied "light over" blending, fills and halos only add light, nothing reaches the quad's edge.
- Presets: shock, power, aura, crit, charge, status.

**Zones, beams, chains, ghosts.**
- Telegraph zones in any shape (disc, cone, strip, rectangle, ring, seam — a pointed wavering lens for rifts and cracks), every corner rounded: they fill in along a bright front, the fill is light (strongest toward the rim, faint inside, mottled, its bands broken by noise), they flash when the attack lands, then retract.
- Beams between two points or two moving things: a white-hot gaussian core, the element colour round it and a soft glow; centre line and edges warped by noise flowing source → target; two irregular noise-warped strands spiralling round it; round caps; a charge orb at the source that swells to ~120% and settles; an impact orb with noise-distorted rings rippling out; sparks at both ends; floor and character light; grow → hold → dissolve (thins and erodes from the source). Element looks: lightning jagged and re-striking, fire flame-licked, water flowing bands, dark a black core with a violet rim.
- Chain lightning between any list of points, re-forking every few frames, a star at each.
- Afterimage ghosts: translucent additive copies of a moving body left along its path.

**Around a character** (a registry; add to it): heal, armor, level up, cleanse, rage, shield break, revive, power-up. They work on any character, ally or enemy.
- Heal: a soft green column pop, motes spiralling up, a petal circle, "+n".
- Armor: plates snap in, a golden barrier snaps on round the outline with light running down it (no dome: from above a dome reads as a flat bright disc).
- Level up: a charge, then a zoom, flash, holy grade and time pulse, a gold pillar, a foot wave, rings climbing the body, a star burst and "LEVEL UP".
- Cleanse: a ring sweeps up the body and the statuses lift off the outline as sparkles.
- Rage: red sim flames WRAP the body (a body aura rooted on the feet line, rising off the outline, flames over the feet in front for depth), tongues licking off the silhouette, embers, flickering floor light, a heat shock as it ignites.
- Shield break: the barrier bursts into shards off the outline, a white flash, a heavy shake.
- Revive: a column from above, a time pulse, a gentle bright wash (never a white-out).
- Power-up: smoke and light, never symbols: coloured smoke drawn in to the body, then a ring of smoke rolling out along the floor, a lit column climbing a pillar that tapers off upward. No short wide foot-wave cylinder (from above it reads as a glass plate).

**The around set** (strength setting, default 0 because the game draws its own outline), in the card's tones: a quiet soft circle under the feet (light), a body aura hugging the silhouette (fire and dark as sim flames, the rest an energy envelope), and the element's motes born on the outline. It pulses on every attack start and flares on hits, so attacker and effect read as one. Each piece can be toggled off to judge it alone.

**Deaths** (a registry): the enemy dissolves on its own material, so any mesh works.
- fire: burns upward with an orange edge, embers, lit soot, a scorch
- ice: freezes, then shatters, leaving frost
- lightning: disintegrates upward into sparks
- water: collapses in a splash, leaving a wet patch
- wind: tears into streaks and stars
- poison: melts top-down into a slime splat
- dark: is pulled into a void (a gravity well, shrinking, a reverse pillar)
- physical: shards and a big ink splat

The killing element sets the dissolve; other elements add their burst and mark. Spawns use the reverse, building in from the ground with a glowing edge. Statuses clear on death.

**Feedback is part of the VFX.**
- Numbers are bold italic display type with a dark outline and a glow.
  - Normal hits are white: they snap to 1.4× in 0.05 s, drift up and are gone by about 0.75 s.
  - Crits are about twice the size, white to gold, end in "!", pop to 1.7× with a shake, and hang about 1.1 s.
  - Damage-over-time ticks are small and in the status colour. Heals are green with "+n". Multi-hits and tags stack.
- Tags: "Crit!", "Backstab!", and status names.
- Statuses (`STATUS` registry: `{ color, glow, tick, label, buff, fx(v, b, pal), ring }`): each has a pulsing tint (the white flash wins), its own SIGNATURE hugging the body, ticks, and its own indicator ring with one thin outer arc per stack. Signatures:
  - burn: a low fire aura wrapping the legs, tongues licking the outline, embers
  - shock: arcs crawling on the outline, sparks jumping to the floor
  - soak: runnels down the outline, drips that fall and splash
  - chill: frost glints on the outline, ice crystals grown round the feet, low cold mist
  - poison: bubbles boiling off the outline, fumes, slow drips
  - bleed: heavy drops from the wound side
  - curse: black flame wrapping the body with a violet rim, dark wisps peeling off
- Buffs rise, each unique: ATK up (a power envelope round the outline, chevrons climbing the sides), guard (a golden barrier on the outline with pulses running down it, shield crescents orbiting the chest), haste (streaks peeling off the feet, afterimages while moving), regen (a green spiral climbing the body, light lifting from the feet, +n), crit up (glints orbiting the head, twinkles).
- Debuffs press down, each unique: stun (stars circling over the head), slow (ice shards dragging round the ankles, chevrons sinking), vulnerable (a pulsing mark over the head, armour flakes falling, a reticle ring), weaken (wisps sliding down off the shoulders, chevrons down the sides), root (a binding pop closing on the feet, thorns locked round them, vines winding up the legs).
- Statuses read stronger than plain damage. Several statuses get separate ring radii.

**Restraint, because the game is very fast.** Little smoke, fewer than about 25 particles per hit, flashes of 2 to 4 frames, grades only on big moments. Lingering pieces never block the next hit. Smoke, mist and foam are a few big see-through puffs, never clumps of balls. Saturated mid-tones on a dark ground, with white only for flashes, lines and numbers.

## 1a. Rules every effect obeys (check every capture against them)

Edges and ends
- No hard straight lines and no square 90° ends. Every stroke tapers to points at both ends (arcs, ticks, lines, streaks, bolts, zaps, beam strands, trails); every ribbon fades in at its start. Across its width a stroke falls off softly.
- A card or quad never shows its own rectangle: fade toward every quad edge, halos included.
- No stripes of equal spacing. Never sample a texture's root row across many pixels (flames under a blade): it smears into a comb.

The ground
- Nothing on the floor is a flat opaque disc. Floor marks are light (premultiplied light-over), fills strongest toward the rim, mottled, edges faded. Only scorches and splats darken the floor.
- A sweep never closes into a disc, nor a trail into a full ring (both age by the angle swept; the sweep fill has a see-through cap).
- Every floor quad uses `polygonOffset` (-2 to -4) and the camera's near plane is ≥ 0.5 (render targets may have a 16-bit depth buffer): at a far or pulled-out camera a big mark z-fights the floor and half its quad vanishes along the triangle seam, a hard diagonal line.

Nothing floats
- Attach to anchors: the feet line, chest, head, the weapon's base→tip line, the body's outline as the camera sees it. Measure bodies without their weapon (`measure(obj, { exclude })`).
- On a body: particles are born ON the silhouette (`shape: 'silhouette'`, just outside the outline, a little in front of it), auras stand just behind the body (`bodyAura`), frost and flames over the feet sit just in front of them. Never spawn in a ball round the chest.
- A cylinder is a short pop that rises from the feet and tapers off; nothing wraps the body in a lasting tube.
- Falling things stop where they land: drops and rain have `collide: true, bounce: 0` (they die on contact); nothing skids along the floor like ice unless it is ice.

The top-down camera
- Tall vertical shapes grow toward the camera: keep pillars under ~4 m, fade anything within ~7 m of the camera, and measure a cylinder's silhouette around its vertical axis (a plain fresnel lights the whole shell from above and it reads as a giant ring). A cylinder's floor contact is a faint broken glow, never a bright ring.

Identity
- Every element, status, buff, debuff and special style has a signature no other shares (shape + motion + place on the body), readable at a glance in a crowd. Colour alone is never the only difference.

The catalog
- `vfx/CATALOG.md` lists every element, special style, status, around-effect, death, circle, grade, recipe, verb and block with these rules. Update it in the same change that adds anything; `node vfx/check-catalog.mjs` fails if a registry entry is missing from it.

## 2. Building blocks (`vfx/`)

- **`actor.js`**: `attach(vfx, model, {...})` (above) and `measure(obj, { exclude })`.
- **`recipe.js`**: `playRecipe(vfx, recipe, { p, dir, pals, element, fb, target, anchor, onHit })`, the `RECIPES` registry, `VERBS`.
  - Verbs: circle, ring, pillar, foot, dome, light, shadow, scorch, splat, cut, line, star, burst, flame, fireball, smoke, embers, bolt, crystals, column, slam, hit, around, flash, zoom, shake, hitstop, slow, pulse, distort, pointlight, number, tag, status, grade, sound, recipe, hug (a body aura), spiral, beam, zone, chain, ult (a whole special release: `style` or `el`).
  - Positions are [forward, up, right] from the origin; velocity dirs may be 'forward', 'back', 'up' or a frame vector; any number may be [min, max]; `count` and `every` repeat a step; `el` or `pal` or inline hex pick the colours.
  - Example recipes: fireSlamData, frostSpear, darkNova, stormLance (zone, hug, beam, chain, slam), infernoUlt (a whole ult as one step).
- **`VFX`**, the runtime:
  - `emit`, `after`, `tween`, `hitstop`, `shake`, `camera` (set it), `root` (the group every effect lives under)
  - `whiteFlash(obj, s)`, `zoomPunch(amount, {inT, hold, outT})`, `screenFlash(rgb, i, s)`
  - `distort(pos, {radius, strength, dur, well})`, `timePulse(pos, {radius, strength, dur, desat, slow})`, `slowMo(scale, s)`
  - `grade(preset | {sat, con, bri, tint, vig, keep, fade, fadeColor, attack, hold, release})` returning a handle with `release()`, and `GRADES`
  - `useLights(n)` + `flash(...)`, `clear`
  - `applyShake(camera, base, look)` applies the shake and the zoom.
- **Emitter shapes**: point, sphere, shell, disc, ring, segment, `line` (origin → an object or point, in 3D, e.g. along a blade), `silhouette` (the body's outline as the camera sees it: `radius, height, y0, top, front, narrow`). Options: `orbit`, `killOnStop`, `sizeVar`, `inherit`.
- **`body.js`**: `bodyAura(vfx, pal, obj, { radius, height, mode: fire|energy|dark, width, reach, cover, shell, bands, feet, dur })` (an envelope card behind the body: body-wide at the feet, fullest at the chest, tongues above the head; `shell` for barriers, `bands` for pulses running along the outline), `spiral(...)`, `onMove(...)`, `group(...handles)`, `ghostOnce(...)`.
- **`sheath.js`**: `BladeSheath(vfx, pal, element)` with `update(base, tip, vel, time, strength)` — the element wrapping the weapon.
- **`beam.js`**: `beam(vfx, pal, from, to, { element, width, grow, hold, out })` (from/to may be Vector3, Object3D or a function), `glowOrb(...)`.
- **`distort.js`**: `DistortShader` + `updateDistortPass(vfx, pass, camera, w, h)` + `renderEffectMask(renderer, vfx, camera, w, h, pass)`: shockwaves, wells, time pulses and the grade (with the effect mask) in one pass after bloom.
- **`effects/attack.js`** (carrier-agnostic): `hitAt`, `projectile`, `pierce`, `bash`, `castAt`.
- **`effects/extra.js`**: `zoneFx(vfx, pal, p, {shape, radius, dir, angle, length, width, draw, hold})` with `fire()` and `release()`, `chain(vfx, pal, points, {dur})`, `ghosts(vfx, pal, obj, {every, life, count, dur})`.
- **`WeaponTrail`** (energy.js): any limb's trail plus the sweep (`reach`, `sweepLife`, angle-limited fill and trail), `vary(k, {heavy})`, `setElement`, merge uniforms, a fade-in at the start, wavy vertices from looseness.
- **`BladeFX`**: works on any limb (give it base and tip points): `swing(k, {heavy})`, `setMerges([{element, pal}])`, `hit({center, radius, contact, strength})`; it owns the sheath.
- **`strike(vfx, pal, ctx, element)`**: cut lines, spark dashes and the splat.
- **`lines.js`**: `cutLines`, `line`. **`ground.js`**: `inkSplat`, `groundLight`, `groundShadow`, `scorch`.
- **`circles.js`**: `circleFx(vfx, pal, p, {preset | layers, radius | [r0, r1], dur | Infinity, draw, out, follow, y, organic, cover, mode})` returns a handle with `release`, `pulse` and `gain`. Also `CIRCLES`, `CIRCLE_STYLE`, `ringFx`. A circle at chest height (`y`) with `follow` is an orbit (guard's shield crescents).
- **`pillar.js`**: `pillar(...)` for pillar pops and foot waves (they wave with looseness, their edges break into strokes, they fade near the camera), and `domeFx(...)` (`scan: 1 | -1`).
- **`effects/ult.js`**: `chargeUlt(vfx, {anchor, elements, pals, aura, style, move, radius, height})` returns a handle; `.stage` counts up, `.release({dir, length, onHitPoint})` plays the style. `STYLES`, `ELEMENT_STYLE`, `ULTS` (element → style).
- **`effects/around.js`**: `playAround(vfx, name, {target, fb})`, `AROUND`, `AROUND_PALS`.
- **`effects/death.js`**: `die(vfx, obj, {causes, pals, height, onDone})`, `materialize(vfx, obj, {pal})`, `DEATHS`.
- **`effects/powerup.js`**: `powerUp(...)`, `anticipate(...)`. **`effects/aura.js`**: `Aura` with `set`, `flare`, `swing`, `around`, `setElement` (outline + foot circle + body aura + motes on the outline).
- **`feedback.js`**: `Feedback(vfx)` with `number`, `tag`, `status.apply(target, type, {dur, dps, stacks})`, `status.clear(id)`, `status.tint(id)`; `STATUS`, `ELEMENT_STATUS`, `BUFFS`, `DEBUFFS`; `target = { obj, radius, height, id }`.
- **Particle layers**: drawn shapes (`star`, `shard`, `streak`, `drop`, `zap`, `bubble`, `ember`, `chevron`, `mote`) and simulated flipbooks (`flame`, `burst`, `puff`) baked by a fluid sim in a Worker. Particle options include `sizeVar`, `orbit`, `flow`, `rise`, `drag`, `gravity`, `collide`, `killOnStop`, `tones`.
- **Elements** (`effects/elements.js`): `CEL_ELEMENTS` fire, lightning, water, wind, ice, poison and dark (`shed`, `hit`, `slam(vfx, pal, p, { grade })`), `CEL_ELEMENT_NAMES`, `groundCracks(vfx, pal, p, { delay, n, reach, grow, hold })`.
- **`style.js`**: `STYLE` (softness, looseness), `FX_SCALE` (global effect scale).
- **Look settings** (per element): `fill`, `smear`, `glow`, `tongue`, `curl`, `noise`, `noiseScale`, `flow`, `shade`, `soft`, `loose`. Palettes have three tones (core, main, deep) as sRGB hex. Global: bloom, circle style (soft/designed/off), ink colour, sweep reach and life, character aura strength, blade aura strength, effect scale, special style, camera pull-out.

## 3. Making a new effect

Answer every line first:
- **Who and what carries it?** Any carrier. Enemies included. Never assume a sword.
- **Where does it attach?** Name the anchor: feet line, outline, chest, head, the weapon line, a ground point. If you can't name one, it will float.
- **Elements and merges?** Primary plus merged. Check it with two elements stacked.
- **Power?** Light, heavy, crit or ult, and the juice for that weight.
- **A big moment?** Then which grade, and when it releases.
- **Its signature?** What shape, motion and place makes it unlike every other effect in the catalog?

Then **write it as a recipe**, in five parts. Add a verb only if a block is truly missing.
1. **Anticipation**: a charge circle, a glint, converging streaks, maybe a grade starting.
2. **Main shape**: a sweep, lance, arc, pillar, zone, beam or circle. It should read in greyscale by shape alone.
3. **Impact**: `hitAt()` or `BladeFX.hit()`, plus the white flash, squash and number.
4. **Element shapes**, 0.3 to 0.9 s, merged.
5. **Residue**: a splat or mark, statuses, the death style if it kills, the grade releasing.

Juice by weight:
- light: strike only
- heavy: plus a shock circle
- crit: plus zoom, flash, crit circle, distortion and stun
- ult: plus charge stages, grade, slow motion, a time pulse, the camera pulled out and the chosen special style

Start from these numbers, tune by eye, and save them to settings: swing about 0.1 s, trail 0.18 s, sweep about 1.5×, flash 0.08 s, cut lines 3.2 m × 0.065, splat 1.4 m for 5 s, ground light 1.5 to 3 m at 0.3 to 0.9, bloom threshold 0.9, softness 0.45, looseness 0.5, pillars ≤ 4 m.

**Extending (the user will keep adding).** Every new piece goes into a registry and is then picked up everywhere — and into `vfx/CATALOG.md`:
- an element (a colour family): `CEL_ELEMENTS` + palette + sheath look + `ELEMENT_STATUS` + `DEATHS` + a trail id + an `ELEMENT_STYLE` default
- a status, buff or debuff: `STATUS.name = { color, glow, tick, label, buff, fx: (v, b, pal) => group(...), ring }`, built from silhouette particles, `bodyAura` and orbits at a landmark, with a signature of its own
- a special style: `STYLES.name = { charge, stage, release, accent }` — colour-free (only `pal`), its own place, trail, impact and finisher; never reuse another style's slam
- an around effect: `AROUND.name = (vfx, target, ctx) => …`
- a death: `DEATHS.name = { dir, dur, edge, prep, burst, mark }`
- a circle: a `CIRCLES` preset · a grade: a `GRADES` preset · a recipe: a `RECIPES` entry (JSON)
- a verb (only for a new block): `VERBS.name = (vfx, step, ctx) => …`

Planned additions use the same blocks: gravity (distortion wells plus pulled particles), blood (splats, bleed, drops), light bending (the distortion pass), time (slow motion and time pulses), screen (grades).

## 4. What looks bad (fix on sight)

- Hard cel lines when softness is up. Square ends on arcs, lines, strands, seams or streaks. A visible quad rectangle. A comb of evenly spaced stripes. Ruler-straight circles. Rigid constant spins. Particles all one size.
- Anything flat and opaque on the floor (a painted disc under a character, a solid zone fill, a dome seen from above, a spin sweep closing into a filled circle).
- Anything floating: flames beside a sword instead of on it, status particles in a ball round the chest, a rage ring of flames at the feet that sits at the wrong height on screen, a lasting tube round the body.
- Tall cylinders that reach the camera and read as giant rings; bright white rings where a cylinder meets the floor.
- Effects that only work with a sword. Merged elements where one disappears.
- Identical slashes. A combo that doesn't escalate. A special that doesn't feel like the biggest moment, or specials that share a trail, hit or explosion. Buffs, debuffs or statuses you can't tell apart. A grade that greys the effect too, or a frame that washes out (stacked grades or flashes from repeated slams).
- Plain rings, symbols that read as demonic, circles of ticks and petals or leaf shapes on power-ups and auras (vector drawings where smoke and light belong).
- A character aura or blade sheath so strong it fights the game's own outline. Criss-crossing lines over a blade at rest.
- Long drops skidding along the floor. Ground cracks that appear in the same frame as the strike (crack a beat later, grow, linger).
- Opaque thick bands, a milky sweep, straight smear bands, effects small next to the character.
- Hits without a flash, cut lines, splat or number. Crits that don't feel different. Deaths that don't show what killed them.
- Unreadable numbers. Tags that overlap.
- Dot scatter, constant motes, buried hits, smoke, foam or fumes that look like balls or broccoli, grey soot, flat red fire.
- White blowouts (domes, fills, flashes). Big 4-point stars reading as hard wedges.
- Effects that light nothing. Faceted trails. Pop-in or pop-out without erosion.

## 5. Tiers

- High: everything.
- Medium: about 60% of the particles, fewer lights.
- Low: about 35% of the particles, no point lights (keep the decals), no bloom, no effect mask (the grade falls back to keeping bright pixels), half-resolution flipbooks, distortion and grade reduced to one at a time, slow motion kept.

At every tier, keep the sweep or lance, the strike, numbers, status rings and the death style.

## 6. Review loop (never skip)

1. Run an error probe first: load each scene, fire every action, and fail on any shader or JS error.
2. Capture headless (Puppeteer with `--use-angle=swiftshader` for web):
   - set `vfx.timeScale = 0.2` (or 0.25) and wait for `vfx.ready`; hide the UI overlay
   - trigger the scene's actions by label, or run code through a debug handle the scene exposes (statuses on each target, around-effects, ults per element)
   - screenshot at game times: mid-attack, the hit frame, about 0.1 s after, the crit or finisher, the ult charge (grade on) and release, a death, 1 s after
   - aim specials ACROSS the screen (rotate the caster first), not toward the camera, so the whole release is in frame; capture every style
   - also crop close-ups centred on world points (project them with the camera) at 2× DPR: every status on a target, every buff on the player, the weapon at rest and mid-swing, beam bodies and ends
   - capture each element alone and merged with another, each carrier (including a weaponless enemy), each recipe, and a crowded scene with ten or more enemies
3. Check every capture against section 1a and the catalog checklist. Write down what's wrong in plain words, fix it, capture again.
4. When something looks wrong and you can't tell what draws it: freeze time (`timeScale = 0`), hide each child of `vfx.root` in turn, screenshot, and rank them by how much the frame changes. Then fix the block, not the symptom, and add the lesson to section 1a and the catalog.
5. Keep dated captures in `vfx-review/`. Software rendering can't judge bloom, so ask the user to check glow on a GPU.
6. Run long captures in the background, one at a time on small machines, and stop every background capture process when done.
7. Pass when:
   - A hit frame holds up beside the references, for every carrier.
   - Merged elements both read in one slash, one hit and one death.
   - Crits and specials are unmistakable, each style is its own, and the frame never washes out.
   - The grade greys the world but never the effect.
   - Nothing floats, nothing is hard-cut, nothing is a flat disc (zoomed in).
   - The crowd stays readable; every status, buff and debuff is recognisable on a character in it.
   - Consecutive slashes differ and a combo builds.
   - Each element, status and death is recognisable in greyscale.
   - A pasted recipe plays and matches its description.
   - The low tier is the same effect.
   - Every value comes from settings and updates live, and the catalog is current (`node vfx/check-catalog.mjs`).

If a check can't pass, say which and why.

## 7. Hand-off

Tell the user:
- what was added or changed, and where its recipe, registry entry, catalog line and settings live
- the side-by-side captures, sent as files
- any failing check

Export settings and recipes as JSON the game loads at boot.