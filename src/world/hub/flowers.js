// Task 5: wildflowers between the blades.
//
// A separate instanced layer from the grass, as the brief asks, but standing at blade height and sharing the
// blades' gust field, so a gust crosses the field and the heads in one motion. Each flower is a thin stem
// with two small leaves, eight cupped petals and a raised centre; the colours are the hub reference's mix —
// mostly cream, then gold and orange, a few pink-red. They carpet the summit, thickest along the path, never
// on the stones or past the lip. One draw call.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';
import { heightAt } from './groundShape.js';
import { pavedAt, pavedDepth } from './layout.js';
import { HUB_WIND_GLSL, attachHubWind } from './windlink.js';

// One flower, one unit tall: a stem, two leaves, eight cupped petals and a raised centre. About thirty
// triangles, so a drift of a few thousand is one draw call and nothing much.
function flowerGeometry() {
  const position = [];
  const color = [];
  const index = [];
  const push = (x, y, z, r, g, b) => {
    position.push(x, y, z);
    color.push(r, g, b);
    return position.length / 3 - 1;
  };
  const stemTop = 0.86;
  const white = [0.95, 0.95, 0.92];
  const green = [0.36, 0.44, 0.2];

  // The stem: a narrow quad, dark at the root.
  const s0 = push(-0.012, 0, 0, green[0] * 0.7, green[1] * 0.7, green[2] * 0.7);
  const s1 = push(0.012, 0, 0, green[0] * 0.7, green[1] * 0.7, green[2] * 0.7);
  const s2 = push(0.008, stemTop, 0, green[0], green[1], green[2]);
  const s3 = push(-0.008, stemTop, 0, green[0], green[1], green[2]);
  index.push(s0, s1, s2, s0, s2, s3);

  // Two leaves, low on the stem, as small horizontal diamonds.
  for (const side of [-1, 1]) {
    const y = 0.28;
    const a = push(0, y, 0, green[0], green[1], green[2]);
    const b = push(side * 0.16, y + 0.05, 0.05, green[0] * 1.2, green[1] * 1.2, green[2]);
    const c = push(side * 0.1, y + 0.02, 0.12, green[0], green[1], green[2] * 0.9);
    index.push(a, b, c);
  }

  // Eight petals, cupped: a ring of quads angled up from the head.
  const head = stemTop;
  const petals = 8;
  for (let i = 0; i < petals; i += 1) {
    const angle = (i / petals) * Math.PI * 2;
    const next = ((i + 1) / petals) * Math.PI * 2;
    const inner = 0.035;
    const outer = 0.15;
    const lift = 0.06;
    const at = (radius, turn, y, shadeAt) => {
      const x = Math.cos(turn) * radius;
      const z = Math.sin(turn) * radius;
      return push(x, y, z, white[0] * shadeAt, white[1] * shadeAt, white[2] * shadeAt);
    };
    const a = at(inner, angle, head, 1.0);
    const b = at(inner, next, head, 1.0);
    const c = at(outer, next, head + lift, 1.12);
    const d = at(outer, angle, head + lift, 1.12);
    index.push(a, b, c, a, c, d);
  }

  // The raised centre: a small eight-sided dome, darker than the petals.
  const centreY = head + 0.075;
  const core = push(0, centreY + 0.05, 0, 0.72, 0.5, 0.18);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const next = ((i + 1) / 8) * Math.PI * 2;
    const a = push(Math.cos(angle) * 0.045, centreY, Math.sin(angle) * 0.045, 0.8, 0.58, 0.2);
    const b = push(Math.cos(next) * 0.045, centreY, Math.sin(next) * 0.045, 0.8, 0.58, 0.2);
    index.push(a, b, core);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.name = 'hub-flower';
  return geometry;
}

