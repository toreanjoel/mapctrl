import * as THREE from 'three';
import { decal, Bolt, strikeLines, jagged, Crystals, GroundRibbon } from './meshes.js';

// Six elements. Each has click(ctx, p) for an impact at a point and
// drag(ctx, a, b, state) for casting along a stroke (+ optional release).
// ctx = { fx, pal(name) -> {core, main, deep, light}, hit(p, element, radius, dir?), dummyNear(p, r) }
// Colours: linear HDR. Values above ~1 bloom; keep the mass of each effect below that.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const fadeInOut = [[0, 0], [0.12, 1], [0.7, 0.8], [1, 0]];
const holdOut = [[0, 1], [0.7, 1], [1, 0]];
const rnd = (a, b) => a + Math.random() * (b - a);

// ─── Fire ───────────────────────────────────────────────────────────────────
function flames(ctx, p, { burst = 0, rate = 0, duration = 0, radius = 0.35, size = [0.3, 0.6], speed = [0.6, 2], rise = 1.6, to = null, k = 1 } = {}) {
  const { fx } = ctx, c = ctx.pal('fire');
  return fx.emit({
    layer: 'flame', follow: p.clone().setY(0.12), burst, rate, duration,
    shape: to ? { type: 'segment', to, radius } : { type: 'disc', radius },
    velocity: { mode: 'radial', speed, up: [0.4, 1.2] },
    particle: { life: [0.45, 0.9], size: fx.s(size), rotation: 0, sizeCurve: [[0, 0.35], [0.25, 1], [1, 0.55]], color: [[0, mul(c.core, 0.3 * k)], [0.3, mul(c.main, 0.38 * k)], [0.75, mul(c.deep, 0.32 * k)], [1, mul(c.deep, 0.1 * k)]], alpha: fadeInOut, drag: 2.5, flow: 0.35, rise, follow: 2.2, windScale: 1.4 },
  });
}
function embers(ctx, p, { burst = 0, rate = 0, duration = 0, speed = [1.5, 4], up = [1.5, 4], radius = 0.25 } = {}) {
  const { fx } = ctx, c = ctx.pal('fire');
  return fx.emit({
    layer: 'fleck', follow: p.clone().setY(0.25), burst, rate, duration,
    shape: { type: 'sphere', radius },
    velocity: { mode: 'radial', speed, up, hemisphere: true },
    particle: { life: [1.0, 2.4], size: fx.s([0.025, 0.06]), color: [[0, c.core], [0.25, c.main], [1, mul(c.deep, 0.6)]], alpha: holdOut, gravity: -1.2, drag: 0.9, flow: 0.45, rise: 0.45, follow: 0.7, rotVel: [-7, 7], flicker: 0.35, collide: true, bounce: 0.15, windScale: 2 },
  });
}
// Smoke is a plume, not puffs: many soft, low-alpha billows emitted over time that
// grow, slow down and melt into each other. Lit warm from below while it's near the fire.
function smoke(ctx, p, { burst = 0, rate = 0, duration = 0, radius = 0.4, to = null, warm = [0.15, 0.065, 0.03], size = [0.7, 1.2], life = [2.4, 3.8], alpha = 0.26 } = {}) {
  const { fx } = ctx;
  return fx.emit({
    layer: 'smoke', follow: p.clone().setY(0.5), burst, rate, duration,
    shape: to ? { type: 'segment', to, radius } : { type: 'disc', radius },
    velocity: { mode: 'radial', speed: [0.1, 0.4], up: [0.3, 0.7] },
    particle: {
      life, size: fx.s(size), sizeCurve: [[0, 0.45], [0.4, 1.3], [1, 2.3]],
      color: [[0, warm], [0.22, [0.055, 0.042, 0.036]], [1, [0.032, 0.032, 0.035]]],
      alpha: [[0, 0], [0.15, alpha], [0.55, alpha * 0.75], [1, 0]],
      drag: 0.8, rise: 0.75, flow: 0.3, follow: 0.6, rotVel: [-0.3, 0.3], windScale: 1.6,
    },
  });
}

