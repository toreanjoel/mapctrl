import * as THREE from 'three';
import { fx, SPACE } from './space.js';
import { ParticleLayer } from './ParticleLayer.js';
import { Emitter } from './Emitter.js';
import { flipbooks } from './flipbooks.js';
import { LightPool } from './ground.js';

/** Screen grade presets: how the world reacts to a big moment. Add your own. */
export const GRADES = {
  // the world drops to grey and darkens while the ult charges; effects stay in colour
  ult: { sat: 0.15, con: 0.92, bri: -0.06, tint: [0.85, 0.9, 1.1], vig: 0.45, keep: 1, attack: 0.25, hold: Infinity, release: 0.4 },
  // a short cold, drained beat on dark hits
  void: { sat: 0.3, con: 1.05, bri: -0.08, tint: [0.8, 0.75, 1.1], vig: 0.5, keep: 1, attack: 0.05, hold: 0.15, release: 0.35 },
  // fire: warm, punchier contrast
  heat: { sat: 1.15, con: 1.12, bri: 0.02, tint: [1.12, 0.98, 0.85], vig: 0.25, keep: 0.5, attack: 0.05, hold: 0.2, release: 0.5 },
  // ice: cool, pale, soft
  freeze: { sat: 0.55, con: 0.95, bri: 0.06, tint: [0.88, 1.0, 1.18], vig: 0.3, keep: 1, attack: 0.08, hold: 0.25, release: 0.6 },
  // lightning: a hard bright snap
  shock: { sat: 0.7, con: 1.25, bri: 0.1, tint: [1, 1, 1.08], vig: 0.2, keep: 1, attack: 0.02, hold: 0.06, release: 0.3 },
  // a storm takes the sky down: heavy, dark, drained, cold-blue, and it stays down while the special runs
  overcast: { sat: 0.45, con: 1.2, bri: -0.12, tint: [0.72, 0.8, 1.05], vig: 0.62, keep: 1, attack: 0.12, hold: Infinity, release: 0.9 },
  // holy / level up: bright, warm, washed
  holy: { sat: 0.8, con: 0.9, bri: 0.12, tint: [1.08, 1.02, 0.9], vig: 0, keep: 1, attack: 0.1, hold: 0.4, release: 0.8 },
  // death of the player / stage end: drain and fade to black
  fadeOut: { sat: 0.2, con: 0.9, bri: -0.1, vig: 0.7, keep: 0.3, fade: 1, fadeColor: [0, 0, 0], attack: 1.2, hold: Infinity, release: 0.6 },
  // a white fade (teleport, revive)
  whiteOut: { sat: 0.6, con: 0.9, bri: 0.2, keep: 0, fade: 1, fadeColor: [1, 1, 1], attack: 0.2, hold: 0.1, release: 0.6 },
};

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
    // every effect lives under one group: the world stays separate, so the screen grade can find
    // the effects (renderEffectMask) and keep them in colour while the world greys
    this.world = scene;
    this.root = new THREE.Group();
    this.root.name = 'vfx';
    scene.add(this.root);
    this.scene = this.root;
    this.time = 0;
    this.timeScale = 1;
    this.freeze = 0;
    this.trauma = 0;
    this.shakeEnabled = true;
    this.shakeOffset = new THREE.Vector3();
    this.layers = {};
    this.emitters = [];
    this.updatables = [];
    this._flashes = [];
    this.distortions = [];
    this.grades = [];

    // simulated flipbooks (baked once at start-up in a Worker): smoke for every puff of dust,
    // gas, mist or soot; looping fire for flames that stay; a one-shot burst for impacts
    const fb = flipbooks();
    this.ready = fb.ready;
    this.addLayer('puff', new ParticleLayer({ shape: 'smoke', book: fb.smoke, max: 2400, renderOrder: 10, sizeScale: 1.9, opacity: 0.95 }));
    this.addLayer('celpuff', new ParticleLayer({ shape: 'puff', max: 300, renderOrder: 10 }));
    this.addLayer('streak', new ParticleLayer({ shape: 'shard', stretch: 3, max: 1200, renderOrder: 12 }));
    this.addLayer('shard', new ParticleLayer({ shape: 'shard', stretch: 0.6, max: 1500, renderOrder: 13 }));
    this.addLayer('mote', new ParticleLayer({ shape: 'shard', max: 1200, renderOrder: 14 }));
    this.addLayer('star', new ParticleLayer({ shape: 'star', max: 240, renderOrder: 26 }));
    this.addLayer('ribbon', new ParticleLayer({ shape: 'streak', stretch: 0.3, max: 2500, renderOrder: 18, additive: true }));
    this.addLayer('ember', new ParticleLayer({ shape: 'ember', max: 1500, renderOrder: 19, additive: true }));
    this.addLayer('wisp', new ParticleLayer({ shape: 'wisp', max: 1500, renderOrder: 17, additive: true }));
    // element shapes: bold cel forms instead of dots
    this.addLayer('flame', new ParticleLayer({ shape: 'fire', book: fb.fireLoop, loop: true, fps: 26, max: 3600, renderOrder: 21, anchor: 0.42, sizeScale: 1.5 }));
    this.addLayer('burst', new ParticleLayer({ shape: 'fire', book: fb.fireBurst, max: 300, renderOrder: 24, anchor: 0.28 }));
    this.addLayer('tongue', new ParticleLayer({ shape: 'flame', max: 600, renderOrder: 21 }));
    this.addLayer('drop', new ParticleLayer({ shape: 'drop', stretch: 0.22, max: 1500, renderOrder: 22 }));
    this.addLayer('zap', new ParticleLayer({ shape: 'zap', max: 600, renderOrder: 23 }));
    this.addLayer('bubble', new ParticleLayer({ shape: 'bubble', max: 600, renderOrder: 22 }));
    this.addLayer('chevron', new ParticleLayer({ shape: 'chevron', max: 300, renderOrder: 27 }));
  }

  /**
   * Turn an object pure white for `seconds` of real time (it lasts through hitstop):
   * the strongest hit read there is. Works on any lit or basic three.js material.
   */
  whiteFlash(obj, seconds = 0.08, color = [1, 1, 1]) {
    obj.traverse((m) => {
      if (!m.isMesh || !m.material || m.material.isShaderMaterial) return;
      const mat = m.material;
      const prev = this._flashes.find((f) => f.mat === mat);
      if (prev) return void (prev.t = seconds);
      this._flashes.push({ mat, t: seconds, color: mat.color?.clone(), emissive: mat.emissive?.clone(), ei: mat.emissiveIntensity });
      mat.color?.setRGB(...color);
      mat.emissive?.setRGB(...color);
      if (mat.emissive) mat.emissiveIntensity = 1;
      mat.userData.whiteFlash = true;
    });
  }

  /**
   * Quick zoom punch: the camera darts `amount` (0..1 of the way) toward the look point in
   * `inT`, holds, and eases back over `outT`. Real time, so it reads through hitstop.
   * The game applies it in applyShake(camera, base, look).
   */
  zoomPunch(amount = 0.08, { inT = 0.04, hold = 0.05, outT = 0.3 } = {}) {
    this._zoom = { amount, inT, hold, outT, t: 0 };
  }

  /**
   * Light bending at a world point: a refracting shockwave ring, or with well: true a gravity
   * well that pinches the image in. Needs the distortion pass (vfx/distort.js) in the composer.
   *
   * `split` is the colour fringe at its crest, and it is 0 by default: the pass sees the frame as
   * a flat picture, so a split reads as a rainbow-edged bubble lying on the screen rather than
   * something happening in the room. Pass a split for a well, where the tear is the point.
   */
  distort(pos, { radius = 2.5, strength = 0.04, dur = 0.35, well = false, split = 0 } = {}) {
    this.distortions.push({ pos: pos.clone(), radius, strength, dur, well, split, t: 0 });
  }

  /**
   * Space-time pulse: a ring expands from `pos`; inside it the world drains to grey (time stops),
   * its edge refracts with a strong colour split. With slow: [scale, seconds] it also slows time.
   */
  timePulse(pos, { radius = 8, strength = 0.06, dur = 0.7, desat = 0.85, slow = null } = {}) {
    this.distortions.push({ pos: pos.clone(), radius, strength, dur, time: true, desat, t: 0 });
    if (slow) this.slowMo(slow[0], slow[1]);
  }

  /**
   * Slow motion for `seconds` of real time at `scale` (0.2 = a fifth of the speed), easing back
   * over the last third. Stacks with timeScale (the lab's slow-mo) and hitstop.
   */
  slowMo(scale = 0.3, seconds = 0.4) {
    this._slow = { scale, seconds, t: 0 };
  }

  /**
   * Screen grade with an envelope: the world loses saturation and contrast, darkens, warms or
   * cools, gets a vignette or fades to a colour, while the effects keep their colour (keep).
   * grade(opts) → handle with release(). Presets in GRADES. Several grades combine.
   *   { sat: 0.2, con: 0.9, bri: -0.08, tint: [0.8, 0.9, 1.2], vig: 0.4, keep: 1,
   *     fade: 0, fadeColor: [0,0,0], attack: 0.15, hold: 0.6 | Infinity, release: 0.5 }
   */
  grade(opts = {}) {
    const g = { sat: 1, con: 1, bri: 0, tint: [1, 1, 1], vig: 0, keep: 1, fade: 0, fadeColor: [0, 0, 0], attack: 0.15, hold: 0.5, release: 0.5, ...(typeof opts === 'string' ? GRADES[opts] : opts), t: 0, rel: -1 };
    g.releaseT = g.release; // the release time; release() below ends the hold
    this.grades.push(g);
    g.release = () => { if (g.rel < 0) g.rel = 0; };
    return g;
  }

  /** The combined grade right now (null when none is active). Read by the distortion pass. */
  gradeNow() {
    if (!this.grades.length) return null;
    const out = { sat: 1, con: 1, bri: 0, tint: [1, 1, 1], vig: 0, keep: 0, fade: 0, fadeColor: [0, 0, 0] };
    for (const g of this.grades) {
      const e = g.env ?? 0;
      out.sat *= 1 + (g.sat - 1) * e;
      out.con *= 1 + (g.con - 1) * e;
      out.bri += g.bri * e;
      for (let i = 0; i < 3; i++) out.tint[i] *= 1 + (g.tint[i] - 1) * e;
      out.vig = Math.max(out.vig, g.vig * e);
      out.keep = Math.max(out.keep, g.keep * e);
      if (g.fade * e > out.fade) { out.fade = g.fade * e; out.fadeColor = g.fadeColor; }
    }
    return out;
  }

  /** Full-screen flash for strong hits and crits: a few frames of colour over everything. */
  screenFlash(color = [1, 1, 1], intensity = 0.35, seconds = 0.06) {
    if (!this._flashQuad) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { uC: { value: new THREE.Color() }, uI: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform vec3 uC; uniform float uI; varying vec2 vUv; void main(){ float v = 1.0 - 0.35 * length(vUv - 0.5); gl_FragColor = vec4(uC * uI * v, 1.0); }',
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      m.frustumCulled = false;
      m.renderOrder = 1000;
      this.scene.add(m);
      this._flashQuad = m;
    }
    this._flashQuad.material.uniforms.uC.value.setRGB(...color);
    this._sflash = { peak: intensity, t: 0, dur: seconds };
  }

  /** Opt in to a few pooled point lights so hits light the characters (vfx.flash). */
  useLights(n = 3) {
    this.lightPool = new LightPool(this.scene, n);
    return this;
  }

  /** Light flash at a hit: { pos, color (linear rgb array), intensity, dur, radius, flicker }. No-op without useLights. */
  flash(o) {
    this.lightPool?.flash(o);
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

  applyShake(camera, base, look = null) {
    const t = this.shakeEnabled ? this.trauma * this.trauma : 0;
    let z = 0;
    const Z = this._zoom;
    if (Z && this.shakeEnabled) {
      const tt = Z.t;
      z = tt < Z.inT ? tt / Z.inT : tt < Z.inT + Z.hold ? 1 : Math.max(0, 1 - (tt - Z.inT - Z.hold) / Z.outT);
      z = Z.amount * (tt < Z.inT ? 1 - Math.pow(1 - z, 2) : z * z * (3 - 2 * z));
    }
    const s = performance.now() / 1000;
    this.shakeOffset.set(
      Math.sin(s * 53.1) + Math.sin(s * 31.7 + 1.3),
      Math.sin(s * 47.3 + 2.1) * 0.6,
      Math.sin(s * 41.9 + 4.2) + Math.sin(s * 27.1),
    ).multiplyScalar(t * 0.12);
    camera.position.copy(base);
    if (z > 0 && look) camera.position.lerp(look, z);
    camera.position.add(this.shakeOffset);
  }

  update(realDt) {
    this.root.position.y = SPACE.y;
    this.realDt = realDt;
    for (let i = this._flashes.length - 1; i >= 0; i--) {
      const f = this._flashes[i];
      if ((f.t -= realDt * this.timeScale) > 0) continue; // real time (lasts through hitstop), but slows with slow motion
      if (f.color) f.mat.color.copy(f.color);
      if (f.emissive) f.mat.emissive.copy(f.emissive), (f.mat.emissiveIntensity = f.ei);
      f.mat.userData.whiteFlash = false;
      this._flashes.splice(i, 1);
    }
    for (let i = this.grades.length - 1; i >= 0; i--) {
      const g = this.grades[i];
      g.t += realDt * this.timeScale;
      const a = Math.min(1, g.t / Math.max(g.attack, 1e-3));
      if (g.rel < 0 && Number.isFinite(g.hold) && g.t > g.attack + g.hold) g.rel = 0;
      let r = 1;
      if (g.rel >= 0) { g.rel += realDt * this.timeScale; r = 1 - Math.min(1, g.rel / Math.max(g.releaseT, 1e-3)); }
      const s = a * a * (3 - 2 * a), rr = r * r * (3 - 2 * r);
      g.env = s * rr;
      if (g.rel >= 0 && r <= 0) this.grades.splice(i, 1);
    }
    for (let i = this.distortions.length - 1; i >= 0; i--) if ((this.distortions[i].t += realDt * this.timeScale) >= this.distortions[i].dur) this.distortions.splice(i, 1);
    if (this._zoom) { this._zoom.t += realDt * this.timeScale; if (this._zoom.t > this._zoom.inT + this._zoom.hold + this._zoom.outT) this._zoom = null; }
    if (this._sflash) {
      const f = this._sflash;
      f.t += realDt * this.timeScale;
      const k = f.t / f.dur;
      this._flashQuad.material.uniforms.uI.value = k >= 1 ? 0 : f.peak * (1 - k * k);
      this._flashQuad.visible = k < 1;
      if (k >= 1) this._sflash = null;
    }
    let scale = this.timeScale;
    if (this._slow) {
      const S = this._slow;
      S.t += realDt;
      const k = S.t / S.seconds;
      const ease = k < 0.66 ? 1 : 1 - (k - 0.66) / 0.34;
      scale *= 1 - (1 - S.scale) * Math.max(0, ease);
      if (k >= 1) this._slow = null;
    }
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
    this.lightPool?.update(dt);
  }

  /** Drop every particle and stop every emitter (meshes in flight finish on their own). */
  clear() {
    for (const k in this.layers) {
      this.layers[k].count = 0;
      this.layers[k].mesh.geometry.instanceCount = 0;
    }
    this.emitters.forEach((e) => e.stop());
    this.emitters = [];
  }

  get particleCount() {
    let n = 0;
    for (const k in this.layers) n += this.layers[k].count;
    return n;
  }
}
