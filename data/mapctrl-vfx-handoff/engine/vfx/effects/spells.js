import * as THREE from 'three';
import { CEL_ELEMENTS, star, flatArc, boltBurst, crystalCluster, dropParticle, column, flameP, smokeP, emberP, darkFlameP, wispP } from './elements.js';
import { groundLight, scorch, inkSplat } from '../ground.js';
import { Ribbon, jaggedPath, CelBolt } from '../meshes.js';
import { fade, ringFx, dust } from './common.js';

// Element spells cast on the ground, in the cel style: a click casts the element's
// slam at a point, a drag casts a stroke along the path. Same shapes, palettes and
// rules as the sword.
//
// ctx = { vfx, pal(el), light({ pos|follow, color, intensity, life, ... }), hit(p, el, r, dir), dummyNear(p, r) }

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lightOf = (pal) => {
  const m = Math.max(...pal.main) || 1;
  return pal.main.map((v) => v / m);
};

function click(el) {
  return (ctx, p) => {
    const pal = ctx.pal(el);
    ctx.vfx.shake?.(0.25);
    ctx.light({ pos: p, color: lightOf(pal), intensity: el === 'lightning' ? 120 : 60, life: 0.15, fadeOut: el === 'fire' ? 1.4 : 0.8, flicker: el === 'fire' || el === 'lightning' ? 0.35 : 0 });
    ctx.vfx.distort?.(p.clone().setY(0.3), { radius: 3, strength: 0.045, dur: 0.4 });
    CEL_ELEMENTS[el].slam(ctx.vfx, pal, p.clone().setY(0));
    ctx.hit(p, el, 1.8);
  };
}

function strokeLight(ctx, pal, b, st, intensity = 35) {
  if (!st.lightPos) {
    st.lightPos = b.clone();
    st.light = ctx.light({ follow: st.lightPos, color: lightOf(pal), intensity, flicker: 0.3, fadeOut: 0.8 });
  }
  st.lightPos.copy(b);
}
const releaseLight = (ctx, p, st, delay = 0.4) => st.light && ctx.vfx.after(delay, () => st.light.release());

const fire = {
  click: click('fire'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('fire');
    strokeLight(ctx, pal, b, st);
    const seg = { type: 'segment', to: a.clone(), radius: 0.18 };
    // a wall of simulated flames standing on the path: overlapping looping fire sprites
    // that burn for a moment then erode away in the order they were laid; light and a
    // faint scorch on the floor under them; soot rising, lit from below
    const len = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5).setY(0);
    vfx.emit({
      layer: 'flame', follow: b.clone().setY(0), burst: Math.max(2, Math.round(len * 7)), shape: seg,
      velocity: { mode: 'none' },
      particle: flameP(pal, { life: [1.0, 1.5], size: [0.75, 1.15], rise: 0.05, drag: 8, flow: 0.04 }),
    });
    groundLight(vfx, pal.main, mid, { radius: 1.1 + len * 0.5, intensity: 0.4, attack: 0.08, dur: 1.5, flicker: 0.5 });
    scorch(vfx, [0.05, 0.035, 0.03], mid, { radius: 0.5 + len * 0.5, intensity: 0.35, dur: 3 });
    vfx.emit({ layer: 'ember', follow: b.clone().setY(0.3), rate: 6, duration: 1.0, shape: seg, velocity: { mode: 'radial', speed: [0.3, 0.8], up: [0.6, 1.4] }, particle: emberP(pal) });
    st.n = (st.n || 0) + 1;
    if (st.n % 3 === 0) vfx.after(0.6, () => vfx.emit({
      layer: 'puff', follow: b.clone().setY(1.1), burst: 1, shape: { type: 'sphere', radius: 0.2 },
      velocity: { mode: 'none', up: [0.5, 0.8] },
      particle: smokeP([0.07, 0.055, 0.05], { emit: pal.main.map((v) => v * 0.5), size: [0.55, 0.8], life: [1.2, 1.6] }),
    }));
    ctx.hit(b, 'fire', 1.1);
  },
  release: (ctx, p, st) => releaseLight(ctx, p, st, 0.9),
};