// glowing cinders that lie on the floor and flicker out
// a low, dim haze of heat under a burning patch: it ties the separate tongues into one fire
function heat(ctx, p, c, { duration = 2.4, radius = 0.5, size = [0.9, 1.4] } = {}) {
  ctx.fx.emit({
    layer: 'glow', follow: p.clone().setY(0.15), rate: 6, duration, burst: 2,
    shape: { type: 'disc', radius },
    particle: { life: [0.6, 1.0], size: ctx.fx.s(size), color: mul(c.main, 0.2), alpha: fadeInOut, windable: false },
  });
}
function cinders(ctx, p, c, { burst = 30, radius = 0.9 } = {}) {
  ctx.fx.emit({
    layer: 'fleck', follow: p.clone().setY(0.03), burst,
    shape: { type: 'disc', radius },
    particle: { life: [1.2, 3.2], size: ctx.fx.s([0.015, 0.04]), color: [[0, mul(c.main, 0.5)], [0.5, mul(c.main, 0.3)], [1, mul(c.deep, 0.2)]], alpha: [[0, 0], [0.1, 1], [0.6, 0.8], [1, 0]], flicker: 0.5, windScale: 0.15 },
  });
}
const fire = {
  name: 'Fire',
  click(ctx, p) {
    const { fx } = ctx, c = ctx.pal('fire');
    fx.light({ pos: p, color: c.light, intensity: 55, life: 0.25, fadeOut: 1.6, flicker: 0.3 });
    fx.light({ pos: p, color: c.light, intensity: 14, life: 2.2, fadeOut: 0.8, flicker: 0.45, height: 0.6 });
    decal(fx, 'flash', p, { size: 3.2, life: 0.35, b: mul(c.main, 0.45), c: mul(c.core, 0.8) });
    decal(fx, 'blast', p, { size: 3.6, life: 0.8, a: mul(c.deep, 0.2), b: mul(c.main, 0.24), c: mul(c.core, 0.16) });
    // the blast: a few tall tongues, a fill of small fast licks, then a ground fire that burns down
    flames(ctx, p, { burst: 22, speed: [0.6, 2.2], size: [0.34, 0.68] });
    flames(ctx, p, { burst: 30, radius: 0.5, speed: [1.5, 4], size: [0.24, 0.48], rise: 0.8 });
    flames(ctx, p, { rate: 40, duration: 2.4, radius: 0.55, size: [0.34, 0.66], speed: [0.05, 0.3], rise: 0.9 });
    flames(ctx, p, { rate: 12, duration: 2.4, radius: 0.45, size: [0.8, 1.15], speed: [0.02, 0.15], rise: 0.6, k: 0.4 });
    embers(ctx, p, { burst: 45 });
    embers(ctx, p, { rate: 9, duration: 1.8, speed: [0.3, 1], up: [0.8, 1.6], radius: 0.5 });
    cinders(ctx, p, c, { burst: 24, radius: 0.8 });
    heat(ctx, p, c);
    fx.emit({
      layer: 'spark', follow: p.clone().setY(0.3), burst: 28,
      velocity: { mode: 'radial', speed: [4, 9], up: [1, 4], hemisphere: true },
      particle: { life: [0.25, 0.6], size: fx.s([0.022, 0.04]), color: [[0, c.core], [1, c.main]], alpha: holdOut, gravity: -9, drag: 1.2, collide: true, bounce: 0.35, windable: false },
    });
    // the plume: a thick first roll, then a thinner trail while the ground fire burns
    fx.after(0.06, () => smoke(ctx, p, { burst: 10, radius: 0.5, size: [0.8, 1.3], alpha: 0.3 }));
    smoke(ctx, p, { rate: 9, duration: 2.6, radius: 0.5 });
    decal(fx, 'scorch', p, { size: 2.8, life: 8, a: [0.008, 0.007, 0.006], b: mul(c.main, 0.35) });
    fx.shake(0.22);
    ctx.hit(p, 'fire', 1.8);
  },
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('fire');
    st.n = (st.n || 0) + 1;
    if (!st.lightPos) {
      st.lightPos = b.clone();
      st.light = fx.light({ follow: st.lightPos, color: c.light, intensity: 40, flicker: 0.35, fadeOut: 1.5 });
    }
    st.lightPos.copy(b);
    // everything is emitted along the whole step (a → b), so the line burns as one fire
    const to = a.clone();
    flames(ctx, b, { burst: 10, radius: 0.22, size: [0.2, 0.45], speed: [0.3, 1.2], to });
    flames(ctx, b, { rate: 30, duration: 2.2, radius: 0.24, size: [0.32, 0.6], speed: [0.05, 0.4], rise: 1.1, to });
    flames(ctx, b, { rate: 8, duration: 2.2, radius: 0.2, size: [0.7, 1.0], speed: [0.02, 0.15], rise: 0.6, to, k: 0.4 });
    embers(ctx, b, { burst: 5, rate: 4, duration: 2.2, speed: [0.5, 2], up: [1, 2.5] });
    cinders(ctx, b, c, { burst: 6, radius: 0.4 });
    if (st.n % 2) heat(ctx, b, c, { duration: 2.2, radius: 0.3, size: [0.8, 1.2] });
    smoke(ctx, b, { rate: 4, duration: 2.4, radius: 0.25, to, size: [0.6, 1.0], alpha: 0.22 });
    decal(fx, 'scorch', b.clone().lerp(a, 0.5), { size: 1.7, life: 7, a: [0.008, 0.007, 0.006], b: mul(c.main, 0.35) });
    if (st.n % 4 === 1) fx.light({ pos: b.clone(), color: c.light, intensity: 22, life: 2.2, fadeOut: 1, flicker: 0.4 });
    ctx.hit(b, 'fire', 1.1);
  },
  release(ctx, p, st) {
    if (st.light) ctx.fx.after(1.8, () => st.light.release());
  },
};

