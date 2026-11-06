// storm.js: lightning that looks like lightning. Not a straight jagged line: every bolt is a random walk that wanders
// off its line and comes back (its kinks have no rhythm), throws forks that die in the air, flickers on a stepped
// leader before the bright stroke, and strikes again down the same channel once or twice. Under the cloud, spider
// lightning crawls sideways; on the ground, arcs hop away from where a bolt lands, each hop starting where the last
// one came down, so the charge visibly runs over the floor. No cracks are drawn into the floor.
//
//   boltStrike(vfx, pal, top, p, { width, restrikes, crawl })   one bolt from the cloud to the floor, with its aftershocks
//   spiderBolts(vfx, pal, centre, R, y, { width })              a crawl of lightning along the cloud's underside
//   floorArcs(vfx, pal, p, { n, hops, reach })                 arcs hopping out over the floor from a point
import * as THREE from 'three';
import { CelBolt, jaggedPath } from './meshes.js';
import { groundLight } from './ground.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);

/** A wandering channel from a to b: `steps` points, each pushed sideways by a random walk (so it drifts off the
 *  line and back, never zig-zags evenly), pinned to both ends, then kinked finer by a short midpoint pass. */
export function boltChannel(a, b, { steps = 12, wander = 0.32, kink = 0.18 } = {}) {
  const L = a.distanceTo(b), d = b.clone().sub(a).normalize();
  const s1 = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(d, s1).normalize(), w = new THREE.Vector3().crossVectors(d, u).normalize();
  let ou = 0, ow = 0, vu = 0, vw = 0;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // a walk with momentum: the bolt keeps going the way it bent for a step or two, then turns
    vu = vu * 0.55 + rnd(-1, 1) * wander * (L / steps);
    vw = vw * 0.55 + rnd(-1, 1) * wander * (L / steps);
    ou += vu; ow += vw;
    const pin = Math.sin(Math.PI * t);
    pts.push(a.clone().lerp(b, t).addScaledVector(u, ou * pin).addScaledVector(w, ow * pin));
  }
  pts[0].copy(a); pts[pts.length - 1].copy(b);
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) { const seg = jaggedPath(pts[i], pts[i + 1], { depth: 2, rough: kink }); out.push(...seg.slice(1)); }
  return out;
}

