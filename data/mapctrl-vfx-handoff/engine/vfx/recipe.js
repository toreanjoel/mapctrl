import * as THREE from 'three';
import { circleFx } from './circles.js';
import { pillar, domeFx } from './pillar.js';
import { groundLight, groundShadow, scorch, inkSplat } from './ground.js';
import { cutLines, line } from './lines.js';
import { ringFx, fade } from './effects/common.js';
import { CEL_ELEMENTS, star, boltBurst, crystalCluster, column, flameP, burstP, smokeP, emberP } from './effects/elements.js';
import { playAround } from './effects/around.js';
import { jaggedPath } from './meshes.js';
import { lin } from './palette.js';
import { bodyAura, spiral } from './body.js';
import { beam } from './beam.js';
import { zoneFx, chain } from './effects/extra.js';
import { STYLES, ELEMENT_STYLE } from './effects/ult.js';
import { FX_SCALE } from './style.js';

// Recipes: an effect described as data, so you can write one, paste it and watch it. A recipe
// is a list of steps; each step says WHEN (at, seconds) and WHAT (do, a verb) with options.
// Positions are in the effect's own frame: [forward, up, right] metres from the origin, where
// forward is the direction the effect was cast. Colours come from the element palette
// ({ el: 'fire' }) or inline hex ({ core, main, deep }). Everything a verb can do comes from
// the building blocks, so a recipe always keeps the house style.
//
//   playRecipe(vfx, RECIPES.frostSpear, { p, dir, pals, fb, target })
//
// Verbs: circle, ring, pillar, foot (foot wave), dome, light, shadow, scorch, splat, cut, line,
//        star, burst (emit), flame, smoke, embers, bolt, crystals, column, slam, hit, around,
//        flash, zoom, shake, hitstop, slow, pulse, distort, number, tag, status, sound (hook),
//        hug (a body aura on the target: fire / energy / dark), spiral (motes climbing the body),
//        beam (from → to in the frame), zone (telegraph: disc, cone, strip, rect, ring), chain
//        (lightning through points), ult (an element's whole ult release along the frame)
// Repeat a step with `count` and `every`, randomise any number with [min, max], and nest a
// recipe with { do: 'recipe', name }.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (v) => (Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v);
const lightRGB = (c) => { const m = Math.max(...c) || 1; return c.map((v) => v / m); };

function framePoint(ctx, off = [0, 0, 0]) {
  const [f, u, r] = off.map(rnd);
  const D = ctx.dir, Rt = V(D.z, 0, -D.x);
  return ctx.p.clone().addScaledVector(D, f).addScaledVector(Rt, r).add(V(0, u, 0));
}
function palFor(ctx, s) {
  if (s.pal) return typeof s.pal === 'string' ? ctx.pals(s.pal) : s.pal;
  if (s.el) return ctx.pals(s.el);
  if (s.core) return { core: lin(s.core), main: lin(s.main), deep: lin(s.deep), hex: { core: s.core, main: s.main, deep: s.deep } };
  return ctx.pal;
}
const num = (s, k, d) => (s[k] === undefined ? d : rnd(s[k]));
// velocity dir may be 'forward' | 'back' | 'up' | [x, y, z] in the effect's frame
function vel(s, c) {
  const v = s.velocity;
  if (!v || !v.dir) return v;
  const D = c.dir, R = V(D.z, 0, -D.x);
  const d = v.dir === 'forward' ? D.clone() : v.dir === 'back' ? D.clone().negate() : v.dir === 'up' ? V(0, 1, 0)
    : D.clone().multiplyScalar(v.dir[0]).add(V(0, v.dir[1], 0)).addScaledVector(R, v.dir[2]);
  return { ...v, dir: d.normalize() };
}
const host = (vfx, pal) => ({ vfx, pal, tipObj: null });

