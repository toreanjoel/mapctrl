// Everything past the summit, as the hub reference paints it: a dusk sky going from deep navy overhead to a
// hazy blue-grey at the horizon, banks of blue mist wrapped round the island's base and lying in the drop,
// and smaller floating islands out in the haze — rock to a point, a grassy top, a crimson crown or two, and
// here and there a ruined tower or a broken wall — that the atmosphere pass fades to silhouettes.
//
// The sky writes no depth, so the haze leaves its gradient alone; the islands and the mist write depth and
// are hazed by distance like everything else, which is what turns them into shapes rather than objects.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { shade, toonVertex, triangleCount } from './look.js';
import { edgeRadius } from './groundShape.js';
import { LAB_SCHEMES } from './lab/palettes.js';
import { createRuinTower, createWall, createStoneMaterial, createTrimMaterial } from './lab/stone.js';
import { withKitInstances } from './models.js';
import { hazed } from './haze.js';

function distanceSettings() {
  const d = CFG.hub?.distance ?? {};
  return {
    seed: Math.round(d.seed ?? 7351),
    islands: Math.max(0, Math.round(d.islands ?? 0)),
    kitIslands: Math.max(0, Math.round(d.kitIslands ?? 10)),
    mist: Math.max(0, Math.round(d.mist ?? 46)),
    zenith: d.zenith ?? '#141B2E',
    horizon: d.horizon ?? '#4A5878',
    below: d.below ?? '#2B3651',
    mistColour: d.mistColour ?? '#5B6A8E',
    enabled: d.enabled !== false,
  };
}

// The sky: a sphere seen from inside, coloured by how far up the view looks. Drawn first, no depth.
function createSkyDome(cfg) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: shade(cfg.zenith) },
      uHorizon: { value: shade(cfg.horizon) },
      uBelow: { value: shade(cfg.below) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uBelow;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 up = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, y), 0.7));
        vec3 down = mix(uHorizon, uBelow, smoothstep(0.0, 0.45, -y));
        gl_FragColor = vec4(y >= 0.0 ? up : down, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), material);
  mesh.name = 'hub-sky';
  mesh.renderOrder = -1000;
  mesh.frustumCulled = false;
  // The dome is centred on the eye, so it is the same sky from anywhere on the summit.
  mesh.onBeforeRender = (renderer, scene, camera) => {
    mesh.position.copy(camera.position);
    mesh.updateMatrixWorld();
  };
  return mesh;
}

let mistTexture = null;
function softPuff() {
  if (mistTexture) return mistTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  mistTexture = new THREE.CanvasTexture(canvas);
  mistTexture.colorSpace = THREE.SRGBColorSpace;
  return mistTexture;
}