const lightning = {
  click: click('lightning'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('lightning');
    strokeLight(ctx, pal, b, st, 60);
    st.pts = (st.pts || []).concat([{ p: b.clone().setY(0.6 + rnd(-0.15, 0.2)), t: vfx.time }]);
    if (!st.bolt) {
      // the chain: jagged bolts that join the recent stroke points and jump to the dummy
      st.bolt = new CelBolt(pal, vfx.scene);
      let next = 0;
      vfx.add({
        update(dt, time) {
          if (st.ended) return (st.bolt.dispose(), false);
          if (time < next) return true;
          next = time + 0.05;
          st.pts = st.pts.filter((q) => time - q.t < 0.7);
          const path = st.pts.map((q) => q.p), lines = [];
          for (let i = 0; i < path.length - 1; i++) lines.push({ pts: jaggedPath(path[i], path[i + 1], { depth: 3, rough: 0.5 }), width: 0.05, taper: false });
          if (path.length) {
            const head = path[path.length - 1], d = ctx.dummyNear(head, 3.5);
            if (d) lines.push({ pts: jaggedPath(head, d, { depth: 4, rough: 0.35 }), width: 0.045 });
            const at = path[Math.floor(Math.random() * path.length)];
            lines.push({ pts: jaggedPath(at, at.clone().add(V(rnd(-0.7, 0.7), -at.y + 0.03, rnd(-0.7, 0.7))), { depth: 3, rough: 0.4 }), width: 0.03 });
          }
          if (lines.length) st.bolt.set(lines);
          st.bolt.u.uI.value = Math.random() < 0.2 ? 0.35 : 1;
          return true;
        },
      });
    }
    vfx.emit({ layer: 'zap', follow: b.clone().setY(0.5), burst: 2, shape: { type: 'sphere', radius: 0.4 }, particle: { life: [0.06, 0.12], size: [0.25, 0.4], color: pal.core, alpha: [[0, 1], [1, 1]] } });
    ctx.hit(b, 'lightning', 0.9);
  },
  release(ctx, p, st) {
    st.ended = true;
    releaseLight(ctx, p, st, 0.05);
    click('lightning')(ctx, p);
  },
};

const water = {
  click: click('water'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('water');
    strokeLight(ctx, pal, b, st, 25);
    if (!st.ribbon) {
      // a low wave that runs along the stroke: the cel ribbon, standing up off the floor
      st.ribbon = new Ribbon(pal, { h0: 0.02, h1: 0.55, life: 0.55 });
      vfx.scene.add(st.ribbon.mesh);
      vfx.add({ update: (dt, time) => (st.ribbon.update(time) || !st.done ? true : (st.ribbon.dispose(), false)) });
    }
    st.ribbon.push(b.clone(), vfx.time);
    const dir = b.clone().sub(a).setY(0).normalize();
    vfx.emit({
      layer: 'drop', follow: b.clone().setY(0.3), burst: 8, shape: { type: 'sphere', radius: 0.2 },
      velocity: { mode: 'cone', dir: dir.clone().setY(0.9).normalize(), angle: 0.7, speed: [2, 4] },
      particle: dropParticle(pal),
    });
    st.n = (st.n || 0) + 1;
    if (st.n % 2) ringFx(vfx, pal, b, { r0: 0.1, r1: 0.9, w0: 0.04, w1: 0.008, duration: 0.5 });
    ctx.hit(b, 'water', 1.1, dir);
  },
  release(ctx, p, st) {
    st.done = true;
    releaseLight(ctx, p, st, 0.2);
  },
};

const wind = {
  click: click('wind'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('wind');
    const dir = b.clone().sub(a).setY(0).normalize();
    vfx.emit({
      layer: 'streak', follow: b.clone().setY(0.5), burst: 4, shape: { type: 'sphere', radius: 0.4 },
      velocity: { mode: 'cone', dir, angle: 0.15, speed: [7, 11] },
      particle: { life: [0.18, 0.3], size: [0.03, 0.05], color: pal.core, drag: 3, alpha: fade },
    });
    vfx.emit({
      layer: 'star', follow: b.clone().setY(0.45), burst: 1, shape: { type: 'sphere', radius: 0.3 },
      velocity: { mode: 'cone', dir, angle: 0.4, speed: [2, 3.5] },
      particle: { life: [0.35, 0.55], size: [0.25, 0.45], rotVel: [-12, 12], color: [[0, pal.core], [1, pal.main]], sizeCurve: [[0, 0.3], [0.15, 1], [1, 0.3]], drag: 3, alpha: fade },
    });
    vfx.emit({
      layer: 'puff', follow: b.clone().setY(0.15), burst: 2, shape: { type: 'disc', radius: 0.3 },
      velocity: { mode: 'cone', dir: dir.clone().setY(0.25).normalize(), angle: 0.5, speed: [1.5, 3] },
      particle: { life: [0.6, 0.9], size: [0.3, 0.5], sizeCurve: [[0, 0.5], [0.25, 1], [1, 1.05]], color: dust(), drag: 3, alpha: fade },
    });
    st.n = (st.n || 0) + 1;
    if (st.n % 3 === 1) flatArc(vfx, pal, b.clone().setY(0.35), { radius: 0.7, inner: 0.84, width: 0.6, dur: 0.35, spin: 9 });
    ctx.hit(b, 'wind', 1.4, dir);
  },
};

