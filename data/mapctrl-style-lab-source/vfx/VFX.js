import * as THREE from 'three';
import { ParticleLayer } from './ParticleLayer.js';
import { Emitter } from './Emitter.js';

/**
 * Runtime every effect talks to.
 *
 *   const vfx = new VFX(scene);
 *   // each frame
 *   vfx.update(dt);
 *   vfx.applyShake(camera, cameraBasePosition);
 *   renderer.render(scene, camera);   // no post-processing needed
 *
 * Owns particle layers, emitters, timers, hitstop and camera shake.
 */
export class VFX {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.timeScale = 1;
    this.freeze = 0;
    this.trauma = 0;
    this.shakeEnabled = true;
    this.shakeOffset = new THREE.Vector3();
    this.layers = {};
    this.emitters = [];
    this.updatables = [];

    this.addLayer('puff', new ParticleLayer({ shape: 'puff', max: 1200, renderOrder: 10 }));
    this.addLayer('streak', new ParticleLayer({ shape: 'shard', stretch: 3, max: 1200, renderOrder: 12 }));
    this.addLayer('shard', new ParticleLayer({ shape: 'shard', stretch: 0.6, max: 1500, renderOrder: 13 }));
    this.addLayer('mote', new ParticleLayer({ shape: 'shard', max: 1200, renderOrder: 14 }));
    this.addLayer('star', new ParticleLayer({ shape: 'star', max: 64, renderOrder: 16 }));
    this.addLayer('ribbon', new ParticleLayer({ shape: 'streak', stretch: 0.3, max: 2500, renderOrder: 18, additive: true }));
    this.addLayer('ember', new ParticleLayer({ shape: 'ember', max: 1500, renderOrder: 19, additive: true }));
    this.addLayer('wisp', new ParticleLayer({ shape: 'wisp', max: 1500, renderOrder: 17, additive: true }));
  }

  addLayer(name, layer) {
    this.layers[name] = layer;
    this.scene.add(layer.mesh);
    return layer;
  }

  emit(options) {
    const e = new Emitter(this, options);
    if (e.rate > 0 || e.duration > 0) this.emitters.push(e);
    return e;
  }

  /** Anything with update(dt, time) that returns false when finished. */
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
        fn(k);
        if (k < 1) return true;
        done?.();
        return false;
      },
    });
  }

  /** Near-freeze for a few real-time frames. The single best "this hit landed" tool. */
  hitstop(seconds) {
    this.freeze = Math.max(this.freeze, seconds);
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  applyShake(camera, base) {
    const t = this.shakeEnabled ? this.trauma * this.trauma : 0;
    const s = performance.now() / 1000;
    this.shakeOffset.set(
      Math.sin(s * 53.1) + Math.sin(s * 31.7 + 1.3),
      Math.sin(s * 47.3 + 2.1) * 0.6,
      Math.sin(s * 41.9 + 4.2) + Math.sin(s * 27.1),
    ).multiplyScalar(t * 0.12);
    camera.position.copy(base).add(this.shakeOffset);
  }

  update(realDt) {
    let scale = this.timeScale;
    if (this.freeze > 0) {
      this.freeze -= realDt;
      scale *= 0.03;
    }
    const dt = realDt * scale;
    this.dt = dt;
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - realDt * 2.4);

    for (let i = this.emitters.length - 1; i >= 0; i--) if (!this.emitters[i].update(dt)) this.emitters.splice(i, 1);
    const list = this.updatables;
    this.updatables = [];
    for (const u of list) if (u.update(dt, this.time) !== false) this.updatables.push(u);
    for (const k in this.layers) this.layers[k].update(dt, this.time);
  }

  get particleCount() {
    let n = 0;
    for (const k in this.layers) n += this.layers[k].count;
    return n;
  }
}