// ─── Lightning ──────────────────────────────────────────────────────────────
function crackle(ctx, p, c, { arcs = 5, len = [0.8, 1.6], duration = 0.4 } = {}) {
  const { fx } = ctx, bolt = new Bolt(fx, { core: mul(c.core, 0.8), glow: mul(c.main, 0.8), width: 0.045 });
  let t = 0, next = 0;
  fx.add({
    update(dt) {
      t += dt;
      if (t >= next) {
        next = t + 0.05;
        const lines = [];
        for (let i = 0; i < arcs; i++) {
          const ang = Math.random() * 6.28, l = rnd(len[0], len[1]);
          lines.push({ pts: jagged(p.clone().setY(0.05), V(p.x + Math.cos(ang) * l, 0.05, p.z + Math.sin(ang) * l), { depth: 4, rough: 0.35 }), width: rnd(0.6, 1) });
        }
        bolt.set(lines);
        bolt.u.uI.value = rnd(0.5, 1) * (1 - t / duration);
      }
      if (t < duration) return true;
      bolt.dispose();
      return false;
    },
    dispose: () => bolt.dispose(),
  });
}
function sparks(ctx, p, c, n, speed = [4, 11]) {
  ctx.fx.emit({
    layer: 'spark', follow: p, burst: n,
    velocity: { mode: 'radial', speed, up: [1, 5], hemisphere: true },
    particle: { life: [0.2, 0.6], size: ctx.fx.s([0.02, 0.04]), color: [[0, c.core], [1, c.main]], alpha: holdOut, gravity: -9, drag: 1, collide: true, bounce: 0.45, windable: false },
  });
}
function strike(ctx, p, { scale = 1 } = {}) {
  const { fx } = ctx, c = ctx.pal('lightning');
  const top = V(p.x + rnd(-1.5, 1.5), 12, p.z + rnd(-1.5, 1.5)), bottom = p.clone().setY(0.05);
  const bolt = new Bolt(fx, { core: c.core, glow: c.main, width: 0.13 * scale });
  let t = 0, next = 0;
  const D = 0.32;
  fx.add({
    update(dt) {
      t += dt;
      if (t >= next) {
        next = t + 0.045;
        bolt.set(strikeLines(top, bottom, { branches: 4 }));
        bolt.u.uI.value = (Math.random() < 0.25 ? 0.25 : rnd(0.75, 1)) * (t > D * 0.6 ? 1 - (t - D * 0.6) / (D * 0.4) : 1);
      }
      if (t < D) return true;
      bolt.dispose();
      return false;
    },
    dispose: () => bolt.dispose(),
  });
  fx.light({ pos: p, color: c.light, intensity: 110 * scale, life: 0.1, fadeOut: 0.35, height: 2.5, distance: 14 });
  decal(fx, 'flash', p, { size: 4 * scale, life: 0.3, b: mul(c.main, 0.6), c: c.core });
  decal(fx, 'shock', p, { size: 5 * scale, life: 0.6, b: mul(c.main, 0.45), c: mul(c.core, 0.55) });
  sparks(ctx, p.clone().setY(0.1), c, 60 * scale);
  fx.emit({ layer: 'twinkle', follow: p.clone().setY(0.4), burst: 18, shape: { type: 'sphere', radius: 0.6 }, particle: { life: [0.12, 0.35], size: fx.s([0.08, 0.16]), color: c.core, alpha: holdOut, windable: false } });
  crackle(ctx, p, c);
  decal(fx, 'scorch', p, { size: 1.8 * scale, life: 5, a: [0.01, 0.01, 0.014], b: mul(c.main, 0.22) });
  fx.shake(0.45 * scale);
  ctx.hit(p, 'lightning', 1.6);
}
const lightning = {
  name: 'Lightning',
  click: (ctx, p) => strike(ctx, p),
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('lightning');
    if (!st.bolt) {
      st.pts = [];
      st.cursor = b.clone();
      st.bolt = new Bolt(fx, { core: c.core, glow: mul(c.main, 0.8), width: 0.045 });
      st.light = fx.light({ follow: st.cursor, color: c.light, intensity: 70, flicker: 0.55, height: 0.9 });
      let next = 0;
      st.loop = fx.add({
        update(dt, time) {
          if (st.ended) return false;
          st.pts = st.pts.filter((q) => time - q.t < 0.9);
          if (time < next || st.pts.length < 1) return true;
          next = time + 0.05;
          const path = st.pts.map((q) => q.p);
          const lines = [];
          // the chain: jagged arcs joining the recent stroke points, floating above the floor
          let chain = [];
          for (let i = 0; i < path.length - 1; i++) chain = chain.concat(jagged(path[i], path[i + 1], { depth: 4, rough: 0.55 }).slice(i ? 1 : 0));
          if (chain.length > 1) lines.push({ pts: chain, width: 1 });
          const head = path[path.length - 1];
          // forks down into the ground
          for (let i = 0; i < 2; i++) {
            const at = path[Math.floor(Math.random() * path.length)];
            lines.push({ pts: jagged(at, V(at.x + rnd(-0.8, 0.8), 0.03, at.z + rnd(-0.8, 0.8)), { depth: 3, rough: 0.4 }), width: 0.5 });
          }
          // arc to the dummy when close
          const d = ctx.dummyNear(head, 3.5);
          if (d) {
            lines.push({ pts: jagged(head, d, { depth: 4, rough: 0.3 }), width: 0.9 });
            if (Math.random() < 0.3) ctx.hit(d, 'lightning', 0.6);
          }
          st.bolt.set(lines);
          st.bolt.u.uI.value = Math.random() < 0.2 ? 0.3 : rnd(0.6, 1);
          sparks(ctx, head, c, 3, [2, 5]);
          return true;
        },
        dispose: () => st.bolt.dispose(),
      });
    }
    st.cursor.copy(b);
    st.pts.push({ p: b.clone().setY(0.6 + rnd(-0.15, 0.25)), t: fx.time });
    ctx.hit(b, 'lightning', 0.9);
  },
  release(ctx, p, st) {
    if (!st.bolt) return;
    st.ended = true;
    st.bolt.dispose();
    st.light.release();
    strike(ctx, p, { scale: 0.8 });
  },
};

