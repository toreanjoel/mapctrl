import * as THREE from 'three';
import { fx, SPACE } from './space.js';
import { TAU, pick, curve, gradient } from './curves.js';
import { STYLE } from './style.js';
const LOOSE = STYLE.uLoose;

const _sv = new THREE.Vector3();
function collectMeshes(obj) {
  const out = [];
  obj?.traverse((m) => { if ((m.isMesh || m.isSkinnedMesh) && !m.userData.vfx && m.geometry?.attributes?.position && m.visible !== false) out.push(m); });
  return out;
}
const _off = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _org = new THREE.Vector3();
const _tmp2 = new THREE.Vector3();
const _cr = new THREE.Vector3(), _cf = new THREE.Vector3();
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
  // sizeVar: extra spread on top of the size range (0 none … 1 a few big, many small), and the
  // global looseness adds some of its own, so particles in one burst never all match
  p._sizeBase = () => {
    const v = (p.sizeVar ?? 0) + LOOSE.value * 0.35;
    const k = v > 0 ? Math.exp((Math.random() * Math.random() - 0.3) * v * 1.6) : 1;
    return pick(p.size ?? 0.2) * k;
  };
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
 *   velocity  { mode: 'radial'|'cone'|'swirl'|'none', dir, angle, speed, up, flat, hemisphere }
 *             (swirl: round the emitter's centre, `spin` ±1 for the way it turns, `inward` 0..1 lean to the middle)
 *   inherit   fraction of the emitter's own velocity given to particles
 *   orbit     { radius, speed (turns/s), bob, spread } – particles circle the followed point
 *             (rings of motes, stun stars, orbiting shards); they keep orbiting as it moves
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
    if (o.orbit) {
      // each emitter with an orbit gets its own particle definition that carries the live centre
      this.particle = { ...this.particle, orbit: { radius: 0.6, speed: 0.8, bob: 0.1, spread: 0.25, ...o.orbit }, _oc: new THREE.Vector3() };
    }
    this.rate = o.rate ?? 0;
    this.duration = o.duration ?? (this.rate > 0 || o.orbit ? Infinity : 0); // orbits stay alive so their centre keeps following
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
    if (t?.isObject3D) fx(t.getWorldPosition(out));
    else if (t) out.copy(t);
    else out.set(0, 0, 0);
    if (this.o.offset) out.add(this.o.offset);
    return out;
  }

  burst(n) {
    for (let i = 0; i < n; i++) this._emit(this.cur, 0);
  }

  /** Stop emitting. kill: also remove the particles already out (orbits, held motes). */
  stop(kill = this.o.killOnStop) {
    this.stopped = true;
    if (kill) this.layer.killCfg(this.particle);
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
      case 'silhouette': {
        // on the visible outline of a body from the camera: left/right edges at a random height,
        // and some across the top of the head. Particles hug the silhouette from any view.
        const cam = this.vfx.camera;
        if (cam) _cr.setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize(); else _cr.set(1, 0, 0);
        if (cam) _cf.setFromMatrixColumn(cam.matrixWorld, 2).setY(0).normalize(); else _cf.set(0, 0, 1);
        const h = sh.height ?? 1.6, y0 = sh.y0 ?? 0.05, rf = Math.random();
        if (rf < (sh.front ?? 0)) {
          // in FRONT of the feet (toward the camera): low flames / dust over the feet give depth
          const k = Math.random() * 2 - 1;
          _off.copy(_cr).multiplyScalar(k * r * 0.85).addScaledVector(_cf, r * (0.8 + Math.random() * 0.25)).add(_dir.set(0, y0, 0));
        } else if (rf < (sh.front ?? 0) + (sh.top ?? 0.12)) {
          const k = Math.random() * 2 - 1;
          _off.copy(_cr).multiplyScalar(k * r * 0.8).add(_dir.set(0, h * (0.92 + 0.08 * (1 - k * k)), 0));
        } else {
          const side = Math.random() < 0.5 ? -1 : 1;
          const y = y0 + (h - y0) * Math.pow(Math.random(), sh.bias ?? 1.2);
          // just OUTSIDE the outline (inside it the body would hide them); narrow: how much a body
          // tapers at the feet and head (0 = straight sides like a pillar, ~0.25 a humanoid)
          const wid = r * (1 - (sh.narrow ?? 0.12) * (1 - Math.sin(Math.PI * Math.min(1, y / h))));
          _off.copy(_cr).multiplyScalar(side * wid * (1.0 + Math.random() * 0.15)).add(_dir.set(0, y, 0));
          // depth: mostly a little in front of the edge (over it), some just behind it (wrapping round)
          _off.addScaledVector(_cf, r * (Math.random() * 0.8 - 0.25));
        }
        break;
      }
      case 'surface': {
        // on the model itself: a random vertex of its meshes, skinned (posed this frame), in world space.
        // shape: { type: 'surface', object, minY?, maxY? (fractions of the body's height, 0 feet) }
        const ms = sh._meshes ??= collectMeshes(sh.object);
        if (!ms.length) break;
        for (let tries = 0; tries < 4; tries++) {
          const m = ms[(Math.random() * ms.length) | 0], n = m.geometry.attributes.position.count;
          m.getVertexPosition((Math.random() * n) | 0, _sv);
          fx(m.localToWorld(_sv));
          if (sh.minY === undefined && sh.maxY === undefined) break;
          const h = sh.height ?? 1.6, y = (_sv.y - origin.y) / h;
          if (y >= (sh.minY ?? -1) && y <= (sh.maxY ?? 2)) break;
        }
        _off.copy(_sv).sub(origin);
        break;
      }
      case 'line': {
        // anywhere along origin → sh.to (an Object3D or a Vector3, in 3D), e.g. along a blade
        const to = sh.to?.isObject3D ? fx(sh.to.getWorldPosition(_tmp2)) : sh.to;
        if (to) {
          const k = (sh.from ?? 0) + Math.random() * ((sh.span ?? 1) - (sh.from ?? 0));
          _off.subVectors(to, origin).multiplyScalar(k);
          if (r > 0) _off.add(randomUnit(_dir).multiplyScalar(r * Math.random()));
        }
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
    } else if (v.mode === 'swirl') {
      // round the centre (counter-clockwise seen from above; spin -1 the other way), leaning in by `inward`
      const l = Math.hypot(_off.x, _off.z) || 1, k = v.spin ?? 1;
      _dir.set((-_off.z / l) * k - (_off.x / l) * (v.inward ?? 0), 0, (_off.x / l) * k - (_off.z / l) * (v.inward ?? 0)).normalize();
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
    if (this.particle.orbit) this.particle._oc.copy(this.cur);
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
