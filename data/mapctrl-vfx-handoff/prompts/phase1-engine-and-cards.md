# Add a VFX system and a card look to this game

You are working inside a game repository. Add two data-driven systems to it: an anime cel VFX system for top-down 3D games (elemental sword slashes and hits first, then element spells), and a card look (how cards render wherever the game's HUD shows them). Add test scenes for both inside the game, quality tiers so the same effects run on a phone, and exports so the look can move between projects.

The Style Lab that produced this brief is a specification of look and behaviour, not code to copy. MapCtrl, a three.js top-down action deckbuilder, is the example base project: section 9 has its concrete choices, and the settings at the end are its current values. For any other game, keep the rules and swap the content (palette, card data, stats, fonts).

## 0. How to work: build, look, fix, repeat

- Read the codebase before writing anything. Use the project's own module layout, renderer and scene setup, update loop, asset loading, settings format, input and debug tooling. Where this brief and the project disagree on structure, follow the project. The look, the parameters and the checks below must survive.
- Build the test scenes first (section 7), then the systems inside them, then wire the systems into gameplay.
- You must be able to see what you make. If you can't look at the running game, write a capture script first (a headless browser for web games, the engine's screenshot command otherwise) that opens a test scene, plays a scripted sequence with a fixed random seed and a fixed time step, and saves frames at given times.
- After every meaningful change, capture the same frames again and review them as an art director would, against the reference frames in the Style Lab's Reference tab and the checks in section 10. Write down what is wrong in plain words (for example "smoke reads as separate balls", "scorch has hard lines", "slot labels misaligned by 4 px"), fix those, and capture again.
- Do not stop when it renders. Stop only when every check in section 10 passes, and a side-by-side of your frames with the references holds up. If something can't reach that bar, say exactly which check fails and why.
- Keep the captures in a review folder with the date, so the progress is visible.

## 1. The look: grounded stylized effects, readable from above

The target is the look of Chosen by Odin, with the anime sword work of Slash Zero: crisp, saturated, see-through effects on a high 3/4 top-down camera, readable when the screen is full of enemies, co-op players and spells. They're built the way shipped games build believable effects (Genshin Impact, Final Fantasy XVI, Hades, League of Legends). Shapes that move come from a simulation. Colour comes from three tones and soft cel steps. Every hit marks the world.