// ─── Water ──────────────────────────────────────────────────────────────────
function droplets(ctx, p, c, { burst = 0, ring = 0, speed = [1, 4.5], up = [2.5, 6], dir = null } = {}) {
  const { fx } = ctx;
  const particle = { life: [0.6, 1.2], size: fx.s([0.03, 0.065]), color: [[0, mul(c.core, 0.7)], [1, c.main]], alpha: holdOut, gravity: -14, drag: 0.3, collide: true, dieOnFloor: true, windScale: 0.4 };
  if (burst) fx.emit({ layer: 'drop', follow: p.clone().setY(0.1), burst, shape: { type: 'disc', radius: 0.25 }, velocity: dir ? { mode: 'cone', dir, angle: 0.9, speed } : { mode: 'radial', speed, up }, particle });
  if (ring) fx.emit({ layer: 'drop', follow: p.clone().setY(0.05), burst: ring, shape: { type: 'ring', radius: 0.35 }, velocity: { mode: 'radial', flat: true, speed: [1.2, 2.4], up: [3, 4.8] }, particle });
}
// Mist: many faint, slow billows that overlap into one low veil (never a few balls)
function mist(ctx, p, tint, { burst = 0, rate = 0, duration = 0, size = [0.6, 1.1], spread = false, to = null, alpha = 0.14 } = {}) {
  ctx.fx.emit({
    layer: 'smoke', follow: p.clone().setY(0.3), burst: Math.round(burst * 2.2), rate: rate * 2.2, duration,
    shape: to ? { type: 'segment', to, radius: 0.35 } : { type: spread ? 'ring' : 'sphere', radius: spread ? 0.5 : 0.45 },
    velocity: spread ? { mode: 'radial', flat: true, speed: [0.8, 2.2] } : { mode: 'radial', speed: [0.2, 0.6] },
    particle: { life: [1.4, 2.6], size: ctx.fx.s(size), sizeCurve: [[0, 0.5], [1, 1.9]], color: tint, alpha: [[0, 0], [0.25, alpha], [1, 0]], drag: 1.4, rise: 0.12, flow: 0.25, follow: 0.8, rotVel: [-0.3, 0.3], windScale: 0.6 },
  });
}
const water = {
  name: 'Water',
  click(ctx, p) {
    const { fx } = ctx, c = ctx.pal('water');
    droplets(ctx, p, c, { burst: 70, ring: 30 });
    mist(ctx, p, [0.18, 0.32, 0.45], { burst: 10 });
    decal(fx, 'ripple', p, { size: 3.6, life: 1.3, b: mul(c.main, 0.8) });
    decal(fx, 'wet', p, { size: 2.8, life: 4.5, a: [0.0, 0.008, 0.02], b: c.core });
    fx.emit({ layer: 'twinkle', follow: p.clone().setY(0.3), burst: 10, shape: { type: 'sphere', radius: 0.8 }, particle: { life: [0.2, 0.5], size: fx.s([0.06, 0.1]), color: c.core, alpha: holdOut } });
    fx.light({ pos: p, color: c.light, intensity: 22, life: 0.15, fadeOut: 0.8 });
    ctx.hit(p, 'water', 1.6);
  },
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('water');
    const dir = b.clone().sub(a).setY(0);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    if (!st.ribbon) {
      st.ribbon = new GroundRibbon(fx, { core: mul(c.core, 0.6), main: mul(c.main, 0.55), deep: mul(c.deep, 0.5), width: 1.15, life: 1.1 });
      st.cursor = b.clone();
      st.light = fx.light({ follow: st.cursor, color: c.light, intensity: 18, height: 0.8 });
      st.n = 0;
    }
    st.n++;
    st.cursor.copy(b);
    st.ribbon.push(b, dir);
    droplets(ctx, b, c, { burst: 9, speed: [2, 5], dir: dir.clone().add(V(0, 0.9, 0)).normalize() });
    const side = V(-dir.z, 0, dir.x);
    droplets(ctx, b.clone().addScaledVector(side, 0.5), c, { burst: 3, speed: [1, 2.5], dir: side.clone().add(V(0, 1, 0)).normalize() });
    droplets(ctx, b.clone().addScaledVector(side, -0.5), c, { burst: 3, speed: [1, 2.5], dir: side.clone().negate().add(V(0, 1, 0)).normalize() });
    if (st.n % 2) decal(fx, 'ripple', b, { size: 1.8, life: 0.9, b: mul(c.main, 0.5) });
    decal(fx, 'wet', b, { size: 1.6, life: 4, a: [0.0, 0.008, 0.02], b: c.core });
    mist(ctx, b, [0.12, 0.2, 0.28], { burst: 1, to: a.clone(), alpha: 0.1 });
    fx.force({ x: b.x, z: b.z, dx: dir.x, dz: dir.z, r: 1.4, strength: 14, life: 0.4 });
    ctx.hit(b, 'water', 1.1, dir);
  },
  release(ctx, p, st) {
    if (!st.ribbon) return;
    st.ribbon.done = true;
    st.light.release();
  },
};

