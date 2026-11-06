# VFX catalog

Everything the engine can play, and the rules every effect obeys. This file is part of the
engine: **update it in the same change that adds, renames or removes anything below.** A new
status, special style, around-effect, death, element, recipe, verb or block is not done until it is here,
it follows the rules, and it has been looked at in a capture at gameplay size.
`node vfx/check-catalog.mjs` fails if any registry entry is missing from this file.

## The rules (every effect, no exceptions)

Edges and ends
- No hard straight lines and no square 90° ends. Every stroke tapers to points at both ends
  (arcs, ticks, lines, streaks, bolts, zaps, strands, trails); every ribbon fades in at its start.
- No hard side edges: across its width a stroke falls off softly (`aaStep` with the global
  softness); a card or quad never shows its own rectangle (fade toward every quad edge).
- No stripes of equal spacing: bands follow the shape and are broken by noise. Sampling a
  texture's root row for many pixels (e.g. flames below a blade) smears into a comb: don't.

Ground
- Nothing on the floor is a flat opaque disc. Floor marks are LIGHT: premultiplied "light over"
  blending (adds colour, only partly covers), fills strongest toward the rim and faint inside,
  mottled by noise, edges faded. Scorches and splats are the only things that darken the floor.
- Every floor quad uses `polygonOffset` (-2 to -4) and the camera's near plane is ≥ 0.5: at a far camera a big mark z-fights the floor and
  half its quad vanishes along the triangle seam (a hard diagonal line).
- A sweep never closes into a disc, nor a trail into a full ring: both age by the angle swept as
  well as time (spins and slow-mo ults read as crescents); the sweep stays see-through (≤ ~0.45 at
  its edge) however big the hit.

Alignment (nothing floats)
- Effects attach to anchors, never to a guessed point in the air: feet line, chest, head, the
  weapon's base→tip line, the body's outline. Use `measure(obj, { exclude: [weapon] })`.
- On a body: particles are born ON the silhouette as the camera sees it (`shape: 'silhouette'`),
  auras stand just behind the body (`bodyAura`), crystals/flames over the feet sit in front of
  them. Never spawn in a sphere round the chest. A cylinder is a short pop that rises from the
  feet and tapers off (power-up, heal, level up); nothing wraps the body in a lasting tube.
- On a weapon: the element wraps the blade (`BladeSheath`); shed particles spawn along the
  blade (`shape: 'line'`) and only while it moves fast.

Top-down camera
- Judge everything at gameplay size from the game camera (~60° pitch). Tall vertical shapes
  grow toward the camera: keep pillars ≲ 4 m, fade anything that comes within ~7 m of the camera,
  and measure a cylinder's silhouette around its vertical axis (a plain fresnel lights the whole
  shell from above and it reads as a giant ring).
- Beams, cards and strips are camera-facing around their own axis, so they never go edge-on.

Identity and readability
- Every element, status and special style has a SIGNATURE no other one shares (shape + motion + place on
  the body), readable at a glance in a crowd. Colour alone is never the only difference.
- Status effects read stronger than plain damage; buffs rise, debuffs press down.
- Effects keep their colour through screen grades (every effect lives under `vfx.root`; while a
  grade is live `renderEffectMask` renders that group alone into a ¼-size mask the grade reads).
  The frame never washes out: an ult grades once, not once per repeated slam.

## Registries

### Elements (`CEL_ELEMENTS`, `vfx/effects/elements.js`; energy is the default)
| element | sheath on the blade | hit | slam | status | death |
|---|---|---|---|---|---|
| energy | glowing current + wisps | strike grammar | crit circles, pillar | bleed | shards + ink |
| fire | sim flames rooted on the blade | fireball, embers, soot | fireball ring, flames left burning | burn | burns upward, embers, scorch |
| lightning | crawling arcs | bolts over the target | bolt from the sky, forks | shock | crackles apart upward |
| water | flowing skin + drips | crown of sheets | columns, drops, foam | soak | collapses in a splash |
| wind | calm see-through current, gusts along the edges | whirl arcs, stars | spinning column, dust | bleed | tears into streaks |
| ice | frost crust of teeth + mist | crystal cluster | crystal crown, frost | chill | freezes, shatters |
| poison | slime coat, drips, bubbles | slime splash | boil, fumes, bubbles | poison | melts into slime |
| dark | black flame, violet edge | implosion → burst | void pool, black pillar | curse | pulled into a void |

