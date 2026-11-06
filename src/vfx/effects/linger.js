// What a special leaves behind. A special lands and STAYS on the scene for a while: the ground keeps burning,
// the sludge keeps boiling, the frost keeps breathing, the storm keeps striking, and the sky holds the card's
// colour until it is over. Built from each element's own pieces (the same fireball and flame sims a fire hit
// plays, the same crystals an ice hit grows, the poison's drops and bubbles) — nothing new to look at, only the
// element staying where it struck.
//
//   const l = linger(vfx, 'fire', pal, centre, radius, { lv: 2 });   // → { dur, tint, stop() }
//
// The sky is two halves: a screen grade the kit runs here (the world tinted toward the card, effects keep their
// colour), and `tint`/`dur` handed back so the game can turn its own lights and background the same way.

import * as THREE from 'three';
import { star, boltBurst, crystalCluster, smokeP, flameP, burstP, emberP, bankP } from './elements.js';
import { jaggedPath } from '../meshes.js';
import { groundLight, groundShadow, scorch, inkSplat } from '../ground.js';
import { pillar } from '../pillar.js';
import { fade, dust } from './common.js';
import { fireFloor } from '../fireFloor.js';
import { boltStrike } from '../storm.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// how long each element stays, in seconds at level 1 (each level after adds `perLv`), and how the sky turns
const LINGER = {
  fire: { dur: 4.5, perLv: 1.2, every: 0.09, sky: { sat: 1.05, con: 1.1, bri: -0.04, warm: 0.55, vig: 0.35 } },
  poison: { dur: 5.0, perLv: 1.2, every: 0.11, sky: { sat: 0.7, con: 1.05, bri: -0.1, warm: 0.6, vig: 0.45 } },
  ice: { dur: 4.5, perLv: 1.0, every: 0.16, sky: { sat: 0.6, con: 0.98, bri: 0.03, warm: 0.6, vig: 0.3 } },
  lightning: { dur: 4.0, perLv: 1.2, every: 0.38, sky: { sat: 0.5, con: 1.2, bri: -0.14, warm: 0.5, vig: 0.6 } },
  dark: { dur: 4.5, perLv: 1.0, every: 0.1, sky: { sat: 0.45, con: 1.12, bri: -0.16, warm: 0.6, vig: 0.65 } },
  light: { dur: 4.0, perLv: 1.0, every: 0.1, sky: { sat: 0.85, con: 0.95, bri: 0.07, warm: 0.5, vig: 0.15 } },
  water: { dur: 4.0, perLv: 1.0, every: 0.14, sky: { sat: 0.8, con: 1.0, bri: -0.04, warm: 0.5, vig: 0.35 } },
  wind: { dur: 3.5, perLv: 1.0, every: 0.12, sky: { sat: 0.85, con: 1.0, bri: 0, warm: 0.4, vig: 0.25 } },
  sand: { dur: 3.5, perLv: 1.0, every: 0.12, sky: { sat: 0.8, con: 1.05, bri: -0.03, warm: 0.5, vig: 0.3 } },
  energy: { dur: 3.5, perLv: 1.0, every: 0.12, sky: { sat: 0.8, con: 1.05, bri: -0.04, warm: 0.5, vig: 0.35 } },
};

// a tint that leans the world toward the card's colour without crushing any channel
function tintOf(col, warm) {
  const m = Math.max(...col) || 1;
  return col.map((v) => 1 - warm * 0.5 + warm * (v / m) * 0.75);
}

// a random point on the floor inside the disc, biased a little toward the middle
function inDisc(centre, R, bias = 0.7) {
  const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), bias) * R;
  return centre.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)).setY(0);
}

