import * as THREE from 'three';
import { fx, SPACE } from './space.js';
import { circleFx } from './circles.js';
import { pillar, domeFx } from './pillar.js';
import { lin } from './palette.js';
import { bodyAura, spiral, onMove, group, ghostOnce } from './body.js';
import { CelCrystals } from './meshes.js';
import { rimAuraMaterials, attachRim } from './energy.js';
import { smokeP } from './effects/elements.js';

// What a hit does to the thing it hits, made visible: damage numbers, damage-over-time ticks,
// tags ("Backstab!", "Crit!"), and statuses (burn, shock, soak, chill, poison, bleed, curse)
// with their own look on the target (tint pulse + element particles) and an indicator ring
// under it whose arcs count the stacks. Reference: Blade of Wiz numbers (big, bold, white,
// crits huge with "!", popping in and hanging), Chosen by Odin's readable statuses.
//
//   const fb = new Feedback(vfx);
//   fb.number(worldPos, 27);                        // normal hit
//   fb.number(worldPos, 98, { crit: true });        // crit: bigger, gold, "!", longer hang
//   fb.number(worldPos, 6, { tick: 'fire' });       // a damage-over-time tick, in the status colour
//   fb.tag(worldPos, 'Backstab!');
//   fb.status.apply(target, 'burn', { dur: 3, dps: 6 });   target = { obj, mesh?, radius, height, id }

const FONT = '"Chakra Petch", Archivo, "Segoe UI", sans-serif';
// ─── The status registry ──────────────────────────────────────────────────────────────────
// Each status: colour + glow (its identity), tick (seconds between damage/heal ticks, 0 = none),
// label, buff (true for your side), and its look on the body:
//   fx(v, b, pal)  → a handle with stop()   b = { obj, r, h, target } (body radius / height)
//   ring           → optional indicator-ring layers (else the buff / debuff default)
// Every fx HUGS the body: particles are born on the silhouette (shape 'silhouette'), auras stand
// behind it (bodyAura), orbits sit at a body landmark (feet, ankles, chest, head). Nothing spawns
// in a ball round the chest, nothing is a flat disc. Each one has a SIGNATURE no other status
// shares, so a glance tells them apart even in a crowd. Add your own:
//   STATUS.frozen = { color: '#bff4ff', glow: '#ffffff', tick: 0, label: 'Frozen', fx: (v, b, pal) => … };
const SIL = (b, o = {}) => ({ type: 'silhouette', radius: b.r, height: b.h, ...o });
// on the model's own skin: particles start on its (posed) vertices, so a status burns ON the body
const SURF = (b, o = {}) => ({ type: 'surface', object: b.obj, height: b.h, ...o });
const _fv = new THREE.Vector3();
/** A crust of small ice crystals round the feet that follows the body; they shrink away on stop. */
function frostFeet(v, pal, b, n = 9) {
  const cr = new CelCrystals(pal, v.scene, n), offs = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, rr = b.r * (0.9 + Math.random() * 0.4);
    offs.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    cr.add(new THREE.Vector3(), { h: 0.12 + Math.random() * 0.22, r: 0.035 + Math.random() * 0.04, tilt: [Math.cos(a), Math.sin(a)], lean: 0.55, delay: i * 0.025 });
  }
  let out = -1;
  v.add({ update(dt) {
    b.obj.getWorldPosition(_fv);
    cr.items.forEach((c, i) => c.p.set(_fv.x + offs[i][0], 0, _fv.z + offs[i][1]));
    cr.update(dt);
    if (out >= 0) { out += dt; cr.u.uI.value = Math.max(0, 1 - out / 0.3); if (out > 0.3) { cr.dispose(); return false; } }
    return true;
  } });
  return { stop() { if (out < 0) out = 0; } };
}
const dark = (c, k) => c.map((x) => x * k);

// A buff's smoke (StatusFX buffLook 'smoke'): the aura without a second skin. The kit's own buff looks wrap the
// body in an envelope of light (STATUS.power's bodyAura, STATUS.regen's spiral), which on a 3D character reads as a
// costume stuck over the model — this game's answer is the same smoke a lit card wears (effects/auraSmoke.js): soft
// puffs on the visible outline and a low bank at the feet, in the buff's colour, no shell and no rim.
function buffSmoke(v, b, pal) {
  const body = dark(pal.deep, 0.5);
  const glow = dark(pal.main, 0.85);
  return group(
    v.emit({
      layer: 'puff', follow: b.obj, rate: 6,
      shape: { type: 'silhouette', radius: b.r * 1.1, height: b.h * 0.8, y0: 0.06, top: 0.22, front: 0.05 },
      velocity: { mode: 'radial', speed: [0.1, 0.3], up: [0.25, 0.55] },
      particle: smokeP(body, { emit: glow, size: [0.3, 0.5], life: [0.8, 1.3], rise: 0.4, drag: 0.9, flow: 0.5 }),
    }),
    v.emit({
      layer: 'puff', follow: b.obj, offset: new THREE.Vector3(0, 0.1, 0), rate: 2.5,
      shape: { type: 'disc', radius: b.r * 1.7 },
      velocity: { mode: 'radial', speed: [0.2, 0.45], up: [0.03, 0.12], flat: true },
      particle: { ...smokeP(dark(pal.deep, 0.4), { emit: dark(glow, 0.5), size: [0.4, 0.6], life: [1.1, 1.7], rise: 0.1, drag: 1.3, flow: 0.25 }), alpha: [[0, 0], [0.2, 0.6], [1, 0]] },
    }),
  );
}