// ─── Wind ───────────────────────────────────────────────────────────────────
const wind = {
  name: 'Wind',
  click(ctx, p) {
    const { fx } = ctx, c = ctx.pal('wind');
    const orbit = { x: p.x, z: p.z, r0: 0.22, flare: 0.42, speed: 7.5, lift: 2.4 };
    const D = 2.6;
    fx.emit({
      layer: 'streak', follow: p.clone().setY(0.1), rate: 70, duration: D,
      shape: { type: 'ring', radius: 0.35 },
      particle: { life: [0.6, 1.1], size: fx.s([0.06, 0.1]), color: [[0, mul(c.core, 1.1)], [0.5, mul(c.main, 0.9)], [1, mul(c.deep, 0.5)]], alpha: fadeInOut, orbit, windable: false },
    });
    fx.emit({
      layer: 'debris', follow: p.clone().setY(0.05), rate: 34, duration: D,
      shape: { type: 'ring', radius: 0.7 },
      particle: { life: [1, 1.8], size: fx.s([0.03, 0.075]), color: [[0, [0.14, 0.11, 0.08]], [1, [0.08, 0.07, 0.06]]], alpha: holdOut, orbit: { ...orbit, lift: 1.5, speed: 6 }, rotVel: [-14, 14], windable: false },
    });
    fx.emit({
      layer: 'cloud', follow: p.clone().setY(0.1), rate: 12, duration: D,
      shape: { type: 'ring', radius: 0.4 },
      particle: { life: [0.9, 1.4], size: fx.s([0.6, 1]), sizeCurve: [[0, 0.5], [1, 1.5]], color: [0.13, 0.12, 0.1], alpha: [[0, 0], [0.2, 0.28], [1, 0]], orbit: { ...orbit, lift: 0.6, speed: 4 }, windable: false },
    });
    decal(fx, 'swirl', p, { size: 3.2, life: D, b: mul(c.main, 0.4) });
    let t = 0, k = 0;
    fx.add({
      update(dt) {
        t += dt;
        if (t > k * 0.25) {
          k++;
          // the vortex sucks nearby smoke, flames and embers around it
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * 6.28, r = 1.6;
            fx.force({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, dx: -Math.sin(a) - Math.cos(a) * 0.5, dz: Math.cos(a) - Math.sin(a) * 0.5, r: 1.4, strength: 18, life: 0.3 });
          }
          if (k % 2) ctx.hit(p, 'wind', 1.6);
        }
        return t < D;
      },
    });
    fx.light({ pos: p, color: c.light, intensity: 14, life: D, fadeOut: 0.6, height: 1.5 });
  },
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('wind');
    const dir = b.clone().sub(a).setY(0);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    const side = V(-dir.z, 0, dir.x);
    // air: long thin streaks that run ahead of the stroke and curl a little to one side
    for (const k of [-1, 1]) {
      fx.emit({
        layer: 'streak', follow: b.clone().addScaledVector(side, k * 0.35).setY(0.5), burst: 3,
        shape: { type: 'sphere', radius: 0.45 },
        velocity: { mode: 'cone', dir: [dir.x + side.x * k * 0.25, 0.03, dir.z + side.z * k * 0.25], angle: 0.12, speed: [8, 13] },
        particle: { life: [0.4, 0.75], size: fx.s([0.04, 0.07]), color: [[0, mul(c.core, 0.6)], [0.5, mul(c.main, 0.5)], [1, mul(c.main, 0.3)]], alpha: [[0, 0], [0.08, 1], [0.6, 0.85], [1, 0]], drag: 1.8, windable: false },
      });
    }
    // dust kicked up off the floor, rolling with the gust
    fx.emit({
      layer: 'cloud', follow: b.clone().setY(0.2), burst: 2,
      shape: { type: 'disc', radius: 0.4 },
      velocity: { mode: 'cone', dir: [dir.x, 0.15, dir.z], angle: 0.5, speed: [2.5, 4.5] },
      particle: { life: [1, 1.6], size: fx.s([0.6, 1]), sizeCurve: [[0, 0.5], [1, 1.6]], color: [0.13, 0.115, 0.095], alpha: [[0, 0], [0.2, 0.38], [1, 0]], drag: 1.6, rotVel: [-0.6, 0.6] },
    });
    fx.emit({
      layer: 'debris', follow: b.clone().setY(0.1), burst: 6,
      shape: { type: 'disc', radius: 0.5 },
      velocity: { mode: 'cone', dir: [dir.x, 0.35, dir.z], angle: 0.5, speed: [4, 8] },
      particle: { life: [0.8, 1.4], size: fx.s([0.025, 0.06]), color: [0.12, 0.1, 0.08], alpha: holdOut, gravity: -5, drag: 1.2, collide: true, bounce: 0.2, rotVel: [-14, 14] },
    });
    if (!st.light) st.light = fx.light({ follow: (st.cursor = b.clone()), color: c.light, intensity: 12, height: 1, fadeOut: 0.8 });
    st.cursor.copy(b);
    fx.force({ x: b.x, z: b.z, dx: dir.x, dz: dir.z, r: 2.3, strength: 30, life: 0.6 });
    ctx.hit(b, 'wind', 1.4, dir);
  },
  release(ctx, p, st) {
    st.light?.release();
  },
};

