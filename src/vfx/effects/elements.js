import * as THREE from 'three';
import { boltStrike } from '../storm.js';
import { slashArc, CelBolt, jaggedPath, CelCrystals, energyShell, columnGeometry, flameCard } from '../meshes.js';
import { fade, popFade, ringFx, dust, ink } from './common.js';
import { groundLight, groundShadow, scorch, inkSplat } from '../ground.js';
import { cutLines } from '../lines.js';
import { circleFx } from '../circles.js';
import { GRADES } from '../VFX.js';
import { pillar } from '../pillar.js';
import { lin } from '../palette.js';

// Elements for the cel kit. Same language as the blade: bold shapes, hard edges,
// three flat bands, erosion instead of fading. Few, readable particles; no dust of dots.
//
// Each element:
//   shed(blade)        → [{ emitter, rate(speed) }] emitters riding on the blade
//   hit(blade, ctx)    → the impact on contact (ctx: center, radius, contact, d, tangent, swingDir, strength)
//   slam(vfx, pal, p)  → the sword hitting the ground

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const rnd = (a, b) => a + Math.random() * (b - a);
const STAR_GOLD = lin('#ffd76a');

function star(vfx, p, color, size = 0.9, life = 0.12) {
  vfx.emit({ layer: 'star', follow: p, burst: 1, particle: { life, size, rotation: rnd(-0.4, 0.4), color, sizeCurve: [[0, 0.5], [0.25, 1], [1, 0.2]], alpha: fade } });
}
function wraps(vfx, pal, ctx, { width = 1, extra = 0 } = {}) {
  const { center, radius: R, d, dir, strength } = ctx;
  const theta = Math.atan2(d.x, d.z);
  const wrap = (r, inner, span, w, core, delay, dur) =>
    vfx.after(delay, () => {
      const g = new THREE.Group();
      g.position.copy(center);
      g.rotation.y = theta + (dir > 0 ? span / 2 : -span / 2);
      const tilt = new THREE.Group();
      tilt.rotation.x = (Math.random() - 0.5) * 0.25;
      g.add(tilt);
      const arc = slashArc(pal, { span, radius: r, inner, width: w, dir, sweep: 0.35, core });
      tilt.add(arc.mesh);
      vfx.scene.add(g);
      vfx.tween(dur, (k) => (arc.u.uT.value = k), () => (arc.dispose(), g.removeFromParent()));
    });
  wrap(R + 0.42 + extra, (R + 0.04) / (R + 0.42 + extra), 3.6, 1.0 * width, false, 0, 0.34 * strength);
  wrap(R + 0.16, (R + 0.02) / (R + 0.16), 2.8, 0.7 * width, true, 0.025, 0.28 * strength);
}
function flatArc(vfx, pal, p, { radius = 1.2, inner = 0.8, span = 5.6, width = 0.8, dur = 0.4, spin = 0, y = 0.06, tiltX = 0 } = {}) {
  const g = new THREE.Group();
  g.position.set(p.x, p.y ?? y, p.z);
  g.rotation.set(tiltX, Math.random() * 6.28, 0);
  const arc = slashArc(pal, { span, radius, inner, width, dir: 1, sweep: 0.45 });
  g.add(arc.mesh);
  vfx.scene.add(g);
  vfx.tween(dur, (k) => {
    arc.u.uT.value = k;
    g.rotation.y += spin * 0.016;
  }, () => (arc.dispose(), g.removeFromParent()));
}

// ─── Tongue effects ─────────────────────────────────────────────────────────
/** A shell of tongues that shoots up and burns off: fire pillar, water crown, slime boil, whirl. */
function column(vfx, pal, p, { r0 = 0.5, r1 = 0.3, h = 1.6, tongues = 7, speed = 2.4, dur = 0.7, grow = 0.1, fresnel = 0, spin = 0, tall = 1, erodeFrom = 0.25 } = {}) {
  const sh = energyShell(pal, columnGeometry(1, r1 / r0, 1), { speed, tongues, fresnel });
  sh.u.uTall.value = tall;
  sh.mesh.position.copy(p);
  sh.mesh.scale.set(r0 * 0.4, 0.01, r0 * 0.4);
  sh.mesh.material.side = THREE.DoubleSide;
  vfx.scene.add(sh.mesh);
  let t = 0;
  vfx.add({
    update(dt, time) {
      t += dt;
      const k = Math.min(1, t / dur), g = 1 - Math.pow(1 - Math.min(1, t / grow), 3);
      sh.u.uTime.value = time;
      sh.mesh.scale.set(r0 * (0.4 + 0.6 * g), h * g, r0 * (0.4 + 0.6 * g));
      sh.mesh.rotation.y += spin * dt;
      sh.u.uErode.value = Math.max(0, (k - erodeFrom) / (1 - erodeFrom)) * 1.25;
      if (k < 1) return true;
      sh.dispose();
      return false;
    },
  });
  return sh;
}
/** A camera-facing flame sheet that flares up and burns off. */
function card(vfx, pal, p, { width = 1, height = 1, u0 = Math.random() * 10, tongues = 3, speed = 2.4, dur = 0.6, grow = 0.08, hold = 0.2 } = {}) {
  const c = flameCard(pal, { width, height, u0, tongues, speed });
  c.mesh.position.copy(p);
  vfx.scene.add(c.mesh);
  let t = 0;
  vfx.add({
    update(dt, time) {
      t += dt;
      const g = 1 - Math.pow(1 - Math.min(1, t / grow), 3);
      c.u.uTime.value = time;
      c.u.uH.value = height * g;
      c.u.uErode.value = Math.max(0, (t - hold) / Math.max(dur - hold, 0.01)) * 1.25;
      if (t < dur) return true;
      c.dispose();
      return false;
    },
  });
  return c;
}

// ─── Shared grounded pieces ────────────────────────────────────────────────
// Hit timing, from the research: a ~0.08 s flash that grabs the eye → the main shape →
// sparks → a few things that linger (embers, smoke). Every hit also touches the world:
// light on the floor, a dark pool under the glow, a light on the characters.
const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };
function impactLight(vfx, pal, p, { radius = 1.6, intensity = 0.6, dur = 0.5, flicker = 0, shadow = 0.3, point = 7 } = {}) {
  groundLight(vfx, pal.main, p, { radius, intensity, dur, flicker });
  if (shadow) groundShadow(vfx, p, { radius: radius * 0.6, intensity: shadow, dur: dur * 1.2 });
  if (point) vfx.flash({ pos: p, color: lightRGB(pal.main), intensity: point, dur: dur * 0.8, radius: radius * 3.5, flicker });
}
/** Simulated smoke, tinted; `emit` lights its underside (smoke over fire). */
const smokeP = (color, { life = [1.1, 1.6], size = [0.45, 0.7], emit = null, rise = 0.6, drag = 1.6, flow = 0.25 } = {}) => ({
  life, size, rotVel: [-0.6, 0.6], color, tones: emit ? [emit] : null,
  sizeCurve: [[0, 0.55], [0.35, 1], [1, 1.2]], alpha: [[0, 1], [0.45, 1], [1, 0]], drag, flow, rise, flowFollow: 1.2,
});
/** Looping sim flame: stands on its base, burns away (erodes) at the end of its life. */
const flameP = (pal, { life = [0.35, 0.55], size = [0.4, 0.7], rise = 0.9, drag = 3, flow = 0.12, cool = 0.55 } = {}) => ({
  life, size, rotation: 0, tones: [pal.core, pal.main, pal.deep], color: [[0, pal.main], [1, mix(pal.main, pal.deep, cool)]],
  sizeCurve: [[0, 0.45], [0.2, 1], [1, 0.85]], alpha: [[0, 1], [0.55, 0.95], [1, 0]], drag, flow, rise, flowFollow: 2,
});
/** One-shot sim burst: flares, tears into tongues, cools to smoke — its whole life is in the flipbook. */
const burstP = (pal, size, life = 0.85) => ({
  life: [life * 0.9, life * 1.1], size: [size * 0.9, size * 1.1], rotation: 0, tones: [pal.core, pal.main, pal.deep], color: pal.main,
  sizeCurve: [[0, 0.75], [0.3, 1], [1, 1.1]], alpha: [[0, 1], [0.7, 0.9], [1, 0]],
});
const emberP = (pal, { life = [0.7, 1.3], size = [0.05, 0.09] } = {}) => ({
  life, size, color: [[0, pal.core], [0.3, pal.main], [1, pal.deep]], alpha: [[0, 1], [0.7, 0.9], [1, 0]], drag: 1.6, flow: 0.5, rise: 0.8, flowFollow: 1.2,
});