export const STATUS = {
  // ── element statuses (what a hit leaves on the thing it hit) ──
  burn: { color: '#ff8a1f', glow: '#ffb84a', tick: 0.5, label: 'Burn',
    // low flames wrapping the legs (aura behind + skirt in front), tongues licking off the outline, embers
    fx: (v, b, pal) => group(
      v.emit({ layer: 'flame', follow: b.obj, rate: 26, shape: SURF(b), velocity: { mode: 'none', up: [0.4, 0.8] }, particle: { life: [0.18, 0.3], size: [0.12, 0.22], sizeVar: 0.5, rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 1], [0.6, 0.9], [1, 0]], rise: 0.6 } }),
      v.emit({ layer: 'flame', follow: b.obj, rate: 6, shape: SIL(b, { y0: b.h * 0.3, top: 0.12 }), velocity: { mode: 'none', up: [0.5, 0.9] }, particle: { life: [0.22, 0.36], size: [0.16, 0.28], sizeVar: 0.5, rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main, alpha: [[0, 1], [0.6, 0.9], [1, 0]], rise: 0.7 } }),
      v.emit({ layer: 'ember', follow: b.obj, rate: 8, shape: SURF(b), velocity: { mode: 'none', up: [0.8, 1.6] }, particle: { life: [0.5, 0.8], size: [0.04, 0.07], sizeVar: 0.5, color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], alpha: [[0, 0], [0.1, 1], [1, 0]], flow: 0.3, flowFollow: 1.2 } }),
    ) },
  shock: { color: '#b9c8ff', glow: '#8fa6ff', tick: 0.6, label: 'Shock',
    // arcs crawling on the outline, re-striking; a spark now and then jumps to the floor
    fx: (v, b, pal) => group(
      v.emit({ layer: 'zap', follow: b.obj, rate: 44, shape: SURF(b), particle: { life: [0.06, 0.12], size: [0.28, 0.5], sizeVar: 0.5, color: pal.main, alpha: [[0, 1], [1, 1]] } }),
      v.emit({ layer: 'star', follow: b.obj, rate: 6, shape: SURF(b), particle: { life: [0.06, 0.1], size: [0.16, 0.26], color: pal.core, sizeCurve: [[0, 1], [1, 0.3]], alpha: [[0, 1], [1, 1]] } }),
      v.emit({ layer: 'streak', follow: b.obj, rate: 5, shape: SIL(b, { y0: b.h * 0.3 }), velocity: { mode: 'radial', speed: [1.5, 3], up: [-2, 1] }, particle: { life: [0.1, 0.2], size: [0.02, 0.035], color: [[0, [1, 1, 1]], [1, pal.main]], gravity: -6, collide: true, bounce: 0.3, alpha: [[0, 1], [1, 0]] } }),
    ) },
  soak: { color: '#3cb8ff', glow: '#7fd4ff', tick: 0, label: 'Soak',
    // water running off the body: drips from the outline that fall and splash, a wet glint
    fx: (v, b, pal) => group(
      v.emit({ layer: 'drop', follow: b.obj, rate: 12, shape: SURF(b, { minY: 0.3 }), velocity: { mode: 'none', up: [-0.4, 0] }, particle: { life: [0.4, 0.6], size: [0.06, 0.1], sizeVar: 0.4, color: [[0, pal.core], [1, pal.main]], gravity: -9, collide: true, bounce: 0, alpha: [[0, 1], [0.8, 1], [1, 0]] } }),
      v.emit({ layer: 'streak', follow: b.obj, rate: 10, shape: SIL(b, { radius: b.r * 0.95, y0: b.h * 0.4, top: 0 }), velocity: { mode: 'none', up: [-1.6, -0.9] }, particle: { life: [0.2, 0.35], size: [0.025, 0.04], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 0], [0.2, 0.9], [1, 0]] } }),
      v.emit({ layer: 'star', follow: b.obj, rate: 2, shape: SIL(b, { radius: b.r * 0.8 }), particle: { life: [0.15, 0.25], size: [0.07, 0.11], color: pal.core, sizeCurve: [[0, 0.1], [0.4, 1], [1, 0]], alpha: [[0, 1], [1, 1]] } }),
    ) },
  chill: { color: '#a9ecff', glow: '#e6fbff', tick: 0, label: 'Chill',
    // frost glinting on the outline, cold mist pooling round the feet (in front, for depth)
    fx: (v, b, pal) => group(
      v.emit({ layer: 'star', follow: b.obj, rate: 8, shape: SURF(b), particle: { life: [0.25, 0.4], size: [0.1, 0.16], color: pal.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], alpha: [[0, 1], [1, 1]] } }),
      v.emit({ layer: 'puff', follow: b.obj, rate: 4, shape: SIL(b, { radius: b.r * 1.3, height: 0.2, y0: 0.04, front: 0.6, top: 0 }), velocity: { mode: 'none', up: [0.02, 0.1] }, particle: { life: [0.9, 1.3], size: [0.22, 0.34], rotVel: [-0.4, 0.4], color: dark(pal.main, 0.55), tones: [dark(pal.core, 0.8)], alpha: [[0, 0], [0.3, 0.28], [1, 0]], sizeCurve: [[0, 0.5], [1, 1.3]], drag: 1.5 } }),
      // ice crystals grown round the feet, leaning out
      frostFeet(v, pal, b),
    ) },
  poison: { color: '#86e534', glow: '#c8ff6a', tick: 0.5, label: 'Poison',
    // bubbles boiling off the outline, slow sickly drips
    fx: (v, b, pal) => group(
      v.emit({ layer: 'puff', follow: b.obj, rate: 3, shape: SIL(b, { y0: b.h * 0.3, top: 0.08 }), velocity: { mode: 'none', up: [0.3, 0.5] }, particle: { life: [0.8, 1.1], size: [0.18, 0.28], rotVel: [-0.5, 0.5], color: dark(pal.main, 0.45), tones: [pal.main], sizeCurve: [[0, 0.5], [0.4, 1], [1, 1.2]], alpha: [[0, 0], [0.25, 0.35], [1, 0]], rise: 0.3 } }),
      v.emit({ layer: 'bubble', follow: b.obj, rate: 12, shape: SURF(b), particle: { life: [0.6, 1.0], size: [0.08, 0.14], sizeVar: 0.6, color: pal.core, sizeCurve: [[0, 0.4], [0.8, 1], [1, 1.3]], rise: 0.5, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] } }),
      v.emit({ layer: 'drop', follow: b.obj, rate: 3, shape: SIL(b, { y0: b.h * 0.2, top: 0 }), velocity: { mode: 'none' }, particle: { life: [0.5, 0.7], size: [0.05, 0.07], color: dark(pal.main, 0.8), gravity: -6, collide: true, bounce: 0, alpha: [[0, 1], [0.8, 1], [1, 0]] } }),
    ) },
  bleed: { color: '#ff3a4a', glow: '#ff6b75', tick: 0.45, label: 'Bleed',
    // drops from the wound side (mid body), heavy, hitting the floor
    fx: (v, b, pal) => v.emit({ layer: 'drop', follow: b.obj, rate: 9, shape: SURF(b, { minY: 0.35, maxY: 0.8 }), velocity: { mode: 'none', up: [-0.2, 0.3] }, particle: { life: [0.4, 0.6], size: [0.07, 0.11], sizeVar: 0.4, color: [[0, pal.core], [1, pal.main]], gravity: -9, collide: true, bounce: 0, alpha: [[0, 1], [0.8, 1], [1, 0]] } }) },
  curse: { color: '#9b5cff', glow: '#c9a6ff', tick: 0.6, label: 'Curse',
    // black flame wrapping the body (violet rim only), dark wisps peeling off the outline
    fx: (v, b, pal) => group(
      v.emit({ layer: 'puff', follow: b.obj, rate: 10, shape: SURF(b), velocity: { mode: 'none', up: [0.3, 0.6] }, particle: { life: [0.7, 1.0], size: [0.16, 0.26], rotVel: [-0.6, 0.6], color: dark(pal.deep, 0.35), tones: [dark(pal.main, 0.8)], sizeCurve: [[0, 0.5], [0.35, 1], [1, 1.2]], alpha: [[0, 1], [0.45, 1], [1, 0]], rise: 0.5, flow: 0.2, flowFollow: 1.2 } }),
    ) },

  // ── buffs (your side): they RISE ──
  power: { color: '#ff5a3c', glow: '#ffb08a', tick: 0, label: 'ATK Up', buff: true,
    // an anime power envelope round the outline + chevrons climbing the sides
    fx: (v, b, pal) => group(
      bodyAura(v, pal, b.obj, { radius: b.r, height: b.h, mode: 'energy', intensity: 0.6, width: 0.15, reach: 0.3 }),
      v.emit({ layer: 'chevron', follow: b.obj, rate: 5, shape: SIL(b, { radius: b.r * 1.35, y0: 0.2, height: b.h * 0.6, top: 0 }), velocity: { mode: 'none', up: [1.3, 1.8] }, particle: { life: [0.5, 0.65], size: [0.17, 0.23], rotation: 0, color: pal.main, alpha: [[0, 0], [0.15, 1], [0.7, 1], [1, 0]] } }),
    ),
    ring: [{ type: 'arcs', r: 0.9, w: 0.045, count: 3, span: 0.5, taper: 0.85, spin: 0.5, tone: 0.85 }, { type: 'ticks', r: 0.66, w: 0.018, count: 12, taper: 0.8, tone: 0.6, alpha: 0.7, spin: -0.15 }] },
  guard: { color: '#ffc94a', glow: '#fff0b8', tick: 0, label: 'Guard', buff: true,
    // three shield plates orbiting the chest + a see-through dome whose light bands run DOWN it
    fx: (v, b, pal) => group(
      // a golden barrier hugging the outline, its light bands running DOWN it (LoL shield read)
      bodyAura(v, pal, b.obj, { radius: b.r, height: b.h, mode: 'energy', intensity: 0.8, width: 0.1, reach: 0.12, shell: true, bands: -1 }),
      // three curved shield plates circling the chest (a ring of crescents at chest height: the
      // body hides the back of the orbit, the front passes over it)
      circleFx(v, pal, fx(b.obj.getWorldPosition(new THREE.Vector3())), { layers: [{ type: 'arcs', r: 0.9, w: 0.09, count: 3, span: 0.42, taper: 0.4, spin: 0.35, tone: 0.75 }, { type: 'arcs', r: 0.9, w: 0.025, count: 3, span: 0.42, taper: 0.4, spin: 0.35, tone: 1, phase: 0.02 }], radius: b.r + 0.4, dur: Infinity, draw: 0.2, out: 0.25, follow: b.obj, y: b.h * 0.55, intensity: 1, cover: 0.8 }),
    ),
    ring: [{ type: 'petals', r: 0.72, w: 0.07, count: 4, taper: 0.6, tone: 0.55, alpha: 0.55, spin: 0.05 }, { type: 'ring', r: 0.9, w: 0.008, tone: 0.7, alpha: 0.6 }] },
  haste: { color: '#4fe8ff', glow: '#c8fbff', tick: 0, label: 'Haste', buff: true,
    // wind streaks peeling back off the feet, afterimages whenever the body moves fast
    fx: (v, b, pal) => group(
      v.emit({ layer: 'streak', follow: b.obj, rate: 16, shape: SIL(b, { height: b.h * 0.45, y0: 0.08, front: 0.3, top: 0 }), velocity: { mode: 'radial', flat: true, speed: [0.6, 1.2], up: [0.1, 0.4] }, inherit: -0.4, particle: { life: [0.15, 0.25], size: [0.02, 0.035], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 1], [0.6, 1], [1, 0]] } }),
      onMove(v, b.obj, () => ghostOnce(v, pal, b.obj, { life: 0.22, opacity: 0.35 }), { minSpeed: 2, every: 0.05 }),
    ),
    ring: [{ type: 'arcs', r: 0.9, w: 0.035, count: 3, span: 0.42, taper: 0.9, spin: 1.4, tone: 0.85 }, { type: 'arcs', r: 0.72, w: 0.02, count: 2, span: 0.35, taper: 0.9, spin: -1.0, tone: 0.6 }] },
  regen: { color: '#6dff8a', glow: '#d0ffd8', tick: 0.6, label: 'Regen', buff: true, heal: true,
    // a calm green spiral climbing the body + petals of light lifting from the feet
    fx: (v, b, pal) => group(
      spiral(v, pal, b.obj, { radius: b.r + 0.2, height: b.h * 1.1, arms: 2, turns: 0.7, rise: 1.1, rate: 34, size: [0.07, 0.11], life: [0.5, 0.7] }),
      v.emit({ layer: 'mote', follow: b.obj, rate: 3, shape: SIL(b, { radius: b.r * 1.2, height: 0.2, y0: 0.05, front: 0.4, top: 0 }), velocity: { mode: 'none', up: [0.5, 0.9] }, particle: { life: [0.7, 1.0], size: [0.06, 0.09], color: pal.core, rotVel: [-3, 3], sizeCurve: [[0, 0.3], [0.3, 1], [1, 0.2]], alpha: [[0, 1], [0.7, 1], [1, 0]] } }),
    ),
    ring: [{ type: 'petals', r: 0.7, w: 0.06, count: 6, taper: 0.7, tone: 0.5, alpha: 0.5, spin: 0.08 }, { type: 'dots', r: 0.92, w: 0.014, count: 8, tone: 0.9, spin: -0.2, alpha: 0.8 }] },
  focus: { color: '#ffe27a', glow: '#fffbe0', tick: 0, label: 'Crit Up', buff: true,
    // two glints orbiting the head + a sharp twinkle now and then: "eyes on the weak point"
    fx: (v, b, pal) => group(
      v.emit({ layer: 'star', follow: b.obj, offset: new THREE.Vector3(0, b.h + 0.12, 0), burst: 2, killOnStop: true, orbit: { radius: b.r * 0.9 + 0.08, speed: 1.1, bob: 0.04, spread: 0 }, particle: { life: 600, size: [0.19, 0.19], rotation: 0.4, color: pal.core, alpha: [[0, 1], [1, 1]] } }),
      v.emit({ layer: 'star', follow: b.obj, rate: 2.2, shape: SIL(b, { radius: b.r * 1.1, y0: b.h * 0.5 }), particle: { life: [0.16, 0.22], size: [0.3, 0.42], rotation: 0.4, color: pal.core, sizeCurve: [[0, 0.1], [0.35, 1], [1, 0]], alpha: [[0, 1], [1, 1]] } }),
    ),
    ring: [{ type: 'ticks', r: 0.62, w: 0.03, count: 4, taper: 0.9, tone: 0.9, spin: 0.25 }, { type: 'arcs', r: 0.9, w: 0.025, count: 4, span: 0.3, taper: 0.9, spin: 0.25, tone: 0.75 }] },

  // ── debuffs (the other side): they PRESS DOWN ──
  stun: { color: '#ffe27a', glow: '#fffbe0', tick: 0, label: 'Stunned',
    // the classic: stars circling over the head
    fx: (v, b, pal) => v.emit({ layer: 'star', follow: b.obj, offset: new THREE.Vector3(0, b.h + 0.3, 0), burst: 3, killOnStop: true, orbit: { radius: Math.max(0.32, b.r + 0.08), speed: 0.9, bob: 0.06 }, particle: { life: 600, size: [0.24, 0.28], rotation: 0, color: pal.main, alpha: [[0, 1], [1, 1]] } }) },
  slow: { color: '#6aa8ff', glow: '#c6dcff', tick: 0, label: 'Slowed',
    // heavy ice shards dragging round the ankles (slowly), chevrons sinking past the body
    fx: (v, b, pal) => group(
      v.emit({ layer: 'shard', follow: b.obj, offset: new THREE.Vector3(0, 0.16, 0), burst: 5, killOnStop: true, orbit: { radius: b.r + 0.28, speed: 0.22, bob: 0.03, spread: 0.08 }, particle: { life: 600, size: [0.12, 0.17], rotation: 0, color: pal.main, alpha: [[0, 1], [1, 1]] } }),
      v.emit({ layer: 'chevron', follow: b.obj, rate: 4, shape: SIL(b, { radius: b.r * 1.35, y0: b.h * 0.7, height: b.h * 1.05, top: 0 }), velocity: { mode: 'none', up: [-1.0, -0.7] }, particle: { life: [0.7, 0.9], size: [0.16, 0.21], rotation: Math.PI, color: pal.main, alpha: [[0, 0], [0.15, 1], [0.8, 1], [1, 0]] } }),
    ),
    ring: [{ type: 'ticks', r: 0.66, w: 0.016, count: 24, taper: 0.9, tone: 0.6, alpha: 0.7, spin: 0.03 }, { type: 'arcs', r: 0.9, w: 0.04, count: 2, span: 0.4, taper: 0.85, spin: 0.06, tone: 0.75 }] },
  vulnerable: { color: '#ff3a6a', glow: '#ff9ab3', tick: 0, label: 'Vulnerable',
    // a pulsing mark over the head + cracked armour flakes falling off the outline
    fx: (v, b, pal) => group(
      v.emit({ layer: 'chevron', follow: b.obj, offset: new THREE.Vector3(0, b.h + 0.45, 0), rate: 2.5, velocity: { mode: 'none', up: [-0.5, -0.4] }, particle: { life: [0.4, 0.4], size: [0.26, 0.26], rotation: Math.PI, color: pal.main, sizeCurve: [[0, 0.6], [0.2, 1.15], [0.4, 1], [1, 1]], alpha: [[0, 1], [0.75, 1], [1, 0]] } }),
      v.emit({ layer: 'shard', follow: b.obj, rate: 3, shape: SIL(b, { y0: b.h * 0.35, top: 0 }), velocity: { mode: 'radial', flat: true, speed: [0.3, 0.7], up: [0.2, 0.8] }, particle: { life: [0.45, 0.6], size: [0.06, 0.1], rotVel: [-8, 8], color: [[0, pal.core], [1, pal.main]], gravity: -8, collide: true, bounce: 0.2, alpha: [[0, 1], [0.8, 1], [1, 0]] } }),
    ),
    // a reticle: four inward ticks and four short arcs, locked on
    ring: [{ type: 'ticks', r: 0.56, w: 0.05, count: 4, taper: 0.9, tone: 0.9, spin: 0 }, { type: 'arcs', r: 0.86, w: 0.04, count: 4, span: 0.4, taper: 0.85, spin: 0, tone: 0.8 }] },
  weaken: { color: '#b48cff', glow: '#e0d0ff', tick: 0, label: 'Weakened',
    // the strength draining out: wisps sliding DOWN off the shoulders, chevrons down the sides
    fx: (v, b, pal) => group(
      v.emit({ layer: 'puff', follow: b.obj, rate: 6, shape: SIL(b, { y0: b.h * 0.65, height: b.h * 0.95, top: 0.25 }), velocity: { mode: 'none', up: [-0.55, -0.3] }, particle: { life: [0.7, 1.0], size: [0.18, 0.28], rotVel: [-0.5, 0.5], color: dark(pal.main, 0.7), tones: [pal.core], sizeCurve: [[0, 0.5], [0.35, 1], [1, 1.1]], alpha: [[0, 0], [0.2, 0.85], [1, 0]], drag: 0.5 } }),
      v.emit({ layer: 'chevron', follow: b.obj, rate: 4, shape: SIL(b, { radius: b.r * 1.35, y0: b.h * 0.6, height: b.h * 0.9, top: 0 }), velocity: { mode: 'none', up: [-0.9, -0.6] }, particle: { life: [0.6, 0.8], size: [0.15, 0.2], rotation: Math.PI, color: pal.main, alpha: [[0, 0], [0.15, 0.9], [0.8, 0.9], [1, 0]] } }),
    ) },
  root: { color: '#3fd6a0', glow: '#c4ffe8', tick: 0, label: 'Rooted',
    // held to the floor: a binding pop closing in on the feet, vines winding up the legs, thorns
    // locked round the feet (no lasting tube)
    fx: (v, b, pal) => group(
      pillar(v, pal, b.obj.getWorldPosition(new THREE.Vector3()).setY(0), { radius: [b.r + 0.6, b.r + 0.15], height: [0.1, 0.7], grow: 0.16, dur: 0.6, out: 0.3, follow: b.obj, streaks: 10, speed: 0.6, len: 0.5, taper: 1.0, intensity: 0.8, body: 0.6 }),
      v.emit({ layer: 'shard', follow: b.obj, burst: 8, killOnStop: true, shape: SIL(b, { radius: b.r * 1.15, height: 0.1, y0: 0.06, front: 0.6, top: 0 }), velocity: { mode: 'none' }, particle: { life: 600, size: [0.08, 0.13], sizeVar: 0.5, rotation: 0, color: [[0, pal.main], [1, pal.main]], alpha: [[0, 1], [1, 1]] } }),
      spiral(v, pal, b.obj, { radius: b.r + 0.1, height: b.h * 0.5, arms: 3, turns: 0.45, rise: 0.5, rate: 40, layer: 'streak', size: [0.045, 0.065], life: [0.6, 0.8], color: [[0, pal.core], [1, pal.main]] }),
    ),
    ring: [{ type: 'arcs', r: 0.88, w: 0.03, count: 4, span: 0.7, taper: 0.7, spin: 0.02, tone: 0.7 }, { type: 'ticks', r: 0.55, w: 0.03, count: 10, taper: 0.9, tone: 0.8, spin: 0.02 }] },
};
export const BUFFS = ['power', 'guard', 'haste', 'regen', 'focus'];
export const DEBUFFS = ['stun', 'slow', 'vulnerable', 'weaken', 'root'];
/** Which status each element puts on what it hits. */
export const ELEMENT_STATUS = { energy: 'bleed', fire: 'burn', lightning: 'shock', water: 'soak', wind: 'bleed', ice: 'chill', poison: 'poison', dark: 'curse', light: 'stun', sand: 'vulnerable' };