// The shape the fire takes. A fire that landed in places (a fireball's impacts: `spots`, [{ x, z, r }], filled
// in as the balls land) burns in a patch round each of them; otherwise it burns one blob over the area whose edge
// swells in and out round the angle. Either way the burning ground is never a clean circle.
function blobEdge(a, seed) { return 0.84 + 0.11 * Math.sin(3 * a + seed) + 0.07 * Math.sin(5 * a + seed * 2.3); }
function inFire(centre, R, spots, seed, x, z) {
  if (spots?.length) {
    return spots.some((s, i) => { const dx = x - s.x, dz = z - s.z; return Math.hypot(dx, dz) <= s.r * blobEdge(Math.atan2(dz, dx), seed + i * 1.7); });
  }
  const dx = x - centre.x, dz = z - centre.z;
  return Math.hypot(dx, dz) <= R * blobEdge(Math.atan2(dz, dx), seed);
}
// lumps for a fire that did not land in places: a big one off the middle, then the rest walked outward from the
// ones already there, so the whole reads as one ragged burnt shape with bays and tongues, never a circle
function fireLumps(centre, R) {
  const n = 6 + Math.round(R * 1.6), out = [];
  const a0 = Math.random() * Math.PI * 2;
  out.push({ x: centre.x + Math.cos(a0) * R * 0.12, z: centre.z + Math.sin(a0) * R * 0.12, r: R * rnd(0.42, 0.52) });
  for (let i = 1; i < n; i++) {
    const from = out[Math.floor(Math.random() * out.length)];
    for (let tries = 0; tries < 8; tries++) {
      const a = Math.random() * Math.PI * 2, d = from.r * rnd(0.55, 0.9), r = R * rnd(0.22, 0.4);
      const x = from.x + Math.cos(a) * d, z = from.z + Math.sin(a) * d;
      if (Math.hypot(x - centre.x, z - centre.z) + r * 0.6 > R) continue;
      out.push({ x, z, r });
      break;
    }
  }
  return out;
}
// a random point the fire covers: inside one of its patches, or inside the blob
function inFirePoint(centre, R, spots, seed) {
  if (spots?.length) {
    const s = spots[Math.floor(Math.random() * spots.length)], a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s.r * 0.8;
    return V(s.x + Math.cos(a) * r, 0, s.z + Math.sin(a) * r);
  }
  for (let i = 0; i < 6; i++) { const p = inDisc(centre, R * 0.95); if (inFire(centre, R, null, seed, p.x, p.z)) return p; }
  return inDisc(centre, R * 0.6);
}

