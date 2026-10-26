// Task 2: the rock the summit stands on, falling away under the turf lip until the fog takes it.
//
// The shape is the brief's own method: many convex chunks, each a block cut by a dozen planes, fused into
// one distance field and meshed as a single surface (naive surface nets on a regular grid), then every
// piece not connected to the main mass dropped. Nothing is stuck on and nothing floats, because there is
// only ever one surface.
//
// The rock is then dressed per vertex: earth draped over the top and thinning into the crevices below,
// lighter stone at the top and darker, cooler stone going down, moss and a few red leaves on upward
// ledges. It is one mesh and one draw call.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { edgeRadius, heightAt } from './groundShape.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';

function cliffSettings() {
  const hub = CFG.hub?.cliff ?? {};
  return {
    seed: Number(hub.seed ?? 4271),
    cell: Number(hub.cell ?? 1.05),
    chunks: Math.round(hub.chunks ?? 72),
    layers: Math.round(hub.layers ?? 5),
    smooth: Number(hub.smooth ?? 0.55),
    soilDepth: Number(hub.soilDepth ?? 2.6),
    depth: Number(hub.depth ?? 34),
  };
}

// The support distance of an ellipsoid along a direction: how far a plane in that direction has to cut.
function support(nx, ny, nz, sx, sy, sz) {
  return Math.sqrt((nx * sx) ** 2 + (ny * sy) ** 2 + (nz * sz) ** 2);
}

// A convex chunk: a lumpy ellipsoid cut by planes. One entry per plane, as n·p <= d.
function cutChunk({ x, y, z, sx, sy, sz, planes, rand }) {
  const list = [];
  // Fibonacci directions, jittered, so the cuts are not a regular pattern.
  for (let i = 0; i < planes; i += 1) {
    const k = i + 0.5;
    const phi = Math.acos(1 - (2 * k) / planes);
    const theta = Math.PI * (1 + Math.sqrt(5)) * k;
    let nx = Math.cos(theta) * Math.sin(phi) + rand.signed(0.16);
    let ny = Math.cos(phi) + rand.signed(0.16);
    let nz = Math.sin(theta) * Math.sin(phi) + rand.signed(0.16);
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    const d = support(nx, ny, nz, sx, sy, sz) * (0.66 + rand.between(0, 0.42));
    list.push({ nx, ny, nz, d: Math.max(0.25, d) });
  }
  const radius = Math.max(...list.map((plane) => plane.d));
  return { x, y, z, planes: list, radius };
}

// How deep inside (negative) or outside (positive) a chunk a point is: the furthest plane it is past.
function chunkDistance(chunk, px, py, pz) {
  const dx = px - chunk.x;
  const dy = py - chunk.y;
  const dz = pz - chunk.z;
  let best = -Infinity;
  for (let i = 0; i < chunk.planes.length; i += 1) {
    const plane = chunk.planes[i];
    const value = plane.nx * dx + plane.ny * dy + plane.nz * dz - plane.d;
    if (value > best) best = value;
  }
  return best;
}

function smoothMin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// The chunks in a ring round the lip, widening and flattening toward the top and turning tall and
// vertical lower down, so the face is never a straight wall.
function buildChunks(config, rand) {
  const chunks = [];
  const segments = config.chunks;
  const layers = config.layers;
  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2 + rand.signed(0.02);
    const radius = edgeRadius(theta);
    for (let layer = 0; layer < layers; layer += 1) {
      const f = layers > 1 ? layer / (layers - 1) : 0;
      const drop = 1.3 + f * (config.depth - 1.3);
      const out = 0.2 + f * 1.7;
      const wide = 5.2 - f * 0.9;
      const tall = 3.0 + f * 2.6;
      const at = radius + out;
      const x = Math.cos(theta) * at + rand.signed(1.2);
      const z = Math.sin(theta) * at + rand.signed(1.2);
      chunks.push(
        cutChunk({
          x,
          y: -drop + rand.signed(0.5),
          z,
          sx: wide * (0.8 + rand.between(0, 0.5)),
          sy: tall * (0.8 + rand.between(0, 0.45)),
          sz: wide * (0.8 + rand.between(0, 0.5)),
          planes: 10 + (i + layer) % 5,
          rand,
        }),
      );
    }
  }
  return chunks;
}