const cache = new Map();
function textTexture(str, { px = 96, fill = '#ffffff', fill2 = null, glow = 'rgba(255,255,255,0.6)', stroke = '#140a0c', italic = true, weight = 700 }) {
  const key = [str, px, fill, fill2, glow, stroke, italic, weight].join('|');
  if (cache.has(key)) return cache.get(key);
  const font = `${italic ? 'italic ' : ''}${weight} ${px}px ${FONT}`;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const pad = Math.ceil(px * 0.35);
  const w = Math.ceil(g.measureText(str).width) + pad * 2, h = Math.ceil(px * 1.25) + pad * 2;
  c.width = w;
  c.height = h;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const x = w / 2, y = h / 2 + px * 0.04;
  // glow, then a dark outline so numbers read on any background, then the fill
  g.shadowColor = glow;
  g.shadowBlur = px * 0.35;
  g.lineWidth = px * 0.16;
  g.strokeStyle = stroke;
  g.strokeText(str, x, y);
  g.shadowBlur = 0;
  if (fill2) {
    const gr = g.createLinearGradient(0, y - px * 0.5, 0, y + px * 0.5);
    gr.addColorStop(0, fill);
    gr.addColorStop(1, fill2);
    g.fillStyle = gr;
  } else g.fillStyle = fill;
  g.fillText(str, x, y);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const out = { tex, aspect: w / h };
  if (cache.size > 160) {
    const k0 = cache.keys().next().value;
    cache.get(k0).tex.dispose();
    cache.delete(k0);
  }
  cache.set(key, out);
  return out;
}

