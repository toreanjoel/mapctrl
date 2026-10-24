// Glow: every bright thing the shot makes, in one draw call.
//
// A glow is a capsule of light between two points, turned to face the camera: a white-hot core inside a
// soft halo of its own colour, with a width at each end so a tracer can taper to nothing behind its head.
// With both ends at one point it is a round spark. The bolt's head, its trail, the motes a charge pulls
// in, the sparks of a hit and the embers that drift off it are all this one shape, drawn as instances of
// a single quad — so a full-charge volley into a wall costs one draw call however much it throws.
//
// Two kinds of entry. A STROKE is drawn this frame only: the bolts call it from their own update with
// wherever the bolt is now. A PARTICLE is handed out once and flies on its own — velocity, drag, gravity,
// an optional swirl round a moving centre — and is drawn as a streak from where it is back along where it
// came from, so a fast spark reads as a line and a slow ember as a dot.

import * as THREE from 'three';

const glowVertex = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  // Width at the start, width at the end, and how much of the core burns white.
  attribute vec3 aWidth;
  attribute vec4 aColor;

  varying vec4 vColor;
  varying vec2 vLocal;
  varying vec3 vWidth;
  varying float vLength;

  void main() {
    vec4 a = modelViewMatrix * vec4( aStart, 1.0 );
    vec4 b = modelViewMatrix * vec4( aEnd, 1.0 );
    vec2 axis = b.xy - a.xy;
    float len = length( axis );
    vec2 dir = len > 0.0001 ? axis / len : vec2( 1.0, 0.0 );
    vec2 side = vec2( -dir.y, dir.x );
    float wide = max( aWidth.x, aWidth.y );
    // position.x picks the end, position.y the side; each end is pushed out by the width so the
    // capsule's round caps fit inside the quad.
    float cap = ( position.x * 2.0 - 1.0 ) * wide;
    vec4 at = mix( a, b, position.x );
    at.xy += dir * cap + side * position.y * wide;
    vLocal = vec2( position.x * len + cap, position.y * wide );
    vLength = len;
    vWidth = aWidth;
    vColor = aColor;
    gl_Position = projectionMatrix * at;
  }
`;

const glowFragment = /* glsl */ `
  varying vec4 vColor;
  varying vec2 vLocal;
  varying vec3 vWidth;
  varying float vLength;

  void main() {
    float t = vLength > 0.0001 ? clamp( vLocal.x / vLength, 0.0, 1.0 ) : 0.0;
    float w = max( mix( vWidth.x, vWidth.y, t ), 0.0001 );
    float outside = vLocal.x < 0.0 ? -vLocal.x : max( 0.0, vLocal.x - vLength );
    float d = length( vec2( outside, vLocal.y ) ) / w;
    if ( d >= 1.0 ) discard;
    float halo = ( 1.0 - d ) * ( 1.0 - d );
    float core = smoothstep( 0.45, 0.0, d ) * vWidth.z;
    vec3 colour = vColor.rgb * halo + vec3( 1.0 ) * core;
    gl_FragColor = vec4( colour * vColor.a, 1.0 );
  }