const ice = {
  click: click('ice'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('ice');
    strokeLight(ctx, pal, b, st, 20);
    const dir = b.clone().sub(a).setY(0).normalize(), side = V(-dir.z, 0, dir.x);
    const items = [];
    for (const s of [-1, 1]) {
      const lean = side.clone().multiplyScalar(s * 0.5).addScaledVector(dir, 1).normalize();
      items.push({ p: b.clone().addScaledVector(side, s * rnd(0.1, 0.25)), h: rnd(0.45, 0.9), r: rnd(0.08, 0.13), tilt: [lean.x, lean.z], lean: 0.45, delay: 0 });
    }
    crystalCluster(vfx, pal, items, { hold: 1.0 });
    star(vfx, b.clone().setY(0.4), pal.core, 0.35, 0.12);
    ctx.hit(b, 'ice', 1.0);
  },
  release: (ctx, p, st) => releaseLight(ctx, p, st, 0.6),
};

const poison = {
  click: click('poison'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('poison');
    strokeLight(ctx, pal, b, st, 20);
    const seg = { type: 'segment', to: a.clone(), radius: 0.2 };
    vfx.emit({
      layer: 'puff', follow: b.clone().setY(0.2), burst: 2, rate: 2, duration: 1.2, shape: seg,
      velocity: { mode: 'none', up: [0.1, 0.3] },
      particle: { life: [1.0, 1.5], size: [0.4, 0.65], sizeCurve: [[0, 0.45], [0.25, 1], [1, 1.1]], color: [pal.main[0] * 0.55, pal.main[1] * 0.55, pal.main[2] * 0.55], drag: 2, alpha: fade },
    });
    vfx.emit({
      layer: 'bubble', follow: b.clone().setY(0.08), rate: 4, duration: 1.4, shape: seg,
      particle: { life: [0.6, 1.0], size: [0.08, 0.16], color: pal.main, sizeCurve: [[0, 0.3], [0.8, 1], [1, 1.3]], rise: 0.3, flow: 0.15, flowFollow: 2, alpha: [[0, 1], [0.9, 1], [1, 0]] },
    });
    ctx.hit(b, 'poison', 1.1);
  },
  release: (ctx, p, st) => releaseLight(ctx, p, st, 1),
};

const dark = {
  click: click('dark'),
  drag(ctx, a, b, st) {
    const { vfx } = ctx, pal = ctx.pal('dark');
    const seg = { type: 'segment', to: a.clone(), radius: 0.2 };
    const len = a.distanceTo(b);
    // a trail of black flame on a spreading void, dark wisps rising lit violet from beneath
    vfx.emit({ layer: 'flame', follow: b.clone().setY(0), burst: Math.max(2, Math.round(len * 6)), shape: seg, velocity: { mode: 'none' }, particle: darkFlameP(pal, { life: [0.9, 1.3], size: [0.7, 1.05], rise: 0.05, drag: 8, flow: 0.04 }) });
    st.n = (st.n || 0) + 1;
    if (st.n % 2 === 0) inkSplat(vfx, pal.deep.map((v) => v * 0.6), b.clone().setY(0), b.clone().sub(a).setY(0).normalize(), { radius: 0.9 + len * 0.4, intensity: 0.85, dur: 3 });
    if (st.n % 3 === 0) vfx.after(0.4, () => vfx.emit({ layer: 'puff', follow: b.clone().setY(0.8), burst: 1, velocity: { mode: 'none', up: [0.4, 0.7] }, particle: wispP(pal, { size: [0.45, 0.65], life: [1.0, 1.4] }) }));
    ctx.hit(b, 'dark', 1.1);
  },
};

export const CEL_SPELLS = { fire, lightning, water, wind, ice, poison, dark };
