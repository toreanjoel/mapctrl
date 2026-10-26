import * as THREE from 'three';
// The same line as stone.js's, word for word: the build keeps one copy of each bare import line, and two
// different lines naming mergeVertices would declare it twice.
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, extendMaterial, computeConvexity } from './util.js';
import { makeRockTextures } from './textures.js';

/*
 * Stylised rocks.
 *
 * Shape: a sphere cut by random planes (the "tangent cut" method): each cut leaves a flat
 * facet, a soft bevel where facets meet, and the cut depth slides the result from round
 * (shallow cuts) to blocky (deep cuts). That reads as chiselled stone, not a noise blob.
 *
 * Shading: world-space triplanar texturing (so a rock can be scaled to any size and keep
 * the same texel density), a top-to-bottom colour gradient, faint sedimentary bands,
 * vertical weathering streaks, light worn edges and dark creases from per-vertex
 * convexity, and moss that grows on upward-facing surfaces.
 */

export const ROCK_PALETTES = {
  // cool purple-grey stone, matches the castle walls in the reference
  slate: { light: '#aba8ac', dark: '#3d3b41', top: '#f6eee6', bottom: '#a7abc4', moss: '#5f7a2e' },
  // warmer, sandier stone
  sandstone: { light: '#c4ab90', dark: '#5a4636', top: '#fff0dc', bottom: '#a094a8', moss: '#7a9135' },
  // near-black volcanic stone
  basalt: { light: '#77727c', dark: '#25222a', top: '#e8e0e0', bottom: '#7c86b0', moss: '#5d7a2e' },
};

const ROCK_GLSL = /* glsl */ `
uniform sampler2D uRockMap;
uniform sampler2D uRockNrm;
uniform float uRockScale;
uniform vec3 uRockLight, uRockDark, uRockTop, uRockBottom, uMossColor;
uniform float uGradTop, uGradBottom;
uniform float uMoss, uMossStart, uEdge, uCavity, uStrata, uStrataScale, uStreaks, uNormalStrength;
varying vec3 vRWP;
varying vec3 vRWN;
varying float vCurv;
#ifdef ROCK_AO
varying float vAO;
varying float vSoil;
uniform vec3 uSoilColor, uClayColor, uHumusColor;
#endif
float rHash( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float rNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rHash( i ), rHash( i + vec2( 1, 0 ) ), u.x ), mix( rHash( i + vec2( 0, 1 ) ), rHash( i + vec2( 1, 1 ) ), u.x ), u.y );
}
`;

