// The portal: the kit's own gate arch scaled up, its opening filled with white water noise, and the one
// thing a body walks up to and presses a key on.
//
// The door is not modelled here. `gate_arch` is cloned out of assets/mapctrl_kit.glb at CFG.portal.scale,
// so the portal is the same stone as the walls it stands in; its opening comes from CFG.portal.model,
// which is that piece's own measurement (see portalFootprint in config.js), so the water fills the arch
// the door actually leaves at any scale. Until the kit has loaded — or if it never does — a plain frame
// built from the same numbers stands in its place: the size, the surface and the collision are one set of
// numbers whatever is drawn over them.
//
// The surface is an ARCH, not a rectangle: its top edge is the measured soffit, because the piece's hole
// rises 0.30 m over its springline and a rectangle inside the opening leaves that crescent of arch empty.
// It is its own ShaderMaterial: the one emissive thing in the scene, and it has to move. It follows the
// scene's rule — four hard bands, no smooth gradient — and it writes LINEAR light like every other
// material in the chain, converting the palette's display values on the way in. Writing display numbers
// straight out is what made it a still white shape: every band sat above the bloom threshold, so the halo
// swallowed the bands and nothing of the flow was left to see.

import * as THREE from 'three';
import { CFG, PALETTE, portalFootprint } from '../config.js';
import { toonMaterial } from '../render/toon.js';
import { addOutline } from '../render/outline.js';
import { xrayShaderMaterial, XRAY_SHADER_FRAGMENT } from '../render/xray.js';

// A palette colour as linear light. three converts sRGB input into the working space on construction,
// which is exactly the space the shader has to write to.
function linear(hex) {
  const color = new THREE.Color(hex);
  return new THREE.Vector3(color.r, color.g, color.b);
}

const SURFACE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vXrayView;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vXrayView = mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SURFACE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  uniform float uBright;
  // Width over height, so the noise stays isotropic on an opening taller than it is wide.
  uniform float uAspect;
  // The opening's own shape, in metres: half its width, its height at the crown, and the soffit sampled
  // across it. The lip is measured against that curve, so the light runs along the arch instead of around
  // the corners of a box the arch does not fill.
  uniform float uHalf;
  uniform float uCrown;
  uniform float uLip;
  uniform sampler2D uHead;
  uniform vec3 uBand[4];

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // Distance to the nearest cell edge (F2 - F1): the bright veins of the reference's portal.
  float cellEdge(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = vec2(hash(i + g), hash(i + g + 17.3));
        o = 0.5 + 0.42 * sin(t * 0.6 + 6.2831 * o);
        float d = length(g + o - f);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
      }
    }
    return f2 - f1;
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(13.7, 7.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    xrayClip();
    vec2 uv = vec2(vUv.x * uAspect, vUv.y);
    float t = uTime * uFlow;

    // Two warps moving opposite ways, the way the surface of water does when seen from above: the
    // sample point is pushed around by one field while the other field carries the detail.
    vec2 warp = vec2(
      fbm(uv * 3.1 + vec2(t * 0.11, -t * 0.07)),
      fbm(uv * 3.1 + vec2(-t * 0.09, t * 0.13) + 5.2)
    );

    float swell = fbm(uv * 4.6 + warp * 1.8 + vec2(0.0, t * 0.22));
    float chop = fbm(uv * 9.0 - warp * 2.4 + vec2(t * 0.26, -t * 0.18));

    // fbm clusters around 0.5, so the raw sum only ever crossed the two middle steps: the face came out
    // two greys and read as still, however fast it flowed. It is stretched to its own measured range
    // first (0.26 .. 0.82, sampled over the opening), which is what puts all four bands on the surface —
    // about 5% dark, 30% mid, 53% light and 12% white.
    float raw = swell * 0.7 + chop * 0.45;
    float level = clamp((raw - 0.26) / 0.56, 0.0, 1.0);
    // The cells: dark cobalt bodies with bright veins between them, drifting with the warp.
    float veins = 1.0 - smoothstep(0.015, 0.075, cellEdge(uv * 8.5 + warp * 0.7, t));
    level = mix(0.35 + level * 0.45, 1.0, veins * 0.9);

    // Grey to white in four hard steps, in linear light: the bands are the water's shape, and stepping
    // them is what ties the surface to a room where every other edge steps too.
    vec3 col = uBand[0];
    col = mix(col, uBand[1], step(0.23, level));
    col = mix(col, uBand[2], step(0.43, level));
    col = mix(col, uBand[3], step(0.75, level));

    // Thin crests riding the current rather than a stripe lying across it. This is the only part of the
    // surface pushed past white, and it is thin, so the spill is a line of light and not a wash.
    float crest = sin(uv.y * 26.0 + warp.x * 13.0 - t * 2.2 + chop * 3.0);
    col += vec3(0.55) * smoothstep(0.88, 1.0, crest) * smoothstep(0.34, 0.90, level);

    // The lip: where the water meets the stone it is brightest, which holds the eye at the door. The
    // distance is to the actual edge — the sole, the jambs, and the arch overhead — so the light follows
    // the opening's outline rather than the corners of its bounding box.
    float x = (vUv.x * 2.0 - 1.0) * uHalf;
    float y = vUv.y * uCrown;
    float head = texture2D(uHead, vec2(vUv.x, 0.5)).r * uCrown;
    float edge = min(min(y, head - y), uHalf - abs(x));
    float lip = 1.0 - smoothstep(0.0, uLip, edge);
    col = mix(col, uBand[3] * 1.15, lip * 0.45);

    gl_FragColor = vec4(col * uBright, 1.0);
  }