// The field: chunks fused, and the rock cut off under the turf so it never pokes through the summit.
function fieldAt(chunks, k, x, y, z, ground) {
  let value = Infinity;
  let nearest = null;
  let nearestDistance = Infinity;
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    const dx = x - chunk.x;
    const dy = y - chunk.y;
    const dz = z - chunk.z;
    if (dx * dx + dy * dy + dz * dz > (chunk.radius + k + 2) ** 2) continue;
    const d = chunkDistance(chunk, x, y, z);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = chunk;
    }
    value = value === Infinity ? d : smoothMin(value, d, k);
  }
  if (!nearest) return Infinity;
  // Under the summit's own top the rock is cut back, so the turf is the summit's surface.
  const top = heightAt(x, z, ground);
  if (top !== null) value = Math.max(value, y - (top - 0.55));
  return value;
}

// Naive surface nets: one vertex a cell, one quad an edge crossing. Quads come out as two triangles.
function surfaceNets(values, nx, ny, nz, cell, origin) {
  const index = (x, y, z) => x + nx * (y + ny * z);
  const cellVertex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cellIndex = (x, y, z) => x + (nx - 1) * (y + (ny - 1) * z);
  const positions = [];
  const corners = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  for (let z = 0; z < nz - 1; z += 1) {
    for (let y = 0; y < ny - 1; y += 1) {
      for (let x = 0; x < nx - 1; x += 1) {
        const v = new Array(8);
        let masked = false;
        let negatives = 0;
        for (let c = 0; c < 8; c += 1) {
          const corner = corners[c];
          const value = values[index(x + corner[0], y + corner[1], z + corner[2])];
          if (Number.isNaN(value)) {
            masked = true;
            break;
          }
          v[c] = value;
          if (value < 0) negatives += 1;
        }
        if (masked || negatives === 0 || negatives === 8) continue;

        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (let e = 0; e < 12; e += 1) {
          const a = edges[e][0];
          const b = edges[e][1];
          if ((v[a] < 0) === (v[b] < 0)) continue;
          const t = v[a] / (v[a] - v[b]);
          const ca = corners[a];
          const cb = corners[b];
          sx += ca[0] + (cb[0] - ca[0]) * t;
          sy += ca[1] + (cb[1] - ca[1]) * t;
          sz += ca[2] + (cb[2] - ca[2]) * t;
          count += 1;
        }
        if (!count) continue;
        const vertex = positions.length / 3;
        positions.push(
          origin.x + (x + sx / count) * cell,
          origin.y + (y + sy / count) * cell,
          origin.z + (z + sz / count) * cell,
        );
        cellVertex[cellIndex(x, y, z)] = vertex;
      }
    }
  }

  const tris = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      tris.push(a, c, b, a, d, c);
    } else {
      tris.push(a, b, c, a, c, d);
    }
  };

  // An edge crossing joins the four cells that share it.
  for (let z = 1; z < nz - 1; z += 1) {
    for (let y = 1; y < ny - 1; y += 1) {
      for (let x = 0; x < nx - 1; x += 1) {
        const v0 = values[index(x, y, z)];
        const v1 = values[index(x + 1, y, z)];
        if (Number.isNaN(v0) || Number.isNaN(v1)) continue;
        if ((v0 < 0) === (v1 < 0)) continue;
        quad(
          cellVertex[cellIndex(x, y - 1, z - 1)],
          cellVertex[cellIndex(x, y, z - 1)],
          cellVertex[cellIndex(x, y, z)],
          cellVertex[cellIndex(x, y - 1, z)],
          v0 > 0,
        );
      }
    }
  }
  for (let z = 1; z < nz - 1; z += 1) {
    for (let y = 0; y < ny - 1; y += 1) {
      for (let x = 1; x < nx - 1; x += 1) {
        const v0 = values[index(x, y, z)];
        const v1 = values[index(x, y + 1, z)];
        if (Number.isNaN(v0) || Number.isNaN(v1)) continue;
        if ((v0 < 0) === (v1 < 0)) continue;
        quad(
          cellVertex[cellIndex(x - 1, y, z - 1)],
          cellVertex[cellIndex(x - 1, y, z)],
          cellVertex[cellIndex(x, y, z)],
          cellVertex[cellIndex(x, y, z - 1)],
          v0 > 0,
        );
      }
    }
  }
  for (let z = 0; z < nz - 1; z += 1) {
    for (let y = 1; y < ny - 1; y += 1) {
      for (let x = 1; x < nx - 1; x += 1) {
        const v0 = values[index(x, y, z)];
        const v1 = values[index(x, y, z + 1)];
        if (Number.isNaN(v0) || Number.isNaN(v1)) continue;
        if ((v0 < 0) === (v1 < 0)) continue;
        quad(
          cellVertex[cellIndex(x - 1, y - 1, z)],
          cellVertex[cellIndex(x, y - 1, z)],
          cellVertex[cellIndex(x, y, z)],
          cellVertex[cellIndex(x - 1, y, z)],
          v0 > 0,
        );
      }
    }
  }

  return { positions: Float32Array.from(positions), indices: Uint32Array.from(tris) };
}