// ─── Poison ─────────────────────────────────────────────────────────────────
function pool(ctx, p, c, { size = 2.6, life = 7, bubbles = 6, vapor = 7, duration = 6 } = {}) {
  const { fx } = ctx;
  decal(fx, 'sludge', p, { size, life, a: [0.006, 0.016, 0.004], b: mul(c.main, 0.16), c: mul(c.core, 0.5) });
  fx.emit({
    layer: 'ring', follow: p.clone().setY(0.04), rate: bubbles, duration,
    shape: { type: 'disc', radius: size * 0.3 },
    particle: { life: [0.5, 1.1], size: fx.s([0.06, 0.13]), sizeCurve: [[0, 0.2], [0.85, 1], [1, 1.3]], color: [[0, mul(c.main, 0.3)], [1, mul(c.main, 0.22)]], alpha: [[0, 0], [0.25, 0.6], [0.85, 0.6], [1, 0]], windable: false },
  });
  fx.emit({
    layer: 'cloud', follow: p.clone().setY(0.2), rate: vapor * 0.8, duration,
    shape: { type: 'disc', radius: size * 0.3 },
    particle: { life: [2.4, 3.8], size: fx.s([0.7, 1.3]), sizeCurve: [[0, 0.4], [1, 1.6]], color: [[0, mul(c.main, 0.3)], [1, mul(c.deep, 0.25)]], alpha: [[0, 0], [0.25, 0.55], [1, 0]], rise: 0.3, flow: 0.25, follow: 0.7, rotVel: [-0.3, 0.3], windScale: 1.4 },
  });
  fx.emit({
    layer: 'fleck', follow: p.clone().setY(0.1), rate: vapor * 0.6, duration,
    shape: { type: 'disc', radius: size * 0.3 },
    particle: { life: [1.4, 2.6], size: fx.s([0.02, 0.04]), color: [[0, mul(c.core, 0.6)], [1, mul(c.main, 0.4)]], alpha: fadeInOut, rise: 0.45, flow: 0.3, follow: 0.8, flicker: 0.3 },
  });
}
const poison = {
  name: 'Poison',
  click(ctx, p) {
    const { fx } = ctx, c = ctx.pal('poison');
    pool(ctx, p, c);
    // the burst: a toxic billow that rolls out, glows in its middle and settles
    fx.emit({
      layer: 'cloud', follow: p.clone().setY(0.35), burst: 14,
      shape: { type: 'sphere', radius: 0.5 },
      velocity: { mode: 'radial', speed: [0.5, 1.6], up: [0, 0.4] },
      particle: { life: [2.2, 3.6], size: fx.s([1.0, 1.7]), sizeCurve: [[0, 0.35], [0.3, 1], [1, 1.25]], color: [[0, mul(c.main, 0.4)], [0.4, mul(c.deep, 0.55)], [1, mul(c.deep, 0.25)]], alpha: [[0, 0], [0.1, 0.8], [0.6, 0.55], [1, 0]], drag: 1.6, rise: 0.12, flow: 0.18, follow: 0.6, rotVel: [-0.3, 0.3], windScale: 1.2 },
    });
    fx.emit({
      layer: 'drop', follow: p.clone().setY(0.15), burst: 30,
      velocity: { mode: 'radial', speed: [1, 3.5], up: [2, 4], hemisphere: true },
      particle: { life: [0.5, 1], size: fx.s([0.05, 0.09]), color: [[0, mul(c.main, 0.55)], [1, mul(c.deep, 0.6)]], alpha: holdOut, gravity: -11, collide: true, dieOnFloor: true },
    });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.28, r = rnd(1, 1.7);
      fx.after(0.35 + Math.random() * 0.2, () => decal(fx, 'sludge', V(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r), { size: rnd(0.4, 0.7), life: 6, a: [0.006, 0.016, 0.004], b: mul(c.main, 0.16), c: mul(c.core, 0.5) }));
    }
    fx.light({ pos: p, color: c.light, intensity: 20, life: 6, fadeOut: 1.5, flicker: 0.15, height: 0.6 });
    ctx.hit(p, 'poison', 1.6);
  },
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('poison');
    st.n = (st.n || 0) + 1;
    const q = b.clone().add(V(rnd(-0.15, 0.15), 0, rnd(-0.15, 0.15)));
    pool(ctx, q, c, { size: rnd(1.1, 1.6), life: 6, bubbles: 2, vapor: 3, duration: 5 });
    if (st.n % 3 === 1) fx.light({ pos: q, color: c.light, intensity: 14, life: 5, fadeOut: 1.2, flicker: 0.15, height: 0.5 });
    ctx.hit(b, 'poison', 1.1);
  },
};