/**
 * What every hit shares, before the element's own shapes (the reference games' hit grammar):
 * straight cut lines through the target along the swing, short gold spark dashes, and a
 * crisp ink splat thrown on the floor away from the blade. The white silhouette flash of the
 * target itself is vfx.whiteFlash(), called by the game on the struck object.
 */
const RESIDUE = { fire: [0.03, 0.022, 0.02], lightning: [0.03, 0.03, 0.045], water: null, wind: null, ice: null, poison: null, dark: null, light: null, sand: null };
export function strike(vfx, pal, c, element = 'energy') {
  const S = c.strength;
  const along = c.swingDir.clone().setY(0);
  if (along.lengthSq() < 1e-4) along.copy(c.tangent);
  cutLines(vfx, c.contact, along, { color: pal.core, len: 3.2 * S, width: 0.065 * S, n: S > 1.1 ? 3 : 2 });
  vfx.emit({
    layer: 'streak', follow: c.contact, burst: Math.round(7 * S),
    velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.7).normalize(), angle: 0.9, speed: [7, 13] },
    particle: { life: [0.08, 0.16], size: [0.025, 0.04], color: [[0, STAR_GOLD], [1, pal.main]], drag: 10, alpha: [[0, 1], [1, 1]] },
  });
  const res = element in RESIDUE ? RESIDUE[element] ?? mul(pal.deep, 0.45) : ink();
  const throwDir = c.d.clone().addScaledVector(c.tangent, 0.8).normalize();
  inkSplat(vfx, res, c.center.clone().setY(0), throwDir, { radius: (1.4 + Math.random() * 0.4) * S, intensity: element === 'ice' ? 0.55 : 0.92, dur: 5 });
}

// ─── Fire ──────────────────────────────────────────────────────────────────
const fire = {
  shed(b) {
    const pal = b.pal;
    // simulated flames peel off the blade: each a looping flipbook sprite that burns away
    const tongues = b.vfx.emit({
      layer: 'flame', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.14 },
      velocity: { mode: 'radial', speed: [0.2, 0.5], up: [0.3, 0.8] }, inherit: 0.1,
      particle: flameP(pal, { life: [0.22, 0.38], size: [0.32, 0.55], rise: 1.2 }),
    });
    const embers = b.vfx.emit({
      layer: 'ember', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.1 },
      velocity: { mode: 'radial', speed: [0.6, 1.4], up: [0.4, 1.2] }, inherit: 0.25,
      particle: emberP(pal, { life: [0.4, 0.8], size: [0.04, 0.07] }),
    });
    return [{ e: tongues, rate: (sp) => (sp > 3 ? Math.min(60, sp * 3.4) : 5) }, { e: embers, rate: (sp) => (sp > 3 ? Math.min(12, sp * 0.7) : 1) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    const S = c.strength;
    const base = c.contact.clone().setY(Math.max(0, c.contact.y - 0.45));
    // 1 · flash
    star(vfx, c.contact, pal.core, 0.9 * S, 0.08);
    impactLight(vfx, pal, c.center.clone().setY(0).addScaledVector(c.d, c.radius), { radius: 1.6 * S, intensity: 0.65, dur: 0.7, flicker: 0.5, point: 9 });
    wraps(vfx, pal, c);
    // 2 · the fire: a simulated burst where the blade bit, two smaller ones carried along the swing
    vfx.emit({ layer: 'burst', follow: base.clone().addScaledVector(c.d, 0.25), burst: 1, particle: burstP(pal, 1.45 * S, 0.8) });
    vfx.after(0.03, () => vfx.emit({ layer: 'burst', follow: base.clone().addScaledVector(c.tangent, 0.4).setY(base.y + 0.15), burst: 1, velocity: { mode: 'none' }, particle: burstP(pal, 0.9 * S, 0.65) }));
    vfx.after(0.06, () => vfx.emit({ layer: 'burst', follow: base.clone().addScaledVector(c.tangent, -0.3).addScaledVector(c.d, 0.15), burst: 1, particle: burstP(pal, 0.75 * S, 0.6) }));
    // licks thrown along the swing
    vfx.emit({
      layer: 'flame', follow: c.contact, burst: Math.round(4 * S),
      shape: { type: 'sphere', radius: 0.12 },
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.6).setY(0.2).normalize(), angle: 0.7, speed: [1.5, 3] },
      particle: flameP(pal, { life: [0.3, 0.45], size: [0.45, 0.7], drag: 5 }),
    });
    // 3 · sparks: fast streaks (motion blur) that fall
    vfx.emit({
      layer: 'streak', follow: c.contact, burst: Math.round(9 * S),
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.7).setY(0.3).normalize(), angle: 0.8, speed: [4, 9] },
      particle: { life: [0.18, 0.35], size: [0.035, 0.055], color: [[0, pal.core], [0.4, pal.main], [1, pal.deep]], gravity: -6, drag: 4, alpha: fade },
    });
    // 4 · what lingers: embers drifting up, soot rising off the burn, lit from below
    vfx.emit({ layer: 'ember', follow: c.contact, burst: 6, shape: { type: 'sphere', radius: 0.3 }, velocity: { mode: 'radial', speed: [0.4, 1.2], up: [0.5, 1.2] }, particle: emberP(pal) });
    vfx.after(0.28, () => vfx.emit({
      layer: 'puff', follow: base.clone().setY(base.y + 0.7), burst: 3, shape: { type: 'sphere', radius: 0.25 },
      velocity: { mode: 'radial', speed: [0.1, 0.3], up: [0.4, 0.7] },
      particle: smokeP([0.07, 0.055, 0.05], { emit: mul(pal.main, 0.55), size: [0.4, 0.6], life: [0.9, 1.3] }),
    }));
  },
  slam(vfx, pal, p, o = {}) {
    const g = p.clone().setY(0);
    if (o.grade !== false) vfx.grade?.('heat'); // an ult that repeats slams grades once itself
    star(vfx, p.clone().setY(0.3), pal.core, 1.5, 0.1);
    impactLight(vfx, pal, g, { radius: 3.2, intensity: 0.85, dur: 1.2, flicker: 0.5, shadow: 0.35, point: 16 });
    scorch(vfx, [0.05, 0.035, 0.03], g, { radius: 1.5, intensity: 0.45, dur: 3.5 });
    ringFx(vfx, pal, p, { r0: 0.2, r1: 2.2, w0: 0.08, w1: 0.02, duration: 0.35 });
    // a big simulated fireball, a ring of smaller ones, and fire left burning on the ground
    vfx.emit({ layer: 'burst', follow: g.clone(), burst: 1, particle: burstP(pal, 2.0, 0.9) });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + rnd(-0.4, 0.4), r = rnd(0.8, 1.05);
      vfx.after(0.03 + i * 0.025, () => vfx.emit({ layer: 'burst', follow: g.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), burst: 1, particle: burstP(pal, rnd(0.9, 1.2), 0.7) }));
    }
    vfx.emit({
      layer: 'flame', follow: g.clone(), burst: 8, shape: { type: 'ring', radius: 1.1 },
      velocity: { mode: 'none' },
      particle: flameP(pal, { life: [0.7, 1.2], size: [0.55, 0.95], rise: 0.1, drag: 6, flow: 0.05 }),
    });
    vfx.emit({
      layer: 'streak', follow: g.clone().setY(0.3), burst: 14, shape: { type: 'ring', radius: 0.3 },
      velocity: { mode: 'radial', flat: true, speed: [5, 9], up: [1, 3] },
      particle: { life: [0.25, 0.45], size: [0.04, 0.06], color: [[0, pal.core], [0.4, pal.main], [1, pal.deep]], gravity: -8, drag: 3, alpha: fade },
    });
    vfx.emit({ layer: 'ember', follow: g.clone().setY(0.4), burst: 14, shape: { type: 'disc', radius: 1 }, velocity: { mode: 'radial', speed: [0.4, 1.4], up: [0.6, 1.6] }, particle: emberP(pal, { life: [1, 1.8] }) });
    vfx.after(0.35, () => vfx.emit({
      layer: 'puff', follow: g.clone().setY(1.0), burst: 4, shape: { type: 'ring', radius: 0.6 },
      velocity: { mode: 'radial', flat: true, speed: [0.3, 0.7], up: [0.5, 0.9] },
      particle: smokeP([0.07, 0.055, 0.05], { emit: mul(pal.main, 0.6), size: [0.6, 0.9], life: [1.1, 1.5] }),
    }));
  },
};