`;

// An orbiting particle never closes in tighter than this, in metres, and its tail is this many strokes.
const ORBIT_MIN = 0.16;
const ORBIT_SEGMENTS = 4;

export function createGlow(scene, capacity = 1200) {
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3),
  );
  quad.setIndex([0, 1, 2, 0, 2, 3]);

  function attribute(name, size) {
    const data = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
    data.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute(name, data);
    return data;
  }
  const start = attribute('aStart', 3);
  const end = attribute('aEnd', 3);
  const width = attribute('aWidth', 3);
  const color = attribute('aColor', 4);
  quad.instanceCount = 0;

  const material = new THREE.ShaderMaterial({
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.name = 'glow';
  // The quad is built in the vertex shader from points anywhere in the room; there is no bound to test.
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);

  let count = 0;

  // One capsule this frame. `rgb` is a THREE.Color or anything with r, g, b; values past 1 feed the bloom.
  function stroke(ax, ay, az, bx, by, bz, widthA, widthB, rgb, alpha = 1, hot = 0) {
    if (count >= capacity || alpha <= 0.002) return;
    const i = count++;
    const at = i * 3;
    start.array[at] = ax;
    start.array[at + 1] = ay;
    start.array[at + 2] = az;
    end.array[at] = bx;
    end.array[at + 1] = by;
    end.array[at + 2] = bz;
    width.array[at] = widthA;
    width.array[at + 1] = widthB;
    width.array[at + 2] = hot;
    const tint = i * 4;
    color.array[tint] = rgb.r;
    color.array[tint + 1] = rgb.g;
    color.array[tint + 2] = rgb.b;
    color.array[tint + 3] = alpha;
  }

  function dot(x, y, z, size, rgb, alpha = 1, hot = 0) {
    stroke(x, y, z, x, y, z, size, size, rgb, alpha, hot);
  }

  // The particles, preallocated: a burst takes the oldest slot when the pool is full rather than growing.
  const pool = Array.from({ length: Math.floor(capacity * 0.6) }, () => ({
    alive: false,
    x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0,
    age: 0, life: 1, size: 0.05, sizeEnd: 0, stretch: 1, alpha: 1, hot: 0,
    drag: 0, gravity: 0, floor: true,
    rgb: new THREE.Color(),
    around: null, aroundY: 0, spin: 0, pull: 0,
    orbitR: 0, orbitR0: 0, orbitA: 0, orbitW: 0,
  }));
  let turn = 0;

  // One particle. `around` is a point it orbits ({ x, z }, read live, so it can follow a body), `spin`
  // its turn in radians a second and `pull` how fast its orbit shrinks.
  function emit({
    x, y, z, vx = 0, vy = 0, vz = 0, life = 0.4, size = 0.05, sizeEnd = 0, stretch = 1,
    color: rgb, alpha = 1, hot = 0.6, drag = 0, gravity = 0, floor = true,
    around = null, spin = 0, pull = 0,
  }) {
    let p = null;
    for (let k = 0; k < pool.length; k += 1) {
      const candidate = pool[(turn + k) % pool.length];
      if (!candidate.alive) {
        p = candidate;
        turn = (turn + k + 1) % pool.length;
        break;
      }
    }
    if (!p) {
      p = pool[turn];
      turn = (turn + 1) % pool.length;
    }
    p.alive = true;
    p.x = p.px = x;
    p.y = p.py = y;
    p.z = p.pz = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = Math.max(0.02, life);
    p.size = size;
    p.sizeEnd = sizeEnd;
    p.stretch = stretch;
    p.alpha = alpha;
    p.hot = hot;
    p.drag = drag;
    p.gravity = gravity;
    p.floor = floor;
    p.rgb.copy(rgb);
    p.around = around;
    p.spin = spin;
    p.pull = pull;
    if (around) {
      p.orbitR = Math.hypot(x - around.x, z - around.z);
      p.orbitA = Math.atan2(z - around.z, x - around.x);
      p.orbitR0 = Math.max(ORBIT_MIN, p.orbitR);
      p.orbitW = spin;
    }
    return p;
  }

  // An orbiting particle's tail, laid back along its own spiral in ORBIT_SEGMENTS short strokes that
  // narrow and fade to nothing, so a wind line is a curl and not a straight stroke off a curve.
  function orbitTail(p, dt, size, fade) {
    const back = dt * Math.max(1, p.stretch);
    const grow = Math.exp(p.pull * back / ORBIT_SEGMENTS);
    let ax = p.x;
    let ay = p.y;
    let az = p.z;
    let r = p.orbitR;
    for (let k = 1; k <= ORBIT_SEGMENTS; k += 1) {
      const a = p.orbitA - p.orbitW * back * (k / ORBIT_SEGMENTS);
      r = Math.min(p.orbitR0, r * grow);
      const bx = p.around.x + Math.cos(a) * r;
      const bz = p.around.z + Math.sin(a) * r;
      const by = p.y - p.vy * back * (k / ORBIT_SEGMENTS);
      const head = 1 - (k - 1) / ORBIT_SEGMENTS;
      const tail = 1 - k / ORBIT_SEGMENTS;
      stroke(ax, ay, az, bx, by, bz, size * head, size * tail, p.rgb, p.alpha * fade * (0.5 + 0.5 * head), p.hot * fade);
      ax = bx;
      ay = by;
      az = bz;
    }
  }

  // Moves every particle and lays its streak for this frame. A particle with `around` turns about that
  // point and closes in on it, which is the charge's inward spiral; the rest fly straight with drag.
  function update(dt) {
    if (dt <= 0) return;
    for (const p of pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      p.pz = p.z;
      if (p.around) {
        // Held as a radius and an angle about the centre. The orbit tightens, but never below a hand's
        // width, and it turns faster as it tightens — a vortex keeps its spin — so a mote whips round at
        // the end instead of running out of turn and rising as a straight stick. The climb eases off
        // with the turn so the last of it is spent circling.
        p.orbitR = Math.max(ORBIT_MIN, p.orbitR * Math.exp(-p.pull * dt));
        p.orbitW = p.spin * Math.min(3, p.orbitR0 / p.orbitR);
        p.orbitA += p.orbitW * dt;
        p.x = p.around.x + Math.cos(p.orbitA) * p.orbitR;
        p.z = p.around.z + Math.sin(p.orbitA) * p.orbitR;
        p.y += p.vy * dt * (1 - 0.6 * (p.age / p.life));
        const t = p.age / p.life;
        const fade = (1 - t) * (1 - t);
        const size = p.size + (p.sizeEnd - p.size) * t;
        orbitTail(p, dt, size, fade);
        continue;
      } else {
        const keep = Math.exp(-p.drag * dt);
        p.vx *= keep;
        p.vz *= keep;
        p.vy = p.vy * keep - p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        // A spark that reaches the floor skids along it instead of sinking through.
        if (p.floor && p.y < 0.02) {
          p.y = 0.02;
          p.vy = Math.abs(p.vy) * 0.3;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
      }
      const t = p.age / p.life;
      const fade = (1 - t) * (1 - t);
      const size = p.size + (p.sizeEnd - p.size) * t;
      // The tail runs back along the last step, stretched: a fast spark is a line, a slow one a dot.
      const tx = p.x + (p.px - p.x) * p.stretch;
      const ty = p.y + (p.py - p.y) * p.stretch;
      const tz = p.z + (p.pz - p.z) * p.stretch;
      stroke(p.x, p.y, p.z, tx, ty, tz, size, size * 0.35, p.rgb, p.alpha * fade, p.hot * fade);
    }
  }

  // Hands the frame's capsules to the GPU and starts the next frame empty. Called once, after every
  // system has drawn its strokes and before the frame renders.
  function flush() {
    quad.instanceCount = count;
    if (count > 0) {
      for (const data of [start, end, width, color]) {
        data.clearUpdateRanges?.();
        data.addUpdateRange?.(0, count * data.itemSize);
        data.needsUpdate = true;
      }
    }
    count = 0;
  }

  return {
    mesh,
    stroke,
    dot,
    emit,
    update,
    flush,
    get live() {
      let n = 0;
      for (const p of pool) if (p.alive) n += 1;
      return n;
    },
  };
}
