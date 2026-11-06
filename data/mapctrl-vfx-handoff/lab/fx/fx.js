import * as THREE from 'three';
import { Layer } from './layer.js';
import { Emitter, compileParticle } from '../vfx/Emitter.js';

/**
 * Runtime for the realistic kit: particle layers, emitters, timers, a fixed pool
 * of point lights (the effects light the scene), wind forces shared by every
 * particle, and camera shake.
 */
export class FX {
  constructor(scene, camera, { lights = 12 } = {}) {
    this.scene = scene;
    this.camera = camera;
    this.time = 0;
    this.timeScale = 1;
    this.trauma = 0;
    this.density = 1;
    this.sizeScale = 1;
    this.lightScale = 1;
    this.quality = 'high';
    this.maxLights = lights;
    this.layers = {};
    this.emitters = [];
    this.updatables = [];
    this.forces = [];

    const add = (name, o) => {
      const l = new Layer(o);
      this.layers[name] = l;
      scene.add(l.mesh);
    };
    add('smoke', { shape: 'smoke', blend: 'alpha', max: 2000, renderOrder: 10, soft: 0.6 });
    add('cloud', { shape: 'cloud', blend: 'alpha', max: 1200, renderOrder: 9, soft: 0.6 });
    add('debris', { shape: 'debris', blend: 'alpha', max: 1500, renderOrder: 11 });
    add('shard', { shape: 'shard', blend: 'alpha', max: 1500, renderOrder: 12 });
    add('flame', { shape: 'flame', max: 3000, renderOrder: 20, soft: 0.12 });
    add('glow', { shape: 'glow', max: 600, renderOrder: 21, soft: 0.2 });
    add('fleck', { shape: 'fleck', max: 3000, renderOrder: 22 });
    add('drop', { shape: 'drop', stretch: 0.05, minLen: 1.2, max: 3000, renderOrder: 23 });
    add('spark', { shape: 'spark', stretch: 0.07, minLen: 1.5, max: 3000, renderOrder: 24 });
    add('streak', { shape: 'spark', stretch: 0.25, minLen: 2, max: 2000, renderOrder: 24 });
    add('ring', { shape: 'ring', max: 600, renderOrder: 25 });
    add('twinkle', { shape: 'twinkle', max: 1500, renderOrder: 26 });

    this.lights = [];
    for (let i = 0; i < lights; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2);
      l.position.set(0, -50, 0);
      scene.add(l);
      this.lights.push({ l, owner: null, t: 0 });
    }
  }

  /** Scale a count by the density setting. */
  n(count) {
    return Math.max(0, Math.round(count * this.density));
  }
  /** Scale a size (number or [min,max]) by the size setting. */
  s(v) {
    return Array.isArray(v) ? v.map((x) => x * this.sizeScale) : v * this.sizeScale;
  }

  emit(o) {
    if (o.burst) o.burst = this.n(o.burst);
    if (o.rate) o.rate *= this.density;
    const e = new Emitter(this, o);
    if (e.rate > 0 || e.duration > 0) this.emitters.push(e);
    return e;
  }
  add(u) {
    this.updatables.push(u);
    return u;
  }
  after(delay, fn) {
    let t = delay;
    return this.add({ update: (dt) => ((t -= dt) > 0 ? true : (fn(), false)) });
  }
  tween(duration, fn, done) {
    let age = 0;
    return this.add({
      update: (dt) => {
        age += dt;
        const k = Math.min(1, age / duration);
        fn(k, dt);
        if (k < 1) return true;
        done?.();
        return false;
      },
    });
  }
  shake(a) {
    this.trauma = Math.min(1, this.trauma + a);
  }
  applyShake(camera, base) {
    const t = this.trauma * this.trauma, s = performance.now() / 1000;
    camera.position.copy(base).add(new THREE.Vector3(Math.sin(s * 53) + Math.sin(s * 31 + 1), 0, Math.sin(s * 47 + 2) + Math.sin(s * 27)).multiplyScalar(t * 0.1));
  }

  /** A wind push that every windable particle inside the radius feels. */
  force({ x, z, dx, dz, r = 2, strength = 20, life = 0.5 }) {
    this.forces.push({ x, z, dx, dz, r, strength, life, age: 0 });
  }

  /** Quality tier: fewer lights, one-octave noise on 'low'. Density is set by the caller. */
  setQuality(q, maxLights) {
    this.quality = q;
    this.maxLights = Math.min(this.lights.length, maxLights);
    this.lights.forEach((s, i) => {
      if (i >= this.maxLights) {
        s.owner = null;
        s.l.intensity = 0;
      }
    });
    for (const k in this.layers) this.layers[k].setQuality(q);
  }

  _slot(owner) {
    const pool = this.lights.slice(0, this.maxLights);
    let s = pool.find((x) => !x.owner);
    if (!s) s = pool.reduce((a, b) => (a.t < b.t ? a : b));
    s.owner = owner;
    s.t = this.time;
    return s;
  }
  /**
   * A light that the effect owns: { pos | follow, color (linear rgb), intensity, life, fadeIn, flicker }.
   * Returns a handle; handle.intensity can be changed, handle.release() frees it.
   */
  light({ pos = null, follow = null, color = [1, 0.6, 0.3], intensity = 30, life = Infinity, fadeIn = 0.03, fadeOut = 0.4, flicker = 0, height = 1.2, distance = 9 } = {}) {
    const h = { intensity, released: false };
    const s = this._slot(h);
    s.l.color.setRGB(color[0], color[1], color[2]);
    s.l.distance = distance;
    let age = 0, out = -1;
    const p = new THREE.Vector3();
    h.release = () => (out = out < 0 ? 0 : out);
    this.add({
      update: (dt, time) => {
        if (s.owner !== h) return false;
        age += dt;
        if (age > life && out < 0) out = 0;
        if (follow) follow.isObject3D ? follow.getWorldPosition(p) : p.copy(follow);
        else p.copy(pos);
        s.l.position.set(p.x, p.y + height, p.z);
        let k = Math.min(1, age / Math.max(fadeIn, 1e-3));
        if (out >= 0) {
          out += dt;
          k *= Math.max(0, 1 - out / fadeOut);
        }
        const f = flicker ? 1 - flicker + flicker * (0.55 + 0.25 * Math.sin(time * 31) + 0.2 * Math.sin(time * 17.3 + 1)) : 1;
        s.l.intensity = h.intensity * k * f * this.lightScale;
        if (out >= fadeOut) {
          s.l.intensity = 0;
          s.owner = null;
          return false;
        }
        return true;
      },
    });
    return h;
  }

  update(realDt) {
    const dt = realDt * this.timeScale;
    this.dt = dt;
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - realDt * 2.2);
    for (let i = this.forces.length - 1; i >= 0; i--) if ((this.forces[i].age += dt) > this.forces[i].life) this.forces.splice(i, 1);
    for (let i = this.emitters.length - 1; i >= 0; i--) if (!this.emitters[i].update(dt)) this.emitters.splice(i, 1);
    const list = this.updatables;
    this.updatables = [];
    for (const u of list) if (u.update(dt, this.time) !== false) this.updatables.push(u);
    for (const k in this.layers) this.layers[k].update(dt, this.time, this.forces);
  }

  clear() {
    for (const k in this.layers) this.layers[k].clear();
    this.emitters.forEach((e) => e.stop());
    this.emitters = [];
    for (const u of this.updatables) u.dispose?.();
    this.updatables = [];
    for (const s of this.lights) {
      s.owner = null;
      s.l.intensity = 0;
    }
    this.forces = [];
  }

  get particleCount() {
    let n = 0;
    for (const k in this.layers) n += this.layers[k].count;
    return n;
  }
}

export { compileParticle };