// ─── Lightning ─────────────────────────────────────────────────────────────
function boltBurst(vfx, pal, makeLines, { dur = 0.3, every = 0.045 } = {}) {
  const bolt = new CelBolt(pal, vfx.scene);
  let t = 0, next = 0;
  vfx.add({
    update(dt) {
      t += dt;
      if (t >= next) {
        next = t + every;
        bolt.set(makeLines(t / dur));
        bolt.u.uI.value = Math.random() < 0.2 ? 0.35 : 1;
      }
      if (t < dur) return true;
      bolt.dispose();
      return false;
    },
  });
}
/**
 * Cracks of lightning crawling out along the ground AFTER a strike lands: they grow outward over
 * a few tenths of a second, flicker and branch, linger, then fade (never all at once with the bolt).
 */
function groundCracks(vfx, pal, p, { delay = 0.07, n = 5, reach = [0.9, 1.8], grow = 0.32, hold = 0.35, width = 0.04 } = {}) {
  const paths = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rnd(-0.4, 0.4), r = rnd(reach[0], reach[1]);
    paths.push({ pts: jaggedPath(p.clone().setY(0.04), p.clone().add(V(Math.cos(a) * r, 0.04, Math.sin(a) * r)), { depth: 4, rough: 0.45 }), d: rnd(0, 0.08) });
  }
  vfx.after(delay, () => {
    const bolt = new CelBolt(pal, vfx.scene);
    let t = 0, next = 0;
    vfx.add({ update(dt) {
      t += dt;
      if (t >= next) {
        next = t + 0.05;
        bolt.set(paths.map((q) => {
          const k = Math.max(0, Math.min(1, (t - q.d) / grow)), m = Math.max(2, Math.ceil(q.pts.length * k));
          return { pts: q.pts.slice(0, m), width: width * (t > grow + hold ? 1 - (t - grow - hold) / 0.3 : 1) };
        }));
        bolt.u.uI.value = (Math.random() < 0.25 ? 0.45 : 1) * (t > grow + hold ? Math.max(0, 1 - (t - grow - hold) / 0.3) : 1);
      }
      if (t < grow + hold + 0.3) return true;
      bolt.dispose();
      return false;
    } });
  });
}
const lightning = {
  shed(b) {
    const pal = b.pal;
    const zaps = b.vfx.emit({
      layer: 'zap', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.22 },
      velocity: { mode: 'radial', speed: [0.1, 0.4] }, inherit: 0.1,
      particle: { life: [0.06, 0.12], size: [0.22, 0.4], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 1], [1, 1]] },
    });
    const sparks = b.vfx.emit({
      layer: 'shard', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.12 },
      velocity: { mode: 'radial', speed: [2, 4] }, inherit: 0.2,
      particle: { life: [0.12, 0.2], size: [0.035, 0.06], color: [[0, pal.core], [1, pal.main]], drag: 6, alpha: fade },
    });
    return [{ e: zaps, rate: (sp) => (sp > 3 ? Math.min(30, sp * 1.6) : 3) }, { e: sparks, rate: (sp) => (sp > 3 ? Math.min(16, sp) : 0) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.8 });
    star(vfx, c.contact, STAR_GOLD, 1.0 * c.strength, 0.08);
    impactLight(vfx, pal, c.center.clone().setY(0), { radius: 1.5 * c.strength, intensity: 0.8, dur: 0.3, flicker: 0.9, shadow: 0.3, point: 12 });
    vfx.after(0.12, () => vfx.emit({ layer: 'puff', follow: c.contact.clone(), burst: 2, shape: { type: 'sphere', radius: 0.2 }, velocity: { mode: 'radial', speed: [0.1, 0.3], up: [0.3, 0.5] }, particle: smokeP([0.16, 0.16, 0.2], { size: [0.3, 0.45], life: [0.7, 1.0] }) }));
    vfx.after(0.04, () => star(vfx, c.contact.clone().addScaledVector(c.tangent, 0.35).add(V(0, 0.2, 0)), STAR_GOLD, 0.55));
    vfx.after(0.08, () => star(vfx, c.contact.clone().addScaledVector(c.tangent, -0.25).add(V(0, -0.15, 0)), STAR_GOLD, 0.45));
    // bolts crawl over the target's surface around the contact
    const { center, radius } = c;
    const around = (ang, y, r) => center.clone().add(V(Math.sin(ang) * r, y, Math.cos(ang) * r));
    const a0 = Math.atan2(c.d.x, c.d.z);
    boltBurst(vfx, pal, () => {
      const lines = [];
      for (let i = 0; i < 4; i++) {
        const a = a0 + rnd(-1.2, 1.2), a1 = a + rnd(-1.4, 1.4) * c.dir;
        lines.push({ pts: jaggedPath(around(a, rnd(-0.3, 0.3), radius + 0.05), around(a1, rnd(-0.5, 0.5), radius + 0.08), { depth: 3, rough: 0.45 }), width: 0.03 });
      }
      lines.push({ pts: jaggedPath(c.contact.clone(), c.contact.clone().addScaledVector(c.tangent, rnd(0.6, 1.0)).add(V(0, rnd(-0.2, 0.3), 0)), { depth: 3, rough: 0.4 }), width: 0.045 });
      return lines;
    }, { dur: 0.32 * c.strength });
    vfx.emit({ layer: 'zap', follow: c.contact, burst: 6, shape: { type: 'sphere', radius: 0.35 }, particle: { life: [0.08, 0.16], size: [0.3, 0.5], color: pal.core, alpha: [[0, 1], [1, 1]] } });
  },
  slam(vfx, pal, p, o = {}) {
    if (o.grade !== false) vfx.grade?.('shock');
    star(vfx, p.clone().setY(0.3), STAR_GOLD, 1.6, 0.1);
    impactLight(vfx, pal, p.clone().setY(0), { radius: 3.2, intensity: 1.0, dur: 0.4, flicker: 0.9, shadow: 0.35, point: 22 });
    scorch(vfx, [0.035, 0.035, 0.045], p.clone().setY(0), { radius: 1.1, intensity: 0.45, dur: 3 });
    vfx.after(0.1, () => vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 5, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.2], up: [0.3, 0.6] }, particle: smokeP([0.14, 0.14, 0.18], { size: [0.4, 0.6], life: [0.9, 1.3] }) }));
    const top = p.clone().add(V(rnd(-0.6, 0.6), 7, rnd(-0.6, 0.6)));
    // a tapered bolt and a lit plume of smoke where it lands; the floor is not cracked (it read as a decal)
    // a forked, re-striking bolt (storm.js), the charge running off over the floor; `bolt: false` when the caller
    // brought its own
    if (o.bolt !== false) boltStrike(vfx, pal, top, p.clone().setY(0.04), { width: 0.1, restrikes: 1, forkN: 3, crawlN: 4 });
    vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 5, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'radial', flat: true, speed: [1, 2], up: [0.2, 0.5] }, particle: smokeP([0.12, 0.12, 0.16], { emit: mul(pal.main, 0.7), size: [0.55, 0.85], life: [1.0, 1.4] }) });
    vfx.emit({ layer: 'zap', follow: p.clone().setY(0.3), burst: 10, shape: { type: 'sphere', radius: 0.8 }, particle: { life: [0.08, 0.18], size: [0.35, 0.6], color: pal.core, alpha: [[0, 1], [1, 1]] } });
  },
};