export const VERBS = {
  circle: (v, s, c) => circleFx(v, palFor(c, s), framePoint(c, s.at_).setY(0), { preset: s.preset ?? 'shock', layers: s.layers, radius: s.radius ?? [0.5, 2], dur: num(s, 'dur', 0.5), draw: num(s, 'draw', 0.06), out: num(s, 'out', 0.25), intensity: num(s, 'intensity', 1), y: num(s, 'y', 0.014) }),
  ring: (v, s, c) => ringFx(v, palFor(c, s), framePoint(c, s.at_).setY(0), { r0: num(s, 'r0', 0.3), r1: num(s, 'r1', 2.4), w0: num(s, 'w0', 0.08), w1: num(s, 'w1', 0.01), duration: num(s, 'dur', 0.4), dashes: s.dashes ?? 0 }),
  pillar: (v, s, c) => pillar(v, palFor(c, s), framePoint(c, s.at_).setY(0), { radius: s.radius ?? [0.35, 0.75], height: s.height ?? [0.3, 4], grow: num(s, 'grow', 0.12), dur: num(s, 'dur', 0.75), out: num(s, 'out', 0.3), streaks: s.streaks ?? 18, speed: num(s, 'speed', 2.4), len: num(s, 'len', 0.4), taper: num(s, 'taper', 1.3), intensity: num(s, 'intensity', 1), dark: !!s.dark, body: num(s, 'body', 1) }),
  foot: (v, s, c) => pillar(v, palFor(c, s), framePoint(c, s.at_).setY(0), { radius: s.radius ?? [0.5, 3], height: s.height ?? [0.7, 0.15], grow: num(s, 'grow', 0.4), dur: num(s, 'dur', 0.45), out: num(s, 'out', 0.2), streaks: s.streaks ?? 36, speed: num(s, 'speed', 1.5), len: 0.6, taper: 0.8, dark: !!s.dark }),
  dome: (v, s, c) => { const d = domeFx(v, palFor(c, s), c.target?.obj ?? c.anchor, { radius: num(s, 'radius', 1), intensity: num(s, 'intensity', 0.4) }); v.after(num(s, 'dur', 1), () => d.release()); return d; },
  light: (v, s, c) => groundLight(v, palFor(c, s).main, framePoint(c, s.at_).setY(0), { radius: num(s, 'radius', 2), intensity: num(s, 'intensity', 0.6), dur: num(s, 'dur', 0.6), flicker: num(s, 'flicker', 0) }),
  shadow: (v, s, c) => groundShadow(v, framePoint(c, s.at_).setY(0), { radius: num(s, 'radius', 1), intensity: num(s, 'intensity', 0.3), dur: num(s, 'dur', 0.6) }),
  scorch: (v, s, c) => scorch(v, s.color ? lin(s.color) : palFor(c, s).deep.map((x) => x * 0.4), framePoint(c, s.at_).setY(0), { radius: num(s, 'radius', 1.2), intensity: num(s, 'intensity', 0.4), dur: num(s, 'dur', 3) }),
  splat: (v, s, c) => inkSplat(v, s.color ? lin(s.color) : [0.43, 0.06, 0.12], framePoint(c, s.at_).setY(0), c.dir, { radius: num(s, 'radius', 1.4), intensity: num(s, 'intensity', 0.9), dur: num(s, 'dur', 5) }),
  cut: (v, s, c) => cutLines(v, framePoint(c, s.at_ ?? [0, 0.7, 0]), c.dir, { color: palFor(c, s).core, len: num(s, 'len', 3), width: num(s, 'width', 0.05), n: s.n ?? 2 }),
  line: (v, s, c) => line(v, framePoint(c, s.from ?? [0, 0.7, 0]), framePoint(c, s.to ?? [3, 0.7, 0]), { color: s.white ? [1, 1, 1] : palFor(c, s).main, width: num(s, 'width', 0.1), grow: num(s, 'grow', 0.05), hold: num(s, 'hold', 0.05), fade: num(s, 'fade', 0.15) }),
  star: (v, s, c) => star(v, framePoint(c, s.at_ ?? [0, 0.8, 0]), palFor(c, s).core, num(s, 'size', 1), num(s, 'life', 0.1)),
  burst: (v, s, c) => v.emit({ layer: s.layer ?? 'shard', follow: framePoint(c, s.at_ ?? [0, 0.6, 0]), burst: s.n ?? 10, rate: s.rate ?? 0, duration: s.rate ? num(s, 'dur', 0.3) : 0, shape: s.shape, velocity: vel(s, c) ?? { mode: 'radial', speed: s.speed ?? [3, 6] }, orbit: s.orbit, particle: { life: s.life ?? [0.3, 0.5], size: s.size ?? [0.05, 0.1], sizeVar: s.sizeVar, color: [[0, palFor(c, s).core], [0.4, palFor(c, s).main], [1, palFor(c, s).deep]], gravity: s.gravity, drag: s.drag ?? 3, rotVel: s.rotVel, alpha: fade, ...(s.particle ?? {}) } }),
  flame: (v, s, c) => v.emit({ layer: 'flame', follow: framePoint(c, s.at_ ?? [0, 0, 0]), burst: s.n ?? 6, shape: s.shape ?? { type: 'disc', radius: 0.5 }, velocity: s.velocity ?? { mode: 'none' }, particle: flameP(palFor(c, s), { life: s.life ?? [0.5, 0.9], size: s.size ?? [0.5, 0.8], rise: num(s, 'rise', 0.2), drag: 5 }) }),
  fireball: (v, s, c) => v.emit({ layer: 'burst', follow: framePoint(c, s.at_ ?? [0, 0, 0]), burst: 1, particle: burstP(palFor(c, s), num(s, 'size', 1.5), num(s, 'life', 0.8)) }),
  smoke: (v, s, c) => v.emit({ layer: 'puff', follow: framePoint(c, s.at_ ?? [0, 0.6, 0]), burst: s.n ?? 4, shape: s.shape ?? { type: 'sphere', radius: 0.3 }, velocity: s.velocity ?? { mode: 'radial', speed: [0.2, 0.5], up: [0.3, 0.7] }, particle: smokeP(s.color ? lin(s.color) : [0.07, 0.055, 0.05], { emit: palFor(c, s).main.map((x) => x * 0.5), size: s.size ?? [0.5, 0.8], life: s.life ?? [1, 1.5] }) }),
  embers: (v, s, c) => v.emit({ layer: 'ember', follow: framePoint(c, s.at_ ?? [0, 0.4, 0]), burst: s.n ?? 10, shape: s.shape ?? { type: 'disc', radius: 0.8 }, velocity: { mode: 'radial', speed: [0.3, 1.2], up: [0.5, 1.5] }, particle: emberP(palFor(c, s)) }),
  bolt: (v, s, c) => { const a = framePoint(c, s.from ?? [0, 7, 0]), b = framePoint(c, s.to ?? [0, 0, 0]); boltBurst(v, palFor(c, s), () => [{ pts: jaggedPath(a, b, { depth: 5, rough: num(s, 'rough', 0.2) }), width: num(s, 'width', 0.1) }, ...Array.from({ length: s.forks ?? 3 }, () => ({ pts: jaggedPath(b.clone(), b.clone().add(V(Math.random() - 0.5, 0.05, Math.random() - 0.5).multiplyScalar(num(s, 'spread', 2.4))), { depth: 3, rough: 0.4 }), width: 0.04 }))], { dur: num(s, 'dur', 0.3) }); },
  crystals: (v, s, c) => { const p = framePoint(c, s.at_).setY(0), n = s.n ?? 8, items = [{ p: p.clone(), h: num(s, 'h', 1.2), r: 0.16, tilt: [0, 0], lean: 0, delay: 0 }]; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, r = rnd(s.radius ?? [0.5, 1.2]); items.push({ p: p.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), h: rnd(s.h2 ?? [0.4, 0.9]), r: 0.1, tilt: [Math.cos(a), Math.sin(a)], lean: 0.55, delay: r * 0.06 }); } crystalCluster(v, palFor(c, s), items, { hold: num(s, 'hold', 0.9) }); },
  column: (v, s, c) => column(v, palFor(c, s), framePoint(c, s.at_).setY(0), { r0: num(s, 'r0', 0.5), r1: num(s, 'r1', 0.3), h: num(s, 'h', 1.6), tongues: s.tongues ?? 7, speed: num(s, 'speed', 2.4), dur: num(s, 'dur', 0.7), fresnel: s.fresnel ?? 0, spin: num(s, 'spin', 0) }),
  slam: (v, s, c) => CEL_ELEMENTS[s.el ?? c.element]?.slam(v, palFor(c, s), framePoint(c, s.at_).setY(0)),
  hit: (v, s, c) => { const E = CEL_ELEMENTS[s.el ?? c.element]; if (!E) return; const p = framePoint(c, s.at_ ?? [0, 0.7, 0]); const d = c.dir.clone().negate(); const t = V(d.z, 0, -d.x); E.hit(host(v, palFor(c, s)), { center: p.clone().addScaledVector(c.dir, 0.35), radius: 0.35, contact: p, d, dir: 1, tangent: t, swingDir: c.dir.clone(), strength: num(s, 'strength', 1) }); },
  around: (v, s, c) => c.target && playAround(v, s.name ?? 'heal', { target: c.target, fb: c.fb, pal: s.el ? palFor(c, s) : undefined }),
  flash: (v, s, c) => v.screenFlash(lightRGB(palFor(c, s).core), num(s, 'intensity', 0.3), num(s, 'dur', 0.06)),
  zoom: (v, s) => v.zoomPunch(num(s, 'amount', 0.07), { inT: num(s, 'inT', 0.035), hold: num(s, 'hold', 0.05), outT: num(s, 'outT', 0.3) }),
  shake: (v, s) => v.shake(num(s, 'amount', 0.3)),
  hitstop: (v, s) => v.hitstop(num(s, 'dur', 0.06)),
  slow: (v, s) => v.slowMo(num(s, 'scale', 0.3), num(s, 'dur', 0.4)),
  pulse: (v, s, c) => v.timePulse(framePoint(c, s.at_ ?? [0, 1, 0]), { radius: num(s, 'radius', 7), strength: num(s, 'strength', 0.06), dur: num(s, 'dur', 0.7), desat: num(s, 'desat', 0.8) }),
  distort: (v, s, c) => v.distort(framePoint(c, s.at_ ?? [0, 0.4, 0]), { radius: num(s, 'radius', 2.5), strength: num(s, 'strength', 0.05), dur: num(s, 'dur', 0.35), well: !!s.well }),
  pointlight: (v, s, c) => v.flash({ pos: framePoint(c, s.at_), color: lightRGB(palFor(c, s).main), intensity: num(s, 'intensity', 10), dur: num(s, 'dur', 0.5), radius: num(s, 'radius', 6), flicker: num(s, 'flicker', 0) }),
  number: (v, s, c) => c.fb?.number(framePoint(c, s.at_ ?? [0, 1.3, 0]), num(s, 'value', 30), { crit: !!s.crit, tick: s.tick, heal: !!s.heal }),
  tag: (v, s, c) => c.fb?.tag(framePoint(c, s.at_ ?? [0, 0.3, 0]), s.text ?? 'Hit!', s.color ? { color: s.color } : {}),
  status: (v, s, c) => c.target && c.fb?.status.apply(c.target, s.name ?? 'burn', { dur: num(s, 'dur', 3), dps: num(s, 'dps', 5), stacks: s.stacks ?? 1 }),
  grade: (v, s) => v.grade(s.preset ?? { sat: num(s, 'sat', 0.3), con: num(s, 'con', 1), bri: num(s, 'bri', 0), tint: s.tint ?? [1, 1, 1], vig: num(s, 'vig', 0.3), keep: num(s, 'keep', 1), fade: num(s, 'fade', 0), fadeColor: s.fadeColor ?? [0, 0, 0], attack: num(s, 'attack', 0.1), hold: num(s, 'hold', 0.4), release: num(s, 'release', 0.5) }),
  // body-hugging aura on the target (or anchor): rage, burning, power states
  hug: (v, s, c) => { const o = c.target?.obj ?? c.anchor; if (!o) return null; const h = bodyAura(v, palFor(c, s), o, { radius: c.target?.radius ?? 0.4, height: c.target?.height ?? 1.7, mode: s.mode ?? 'fire', intensity: num(s, 'intensity', 1), width: s.width, reach: num(s, 'reach', 0.4), cover: num(s, 'cover', 1), dur: num(s, 'dur', 1.5), shell: !!s.shell, bands: s.bands ?? 0 }); return h; },
  spiral: (v, s, c) => { const o = c.target?.obj ?? c.anchor; if (!o) return null; return spiral(v, palFor(c, s), o, { radius: num(s, 'radius', 0.6), height: num(s, 'height', 1.8), arms: s.arms ?? 2, turns: num(s, 'turns', 1.1), rise: num(s, 'rise', 1.8), rate: num(s, 'rate', 26), layer: s.layer ?? 'mote', dur: num(s, 'dur', 0.8) }); },
  beam: (v, s, c) => beam(v, palFor(c, s), framePoint(c, s.from ?? [0, 1, 0]), framePoint(c, s.to ?? [6, 1, 0]), { element: s.el ?? c.element, width: num(s, 'width', 0.26), hold: num(s, 'hold', 0.6), grow: num(s, 'grow', 0.09) }),
  zone: (v, s, c) => { const z = zoneFx(v, palFor(c, s), framePoint(c, s.at_).setY(0), { shape: s.shape ?? 'disc', radius: num(s, 'radius', 2), dir: c.dir, angle: num(s, 'angle', 1.2), length: num(s, 'length', 4), width: num(s, 'width', 1.5), inner: num(s, 'inner', 0.6), draw: num(s, 'draw', 0.6), hold: num(s, 'hold', 0.3), fill: num(s, 'fill', 0.35) }); return z; },
  chain: (v, s, c) => chain(v, palFor(c, s), (s.points ?? [[0, 0.8, 0], [3, 0.8, 1], [6, 0.8, -1]]).map((q) => framePoint(c, q)), { dur: num(s, 'dur', 0.35), width: num(s, 'width', 0.06) }),
  ult: (v, s, c) => { const el = s.el ?? c.element, U = STYLES[s.style] ?? STYLES[ELEMENT_STYLE[el]] ?? STYLES.rift, o = c.p.clone().setY(0), D = c.dir.clone(), S = V(-D.z, 0, D.x), length = num(s, 'length', 5);
    const u = { vfx: v, pal: palFor(c, s), pals: c.pals, el, els: [el], lv: s.level ?? 3, K: 1.15 * FX_SCALE.value, F: FX_SCALE.value, o, D, S, length, anchor: c.anchor, move: c.move, radius: 0.35, height: 1.7,
      at: (k, side = 0) => o.clone().addScaledVector(D, length * k).addScaledVector(S, side), hit: (p, last) => c.onHit?.(p, el, last) };
    U.release(u); },
  sound: (v, s, c) => c.sound?.(s.name, s),
  recipe: (v, s, c) => playRecipe(v, RECIPES[s.name], { ...c, p: framePoint(c, s.at_) }),
};