export class Feedback {
  constructor(vfx, { scale = 1 } = {}) {
    this.vfx = vfx;
    this.scale = scale;
    // How big every word over a body is, as a multiple of the size it is asked for (the game's vfx.kit.say). The
    // hit tags and the buff/debuff words both go through `tag`, so one number moves all of them and keeps their
    // proportions: a status word still stands a little over twice as tall as a hit's.
    this.tagScale = 1;
    this.recent = []; // for stacking numbers that land on the same spot
    this.status = new StatusFX(vfx, this);
    try { document.fonts?.load(`italic 700 64px "Chakra Petch"`); } catch {}
  }

  _sprite(t, h) {
    const m = new THREE.SpriteMaterial({ map: t.tex, transparent: true, depthTest: false, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.center.set(0.5, 0);
    s.renderOrder = 1100;
    s.userData.h = h;
    s.userData.aspect = t.aspect;
    this.vfx.scene.add(s);
    return s;
  }

  _stack(p) {
    const now = this.vfx.time;
    this.recent = this.recent.filter((r) => now - r.t < 0.35);
    const n = this.recent.filter((r) => r.p.distanceToSquared(p) < 0.8).length;
    this.recent.push({ p: p.clone(), t: now });
    return n;
  }

  /**
   * A damage number. crit: bigger, white→gold, "!", pops harder and hangs. tick: a status name
   * (burn, poison, …) or element for small coloured damage-over-time ticks. heal: green "+n".
   */
  number(p, value, { crit = false, tick = null, heal = false, color = null } = {}) {
    const st = tick ? STATUS[ELEMENT_STATUS[tick] ?? tick] : null;
    const str = (heal ? '+' : '') + Math.round(value) + (crit ? '!' : '');
    const style = crit
      ? { px: 128, fill: '#ffffff', fill2: '#ffd76a', glow: 'rgba(255,200,90,0.9)', weight: 700 }
      : st ? { px: 72, fill: st.color, glow: st.glow, weight: 700 }
      : heal ? { px: 84, fill: '#9dff7a', glow: 'rgba(120,255,120,0.7)' }
      : { px: 96, fill: color ?? '#ffffff', glow: 'rgba(255,255,255,0.55)' };
    const t = textTexture(str, style);
    const h = (crit ? 0.95 : st ? 0.32 : 0.5) * this.scale;
    const s = this._sprite(t, h);
    const k = this._stack(p);
    const start = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.25 + k * h * 0.55, 0));
    const drift = new THREE.Vector3((Math.random() - 0.5) * 0.6, crit ? 0.35 : st ? 0.9 : 0.6, 0);
    const life = crit ? 1.1 : st ? 0.55 : 0.75;
    const pop = crit ? 1.7 : st ? 1.2 : 1.4;
    let age = 0;
    this.vfx.add({
      update: () => {
        age += (this.vfx.realDt ?? 0.016) * this.vfx.timeScale; // pops through hitstop
        const k = Math.min(1, age / life);
        // scale: snap to `pop` in 0.05 s, settle to 1 by 0.14 s, shrink a little at the end
        const sc = age < 0.05 ? (age / 0.05) * pop : age < 0.14 ? pop + (1 - pop) * ((age - 0.05) / 0.09) : 1 - Math.max(0, k - 0.75) * 1.2;
        const shake = crit && age < 0.12 ? (Math.random() - 0.5) * 0.05 : 0;
        const e = 1 - Math.pow(1 - k, 2);
        s.position.copy(start).addScaledVector(drift, e).add(new THREE.Vector3(shake, shake, 0));
        s.scale.set(h * t.aspect * sc, h * sc, 1);
        s.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        if (k < 1) return true;
        s.removeFromParent();
        s.material.dispose();
        return false;
      },
    });
  }