// ─── Water ─────────────────────────────────────────────────────────────────
const dropParticle = (pal, o = {}) => ({ life: [0.35, 0.6], size: [0.07, 0.12], color: [[0, pal.core], [0.3, pal.main], [1, pal.main]], gravity: -11, drag: 0.6, collide: true, bounce: 0, alpha: fade, ...o });
const water = {
  shed(b) {
    const drops = b.vfx.emit({
      layer: 'drop', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.14 },
      velocity: { mode: 'radial', speed: [0.4, 1.2], up: [0.3, 1] }, inherit: 0.3,
      particle: dropParticle(b.pal),
    });
    return [{ e: drops, rate: (sp) => (sp > 3 ? Math.min(45, sp * 2.4) : 0) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.9 });
    star(vfx, c.contact, pal.core, 0.8 * c.strength, 0.08);
    impactLight(vfx, pal, c.center.clone().setY(0), { radius: 1.3, intensity: 0.25, dur: 0.4, shadow: 0.25, point: 4 });
    // spray: a burst of fine mist that hangs a moment, lit like smoke
    vfx.emit({ layer: 'puff', follow: c.contact.clone(), burst: 3, shape: { type: 'sphere', radius: 0.15 }, velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.8).normalize(), angle: 0.6, speed: [0.8, 1.6] }, particle: smokeP(mix(pal.main, pal.core, 0.6), { size: [0.3, 0.45], life: [0.45, 0.7], drag: 4, rise: 0.2 }) });
    vfx.emit({
      layer: 'drop', follow: c.contact, burst: Math.round(22 * c.strength),
      shape: { type: 'sphere', radius: 0.1 },
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.8).setY(0.8).normalize(), angle: 0.7, speed: [2.5, 5] },
      particle: dropParticle(pal, { life: [0.45, 0.8], size: [0.08, 0.15] }),
    });
    ringFx(vfx, pal, c.center.clone().setY(0), { r0: c.radius + 0.05, r1: c.radius + 1.0, w0: 0.06, w1: 0.01, duration: 0.45 });
    // a crown of water sheets rises round the target's base and falls apart
    column(vfx, pal, c.center.clone().setY(0), { r0: c.radius + 0.25, r1: c.radius + 0.55, h: 0.7, tongues: 9, speed: 1.6, dur: 0.55, grow: 0.08, erodeFrom: 0.2 });
    vfx.after(0.12, () => ringFx(vfx, pal, c.center.clone().setY(0), { r0: c.radius + 0.05, r1: c.radius + 0.7, w0: 0.04, w1: 0.01, duration: 0.4 }));
  },
  slam(vfx, pal, p, o = {}) {
    star(vfx, p.clone().setY(0.3), pal.core, 1.3, 0.1);
    impactLight(vfx, pal, p.clone().setY(0), { radius: 2.4, intensity: 0.3, dur: 0.5, shadow: 0.3, point: 6 });
    scorch(vfx, [0.02, 0.035, 0.05], p.clone().setY(0), { radius: 1.6, intensity: 0.4, dur: 3.5 });
    // spray mist: thin and blue-tinted, so it never reads as white balls of foam
    vfx.emit({ layer: 'puff', follow: p.clone().setY(0.3), burst: 4, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1, 2], up: [0.3, 0.8] }, particle: { ...smokeP(mix(pal.main, pal.core, 0.3), { size: [0.45, 0.7], life: [0.6, 0.9], drag: 3, rise: 0.3 }), alpha: [[0, 0], [0.2, 0.5], [1, 0]] } });
    column(vfx, pal, p.clone(), { r0: 0.45, r1: 0.9, h: 1.0, tongues: 10, speed: 1.6, dur: 0.6, grow: 0.08, erodeFrom: 0.2 });
    column(vfx, pal, p.clone(), { r0: 0.25, r1: 0.18, h: 2.0, tongues: 5, speed: 3, dur: 0.5, grow: 0.06, erodeFrom: 0.25 });
    flatArc(vfx, pal, p, { radius: 1.3, inner: 0.72, dur: 0.45, spin: 4 });
    flatArc(vfx, pal, p, { radius: 0.9, inner: 0.6, dur: 0.38, spin: -5, y: 0.08 });
    ringFx(vfx, pal, p, { r0: 0.3, r1: 2.2, w0: 0.07, w1: 0.01, duration: 0.5 });
    vfx.emit({
      layer: 'drop', follow: p.clone().setY(0.1), burst: 44,
      shape: { type: 'ring', radius: 0.45 },
      velocity: { mode: 'radial', flat: true, speed: [1.4, 3], up: [3.5, 6] },
      particle: dropParticle(pal, { life: [0.6, 1.0], size: [0.09, 0.16] }),
    });
  },
};

