import * as THREE from 'three';

/**
 * Shared wind state. Every material that uses the tree or grass wind mods
 * references these exact uniform objects, so changing a value here moves the
 * whole scene at once. If you already have a wind system, write your values
 * into these each frame (or replace WIND_GLSL with your own field).
 */
export const windUniforms = {
  uTime: { value: 0 },
  uWindDir: { value: new THREE.Vector2(0.85, 0.5).normalize() }, // world XZ
  uWindStrength: { value: 1.0 },
  uGustStrength: { value: 1.0 },
  uGustScale: { value: 0.05 },   // 1 / size of a gust patch in world units
  uGustSpeed: { value: 7.0 },    // how fast gust patches travel downwind (units/sec)
  uTreeSway: { value: 0.18 },    // whole-tree lean at the top, world units
  uBranchSway: { value: 0.16 },  // limb bob, world units
  uLeafFlutter: { value: 0.05 }, // leaf clump jitter, world units
  uGrassBend: { value: 0.6 },    // grass tip bend, fraction of blade height
  uGrassSheen: { value: 0.35 },  // how much gusts brighten grass tips
};

/** Gust field shared by grass and trees so a gust visibly rolls through both. */
export const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2  uWindDir;
uniform float uWindStrength;
uniform float uGustStrength;
uniform float uGustScale;
uniform float uGustSpeed;
float wHash( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float wNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wHash( i ), wHash( i + vec2( 1.0, 0.0 ) ), u.x ),
              mix( wHash( i + vec2( 0.0, 1.0 ) ), wHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
vec2 windDir() { return normalize( uWindDir + vec2( 1e-5 ) ); }
// 0..1 rolling gust field that travels downwind
float windGust( vec2 xz ) {
  vec2 d = windDir();
  vec2 q = ( xz - d * uTime * uGustSpeed ) * uGustScale;
  float n = wNoise( q ) * 0.65 + wNoise( q * 2.17 + 13.7 ) * 0.35;
  return smoothstep( 0.3, 0.85, n );
}
`;

/*
 * Tree vertex attribute `windData` (vec4), also baked to uv1 (x,y) and uv2 (z,w):
 *   x  trunk sway weight   0 at the ground -> 1 at the crown (height based, curved)
 *   y  limb phase          0..1, shared by a limb, its sub-branches and their leaves
 *   z  branch bend weight  0 on the trunk, rises along limbs and twigs
 *   w  leaf flutter        0 on wood, ~1 on leaf cards
 */
const TREE_WIND_GLSL = /* glsl */ `
attribute vec4 windData;
uniform float uTreeSway;
uniform float uBranchSway;
uniform float uLeafFlutter;
vec3 treeOrigin() {
#ifdef USE_INSTANCING
  return ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#else
  return ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#endif
}
mat3 treeBasis() {
#ifdef USE_INSTANCING
  return mat3( modelMatrix ) * mat3( instanceMatrix );
#else
  return mat3( modelMatrix );
#endif
}
vec3 treeWindOffset( vec3 p, vec3 n, vec4 wd ) {
  vec3 o = treeOrigin();
  mat3 basis = treeBasis();
  vec2 d = windDir();
  vec3 D = vec3( d.x, 0.0, d.y );
  vec3 P = vec3( -d.y, 0.0, d.x );
  float g = windGust( o.xz );
  float s = uWindStrength * ( 0.45 + g * uGustStrength );
  float ph = dot( o.xz, vec2( 0.37, 0.71 ) );
  float t = uTime;

  // 1. whole tree leans downwind and rocks slowly
  float rock = 0.65 + 0.35 * sin( t * 0.8 + ph ) + 0.15 * sin( t * 1.9 + ph * 1.7 );
  vec3 off = D * ( s * rock * uTreeSway * wd.x );
  off.y -= s * uTreeSway * wd.x * wd.x * 0.12;

  // 2. limbs bob, each limb on its own phase
  float bp = wd.y * 6.2831853;
  float b = sin( t * ( 1.6 + wd.y ) + bp + ph ) * 0.6 + sin( t * 2.9 + bp * 1.3 ) * 0.3;
  off += ( P * b * 0.7 + vec3( 0.0, b * 0.45, 0.0 ) + D * ( 0.6 + 0.4 * b ) ) * ( wd.z * s * uBranchSway );

  // 3. leaf clumps flutter
  vec3 nw = normalize( basis * n );
  float f = sin( t * ( 7.0 + wd.y * 3.0 ) + dot( p, vec3( 2.3, 3.1, 1.7 ) ) + bp * 4.0 );
  off += ( nw * 0.7 + P * 0.3 ) * ( f * wd.w * ( 0.35 + g ) * uWindStrength * uLeafFlutter );

  return inverse( basis ) * off;
}
`;

/** Patch for tree bark and leaf materials (and their shadow depth materials). */
export const treeWind = {
  key: 'treeWind',
  apply(shader) {
    Object.assign(shader.uniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${TREE_WIND_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += treeWindOffset( transformed, normal, windData );`);
  },
};