### Special styles (`STYLES`, `vfx/effects/ult.js`) — `{ charge, stage, release, accent }`
Styles are colour-free: every one plays in whatever colours the card set brings. The game never
says "element"; a card picks a style, and `ELEMENT_STYLE` only gives a default per colour family
(`ULTS[element]` still works for old code). Each style has its OWN trail, impact and finisher.
| style | where it happens | release | finisher | accent when merged in |
|---|---|---|---|---|
| rift | along the line | crescent, a seam of light torn along the floor, light pillars bursting out | last pillar | star + crit circle |
| inferno | rolls forward | widening wall of flame | eruption + flame column | fireball + embers |
| strikes | down the line | bolts strike in sequence | they chain together | zaps + a jumping arc |
| storm | a far area | dark storm cloud lit from inside, slanted rain, bolts all over (each cracks the floor a beat later) | one big strike in the middle | a bolt from the sky |
| tidal | surges forward | breaking wave | crown splash | splash + ripple |
| tornado | travels the line | tornado pulling dust | gust ring | whirl arc + stars |
| gale | flies out | a flurry of see-through wind blades left and right, dust under each | an X of long cuts, wind burst | a single cut |
| dash | the attacker slides (`c.move`) | afterimages, skid dust, speed lines, a seam along the path | a beat of silence, then every cut lands at once + one long cut | a star |
| glacier | erupts in sequence | spikes | all shatter at once | small crystal cluster |
| bloom | spills forward | toxic river, boils popping | burst | bubbles + fumes |
| collapse | under the target | gravity well pulls all in | black sphere, dark nova | well pulse + wisps |
| singularity | far away, in the air | black hole: dark orb, orbiting disk of smoke and light, dust pulled in, repeated wells | snaps shut: star, bending shockwave, time pulse | a well pulse |
| meteor | falls at an angle | a blazing mass with a fire and smoke trail | fireball, smoke wave rolling out, debris, scorch | a fireball |
| nova | from the attacker | two waves of light and smoke rolling out, short pillar | sparks, distortion | a distortion pulse |

Shared by every style: the charge (a soft circle of light, smoke and light drawn in to a growing
orb at the hands, converging streaks, the `ult` grade, stage puffs in each merged card's colour;
no body wrap — the game draws its own outline), the release beats (slow-mo, time pulse, zoom,
flash, hitstop, shake) and the camera pull-out. Every hit point calls `c.hit(p, last)`: damage,
statuses and the merged accents happen there. `c.F` is `FX_SCALE` (draw bigger for small heroes
at a far camera).

### Statuses (`STATUS`, `vfx/feedback.js`) — `{ color, glow, tick, label, buff, fx(v, b, pal), ring }`
| status | kind | signature on the body |
|---|---|---|
| burn | element | low fire aura wrapping the legs, tongues licking the outline, embers |
| shock | element | arcs crawling on the outline, sparks jumping to the floor |
| soak | element | runnels down the outline, drips falling and splashing, a wet glint |
| chill | element | frost glints on the outline, ice crystals grown round the feet, low cold mist |
| poison | element | bubbles boiling off the outline, sickly fumes, slow drips |
| bleed | element | heavy drops from the wound side |
| curse | element | black flame wrapping the body (violet rim), dark wisps peeling off |
| power (ATK up) | buff | power envelope round the outline, chevrons climbing the sides |
| guard | buff | golden barrier on the outline with pulses running DOWN it, shield crescents orbiting the chest |
| haste | buff | wind streaks peeling off the feet, afterimages while moving |
| regen | buff | green spiral climbing the body, light lifting from the feet, +n ticks |
| focus (crit up) | buff | glints orbiting the head, sharp twinkles |
| stun | debuff | stars circling over the head |
| slow | debuff | ice shards dragging round the ankles, chevrons sinking |
| vulnerable | debuff | pulsing mark over the head, armour flakes falling, reticle ring |
| weaken | debuff | wisps sliding down off the shoulders, chevrons down the sides |
| root | debuff | a binding pop closing on the feet, thorns locked round them, vines winding up the legs |

Every status also has an indicator ring under the target (its own `ring` layers, or the
buff/debuff default) with one thin outer arc per stack, a tint pulse, and ticks if `tick > 0`.
`ELEMENT_STATUS` maps element → status.

### Around the character (`AROUND`, `vfx/effects/around.js`)
heal (column pop, spiral, petals) · armor (plates snap in, golden barrier on the outline) · level
(charge, pillar pop, rings climbing) · cleanse (ring sweeping up, sparkles off the outline) · rage
(fire aura wrapping the body, tongues on the outline, embers, flickering floor light, heat shock) ·
shieldBreak (shards burst off the outline) · revive (a column from above, a gentle bright wash)

### Deaths (`DEATHS`, `vfx/effects/death.js`)
energy · fire · ice · lightning · water · wind · poison · dark (additive: the killing element
dissolves, every other element adds its burst and mark)