/** Forks off a channel: from random points along it, heading down and away, dying in the air. */
function boltForks(main, n, { len = 0.35, width = 0.5 } = {}) {
  const out = [];
  const L = main[0].distanceTo(main[main.length - 1]);
  for (let i = 0; i < n; i++) {
    const at = Math.floor(rnd(0.15, 0.75) * (main.length - 1)), p = main[at];
    const down = main[Math.min(main.length - 1, at + 4)].clone().sub(p).normalize();
    const side = V(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
    const end = p.clone().addScaledVector(down.addScaledVector(side, rnd(0.6, 1.3)).normalize(), L * len * rnd(0.5, 1));
    out.push({ pts: boltChannel(p, end, { steps: 6, wander: 0.45 }), w: width * rnd(0.5, 1) });
  }
  return out;
}

/**
 * One bolt from `top` (in the cloud) to `p` (on the floor). It comes down as a dim stepped leader (the channel
 * drawn a piece at a time), cracks bright from end to end with its forks, goes dark, then strikes again down the
 * same channel (a little moved) `restrikes` times. `onLand` runs at the bright stroke.
 */
export function boltStrike(vfx, pal, top, p, { width = 0.08, restrikes = 2, forkN = 3, crawlN = 3, onLand = null } = {}) {
  const bolt = new CelBolt(pal, vfx.scene);
  const main = boltChannel(top, p, { steps: 14, wander: 0.36 });
  let fk = boltForks(main, forkN);
  const leader = 0.07, stroke = 0.07, gapT = 0.06;
  const beats = [];
  for (let i = 0; i <= restrikes; i++) beats.push(leader + i * (stroke + gapT + rnd(0, 0.04)));
  const end = beats[beats.length - 1] + stroke + 0.05;
  let t = 0, next = 0, landed = false, beat = -1;
  vfx.add({ update(dt) {
    t += dt;
    if (t >= next) {
      next = t + 0.03;
      const lines = [];
      if (t < leader) {
        // the leader: stepping down, dim, forks feeling ahead of it
        const m = Math.max(2, Math.ceil(main.length * (t / leader)));
        lines.push({ pts: main.slice(0, m), width: width * 0.45, taper: true });
        bolt.u.uI.value = 0.45;
      } else {
        const b = beats.findIndex((s) => t >= s && t < s + stroke);
        if (b >= 0) {
          if (b !== beat) { beat = b; if (b > 0) { for (const q of main) { q.x += rnd(-0.06, 0.06); q.z += rnd(-0.06, 0.06); } fk = boltForks(main, Math.max(1, forkN - b)); } }
          lines.push({ pts: main, width: width * (b === 0 ? 1 : 0.8), taper: true });
          for (const f of fk) lines.push({ pts: f.pts, width: width * f.w, taper: true });
          bolt.u.uI.value = Math.random() < 0.15 ? 0.6 : 1;
          if (!landed) { landed = true; onLand?.(); if (crawlN > 0) floorArcs(vfx, pal, p, { n: crawlN }); }
        } else {
          // dark between strokes: only a faint afterglow of the channel
          lines.push({ pts: main, width: width * 0.25, taper: true });
          bolt.u.uI.value = 0.25;
        }
      }
      bolt.set(lines);
    }
    if (t < end) return true;
    bolt.dispose();
    return false;
  } });
}

/** Spider lightning: a few channels crawling sideways under the cloud, branching, flickering, each a beat apart. */
export function spiderBolts(vfx, pal, centre, R, y, { width = 0.05, n = 2 } = {}) {
  for (let i = 0; i < n; i++) vfx.after(i * rnd(0.03, 0.08), () => {
    const a = Math.random() * Math.PI * 2, r0 = rnd(0, 0.5) * R, b = a + rnd(1.2, 2.6) * (Math.random() < 0.5 ? -1 : 1), r1 = rnd(0.5, 1) * R;
    const p0 = centre.clone().add(V(Math.cos(a) * r0, y + rnd(-0.2, 0.2), Math.sin(a) * r0));
    const p1 = centre.clone().add(V(Math.cos(b) * r1, y + rnd(-0.3, 0.1), Math.sin(b) * r1));
    const main = boltChannel(p0, p1, { steps: 10, wander: 0.4 });
    const fk = boltForks(main, 2, { len: 0.4 });
    const bolt = new CelBolt(pal, vfx.scene), grow = rnd(0.08, 0.14), dur = grow + rnd(0.08, 0.14);
    let t = 0, next = 0;
    vfx.add({ update(dt) {
      t += dt;
      if (t >= next) {
        next = t + 0.03;
        const m = Math.max(2, Math.ceil(main.length * Math.min(1, t / grow)));
        const lines = [{ pts: main.slice(0, m), width, taper: true }];
        if (t > grow) for (const f of fk) lines.push({ pts: f.pts, width: width * 0.6, taper: true });
        bolt.set(lines);
        bolt.u.uI.value = (Math.random() < 0.3 ? 0.5 : 1) * (t > grow ? Math.max(0, 1 - (t - grow) / (dur - grow)) : 1);
      }
      if (t < dur) return true;
      bolt.dispose();
      return false;
    } });
  });
}

/**
 * Arcs over the floor: `n` crawlers leave `p`, each hopping `hops` times in a wandering direction. A hop is a short
 * bolt arching a little above the floor from where the last came down to the next spot, flickering as it holds;
 * each landing sparks and lights the floor for a moment. The run over the floor is what reads as live current.
 */
export function floorArcs(vfx, pal, p, { n = 3, hops = 4, reach = [0.35, 0.7], width = 0.035, every = 0.07 } = {}) {
  for (let i = 0; i < n; i++) {
    let at = p.clone().setY(0.03), dir = Math.random() * Math.PI * 2;
    for (let h = 0; h < hops; h++) vfx.after(0.04 + h * every * rnd(0.8, 1.3) + i * 0.02, () => {
      dir += rnd(-0.9, 0.9);
      const len = rnd(reach[0], reach[1]) * (1 - h * 0.12);
      const to = at.clone().add(V(Math.cos(dir) * len, 0, Math.sin(dir) * len)).setY(0.03);
      const from = at.clone(), mid = from.clone().lerp(to, 0.5).setY(rnd(0.12, 0.3));
      at = to;
      const bolt = new CelBolt(pal, vfx.scene), dur = rnd(0.09, 0.14), w = width * (1 - h * 0.15);
      let t = 0, next = 0;
      vfx.add({ update(dt) {
        t += dt;
        if (t >= next) {
          next = t + 0.03;
          const pts = [...boltChannel(from, mid, { steps: 3, wander: 0.5, kink: 0.3 }), ...boltChannel(mid, to, { steps: 3, wander: 0.5, kink: 0.3 }).slice(1)];
          bolt.set([{ pts, width: w, taper: true }]);
          bolt.u.uI.value = (Math.random() < 0.3 ? 0.55 : 1) * Math.max(0, 1 - t / dur);
        }
        if (t < dur) return true;
        bolt.dispose();
        return false;
      } });
      vfx.emit({ layer: 'zap', follow: to.clone().setY(0.08), burst: 2, shape: { type: 'sphere', radius: 0.12 }, velocity: { mode: 'radial', speed: [0.3, 1] }, particle: { life: [0.06, 0.12], size: [0.1, 0.18], color: pal.core, alpha: [[0, 1], [1, 0]] } });
      if (h % 2 === 0) groundLight(vfx, pal.main, to, { radius: 0.7, intensity: 0.5, dur: 0.18, flicker: 0.6 });
    });
  }
}