// ── one beat of each element, at a point inside the area ─────────────────────────────────────────────────────
const BEAT = {
  // the ground keeps burning: the fire hit's own looping flame sims, now and then a fireball flaring up
  // `aura` (areaBeat) brings its own flame; the aftermath's flames are the bed (fireBed), so its beats only add
  // the flare-ups, embers and smoke over it
  fire(vfx, pal, centre, R, k, aura = false, shape = null) {
    const p = shape ? inFirePoint(centre, R, shape.spots, shape.seed) : inDisc(centre, R * 0.95);
    if (aura) vfx.emit({ layer: 'flame', follow: p.clone().setY(0.05), burst: 2, shape: { type: 'disc', radius: 0.35 }, velocity: { mode: 'none' }, particle: flameP(pal, { life: [0.7, 1.2], size: [0.45, 0.85 * (1 - 0.35 * k)], rise: 0.35, drag: 5 }) });
    if (Math.random() < 0.18) vfx.emit({ layer: 'burst', follow: p.clone().setY(0.1), burst: 1, particle: burstP(pal, rnd(0.7, 1.1) * (1 - 0.4 * k), 0.7) });
    if (Math.random() < 0.4) vfx.emit({ layer: 'ember', follow: p.clone().setY(0.4), burst: 3, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [0.2, 0.6], up: [1.2, 2.4] }, particle: emberP(pal, { life: [0.9, 1.5] }) });
    if (Math.random() < 0.12) vfx.emit({ layer: 'puff', follow: p.clone().setY(0.9), burst: 1, velocity: { mode: 'none', up: [0.4, 0.8] }, particle: smokeP([0.07, 0.055, 0.05], { emit: mul(pal.main, 0.45), size: [0.5, 0.8], life: [1.2, 1.8] }) });
  },
  // sludge: shaded globs welling up out of the floor, swelling and popping, drops thrown and falling back
  poison(vfx, pal, centre, R, k) {
    const p = inDisc(centre, R * 0.9);
    const goo = mix(pal.main, pal.deep, rnd(0.25, 0.6));
    vfx.emit({ layer: 'celpuff', follow: p.clone().setY(0.08), burst: Math.random() < 0.5 ? 2 : 1, shape: { type: 'disc', radius: 0.25 }, velocity: { mode: 'none' }, particle: { life: [1.2, 2.0], size: [0.35, 0.7 * (1 - 0.3 * k)], sizeVar: 0.5, color: goo, sizeCurve: [[0, 0.15], [0.25, 0.9], [0.8, 1.05], [1, 1.2]], rise: 0.05, drag: 6, alpha: [[0, 1], [0.85, 1], [1, 0]] } });
    vfx.emit({ layer: 'bubble', follow: p.clone().setY(0.15), burst: 2, shape: { type: 'disc', radius: 0.3 }, particle: { life: [0.5, 0.9], size: [0.1, 0.2], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.35]], rise: 0.25, alpha: [[0, 1], [0.9, 1], [1, 0]] } });
    if (Math.random() < 0.3) vfx.emit({ layer: 'drop', follow: p.clone().setY(0.2), burst: 6, shape: { type: 'ring', radius: 0.12 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.6], up: [1.8, 3.2] }, particle: { life: [0.5, 0.8], size: [0.1, 0.17], color: [[0, pal.main], [1, goo]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
    if (Math.random() < 0.15) vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 1, velocity: { mode: 'none', up: [0.15, 0.35] }, particle: { ...smokeP(mul(pal.main, 0.4), { emit: mul(pal.main, 0.5), size: [0.6, 0.9], life: [1.4, 2.0], drag: 2, rise: 0.15 }), alpha: [[0, 0], [0.3, 0.45], [1, 0]] } });
  },
  // the cold stays: low mist breathing over the floor, glints on the crystals
  ice(vfx, pal, centre, R) {
    const p = inDisc(centre, R * 0.9);
    vfx.emit({ layer: 'puff', follow: p.clone().setY(0.12), burst: 1, velocity: { mode: 'radial', flat: true, speed: [0.2, 0.5] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.6, 0.95], life: [1.6, 2.3], drag: 1.2, rise: 0.02 }) });
    if (Math.random() < 0.5) star(vfx, p.clone().setY(rnd(0.3, 0.9)), pal.core, rnd(0.35, 0.6), 0.12);
    if (Math.random() < 0.3) vfx.emit({ layer: 'mote', follow: p.clone().setY(0.5), burst: 3, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'none' }, particle: { life: [0.8, 1.3], size: [0.03, 0.05], color: pal.core, rise: -0.15, drag: 2, alpha: fade } });
  },
  // the storm keeps striking: a bolt from the sky now and then, a lit plume where it lands
  lightning(vfx, pal, centre, R, k, soft = false) {
    const p = inDisc(centre, R, 0.9);
    if (soft) {
      vfx.emit({ layer: 'zap', follow: p.clone().setY(0.15), burst: 2, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [0.4, 1.2] }, particle: { life: [0.1, 0.18], size: [0.12, 0.22], color: pal.core, alpha: fade } });
      return;
    }
    const top = p.clone().add(V(rnd(-1, 1), 6, rnd(-1, 1)));
    boltStrike(vfx, pal, top, p.clone().setY(0.04), { width: 0.08, restrikes: Math.random() < 0.5 ? 1 : 0, forkN: 2, crawlN: 2 });
    star(vfx, p.clone().setY(0.3), pal.core, 0.8, 0.07);
    groundLight(vfx, pal.main, p, { radius: 1.8, intensity: 0.7, dur: 0.35, flicker: 0.5 });
    vfx.emit({ layer: 'zap', follow: p.clone().setY(0.2), burst: 4, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [0.5, 1.5] }, particle: { life: [0.12, 0.22], size: [0.15, 0.3], color: pal.core, alpha: fade } });
    vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 2, velocity: { mode: 'radial', flat: true, speed: [0.5, 1.2] }, particle: smokeP([0.12, 0.12, 0.16], { emit: mul(pal.main, 0.6), size: [0.5, 0.8], life: [1.0, 1.4] }) });
    vfx.shake?.(0.06);
  },
  // the void stays open: the aura's soft bank smoke lying on the floor, turning round the middle and drawn in —
  // no plumes climbing off it (the room's own ground smoke spirals with it, room.js stirVortex)
  dark(vfx, pal, centre, R) {
    const a = Math.random() * Math.PI * 2, r = rnd(0.35, 0.95) * R;
    const p = ring(centre, r, a).setY(0.2);
    const dir = V(-Math.sin(a) - Math.cos(a) * 0.45, 0, Math.cos(a) - Math.sin(a) * 0.45).normalize(); // round, a little in
    vfx.emit({ layer: 'puff', follow: p, burst: 1, velocity: { mode: 'cone', dir: [dir.x, 0, dir.z], angle: 0.15, speed: [0.6, 1.1] }, particle: bankP(pal, { size: [0.8, 1.25] }) });
  },
  // light lifts off the ground: motes rising, glints, a soft warm pool breathing
  light(vfx, pal, centre, R) {
    const p = inDisc(centre, R * 0.9);
    vfx.emit({ layer: 'mote', follow: p.clone().setY(0.1), burst: 4, shape: { type: 'disc', radius: 0.4 }, velocity: { mode: 'none', up: [0.8, 1.6] }, particle: { life: [0.9, 1.4], size: [0.04, 0.08], sizeVar: 0.6, color: [[0, pal.core], [1, pal.main]], rise: 0.9, drag: 1.2, alpha: fade } });
    if (Math.random() < 0.35) star(vfx, p.clone().setY(rnd(0.4, 1.4)), pal.core, rnd(0.4, 0.7), 0.12);
  },
  // the ground stays soaked: drops falling into it and splashing, a little spray
  water(vfx, pal, centre, R) {
    const p = inDisc(centre, R * 0.9);
    vfx.emit({ layer: 'drop', follow: p.clone().setY(0.1), burst: 5, shape: { type: 'ring', radius: 0.1 }, velocity: { mode: 'radial', flat: true, speed: [0.5, 1.4], up: [1.5, 2.8] }, particle: { life: [0.45, 0.7], size: [0.07, 0.12], color: [[0, pal.core], [1, pal.main]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
    if (Math.random() < 0.25) vfx.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 1, velocity: { mode: 'radial', flat: true, speed: [0.3, 0.6] }, particle: smokeP(mix(pal.main, pal.core, 0.75), { size: [0.5, 0.8], life: [1.2, 1.7], drag: 1.5, rise: 0.05 }) });
  },
  // the air keeps turning: dust swept round the middle
  wind(vfx, pal, centre, R, k, fine = false) {
    const a = Math.random() * Math.PI * 2, r = rnd(0.4, 1) * R;
    const p = centre.clone().add(V(Math.cos(a) * r, 0.2, Math.sin(a) * r));
    const tangent = V(-Math.sin(a), 0.1, Math.cos(a));
    const sp = smokeP(mix(dust(), pal.main, 0.35), { size: fine ? [0.22, 0.35] : [0.45, 0.7], life: [0.9, 1.3], drag: 1, rise: 0.1 });
    vfx.emit({ layer: 'puff', follow: p, burst: fine ? 4 : 1, shape: fine ? { type: 'sphere', radius: 0.35 } : undefined, velocity: { mode: 'cone', dir: [tangent.x, tangent.y, tangent.z], angle: 0.3, speed: [1.2, 2.2] }, particle: fine ? { ...sp, alpha: [[0, 0], [0.25, 0.3], [1, 0]] } : sp });
    vfx.emit({ layer: 'streak', follow: p.clone().setY(0.5), burst: 2, velocity: { mode: 'cone', dir: [tangent.x, 0, tangent.z], angle: 0.2, speed: [3, 5] }, particle: { life: [0.2, 0.35], size: [0.03, 0.05], color: pal.core, drag: 2, alpha: fade } });
  },
  sand(vfx, pal, centre, R) {
    BEAT.wind(vfx, { ...pal, main: mix(pal.main, dust(), 0.4) }, centre, R, 0, true);
    const p = inDisc(centre, R * 0.8);
    vfx.emit({ layer: 'shard', follow: p.clone().setY(0.6), burst: 5, shape: { type: 'sphere', radius: 0.4 }, velocity: { mode: 'radial', speed: [0.4, 1] }, particle: { life: [0.5, 0.8], size: [0.03, 0.05], color: pal.main, gravity: -9, collide: true, bounce: 0, alpha: fade } });
  },
  energy(vfx, pal, centre, R) {
    const p = inDisc(centre, R * 0.9);
    vfx.emit({ layer: 'wisp', follow: p.clone().setY(0.2), burst: 2, shape: { type: 'disc', radius: 0.4 }, velocity: { mode: 'none', up: [0.5, 1.1] }, particle: { life: [0.7, 1.1], size: [0.18, 0.3], color: [[0, pal.core], [1, pal.main]], rise: 0.6, drag: 1.5, alpha: fade } });
  },
};

// ── what is laid down once, when the aftermath starts ───────────────────────────────────────────────────────
/** The burning floor: flame on a hex grid over the fire's shape (inFire), each cell re-lit before its last flame
 *  dies, so the shape is one solid sheet of fire with no bare ground in it, an ember bed (fireFloor) glowing under
 *  the gaps. Cells sit closer than a flame's drawn width so neighbours overlap; only in the last quarter do cells go
 *  out, so it dies down. Live `spots` fill in as they land: a cell lights once a patch covers it. */
function fireBed(vfx, pal, centre, R, dur, shape) {
  // the flame sprite only fills the middle of its quad, so cells sit at about 40% of a flame's drawn width apart
  // and are jittered off the rows (an even grid reads as rows with floor between them); a big area spaces them out
  // a little to keep the count bounded (the flame layer holds 2400)
  const r = R * 1.05, gap = Math.max(0.3, Math.sqrt((Math.PI * r * r) / 520 / 0.866));
  const s = Math.max(1, gap / 0.3) * 1.15, j = gap * 0.3, cells = [];
  for (let row = 0, z = -r; z <= r; row++, z += gap * 0.866) {
    for (let x = -r + (row % 2) * gap * 0.5; x <= r; x += gap) {
      if (x * x + z * z <= r * r) cells.push({ p: centre.clone().add(V(x + rnd(-j, j), 0.05, z + rnd(-j, j))), t: rnd(0, 0.35), on: false });
    }
  }
  const spots = shape.spots, mark = () => { for (const c of cells) c.on = inFire(centre, R, spots, shape.seed, c.p.x, c.p.z); };
  let seen = -1;
  fireFloor(vfx, pal, centre, R, { spots: spots ?? null, dur });
  const period = 0.35;
  let t = 0;
  vfx.add({
    update(dt) {
      t += dt;
      const k = t / dur;
      if (k >= 1) return false;
      const n = spots ? spots.length : 0;
      if (n !== seen) { seen = n; mark(); }
      const out = k < 0.75 ? 0 : (k - 0.75) / 0.25; // share of cells gone out
      for (const c of cells) {
        if (!c.on || (c.t -= dt) > 0) continue;
        c.t += period * rnd(0.85, 1.15);
        if (out && Math.random() < out) continue;
        vfx.emit({ layer: 'flame', follow: c.p, burst: 1, shape: { type: 'disc', radius: 0.08 * s }, velocity: { mode: 'none' }, particle: flameP(pal, { life: [0.8, 1.1], size: [0.66 * s, 0.86 * s * (1 - 0.3 * k)], rise: 0.3, drag: 5 }) });
      }
      return true;
    },
  });
}

const LAY = {
  fire(vfx, pal, centre, R, dur, lv, shape) {
    // a fire that landed in places is scorched and lit where it landed (each ball marks its own ground as it hits)
    if (!shape.spots) {
      scorch(vfx, [0.05, 0.035, 0.03], centre, { radius: R * 0.9, intensity: 0.45, dur: dur + 3 });
      groundLight(vfx, pal.main, centre, { radius: R * 1.25, intensity: 0.55, dur, flicker: 0.6 });
    }
    fireBed(vfx, pal, centre, R, dur, shape);
  },
  poison(vfx, pal, centre, R, dur) {
    // the sludge pool: a few overlapping stains (splats are the only marks allowed to darken the floor)
    for (let i = 0; i < 6; i++) {
      const p = inDisc(centre, R * 0.55, 1);
      const a = Math.random() * Math.PI * 2;
      inkSplat(vfx, mul(mix(pal.main, pal.deep, 0.7), 0.5), p, V(Math.cos(a), 0, Math.sin(a)), { radius: R * rnd(0.35, 0.55), intensity: 0.8, dur: dur + 2, grow: 0.25 });
    }
    groundLight(vfx, pal.main, centre, { radius: R * 1.1, intensity: 0.3, dur, flicker: 0.25 });
  },
  ice(vfx, pal, centre, R, dur) {
    scorch(vfx, mix(pal.main, pal.core, 0.6), centre, { radius: R, intensity: 0.28, dur: dur + 2 });
    // stubby clusters left standing, the ice hit's own proportions, breaking when the cold lets go
    const n = 4 + Math.round(R);
    for (let i = 0; i < n; i++) {
      const p = inDisc(centre, R * 0.85, 1), items = [];
      for (let j = 0; j < 5; j++) {
        const a = Math.random() * 6.28, r = rnd(0.05, 0.35);
        items.push({ p: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.3, 0.65) * (j === 0 ? 1.4 : 1), r: rnd(0.09, 0.15), tilt: [Math.cos(a), Math.sin(a)], lean: rnd(0.4, 0.9), delay: rnd(0, 0.3) });
      }
      crystalCluster(vfx, pal, items, { hold: dur * rnd(0.75, 1) });
    }
  },
  lightning(vfx, pal, centre, R, dur) {
    groundShadow(vfx, centre, { radius: R * 1.3, intensity: 0.35, dur });
  },
  dark(vfx, pal, centre, R, dur) {
    groundShadow(vfx, centre, { radius: R * 1.1, intensity: 0.55, dur });
    groundLight(vfx, pal.main, centre, { radius: R * 1.2, intensity: 0.3, dur, flicker: 0.3 });
  },
  light(vfx, pal, centre, R, dur) {
    groundLight(vfx, pal.main, centre, { radius: R * 1.2, intensity: 0.45, dur, flicker: 0.15 });
  },
  water(vfx, pal, centre, R, dur) {
    groundLight(vfx, pal.main, centre, { radius: R, intensity: 0.25, dur });
  },
};