// ─── Ice ────────────────────────────────────────────────────────────────────
function shatter(ctx, crystals, c) {
  const { fx } = ctx;
  for (const k of crystals.items) {
    if (k.age < 0) continue;
    fx.emit({
      layer: 'shard', follow: crystals.middle(k), burst: Math.max(3, Math.round(k.h * 6)),
      shape: { type: 'sphere', radius: k.h * 0.3 },
      velocity: { mode: 'radial', speed: [1.5, 4], up: [1, 3] },
      particle: { life: [0.7, 1.4], size: fx.s([0.05, 0.12]), color: [[0, mul(c.core, 0.22)], [0.5, mul(c.main, 0.2)], [1, mul(c.deep, 0.3)]], alpha: holdOut, gravity: -11, collide: true, bounce: 0.25, friction: 0.5, rotVel: [-10, 10] },
    });
  }
  fx.emit({ layer: 'twinkle', follow: crystals.items[0]?.p.clone().setY(0.4) || V(0, 0.4, 0), burst: 14, shape: { type: 'sphere', radius: 1 }, particle: { life: [0.2, 0.6], size: fx.s([0.06, 0.12]), color: c.core, alpha: holdOut } });
  crystals.dispose();
}
function frostMist(ctx, p, { burst = 16, spread = true } = {}) {
  mist(ctx, p, [0.3, 0.42, 0.52], { burst, spread, size: [0.7, 1.3] });
}
const ice = {
  name: 'Ice',
  click(ctx, p) {
    const { fx } = ctx, c = ctx.pal('ice');
    const cr = new Crystals(fx, { core: mul(c.core, 0.55), main: mul(c.main, 0.45), deep: mul(c.deep, 0.35), max: 24 });
    fx.add(cr);
    for (let i = 0; i < 3; i++) cr.grow(V(p.x + rnd(-0.15, 0.15), 0, p.z + rnd(-0.15, 0.15)), { h: rnd(1.2, 1.7), r: rnd(0.14, 0.2), lean: 0.25 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28 + rnd(-0.2, 0.2), r = rnd(0.6, 1.4);
      cr.grow(V(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r), { h: rnd(0.45, 1.1) * (1.6 - r * 0.5), r: rnd(0.08, 0.15), lean: 0.55, tilt: [Math.cos(a), Math.sin(a)], delay: r * 0.07 });
    }
    decal(fx, 'frost', p, { size: 4, life: 5, a: mul(c.main, 0.1), b: mul(c.core, 0.15) });
    frostMist(ctx, p);
    fx.emit({ layer: 'twinkle', follow: p.clone().setY(0.5), burst: 30, shape: { type: 'sphere', radius: 1.3 }, particle: { life: [0.3, 1.2], size: fx.s([0.05, 0.12]), color: c.core, alpha: fadeInOut, flow: 0.2, follow: 0.5, rise: 0.15 } });
    fx.emit({
      layer: 'shard', follow: p.clone().setY(0.2), burst: 22,
      velocity: { mode: 'radial', speed: [3, 7], up: [2, 4], hemisphere: true },
      particle: { life: [0.8, 1.5], size: fx.s([0.05, 0.12]), color: [[0, mul(c.core, 0.22)], [0.5, mul(c.main, 0.2)], [1, mul(c.deep, 0.3)]], alpha: holdOut, gravity: -11, collide: true, bounce: 0.3, friction: 0.5, rotVel: [-10, 10] },
    });
    fx.light({ pos: p, color: c.light, intensity: 55, life: 0.2, fadeOut: 1.4 });
    fx.light({ pos: p, color: c.light, intensity: 12, life: 1.6, fadeOut: 0.5, height: 0.6 });
    fx.after(1.8, () => {
      shatter(ctx, cr, c);
      frostMist(ctx, p, { burst: 6 });
    });
    fx.shake(0.22);
    ctx.hit(p, 'ice', 1.8);
  },
  drag(ctx, a, b, st) {
    const { fx } = ctx, c = ctx.pal('ice');
    const dir = b.clone().sub(a).setY(0);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    if (!st.cr) {
      st.cr = new Crystals(fx, { core: mul(c.core, 0.55), main: mul(c.main, 0.45), deep: mul(c.deep, 0.35), max: 64 });
      fx.add(st.cr);
      st.light = fx.light({ follow: (st.cursor = b.clone()), color: c.light, intensity: 18, height: 0.6 });
    }
    st.cursor.copy(b);
    const side = V(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) cr(st, b.clone().addScaledVector(side, s * rnd(0.12, 0.3)), side.clone().multiplyScalar(s * 0.5).addScaledVector(dir, 1).normalize());
    decal(fx, 'frost', b, { size: 1.8, life: 5, a: mul(c.main, 0.1), b: mul(c.core, 0.15) });
    if (Math.random() < 0.5) frostMist(ctx, b, { burst: 2, spread: false });
    fx.emit({ layer: 'twinkle', follow: b.clone().setY(0.4), burst: 4, shape: { type: 'sphere', radius: 0.5 }, particle: { life: [0.2, 0.7], size: fx.s([0.05, 0.1]), color: c.core, alpha: fadeInOut } });
    ctx.hit(b, 'ice', 1.0);
    function cr(st, at, lean) {
      st.cr.grow(at, { h: rnd(0.5, 1.05), r: rnd(0.09, 0.15), lean: 0.4, tilt: [lean.x, lean.z] });
    }
  },
  release(ctx, p, st) {
    if (!st.cr) return;
    const c = ctx.pal('ice');
    st.light.release();
    ctx.fx.after(1.4, () => shatter(ctx, st.cr, c));
  },
};

export const ELEMENTS = { fire, lightning, water, wind, poison, ice };
