// The summit's rim: the wall of squared stone columns the hub reference stands its island on. The turf's lip
// rolls over their tops, they drop five to eight metres in two or three courses, and the lab's island rock
// carries on under them to the point. Each column is its own width and height, a few stand a little proud of
// the turf, and moss grows on whatever faces up (the stone shader's own moss).
//
// This is the spec's cliff rim (island-kit A1–A4), built here rather than modelled: the columns follow the
// summit's irregular outline exactly, so no straight segment ever has to tile round a curve.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../../config.js';
import { edgeRadius, lipHeight } from './groundShape.js';
import { LAB_SCHEMES } from './lab/palettes.js';
import { createStoneMaterial, stoneBlockGeometry } from './lab/stone.js';
import { mulberry32, computeConvexity } from './lab/util.js';
import { xrayMaterial } from '../../render/xray.js';
import { triangleCount } from './look.js';
import { withKitInstances } from './models.js';
import { hazed } from './haze.js';

// The cliff's stone: the reference's blue-grey (#4F596C over #28354F), lifted a band for the toon ramp.
const RIM_SCHEME = {
  ...LAB_SCHEMES.meadowDusk,
  stone: { light: '#5E6880', dark: '#2A3550', top: '#d6d6e2', bottom: '#7d86a8', moss: '#4a5a2c' },
  stoneTones: ['#ffffff', '#e2e7f2', '#ccd4e6', '#eae6e2'],
};

function rimSettings() {
  const rim = CFG.hub?.rim ?? {};
  return {
    seed: Math.round(rim.seed ?? 5153),
    // Column width along the outline and depth into the summit, in metres (min, max).
    width: rim.width ?? [1.3, 2.4],
    depth: rim.depth ?? [1.7, 2.5],
    // How far the columns drop below the lip, in metres (min, max).
    drop: rim.drop ?? [5, 8],
    // How far the outer face stands out past the turf's edge.
    outset: Number(rim.outset ?? 0.25),
    enabled: rim.enabled !== false,
  };
}

function tonedRimBlock(geometry, rng) {
  const tones = RIM_SCHEME.stoneTones;
  const tone = new THREE.Color(tones[Math.floor(rng() * tones.length)]).multiplyScalar(0.8 + rng() * 0.3);
  const n = geometry.attributes.position.count;
  const colour = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) colour.set([tone.r, tone.g, tone.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geometry;
}

export function createRimColumns() {
  const cfg = rimSettings();
  const group = new THREE.Group();
  group.name = 'hub-rim';
  if (!cfg.enabled) return { group, stats: { columns: 0, triangles: 0 } };
  const rng = mulberry32(cfg.seed);
  const R = (a, b) => a + (b - a) * rng();
  const parts = [];
  let columns = 0;

  // Walk the outline by arc length, one column at a time.
  const full = Math.PI * 2;
  for (let theta = 0; theta < full; ) {
    const edge = edgeRadius(theta);
    const width = R(cfg.width[0], cfg.width[1]);
    const step = width / edge;
    const mid = theta + step / 2;
    const r = edgeRadius(mid);
    const depth = R(cfg.depth[0], cfg.depth[1]);
    const centre = r + cfg.outset - depth / 2;
    const x = Math.cos(mid) * centre;
    const z = Math.sin(mid) * centre;
    // The top sits just under where the turf rolls over, a few stand proud of it, a few sit low.
    const lip = lipHeight(Math.cos(mid) * r * 0.96, Math.sin(mid) * r * 0.96);
    const proud = rng() < 0.18 ? R(0.15, 0.55) : rng() < 0.25 ? R(-0.5, -0.2) : R(-0.18, 0.02);
    const top = lip + proud;
    const drop = R(cfg.drop[0], cfg.drop[1]);
    // Two or three courses, the breaks at random heights.
    const courses = rng() < 0.45 ? 2 : 3;
    let y = top;
    for (let k = 0; k < courses; k += 1) {
      const h = k === courses - 1 ? drop - (top - y) : drop / courses * R(0.75, 1.2);
      if (h < 0.6) break;
      const shrink = 1 - k * 0.06;
      const g = stoneBlockGeometry((width - 0.08) * shrink, h - 0.05, depth * shrink, rng, { bevel: 0.12 });
      g.rotateY(-(mid + Math.PI / 2) + R(-0.04, 0.04));
      g.translate(x + R(-0.06, 0.06), y - h / 2, z + R(-0.06, 0.06));
      parts.push(tonedRimBlock(g, rng));
      y -= h;
    }
    columns += 1;
    theta += step;
  }

  const geometry = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  computeConvexity(geometry, 1.2);
  geometry.computeBoundingSphere();
  const material = hazed(xrayMaterial(createStoneMaterial(RIM_SCHEME)));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hub-rim';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.ownMaterial = true;
  group.add(mesh);

  // The reference sheet's cliff edge (island-kit cliff_edge: 5 m of columns with a mossy top), laid edge to
  // edge round the outline, stretched down to the rim's depth, its face turned outward. It takes the code
  // columns' place once the file has loaded.
  const matrices = [];
  const pieceW = 4.7;
  const deep = 6.4;
  for (let theta = 0; theta < full; ) {
    const r = edgeRadius(theta);
    const step = pieceW / r;
    const mid = theta + step / 2;
    const rm = edgeRadius(mid);
    const lip = lipHeight(Math.cos(mid) * rm * 0.97, Math.sin(mid) * rm * 0.97);
    const centre = rm + cfg.outset - 1.1;
    matrices.push(new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(mid) * centre, lip + 0.08 - deep, Math.sin(mid) * centre),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - mid, 0)),
      new THREE.Vector3(1.0 + rng() * 0.08, deep / 2.67, 1),
    ));
    theta += step * 0.96;
  }
  withKitInstances('cliff_edge', matrices, (pieces) => {
    // Their own material, hazed by depth, so the columns fade into the mist below the rim.
    pieces.traverse((node) => {
      if (node.isMesh) node.material = hazed(node.material.clone());
    });
    group.add(pieces);
    mesh.visible = false;
  });
  return { group, stats: { columns, triangles: triangleCount(geometry) } };
}
