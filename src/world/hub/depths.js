// Task 3: what is below the summit — ledges, distant trees, fog lying in the layers, and smoke.
//
// The ledges come in RINGS, not scattered at random angles: one ring per layer of the drop, each ring lower
// and wider than the one above it, so however you look past the edge there is rock in every direction and
// the distance is never blank. Each ring is a band of outcrops at one height, which is also what the fog
// needs: a bank of fog per ring, lying flat at that ring's height, so the fog sits ON the layers on the way
// down instead of hanging in empty air.
//
// Under the rings lies the valley floor, far down, rolling, wooded in patches and lifting into ridges at its
// rim: the layers past the ledges that give the drop a far side.
//
// The trees on the rings and the valley are THE SAME MODEL as the hero trees: the lab's own `createTree`
// at `lod: 2`. This module only says where they stand; plants.js builds and paints them, instanced.
//
// Nothing here is a house, a village or anything that floats: rock, trees, fog and smoke only.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { SEED } from './seed.js';
import { COLORS, shade, toonVertex, triangleCount } from './look.js';
import { edgeRadius } from './groundShape.js';
import { createRockGeometry, createRockMaterial, mergeRockGeometries } from './rocks.js';
import { hubWind } from './windlink.js';
import { hazed } from './haze.js';

function softTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, outer);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The far trees are the hero tree at its own `lod: 2`, built once and instanced. Nothing here invents a
// second tree: the same `createTree` that stands on the summit makes this geometry, so a tree on a ledge
// under the cliff is the same tree you walk past, seen from far enough that it needs fewer cards.