  /**
   * A short word over a hit: "Backstab!", "Crit!", "Weak!", "Frozen". `size` is the height in metres (0.3 by
   * default, a whisper); a status or a buff word is set bigger, so the name of what just landed on the body can
   * be read from across the room.
   */
  tag(p, text, { color = '#f4eee3', glow = 'rgba(255,255,255,0.4)', size = 0.3, px = 56, rise = 0.25, life = 0.9 } = {}) {
    const t = textTexture(text, { px, fill: color, glow, italic: true, weight: 600 });
    const h = size * this.scale * this.tagScale;
    const s = this._sprite(t, h);
    const k0 = this._stack(p.clone().setY(0));
    const start = p.clone().add(new THREE.Vector3(0, 1.15 + k0 * h * 1.15, 0));
    let age = 0;
    this.vfx.add({
      update: () => {
        age += (this.vfx.realDt ?? 0.016) * this.vfx.timeScale;
        const k = Math.min(1, age / life);
        s.position.copy(start).add(new THREE.Vector3(0, k * rise, 0));
        const sc = age < 0.06 ? age / 0.06 : 1;
        s.scale.set(h * t.aspect * sc, h * sc, 1);
        s.material.opacity = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
        if (k < 1) return true;
        s.removeFromParent();
        s.material.dispose();
        return false;
      },
    });
  }
}