// ── the front: in the first second the element TAKES the whole area, edge to middle ───────────────────────────
// Each element owns its moment: fire closes in as a ring of flame until the area is engulfed; ice erupts as big
// sharp shards one after another round the rim, each one a jolt; poison drowns it in dark fumes and sludge; the
// void spirals everything inward; water floods out in rings; wind and sand become a wall turning round it.
const ring = (centre, r, a) => centre.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
const FRONT = {
  fire(vfx, pal, centre, R, dur, lv, shape) {
    vfx.distort?.(centre.clone().setY(0.8), { radius: R * 1.2, strength: 0.035, dur: 1.2 });
    // a fire that landed in places takes its ground where each piece lands: no ring closing in round a circle
    if (shape?.spots) return;
    for (let w = 0; w < 4; w++) {
      const rr = R * (1 - w * 0.24), n = Math.max(6, Math.round((Math.PI * 2 * rr) / 0.75));
      for (let i = 0; i < n; i++) vfx.after(w * 0.28 + (i / n) * 0.18, () => {
        const p = ring(centre, rr * rnd(0.92, 1.04), (i / n) * Math.PI * 2 + w * 0.4);
        vfx.emit({ layer: 'flame', follow: p.clone().setY(0.05), burst: 2, shape: { type: 'disc', radius: 0.3 }, velocity: { mode: 'none' }, particle: flameP(pal, { life: [0.9, 1.5], size: [0.8, 1.3], rise: 0.4, drag: 5 }) });
        if (Math.random() < 0.35) vfx.emit({ layer: 'burst', follow: p.clone().setY(0.15), burst: 1, particle: burstP(pal, rnd(0.9, 1.4), 0.75) });
      });
      vfx.after(w * 0.28, () => vfx.shake?.(0.08));
    }
  },
  ice(vfx, pal, centre, R, dur, lv) {
    const n = 7 + 2 * lv;
    for (let i = 0; i < n; i++) vfx.after(i * 0.13, () => {
      const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2), p = ring(centre, R * rnd(0.75, 0.95), a);
      // a big sharp shard leaning in over the area, its brood round its foot
      const items = [{ p: p.clone(), h: rnd(2.2, 3.1), r: rnd(0.5, 0.65), tilt: [-Math.cos(a), -Math.sin(a)], lean: rnd(0.25, 0.45), delay: 0 }];
      for (let j = 0; j < 4; j++) {
        const b = a + rnd(-0.9, 0.9), q = p.clone().add(V(Math.cos(b) * rnd(0.4, 0.8), 0, Math.sin(b) * rnd(0.4, 0.8)));
        items.push({ p: q, h: rnd(0.9, 1.5), r: rnd(0.24, 0.36), tilt: [Math.cos(b), Math.sin(b)], lean: rnd(0.4, 0.7), delay: rnd(0.02, 0.08) });
      }
      crystalCluster(vfx, pal, items, { hold: dur * rnd(0.8, 0.95) - i * 0.13 });
      star(vfx, p.clone().setY(1.4), pal.core, 1.0, 0.08);
      vfx.shake?.(0.2);
      vfx.distort?.(p.clone().setY(0.6), { radius: 1.8, strength: 0.04, dur: 0.25 });
      vfx.emit({ layer: 'shard', follow: p.clone().setY(0.4), burst: 14, velocity: { mode: 'cone', dir: [0, 1, 0], angle: 0.9, speed: [3, 6] }, particle: { life: [0.35, 0.6], size: [0.07, 0.13], color: [[0, pal.core], [1, pal.main]], gravity: -10, drag: 1.5, collide: true, bounce: 0.1, alpha: fade } });
      vfx.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 3, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [0.8, 1.6] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.6, 0.9], life: [1.4, 2.0], drag: 1.4, rise: 0.02 }) });
    });
  },
  poison(vfx, pal, centre, R) {
    groundShadow(vfx, centre, { radius: R * 1.2, intensity: 0.45, dur: 6 });
    const n = Math.round(10 + R * 3);
    for (let i = 0; i < n; i++) vfx.after(i * 0.04, () => {
      const p = inDisc(centre, R, 1);
      vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 1, velocity: { mode: 'none', up: [0.2, 0.5] }, particle: { ...smokeP(mul(mix(pal.deep, pal.main, 0.3), 0.35), { emit: mul(pal.main, 0.35), size: [0.9, 1.4], life: [2.2, 3.2], drag: 1.5, rise: 0.2 }), alpha: [[0, 0], [0.25, 0.7], [1, 0]] } });
      if (i % 2 === 0) BEAT.poison(vfx, pal, centre, R, 0);
    });
  },
  dark(vfx, pal, centre, R) {
    groundShadow(vfx, centre, { radius: R * 1.3, intensity: 0.6, dur: 6 });
    for (let w = 0; w < 4; w++) vfx.after(w * 0.5, () => vfx.distort?.(centre.clone().setY(0.6), { radius: R * 1.1, strength: -0.05, dur: 0.7, well: true }));
    const n = Math.round(14 + R * 4);
    for (let i = 0; i < n; i++) vfx.after(i * 0.05, () => {
      const a = Math.random() * Math.PI * 2, p = ring(centre, R * rnd(0.7, 1.05), a).setY(0.25);
      const dir = V(-Math.cos(a) - Math.sin(a) * 0.8, 0, -Math.sin(a) + Math.cos(a) * 0.8).normalize(); // inward and round
      vfx.emit({ layer: 'puff', follow: p, burst: 1, velocity: { mode: 'cone', dir: [dir.x, 0, dir.z], angle: 0.15, speed: [R * 0.4, R * 0.6] }, particle: bankP(pal, { size: [1.0, 1.5], life: [1.6, 2.2], drag: 0.6, peak: 0.6 }) });
    });
  },
  water(vfx, pal, centre, R) {
    for (let w = 0; w < 4; w++) vfx.after(w * 0.22, () => {
      const rr = R * (0.25 + w * 0.25), n = Math.max(5, Math.round((Math.PI * 2 * rr) / 0.6));
      for (let i = 0; i < n; i++) {
        const p = ring(centre, rr, (i / n) * Math.PI * 2 + rnd(-0.1, 0.1));
        vfx.emit({ layer: 'drop', follow: p.clone().setY(0.1), burst: 4, shape: { type: 'ring', radius: 0.15 }, velocity: { mode: 'radial', flat: true, speed: [0.8, 1.8], up: [2.2, 3.6] }, particle: { life: [0.5, 0.8], size: [0.08, 0.14], color: [[0, pal.core], [1, pal.main]], gravity: -11, collide: true, bounce: 0, alpha: fade } });
      }
      vfx.emit({ layer: 'puff', follow: centre.clone().setY(0.15), burst: 6, shape: { type: 'ring', radius: rr }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.2] }, particle: smokeP(mix(pal.main, pal.core, 0.75), { size: [0.6, 0.9], life: [1.2, 1.7], drag: 1.5, rise: 0.05 }) });
      vfx.shake?.(0.08);
    });
  },
  // `fine` (sand): three times the puffs at about half the size and a third the opacity, so the wall reads as one
  // smooth sheet of dust turning round, not separate clouds
  wind(vfx, pal, centre, R, dur, lv, tone = null, fine = false) {
    const n = Math.round(18 + R * 4) * (fine ? 3 : 1), sz = fine ? 0.5 : 1;
    for (let i = 0; i < n; i++) vfx.after(i * 0.03 / (fine ? 3 : 1), () => {
      const a = (i / n) * Math.PI * 4, p = ring(centre, R * rnd(0.85, 1.05), a).setY(0.3);
      const t = V(-Math.sin(a), 0.08, Math.cos(a));
      const sp = smokeP(tone ?? mix(dust(), pal.main, 0.35), { size: [0.7 * sz, 1.1 * sz], life: [1.0, 1.5], drag: 0.8, rise: 0.15 });
      vfx.emit({ layer: 'puff', follow: p, burst: 1, velocity: { mode: 'cone', dir: [t.x, t.y, t.z], angle: 0.2, speed: [2.5, 4] }, particle: fine ? { ...sp, alpha: [[0, 0], [0.25, 0.35], [1, 0]] } : sp });
      vfx.emit({ layer: 'streak', follow: p.clone().setY(0.7), burst: 2, velocity: { mode: 'cone', dir: [t.x, 0, t.z], angle: 0.15, speed: [5, 8] }, particle: { life: [0.25, 0.4], size: [0.03, 0.05], color: pal.core, drag: 1.5, alpha: fade } });
    });
  },
  sand(vfx, pal, centre, R, dur, lv) {
    FRONT.wind(vfx, pal, centre, R, dur, lv, mix(dust(), pal.main, 0.5), true);
    groundShadow(vfx, centre, { radius: R * 1.2, intensity: 0.3, dur: 4 });
  },
  light(vfx, pal, centre, R) {
    const n = 5 + Math.round(R);
    for (let i = 0; i < n; i++) vfx.after(i * 0.12, () => {
      const p = i === 0 ? centre.clone() : inDisc(centre, R * 0.85, 1);
      pillar(vfx, pal, p.setY(0), { radius: [0.3, 0.6], height: [0.3, 3.2], grow: 0.12, dur: 1.4, out: 0.5, streaks: 10, speed: 1.6, intensity: 0.7 });
    });
  },
  lightning(vfx, pal, centre, R) {
    for (let i = 0; i < 6; i++) vfx.after(i * 0.09, () => BEAT.lightning(vfx, pal, ring(centre, R * 0.85, (i / 6) * Math.PI * 2), R * 0.2, 0));
  },
  energy(vfx, pal, centre, R) {
    for (let i = 0; i < 12; i++) vfx.after(i * 0.05, () => BEAT.energy(vfx, pal, centre, R));
  },
};