/**
 * Play a recipe. ctx: { p (origin), dir (Vector3), pals(el) → palette, element, fb, target, anchor, sound }
 * Returns a handle with stop() (cancels steps not yet played).
 */
export function playRecipe(vfx, recipe, ctx) {
  if (!recipe) return null;
  const c = { element: 'energy', dir: V(0, 0, 1), ...ctx };
  c.dir = c.dir.clone().setY(0).normalize();
  if (c.dir.lengthSq() < 1e-6) c.dir.set(0, 0, 1);
  c.pal = c.pal ?? c.pals(recipe.element ?? c.element);
  c.element = recipe.element ?? c.element;
  const timers = [];
  let stopped = false;
  for (const step of recipe.steps ?? []) {
    const n = step.count ?? 1, every = step.every ?? 0;
    for (let i = 0; i < n; i++) {
      const t = rnd(step.at ?? 0) + i * every;
      const run = () => { if (stopped) return; const fn = VERBS[step.do]; if (!fn) console.warn('recipe: unknown verb', step.do); else fn(vfx, step, c); };
      t <= 0 ? run() : timers.push(vfx.after(t, run));
    }
  }
  return { stop: () => (stopped = true) };
}

/** Registry of named recipes (JSON-able). Export with JSON.stringify(RECIPES). */
export const RECIPES = {
  // the fire slam, written as data: the same beats as the coded one
  fireSlamData: { element: 'fire', steps: [
    { do: 'star', at: 0, at_: [0, 0.3, 0], size: 1.5 },
    { do: 'light', at: 0, radius: 3.2, intensity: 0.85, dur: 1.2, flicker: 0.5 },
    { do: 'shadow', at: 0, radius: 1.9, intensity: 0.35, dur: 1.4 },
    { do: 'pointlight', at: 0, intensity: 16, dur: 0.9, flicker: 0.5 },
    { do: 'scorch', at: 0, color: '#0d0905', radius: 1.5, intensity: 0.45, dur: 3.5 },
    { do: 'ring', at: 0, r0: 0.2, r1: 2.2, w0: 0.08, w1: 0.02, dur: 0.35 },
    { do: 'fireball', at: 0, size: 2, life: 0.9 },
    { do: 'fireball', at: 0.03, count: 4, every: 0.025, at_: [[-1, 1], 0, [-1, 1]], size: [0.9, 1.2], life: 0.7 },
    { do: 'flame', at: 0, n: 8, shape: { type: 'ring', radius: 1.1 }, life: [0.7, 1.2], size: [0.55, 0.95] },
    { do: 'burst', at: 0, layer: 'streak', n: 14, at_: [0, 0.3, 0], shape: { type: 'ring', radius: 0.3 }, velocity: { mode: 'radial', flat: true, speed: [5, 9], up: [1, 3] }, life: [0.25, 0.45], size: [0.04, 0.06], gravity: -8 },
    { do: 'embers', at: 0, n: 14 },
    { do: 'smoke', at: 0.35, n: 4, at_: [0, 1, 0], shape: { type: 'ring', radius: 0.6 } },
    { do: 'distort', at: 0, radius: 3, strength: 0.045, dur: 0.4 },
    { do: 'zoom', at: 0, amount: 0.06 },
  ] },
  // a frost spear thrust for an enemy with no sword
  frostSpear: { element: 'ice', steps: [
    { do: 'circle', at: 0, preset: 'charge', radius: [1.6, 0.6], dur: 0.3, draw: 0.08, out: 0.1 },
    { do: 'line', at: 0.3, from: [0, 0.8, 0], to: [4, 0.8, 0], width: 0.22, grow: 0.05 },
    { do: 'line', at: 0.3, from: [0, 0.8, 0], to: [4, 0.8, 0], white: true, width: 0.06, grow: 0.04 },
    { do: 'burst', at: 0.33, layer: 'shard', n: 16, at_: [4, 0.8, 0], velocity: { mode: 'cone', dir: 'forward', angle: 0.5, speed: [5, 10] }, life: [0.25, 0.45], size: [0.06, 0.12], sizeVar: 0.6, gravity: -8 },
    { do: 'crystals', at: 0.34, at_: [4, 0, 0], n: 6, radius: [0.3, 0.9], h: 0.9, hold: 0.7 },
    { do: 'smoke', at: 0.36, at_: [4, 0.2, 0], n: 5, color: '#9fe3ff', size: [0.4, 0.6], life: [0.8, 1.2] },
    { do: 'circle', at: 0.33, at_: [4, 0, 0], preset: 'shock', radius: [0.3, 1.6], dur: 0.35 },
    { do: 'cut', at: 0.33, at_: [4, 0.8, 0], len: 2.5, n: 2 },
    { do: 'flash', at: 0.33, intensity: 0.18, dur: 0.05 },
    { do: 'hitstop', at: 0.33, dur: 0.05 },
    { do: 'number', at: 0.34, at_: [4, 1.4, 0], value: [28, 40] },
    { do: 'status', at: 0.34, name: 'chill', dur: 3 },
  ] },
  // a dark nova: implode, then burst outward with orbiting motes left behind
  darkNova: { element: 'dark', steps: [
    { do: 'distort', at: 0, radius: 3, strength: 0.08, dur: 0.18, well: true },
    { do: 'ring', at: 0, r0: 3, r1: 0.3, w0: 0.02, w1: 0.1, dur: 0.16 },
    { do: 'shadow', at: 0, radius: 2.5, intensity: 0.5, dur: 0.8 },
    { do: 'grade', at: 0, preset: 'void' },
    { do: 'slow', at: 0.16, scale: 0.3, dur: 0.3 },
    { do: 'pulse', at: 0.16, radius: 8, strength: 0.07, dur: 0.7 },
    { do: 'zoom', at: 0.16, amount: 0.08, hold: 0.08, outT: 0.4 },
    { do: 'pillar', at: 0.16, radius: [0.5, 1.0], height: [0.3, 4], dark: true, streaks: 20, speed: 2.5, dur: 0.8 },
    { do: 'foot', at: 0.16, radius: [0.6, 4], dark: true },
    { do: 'circle', at: 0.16, preset: 'crit', radius: [1, 4], dur: 0.6 },
    { do: 'fireball', at: 0.16, size: 2.2, life: 0.9, el: 'dark' },
    { do: 'burst', at: 0.18, layer: 'shard', n: 24, at_: [0, 0.5, 0], shape: { type: 'ring', radius: 0.5 }, velocity: { mode: 'radial', flat: true, speed: [6, 11], up: [0.5, 2] }, life: [0.3, 0.5], size: [0.06, 0.12], sizeVar: 0.7, gravity: -9 },
    { do: 'burst', at: 0.3, layer: 'mote', n: 12, at_: [0, 0.9, 0], orbit: { radius: 1.4, speed: 0.5, bob: 0.3, spread: 0.5 }, life: [1.5, 2.5], size: [0.06, 0.12], sizeVar: 0.8, rotVel: [-4, 4] },
    { do: 'splat', at: 0.2, color: '#120822', radius: 2.4, dur: 4 },
    { do: 'pointlight', at: 0.16, intensity: 12, dur: 0.6, radius: 7 },
  ] },
  // a storm caster with no weapon: a telegraph strip, a lance beam, then a chain through the line
  stormLance: { element: 'lightning', steps: [
    { do: 'zone', at: 0, shape: 'strip', length: 7, width: 1.2, draw: 0.45, hold: 0.15, fill: 0.4 },
    { do: 'hug', at: 0, mode: 'energy', dur: 0.9, intensity: 0.8, width: 0.18, reach: 0.4 },
    { do: 'beam', at: 0.6, from: [0.4, 1.1, 0], to: [7, 0.9, 0], width: 0.3, hold: 0.45 },
    { do: 'grade', at: 0.6, preset: 'shock' },
    { do: 'chain', at: 0.7, points: [[1.5, 0.6, 0.5], [3.5, 0.6, -0.6], [5.5, 0.6, 0.4], [7, 0.6, 0]], dur: 0.4 },
    { do: 'slam', at: 1.05, at_: [7, 0, 0] },
    { do: 'shake', at: 0.6, amount: 0.25 },
  ] },
  // a whole element ult written as one step: any caster, any element ({ el: 'ice' } to change it)
  infernoUlt: { element: 'fire', steps: [
    { do: 'circle', at: 0, preset: 'charge', radius: [2.4, 0.8], dur: 0.4, draw: 0.1, out: 0.1 },
    { do: 'hug', at: 0, mode: 'fire', dur: 0.6, width: 0.3, reach: 0.5 },
    { do: 'grade', at: 0, preset: 'ult' },
    { do: 'slow', at: 0.4, scale: 0.3, dur: 0.45 },
    { do: 'pulse', at: 0.4, radius: 8, strength: 0.06, dur: 0.7 },
    { do: 'zoom', at: 0.4, amount: 0.1, hold: 0.1, outT: 0.45 },
    { do: 'ult', at: 0.4, length: 5.5, level: 3 },
  ] },
};