/**
 * Statuses on a target. Each one: a tint that pulses on the target's material, its element's
 * particles around it, ticks of damage (numbers in its colour), and an indicator ring under the
 * target with one tapered arc per stack. Re-applying refreshes the time and adds a stack (max 5).
 */
export class StatusFX {
  constructor(vfx, feedback) {
    this.vfx = vfx;
    this.fb = feedback;
    this.on = new Map(); // target.id → { target, list: Map(type → state) }
    // floor: the indicator ring and the landing circles at the feet. Off, a status lives on the model only
    // (its rim in the status colour + the element's particles round the outline).
    this.floor = true;
    // rim: a thin glow in the status colour over the whole model (off: the status shows only as itself)
    this.rim = false;
    // buffLook: what a BUFF (STATUS.buff, your side: ATK up, guard, haste, regen, crit) looks like on the body.
    //   'kit'   the kit's own look — an envelope of light round the model (STATUS.power's bodyAura, regen's spiral)
    //   'smoke' soft puffs on the outline and a bank at the feet, in the buff's colour (buffSmoke): the aura without
    //           a second skin, the same smoke a lit card wears. This game's default (CFG.vfx.kit.buffLook).
    //   'off'   nothing on the body: the buff is its tag and its floor ring, and that is all.
    // Debuffs and element statuses are untouched — only the looks that wrap a body in light are chosen here.
    this.buffLook = 'kit';
    vfx.add(this);
  }