export function rockMod(uniforms) {
  return {
    key: 'rock',
    apply(shader) {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float curv;\nvarying vec3 vRWP;\nvarying vec3 vRWN;\nvarying float vCurv;\n#ifdef ROCK_AO\nattribute float ao;\nvarying float vAO;\nattribute float soil;\nvarying float vSoil;\n#endif')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          {
            vec4 rp = vec4( transformed, 1.0 );
            vec3 rn = objectNormal;
            #ifdef USE_INSTANCING
              rp = instanceMatrix * rp;
              rn = mat3( instanceMatrix ) * rn;
            #endif
            vRWP = ( modelMatrix * rp ).xyz;
            vRWN = normalize( mat3( modelMatrix ) * rn );
            vCurv = curv;
            #ifdef ROCK_AO
              vAO = ao;
              vSoil = soil;
            #endif
          }`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${ROCK_GLSL}`)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec3 rN = normalize( vRWN );
          vec3 rBW = pow( abs( rN ), vec3( 4.0 ) ); rBW /= ( rBW.x + rBW.y + rBW.z );
          vec3 rP = vRWP * uRockScale;
          vec4 rT = texture2D( uRockMap, rP.zy ) * rBW.x + texture2D( uRockMap, rP.xz ) * rBW.y + texture2D( uRockMap, rP.xy ) * rBW.z;
          {
            float g = clamp( ( vRWP.y - uGradBottom ) / max( uGradTop - uGradBottom, 1e-3 ), 0.0, 1.0 );
            vec3 col = mix( uRockDark, uRockLight, rT.r );
            col *= mix( uRockBottom, uRockTop, g );
            // sedimentary banding: soft light/dark layers, gently warped
            float band = rNoise( vec2( vRWP.y * uStrataScale + rNoise( vRWP.xz * 0.04 ) * 2.5, 3.7 ) );
            col *= 1.0 + ( band - 0.5 ) * uStrata * 2.0;
            // weathering streaks run down steep faces
            float steep = 1.0 - abs( rN.y );
            float streak = rNoise( vec2( ( vRWP.x + vRWP.z ) * 1.7, vRWP.y * 0.09 ) ) * 0.7 + rNoise( vec2( ( vRWP.x - vRWP.z ) * 3.1, vRWP.y * 0.2 ) ) * 0.3;
            col *= 1.0 - uStreaks * smoothstep( 0.5, 0.85, streak ) * steep;
            // worn edges catch light, creases hold dirt
            #ifdef ROCK_AO
              col *= 1.0 + uEdge * smoothstep( 0.05, 0.55, vCurv ) * ( 1.0 - vSoil );
            #else
              col *= 1.0 + uEdge * smoothstep( 0.05, 0.55, vCurv );
            #endif
            col *= 1.0 - uCavity * smoothstep( 0.03, 0.5, -vCurv );
            col *= mix( 0.78, 1.0, rT.a );
            // moss on surfaces facing up
            float mN = rNoise( vRWP.xz * 0.7 ) * 0.6 + rNoise( vRWP.xz * 2.3 ) * 0.4;
            float mossPatch = smoothstep( 0.3, 0.7, rNoise( vRWP.xz * 0.35 + 11.0 ) );
            float moss = smoothstep( uMossStart, uMossStart + 0.18, rN.y + ( mN - 0.5 ) * 0.7 - max( vCurv, 0.0 ) * 0.5 ) * uMoss * ( 0.35 + 0.65 * mossPatch );
            vec3 mossCol = uMossColor * ( 0.75 + 0.5 * mN );
            col = mix( col, mossCol, moss );
            #ifdef ROCK_AO
              // soil: earthy base with lighter clay streaks running down, darker humus under the
              // turf, small stones, and roots of moss creeping down from the lip
              if ( vSoil > 0.001 ) {
                float sN = rNoise( vec2( ( vRWP.x + vRWP.z ) * 0.9, vRWP.y * 3.2 ) );
                float sN2 = rNoise( vRWP.xz * 1.7 + vRWP.y * 0.6 );
                vec3 soilCol = mix( uSoilColor, uClayColor, smoothstep( 0.45, 0.8, sN ) * 0.8 );
                soilCol = mix( soilCol, uHumusColor, smoothstep( -2.2, -0.9, vRWP.y ) * 0.45 );
                soilCol *= 0.85 + 0.3 * rT.r;                                  // grit and stones
                float mossy = smoothstep( -1.9, -0.95, vRWP.y + ( sN2 - 0.5 ) * 0.8 ) * 0.75;
                soilCol = mix( soilCol, uMossColor * 0.7, mossy );
                col = mix( col, soilCol, vSoil );
              }
              // baked crevice occlusion, tinted cool so deep cracks read blue-violet, not black
              col *= mix( mix( vec3( 0.32, 0.3, 0.46 ), vec3( 0.45, 0.38, 0.36 ), vSoil ), vec3( 1.0 ), smoothstep( 0.15, 1.0, vAO ) );
            #endif
            diffuseColor.rgb *= col;
          }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          {
            vec3 tX = texture2D( uRockNrm, rP.zy ).xyz * 2.0 - 1.0;
            vec3 tY = texture2D( uRockNrm, rP.xz ).xyz * 2.0 - 1.0;
            vec3 tZ = texture2D( uRockNrm, rP.xy ).xyz * 2.0 - 1.0;
            // whiteout blend of the three projections
            vec3 nX = vec3( tX.xy + rN.zy, abs( tX.z ) * rN.x );
            vec3 nY = vec3( tY.xy + rN.xz, abs( tY.z ) * rN.y );
            vec3 nZ = vec3( tZ.xy + rN.xy, abs( tZ.z ) * rN.z );
            vec3 nW = normalize( nX.zyx * rBW.x + nY.xzy * rBW.y + nZ.xyz * rBW.z );
            float nStr = uNormalStrength;
            #ifdef ROCK_AO
              nStr *= 1.0 - 0.6 * vSoil; // soil is smoother than rock
            #endif
            nW = normalize( mix( rN, nW, nStr ) );
            normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz );
          }`
        );
    },
  };
}

let rockTex = null;
const getRockTex = () => (rockTex ||= makeRockTextures());

/**
 * Rock material. Share one per look. Options:
 *   palette     'slate' | 'sandstone' | 'basalt' | { light, dark, top, bottom, moss }
 *   gradTop/gradBottom  world heights of the top and bottom of the colour gradient
 *   moss        0..1 amount of moss on upward faces
 *   textureScale  texture repeats per metre (0.3 = one repeat every ~3.3 m)
 *   vertexColors  multiply by the geometry's colour attribute (per-block tones in walls)
 *   bakedAO     use the geometry's `ao` attribute (floating island rock has one)
 *   mods        extra shader patches (e.g. height fog)
 * The returned material has `.rockUniforms` you can tweak live.
 */
export function labCreateRockMaterial({
  palette = 'slate', gradTop = 2, gradBottom = -30, moss = 0.85, mossStart = 0.68,
  textureScale = 0.2, edge = 0.65, cavity = 0.45, strata = 0.12, strataScale = 0.55,
  streaks = 0.28, normalStrength = 1, bakedAO = false, vertexColors = false, roughness = 0.92, mods = [],
} = {}) {
  const pal = typeof palette === 'string' ? ROCK_PALETTES[palette] : palette;
  const tex = getRockTex();
  const uniforms = {
    uRockMap: { value: tex.map }, uRockNrm: { value: tex.normalMap }, uRockScale: { value: textureScale },
    uRockLight: { value: new THREE.Color(pal.light) }, uRockDark: { value: new THREE.Color(pal.dark) },
    uRockTop: { value: new THREE.Color(pal.top) }, uRockBottom: { value: new THREE.Color(pal.bottom) },
    uMossColor: { value: new THREE.Color(pal.moss) },
    uGradTop: { value: gradTop }, uGradBottom: { value: gradBottom },
    uMoss: { value: moss }, uMossStart: { value: mossStart }, uEdge: { value: edge }, uCavity: { value: cavity },
    uStrata: { value: strata }, uStrataScale: { value: strataScale }, uStreaks: { value: streaks },
    uNormalStrength: { value: normalStrength },
    uSoilColor: { value: new THREE.Color('#6e5038') }, uClayColor: { value: new THREE.Color('#9c7a58') }, uHumusColor: { value: new THREE.Color('#3a2b21') },
  };
  const mat = extendMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0, vertexColors }), rockMod(uniforms), ...mods);
  if (bakedAO) {
    // geometry must carry an `ao` attribute (0 = fully occluded, 1 = open); islands do
    mat.defines = { ...(mat.defines || {}), ROCK_AO: '' };
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '|ao';
  }
  mat.rockUniforms = uniforms;
  /** Recolour live, e.g. when switching colour scheme. */
  mat.setPalette = (p) => {
    uniforms.uRockLight.value.set(p.light); uniforms.uRockDark.value.set(p.dark);
    uniforms.uRockTop.value.set(p.top); uniforms.uRockBottom.value.set(p.bottom);
    uniforms.uMossColor.value.set(p.moss);
  };
  return mat;
}

// --- geometry ----------------------------------------------------------------

function makeNoise3(seed) {
  const r = mulberry32(seed);
  const P = Float32Array.from({ length: 512 }, () => r());
  const h = (x, y, z) => P[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 511];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
    const L = (a, b, t) => a + (b - a) * t;
    return L(
      L(L(h(xi, yi, zi), h(xi + 1, yi, zi), fx), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
      L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy),
      fz
    );
  };
}

export const LAB_ROCK_SHAPES = {
  boulder: { stretch: [1.1, 0.78, 1], cuts: 17, depthMin: 0.1, depthMax: 0.34, bevel: 0.022, flatBottom: 0.45 },
  slab: { stretch: [1.45, 0.5, 1.1], cuts: 13, depthMin: 0.15, depthMax: 0.4, bevel: 0.02, flatBottom: 0.3 },
  block: { stretch: [1, 0.9, 1], cuts: 11, depthMin: 0.24, depthMax: 0.45, bevel: 0.02, flatBottom: 0.4 },
  spire: { stretch: [0.75, 2.2, 0.75], cuts: 16, depthMin: 0.1, depthMax: 0.36, bevel: 0.025, flatBottom: 0.75, taper: 0.45 },
  pebble: { stretch: [1, 0.6, 0.85], cuts: 6, depthMin: 0.04, depthMax: 0.18, bevel: 0.08, flatBottom: 0.5, detail: 6 },
};

/**
 * Faceted rock geometry (`detail` = subdivisions per icosahedron edge; 14 gives ~2.2k verts),
 * unit-ish size (about 2 * stretch across) times `size`.
 * shape: a LAB_ROCK_SHAPES key, overridden by any explicit option.
 *   cuts        number of plane cuts (more = more facets)
 *   depthMin/Max  how deep each cut goes (0.05 rounded ... 0.4 blocky)
 *   bevel       softness where facets meet
 *   flatBottom  flatten below this fraction of the height (null = keep round)
 *   taper       0..1, narrows the bottom (spires hanging down use this flipped)
 *   point       'up' or 'down': which way a taper points
 *   endCuts     extra cuts across the pointed end, for a broken (not rounded) tip
 *   sideBias    < 1 aims the cuts at the sides (good for tall spires), 1 = any direction
 */
export function labCreateRockGeometry(options = {}) {
  const preset = LAB_ROCK_SHAPES[options.shape || 'boulder'] || LAB_ROCK_SHAPES.boulder;
  const o = { detail: 14, seed: 1, size: 1, noise: 0.06, taper: 0, point: 'up', ...preset, ...options };
  const rng = mulberry32((o.seed * 7919 + 13) >>> 0);
  const n3 = makeNoise3(o.seed + 101);
  let g = new THREE.IcosahedronGeometry(1, o.detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position;
  const [sx, sy, sz] = o.stretch;
  const v = new THREE.Vector3(), u = new THREE.Vector3();
  // 1. shape the blob: lumpiness, stretch, taper
  const P = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 + (n3(v.x * 1.6 + 7, v.y * 1.6, v.z * 1.6) - 0.5) * o.noise * 2;
    v.multiplyScalar(k);
    v.set(v.x * sx, v.y * sy, v.z * sz);
    if (o.taper) {
      const t = THREE.MathUtils.clamp((v.y / sy + 1) / 2, 0, 1); // 0 bottom .. 1 top
      const along = o.point === 'down' ? t : 1 - t;
      const f = 1 - o.taper * (1 - along) ** 1.4;
      v.x *= f; v.z *= f;
    }
    P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
  }
  // 2. choose cut planes against the actual shape (its support in each direction)
  const support = (n) => {
    let m = -Infinity;
    for (let i = 0; i < pos.count; i++) m = Math.max(m, P[i * 3] * n.x + P[i * 3 + 1] * n.y + P[i * 3 + 2] * n.z);
    return m;
  };
  const cuts = [];
  for (let i = 0; i < o.cuts; i++) {
    const z = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    // sideBias < 1 tilts cuts toward horizontal, faceting the long sides of tall pieces
    u.set(r * Math.cos(a), z * (o.sideBias ?? 1), r * Math.sin(a)).normalize();
    const h = support(u), w = Math.min(h, Math.sqrt((sx * u.x) ** 2 + (sy * u.y) ** 2 + (sz * u.z) ** 2));
    cuts.push({ n: u.clone(), c: h - w * (o.depthMin + (o.depthMax - o.depthMin) * rng()) });
  }
  // end cuts: broken, flat-ish faces across the pointed end (no rounded bullet tips)
  for (let i = 0; i < (o.endCuts || 0); i++) {
    const end = o.point === 'down' ? -1 : 1;
    u.set(rng() * 1.1 - 0.55, end, rng() * 1.1 - 0.55).normalize();
    const h = support(u);
    cuts.push({ n: u.clone(), c: h - sy * (0.12 + 0.2 * rng()) });
  }
  // 3. cut
  const b = Math.max(1e-3, o.bevel);
  for (let i = 0; i < pos.count; i++) {
    v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (const { n, c } of cuts) {
      const s = v.dot(n) - c;
      if (s > -b * 6) {
        // soft projection onto the cut plane (softplus): flat facet with a rounded bevel
        const soft = s > 0 ? s + b * Math.log1p(Math.exp(-s / b)) : b * Math.log1p(Math.exp(s / b));
        v.addScaledVector(n, -soft);
      }
    }
    if (o.flatBottom != null) {
      const fb = -o.flatBottom * sy;
      if (o.point === 'down') { const top = -fb; if (v.y > top) v.y = top + (v.y - top) * 0.15; }
      else if (v.y < fb) v.y = fb + (v.y - fb) * 0.15;
    }
    v.multiplyScalar(o.size);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  computeConvexity(g);
  g.computeBoundingSphere();
  return g;
}

/** A ready mesh. Pass `material` (from labCreateRockMaterial) to share one across rocks. */
export function createRock(options = {}) {
  const geo = labCreateRockGeometry(options);
  const mesh = new THREE.Mesh(geo, options.material || labCreateRockMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'rock';
  return mesh;
}