// Drop every island but the one with the most triangles, so nothing floats and nothing is stuck on.
function largestComponent(positions, indices) {
  const count = positions.length / 3;
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i += 1) parent[i] = i;
  const find = (i) => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    let at = i;
    while (parent[at] !== root) {
      const next = parent[at];
      parent[at] = root;
      at = next;
    }
    return root;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < indices.length; i += 3) {
    union(indices[i], indices[i + 1]);
    union(indices[i + 1], indices[i + 2]);
  }
  const sizes = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    sizes.set(root, (sizes.get(root) ?? 0) + 1);
  }
  let best = -1;
  let bestSize = 0;
  for (const [root, size] of sizes) {
    if (size > bestSize) {
      bestSize = size;
      best = root;
    }
  }
  const keep = [];
  for (let i = 0; i < indices.length; i += 3) {
    if (find(indices[i]) === best) keep.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return { indices: Uint32Array.from(keep), islands: sizes.size - 1, dropped: indices.length / 3 - keep.length / 3, kept: keep.length / 3 };
}

export function createCliff() {
  const config = cliffSettings();
  const rand = SEED.random(config.seed);
  const chunks = buildChunks(config, rand);

  // The grid: the ring round the lip, deep enough that its bottom is never in frame, and wide enough that
  // no chunk reaches its side. Every node outside the rock's domain is air, never left unset: an unset node
  // is a cell surface nets skips, and a skipped cell on the rock's face is a hole straight through it.
  let maxRadius = 0;
  for (let i = 0; i < 96; i += 1) maxRadius = Math.max(maxRadius, edgeRadius((i / 96) * Math.PI * 2));
  const reach = maxRadius + 10;
  const cell = Math.max(0.6, config.cell);
  const origin = { x: -reach - cell, y: -config.depth - 1, z: -reach - cell };
  const nx = Math.ceil((reach * 2) / cell) + 3;
  const ny = Math.ceil((config.depth + 2) / cell) + 1;
  const nz = nx;
  const values = new Float32Array(nx * ny * nz).fill(1);

  const ground = CFG.hub?.ground ?? {};
  // Past the outline the rock stays under the turf's lip and falls away from it, so it reads as the
  // mountain's shoulder going down, never a shelf of broken stone sticking out level with the edge.
  const lipY = -(ground.lip ?? 0.9);
  const SHOULDER_DROP = 0.35;
  const SHOULDER_FALL = 0.7;
  // The mass is closed, which is what the first pass got wrong. Under the summit it is SOLID rather than a
  // hollow ring of chunks, and below `closeY` it narrows to a point well above the grid's floor: the rock
  // then has a real bottom instead of being sliced off by the edge of the voxel grid, so looking over the
  // lip never shows the inside of the cliff.
  const inner = maxRadius * 0.9;
  const closeY = -(config.depth * 0.55);
  const closeBot = -(config.depth * 0.93);
  const closeRadius = maxRadius + 7;
  let inside = 0;
  let tested = 0;
  for (let z = 0; z < nz; z += 1) {
    const pz = origin.z + z * cell;
    for (let y = 0; y < ny; y += 1) {
      const py = origin.y + y * cell;
      if (py > 0.4) continue;
      for (let x = 0; x < nx; x += 1) {
        const px = origin.x + x * cell;
        const distance = Math.hypot(px, pz);
        if (distance > reach) continue;
        tested += 1;
        let value;
        if (distance < inner - 1.5) {
          // Deep inside the summit: mountain, not air. Marching the chunks here would only rediscover it.
          value = -Math.max(0.5, inner - distance);
        } else {
          value = fieldAt(chunks, config.smooth, px, py, pz, ground);
          // Union with the solid core, so the ring of chunks and the middle are one mass.
          if (distance < inner) value = Math.min(value, distance - inner);
        }
        if (py < closeY) {
          // The closing cone: the mass tapers to a tip above the grid's floor.
          const t = Math.max(0, Math.min(1, (py - closeY) / (closeBot - closeY)));
          value = Math.max(value, distance - closeRadius * (1 - t));
        }
        // Never poke through the turf that is the summit's own surface, and past it stay under the lip.
        const top = heightAt(px, pz, ground);
        if (top !== null) {
          value = Math.max(value, py - (top - 0.55));
        } else {
          const past = Math.max(0, distance - edgeRadius(Math.atan2(pz, px)));
          value = Math.max(value, py - (lipY - SHOULDER_DROP - past * SHOULDER_FALL));
        }
        // The grid's own faces are air, so the surface always closes inside it.
        if (x === 0 || z === 0 || y === 0 || x === nx - 1 || z === nz - 1 || y === ny - 1) value = Math.max(value, 0.5);
        if (Number.isFinite(value) && value < 0) inside += 1;
        values[x + nx * (y + ny * z)] = Number.isFinite(value) ? value : 1;
      }
    }
  }

  const { positions, indices } = surfaceNets(values, nx, ny, nz, cell, origin);
  const main = largestComponent(positions, indices);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(main.indices, 1));
  geometry.computeVertexNormals();

  // The winding from surface nets depends on which way the field runs; make sure the rock faces out and
  // up rather than into the mountain, by measuring it against the ring's own outward direction.
  let outward = 0;
  for (let i = 0; i < positions.length / 3; i += 17) {
    const x = positions[i * 3];
    const z = positions[i * 3 + 2];
    const length = Math.hypot(x, z) || 1;
    outward += (geometry.attributes.normal.getX(i) * x + geometry.attributes.normal.getZ(i) * z) / length;
  }
  if (outward < 0) {
    const flipped = new Uint32Array(main.indices.length);
    for (let i = 0; i < main.indices.length; i += 3) {
      flipped[i] = main.indices[i];
      flipped[i + 1] = main.indices[i + 2];
      flipped[i + 2] = main.indices[i + 1];
    }
    geometry.setIndex(new THREE.BufferAttribute(flipped, 1));
    geometry.computeVertexNormals();
  }

  // Per-vertex dress: soil over the top, rock below, moss and fallen leaves on what faces up.
  const colours = COLORS();
  const stone = [shade(colours.stoneDark ?? '#0E111B'), shade(colours.stone ?? '#1B2030'), shade(colours.stoneWarm ?? '#3C3F52')];
  const soilColour = shade(colours.soil ?? '#2A2419');
  const mossColour = shade(colours.moss ?? '#5A6B33');
  const leafColour = shade(colours.canopyWarm ?? '#D6432A');
  const normalAttribute = geometry.attributes.normal;
  const color = new Float32Array(positions.length);
  const lip = -(ground.lip ?? 0.9);

  for (let i = 0; i < positions.length / 3; i += 1) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = normalAttribute.getY(i);
    const grain = SEED.noise2(x * 0.42 + 7.3, z * 0.42 - 2.1, 301) * 0.6 + SEED.noise2(x * 1.6, z * 1.6, 907) * 0.4;
    // Lighter at the top, darker and cooler going down.
    const depth = SEED.clamp01((lip + 1 - y) / (config.depth * 0.8));
    let tint = stone[0].clone().lerp(stone[1], 0.35 + grain * 0.5);
    tint.lerp(stone[2], (1 - depth) * 0.65 * (0.4 + grain * 0.6));
    tint.multiplyScalar(SEED.mix(1.08, 0.55, depth));
    // Baked crevices: the noise stands in for the occlusion a bake would give.
    const crevice = SEED.smoothstep(0.62, 0.95, 1 - grain);
    tint.multiplyScalar(1 - crevice * 0.4);
    tint.b = Math.min(1, tint.b * 1.12 + crevice * 0.02);

    // Soil: thick under the turf, thinning downward in ragged tongues.
    const tongue = SEED.fbm(x * 0.5, z * 0.5, 55, 2);
    const cover = SEED.smoothstep(0, 1, SEED.clamp01((y + 0.9) / config.soilDepth)) * (0.45 + tongue * 0.9);
    if (cover > 0.02) tint.lerp(soilColour, Math.min(1, cover));
    // Upward ledges carry moss, and a few red leaves.
    if (ny > 0.42) {
      const ledge = SEED.smoothstep(0.42, 0.85, ny) * (0.4 + SEED.noise2(x * 0.3, z * 0.3, 17) * 0.8);
      tint.lerp(mossColour, Math.min(0.75, ledge * 0.5));
      if (SEED.noise2(x * 0.6 + 2.2, z * 0.6, 611) > 0.78) tint.lerp(leafColour, 0.35);
    }
    color[i * 3] = tint.r;
    color[i * 3 + 1] = tint.g;
    color[i * 3 + 2] = tint.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.computeBoundingSphere();

  const material = toonVertex({ name: 'hub-cliff' });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hub-cliff';
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'hub-cliff';
  group.add(mesh);

  return {
    group,
    mesh,
    chunks,
    fieldAt: (x, y, z) => fieldAt(chunks, config.smooth, x, y, z, ground),
    stats: {
      triangles: triangleCount(geometry),
      drawCalls: 1,
      chunks: chunks.length,
      islandsDropped: main.islands,
      trianglesDropped: main.dropped,
      grid: `${nx}x${ny}x${nz}`,
      nodesTested: tested,
      nodesInside: inside,
      cell,
    },
  };
}