// ─── Wind ──────────────────────────────────────────────────────────────────
const wind = {
  shed(b) {
    const pal = b.pal;
    const stars = b.vfx.emit({
      layer: 'wisp', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.2 },
      velocity: { mode: 'radial', speed: [0.2, 0.5] }, inherit: 0.15,
      particle: { life: [0.3, 0.5], size: [0.14, 0.24], rotVel: [-9, 9], color: [[0, pal.core], [1, pal.main]], sizeCurve: [[0, 0.3], [0.2, 1], [1, 0.2]], drag: 3, alpha: fade },
    });
    const lines = b.vfx.emit({
      layer: 'streak', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.25 },
      velocity: { mode: 'radial', speed: [0.5, 1] }, inherit: 0.5,
      particle: { life: [0.15, 0.25], size: [0.025, 0.04], color: pal.core, drag: 3, alpha: fade },
    });
    return [{ e: stars, rate: (sp) => (sp > 3 ? Math.min(9, sp * 0.5) : 0) }, { e: lines, rate: (sp) => (sp > 3 ? Math.min(14, sp * 0.8) : 0) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.6, extra: 0.15 });
    groundShadow(vfx, c.center.clone().setY(0), { radius: 1, intensity: 0.25, dur: 0.5 });
    vfx.emit({ layer: 'puff', follow: c.center.clone().setY(0.2), burst: 4, shape: { type: 'ring', radius: c.radius + 0.2 }, velocity: { mode: 'radial', flat: true, speed: [1.2, 2.2], up: [0.2, 0.4] }, particle: smokeP(dust(), { size: [0.25, 0.4], life: [0.6, 0.9], drag: 3, rise: 0.2 }) });
    for (let i = 0; i < 3; i++) {
      vfx.emit({
        layer: 'wisp', follow: c.contact.clone().add(V(rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2))), burst: 1,
        velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.4).normalize(), angle: 0.6, speed: [1.2, 2.4] },
        particle: { life: [0.35, 0.55], size: [0.45, 0.8], rotVel: [-14, 14], color: [[0, pal.core], [1, pal.main]], sizeCurve: [[0, 0.3], [0.15, 1], [1, 0.4]], drag: 4, alpha: fade },
      });
    }
    flatArc(vfx, pal, c.center.clone().setY(c.contact.y), { radius: c.radius + 0.55, inner: 0.88, width: 0.6, dur: 0.32, spin: 8 * c.dir });
  },
  slam(vfx, pal, p, o = {}) {
    star(vfx, p.clone().setY(0.3), pal.core, 1.3, 0.1);
    groundShadow(vfx, p.clone().setY(0), { radius: 2, intensity: 0.3, dur: 0.8 });
    column(vfx, pal, p.clone(), { r0: 0.35, r1: 1.0, h: 2.2, tongues: 4, speed: 2.5, dur: 0.7, grow: 0.1, fresnel: 1, spin: 9, erodeFrom: 0.3 });
    flatArc(vfx, pal, p, { radius: 1.6, inner: 0.86, width: 0.6, dur: 0.5, spin: 6 });
    flatArc(vfx, pal, p, { radius: 1.05, inner: 0.82, width: 0.6, dur: 0.45, spin: -7, y: 0.1 });
    vfx.emit({
      layer: 'wisp', follow: p.clone().setY(0.4), burst: 6, shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'radial', flat: true, speed: [1.5, 3] },
      particle: { life: [0.4, 0.6], size: [0.35, 0.6], rotVel: [-12, 12], color: [[0, pal.core], [1, pal.main]], sizeCurve: [[0, 0.3], [0.15, 1], [1, 0.4]], drag: 3, alpha: fade },
    });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.15), burst: 7, shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'radial', flat: true, speed: [1.8, 3.2], up: [0.2, 0.5] },
      particle: smokeP(dust(), { size: [0.3, 0.45], life: [0.7, 1.0], drag: 3, rise: 0.15 }),
    });
  },
};

// ─── Ice ───────────────────────────────────────────────────────────────────
function crystalCluster(vfx, pal, items, { hold = 0.6, box = false } = {}) {
  // `box` grows blocks instead of spikes: ice as carved slabs, which is how a glacier reads as a wall of stone
  // rather than a bed of thorns. The shatter is the same either way.
  const cr = new CelCrystals(pal, vfx.scene, items.length, { box });
  for (const it of items) cr.add(it.p, it);
  let t = 0;
  vfx.add({
    update(dt) {
      t += dt;
      cr.update(dt);
      if (t < hold) return true;
      // shatter: every crystal bursts into shards, a white star, gone
      for (const it of items) {
        vfx.emit({
          layer: 'shard', follow: it.p.clone().add(V(0, it.h * 0.45, 0)), burst: 5,
          shape: { type: 'sphere', radius: it.h * 0.3 },
          velocity: { mode: 'radial', speed: [1.5, 3.5], up: [0.5, 2] },
          particle: { life: [0.25, 0.45], size: [0.06, 0.11], color: [[0, pal.core], [1, pal.main]], gravity: -9, drag: 2, alpha: fade },
        });
      }
      star(vfx, items[0].p.clone().add(V(0, 0.4, 0)), pal.core, 0.9);
      cr.dispose();
      return false;
    },
  });
}
const ice = {
  shed(b) {
    const pal = b.pal;
    const shards = b.vfx.emit({
      layer: 'shard', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.14 },
      velocity: { mode: 'radial', speed: [0.8, 1.8] }, inherit: 0.2,
      particle: { life: [0.25, 0.4], size: [0.05, 0.09], color: [[0, pal.core], [1, pal.main]], gravity: -5, drag: 3, alpha: fade },
    });
    const glints = b.vfx.emit({
      layer: 'star', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.25 },
      particle: { life: [0.12, 0.2], size: [0.1, 0.16], color: pal.core, sizeCurve: [[0, 0.3], [0.3, 1], [1, 0]], alpha: fade },
    });
    return [{ e: shards, rate: (sp) => (sp > 3 ? Math.min(20, sp * 1.1) : 0) }, { e: glints, rate: (sp) => (sp > 3 ? Math.min(5, sp * 0.3) : 0.5) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.9 });
    star(vfx, c.contact, pal.core, 1.1 * c.strength, 0.08);
    impactLight(vfx, pal, c.center.clone().setY(0), { radius: 1.4, intensity: 0.35, dur: 0.5, shadow: 0.25, point: 5 });
    vfx.after(0.05, () => vfx.emit({ layer: 'puff', follow: c.contact.clone().setY(c.contact.y - 0.2), burst: 3, shape: { type: 'sphere', radius: 0.2 }, velocity: { mode: 'radial', speed: [0.2, 0.5], up: [-0.1, 0.1] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.35, 0.5], life: [0.8, 1.2], drag: 2, rise: -0.05 }) }));
    // a crystal cluster bursts out of the target where it was struck
    const items = [];
    const n = c.strength > 1 ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const side = c.tangent.clone().multiplyScalar(rnd(-0.25, 0.25));
      const p = c.contact.clone().add(side).add(V(0, rnd(-0.45, 0.1), 0));
      const out = c.d.clone().addScaledVector(c.tangent, rnd(-0.6, 0.6)).normalize();
      items.push({ p, h: rnd(0.35, 0.75) * (i === 0 ? 1.4 : 1), r: rnd(0.07, 0.12), tilt: [out.x, out.z], lean: rnd(0.9, 1.3), delay: i * 0.015 });
    }
    crystalCluster(vfx, pal, items, { hold: 0.55 });
    vfx.emit({
      layer: 'shard', follow: c.contact, burst: Math.round(10 * c.strength),
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.6).normalize(), angle: 0.7, speed: [4, 8] },
      particle: { life: [0.18, 0.3], size: [0.06, 0.1], color: [[0, pal.core], [1, pal.main]], drag: 7, alpha: fade },
    });
  },
  slam(vfx, pal, p, o = {}) {
    if (o.grade !== false) vfx.grade?.('freeze');
    star(vfx, p.clone().setY(0.3), pal.core, 1.5, 0.1);
    ringFx(vfx, pal, p, { r0: 0.2, r1: 2.0, w0: 0.08, w1: 0.01, duration: 0.4 });
    impactLight(vfx, pal, p.clone().setY(0), { radius: 2.4, intensity: 0.4, dur: 0.7, shadow: 0.3, point: 8 });
    scorch(vfx, mix(pal.main, pal.core, 0.6), p.clone().setY(0), { radius: 1.6, intensity: 0.22, dur: 3.5 });
    // cold mist rolling out low along the floor
    vfx.after(0.06, () => vfx.emit({ layer: 'puff', follow: p.clone().setY(0.15), burst: 7, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [0.6, 1.2] }, particle: smokeP(mix(pal.main, pal.core, 0.7), { size: [0.45, 0.7], life: [1.1, 1.6], drag: 1.5, rise: 0 }) }));
    const items = [{ p: p.clone(), h: 1.3, r: 0.18, tilt: [0, 0], lean: 0, delay: 0 }];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + rnd(-0.2, 0.2), r = rnd(0.5, 1.3);
      items.push({ p: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(0.4, 0.9) * (1.5 - r * 0.5), r: rnd(0.08, 0.14), tilt: [Math.cos(a), Math.sin(a)], lean: 0.55, delay: r * 0.06 });
    }
    crystalCluster(vfx, pal, items, { hold: 1.1 });
  },
};