`;

export function createPortal({ x = 0, z = 0, rotY = 0, label = 'portal', ground = 0, template = null } = {}) {
  const foot = portalFootprint();
  const group = new THREE.Group();
  group.name = `portal-${label}`;
  group.position.set(x, ground, z);
  group.rotation.y = rotY;

  const door = new THREE.Group();
  door.name = `portal-door-${label}`;
  group.add(door);

  // The stand-in, in the palette's stone: the door's own mass, its posts either side of the lane and the
  // head over it. It is what the blockout room gets, and what stays behind the kit's door if the file
  // never loads. useDoor lays the kit's clone over it and hides it.
  const plain = new THREE.Group();
  plain.name = `portal-frame-${label}`;
  door.add(plain);

  const stone = toonMaterial(PALETTE.portal.stone);
  const stoneEdge = toonMaterial(PALETTE.portal.trim);

  function block(w, h, d, bx, by, bz, material = stone) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(bx, by, bz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addOutline(mesh);
    plain.add(mesh);
    return mesh;
  }

  block(foot.frameRight - foot.laneHalf, foot.height, foot.depth,
    (foot.laneHalf + foot.frameRight) / 2, foot.height / 2, 0, stone);
  block(foot.laneHalf - foot.frameLeft, foot.height, foot.depth,
    (foot.frameLeft - foot.laneHalf) / 2, foot.height / 2, 0, stone);
  block(foot.laneHalf * 2, foot.height - foot.crown, foot.depth,
    0, foot.crown + (foot.height - foot.crown) / 2, 0, stoneEdge);

  // The kit's gate arch over the stand-in. Cloned, never shared, so the template keeps its zeroed
  // transform for the room to use; shifted so its LANE — not its frame — lands on the group's origin.
  let skinned = null;
  function useDoor(piece) {
    if (CFG.portal.frame === 'hub') {
      door.visible = false;
      return false;
    }
    if (!piece || skinned) return false;
    const clone = piece.clone(true);
    clone.name = `portal-door-kit-${label}`;
    clone.scale.setScalar(foot.scale);
    clone.position.set(foot.doorOffsetX, 0, 0);
    clone.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    skinned = clone;
    door.add(clone);
    plain.visible = false;
    return true;
  }

  if (template || CFG.portal.frame === 'hub') useDoor(template);

  // The water: an arch filling the opening, its top edge the measured soffit — the piece's hole rises
  // 0.30 m over its springline, so a rectangle inside the opening leaves that crescent empty. The uv runs
  // 0..1 over the opening's own box, so one flow crosses the face whatever the door's size, and the
  // shader's lip measures against this outline. It sits at the opening's mid-depth, so the stone's reveal
  // reads around it.
  const arch = new THREE.Shape();
  arch.moveTo(-foot.laneHalf, 0);
  // Up the near jamb to the soffit's first measured height, across the soffit, then down the far jamb —
  // so the water spans the opening's full width at both ends even where the profile's last sample stops a
  // few centimetres short of it.
  arch.lineTo(-foot.laneHalf, foot.outline[0][1]);
  for (const [px, py] of foot.outline) arch.lineTo(px, py);
  arch.lineTo(foot.laneHalf, foot.outline[foot.outline.length - 1][1]);
  arch.lineTo(foot.laneHalf, 0);
  arch.closePath();
  const surfaceGeometry = new THREE.ShapeGeometry(arch);

  // The soffit as one column of heights, so the shader knows how tall the opening is at each x without
  // carrying the profile as a uniform array. The outline is single-valued in x — it climbs from one
  // shoulder to the crown and falls away again — so a lerp between its neighbours is the exact height. It
  // is stored as a byte of the crown, which is 2.7 cm of resolution on a 20 cm lip: no reason to make the
  // card carry float textures for it.
  const HEAD = 64;
  const headData = new Uint8Array(HEAD);
  const out = foot.outline;
  for (let i = 0; i < HEAD; i += 1) {
    const x = (((i + 0.5) / HEAD) * 2 - 1) * foot.laneHalf;
    let y = x <= out[0][0] ? out[0][1] : out[out.length - 1][1];
    for (let j = 1; j < out.length; j += 1) {
      const [x0, y0] = out[j - 1];
      const [x1, y1] = out[j];
      const lo = Math.min(x0, x1);
      const hi = Math.max(x0, x1);
      if (x >= lo && x <= hi) y = x1 === x0 ? Math.max(y0, y1) : y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
    }
    headData[i] = Math.round(Math.min(1, Math.max(0, y / foot.crown)) * 255);
  }
  const headTexture = new THREE.DataTexture(headData, HEAD, 1, THREE.RedFormat);
  headTexture.minFilter = THREE.LinearFilter;
  headTexture.magFilter = THREE.LinearFilter;
  headTexture.unpackAlignment = 1;
  headTexture.needsUpdate = true;

  // uv from the opening's own box: u across its width, v up to its crown.
  const positions = surfaceGeometry.attributes.position;
  const uvs = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i += 1) {
    uvs[i * 2] = (positions.getX(i) + foot.laneHalf) / (foot.laneHalf * 2);
    uvs[i * 2 + 1] = positions.getY(i) / foot.crown;
  }
  surfaceGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  const uniforms = {
    uTime: { value: 0 },
    uFlow: { value: CFG.portal.flow },
    uBright: { value: CFG.portal.brightness },
    uAspect: { value: (foot.laneHalf * 2) / foot.crown },
    uHalf: { value: foot.laneHalf },
    uCrown: { value: foot.crown },
    uLip: { value: foot.crown * 0.03 },
    uHead: { value: headTexture },
    uBand: { value: PALETTE.portal.water.map(linear) },
  };

  const surface = new THREE.Mesh(
    surfaceGeometry,
    xrayShaderMaterial(new THREE.ShaderMaterial({
      uniforms: { ...uniforms },
      vertexShader: SURFACE_VERTEX,
      fragmentShader: XRAY_SHADER_FRAGMENT + SURFACE_FRAGMENT,
      side: THREE.DoubleSide,
    })),
  );
  surface.name = `portal-surface-${label}`;
  group.add(surface);

  // The surface lights the ground in front of it. Kept low and close: it is a rim of light on the stone,
  // not a lamp for the room, and it costs one point light with no shadow.
  const glow = new THREE.PointLight(PALETTE.portal.light, CFG.portal.glow ?? 9, 14, 1.6);
  glow.position.set(0, foot.crown * 0.45, foot.depth / 2 + 1.1);
  group.add(glow);

  // The door is solid: the two posts and the slab across the lane. The slab is what stops a body walking
  // through the water without pressing anything. Both portals stand square to an axis, so the boxes are
  // axis-aligned; a turned one would have to take the rotated corners instead.
  const minZ = z - foot.depth / 2;
  const maxZ = z + foot.depth / 2;
  const boxes = [
    { kind: 'portal', minX: x + foot.frameLeft, maxX: x - foot.laneHalf, minZ, maxZ },
    { kind: 'portal', minX: x + foot.laneHalf, maxX: x + foot.frameRight, minZ, maxZ },
    { kind: 'portal', minX: x - foot.laneHalf, maxX: x + foot.laneHalf, minZ, maxZ },
  ];

  const centre = new THREE.Vector3(x, ground, z);

  // Moves the door and its collision together.
  function moveTo(nx, nz) {
    const dx = nx - centre.x;
    const dz = nz - centre.z;
    group.position.x += dx;
    group.position.z += dz;
    for (const box of boxes) {
      box.minX += dx; box.maxX += dx; box.minZ += dz; box.maxZ += dz;
    }
    centre.x = nx;
    centre.z = nz;
  }

  return {
    group,
    label,
    position: centre,
    boxes,
    surface,
    // Called once the kit lands: the door takes the place of the stand-in frame.
    useDoor,
    get skinned() {
      return Boolean(skinned);
    },
    // Called once a frame: the flow, and the brightness and speed the panel writes.
    update(dt) {
      // The hub's arch is rebuilt wherever CFG.portal says the door is; the water follows it there, so the
      // two can never stand apart (a preset or a slider that moves one moves both).
      if (label === 'portal' && (CFG.portal.x !== centre.x || CFG.portal.z !== centre.z)) moveTo(CFG.portal.x, CFG.portal.z);
      uniforms.uTime.value += dt;
      uniforms.uFlow.value = CFG.portal.flow;
      uniforms.uBright.value = CFG.portal.brightness;
    },
    // How close a body is, on the ground plane, in metres.
    distanceTo(point) {
      return Math.hypot(point.x - centre.x, point.z - centre.z);
    },
    near(point) {
      return this.distanceTo(point) <= CFG.portal.reach;
    },
    get promptText() {
      return `◈ ${label} · press E to cross`;
    },
  };
}