The reference grammar (match this first)
- Camera: a high 3/4 view, about 60° pitch, far enough that a character is about a tenth of the screen's height. Judge every effect at that size, never zoomed in.
- The slash is a sweep. It's a wide, mostly see-through fan of the element's colour that follows the real blade motion but reaches about 1.8 blade lengths from the hand (the attack's real area).
  - The fan is near clear at the hand and about 0.3 opacity at its edge, in saturated main and deep, never milky.
  - It has one crisp thin rim on the outer edge, and a thin white line where the blade is right now.
  - It fades in at the start of the swing and dims as it ages. The rim is eaten from the tail end.
  - The element's own shape (flames, bolts, teeth, slime) rides on the blade's part of it.
- A hit, in this order:
  1. The struck enemy turns pure white for about 0.08 s. The flash lasts through the hitstop.
  2. Two or three straight white cut lines, about 3 m long, run through the target along the swing.
  3. Short gold spark dashes fly off it.
  4. The element's shape plays.
  5. A crisp ink splat lands on the floor, thrown away from the blade: flat crimson with a darker heart, droplets and flicked streaks. It stays about 5 s, then erodes. Fire and lightning leave char, and other elements a dark shade of their deep tone.
- The floor carries information: thin rings for shocks and telegraphs, glyph circles for zones, splats for damage. Thin lines, never thick bands.
- The screen will be full, so restraint wins. No constant motes around characters, little smoke, few particles per hit. Saturated mid-tones against a dark ground, with white only for flashes and lines.

Impact, the "wow" layer (reference: Blade of Wiz, Chosen by Odin)
- Anticipation before every heavy attack or finisher:
  - a glint at the blade tip
  - arcs drawing in under the character
  - a few streaks converging on the hand
  - the aura leaning in
  It lasts the length of the wind-up.
- Strong hits and combo crits get, in real time so they read through the hitstop:
  - a zoom punch: the camera darts about 7% toward the action in 0.035 s, holds 0.05 s and eases back over 0.3 s
  - a screen flash: 0.06 s of the element's core colour at about 0.25 to 0.4 intensity
  - a longer hitstop
  - a crit circle
  - a light-bending shockwave
- Light bending: a screen-space distortion pass after bloom, with refracting shockwave rings that carry a slight colour split at their crest. Gravity wells pinch the image inward (implosions, pulls, the dark element). The same pass is where heat haze and future gravity effects plug in.
- Light: every bright effect lights the floor (an additive pool) and the characters (a pooled point light). Dark effects drain the light (a dark pool) before they burst.

Circles are designed, never plain rings
- A circle is a stack of layers:
  - arcs that taper in width and opacity from head to tail, draw in and retract from their tail
  - ticks, dots, a faint thin ring, geometric petals, a soft fill that fades toward the centre
  They counter-spin.
- Presets: shock (hits and slams), power (power-ups), aura (under the character), crit, charge (anticipation), and status (one tapered arc per stack).
- A circle style setting: soft (the default: every circle drawn as a smoky noisy ring of light with wisps and a mottled pool, no ticks, petals or symbols, which read as vector drawings), designed (the layered arcs, ticks and petals, for the few effects that want a crisp shape) or off.
- Smoke is smooth and soft by default: a smoke softness setting (default about 0.75) blends the sim puffs from cel-cut shapes toward soft volumes, thin at the edge and dense inside. If the game has its own smoke system, the puff layer is where it plugs in.
- Gravity wells carry a rainbow fringe (a colour split) where the light bends; a dark orb is a black hole with an opaque black heart and a thin hot rim.
- Strength settings for the whole look: character aura (default 0), blade aura (default about 0.35), and an effect scale (default about 1.35) that draws every hit and special bigger, since the game is seen zoomed out on small characters and blades.
- Clean geometry only: no runes, pentagrams or demonic symbols.

Power-ups and the around set
- A power-up, anime style:
  - the power circle draws in under the feet while streaks converge
  - then a zoom punch, flash and hitstop
  - a pillar rises from the feet, brightest at its base and tapering off upward, with streak lines running up it
  - a ring of coloured smoke rolls out along the floor and a lit column of smoke climbs the pillar (no short wide cylinder: from above it reads as a glass plate)
  - a soft shock circle, then the circle stays under the character for a moment
- Power-ups are smoke and light, never symbols: coloured smoke drawn in to the body while charging, then a ring of smoke rolling out along the floor and a lit column climbing the pillar.
- Around the character, in the element's tones (all of it has a strength setting, default off, because the game draws its own thin outline shader on characters):
  - a quiet soft circle under the feet: a smoky ring of light, not a vector drawing
  - a body aura that hugs the silhouette as the camera sees it (an envelope standing just behind the body: body-wide at the feet, fullest at the chest, tongues rising above the head). Fire and dark auras are sim flames inside that envelope. Never a tube round the body.
  - the element's motes, born on the body's outline
  It pulses with the blade: a small pulse on every swing start, a flare on hits and power-ups. The blade and the aura read as one effect when they join, and each can be switched off to judge it alone.

The 2D smear (reference: the swing sheet)
- An optional smear look on the trail: a solid flat ribbon, thick at the blade and thinning toward the tail, with sawtooth teeth on its inner edge that lean back. The tail tears apart into separate spikes. A darker band runs along the teeth and a pale line along the cutting edge. It's a 0 to 1 setting per element, blending from the see-through sweep to the full smear.

What the hit does to the target (feedback is part of the VFX system)
- Damage numbers are bold italic display type with a dark outline and a glow.
  - Normal hits are white. They snap to about 1.4× in 0.05 s, settle by 0.14 s, drift up and fade by about 0.75 s.
  - Crits are about twice the size, white to gold, end in "!", pop to 1.7× with a tiny shake, and hang about 1.1 s.
  - Multi-hits stack upward.
  - Damage-over-time ticks are small numbers in the status colour, every half second or so.
  - Heals are green with a "+".
- Tags: short words over a hit ("Backstab!", "Crit!", "Weak!") and the status name when one lands.
- Statuses, one per element by default:
  - fire: burn
  - lightning: shock
  - water: soak
  - ice: chill
  - poison: poison
  - dark: curse
  - physical: bleed
  Each one shows:
  - a tint that pulses on the target's material (the white hit flash always wins)
  - its own signature hugging the body (below), never particles in a ball round the chest
  - ticks of damage
  - an indicator ring under the target: the status's own ring, plus one thin outer arc per stack (up to five)
  Re-applying refreshes the duration and adds a stack.
  Signatures: burn, a low fire aura wrapping the legs with tongues licking the outline and embers; shock, arcs crawling on the outline and sparks jumping to the floor; soak, runnels down the outline and drips that fall and splash; chill, frost glints on the outline, ice crystals grown round the feet and a low cold mist; poison, bubbles boiling off the outline, fumes, slow drips; bleed, heavy drops from the wound side; curse, black flame wrapping the body with a violet rim and dark wisps peeling off.
- Buffs on your characters (each has a signature no other buff shares):
  - ATK up: a power envelope round the outline and chevrons climbing the sides
  - guard: a golden barrier on the outline with pulses of light running down it, and curved shield crescents orbiting the chest
  - haste: wind streaks peeling back off the feet, and afterimages whenever the body moves fast
  - regen: a calm green spiral climbing the body, light lifting from the feet, "+n" heals
  - crit up: glints orbiting the head and sharp twinkles
  Each one lands with a rising pop, a shock circle and chevrons up, and has its own ring under the character.
- Debuffs on enemies (each with its own signature):
  - stun: stars circling over the head
  - slow: ice shards dragging slowly round the ankles, chevrons sinking past the body
  - vulnerable: a pulsing mark over the head, armour flakes falling off the outline, a reticle ring locked on
  - weaken: wisps sliding down off the shoulders, chevrons down the sides
  - root: a binding pop closing in on the feet, thorns locked round them and vines winding up the legs
  Each one lands with arcs contracting onto the target and chevrons pressing down, and has its own ring.
- Several statuses at once each get their own ring radius, so they never overlap. Combo finishers stun.
- Enemies use the same system: their attacks, hits, numbers and statuses come from the same recipes and palettes.

Every slice is different, and the combo builds
- Every swing gets its own seed, reach (about ±15%), fill, rim width and tone, and some carry a second, thinner inner rim. Two slashes in a row never look identical.
- A combo escalates. Each hit is bigger and brighter than the last (reach, fill, rim, a hotter tone, harder strikes), and the finisher is the heaviest: a double rim, a crit, a stun.
- Pop for a very fast game:
  - the struck target squashes and springs back in real time during the hitstop
  - numbers snap in within 0.05 s
  - flashes last 2 to 4 frames
  - nothing that lingers ever blocks the next hit

Any attacker, any carrier (nothing assumes a sword)
- Every attack is described as { carrier, elements, power }. Enemies use exactly the same system as the player.
  - Carriers: blade, claw, fist, thrust (spear, horn, beak), bash (shield, body, tail), projectile, cast (no weapon), aoe (slam, stomp, nova).
  - Elements: one or more. The first is primary and the rest merge in.
  - Power: light, heavy, crit or ult.
- A blade, claw, fist or tail drives the trail and sweep from its own limb (base to tip).
- Projectiles fly an element head with the element's own shed shapes behind it, and impact with the full hit.
- Thrusts draw a straight lance of light with a cone burst out the far side.
- Bashes push a flat arc of force with dust ahead of it.
- Casts show a charge circle, then the element's slam at the point.
- One impact function serves them all: the strike grammar, then each element's hit, merged.

Merging (cards stack, so effects are additive)
- The primary element owns the trail and the main shapes.
- Each merged element:
  - takes over the sweep's rim and inner rim colour, so both elements read in one slash
  - adds its shed shapes at about 60%
  - plays its own hit on top, a beat later at about 65%
  - applies its status too
- Charged ults show every element, one per charge stage and one per bloom along the line. The final bloom has them all.
- Deaths combine the same way (below).
- Adding a new element or modifier must never need changes elsewhere: it registers its trail, shed, hit, slam, status, death and palette.

The hold strong hit (the special). Specials are STYLES, not elements: the game never says "element", cards bring many colours, so each style plays in whatever colours its card set brings. What must differ is the style: where it happens, its trail, its impact and its finisher. No two styles share a ground trail, a hit or an explosion.
- Holding charges through up to three stages:
  - A soft circle of light under the feet; coloured smoke and light are drawn in from all round into a growing orb of power at the hands; streaks converge. No body wrap: the game draws its own thin outline on the character.
  - The style adds its own charge accent (a cloud gathering overhead, a wind spiral, skid streaks at the feet, wisps pulled in…).
  - Each stage pops with a puff of smoke and light, a star at the hands, a light spike and a small zoom, in each merged card's colour in turn.
- The camera pulls back (about 1.45× its distance, a setting) while a special or power-up plays, so the whole thing is in frame, then eases back.
- Release, shared by every style: slow motion (about 25% speed for 0.35 to 0.65 s, easing back), a space-time pulse, a zoom punch and a short flash.
- Then the style, each with its own place, shape and rhythm:
  - rift: a seam of light torn along the floor, light pillars bursting out of it
  - inferno: a wall of flame widens as it rolls forward, then erupts in a column
  - strikes: bolts strike from the sky down the line one after another, then arcs chain them
  - storm: a dark storm cloud gathers over a far area, lit from inside; slanted rain stops dead on the floor; bolts strike all over the area, each cracking the floor a beat after it lands (cracks grow outward, linger, fade); one big strike in the middle ends it
  - tidal: a breaking wave surges forward and crowns in a splash; drops die where they land, they never skid
  - tornado: a tornado travels the line pulling dust, then bursts in a gust
  - gale: a flurry of huge see-through wind blades flies out, tilted left and right, dust under each, then two long cuts cross in an X
  - dash: the attacker slides through everything in a blink (afterimages, skid dust, speed lines, a seam along the path); a held beat of silence; then every cut along the path lands at once, and one long cut
  - glacier: spikes erupt in sequence, the world freezes, they all shatter at once
  - bloom: a toxic river spills into boils that swell and pop, then burst
  - collapse: a gravity well under the target pulls everything into a black sphere that collapses into a nova
  - singularity: a black hole opens far away in the air: a dark orb, a disk of smoke and light orbiting it, dust and streaks pulled in from all round, the image pinching again and again; then it snaps shut in a star and a bending shockwave
  - meteor: a blazing mass falls at an angle with a fire and smoke trail; a huge fireball, a wave of smoke rolling out along the floor, debris, a scorch
  - nova: everything bursts out from the attacker in two waves of light and rolling smoke, with a short pillar pop
  Each colour family has a default style; any card can pick any style.
- Merged cards: the primary style plays, and every merged card adds its accent at each hit point (a fireball, a bolt, a cut, a well pulse…) and its status on what is hit.
- It is carrier-agnostic: it needs a who, a direction and colours, so a boss with no weapon has a special too. A style can ask to slide its attacker (`move(to, seconds)`). New styles register the same way.

Time and screen effects
- Slow motion: a scale for a time, easing back, stacking with hitstop.
- Space-time pulse: a ring expands from a point. Inside it the world drains to grey with a faint cold tint (time stops), but bright effects keep their colour so the skill pops. The edge refracts with a strong colour split.
- Screen flashes stay short (2 to 4 frames) and at most about 0.35 intensity. The frame must never wash out to white.

Around the character (a library; add to it)
- Heal: a soft green column, motes spiralling up, a calm petal circle, "+n".
- Armor: golden plates snap in from above, and a golden barrier snaps on round the outline with light running down it.
- Level up: a charge, then a zoom, flash and time pulse, a big gold pillar, a foot wave, rings climbing the body, a star burst and "LEVEL UP".
- Cleanse: a ring sweeps up the body and lifts the statuses off as sparkles.
- Rage: red sim flames wrap the body (rooted on the feet line, rising off the outline, a few over the feet in front for depth), tongues lick off the silhouette, embers stream up, the floor flickers with its light, a heat shock as it ignites.
- Shield break: the barrier shatters into falling shards, a white flash, a heavy shake.
- Revive: a beam from above, a time pulse, the body builds back in.
- All of them work on any character, ally or enemy, and are registered by name, so new ones keep the house style.

Deaths (how enemies leave)
- An enemy dissolves in the style of what killed it. The dissolve is injected into its own material, so it works on any mesh with no special asset.
  - fire: burns away upward with an orange edge, embers, lit soot, a scorch
  - ice: freezes for a beat, then shatters into shards and mist, leaving a frost patch
  - lightning: crackles and disintegrates upward into sparks
  - water: collapses in a splash, leaving a wet patch
  - wind: tears away in streaks and stars
  - poison: melts from the top down into a slime splat
  - dark: is pulled into a void (a gravity well, shrinking, a reverse pillar) and leaves a void pool
  - physical: shards and a big ink splat
- Skills are additive: the killing blow's element sets the dissolve, and every other element the enemy was hit with adds its burst and mark.
- Spawns and respawns use the reverse: the body builds in from the ground up with a glowing edge over a charge circle.
- Statuses are cleared on death.

Circles have oomph, never ruler lines
- Every line in a circle is a brush stroke:
  - its radius breathes and wobbles with noise and its edges are slightly ragged
  - arc widths swell and thin, arc heads curl outward, and light flows along the arcs toward their heads
  - ticks are curved comet strokes, the faint ring is broken and wavering
  - petals are flame-like leaves with a soft heart and a bright outline
  - a soft halo glows under every line
- A global organic setting (0 to 1) goes back to clean vector lines if a game wants that.

This is a VFX engine, not a set of effects
- Effects are described, not coded. A recipe is a list of steps: when (seconds), what (a verb) and options, in the effect's own frame (forward, up, right from the origin). Verbs cover every block: circle, ring, pillar, foot wave, dome, light, shadow, scorch, splat, cut lines, line, star, bursts of any particle layer, flames, fireballs, smoke, embers, bolts, crystals, columns, element slams and hits, around-effects, screen flash, zoom, shake, hitstop, slow motion, time pulse, distortion, point light, numbers, tags, statuses, screen grade, body auras, spirals, beams, zones, chains, whole element ults, sound hooks and nested recipes. Steps can repeat (count, every) and any number can be a [min, max] range.
- Recipes are JSON: they live in a registry, export and import as files, and a test scene has a text box to paste one and click to play it. Writing a new effect is writing a recipe; code is only for new blocks.
- Attach to anything. One call measures any model (bounds give radius, height and feet), finds its meshes (skinned or not), wires a weapon or limb from an object or a bone, and returns a handle with every effect on it: aura, trail, hits, projectiles, casts, ult, statuses, around-effects, death and spawn. Players, enemies, bosses and props all go through it, so a new character needs no VFX code.
- Nothing is rigid, and nothing is hard unless asked:
  - Edge softness is one global setting that every shader's edge function respects, from hard cel (0) to smooth (1). The default is about 0.45. Sim fire and smoke, trails, arcs, stars, shards, crystals, bolts, rings, circles, zones all follow it. Ink splats stay crisp on purpose.
  - Looseness is one global setting: trails wander sideways and up along the swing, shells and domes breathe and wave, circle arcs wobble and curl, particles drift on a slow field, vary in size (a few big, many small) and in hue, and nothing in one burst matches its neighbour.
  - Particles can orbit (a ring of motes, stun stars, shards circling a target) with radius spread and bob, and keep orbiting as the target moves.
  - No block ends: trails and sweeps fade in at the swing's start, arcs taper to points, lines taper at both ends, every decay erodes from the thin parts.
- The screen is part of the effect (screen grade). A grade changes the world's saturation, contrast, brightness, tint and vignette, or fades it to a colour, with an attack, hold and release envelope, while bright or saturated pixels (the effects) keep their colour. Presets: ult (the world greys and darkens while the hold charges), void, heat, freeze, shock, holy, fade-out, white-out. Several grades combine. Powerful spells use them: the world drains, the spell pops, the colour comes back on release. To know where the effects are, keep every effect under one group and render that group alone into a small mask while a grade is live; translucent effects (sweeps, mist, glows) then keep their colour too, not only the bright ones. Grade in perceptual space so a dark floor never goes black.
- Time is part of the effect: slow motion, time pulses (grey inside an expanding ring), hitstop, zoom punches.
- Zones, beams, chains, ghosts:
  - telegraph zones in any shape (disc, cone, strip, rectangle, ring, and a seam: a pointed, wavering lens for rifts and cracks), every corner rounded, that fill in along a bright front with soft, noise-broken bands of light, flash when the attack lands, then retract
  - beams between two points (or two moving things): a white-hot gaussian core, the element colour round it and a soft glow; the centre line and the edges warped by noise that flows from source to target; two strands spiralling round it, irregular and noise-warped; round caps, never a square end; a charge orb at the source that swells to about 120% and settles; an impact orb with noise-distorted rings rippling out; sparks at both ends; light on the floor and on characters; grow, hold and dissolve phases (it thins and erodes away from the source). Each element has its look: lightning jagged and re-striking, fire flame-licked, water flowing bands, dark a black core with a violet rim.
  - chain lightning between any list of points, re-forking every few frames, a star at each
  - afterimage ghosts: translucent additive copies of a moving body left along its path

Rules every effect obeys (check every capture against them)
- Edges and ends: no hard straight lines and no square 90° ends anywhere. Every stroke tapers to points at both ends (arcs, ticks, lines, streaks, bolts, zaps, beam strands, trails) and every ribbon fades in at its start. Across its width a stroke falls off softly. A card or quad never shows its own rectangle: fade toward every quad edge, including halos. No stripes of equal spacing; and never sample a texture's root row across many pixels (it smears into a comb).
- The ground: nothing on the floor is a flat opaque disc. Floor marks are light: premultiplied "light over" blending that adds colour and only partly covers; fills strongest toward the rim and faint inside, mottled by noise, faded at their edges. Only scorches and splats darken the floor. A sweep never closes into a disc, and a trail never into a full ring: both age by the angle swept as well as by time (so spins and slow-motion ults read as crescents), and the sweep stays see-through however big the hit.
- Nothing floats: effects attach to anchors (the feet line, chest, head, the weapon's base-to-tip line, the body's outline as the camera sees it). Particles on a body are born on its silhouette; auras stand just behind it; frost and flames over the feet sit just in front of it; nothing spawns in a ball round the chest. A cylinder is a short pop that rises from the feet and tapers off (power-ups, heals, level ups); nothing wraps the body in a lasting tube. The element wraps the weapon itself, and shed particles come off along the blade only while it moves. Measure bodies without their weapon.
- The top-down camera: judge everything at gameplay size. Tall vertical shapes grow toward the camera, so keep pillars under about 4 m, fade anything that comes within about 7 m of the camera, and measure a cylinder's silhouette around its vertical axis (a plain fresnel lights the whole shell from above, and it reads as a giant ring).
- Identity: every element, status, buff, debuff and ult has a signature no other shares (a shape, a motion and a place on the body), readable at a glance in a crowd. Colour alone is never the only difference.
- Keep a catalog file next to the engine listing every element, ult, status, around-effect, death, circle, grade, recipe, verb and block, with these rules. Update it in the same change that adds anything (a small script that fails when a registry entry is missing from it keeps it honest), and capture every new effect at gameplay size before calling it done.

Shapes come from simulation, not shader maths
- Bake fire and smoke from a small 2D fluid simulation once at start-up, in a worker so the first frame doesn't hitch. Use stable fluids: advection, buoyancy from heat, vorticity confinement for the curling tongues and rolling smoke, a pressure solve, and an expansion term so bursts push outward. Record each into a flipbook atlas whose channels are density, heat, and height (blurred density). Bake at least a looping flame, a one-shot fireball that flares, tears into tongues and cools into smoke, and a one-shot billowing smoke puff. Prebaked atlases from EmberGen or Houdini are an equal alternative if the project prefers assets.
- Colour comes from a gradient map, not from the texture. For fire, heat maps through smoke → deep → main → core, and deep is only a thin rim. For smoke, the element's colour is lit by the height channel. This is why the three colours stay tweakable.
- Blend between flipbook frames. Flip sprites at random and offset their phase so no two look alike. Add a little noise warp so the shapes don't read as a loop.
- Use hand-built shapes only where a sim can't help: the crescent arcs, crystals, bolts, crowns of water sheets, rings.

Soft and hard, mixed
- Every shape has a crisp silhouette and a soft inner falloff. A softness setting runs from hard cel (0) to soft painterly (1), and the default is about a third. Thresholds are anti-aliased (fwidth), never blurred into fog.
- Effects die by eroding along their height or density (the thin parts go first and the thick heart keeps its volume), not by lowering alpha.

Smoke has volume
- Each smoke sprite is lit from its own height map. Normals from the height gradient light it with three soft-stepped tones (shadow, body, lit), and the lit tone of dark soot stays dark. Smoke over fire gets the fire's colour on its shadowed underside, fading as it rises.
- Use a few big, overlapping, slowly rotating sprites that expand and rise, never a scatter of small balls.

Effects touch the world
- Every hit and slam puts light on the floor: an additive pool in the element's colour that rises in a few frames and dies out, flickering for fire and lightning. A soft dark pool sits under bright effects: darkening the background leaves headroom for the glow, so the hit reads brighter without more bloom.
- A small pool of point lights lights the characters for a moment on hits.
- Slams leave a faint mark that fades over a few seconds: a scorch, a wet patch, frost or slime. It is soft-edged and low-contrast, so it looks like part of the floor. Never cracks or hard lines.

Hit timing, in layers
- A flash of about 0.08 s grabs the eye (the 4-point star and a light spike). Then the main shape plays (the fireball, the crystal cluster, the bolts), then the sparks (fast stretched streaks, which act as motion blur), and last the things that linger (embers drifting up, smoke rising off the burn).
- Swings draw in about a tenth of a second. Fast in, slow out. Hitstop and a small shake on contact.

Three tones and shapes with character
- Every element uses three colours: core (near white), main (the identity colour) and deep (a darker, hue-shifted edge). Bands follow the shape, never run as parallel stripes.
- Every element shows its signature shape even when small. Fire has real tongues (from the sim) that tear off and lean back along the motion. Water has sheets and crowns that break into droplets, with mist. Ice has teeth and facets, with cold mist rolling low. Wind has whirl lines, wisps and dust. Poison drips, boils and gasses. Lightning forks.
- Nothing is a plain band or a straight edge. Dashes have no flat smear band: speed lines, dust and element flames carry them.

Restraint
- Fewer, bigger, clearer pieces. Mid-tone colours with a small hot core, not everything white. Match the size of an effect to its importance. Effects clear quickly so the next attack stays readable.

Tweakable look
- Each element has three colours and look settings that all of its shaders read:
  - glow (the multiplier on the hot core, which the bloom catches)
  - tongue height (it lowers the fire threshold so licks reach further)
  - curl
  - noise amount and scale (the warp on the sim shapes)
  - flow speed (the flipbook rate)
  - shading (the lit band on smoke)
  - softness
- Expose them all in the test scenes and the settings file.

What makes it look bad (fix any of these on sight)
- Procedural blobs that read as balls, rocks or broccoli instead of smoke. Scattered dot particles. Blurry fog glows.
- Flat red masses in fire (deep tone too wide). Grey "lit" soot. Too much smoke that buries the next hit.
- Parallel colour stripes, straight smear bands, faceted trails (the trail must be a smooth curve through its samples).
- Effects that light nothing, or ground marks with hard cracks.
- Effects that pop in or vanish without erosion.

## 2. The elements, on the sword first

The sword is the main carrier. Each element changes the weapon trail itself, what the blade sheds while it moves, what happens on a hit, and what happens when the sword slams the ground. Every colour comes from the element's palette setting (core, main, deep), shared with spells.

- Energy (no element): the base kit. A thin blade glow that ripples toward the tip like running water, a crescent trail whose colours blend into each other with only the outer edge crisp, soft streaks shed off the blade, and hits whose energy wraps around the struck object in the swing direction.
- Fire: the crescent is a row of simulated flames (the looping flame flipbook) rooted on its inner rim. Their hot bases merge into the bright band, their tips tear off past the cutting edge and lean back along the swing, and a continuous hot edge follows right behind the blade. The blade sheds small sim flames and embers. A hit flashes, lights the floor and the target, and throws a sim fireball at the contact with two smaller ones carried along the swing. Then come licks and falling spark streaks, and last embers and dark soot lit orange from below. A slam is a big fireball plus a ring of smaller ones, flames left standing on a ring, sparks, embers, rising lit soot, a flickering floor light and a fading scorch.
- Lightning: a thin white crescent with a violet edge, and jagged white bolts running along it that re-randomise several times a second. The blade sheds zigzag sparks. Hits make cel bolts crawl over the target's surface with gold 4-point stars. Slams strike from the sky with ground forks.
- Water: a few curving strands that swirl along the swing, broken into pieces, with white highlight lines and a broken foam edge. The blade sheds droplets that fall and land. Hits throw a crown of droplets, a puff of mist and ripple rings at the target's base. Slams spin water arcs on the ground, throw a crown and mist, and leave a wet patch.
- Wind: at rest a calm see-through current along the blade with thin gusts sliding along its edges (never lines criss-crossing it). The blade sheds soft wisps and speed lines, never leaf or star shapes. Hits wrap a whirl around the target with wisps. Slams spin flat whirl arcs, wisps and dust.
- Ice: a cold crescent with a sawtooth outer edge and a white cutting line. The blade sheds shards and glints. Hits grow a cluster of faceted crystals out of the target that shatter after half a second into shards. Slams grow a ring of crystals that shatter, with cold mist rolling out low and a frost patch.
- Poison: a thick slime crescent that drips off its inner edge, with bubbles in it. The blade sheds drips and bubbles. Hits splat drips, bubbles and lit green gas. Slams leave a boil, a ring of gas, bubbles, drips and a fading slime mark.
- Dark: black flame. The trail is the simulated flame with the map inverted: a near-black violet heart, glowing violet edges, a pale lilac cutting line. It sheds black flames and dark wisps lit violet from beneath. Hits implode first (arcs collapse in, the image pinches, the light drains), then burst into black flame with violet shards. Slams pull in, then spread a void pool with a dark pillar rising out of it. The status is curse.
- The character's aura motes take the element's shape too (flame flecks, zaps, bubbles, stars), never plain dots.
- The same elements cast as spells: a point cast uses the element's slam, a path cast draws a stroke (a wall of simulated flames standing on the path, with floor light and a scorch, a chain of bolts, a low water wave, a gust, a line of crystals, a trail of toxic puffs).
- Attacks go in every direction (horizontal, overhead, rising, diagonal, spinning, slams), so effects follow the real weapon motion, never a horizontal plane.

## 3. How to build the VFX runtime

- Particle layers: one instanced draw call per layer, CPU-simulated with fixed-size buffers and no per-frame allocation. A layer is either a flipbook (sim smoke, looping flame, fireball: frame blending, gradient map, erosion, height lighting, a pivot so flames stand on their base, per-particle tones core, main and deep) or a drawn shape (shard, streak, star, drop, zap, bubble) with bands computed in its shader.
- Particle features: lifetime curves for size, colour and alpha; drag and gravity; a smooth drift field (velocity eases toward a slow, wide flow, never jitter) with rise; floor collision with bounce; a random seed per particle.
- Emitters: bursts, rates over time, follow a point or an object, shapes (point, sphere, disc, ring, and a segment for strokes), velocity modes (radial, cone, none), inherited velocity.
- Tongue shapes: a lathe shell for water crowns, slime boils and whirls, drawn with an explicit tongue shader (pointed peaks of random height that sway), rising fast and eroding away. Fire uses the sim flipbooks instead.
- Meshes: the sweep (a second surface built from the same blade samples, from the hand out to `reach` blade lengths, its own see-through shader, a fade-in at the swing's start), thin camera-facing lines (cut lines, tracers; they taper and face the camera around their own axis), the white-flash hook on struck objects, ink splat decals, the weapon trail (records base and tip in world space, sampled several times per frame, drawn as a smooth Catmull-Rom curve, one shader with an element switch, able to reach past the tip for tongues and teeth), slash arcs (ring segments carved in the shader), cel bolts (camera-facing jagged ribbons), cel crystals (flat-shaded facets in three bands), ground rings, ribbons, the character aura (an inverted-hull outline on the game's own character outline).
- Hits get contact data from the game's real hit detection: contact point, the struck object's centre and radius, and the weapon velocity. Hitstop and a small camera shake on every hit.
- World contact: ground light, ground shadow and fading marks as cheap decals that work on any floor material, plus a small pool of point lights for the characters.
- Flipbook baker: the fluid sim and atlas packer, run in a worker at start-up, with fixed atlas sizes so textures can bind before the bake ends.
- Effects are data. Each element is a recipe (trail style, shed particles, hit, slam, stroke, palette) that the game can export and load without code changes. Code provides the building blocks; recipes combine them.
- API: set the weapon's element, play an element's hit at a contact, its slam at a point, its spell along a path. Gameplay calls these from its real hooks, never from demo code paths.

## 4. Quality tiers

The same effects at three tiers, chosen automatically from the device and overridable in settings.

- High: full particle counts, multi-octave noise in the shaders, the light pool, optional small bloom.
- Medium: about 60% of the particles, fewer lights, the same shaders.
- Low (mobile): about 35% of the particles, no point lights (keep the floor decals), single-octave noise, no bloom, flipbook frames at half resolution, a lower render scale if needed.
- Every tier keeps the identity of each effect: the trail shape and the hit shapes stay, only the particle counts drop.
- Set a budget per tier (particles per layer, lights, draw calls, milliseconds per frame), show it in the test scene, and keep a full fight inside it.

## 5. The cards

The game keeps its own HUD. This system only owns how a card looks, in every place the HUD shows one. Cards render in the UI layer on top of the 3D view, outside post-processing, so they stay sharp. Use the game's own card data and stats.

Tokens
- Dark surfaces (ink 0, 1, 2), hairlines (bone at 14%), text in bone, bone-dim and bone-faint, brass for the one ornament (a ◆), gain and deduct colours, reserved colours for players and enemies. Define them once as variables and use nothing else. 4 px grid. Two typefaces as variables (a display face for names, a clean sans with tabular numbers for everything else).

Cards
- Three layouts from one record: full (240 × 336), inspect (360 × 504) and mini (112 × 156). The mini card is its own layout, not a scaled-down full card.
- Matte. The art fills the whole card, and the dark body fades in over its lower part so the art stays large behind the name and text. No top bar, no diagonal lines, no gloss.
- A thin, static outline made of the card's own three colour roles, visible on the front and the back. The back is blank for now: the body colour plus that outline.
- Gains and deducts are shown by better or worse for the holder, not by sign: a stat table says which direction is good, and the card picks the colour and ▲ or ▼ from it. Colour, arrow and sign never disagree.
- Small line icons beside stat names are optional (a setting). Never use an icon as the card's art.
- Art: the card's illustration, run through an anime filter when drawn (slight simplify, posterize to a few levels, ink where tones meet). Until the art exists, a painted placeholder in the card's colour (dark ground, a rim of the card's light, soft depth), different per card, painted off the main thread or in idle time so it never stalls a frame.
- Card text never overflows: long names shrink, and every card is checked at every size.

Screen layout reference (optional)
- If the game's HUD is ever reorganised, a layout worth comparing against: each corner answers one question. Top left, how am I (HP and stamina); top centre, boss or elite bar; top right, the room (foes left); bottom left, the live stat block; bottom centre, the card slots; bottom right, the deck and its draw timer. The middle stays empty for the fight, and nothing sits within 32 px of the screen edge at 1080p. This is a reference, not a task: don't change the game's HUD unless asked.

## 6. Settings and exports

- Add a VFX and UI section to the game's existing settings files, in the project's format and location. Don't invent a parallel config system. Represent every value in the JSON at the end with the same meaning and units.
- At boot, load settings before any scene is created and pass them to both systems. Systems read settings; they never hard-code colours or tuning values.
- Live changes: when a value changes at runtime, the affected materials, emitters and UI update without a reload.
- Validate on load: fall back to defaults for missing keys, and warn instead of crashing on bad values.
- Units: lengths in metres, times in seconds, colours as sRGB hex (convert to linear for shaders); amounts and sizes are multipliers.
- Exports, from the test scenes in dev builds: the current settings as JSON, each effect recipe as JSON, and the card data as JSON. Imports accept the same files. Version every file and migrate old versions on load.

## 7. Test scenes inside the game

Add them where the project keeps its debug or test scenes, reachable the same way.

- Element sandbox: a floor and one training dummy. Pick an element, click to cast at a point, click and drag to cast along the stroke. Controls for every palette and tuning value, the quality tier, slow motion, clear, and a demo loop. An overlay shows frame time, particle counts, active lights and draw calls.
- Melee scene: the real character, the real weapon and a few targets, playing combos (horizontal, overhead, rising, spin, slam) and a dash through the real gameplay hooks, with an element picker for the weapon.
- Card scene: every card at full, mini and inspect size and its blank back, a turntable for the selected card, and an art upload that runs the anime filter, so new art can be checked before it goes into the game's HUD.
- Every test scene has a capture mode: a fixed seed, a fixed time step and scripted sequences, so section 0's review loop is repeatable.

## 8. Performance

- Bounded particle counts per layer, no per-frame allocations in hot paths.
- The flipbook bake (three atlases, about 1 s of CPU) runs once in a worker; cache the result if start-up time matters.
- Smoke sprites cost several texture reads each (for normals): keep their count low and their size large.
- A full fight stays inside the tier budget.

## 8a. The engine's API (what any game calls)

- `attach(vfx, object, { element, merges, pals, weapon, feedback })` → actor handle: `swing`, `hit`, `shoot`, `pierce`, `bash`, `cast`, `ult`, `status`, `around`, `number`, `die`, `spawn`, `setElements`, `update`.
- `playRecipe(vfx, recipe, { p, dir, pals, element, fb, target })` and the `RECIPES` registry.
- `vfx.grade(preset | options)`, `vfx.slowMo`, `vfx.timePulse`, `vfx.zoomPunch`, `vfx.screenFlash`, `vfx.distort`, `vfx.hitstop`, `vfx.shake`, `vfx.whiteFlash`.
- `zoneFx`, `beam`, `chain`, `ghosts`, `hitAt`, `projectile`, `pierce`, `bash`, `castAt`, `chargeUlt`, `die`, `materialize`, `playAround`.
- Body and weapon: `bodyAura(vfx, pal, object, { mode, width, reach, cover, shell, bands })`, a `silhouette` emitter shape, `spiral`, `onMove`, the blade sheath, `measure(object, { exclude })`. Set `vfx.camera` so they align to the view.
- Each frame: the distortion/grade pass update and the effect mask render (`renderEffectMask`) before the composer renders.
- Look settings per element: colours (core, main, deep), fill, smear, glow, tongue, curl, noise, noise scale, flow, shade, softness, looseness. Global: bloom, circle style, ink colour, sweep reach and life.

## 8b. Extending the system (it must stay open)

The user will keep adding elements, statuses, around-effects, deaths and modifiers. Every one plugs into a registry and is picked up everywhere with no other changes:
- element: palette, trail id, shed, hit, slam, status and death
- status: colour, glow, tick, label, buff flag, its body signature (an fx function built from silhouette particles, body auras and orbits at a landmark) and its ring
- ult: charge accent, stage pop, release, and the accent it adds when merged into another element's ult
- around-effect: a function of (vfx, target, ctx)
- death style: dir, dur, edge, prep, burst, mark
- circle preset: a layer list
- recipe: a JSON step list in the recipe registry
- grade preset: saturation, contrast, brightness, tint, vignette, fade, keep, envelope
- recipe verb (only when a new block is needed): a function of (vfx, step, ctx)

Each new piece is built only from the shared blocks (designed circles, cylinders, lines, chevrons, flipbooks, decals, light, distortion, numbers), so it keeps the house style automatically. Document each registry in the code with one worked example.

## 9. The example base project: MapCtrl

- A three.js, top-down 3D action deckbuilder with melee heroes. You become your cards: three slots on the board, a deck with a draw timer, a hand rule, and stats that change as cards attach and leave.
- Display type Chakra Petch (heavy italic for card names), body Archivo with tabular numbers.
- Reserved colours: player 1 amber #FF9A3C, player 2 cyan #3CD6FF, enemies magenta #E83A8C.
- Twenty starter cards, each with an augment and a deduct, a hex colour, a category (stat, effect, element) and an element where it has one. Card hexes drive both the card and the VFX palette of its element.

## 10. Acceptance checks (loop until every one passes)

Effects
- A new character is attached with one call and immediately has aura, trail, hits, statuses, deaths and around-effects in the house style.
- A new effect can be written as a recipe, pasted into the test scene and played without touching code.
- With edge softness at its default, no effect shows a hard cel line; with it at 0, the clean cel look returns. With looseness up, no two swings, bursts or circles look alike.
- A big spell drains the world's colour and brings it back on release, and the spell stays in colour throughout.
- A fist, a spear, a shield, a projectile, a caster and a boss with no weapon each produce effects in the same style, with no sword-specific code.
- Two merged elements read in a single slash, a single hit and a single death.
- The ult feels like the biggest moment in the game: time bends, every element shows, and the frame never washes out.
- Every enemy death is recognisably caused by what killed it, and combined causes show both.
- Heavy attacks show anticipation, and crits show a zoom punch, screen flash, crit circle and light bending. Played at full speed, they feel like impact, not noise.
- No circle anywhere is a plain ring: every one has tapered arcs, ticks or petals.
- Zoomed in on any frame: no hard straight line, no square end, no visible quad or card rectangle, no comb of stripes, no flat opaque disc on the floor. A spin attack and a slow-motion ult swing read as crescents, never filled circles.
- Nothing floats: on a burning, cursed, raging or buffed character every flame and particle sits on the body's outline, over its feet or at a named landmark, from the game camera and when the character moves. The element wraps the weapon.
- Each element's ult is recognisable from a single frame of its release, and each buff, debuff and status is recognisable on a character in a crowd, with colour turned off.
- Nothing tall reaches the camera and fills the screen: pillars, columns and beams stay inside the frame at the game camera.
- The catalog file lists everything the engine can play and is current.
- Numbers read instantly. A crit number is unmistakable. Status ticks and indicator rings tell what is affecting the target and how much, without any UI panel.
- At the game camera, a single frame of a hit shows the white target, the cut lines, the see-through sweep with its rim, and the splat, and it holds up beside a frame from the reference clips.
- With ten enemies and two players fighting, every attack is still readable: sweeps stay see-through and nothing buries the next hit.
- Every element on the sword, captured mid-swing, on a hit and on a slam, and as a spell (point and path), at every tier, passes the "What makes it look bad" list in section 1.
- Slowed to 20%, each trail is a smooth crescent whose bands follow its shape, and it erodes away instead of fading.
- Shed and impact particles are bold shapes (sim flames, stars, drops, shards, lit smoke); there is no scatter of tiny dots anywhere.
- Fire, frame by frame: tongues tear off and curl, the fireball cools into dark smoke, deep is only a thin rim, and soot stays dark where it is lit.
- Smoke has a lit side and a shadow side, overlaps into one mass and erodes from its thin edges; it never reads as separate balls or rocks.
- Every hit lights the floor and the target for a moment; slam marks are soft and gone in a few seconds.
- The flipbook bake finishes off the main thread, and the first frames before it ends render without errors.
- Each element is recognisable from a single still frame with colour turned off (by shape alone).
- A low-tier capture is recognisably the same effect as the high-tier one.

Cards
- Every card renders at full, mini and inspect sizes without overflow, front and back.
- Gains and deducts read correctly with colour turned off.
- Numbers use tabular figures, and all card text is at least 10 px at 1080p.

Systems
- The game starts with the look applied from its settings file, and nothing is hard-coded.
- Changing a value in the settings file changes the game on the next launch; changing it in a test scene changes it live.
- Exports re-import to the same result.
- Frame rate holds during a full fight on the low tier on a mid-range phone.

Current values from the Style Lab, to use as defaults:

```json
{
  "version": 1,
  "vfx": {
    "palette": {
      "core": "#f2fdff",
      "main": "#55d6ff",
      "deep": "#1d4fe0"
    },
    "dust": "#bdb3a6",
    "auraStrength": 0,
    "bladeAura": 0.35,
    "fxScale": 1.35,
    "smokeSoft": 0.75,
    "circles": "soft",
    "specialStyle": "auto",
    "pullOut": 1.45,
    "outlineWidth": 0.022,
    "footGlow": 0.12,
    "embers": 0.35,
    "emberSize": 1,
    "trailLife": 0.18,
    "sweepReach": 1.8,
    "sweepLife": 1.5,
    "hitstop": 0.055,
    "shake": 0.22,
    "ink": "#6e1020",
    "element": "fire",
    "merge": "none",
    "elements": {
      "fire": {
        "core": "#fff3b0",
        "main": "#ff8a1f",
        "deep": "#d1301b"
      },
      "lightning": {
        "core": "#ffffff",
        "main": "#9fb6ff",
        "deep": "#6a3df0"
      },
      "water": {
        "core": "#effcff",
        "main": "#3cb8ff",
        "deep": "#1748c9"
      },
      "wind": {
        "core": "#ffffff",
        "main": "#8ff5cf",
        "deep": "#2fae8e"
      },
      "ice": {
        "core": "#ffffff",
        "main": "#a9ecff",
        "deep": "#3d8fe0"
      },
      "poison": {
        "core": "#efffa8",
        "main": "#86e534",
        "deep": "#2f8f1e"
      },
      "dark": {
        "core": "#efe2ff",
        "main": "#9b5cff",
        "deep": "#1c0a33"
      }
    },
    "looks": {
      "energy": {
        "noise": 1,
        "noiseScale": 1,
        "tongue": 1,
        "curl": 0.4,
        "flow": 1,
        "glow": 1.2,
        "shade": 0.6,
        "soft": 0.3,
        "fill": 0.38,
        "smear": 0
      },
      "fire": {
        "noise": 1.2,
        "noiseScale": 1,
        "tongue": 1.3,
        "curl": 0.7,
        "flow": 1.2,
        "glow": 1.6,
        "shade": 0.6,
        "soft": 0.35,
        "fill": 0.3,
        "smear": 0
      },
      "lightning": {
        "noise": 1,
        "noiseScale": 1,
        "tongue": 1,
        "curl": 0.3,
        "flow": 1.4,
        "glow": 1.8,
        "shade": 0.5,
        "soft": 0.15,
        "fill": 0.3,
        "smear": 0
      },
      "water": {
        "noise": 1,
        "noiseScale": 1,
        "tongue": 1.1,
        "curl": 0.6,
        "flow": 1,
        "glow": 1.2,
        "shade": 0.7,
        "soft": 0.35,
        "fill": 0.34,
        "smear": 0
      },
      "wind": {
        "noise": 0.8,
        "noiseScale": 1,
        "tongue": 1,
        "curl": 1,
        "flow": 1.3,
        "glow": 1.2,
        "shade": 0.5,
        "soft": 0.3,
        "fill": 0.3,
        "smear": 0
      },
      "ice": {
        "noise": 0.8,
        "noiseScale": 1,
        "tongue": 1.1,
        "curl": 0.2,
        "flow": 0.6,
        "glow": 1.4,
        "shade": 0.7,
        "soft": 0.2,
        "fill": 0.32,
        "smear": 0
      },
      "poison": {
        "noise": 1.2,
        "noiseScale": 1,
        "tongue": 1,
        "curl": 0.5,
        "flow": 0.8,
        "glow": 1.1,
        "shade": 0.7,
        "soft": 0.45,
        "fill": 0.3,
        "smear": 0
      },
      "dark": {
        "noise": 1.1,
        "noiseScale": 1,
        "tongue": 1.2,
        "curl": 0.8,
        "flow": 0.9,
        "glow": 1.4,
        "shade": 0.5,
        "soft": 0.3,
        "fill": 0.32,
        "smear": 0
      }
    },
    "bloom": 0.45
  },
  "sandbox": {
    "element": "fire",
    "floor": "stone",
    "zoom": 13,
    "bloom": 0.45,
    "bloomRadius": 0.22,
    "bloomThreshold": 0.9,
    "exposure": 1,
    "ambient": 0.05,
    "lights": 1,
    "quality": "high",
    "density": 1,
    "size": 1
  },
  "cards": {
    "border": 2,
    "fade": "smooth",
    "celArt": true,
    "levels": 4,
    "ink": 0.55
  },
  "hud": {
    "reduceMotion": false,
    "cardStatIcons": true
  }
}
```

## Appendix: the MapCtrl card spec

The detailed spec behind section 5, written for MapCtrl. Where it and section 5 disagree, section 5 wins: cards are matte with full-bleed art, the back is blank with the thin outline, display type is Chakra Petch rather than Fraunces, and card art is never an icon. The HUD layout part at the end is a reference only; the game keeps its own HUD.

### Design tokens

All sizes are at 1920 × 1080 with UI scale 1.0, on a 4 px grid. Define these once as CSS variables and use nothing else.

**Surfaces and lines**

| Token | Value | Use |
| --- | --- | --- |
| `--ink-0` | `#0B0C0E` | Scrims, bar backing plates, inspect dim |
| `--ink-1` | `#121417` | Card face, panels |
| `--ink-2` | `#1A1D21` | Hover and raised surfaces |
| `--line` | bone at 14% (`rgba(232,220,196,.14)`) | Every border and divider, 1 px |
| `--line-strong` | bone at 28% | Focused or active outlines |

**Text**

| Token | Value | Use |
| --- | --- | --- |
| `--bone` | `#E8DCC4` | Primary text, numbers, your damage numbers |
| `--bone-dim` | `#A39A88` | Secondary text, labels |
| `--bone-faint` | `#6E685E` | Hints, disabled, empty slots |
| `--brass` | `#B8925A` | ◆ motif, ticks, focus ring, timers |
| `--brass-hi` | `#D9B57A` | Brass on hover, timer about to fire |

**Meaning colors**

| Token | Value | Meaning | Rule |
| --- | --- | --- | --- |
| `--gain` | `#9FD3A6` | A stat goes up | Always paired with + and ▲ so it reads without color |
| `--deduct` | `#E2735C` | A stat goes down | Always paired with − and ▼ |
| `--p1` | `#FF9A3C` | Player 1 | Reserved (LOCKED) |
| `--p2` | `#3CD6FF` | Player 2 | Reserved (LOCKED) |
| `--enemy` | `#E83A8C` | Enemies, their bars, their telegraphs, damage you take | Reserved (LOCKED) |
| `--card` | per card hex | The card's identity | Never used for text, see the card hex rule below |

**Card hex rule for UI.** Card hexes were picked for VFX, and some are too dark for UI (Thorns `#4F7A3A`, Umbra `#7A2BE2`). Anywhere a card hex appears as a UI line, glyph or chip, use a lifted copy: convert to OKLab, clamp lightness to at least 0.72, cap chroma at 0.17, convert back. Store it as `--card-ui` next to `--card`. Your OKLab code from the color-blend system already does the conversion.

**Type**

Two families, self-hosted woff2, both free (Google Fonts):

- **Fraunces** (variable; set `opsz` 72, `SOFT` 0, `WONK` 0): card names, room and boss names, big moments. Sharp, old-world serif that fits the shrine-and-slate world without being a fantasy cliché.
- **Archivo** (variable, use the width axis at 87–100): everything else, including labels, numbers, buttons and body text. Always `font-variant-numeric: tabular-nums` so numbers don't jitter when they change.
- **Monospace:** dev tools only.

| Style | Family | Size / line | Weight | Case and tracking |
| --- | --- | --- | --- | --- |
| Card name (full card) | Fraunces | 22 / 24 | 600 | Title Case, 0 |
| Card name (mini card) | Fraunces | 14 / 16 | 600 | Title Case, 0 |
| Boss or room name | Fraunces | 20 / 24 | 600 | Title Case, 0.01em |
| Label | Archivo 87 wdth | 10 / 12 | 600 | UPPERCASE, 0.14em |
| Body (passive text) | Archivo | 13 / 18 | 400 | Sentence case |
| Flavor line | Fraunces italic | 12 / 16 | 400 | Sentence case |
| Stat number (card) | Archivo | 15 / 18 | 600 | tabular |
| HUD big number (HP) | Archivo | 18 / 20 | 600 | tabular |
| Button | Archivo 87 wdth | 11 / 12 | 600 | UPPERCASE, 0.16em |

Minimum text size anywhere is 10 px at 1080p (8 px at 720p). Below that, cut the text instead.

**Shape and depth**

- Radius: cards 6 px, chips and buttons 2 px, bars 1 px.
- Borders: 1 px only. The single exception is the 2 px card-color line on cards.
- Shadows: none on flat UI. Cards cast one shadow only while lifted, dragged or inspected: `0 12px 32px rgba(0,0,0,.55)`.
- Grain: card faces get a 3% monochrome noise overlay so they read as printed objects. Never on text or HUD panels.

**Motion**

| Token | Value | Use |
| --- | --- | --- |
| `--t-fast` | 120 ms | Hover, press |
| `--t-mid` | 220 ms | Show and hide, slot flash |
| `--t-slow` | 360 ms | Card flights, inspect open |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | Things arriving |
| `--ease-in` | `cubic-bezier(.5,0,.8,.4)` | Things leaving |

HUD animations run on real time, not game time, so they keep moving through hitstop and slow motion.

### The card

A card is a dark printed object with a large painted window on top and crisp information below; the art carries the mood, the bottom carries the numbers, and the card's color appears as a single 2 px line between them.

**Sizes.** One design, three layouts. Don't scale the full card down for the HUD; the mini card is its own layout.

| Layout | Size | Where | Shows |
| --- | --- | --- | --- |
| Full | 240 × 336 (5:7) | Draft and deck screens, hub | Everything except the long passive text |
| Inspect | 360 × 504 (full × 1.5) | Inspect screen | Everything, including long passive text and flavor |
| Mini | 112 × 156 | HUD slots, enemy and boss tabs | Art, name, one summary line |

**Full card anatomy (240 × 336), top to bottom**

| Part | Position | Spec |
| --- | --- | --- |
| Shell | Whole card | `--ink-1`, 6 px radius, 1 px `--line` border, 3% grain. No inner border, no bevel |
| Art window | y 0–184 | Bleeds to the top, left and right edges, clipped by the radius. 240 × 184 (about 4:3). No border drawn on it |
| Category chip | x 10, y 10, 22 × 22 | `--ink-0` at 70%, 1 px `--line`, 2 px radius; category glyph 14 px in `--card-ui` (icons section) |
| Scrim | y 120–184 | Linear gradient from transparent to `--ink-1`, so the name always has contrast |
| Name | x 16, baseline y 172 | Fraunces 22/600, `--bone`. One line; names longer than 13 characters drop to 19 px |
| Card line | y 184–186 | 2 px solid `--card-ui`, full width. The only place the card's color is a line |
| Type line | baseline y 204 | Left: label style, `--bone-dim`: `STAT`, `EFFECT` or `ELEMENT · FIRE`. Right: card number `07` in `--bone-faint` |
| Stat rows | from y 214, 22 px each | Gains first, then deducts. Icon 14 px at x 16 in `--bone-dim`; stat name in label style at x 36; value right-aligned at x 224, 15/600 tabular, in `--gain` or `--deduct`, with a ▲ or ▼ 7 px before it |
| Divider | 8 px below the last row | 1 px `--line`, inset 16 px each side. Only when the card has a passive |
| Passive | below the divider | Archivo 13/18 `--bone`, max 2 lines, from the card's `passiveShort` (56 characters max). Keywords like Burn or Chill in 600 weight |
| Footer | baseline y 324 | Left: nothing yet. Right: rarity ◆ marks in `--brass` (optional, see below) |
| Padding | | 16 px left and right, content never closer than 12 px to the bottom |

**Gains and deducts are about better or worse, not the sign.** Fleetfoot's −30% dodge cooldown is a gain, so it shows in `--gain` with ▲. Color, arrow and sign must never disagree with what's good for the holder.

**Stat names on cards** are written in full (`ATTACK SPEED`, `MOVE SPEED`, `DODGE COOLDOWN`). Abbreviations (`AS`, `SPD`) are only for the mini card and HUD, where space is tight.

**Two passive texts per card.** Add `passiveShort` and `passiveFull` to the card data. The face shows the short rule; inspect shows the full one with exact numbers. Example for Frost: short "Hits chill. 4 stacks freeze for 1.5 s.", full "Each hit slows the target 5%. At 4 stacks it freezes for 1.5 s, and the next hit shatters for +100% damage."

**Example: Thorns on the full card**

- Art: a gauntlet wrapped in bramble, rim-lit green.
- Chip: the Thorns glyph (bramble spike) in lifted green.
- Name: Thorns. Type line: `EFFECT` · `10`.
- Row: attack speed icon, `ATTACK SPEED`, `▼ −20%` in `--deduct`.
- Divider, then passive: "**Reflects** 30% of melee damage back to the attacker."
- No red minus badge, no "DEDUCT" label; the ▼ row already says it.

**Mini card (112 × 156)**

| Part | Spec |
| --- | --- |
| Art | y 0–96, cropped from the same art, centered on the subject |
| Card line | y 96–98, 2 px `--card-ui` |
| Name | x 8, baseline y 116, Fraunces 14/600 |
| Summary line | baseline y 136, up to two chips: icon 12 px + signed value, Archivo 11/600 tabular in `--gain` or `--deduct`. Effect-only cards show the deduct chip plus a `◆ PASSIVE` label in `--bone-dim` |
| Shell | Same as full: `--ink-1`, 4 px radius, 1 px `--line` |

**Where the card's color goes, and nowhere else:** the light inside the art, the 2 px card line, the category glyph, and the outline when the card is attached and live (states section). Never on text, never as a fill behind text, never as a glow around the card.

**Card back.** `--ink-1` face, 3% grain, a 1 px `--brass` line inset 6 px, and a single brass ◆ emblem (40 px) in the center with two faint concentric diamond outlines at bone 8%. No text. Used for the deck, draws in flight and enemy cards you haven't seen yet.

**Rarity (optional, not decided yet).** If you add rarity: Common shows no mark, Rare shows ◆ in the footer, Epic shows ◆◆ and swaps the 1 px border from `--line` to `--brass`. Don't use colored frames or gems.

### Card art

Each card gets one painted illustration in the same hand-painted, cel-shaded style as the scene: a single object on a dark ground, lit by the card's own color. Same pipeline as your other assets: one fixed prompt, swap only the subject and color.

**Rules**

- **One subject, centered,** sitting at about 45% of the height so the name and scrim at the bottom never cover it.
- **Object still life, no faces, no full characters.** A weapon, a hand, a piece of armor, a vessel. Characters would compete with your heroes and are hard to keep consistent.
- **Dark ground, colored light.** Background is near-black slate. The only strong light is a rim or glow in the card's hex. That's what makes 20 cards read as one set and each card read as its color.
- **Chunky shapes, few details.** The mini card shows the art at 112 × 96 px, so it must read as a silhouette at that size.
- **No text, frame, border or vignette baked in.** The card adds the scrim and edges.
- **Size:** generate at 4:3 (1600 × 1200), crop to 240 × 184 proportion, export WebP at 720 × 552 (covers the inspect card on 2× screens). Store as `assets/cards/<id>.webp`.

**Prompt (fill in the two brackets)**

```
A single game card illustration, 4:3 landscape. Subject: [SUBJECT]. The subject sits slightly above center and fills about half the frame, with empty dark space around it. Background: near-black slate with a faint soft texture, no scenery, no horizon. Lighting: one strong rim light and soft glow in [COLOR NAME] ([HEX]) coming from behind the subject, everything else dark and muted. Style: stylized 3D, hand-painted and cel-shaded, like Death's Door and Hades: chunky simplified shapes, bold readable silhouette, flat color blocks, very little fine detail. Materials match the world: worn brass, bone-colored cloth, dark iron, slate. No text, no letters, no border, no frame, no vignette, no characters' faces.
```

**Subjects for the 20 cards**

| # | Card | Subject | Color name (hex) |
| --- | --- | --- | --- |
| 01 | Heavy Edge | A massive notched cleaver blade driven into a cracked stone slab, dust rising | rust brown (`#8E5B4A`) |
| 02 | Quickhand | A bandage-wrapped hand flicking a short curved knife, with three faint afterimages of the knife | pale straw (`#F2E6A0`) |
| 03 | Iron Hide | A heavy dented pauldron covered in hexagon plates | steel gray (`#7D8590`) |
| 04 | Vigor | A glowing heart-shaped seed pod held in a cage of roots | sage green (`#6C9A6A`) |
| 05 | Fleetfoot | A single wrapped boot mid-step with wisps trailing from the ankle | lavender (`#B9A7E0`) |
| 06 | Keen Eye | A brass monocle lens catching a sharp starburst glint | gold (`#E8C35A`) |
| 07 | Glass Blade | A cracked crystal sword standing upright, a few shards floating off it | ice white (`#E8F4F8`) |
| 08 | Momentum | A stone wheel with carved chevrons, rolling, with motion streaks | orange (`#FF9E40`) |
| 09 | Second Wind | A single feather rising inside a cracked ring of light | rose (`#E0457B`) |
| 10 | Thorns | An iron gauntlet wrapped in thick bramble thorns | moss green (`#4F7A3A`) |
| 11 | Last Stand | A cracked round shield with light leaking through the cracks | crimson (`#B3132E`) |
| 12 | Riposte | A blade turning aside another blade, the second blade a pale ghost | periwinkle (`#C0C8FF`) |
| 13 | Ember | A curved blade dripping glowing embers | fire red (`#FF4A1C`) |
| 14 | Frost | A blade encased in jagged ice crystals, cold mist rolling off | ice blue (`#9BE7FF`) |
| 15 | Storm | An iron rod with lightning forking off its tip | electric blue (`#4D7CFF`) |
| 16 | Venom | A small glass vial tipped over, thick toxic liquid dripping | acid green (`#7CFF3A`) |
| 17 | Umbra | A cracked bone mask with dark wisps drawing small motes of light into it | violet (`#7A2BE2`) |
| 18 | Radiance | A small stone altar with a halo ring of light above it | warm light (`#FFE38A`) |
| 19 | Dune | An hourglass split open, sand swirling out around it | sand (`#D9A55B`) |
| 20 | Gale | A feather caught in a spiral of wind ribbons | mint (`#5EF2C0`) |

**Generating tips.** Make all 20 in one session with the same reference images attached (your mood image and one finished card you like) so the set stays consistent. Reject anything with a busy background or a subject touching the edges. Check every card at mini size before accepting it.

**Placeholder art (until the paintings exist).** Don't ship the current small icon. Draw this in code instead:

1. Fill the art window with a radial gradient: the card hex at OKLab lightness 0.32 in the center, fading to `--ink-1` at the edges.
2. Draw the card's glyph from the icon set at 96 px, 3 px stroke, in `--card-ui`, at 45% height.
3. Add the 3% grain, and a slow 6 s drift of the gradient's center (a few pixels) so it feels alive.

This already looks intentional, and swapping in the painting later changes nothing else on the card.

### Icons

One line-icon family for everything: stats, card glyphs, statuses and key hints. Drawn as SVG, never as images, so they stay sharp at every scale.

**Drawing rules**

- 16 × 16 grid with 2 px padding, so the live area is 12 × 12.
- 1.5 px stroke at 16 px, 1.25 px at 12 px, 3 px at the 96 px placeholder size. Butt caps, miter joins: sharp, to match the blades and slate.
- Outline only. The one exception is a filled ◆, which means "active" or "selected".
- One color per icon, set by its context (`--bone-dim` on cards, `--card-ui` for card glyphs, the element hex for statuses).
- Keep them geometric and simple. If an icon needs more than 4 strokes, it's too detailed.

**Stats** (one name and abbreviation per stat, used everywhere)

| Stat | Abbrev. | Icon |
| --- | --- | --- |
| Max HP | HP | Heart outline |
| Attack | ATK | Single diagonal blade with a short crossguard |
| Attack speed | AS | The ATK blade with two short speed lines behind it |
| Move speed | SPD | Two chevrons pointing right (») |
| Damage reduction | DR | Shield outline |
| Crit chance | CRIT | Four-point star |
| Crit damage | CDMG | Four-point star with a small + at top right |
| Dodge cooldown | DODGE | Dashed arc ending in an arrowhead |
| Stamina | STAM | Three short bars rising left to right |

The current inspect screen lists DR, DEF and ARM as three separate stats. The card pool only uses damage reduction. Pick one (DR) and remove the others, or define what each does before giving them icons.

**Card glyphs** (the chip on each card and the placeholder art)

| Card | Glyph |
| --- | --- |
| Heavy Edge | ATK blade, drawn at 2 px for weight |
| Quickhand | AS icon |
| Iron Hide | Shield with a hexagon inside |
| Vigor | Heart with a pulse line |
| Fleetfoot | SPD chevrons with a trailing wisp |
| Keen Eye | Almond eye with a star glint |
| Glass Blade | Blade with a crack line across it |
| Momentum | Three stacked chevrons pointing up |
| Second Wind | Broken ring with an arrow rising through the gap |
| Thorns | A short vine with three spikes |
| Last Stand | Shield with a crack down the middle |
| Riposte | Arrow hitting a line and bouncing back |
| Ember | Flame teardrop |
| Frost | Six-spoke snowflake inside a hexagon |
| Storm | Zigzag bolt |
| Venom | Droplet with a small bubble |
| Umbra | Crescent |
| Radiance | Circle with eight short rays |
| Dune | Three stacked wavy lines |
| Gale | Spiral with a tail |

**Category labels** go in the type line as words (`STAT`, `EFFECT`, `ELEMENT · FIRE`), not as extra icons.

**Status pips** (shown on enemies, and on you when an enemy card applies one)

- 12 px glyph on a 16 px `--ink-0` circle at 80%, with a 1 px ring in the status color.
- The ring drains clockwise to show remaining duration.
- Stack count bottom-right, Archivo 10/600 tabular, `--bone`, only when stacks are 2 or more.
- Status colors are fixed per element, never the player's blended color, so co-op players can read them no matter who applied them.

| Status | Glyph | Color |
| --- | --- | --- |
| Burn | Flame | `#FF4A1C` |
| Chill | Snowflake; ring fills a quarter per stack | `#9BE7FF` |
| Frozen | Snowflake, filled | `#9BE7FF` |
| Shock | Bolt | `#4D7CFF` |
| Toxin | Droplet | `#7CFF3A` |
| Radiant mark | Small sun; counts to 3 | `#FFE38A` |
| Sunder | Shield with a notch missing | `#D9A55B` |

**Key hints.** Show keys as small keycaps: 16 px tall, min 16 px wide, 1 px `--line` border, 2 px radius, Archivo 10/600 `--bone`. For example `R` next to the deck, `Esc` on the inspect screen. Swap to gamepad glyphs when the last input was a gamepad.

### HUD layout (reference only)

The HUD lives in the four corners plus the bottom center, and the middle of the screen stays empty for the fight. Each corner answers one question: how am I, what's my build, what's next, how's the room.

**Safe area.** Nothing closer than 32 px to any screen edge (at 1080p). No full-width lines or bars along the edges; the long hairlines under today's HUD go.

| Zone | Question | Contents |
| --- | --- | --- |
| Top left | How am I? | Your HP and stamina |
| Top center | What am I fighting? | Boss or elite bar, only when one is present. Room name for 2 s on entering a room |
| Top right | How's the room? | Foes left and room number |
| Bottom left | What's my build doing? | Live stat block |
| Bottom center | What do I have? | The three slots |
| Bottom right | What's next? | Deck and draw timer |
| Over characters | Who's hurt? | Overhead bars (next section) |

**Top left: you**

- Line 1: a 10 px ◆ filled with your current player color (the card blend), then `THE VAGRANT` in label style `--bone-dim`. In co-op, the ◆ is outlined in your team color.
- Line 2: HP bar, 320 × 10, on a backing plate (`--ink-0` at 70%, 2 px padding, 1 px radius). Fill in your team color (`--p1` or `--p2`). Notches every 25 HP as 1 px gaps. Right of the bar, 12 px away: `100` in Archivo 18/600 `--bone` and ` / 100` in 13 `--bone-dim`.
- Line 3, 4 px below: stamina bar, 320 × 3, `--bone` at 60%, same plate. Fades to 30% opacity when full.
- No portrait. The character is already on screen.

**Top right: the room**

- `ROOM 3` in label style `--bone-dim`, right-aligned.
- Below it: foes left as a big number, `4` in Archivo 24/600 `--bone`, then ` / 6 FOES` in label style. When it reaches 0, it swaps to `CLEAR` in `--brass` for 2 s.
- Off-screen foes: a small `--enemy` chevron on the screen edge (inside the safe area) pointing toward each one, 50% opacity, full opacity when it's winding up an attack.

**Bottom left: live stats**

- A 2 × 3 grid, 72 px per column, 20 px per row: icon 14 px, abbreviation in label style, value in Archivo 15/600 tabular.
- Always shown: ATK, AS, SPD, DR, CRIT, DODGE. CDMG and STAM appear only when a card changes them.
- Each value shows the final number (`ATK 15`, `AS 80%`). If cards changed it, a small ▲ or ▼ in `--gain` or `--deduct` sits after it. Hover or hold Alt to see the base value.
- When a card attaches or leaves, the affected rows flash and count (states section).

**Bottom center: slots**

- Three slots of 112 × 156, 12 px apart (360 px total), 32 px from the bottom.
- Slot keycaps `1` `2` `3` centered under each slot, overlapping the bottom edge by half.
- The hint line ("Open a card to make room") sits 12 px above the rail only when needed.

**Bottom right: deck**

- Card back at 104 × 146 with the timer border (states section).
- To its left, right-aligned: `DECK` label, `19 / 20` in Archivo 18/600, then `NEXT 24.0s` or the `R DRAW` keycap.

**Scale.** UI scale = the smaller of (screen width / 1920) and (screen height / 1080), clamped to 0.75–1.5, times a user setting (80–120%). Positions, sizes and fonts all scale together. Round final positions to whole pixels.