export function createDepths() {
  const cfg = CFG.hub?.depths ?? {};
  const rand = SEED.random(cfg.seed ?? 9153);
  const group = new THREE.Group();
  group.name = 'hub-depths';
  const colours = COLORS();
  const fogHigh = shade(colours.fog ?? '#3A475F');
  const fogLow = shade('#2C3650');
  const drop = Number(cfg.drop ?? 22);

  // How far out the summit's outline reaches, so the first ring starts outside it.
  let lip = 0;
  for (let i = 0; i < 64; i += 1) lip = Math.max(lip, edgeRadius((i / 64) * Math.PI * 2));

  // ---- the mountain's flank and the valley floor ------------------------------------------------------
  // One height field from under the summit out to the valley's rim. Under the turf it is a flat core, so
  // nothing can be seen through the mountain; at the lip it drops as a near-vertical face behind the cliff's
  // chunks, closing every gap between them; below the chunks it sweeps out as a flank, steep first and then
  // easing, down to a rolling valley floor `valley` metres under the summit; and at its rim it lifts into
  // ridges. So looking past the edge the eye goes down rock, down a wooded flank, across a hazy forest floor
  // to a far ridge: the layers that make the drop read as distance.
  const valleyDepth = Number(cfg.valley ?? 64);
  const reach = Math.max(lip + 80, Number(cfg.reach ?? 300));
  const ridge = Number(cfg.ridge ?? 70);
  const floorY = -valleyDepth;
  const faceY = -(drop + 10);
  const coreTop = -2.2;
  const flankLength = Math.max(20, Number(cfg.flank ?? 58));
  const valleySeed = (cfg.seed ?? 9153) + 4409;
  // Buttresses: the face stands out further and reaches lower on some bearings than others.
  const buttress = (theta) => SEED.noise2(Math.cos(theta) * 3.1 + 2.3, Math.sin(theta) * 3.1 - 5.1, valleySeed + 23) - 0.5;
  const valleyHeight = (x, z) => {
    const r = Math.hypot(x, z);
    const theta = Math.atan2(z, x);
    const edge = edgeRadius(theta);
    const offset = r - edge;
    const butt = buttress(theta);
    const faceEnd = 2.6 + butt * 2.4;
    const faceBottom = faceY + butt * 6;
    if (offset <= -0.6) return coreTop;
    if (offset <= faceEnd) {
      const t = (offset + 0.6) / (faceEnd + 0.6);
      return SEED.mix(coreTop, faceBottom, Math.pow(t, 0.75));
    }
    const s = Math.min(1, (offset - faceEnd) / flankLength);
    const roll = (SEED.fbm(x * 0.02, z * 0.02, valleySeed + 7, 3) - 0.5) * 12 + (SEED.noise2(x * 0.07, z * 0.07, valleySeed + 11) - 0.5) * 3;
    const scree = (SEED.fbm(x * 0.05, z * 0.05, valleySeed + 31, 2) - 0.5) * 6 * Math.sin(s * Math.PI);
    const floor = floorY + roll * SEED.smoothstep(0, 1, s);
    const toRim = SEED.smoothstep(lip + 90, reach, r);
    const crest = 0.5 + 0.5 * SEED.noise2(Math.cos(theta) * 2.6 + 7.1, Math.sin(theta) * 2.6 - 3.3, valleySeed);
    const ridged = 1 - Math.abs(SEED.fbm(x * 0.012, z * 0.012, valleySeed + 3, 3) * 2 - 1);
    return floor + (faceBottom - floor) * Math.pow(1 - s, 1.7) + scree + toRim * toRim * ridge * (0.45 + 0.35 * crest + 0.2 * ridged);
  };
  // How steep the ground is at a point: metres of rise per metre across. Trees stand only where it is gentle.
  const slopeAt = (x, z) => {
    const h = valleyHeight(x, z);
    return Math.max(Math.abs(valleyHeight(x + 1, z) - h), Math.abs(valleyHeight(x, z + 1) - h));
  };

  // The ring offsets from each bearing's own edge: the core, the face in fine steps, the flank, the floor.
  const offsets = [-0.45 * lip, -6, -0.6, 0, 0.5, 1, 1.6, 2.2, 2.9, 3.7, 4.6, 5.6];
  const flankRings = 18;
  for (let i = 1; i <= flankRings; i += 1) offsets.push(5.6 + Math.pow(i / flankRings, 1.5) * (flankLength + 2));
  const floorRings = Math.max(8, Math.round(cfg.valleyRings ?? 26));
  const flankEnd = offsets[offsets.length - 1];
  for (let i = 1; i <= floorRings; i += 1) offsets.push(flankEnd + Math.pow(i / floorRings, 1.6) * (reach - lip - flankEnd));
  const vSegments = Math.max(32, Math.round(cfg.valleySegments ?? 160));
  const vColumns = vSegments + 1;
  const vRows = offsets.length;
  const vPosition = new Float32Array(vRows * vColumns * 3);
  const vColour = new Float32Array(vRows * vColumns * 3);
  const meadow = shade(colours.turf ?? '#4F5A28').multiplyScalar(0.7);
  const forestFloor = shade(colours.moss ?? '#5A6B33').multiplyScalar(0.55);
  const faceLight = shade(colours.stoneWarm ?? '#3C3F52');
  const faceDark = shade(colours.stone ?? '#1B2030');
  const scree = shade(colours.soil ?? '#2A2419').lerp(faceLight, 0.4);
  for (let row = 0; row < vRows; row += 1) {
    for (let segment = 0; segment < vColumns; segment += 1) {
      const theta = (segment / vSegments) * Math.PI * 2;
      const edge = edgeRadius(theta);
      const r = Math.max(0.5, edge + offsets[row]);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = valleyHeight(x, z);
      const i = row * vColumns + segment;
      vPosition[i * 3] = x;
      vPosition[i * 3 + 1] = y;
      vPosition[i * 3 + 2] = z;
      // Rock on the face, darker going down; scree where the flank is steep; woods and meadow on the floor.
      const steep = SEED.smoothstep(0.5, 1.6, slopeAt(x, z));
      const woods = SEED.smoothstep(0.42, 0.62, SEED.fbm(x * 0.03 + 5.3, z * 0.03 - 1.9, valleySeed + 19, 3));
      const tint = meadow.clone().lerp(forestFloor, woods);
      tint.lerp(scree, steep * 0.7);
      const rock = faceLight.clone().lerp(faceDark, SEED.smoothstep(coreTop, faceY, y));
      tint.lerp(rock, offsets[row] < 5 ? 1 : steep * 0.5);
      tint.lerp(faceLight, SEED.smoothstep(floorY + ridge * 0.25, floorY + ridge * 0.9, y) * 0.8);
      vColour[i * 3] = tint.r;
      vColour[i * 3 + 1] = tint.g;
      vColour[i * 3 + 2] = tint.b;
    }
  }
  const vIndex = [];
  for (let row = 0; row < vRows - 1; row += 1) {
    for (let segment = 0; segment < vSegments; segment += 1) {
      const a = row * vColumns + segment;
      const b = a + 1;
      const c = a + vColumns + 1;
      const d = a + vColumns;
      vIndex.push(a, d, c, a, c, b);
    }
  }
  const valleyGeometry = new THREE.BufferGeometry();
  valleyGeometry.setAttribute('position', new THREE.BufferAttribute(vPosition, 3));
  valleyGeometry.setAttribute('color', new THREE.BufferAttribute(vColour, 3));
  valleyGeometry.setIndex(vIndex);
  valleyGeometry.computeVertexNormals();
  valleyGeometry.computeBoundingSphere();
  const valley = new THREE.Mesh(valleyGeometry, hazed(toonVertex({ name: 'hub-valley' })));
  valley.name = 'depth-valley';
  valley.castShadow = false;
  valley.receiveShadow = false;
  group.add(valley);

  // ---- the ledges: outcrops standing on the flank -----------------------------------------------------
  // In rings down the flank, each one half sunk into it, so a ledge is rock coming out of the mountain and
  // never a stone hanging in the air. A few trees stand round each.
  const rings = Math.max(2, Math.round(cfg.rings ?? 5));
  const perRing = Math.max(4, Math.round(cfg.perRing ?? 9));
  const rockMaterial = hazed(createRockMaterial());
  const ringInfo = [];
  const ledgeParts = [];
  const treeSpots = [];
  let ledgeTriangles = 0;
  let highestLedge = -Infinity;
  for (let ring = 0; ring < rings; ring += 1) {
    const step = rings > 1 ? ring / (rings - 1) : 0;
    const out = 7 + step * flankLength * 0.8;
    const size = (7 - step * 2.5) * (0.85 + rand.between(0, 0.3));
    ringInfo.push({ out });
    const twist = rand.between(0, Math.PI * 2);
    for (let i = 0; i < perRing; i += 1) {
      const angle = twist + (i / perRing) * Math.PI * 2 + rand.signed(0.16);
      const at = edgeRadius(angle) + out + rand.signed(2.4);
      const x = Math.cos(angle) * at;
      const z = Math.sin(angle) * at;
      const rockSize = size * (0.75 + rand.between(0, 0.5));
      const y = Math.min(valleyHeight(x, z) - rockSize * 0.3, -2.6 - rockSize * 0.62);
      const geometry = createRockGeometry({
        seed: (cfg.seed ?? 9153) + ring * 131 + i * 17,
        shape: rand.chance(0.3) ? 'spire' : 'slab',
        size: rockSize,
        detail: ring < 2 ? 8 : 6,
      });
      const matrix = new THREE.Matrix4().makeRotationY(rand.between(0, Math.PI * 2));
      matrix.setPosition(x, y, z);
      ledgeParts.push({ geometry, matrix });
      ledgeTriangles += triangleCount(geometry);
      highestLedge = Math.max(highestLedge, y + rockSize * 0.62);
      treeSpots.push({ x, z, r: size });
    }
  }
  if (ledgeParts.length) {
    const ledgeMesh = new THREE.Mesh(mergeRockGeometries(ledgeParts), rockMaterial);
    ledgeMesh.name = 'depth-ledges';
    ledgeMesh.receiveShadow = false;
    ledgeMesh.castShadow = false;
    group.add(ledgeMesh);
  }

  // ---- where the distant trees stand -------------------------------------------------------------------
  // The trees themselves are the hero tree at `lod: 2`, built and painted in plants.js. Here is only where
  // they stand: round the ledges and in woods down the flank and across the floor — always on the ground,
  // never on a slope too steep to hold them, and never further out than the haze lets them be seen.
  const spots = [];
  const sight = Math.min(reach * 0.7, lip + Number(cfg.treeReach ?? 150));
  const spotAt = (x, z, scale) => {
    const r = Math.hypot(x, z);
    if (r > sight || r < lip + 3) return false;
    if (slopeAt(x, z) > 1.1) return false;
    const away = Math.min(1, Math.max(0, (r - lip) / (sight - lip)));
    spots.push({ x, y: valleyHeight(x, z) - 0.3, z, scale, away, spin: rand.between(0, Math.PI * 2), shade: rand.between(0.85, 1.05) });
    return true;
  };
  const wanted = Math.max(0, Math.round(cfg.trees ?? 300));
  for (let i = 0, tries = 0; i < wanted && tries < wanted * 10; tries += 1) {
    const spot = treeSpots[Math.floor(rand.next() * treeSpots.length)];
    if (!spot) break;
    const a = rand.between(0, Math.PI * 2);
    const d = spot.r * rand.between(0.6, 1.8);
    if (spotAt(spot.x + Math.cos(a) * d, spot.z + Math.sin(a) * d, rand.between(Number(cfg.treeMin ?? 0.7), Number(cfg.treeMax ?? 1.5)))) i += 1;
  }
  const woodsAt = (x, z) => SEED.fbm(x * 0.03 + 5.3, z * 0.03 - 1.9, valleySeed + 19, 3) >= 0.5;
  const valleyWanted = Math.max(0, Math.round(cfg.valleyTrees ?? 500));
  let valleyPlaced = 0;
  for (let tries = 0; valleyPlaced < valleyWanted && tries < valleyWanted * 14; tries += 1) {
    const angle = rand.between(0, Math.PI * 2);
    const r = lip + 8 + Math.pow(rand.next(), 1.2) * (sight - lip - 8);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (!woodsAt(x, z)) continue;
    if (spotAt(x, z, rand.between(1, 1.8))) valleyPlaced += 1;
  }

  // ---- the fog, lying in the layers ----------------------------------------------------------------
  // Not a disc per layer. A disc seen from a high camera is a flat slab of colour, which is exactly what the
  // far distance must not look like. Instead every layer carries a ring of soft, camera-facing puffs — wide,
  // flattened, noise-masked, their alpha thinning at the rim — that overlap into a bank with gaps, drift
  // downwind off the one gust field, and stack down the drop. A layer of distant, wider puffs below them
  // swallows the bottom of the valley. Depth test stays on, so rock and trees stand OUT of the fog.
  const puffPerLayer = Math.max(4, Math.round(cfg.puffs ?? 26));
  const farPuffs = Math.max(0, Math.round(cfg.farPuffs ?? 72));
  const puffCount = rings * puffPerLayer + farPuffs;
  const dummy = new THREE.Object3D();
  const puffGeometry = new THREE.PlaneGeometry(1, 1);
  const puffMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: softTexture('rgba(255,255,255,0.9)') },
      uFogHigh: { value: new THREE.Vector3(fogHigh.r, fogHigh.g, fogHigh.b) },
      uFogLow: { value: new THREE.Vector3(fogLow.r, fogLow.g, fogLow.b) },
      uDensity: { value: Number(cfg.fogDensity ?? 0.6) },
    },
    vertexShader: /* glsl */ `
      uniform float uHubTime;
      uniform vec2 uHubDir;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDrop;
      void main() {
        vUv = uv;
        // The puff's own place in the drop, so the fog is pale high and deep low, and a slow drift downwind
        // that keeps every layer together instead of each card sliding on its own.
        vec3 centre = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        float sx = length( instanceMatrix[ 0 ].xyz );
        float sy = length( instanceMatrix[ 1 ].xyz );
        centre.xz += uHubDir * sin( uHubTime * 0.07 + sx * 0.31 + centre.y * 0.12 ) * 5.0;
        vSeed = fract( sin( centre.x * 0.17 + centre.z * 0.23 ) * 43.7 );
        vDrop = clamp( -centre.y / 34.0, 0.0, 1.0 );
        // Camera-facing, in view space, so a puff is a soft cloud from any angle and never a sheet of glass.
        vec4 mv = viewMatrix * vec4( centre, 1.0 );
        mv.xy += position.xy * vec2( sx, sy );
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uFogHigh;
      uniform vec3 uFogLow;
      uniform float uDensity;
      varying vec2 vUv;
      varying float vSeed;
      varying float vDrop;
      float hash( vec2 p ) {
        return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
      }
      float noise( vec2 p ) {
        vec2 i = floor( p );
        vec2 f = fract( p );
        f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash( i ),                hash( i + vec2( 1.0, 0.0 ) ), f.x ),
                    mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
      }
      void main() {
        // Soft round body, no rim, then a rolling noise that eats holes in it so a layer breaks into banks
        // with gaps rather than a single even sheet.
        vec2 p = vUv * 2.0 - 1.0;
        float body = 1.0 - smoothstep( 0.35, 1.0, length( p ) );
        float rolls = noise( p * 2.2 + vSeed * 31.0 ) * 0.62 + noise( p * 5.1 - vSeed * 17.0 ) * 0.38;
        float alpha = texture2D( uMap, vUv ).a * body * smoothstep( 0.28, 0.78, rolls ) * uDensity;
        if ( alpha < 0.008 ) discard;
        vec3 col = mix( uFogLow, uFogHigh, ( 1.0 - vDrop ) * 0.55 + vUv.y * 0.45 );
        gl_FragColor = vec4( col, alpha * 0.62 );
      }
    `,
  });
  puffMaterial.uniforms.uHubTime = hubWind.uniforms.uHubTime;
  puffMaterial.uniforms.uHubDir = hubWind.uniforms.uHubDir;
  const banks = new THREE.InstancedMesh(puffGeometry, puffMaterial, Math.max(1, puffCount));
  banks.name = 'depth-fog-banks';
  banks.frustumCulled = false;
  banks.renderOrder = 2;
  let puffAt = 0;
  for (let layer = 0; layer < rings; layer += 1) {
    const ring = ringInfo[Math.min(ringInfo.length - 1, layer)];
    for (let i = 0; i < puffPerLayer; i += 1) {
      const angle = (i / puffPerLayer) * Math.PI * 2 + rand.signed(0.3) + layer * 0.7;
      const at = edgeRadius(angle) + ring.out + rand.between(-3, 12);
      const px = Math.cos(angle) * at;
      const pz = Math.sin(angle) * at;
      // Lying on the flank, a few metres off it, so a bank sits on the ground it covers.
      dummy.position.set(px, valleyHeight(px, pz) + rand.between(1.5, 6), pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(rand.between(16, 34), rand.between(6, 13), 1);
      dummy.updateMatrix();
      banks.setMatrixAt(puffAt, dummy.matrix);
      puffAt += 1;
    }
  }
  // Over the valley: wide banks lying low on the floor and thinning out toward the ridges, so the woods
  // come and go through them — smoked away in patches, never painted over as one sheet.
  for (let i = 0; i < farPuffs; i += 1) {
    const angle = (i / Math.max(1, farPuffs)) * Math.PI * 2 + rand.signed(0.4);
    const at = lip + 16 + Math.pow(rand.next(), 1.4) * (reach * 0.75 - lip - 16);
    const x = Math.cos(angle) * at;
    const z = Math.sin(angle) * at;
    dummy.position.set(x, Math.max(-(drop + 10), valleyHeight(x, z)) + rand.between(3, 12), z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(rand.between(34, 68), rand.between(12, 22), 1);
    dummy.updateMatrix();
    banks.setMatrixAt(puffAt, dummy.matrix);
    puffAt += 1;
  }
  banks.count = puffAt;
  banks.instanceMatrix.needsUpdate = true;
  group.add(banks);

  // ---- smoke -------------------------------------------------------------------------------------
  const plumeCount = Math.max(0, Math.round(cfg.plumes ?? 3));
  const plumeGeometry = new THREE.PlaneGeometry(1, 1);
  plumeGeometry.translate(0, 0.5, 0);
  const plumeMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uMap: { value: softTexture('rgba(220,222,226,0.85)') },
      uFogHigh: { value: new THREE.Vector3(fogHigh.r, fogHigh.g, fogHigh.b) },
      uFogLow: { value: new THREE.Vector3(fogLow.r, fogLow.g, fogLow.b) },
      uRise: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uHubDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // The plume leans downwind as it rises, off the one wind field, so it bends with the grass below.
        vec4 centre = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        centre.xz += uHubDir * vUv.y * vUv.y * 4.0;
        vec4 mvCentre = viewMatrix * centre;
        // Wider at the top than the root, so a plume opens as it rises out of the depth.
        mvCentre.xy += position.xy * vec2( 5.5 + vUv.y * 3.0, 15.0 ) * ( 0.6 + instanceMatrix[ 0 ][ 0 ] );
        gl_Position = projectionMatrix * mvCentre;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uFogHigh;
      uniform vec3 uFogLow;
      uniform float uRise;
      varying vec2 vUv;
      void main() {
        float rise = fract( vUv.y - uRise );
        float soft = texture2D( uMap, vec2( vUv.x, rise ) ).a;
        float body = smoothstep( 0.0, 0.35, vUv.y ) * ( 1.0 - smoothstep( 0.5, 1.0, vUv.y ) );
        float alpha = soft * body * 0.45;
        vec3 col = mix( uFogLow, uFogHigh, vUv.y );
        if ( alpha < 0.01 ) discard;
        gl_FragColor = vec4( col, alpha );
      }
    `,
  });
  plumeMaterial.uniforms.uHubDir = hubWind.uniforms.uHubDir;
  const plumes = new THREE.InstancedMesh(plumeGeometry, plumeMaterial, Math.max(1, plumeCount));
  plumes.name = 'depth-plumes';
  plumes.frustumCulled = false;
  for (let i = 0; i < plumeCount; i += 1) {
    const angle = rand.between(0, Math.PI * 2);
    const distance = lip + rand.between(12, 28);
    dummy.position.set(Math.cos(angle) * distance, -(drop + 8) - rand.between(0, 5), Math.sin(angle) * distance);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(rand.between(0.9, 1.7));
    dummy.updateMatrix();
    plumes.setMatrixAt(i, dummy.matrix);
  }
  plumes.instanceMatrix.needsUpdate = true;
  group.add(plumes);

  let rise = 0;
  return {
    group,
    // Where the distant trees stand; plants.js builds and paints them.
    treeSpots: spots,
    valleyHeight,
    plumes,
    banks,
    // Called once a frame: the smoke's clock. The banks read the shared gust clock themselves.
    update(dt) {
      rise = (rise + dt * 0.05) % 1;
      plumeMaterial.uniforms.uRise.value = rise;
    },
    stats: {
      trees: spots.length,
      valleyTrees: valleyPlaced,
      valleyTriangles: triangleCount(valleyGeometry),
      ledgeTriangles,
      highestLedge,
      ledges: ledgeParts.length,
      rings,
      perRing,
      plumes: plumeCount,
      mist: puffAt,
      drawCalls: 4,
    },
  };
}