// ─── Poison ────────────────────────────────────────────────────────────────
const poison = {
  shed(b) {
    const pal = b.pal;
    const drips = b.vfx.emit({
      layer: 'drop', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.12 },
      velocity: { mode: 'radial', speed: [0.1, 0.4] }, inherit: 0.15,
      particle: { life: [0.4, 0.7], size: [0.07, 0.11], color: [[0, pal.main], [1, mix(pal.main, pal.deep, 0.5)]], gravity: -10, collide: true, bounce: 0, drag: 0.5, alpha: fade },
    });
    const bubbles = b.vfx.emit({
      layer: 'bubble', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.18 },
      velocity: { mode: 'radial', speed: [0.1, 0.3] },
      particle: { life: [0.5, 0.8], size: [0.07, 0.13], color: pal.main, sizeCurve: [[0, 0.4], [0.8, 1], [1, 1.25]], rise: 0.5, flow: 0.2, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] },
    });
    return [{ e: drips, rate: (sp) => (sp > 3 ? Math.min(22, sp * 1.2) : 1.5) }, { e: bubbles, rate: (sp) => (sp > 3 ? Math.min(8, sp * 0.4) : 1) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c);
    star(vfx, c.contact, pal.core, 0.8 * c.strength, 0.08);
    impactLight(vfx, pal, c.center.clone().setY(0), { radius: 1.3, intensity: 0.3, dur: 0.6, shadow: 0.3, point: 4 });
    vfx.emit({
      layer: 'drop', follow: c.contact, burst: Math.round(16 * c.strength),
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.8).setY(0.6).normalize(), angle: 0.8, speed: [1.5, 3.5] },
      particle: { life: [0.45, 0.75], size: [0.08, 0.14], color: [[0, pal.main], [1, mix(pal.main, pal.deep, 0.5)]], gravity: -11, collide: true, bounce: 0, drag: 0.6, alpha: fade },
    });
    vfx.emit({
      layer: 'bubble', follow: c.contact, burst: 7, shape: { type: 'sphere', radius: 0.25 },
      velocity: { mode: 'radial', speed: [0.2, 0.6] },
      particle: { life: [0.6, 1.0], size: [0.09, 0.16], color: pal.main, sizeCurve: [[0, 0.4], [0.8, 1], [1, 1.3]], rise: 0.4, flow: 0.2, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] },
    });
    vfx.emit({
      layer: 'puff', follow: c.contact.clone(), burst: 4, shape: { type: 'sphere', radius: 0.15 },
      velocity: { mode: 'radial', speed: [0.3, 0.7], up: [0.1, 0.4] },
      particle: smokeP(mul(pal.main, 0.5), { size: [0.3, 0.45], life: [0.9, 1.3], drag: 2.5, rise: 0.25 }),
    });
  },
  slam(vfx, pal, p, o = {}) {
    star(vfx, p.clone().setY(0.3), pal.core, 1.2, 0.1);
    ringFx(vfx, pal, p, { r0: 0.2, r1: 1.9, w0: 0.1, w1: 0.02, duration: 0.45 });
    impactLight(vfx, pal, p.clone().setY(0), { radius: 2.2, intensity: 0.35, dur: 0.9, shadow: 0.3, point: 6 });
    scorch(vfx, mul(pal.deep, 0.5), p.clone().setY(0), { radius: 1.4, intensity: 0.4, dur: 4 });
    column(vfx, pal, p.clone(), { r0: 0.7, r1: 0.9, h: 0.55, tongues: 8, speed: 1.2, dur: 0.9, grow: 0.1, erodeFrom: 0.35 });
    vfx.emit({
      layer: 'puff', follow: p.clone().setY(0.2), burst: 14, shape: { type: 'ring', radius: 0.45 },
      velocity: { mode: 'radial', flat: true, speed: [1.4, 2.8], up: [0.2, 0.6] },
      particle: smokeP(mul(pal.main, 0.5), { size: [0.4, 0.6], life: [1.2, 1.7], drag: 3, rise: 0.2 }),
    });
    vfx.emit({
      layer: 'bubble', follow: p.clone().setY(0.1), burst: 14, shape: { type: 'disc', radius: 0.9 },
      particle: { life: [0.7, 1.2], size: [0.1, 0.2], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.35, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] },
    });
    vfx.emit({
      layer: 'drop', follow: p.clone().setY(0.1), burst: 20, shape: { type: 'ring', radius: 0.3 },
      velocity: { mode: 'radial', flat: true, speed: [1.5, 3], up: [2, 4] },
      particle: { life: [0.5, 0.8], size: [0.08, 0.14], color: [[0, pal.main], [1, mix(pal.main, pal.deep, 0.5)]], gravity: -11, collide: true, bounce: 0, alpha: fade },
    });
  },
};