export function createFlowers({ seed = 5521 } = {}) {
  const cfg = CFG.hub?.flowers ?? {};
  const rand = SEED.random(seed);
  const count = Math.max(0, Math.round(cfg.count ?? 2400));
  const size = Number(cfg.size ?? 1);
  const colours = COLORS();
  const gold = shade(cfg.gold ?? '#F2B630');
  const cream = shade(cfg.cream ?? '#F4F1E8');
  const orange = shade(cfg.orange ?? '#E8913A');
  const pink = shade(cfg.pink ?? '#D8606E');
  const driftSize = Number(cfg.drift ?? 5.5);

  // The reference carpets the meadow: flowers everywhere in the grass, thickest in the band along the path
  // and round the forecourt, thinning a little in broad patches (`drift` metres across) but never leaving
  // the turf bare. Distance from the paving is what weights them.
  const radius = Number(CFG.hub?.ground?.radius ?? 27);
  const weightAt = (x, z) => {
    const fromStone = -pavedDepth(x, z);
    const band = 1 - SEED.smoothstep(1.0, 6.0, fromStone);
    const patch = SEED.noise2(x / driftSize, z / driftSize, 771);
    return (0.42 + 0.58 * band) * (0.45 + 0.55 * SEED.smoothstep(0.2, 0.7, patch));
  };

  const geometry = flowerGeometry();
  const material = toonVertex({ name: 'hub-flower', side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    attachHubWind(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HUB_WIND_GLSL}\nattribute float aPhase;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // The head bends at the tip, the stem barely moves: the same bend the blades have. The offset is
        // worked out in the world, where the wind blows, and turned back through the flower's own spin and
        // size, or every flower would lean whichever way its random turn happened to point.
        mat3 flowerFrame = mat3( modelMatrix ) * mat3( instanceMatrix );
        vec3 flowerBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        float flowerTall = length( flowerFrame[ 1 ] );
        float flowerWhip = clamp( position.y, 0.0, 1.0 );
        transformed += inverse( flowerFrame ) * hubWindOffset( flowerBase, flowerWhip, aPhase, 0.012, flowerTall );`,
      );
  };
  material.customProgramCacheKey = () => 'hub-flower';

  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
  mesh.name = 'hub-flowers';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count)), 1);
  geometry.setAttribute('aPhase', phase);

  const dummy = new THREE.Object3D();
  let placed = 0;
  let tries = 0;
  const budget = count * 40 + 500;
  while (placed < count && tries < budget) {
    tries += 1;
    const angle = rand.between(0, Math.PI * 2);
    const distance = radius * Math.sqrt(rand.next());
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    if (rand.next() > weightAt(x, z)) continue;
    // Never on the stones, never past the lip; the band just off the paving is where they gather.
    const ground = heightAt(x, z);
    if (ground === null) continue;
    if (pavedAt(x, z, 0.35)) continue;
    const scale = size * rand.between(0.8, 1.25);
    dummy.position.set(x, ground + 0.01, z);
    dummy.rotation.set(0, rand.between(0, Math.PI * 2), 0);
    dummy.scale.set(scale, scale * rand.between(0.85, 1.2), scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    phase.array[placed] = rand.between(0, Math.PI * 2);
    // The reference's mix: mostly white, then gold and orange, and a few pink-red.
    const roll = rand.next();
    const orangeShare = Number(cfg.orangeShare ?? 0.22);
    const pinkShare = Number(cfg.pinkShare ?? 0.16);
    const colour = roll < orangeShare ? orange : roll < orangeShare + pinkShare ? pink : roll < orangeShare + pinkShare + 0.22 ? gold : cream;
    mesh.setColorAt(placed, colour.clone().multiplyScalar(0.92 + rand.between(0, 0.16)));
    placed += 1;
  }
  // Unused instances are collapsed to nothing rather than left at the origin.
  for (let i = placed; i < Math.max(1, count); i += 1) {
    dummy.position.set(0, -100, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  phase.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.count = Math.max(1, count);

  const group = new THREE.Group();
  group.name = 'hub-flowers';
  group.add(mesh);
  // Off by default, as the spec says: a panel toggle turns the drift on.
  group.visible = Boolean(cfg.enabled);

  return {
    group,
    mesh,
    setEnabled(on) {
      group.visible = Boolean(on);
    },
    stats: {
      triangles: triangleCount(geometry) * placed,
      perFlower: triangleCount(geometry),
      flowers: placed,
      requested: count,
      drawCalls: 1,
      enabled: Boolean(cfg.enabled),
    },
  };
}