/*
 * Grass needs no extra attributes: bend weight comes from uv.y (0 root -> 1 tip)
 * and the vertex height above the instance origin, phase from the blade's world position.
 */
const GRASS_VERT_DECL = /* glsl */ `
uniform float uGrassBend;
varying float vGust;
varying float vTip;
vec3 gWindOff = vec3( 0.0 );
`;

const GRASS_PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  vec3 gBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#else
  vec3 gBase = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#endif
vec4 gWorld = modelMatrix * mvPosition;
float gH = max( gWorld.y - gBase.y, 0.0 );
float gT = uv.y;
vec2 gd = windDir();
float gg = windGust( gBase.xz );
float gPh = wHash( gBase.xz * 3.1 ) * 6.2831853;
float gBendAmt = uWindStrength * uGrassBend * ( 0.25 + gg * uGustStrength * 1.1 )
               + sin( uTime * 2.2 + dot( gBase.xz, vec2( 0.8, 0.6 ) ) + gPh ) * 0.12 * uWindStrength * uGrassBend;
float gW = gT * gH;
gWindOff = vec3( gd.x, 0.0, gd.y ) * gBendAmt * gW;
gWindOff.y -= gBendAmt * gBendAmt * gW * gT * 0.35;
gWorld.xyz += gWindOff;
vGust = gg;
vTip = gT;
mvPosition = viewMatrix * gWorld;
gl_Position = projectionMatrix * mvPosition;
`;

/** Patch for grass and flower materials. */
export const grassWind = {
  key: 'grassWind',
  apply(shader) {
    Object.assign(shader.uniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${GRASS_VERT_DECL}`)
      .replace('#include <project_vertex>', GRASS_PROJECT)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
          worldPosition.xyz += gWindOff;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGrassSheen;\nvarying float vGust;\nvarying float vTip;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + vGust * vTip * vTip * uGrassSheen;`);
  },
};

// ---------------------------------------------------------------------------
// CPU copy of the gust field, so particles (falling leaves) ride the same gusts as
// the grass and trees. Mirrors wHash / wNoise / windGust in WIND_GLSL.
const windFract = (x) => x - Math.floor(x);
function wHash(x, y) {
  let a = windFract(x * 0.1031), b = windFract(y * 0.1031), c = windFract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return windFract((a + b) * c);
}
function wNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = wHash(ix, iy), b = wHash(ix + 1, iy), c = wHash(ix, iy + 1), d = wHash(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}
/** 0..1 gust strength at world (x, z) right now. */
export function sampleGust(x, z) {
  const u = windUniforms;
  const d = u.uWindDir.value, len = Math.hypot(d.x, d.y) || 1;
  const t = u.uTime.value, sp = u.uGustSpeed.value, sc = u.uGustScale.value;
  const qx = (x - (d.x / len) * t * sp) * sc, qz = (z - (d.y / len) * t * sp) * sc;
  const n = wNoise(qx, qz) * 0.65 + wNoise(qx * 2.17 + 13.7, qz * 2.17 + 13.7) * 0.35;
  const k = Math.min(1, Math.max(0, (n - 0.3) / 0.55));
  return k * k * (3 - 2 * k);
}