// ─── Dark ──────────────────────────────────────────────────────────────────
// Black flame and void: the dark is the body, the colour only lives on edges. Simulated
// flames with inverted tones (black heart, violet body, lilac edge), wisps of dark smoke lit
// violet from beneath, implosions that pull in before they burst. Clean shapes, no symbols.
const darkTones = (pal) => [mul(pal.deep, 0.25), pal.main, pal.core];
const darkFlameP = (pal, o = {}) => ({ ...flameP(pal, o), tones: darkTones(pal), color: pal.main });
const darkBurstP = (pal, size, life) => ({ ...burstP(pal, size, life), tones: darkTones(pal), color: pal.main });
const wispP = (pal, o = {}) => smokeP(mul(pal.deep, 0.35), { emit: mul(pal.main, 0.8), size: [0.25, 0.4], life: [0.5, 0.8], rise: 0.5, drag: 2, ...o });
// The aura's bank smoke (effects/auraSmoke.js): big soft volumes that fade in and overlap into one body lying
// low, no rise — a void's smoke turning on the floor rather than wisps and plumes climbing off it.
const bankP = (pal, o = {}) => ({
  ...smokeP(mix([0.05, 0.045, 0.05], pal.deep, 0.4), { emit: mul(pal.main, 0.5), size: [0.9, 1.4], life: [1.6, 2.4], rise: 0.04, drag: 1.4, flow: 0.3, ...o }),
  alpha: [[0, 0], [0.2, o.peak ?? 0.55], [1, 0]],
});
const dark = {
  shed(b) {
    const pal = b.pal;
    const flames = b.vfx.emit({
      layer: 'flame', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.14 },
      velocity: { mode: 'radial', speed: [0.2, 0.5], up: [0.2, 0.6] }, inherit: 0.1,
      particle: darkFlameP(pal, { life: [0.22, 0.36], size: [0.3, 0.5], rise: 0.9 }),
    });
    const wisps = b.vfx.emit({
      layer: 'puff', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.12 }, velocity: { mode: 'radial', speed: [0.1, 0.3] }, inherit: 0.15,
      particle: wispP(pal, { size: [0.18, 0.3], life: [0.4, 0.6] }),
    });
    return [{ e: flames, rate: (sp) => (sp > 3 ? Math.min(50, sp * 3) : 3) }, { e: wisps, rate: (sp) => (sp > 3 ? Math.min(10, sp * 0.6) : 0.8) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    const S = c.strength;
    const g = c.center.clone().setY(0);
    // 1 · implosion: violet arcs collapse onto the target and the light drains
    ringFx(vfx, pal, g, { r0: 1.5 * S, r1: c.radius + 0.1, w0: 0.03, w1: 0.08, duration: 0.11, curve: (t) => t * t });
    vfx.distort?.(c.contact, { radius: 1.6 * S, strength: 0.05, dur: 0.14, well: true });
    vfx.grade?.('void');
    vfx.after(0.07, () => vfx.distort?.(c.contact, { radius: 2.2 * S, strength: 0.035, dur: 0.3 }));
    groundShadow(vfx, g, { radius: 1.3 * S, intensity: 0.5, dur: 0.6 });
    // 2 · burst: black flame bursts out with violet shards, a lilac star at the heart
    vfx.after(0.07, () => {
      star(vfx, c.contact, pal.core, 0.8 * S, 0.08);
      vfx.emit({ layer: 'burst', follow: c.contact.clone().setY(Math.max(0, c.contact.y - 0.4)), burst: 1, particle: darkBurstP(pal, 1.3 * S, 0.7) });
      vfx.emit({
        layer: 'shard', follow: c.contact, burst: Math.round(10 * S),
        velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.8).normalize(), angle: 0.9, speed: [6, 12] },
        particle: { life: [0.16, 0.3], size: [0.06, 0.1], color: [[0, pal.main], [1, pal.deep]], drag: 7, alpha: fade },
      });
      ringFx(vfx, pal, g, { r0: c.radius + 0.1, r1: 1.6 * S, w0: 0.06, w1: 0.01, duration: 0.35 });
      vfx.flash({ pos: g, color: lightRGB(pal.main), intensity: 6, dur: 0.3, radius: 4 });
    });
    // 3 · what lingers: dark wisps lit violet from beneath
    vfx.after(0.2, () => vfx.emit({ layer: 'puff', follow: c.contact.clone(), burst: 3, shape: { type: 'sphere', radius: 0.25 }, velocity: { mode: 'radial', speed: [0.1, 0.3], up: [0.3, 0.6] }, particle: wispP(pal, { size: [0.35, 0.55], life: [0.8, 1.2] }) }));
  },
  slam(vfx, pal, p, o = {}) {
    const g = p.clone().setY(0);
    ringFx(vfx, pal, g, { r0: 2.4, r1: 0.3, w0: 0.02, w1: 0.1, duration: 0.12, curve: (t) => t * t });
    vfx.distort?.(g.clone().setY(0.3), { radius: 2.6, strength: 0.07, dur: 0.14, well: true });
    if (o.grade !== false) vfx.grade?.({ ...GRADES.void, hold: 0.4 });
    vfx.after(0.1, () => {
      star(vfx, g.clone().setY(0.4), pal.core, 1.4, 0.1);
      // a void pool spreads on the floor, a black pillar rises out of it with violet streaks
      inkSplat(vfx, mul(pal.deep, 0.6), g, new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), { radius: 2.2, intensity: 0.9, dur: 4 });
      circleFx(vfx, pal, g, { preset: 'crit', radius: [1.2, 2.4], dur: 0.6, draw: 0.1, out: 0.25 });
      pillar(vfx, pal, g, { radius: [0.4, 0.75], height: [0.2, 2.6], grow: 0.12, dur: 0.75, out: 0.3, streaks: 16, speed: 2.2, dark: true, intensity: 1 });
      vfx.emit({ layer: 'burst', follow: g.clone(), burst: 1, particle: darkBurstP(pal, 2.0, 0.85) });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.28 + rnd(-0.4, 0.4), r = rnd(0.8, 1.1);
        vfx.after(0.03 + i * 0.025, () => vfx.emit({ layer: 'burst', follow: g.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), burst: 1, particle: darkBurstP(pal, rnd(0.8, 1.1), 0.6) }));
      }
      vfx.emit({ layer: 'shard', follow: g.clone().setY(0.3), burst: 16, shape: { type: 'ring', radius: 0.4 }, velocity: { mode: 'cone', dir: [0, 1, 0], angle: 0.6, speed: [6, 11] }, particle: { life: [0.3, 0.5], size: [0.06, 0.1], color: [[0, pal.main], [1, pal.deep]], gravity: -9, drag: 3, alpha: fade } });
      vfx.after(0.25, () => vfx.emit({ layer: 'puff', follow: g.clone().setY(0.5), burst: 5, shape: { type: 'ring', radius: 0.7 }, velocity: { mode: 'radial', flat: true, speed: [0.4, 0.9], up: [0.3, 0.6] }, particle: wispP(pal, { size: [0.45, 0.7], life: [1.0, 1.4] }) }));
      vfx.flash({ pos: g, color: lightRGB(pal.main), intensity: 12, dur: 0.5, radius: 6 });
    });
  },
};

// Along the blade when the host has both ends; a merged element's host has only the tip.
const along = (b, span) => (b.baseObj ? { type: 'line', to: b.baseObj, span, radius: 0.04 } : { type: 'sphere', radius: 0.18 });

// light (MapCtrl's Radiance): the blade sheds glints and motes that RISE (light lifts, nothing falls); a hit is a
// short pillar of light popping up out of the target with radial rays and a warm floor pool, never a white-out.
const light = {
  shed(b) {
    const pal = b.pal;
    const glints = b.vfx.emit({
      layer: 'star', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.2 },
      particle: { life: [0.18, 0.3], size: [0.1, 0.2], rotation: 0, color: pal.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], alpha: fade },
    });
    const motes = b.vfx.emit({
      layer: 'mote', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: along(b, 0.8), inherit: 0.1,
      particle: { life: [0.5, 0.9], size: [0.03, 0.06], sizeVar: 0.6, color: [[0, pal.core], [1, pal.main]], rise: 1.1, drag: 2, alpha: fade },
    });
    return [{ e: glints, rate: (sp) => (sp > 3 ? Math.min(6, sp * 0.4) : 0) }, { e: motes, rate: (sp) => (sp > 3 ? Math.min(16, sp * 0.9) : 0) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.7 });
    star(vfx, c.contact, pal.core, 1.2 * c.strength, 0.1);
    impactLight(vfx, pal, c.center.clone().setY(0), { radius: 1.8, intensity: 0.55, dur: 0.55, shadow: 0, point: 7 });
    pillar(vfx, pal, c.center.clone().setY(0), { radius: [c.radius + 0.1, c.radius + 0.35], height: [0.3, 2.4 * Math.min(1.3, c.strength)], grow: 0.08, dur: 0.45, out: 0.2, streaks: 10, speed: 2.4, intensity: 0.8 });
    // rays: thin streaks thrown out round the contact, flat-ish, tapering
    vfx.emit({
      layer: 'streak', follow: c.contact.clone(), burst: 8,
      velocity: { mode: 'radial', flat: true, speed: [3, 6], up: [0.2, 0.8] },
      particle: { life: [0.16, 0.26], size: [0.03, 0.05], color: [[0, pal.core], [1, pal.main]], drag: 4, alpha: fade },
    });
    vfx.emit({
      layer: 'mote', follow: c.center.clone().setY(0.2), burst: 10, shape: { type: 'ring', radius: c.radius + 0.15 },
      velocity: { mode: 'none', up: [0.8, 1.8] },
      particle: { life: [0.6, 1], size: [0.04, 0.08], sizeVar: 0.6, color: [[0, pal.core], [1, pal.main]], rise: 0.8, drag: 1.5, alpha: fade },
    });
  },
  slam(vfx, pal, p, o = {}) {
    star(vfx, p.clone().setY(0.6), pal.core, 1.6, 0.12);
    impactLight(vfx, pal, p.clone().setY(0), { radius: 3, intensity: 0.8, dur: 0.8, shadow: 0, point: 9 });
    pillar(vfx, pal, p.clone().setY(0), { radius: [0.5, 1.1], height: [0.4, 3.6], grow: 0.1, dur: 0.75, out: 0.3, streaks: 16, speed: 2.8, intensity: 1, flare: 0.6 });
    flatArc(vfx, pal, p, { radius: 1.8, inner: 0.9, width: 0.5, dur: 0.55, spin: 4 });
    if (o.grade !== false) vfx.grade?.('holy');
    vfx.emit({
      layer: 'mote', follow: p.clone().setY(0.2), burst: 18, shape: { type: 'disc', radius: 1.2 },
      velocity: { mode: 'none', up: [1, 2.4] },
      particle: { life: [0.7, 1.2], size: [0.04, 0.09], sizeVar: 0.6, color: [[0, pal.core], [1, pal.main]], rise: 1, drag: 1.2, alpha: fade },
    });
  },
};