// what the area does to the bodies standing in it while it lasts: the void drags them slowly in, wind and sand
// turn them round the middle, water shoves them out. Metres per second at the rim; the game moves them.
const FIELD = {
  dark: { kind: 'pull', speed: 1.1 },
  wind: { kind: 'swirl', speed: 1.4 },
  sand: { kind: 'swirl', speed: 1.0 },
  water: { kind: 'push', speed: 0.9 },
};

/** One small beat of an element on the floor round a point: a lit card's aura shows its element where it reaches. */
export function areaBeat(vfx, element, pal, centre, R) {
  (BEAT[element] ?? BEAT.energy)(vfx, pal, centre, R, 0.6, true);
}

export function linger(vfx, element, pal, centre, R, { lv = 1, delay = 0.6, scale = 1, spots = null } = {}) {
  const L = LINGER[element] ?? LINGER.energy;
  const beat = BEAT[element] ?? BEAT.energy;
  const dur = (L.dur + L.perLv * Math.max(0, lv - 1)) * scale;
  const sky = L.sky;
  const tint = tintOf(pal.main, sky.warm);
  const run = { on: true };
  // the fire's shape (inFire): where it landed, or a blob with its own wobble
  const shape = { spots, seed: Math.random() * 20 };
  // fire with nowhere it landed spreads as lumps, not one disc: patches of uneven size thrown round the area,
  // catching one after another over the first half second (fireBed and fireFloor follow the live spots)
  if (element === 'fire' && !spots) {
    shape.spots = [];
    const lumps = fireLumps(centre, R);
    lumps.forEach((s, i) => vfx.after(delay + i * (0.5 / lumps.length), () => shape.spots.push(s)));
  }
  const grade = vfx.grade?.({ sat: sky.sat, con: sky.con, bri: sky.bri, tint, vig: sky.vig, keep: 1, attack: 0.7, hold: delay + dur, release: 1.4 });
  vfx.after(delay, () => {
    if (!run.on) return;
    LAY[element]?.(vfx, pal, centre, R, dur, lv, shape);
    (FRONT[element] ?? FRONT.energy)(vfx, pal, centre, R, dur, lv, shape);
    // a beat at a time, thinning out toward the end so it dies down rather than switching off
    let t = 0, acc = 0;
    const every = L.every / Math.max(0.6, Math.min(1.6, R / 2.6));
    vfx.add({
      update(dt) {
        if (!run.on) return false;
        t += dt;
        acc += dt;
        const k = t / dur;
        if (k >= 1) return false;
        const gap = every * (1 + 2.5 * k * k);
        while (acc >= gap) {
          acc -= gap;
          beat(vfx, pal, centre, R, k, false, shape);
        }
        return true;
      },
    });
  });
  const field = FIELD[element] ? { ...FIELD[element], x: centre.x, z: centre.z, radius: R * 1.1, delay, dur } : null;
  return { dur: delay + dur, tint, field, spots: shape.spots, stop: () => { run.on = false; grade?.release?.(); } };
}
