import * as THREE from 'three';
import { TAU, pick, curve, gradient } from './curves.js';

const _off = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _org = new THREE.Vector3();
const _q = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);

function randomUnit(out) {
  const z = Math.random() * 2 - 1;
  const a = Math.random() * TAU;
  const r = Math.sqrt(1 - z * z);
  return out.set(r * Math.cos(a), z, r * Math.sin(a));
}

function coneDir(out, axis, angle) {
  const cosA = Math.cos(angle);
  const z = cosA + Math.random() * (1 - cosA);
  const phi = Math.random() * TAU;
  const s = Math.sqrt(1 - z * z);
  out.set(s * Math.cos(phi), s * Math.sin(phi), z);
  _q.setFromUnitVectors(Z, axis);
  return out.applyQuaternion(_q);
}

/** Pre-compiles a particle definition once; it is then shared by every particle it spawns. */
export function compileParticle(p) {
  if (p._compiled) return p;
  p._life = () => pick(p.life ?? 1);
  p._sizeBase = () => pick(p.size ?? 0.2);
  p._rotVel = () => pick(p.rotVel ?? 0);
  p._size = curve(p.sizeCurve, 1);
  p._alpha = curve(p.alpha ?? [[0, 1], [1, 0]]);
  p._color = gradient(p.color);
  p._compiled = true;
  return p;
}

/**
 * Spawns particles into a layer, either in bursts or at a rate.
 *
 * Options:
 *   layer     'glow' | 'spark' | 'flame' | 'smoke' (or your own registered layer)
 *   follow    Object3D to track, or a Vector3 for a fixed spot
 *   offset    Vector3 added to the followed position
 *   rate      particles per second while alive
 *   burst     particles emitted immediately
 *   duration  seconds of rate emission (default: until stop())
 *   shape     { type: 'point'|'sphere'|'shell'|'disc'|'ring', radius }
 *   velocity  { mode: 'radial'|'cone'|'none', dir, angle, speed, up, flat, hemisphere }
 *   inherit   fraction of the emitter's own velocity given to particles
 *   particle  { life, size, sizeCurve, color, intensity, alpha, drag, gravity,
 *               turbulence, rotVel, collide, bounce }
 *
 * Rate emission is sub-frame interpolated along the emitter's path, so trails stay
 * continuous even when a projectile moves several meters per frame.
 */
export class Emitter {
  constructor(vfx, o) {
    this.vfx = vfx;
    this.o = o;
    this.layer = vfx.layers[o.layer];
    if (!this.layer) throw new Error(`Unknown VFX layer "${o.layer}"`);
    this.particle = compileParticle(o.particle ?? {});
    this.rate = o.rate ?? 0;
    this.duration = o.duration ?? (this.rate > 0 ? Infinity : 0);
    this.age = 0;
    this.acc = 0;
    this.stopped = false;
    this.target = o.follow ?? null;
    this.axis = new THREE.Vector3(0, 1, 0);
    if (o.velocity?.dir) this.setDirection(o.velocity.dir);
    this.prev = new THREE.Vector3();
    this.cur = new THREE.Vector3();
    this.emitterVel = new THREE.Vector3();
    this._readPos(this.cur);
    this.prev.copy(this.cur);
    if (o.burst) this.burst(o.burst);
  }

  setDirection(d) {
    if (Array.isArray(d)) this.axis.set(d[0], d[1], d[2]);
    else this.axis.copy(d);
    if (this.axis.lengthSq() < 1e-8) this.axis.set(0, 1, 0);
    this.axis.normalize();
    return this;
  }

  _readPos(out) {
    const t = this.target;
    if (t?.isObject3D) t.getWorldPosition(out);
    else if (t) out.copy(t);
    else out.set(0, 0, 0);
    if (this.o.offset) out.add(this.o.offset);
    return out;
  }

  burst(n) {
    for (let i = 0; i < n; i++) this._emit(this.cur, 0);
  }

  stop() {
    this.stopped = true;
  }

  _emit(origin, preAge) {
    const o = this.o;
    const sh = o.shape;
    const v = o.velocity ?? {};
    const r = sh?.radius ?? 0;
    _off.set(0, 0, 0);
    switch (sh?.type) {
      case 'sphere': randomUnit(_off).multiplyScalar(r * Math.cbrt(Math.random())); break;
      case 'shell': randomUnit(_off).multiplyScalar(r); break;
      case 'disc': {
        const a = Math.random() * TAU, rr = r * Math.sqrt(Math.random());
        _off.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        break;
      }
      case 'ring': {
        const a = Math.random() * TAU;
        _off.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        break;
      }
      case 'segment': {
        // anywhere along origin → sh.to (world space), with a disc of jitter around the line
        const k = Math.random(), a = Math.random() * TAU, rr = r * Math.sqrt(Math.random());
        _off.set(sh.to.x - origin.x, 0, sh.to.z - origin.z).multiplyScalar(k);
        _off.x += Math.cos(a) * rr;
        _off.z += Math.sin(a) * rr;
        break;
      }
    }

    if (v.mode === 'radial') {
      if (_off.lengthSq() > 1e-8) _dir.copy(_off);
      else randomUnit(_dir);
      if (v.flat) _dir.y = 0;
      if (v.hemisphere) _dir.y = Math.abs(_dir.y);
      if (_dir.lengthSq() < 1e-8) randomUnit(_dir).setY(0);
      _dir.normalize();
    } else if (v.mode === 'cone') {
      coneDir(_dir, this.axis, v.angle ?? 0);
    } else {
      _dir.set(0, 0, 0);
    }

    _vel.copy(_dir).multiplyScalar(pick(v.speed ?? 0));
    if (v.up) _vel.y += pick(v.up);
    if (o.inherit) _vel.addScaledVector(this.emitterVel, o.inherit);

    _tmp.copy(origin).add(_off);
    this.layer.spawn(this.particle, _tmp.x, _tmp.y, _tmp.z, _vel.x, _vel.y, _vel.z, preAge);
  }

  /** Returns false once the emitter is finished (its particles keep living in the layer). */
  update(dt) {
    this.prev.copy(this.cur);
    this._readPos(this.cur);
    if (dt > 0) this.emitterVel.subVectors(this.cur, this.prev).divideScalar(dt);
    this.age += dt;
    if (!this.stopped && this.rate > 0 && this.age <= this.duration) {
      this.acc += this.rate * dt;
      const n = Math.floor(this.acc);
      this.acc -= n;
      for (let i = 0; i < n; i++) {
        const f = (i + Math.random()) / n;
        _org.lerpVectors(this.prev, this.cur, f);
        this._emit(_org, (1 - f) * dt);
      }
    }
    return !(this.stopped || this.age >= this.duration);
  }
}