### Circles (`CIRCLES`, `vfx/circles.js`) — layers: arcs, ticks, dots, ring, petals, fill
shock · power · aura · crit · charge. `CIRCLE_STYLE = { organic, cover, mode }`: `soft` (default —
every circle drawn as a smoky ring of light with wisps and a mottled pool, no ticks or petals),
`designed` (the layered arcs/ticks/petals; a style can still ask for it per call, e.g. gale's
blades) or `off`.

### Global strength (`settings.vfx`)
`auraStrength` (0 = off: the game's own outline shader), `bladeAura` (sheath + shed), `smokeSoft`
(`STYLE.uSmoke`: 0 cel-cut puffs … 1 smooth soft volumes; the game's own smoke can replace the puff layer), `fxScale`
(`FX_SCALE.value`: hits and specials bigger), `circles`, `specialStyle` (auto or a style),
`pullOut` (camera distance × while a special or power-up plays).

### Screen grades (`GRADES`, `vfx/VFX.js`)
ult · void · heat · freeze · shock · holy · fadeOut · whiteOut (fadeOut / whiteOut are full
transitions; inside an effect use a partial fade with `keep` so the frame never washes out)

### Recipes (`RECIPES`, `vfx/recipe.js`) and verbs (`VERBS`)
Recipes: fireSlamData · frostSpear · darkNova · stormLance (zone, hug, beam, chain, slam) · infernoUlt (a whole ult as one step).
Verbs: circle, ring, pillar, foot, dome, light, shadow, scorch, splat, cut, line, star, burst,
flame, fireball, smoke, embers, bolt, crystals, column, slam, hit, around, flash, zoom, shake,
hitstop, slow, pulse, distort, pointlight, number, tag, status, grade, sound, recipe, hug,
spiral, beam, zone, chain, ult.

### Blocks
- Particle layers: puff (sim smoke), celpuff, streak, shard, mote, star, ribbon, ember, wisp,
  flame (sim loop), burst (sim fireball), tongue, drop, zap, bubble, chevron.
- Emitter shapes: point, sphere, shell, disc, ring, segment, line (origin → object/point, 3D),
  silhouette (the body's outline as the camera sees it: `radius, height, y0, top, front, narrow`).
  Options: orbit, killOnStop, sizeVar, inherit.
- `bodyAura(vfx, pal, obj, { mode: fire|energy|dark, width, reach, cover, shell, bands, feet })`
- `BladeSheath` (per element, wraps the weapon) · `WeaponTrail` (trail + see-through sweep)
- `beam(vfx, pal, from, to, { element, width, hold })` — body, strands, round caps, muzzle and
  impact orbs (`glowOrb`; `dark: true` is a black hole: opaque black heart, thin hot rim), grow → hold → dissolve; element looks energy, fire, lightning, water, dark
- `zoneFx` (disc, cone, strip, rect, ring, seam — a pointed wavering lens, e.g. a rift) · `chain` · `ghosts` / `ghostOnce` · `spiral` · `onMove`
- `groundCracks(vfx, pal, p, { delay, n, reach, grow, hold })` — cracks a beat after a strike, growing, lingering
- Distortion wells carry a rainbow fringe (`split`) where the light bends.
- `pillar`, `domeFx`, `column`, `circleFx`, `ringFx`, `line`, `cutLines`, `groundLight`,
  `groundShadow`, `scorch`, `inkSplat`, `crystalCluster`, `boltBurst`, `star`

## Adding something

- A status: `STATUS.name = { color, glow, tick, label, buff?, fx: (v, b, pal) => group(...), ring? }`.
  `b = { obj, r, h }`. Build it from silhouette particles, `bodyAura`, orbits at a landmark. Give it
  a signature no other status has. Add it to `BUFFS` / `DEBUFFS` if the test scene should cycle it.
- A special style: `STYLES.name = { charge(c), stage(c, s), release(c), accent(c, p, last) }`. Call
  `c.hit(p, last)` at every damage moment. Keep pillars ≲ 4 m; aim it with `c.at(k, side)`. Give it
  its own place (line, far area, self, air), its own trail and its own finisher — never reuse
  another style's slam. No colour in it: only `pal`.
- An around-effect: `AROUND.name = (v, target, { fb, pal }) => handle`. Death: `DEATHS.name`.
- An element: register its trail id, sheath look, shed, hit, slam, status, death, palette, ult.
- A recipe: JSON steps `{ at, do, ...options }` in the effect's frame `[forward, up, right]`.
- Then: capture it at gameplay size (and a close-up), check every rule above, and add it here.

## Review checklist (each capture)

1. Any straight hard line, square end, visible quad/card rectangle, comb of stripes?
2. Anything flat and opaque on the floor? Anything that closes into a disc? A straight diagonal edge (z-fighting)?
3. Anything floating off the body or weapon, or spawned in a ball round the chest?
4. Does each status / style / element read as itself at gameplay size, in a crowd?
5. Does anything tall reach the camera and fill the screen? Does the frame wash out?