// sand (MapCtrl's Dune): heavy grains that FALL and stop where they land, and soft dust in the card's tones; a hit
// sprays grains along the cut and spins a low dust swirl round the target's feet. Grit, not light.
const sand = {
  shed(b) {
    const pal = b.pal;
    const grains = b.vfx.emit({
      layer: 'shard', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: along(b, 0.9), inherit: 0.35,
      particle: { life: [0.4, 0.7], size: [0.025, 0.05], sizeVar: 0.5, color: [[0, pal.main], [1, pal.deep]], gravity: -9, drag: 1.2, collide: true, bounce: 0, alpha: fade },
    });
    const dustTrail = b.vfx.emit({
      layer: 'puff', follow: b.tipObj, rate: 0, duration: Infinity,
      shape: { type: 'sphere', radius: 0.15 }, inherit: 0.1,
      particle: smokeP(mix(pal.main, pal.deep, 0.4), { size: [0.18, 0.3], life: [0.5, 0.8], drag: 3, rise: 0.05 }),
    });
    return [{ e: grains, rate: (sp) => (sp > 3 ? Math.min(22, sp * 1.3) : 0) }, { e: dustTrail, rate: (sp) => (sp > 5 ? Math.min(4, sp * 0.2) : 0) }];
  },
  hit(b, c) {
    const { vfx, pal } = b;
    wraps(vfx, pal, c, { width: 0.8 });
    groundShadow(vfx, c.center.clone().setY(0), { radius: 1.1, intensity: 0.25, dur: 0.6 });
    // grains thrown along the cut, falling and stopping on the floor
    vfx.emit({
      layer: 'shard', follow: c.contact.clone(), burst: 14,
      velocity: { mode: 'cone', dir: c.tangent.clone().addScaledVector(c.d, 0.5).normalize(), angle: 0.7, speed: [2, 4.5], up: [0.5, 1.5] },
      particle: { life: [0.5, 0.8], size: [0.03, 0.06], sizeVar: 0.5, color: [[0, pal.main], [1, pal.deep]], gravity: -10, drag: 0.8, collide: true, bounce: 0, alpha: fade },
    });
    vfx.emit({ layer: 'puff', follow: c.center.clone().setY(0.15), burst: 4, shape: { type: 'ring', radius: c.radius + 0.15 }, velocity: { mode: 'radial', flat: true, speed: [1, 2], up: [0.1, 0.3] }, particle: smokeP(mix(pal.main, pal.deep, 0.35), { size: [0.3, 0.45], life: [0.7, 1], drag: 2.5, rise: 0.1 }) });
    flatArc(vfx, pal, c.center.clone().setY(0), { radius: c.radius + 0.5, inner: 0.84, width: 0.55, dur: 0.4, spin: 9 * c.dir });
  },
  slam(vfx, pal, p, o = {}) {
    groundShadow(vfx, p.clone().setY(0), { radius: 2.2, intensity: 0.35, dur: 0.9 });
    column(vfx, pal, p.clone(), { r0: 0.5, r1: 1.1, h: 2.4, tongues: 5, speed: 2, dur: 0.8, grow: 0.12, fresnel: 1, spin: 7, erodeFrom: 0.3 });
    flatArc(vfx, pal, p, { radius: 1.7, inner: 0.84, width: 0.55, dur: 0.6, spin: 7 });
    flatArc(vfx, pal, p, { radius: 1.1, inner: 0.8, width: 0.55, dur: 0.5, spin: -8, y: 0.1 });
    vfx.emit({ layer: 'puff', follow: p.clone().setY(0.2), burst: 7, shape: { type: 'ring', radius: 0.6 }, velocity: { mode: 'radial', flat: true, speed: [1.6, 3] }, particle: smokeP(mix(pal.main, pal.deep, 0.35), { size: [0.4, 0.6], life: [0.9, 1.3], drag: 2, rise: 0.1 }) });
    vfx.emit({
      layer: 'shard', follow: p.clone().setY(0.5), burst: 22, shape: { type: 'ring', radius: 0.5 },
      velocity: { mode: 'radial', speed: [2, 4], up: [2, 4] },
      particle: { life: [0.6, 1], size: [0.03, 0.06], sizeVar: 0.5, color: [[0, pal.main], [1, pal.deep]], gravity: -10, drag: 0.6, collide: true, bounce: 0, alpha: fade },
    });
  },
};

export const CEL_ELEMENTS = { fire, lightning, water, wind, ice, poison, dark, light, sand };
export { groundCracks, darkFlameP, darkBurstP, wispP, bankP, STAR_GOLD, star, flatArc, boltBurst, crystalCluster, dropParticle, wraps, column, card, impactLight, smokeP, flameP, burstP, emberP };
export const CEL_ELEMENT_NAMES = { energy: 'Energy', fire: 'Fire', lightning: 'Lightning', water: 'Water', wind: 'Wind', ice: 'Ice', poison: 'Poison', dark: 'Dark', light: 'Light', sand: 'Sand' };

/** Motes that rise off the character's aura, in the element's own shape (never plain dots). */
export function auraMotes(el, pal) {
  switch (el) {
    case 'fire': return { layer: 'flame', rate: 1, particle: { life: [0.5, 0.9], size: [0.1, 0.18], rotation: 0, color: [[0, pal.main], [1, mix(pal.main, pal.deep, 0.6)]], sizeCurve: [[0, 0.4], [0.3, 1], [1, 0.6]], alpha: fade, rise: 0.9, flow: 0.25, flowFollow: 1.5 } };
    case 'lightning': return { layer: 'zap', rate: 0.6, particle: { life: [0.06, 0.12], size: [0.16, 0.3], color: [[0, pal.core], [1, pal.main]], alpha: [[0, 1], [1, 1]] } };
    case 'water': return { layer: 'bubble', rate: 0.5, particle: { life: [0.8, 1.3], size: [0.05, 0.1], color: pal.main, sizeCurve: [[0, 0.4], [0.8, 1], [1, 1.25]], rise: 0.5, flow: 0.2, flowFollow: 1.5, alpha: [[0, 1], [0.9, 1], [1, 0]] } };
    case 'wind': return { layer: 'wisp', rate: 0.5, particle: { life: [0.5, 0.8], size: [0.08, 0.14], rotVel: [-6, 6], color: [[0, pal.core], [1, pal.main]], sizeCurve: [[0, 0.3], [0.2, 1], [1, 0.2]], rise: 0.5, flow: 0.3, flowFollow: 1.5, alpha: fade } };
    case 'ice': return { layer: 'star', rate: 0.5, particle: { life: [0.3, 0.6], size: [0.07, 0.12], color: pal.core, sizeCurve: [[0, 0.2], [0.3, 1], [1, 0]], rise: 0.2, flow: 0.2, flowFollow: 1.5, alpha: fade } };
    case 'poison': return { layer: 'bubble', rate: 0.6, particle: { life: [0.8, 1.3], size: [0.06, 0.12], color: pal.main, sizeCurve: [[0, 0.4], [0.8, 1], [1, 1.3]], rise: 0.45, flow: 0.2, flowFollow: 1.5, alpha: [[0, 1], [0.9, 1], [1, 0]] } };
    case 'dark': return { layer: 'puff', rate: 0.5, particle: smokeP(mul(pal.deep, 0.35), { emit: mul(pal.main, 0.8), size: [0.16, 0.26], life: [0.7, 1.1], rise: 0.6, drag: 1.5 }) };
    default: return null;
  }
}