// A cloud of smoke rather than a disc: a dozen soft blobs of different sizes heaped together, so a bank has
// a lumpy, billowing edge like the reference's mist instead of a round falloff.
let smokeTexture = null;
function smokePuff() {
  if (smokeTexture) return smokeTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  let seed = 41;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Wisps, not billows: wide, thin, soft streaks laid over each other, densest along the middle and fraying
  // out at the ends, so a card reads as a drifting layer of smoke with no outline of its own — never as a
  // row of round puffs. One even tone; the sprite's colour does the light and the dark.
  for (let i = 0; i < 22; i += 1) {
    const x = size * (0.2 + rnd() * 0.6);
    const y = size * (0.5 + (rnd() - 0.5) * 0.36 * (1 - Math.abs(x / size - 0.5)));
    const rx = size * (0.16 + rnd() * 0.22);
    const ry = rx * (0.16 + rnd() * 0.14);
    context.save();
    context.translate(x, y);
    context.rotate((rnd() - 0.5) * 0.18);
    context.scale(rx / ry, 1);
    const g = context.createRadialGradient(0, 0, 0, 0, 0, ry);
    const a = 0.1 + rnd() * 0.12;
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,255,255,${a * 0.55})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(0, 0, ry, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  smokeTexture = new THREE.CanvasTexture(canvas);
  smokeTexture.colorSpace = THREE.SRGBColorSpace;
  return smokeTexture;
}

// The smoke the island floats in, in three layers, every bank depth-tested so the island stands in front of
// whatever is behind it — never a sheet over the frame:
//   a wrap round the base, under the rim and just outside it, lightest near the rock;
//   banks behind the island at the summit's own height, the back of the scene going into smoke;
//   a floor of cloud far below, darker, so the drop has depth.
function createMist(cfg, rand) {
  const group = new THREE.Group();
  group.name = 'hub-mist';
  const texture = smokePuff();
  const light = shade(cfg.mistColour);
  const deep = shade(cfg.below);
  const add = (x, y, z, w, h, opacity, colour) => {
    const material = new THREE.SpriteMaterial({ map: texture, color: colour, transparent: true, opacity, depthWrite: false, fog: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(w, h, 1);
    sprite.position.set(x, y, z);
    sprite.userData.ownMaterial = true;
    group.add(sprite);
  };
  const n = cfg.mist;
  // The wrap round the base.
  for (let i = 0; i < Math.round(n * 0.5); i += 1) {
    const a = rand.between(0, Math.PI * 2);
    const r = edgeRadius(a) + rand.between(2, 12);
    const y = rand.between(-26, -6);
    const s = rand.between(18, 34);
    add(Math.cos(a) * r, y, Math.sin(a) * r, s * rand.between(1.5, 2.3), s, rand.between(0.45, 0.75), light.clone().lerp(deep, SEED.smoothstep(-6, -26, y) * 0.6));
  }
  // Banks behind the island, below the summit's height and with gaps between them, so the far islands
  // stand up out of them rather than sitting behind one wall.
  for (let i = 0; i < Math.round(n * 0.18); i += 1) {
    const a = -Math.PI / 2 + rand.signed(1.3);
    const r = rand.between(40, 90);
    const s = rand.between(22, 40);
    add(Math.cos(a) * r, rand.between(-22, -6), Math.sin(a) * r, s * rand.between(1.6, 2.4), s * 0.7, rand.between(0.3, 0.5), light.clone().lerp(deep, rand.between(0, 0.3)));
  }
  // The floor of cloud far below.
  for (let i = 0; i < Math.round(n * 0.3); i += 1) {
    const a = rand.between(0, Math.PI * 2);
    const r = rand.between(10, 110);
    const s = rand.between(40, 80);
    add(Math.cos(a) * r, rand.between(-70, -40), Math.sin(a) * r, s * 2, s, rand.between(0.4, 0.7), deep.clone().lerp(light, 0.35));
  }
  return group;
}

// Clouds: big soft banks low round the horizon, lighter than the sky behind them, as the reference's dusk
// paints them. Drawn after the sky and never fogged, so they keep their shape.
function createClouds(cfg, rand) {
  const group = new THREE.Group();
  group.name = 'hub-clouds';
  const texture = softPuff();
  const colour = shade(cfg.cloudColour ?? '#55658A');
  for (let i = 0; i < (cfg.clouds ?? 34); i += 1) {
    const a = rand.between(0, Math.PI * 2);
    const r = rand.between(230, 320);
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: colour.clone().multiplyScalar(rand.between(0.85, 1.15)),
      transparent: true,
      opacity: rand.between(0.35, 0.6),
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    const size = rand.between(60, 130);
    sprite.scale.set(size * rand.between(1.8, 3), size * rand.between(0.45, 0.7), 1);
    sprite.position.set(Math.cos(a) * r, rand.between(-30, 30), Math.sin(a) * r);
    sprite.renderOrder = -999;
    sprite.userData.ownMaterial = true;
    group.add(sprite);
  }
  return group;
}

// One distant island: a rock mass narrowing to an off-centre point, a flat grassy top, crimson crowns.
function islandGeometry(rand, radius, depth) {
  const parts = [];
  // Silhouette colours: the haze lifts these toward the sky, so they start dark.
  const rock = shade('#2A3246');
  const rockDark = shade('#161C2B');
  const grass = shade('#3A4228');
  const leaf = shade('#5E1A22');
  const leafLit = shade('#7E2A26');
  const paint = (geometry, top, bottom) => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const p = geometry.attributes.position;
    const colour = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) {
      const t = (p.getY(i) - min.y) / Math.max(1e-6, max.y - min.y);
      const c = bottom.clone().lerp(top, t);
      colour.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    return geometry;
  };
  // The rock: a jagged lathe, wide under the top and falling in broken steps to a point off centre.
  const steps = 7;
  const profile = [new THREE.Vector2(0.001, -depth)];
  for (let i = steps - 1; i >= 0; i -= 1) {
    const t = i / steps;
    profile.push(new THREE.Vector2(radius * (0.18 + 0.82 * Math.pow(1 - t, 0.9)) * rand.between(0.85, 1.08), -depth * t + rand.signed(depth * 0.04)));
  }
  profile.push(new THREE.Vector2(radius, 0));
  profile.push(new THREE.Vector2(0.001, 0.02));
  const body = new THREE.LatheGeometry(profile, 9);
  const pos = body.attributes.position;
  const lean = { x: rand.signed(0.25), z: rand.signed(0.25) };
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const down = -y / depth;
    pos.setX(i, pos.getX(i) * rand.between(0.92, 1.08) + lean.x * down * radius);
    pos.setZ(i, pos.getZ(i) * rand.between(0.92, 1.08) + lean.z * down * radius);
  }
  body.deleteAttribute('uv');
  parts.push(paint(flatGeometry(body), rock, rockDark));
  // The turf cap.
  const cap = new THREE.CylinderGeometry(radius * 1.02, radius * 0.96, radius * 0.12, 9);
  cap.translate(0, radius * 0.04, 0);
  cap.deleteAttribute('uv');
  parts.push(paint(flatGeometry(cap), grass, grass.clone().multiplyScalar(0.7)));
  // Crowns: two or three lumpy crimson blobs.
  const crowns = 1 + Math.floor(rand.between(0, 3));
  for (let k = 0; k < crowns; k += 1) {
    const a = rand.between(0, Math.PI * 2);
    const r = radius * rand.between(0.15, 0.6);
    const s = radius * rand.between(0.22, 0.34);
    const blob = new THREE.IcosahedronGeometry(s, 0);
    blob.scale(1, 0.85, 1);
    blob.translate(Math.cos(a) * r, radius * 0.1 + s * 1.1, Math.sin(a) * r);
    blob.deleteAttribute('uv');
    parts.push(paint(flatGeometry(blob), leafLit, leaf));
  }
  return parts;
}

export function createDistance() {
  const cfg = distanceSettings();
  const group = new THREE.Group();
  group.name = 'hub-distance';
  if (!cfg.enabled) return { group, stats: { islands: 0, mist: 0, triangles: 0 } };
  const rand = SEED.random(cfg.seed);
  group.add(createSkyDome(cfg));
  group.add(createClouds(cfg, rand));
  group.add(createMist(cfg, rand));

  const scheme = { ...LAB_SCHEMES.meadowDusk, stone: { light: '#4F596C', dark: '#1F283D', top: '#cfd0dc', bottom: '#7d86a8', moss: '#3d4a26' } };
  const stoneMaterials = { stone: createStoneMaterial(scheme), trim: createTrimMaterial(scheme) };
  const islandMaterial = toonVertex({ name: 'hub-far-islands', flat: true });
  const islandParts = [];
  let triangles = 0;
  // Spread round the summit, heaviest behind it (north) and to the sides the camera looks past.
  for (let i = 0; i < cfg.islands; i += 1) {
    const a = -Math.PI / 2 + ((i / cfg.islands) - 0.5) * Math.PI * 1.9 + rand.signed(0.12);
    const distance = rand.between(140, 290);
    const radius = rand.between(7, 18) * (distance / 200);
    const depth = radius * rand.between(1.4, 2.2);
    const x = Math.cos(a) * distance;
    const z = Math.sin(a) * distance;
    const y = rand.between(-48, -6);
    const matrix = new THREE.Matrix4().makeTranslation(x, y, z);
    for (const g of islandGeometry(rand, radius, depth)) {
      g.applyMatrix4(matrix);
      islandParts.push(g);
    }
    // Every third island carries a ruined tower, every fourth a broken wall.
    if (i % 3 === 1) {
      const tower = createRuinTower({ width: radius * 0.42, height: radius * rand.between(1.6, 2.6), seed: 90 + i, scheme, materials: stoneMaterials });
      tower.position.set(x + rand.signed(radius * 0.3), y + radius * 0.08, z + rand.signed(radius * 0.3));
      tower.rotation.y = rand.between(0, Math.PI);
      group.add(tower);
    } else if (i % 4 === 2) {
      const wall = createWall({ length: radius * 1.1, height: radius * 0.45, thickness: radius * 0.14, style: 'ruined', seed: 120 + i, scheme, materials: stoneMaterials });
      wall.position.set(x, y + radius * 0.08, z);
      wall.rotation.y = rand.between(0, Math.PI);
      group.add(wall);
    }
  }
  if (islandParts.length) {
    // One mesh for every island's rock, turf and crowns: they share the toon material and one draw call.
    const merged = new THREE.BufferGeometry();
    const count = islandParts.reduce((n, g) => n + g.attributes.position.count, 0);
    const position = new Float32Array(count * 3);
    const colour = new Float32Array(count * 3);
    let at = 0;
    for (const g of islandParts) {
      position.set(g.attributes.position.array, at * 3);
      colour.set(g.attributes.color.array, at * 3);
      at += g.attributes.position.count;
      g.dispose();
    }
    merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, islandMaterial);
    mesh.name = 'hub-far-islands';
    mesh.userData.ownMaterial = true;
    group.add(mesh);
    triangles += triangleCount(merged);
  }

  // The far islands proper: the island kit's two floating islands (a ruined tower and crimson trees on a
  // columned underside, made in the reference's style), spread round the horizon about the summit's height.
  // They are not tinted to one colour: the haze takes at most half of them, so the rock keeps its light and
  // shade and the crowns their red, and smoke drifts round each one — a bank under it that its underside
  // sinks into, and a wisp or two across its front — so it is seen through smoke, not painted over.
  const kitIslands = { island_tower: [], island_ruin: [] };
  const islandSmoke = new THREE.Group();
  islandSmoke.name = 'hub-island-smoke';
  const puff = smokePuff();
  const smokeLight = shade(cfg.mistColour);
  const smokeDeep = shade(cfg.below);
  const wisp = (x, y, z, w, h, opacity, colour) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: colour, transparent: true, opacity, depthWrite: false, fog: false }));
    sprite.scale.set(w, h, 1);
    sprite.position.set(x, y, z);
    sprite.userData.ownMaterial = true;
    islandSmoke.add(sprite);
  };
  for (let i = 0; i < cfg.kitIslands; i += 1) {
    const a = -Math.PI / 2 + ((i / cfg.kitIslands) - 0.5) * Math.PI * 1.85 + rand.signed(0.1);
    const distance = rand.between(85, 160);
    const size = rand.between(0.6, 1.1) * (distance / 110);
    const x = Math.cos(a) * distance;
    const z = Math.sin(a) * distance;
    const y = rand.between(-24, 2);
    const name = i % 2 ? 'island_ruin' : 'island_tower';
    kitIslands[name].push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand.between(0, Math.PI * 2), 0)),
      new THREE.Vector3(size, size, size),
    ));
    // The model is 12 m across and 22 m tall at size 1, standing on its lowest point.
    const w = 12 * size;
    const h = 22 * size;
    const toward = new THREE.Vector3(-x, 0, -z).normalize();
    // The bank its underside sinks into, wider than the island and lying across its lower half.
    for (let k = 0; k < 3; k += 1) {
      wisp(x + rand.signed(w * 0.6), y + h * rand.between(0.05, 0.35), z + rand.signed(w * 0.6),
        w * rand.between(2.4, 3.4), h * rand.between(0.45, 0.65), rand.between(0.5, 0.75), smokeLight.clone().lerp(smokeDeep, rand.between(0.1, 0.4)));
    }
    // A wisp or two passing in front of it, thin enough that the rock shows through.
    for (let k = 0; k < 2; k += 1) {
      const f = w * rand.between(0.8, 1.6);
      wisp(x + toward.x * f + rand.signed(w * 0.5), y + h * rand.between(0.35, 0.8), z + toward.z * f + rand.signed(w * 0.5),
        w * rand.between(1.6, 2.6), h * rand.between(0.22, 0.34), rand.between(0.22, 0.4), smokeLight);
    }
  }
  group.add(islandSmoke);
  for (const [name, matrices] of Object.entries(kitIslands)) {
    withKitInstances(name, matrices, (islands) => {
      islands.traverse((node) => {
        if (node.isMesh) node.material = hazed(node.material.clone(), 0.5);
      });
      group.add(islands);
    });
  }
  return { group, stats: { islands: cfg.islands + cfg.kitIslands, mist: cfg.mist, triangles } };
}