  apply(target, type, { dur = 3, dps = 5, stacks = 1 } = {}) {
    const S = STATUS[type];
    if (!S) return;
    let rec = this.on.get(target.id);
    if (!rec) this.on.set(target.id, (rec = { target, list: new Map() }));
    let st = rec.list.get(type);
    if (st) {
      st.t = 0;
      st.dur = dur;
      st.stacks = Math.min(5, st.stacks + stacks);
      st.ring?.release();
      st.ring = this.floor ? this._ring(target, type, st.stacks) : null;
      st.ring?.pulse(1);
      st.skin?.pulse(1);
      return st;
    }
    st = { type, t: 0, dur, dps, stacks: Math.min(5, stacks), next: S.tick, pal: palOf(S) };
    st.ring = this.floor ? this._ring(target, type, st.stacks) : null;
    st.fx = this._particles(target, type, st.pal);
    st.skin = this.rim ? this._skin(target, st.pal) : null;
    rec.list.set(type, st);
    this._applyPop(target, type, st.pal);
    this.fb?.tag(fx(target.obj.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, (target.height ?? 1.5) - 0.9, 0)), S.label, {
      color: S.color, glow: S.glow,
      // what the body is now carrying is read first: the word is three and a half times a hit's tag and hangs longer
      size: 0.5, px: 112, rise: 0.35, life: 1.6,
    });
    return st;
  }

  /** The moment a buff or debuff lands: buffs rise (a quick pillar pop), debuffs press in (arcs contracting). */
  _applyPop(target, type, pal) {
    const S = STATUS[type], v = this.vfx, p = target.obj.getWorldPosition(new THREE.Vector3()).setY(0), r = target.radius ?? 0.4;
    if (!this.floor) {
      // on the model: a quick bright pass of the status colour over the body, nothing on the ground
      v.emit({ layer: 'star', follow: target.obj, burst: 6, shape: { type: 'silhouette', radius: r, height: target.height ?? 1.6 }, particle: { life: [0.15, 0.25], size: [0.18, 0.3], color: pal.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], alpha: [[0, 1], [1, 1]] } });
    } else if (S.buff) {
      // the floor answers a buff either way; what changes with buffLook is whether the body does
      circleFx(v, pal, p, { preset: 'shock', radius: [r, r + 1.2], dur: 0.35, draw: 0.05, out: 0.18 });
      if (this.buffLook === 'kit') {
        pillar(v, pal, p, { radius: [r * 0.6, r + 0.35], height: [0.4, (target.height ?? 1.6) * 1.4], grow: 0.1, dur: 0.4, out: 0.2, streaks: 14, speed: 3, len: 0.45, taper: 1.2, intensity: 1 });
        v.emit({ layer: 'chevron', follow: p.clone().setY(0.3), burst: 4, shape: { type: 'ring', radius: r + 0.15 }, velocity: { mode: 'none', up: [2.2, 3.2] }, particle: { life: [0.35, 0.5], size: [0.2, 0.28], rotation: 0, color: pal.main, drag: 2, alpha: [[0, 1], [0.6, 1], [1, 0]] } });
      } else if (this.buffLook === 'smoke') {
        // it arrives as a puff of its own colour at the feet, not as a column of light round the body
        v.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 10, shape: { type: 'ring', radius: r + 0.2 }, velocity: { mode: 'radial', flat: true, speed: [0.8, 1.6], up: [0.2, 0.5] }, particle: smokeP(dark(pal.deep, 0.45), { emit: dark(pal.main, 0.8), size: [0.35, 0.55], life: [0.5, 0.9], rise: 0.2, drag: 2 }) });
      }
    } else {
      circleFx(v, pal, p, { preset: 'charge', radius: [r + 1.3, r + 0.2], dur: 0.22, draw: 0.04, out: 0.1, ease: (t) => t * t });
      v.emit({ layer: 'chevron', follow: p.clone().setY((target.height ?? 1.5) + 0.6), burst: 3, shape: { type: 'ring', radius: 0.25 }, velocity: { mode: 'none', up: [-2.4, -1.6] }, particle: { life: [0.3, 0.4], size: [0.2, 0.26], rotation: Math.PI, color: pal.main, drag: 2, alpha: [[0, 1], [0.6, 1], [1, 0]] } });
    }
  }

  _ring(target, type, stacks) {
    const S = STATUS[type];
    // several statuses at once: each ring sits a little further out so they never overlap
    const slot = [...(this.on.get(target.id)?.list.keys() ?? [])].filter((k) => k !== type).length;
    target = { ...target, radius: (target.radius ?? 0.4) + slot * 0.16 };
    // the stack count is always readable: one thin outer arc per stack (max 5) on top of the
    // status's own signature ring
    const stackArcs = { type: 'arcs', r: 0.98, w: 0.022, count: stacks, span: stacks === 1 ? 0.55 : 0.62, taper: 0.85, spin: S.buff ? -0.2 : 0.25, tone: 0.8 };
    const own = S.ring ?? (S.buff
      ? [{ type: 'petals', r: 0.7, w: 0.06, count: 6, taper: 0.7, tone: 0.5, alpha: 0.5, spin: 0.08 }]
      : [{ type: 'ticks', r: 0.62, w: 0.02, count: 16, taper: 0.9, tone: 0.5, alpha: 0.6, spin: -0.1 }, { type: 'arcs', r: 0.86, w: 0.04, count: 3, span: 0.5, taper: 0.85, spin: 0.2, tone: 0.7 }]);
    const layers = [...own, stackArcs].slice(0, 8);
    return circleFx(this.vfx, palOf(S), target.obj.position, { layers, radius: (target.radius ?? 0.4) + (S.buff ? 0.45 : 0.36), dur: Infinity, draw: 0.18, out: 0.25, follow: target.obj, intensity: 0.8 });
  }

  /** The status on the model itself: a thin additive rim in its colour on every mesh, pulsing, fading out. */
  _skin(target, pal) {
    const mats = rimAuraMaterials(pal), made = [];
    target.obj.traverse((m) => {
      if (!(m.isMesh || m.isSkinnedMesh) || m.userData.vfx || !m.geometry) return;
      const [halo, rim] = attachRim(m, mats);
      halo.removeFromParent();
      made.push(rim);
    });
    mats.u.uThick.value = 0.04;
    mats.u.uHeight.value = target.height ?? 1.6;
    let k = 0, kick = 0, out = -1;
    const v = this.vfx;
    v.add({ update(dt) {
      mats.u.uTime.value = v.time;
      target.obj.getWorldPosition(_fv); mats.u.uBaseY.value = _fv.y;
      kick = Math.max(0, kick - dt * 3);
      if (out < 0) k = Math.min(1, k + dt * 6); else { out += dt; k = Math.max(0, 1 - out / 0.3); }
      mats.u.uI.value = k * (0.55 + 0.2 * Math.sin(v.time * 8) + 0.5 * kick);
      if (out >= 0.3) { for (const r of made) r.removeFromParent(); mats.rim.dispose(); mats.halo.dispose(); return false; }
      return true;
    } });
    return { stop() { if (out < 0) out = 0; }, pulse(x = 1) { kick = Math.max(kick, x); } };
  }

  _particles(target, type, pal) {
    const S = STATUS[type];
    const b = { obj: target.obj, r: target.radius ?? 0.4, h: target.height ?? 1.5, target };
    // a buff is looked at the way the game asked for it (buffLook above); everything else is the kit's own
    if (S?.buff) {
      if (this.buffLook === 'off') return null;
      if (this.buffLook === 'smoke') return buffSmoke(this.vfx, b, pal);
    }
    if (!S?.fx) return null;
    return S.fx(this.vfx, b, pal) ?? null;
  }

  /** Remove every status from a target (cleanse, death). */
  clear(id) {
    const rec = this.on.get(id);
    if (!rec) return;
    for (const st of rec.list.values()) { st.ring?.release(); st.fx?.stop(); st.skin?.stop(); }
    this.on.delete(id);
  }

  /**
   * A boon worn ON the body that took it (game/vfx.js boon): an outline in its colour for as long as the buff is
   * real, the same smoke a lit card wears off that same outline, a small ring closing on the feet, and the word for
   * what just happened. Nothing goes near a blade: a card whose special is a buff is never lit.
   * `pal` is a resolved palette ({ core, main, deep, hex }), `dur` the boon's own time in seconds.
   */
  wrap(target, pal, { dur = 4, word = '' } = {}) {
    const v = this.vfx, b = { obj: target.obj, r: target.radius ?? 0.4, h: target.height ?? 1.5, target };
    // `dur` comes off a card or a settings file: anything that is not a real number is the boon's default, or the
    // outline would never be taken off (a comparison against NaN is never true).
    const held = Number.isFinite(Number(dur)) && Number(dur) >= 0.6 ? Number(dur) : 4;
    const skin = this._skin(target, pal);
    const smoke = this.buffLook === 'off' ? null
      : this.buffLook === 'smoke' ? buffSmoke(v, b, pal)
        : (STATUS.power?.fx?.(v, b, pal) ?? null);
    circleFx(v, pal, target.obj.getWorldPosition(new THREE.Vector3()).setY(0), {
      layers: [
        { type: 'arcs', r: 0.9, w: 0.03, count: 3, span: 0.5, taper: 0.9, spin: -0.4, tone: 0.9 },
        { type: 'ticks', r: 0.62, w: 0.014, count: 18, taper: 0.9, tone: 0.6, alpha: 0.8, spin: 0.1 },
      ],
      radius: [b.r + 1.5, b.r + 0.6], dur: 0.55, draw: 0.16, out: 0.3, ease: (t) => 1 - Math.pow(1 - t, 3),
    });
    // the word is the status word's size, hung above the shoulder rather than over the middle of the body: a boon
    // can land under a status word, and two words in the same place is neither legible nor honest about which is which
    if (word) {
      this.fb?.tag(fx(target.obj.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, (target.height ?? 1.5) - 0.35, 0)), word, {
        color: pal.hex?.main ?? '#f4eee3', glow: pal.hex?.core ?? 'rgba(255,255,255,0.5)',
        size: 0.5, px: 112, rise: 0.3, life: 1.6,
      });
    }
    let t = 0;
    v.add({ update(dt) {
      t += dt;
      if (t < held) return true;
      skin.stop();
      smoke?.stop();
      return false;
    } });
    return { stop() { skin.stop(); smoke?.stop(); } };
  }

  /** The strongest status tint on a target right now (rgb 0..1 and strength), for its material. */
  tint(id) {
    const rec = this.on.get(id);
    if (!rec || !rec.list.size) return null;
    let best = null;
    for (const st of rec.list.values()) {
      const pulse = 0.5 + 0.5 * Math.sin(this.vfx.time * 7 + st.stacks);
      const k = (0.18 + 0.08 * st.stacks) * (0.6 + 0.4 * pulse) * (1 - Math.max(0, st.t / st.dur - 0.85) / 0.15);
      if (!best || k > best.k) best = { c: STATUS[st.type].color, k };
    }
    return best;
  }

  update(dt) {
    for (const [id, rec] of this.on) {
      for (const [type, st] of rec.list) {
        st.t += dt;
        const S = STATUS[type];
        if (S.tick > 0) {
          st.next -= dt;
          if (st.next <= 0) {
            st.next += S.tick;
            const p = fx(rec.target.obj.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, (rec.target.height ?? 1.5) * 0.7, 0));
            this.fb?.number(p, Math.max(1, st.dps * S.tick * st.stacks * (0.8 + Math.random() * 0.4)), S.heal ? { heal: true } : { tick: type });
            st.ring?.pulse(0.6);
          }
        }
        if (st.t >= st.dur) {
          st.ring?.release();
          st.fx?.stop();
          st.skin?.stop();
          rec.list.delete(type);
        }
      }
      if (!rec.list.size) this.on.delete(id);
    }
    return true;
  }
}

function palOf(S) {
  const main = lin(S.color), core = lin(S.glow);
  const deep = main.map((v) => v * 0.45);
  return { core, main, deep, hex: { core: S.glow, main: S.color, deep: '#' + new THREE.Color().setRGB(...deep).getHexString() } };
}
