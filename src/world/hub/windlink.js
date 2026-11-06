// One wind field for the hub. The gusts the blade layer already runs are the only gusts here: this module
// holds the uniforms the hub's materials read and is handed the packed field every frame by the room, so a
// gust that crosses the blades crosses the trees, the bushes, the banners, the petals and the smoke in the
// same instant. Nothing here creates a second field.

import * as THREE from 'three';
import { CFG } from '../../config.js';
import { windDirection } from '../wind.js';
// The prototype's own wind uniforms: the trees, bushes, litter and falling leaves are the lab's, so their
// shaders read the lab's uniforms. They are written from the room's one field every frame, below, so the
// direction and the strength the blades feel are the direction and the strength the canopies feel.
import { windUniforms as windUniforms } from './lab/wind.js';

const HUB_GUST_MAX = Math.max(1, Math.round(CFG.gust?.max ?? 8));
// The lab's limbs bob up and down on their own quick phase, which over the blades' slow lean read as the
// trees bouncing. Kept at a third, the limbs follow the trunk's lean and the gust instead.
const BOUGH_SHARE = 0.35;

export const hubWind = {
  uniforms: {
    uHubTime: { value: 0 },
    uHubWind: { value: 1.2 },
    uHubDir: { value: new THREE.Vector2(1, 0) },
    uHubGust: { value: Array.from({ length: HUB_GUST_MAX }, () => new THREE.Vector4()) },
    uHubGustArc: { value: Array.from({ length: HUB_GUST_MAX }, () => new THREE.Vector4()) },
    // The travelling gust field the blades and the canopies share, and where the body parts the blades.
    uHubGustScale: { value: 0.05 },
    uHubGustSpeed: { value: 4 },
    uHubGustStrength: { value: 1 },
    uHubPlayer: { value: new THREE.Vector3(0, -1000, 0) },
  },
  // Where the packed field is read from: the live blade layer, handed in once by the world.
  source: null,
};

export function useHubWind(field) {
  hubWind.source = field ?? null;
}

// Called once a frame by the hub, before its materials draw.
export function syncHubWind(dt, extra = null) {
  const u = hubWind.uniforms;
  // One wind: the blades' clock, their strength, the world's direction and one gust field. The trees only
  // say how much they give to it (`sway`, `flutter`), never how hard it blows.
  const clock = hubWind.source?.time;
  u.uHubTime.value = Number.isFinite(clock) ? clock : u.uHubTime.value + dt;
  const live = hubWind.source?.wind;
  const strength = Math.max(0, Number.isFinite(live) ? live : Number(CFG.grass?.wind ?? 1.2));
  u.uHubWind.value = strength;
  u.uHubGustScale.value = Number(CFG.wind?.gustScale ?? 0.05);
  u.uHubGustSpeed.value = Number(CFG.wind?.gustSpeed ?? 4);
  u.uHubGustStrength.value = Number(CFG.wind?.gust ?? 1);
  const body = hubWind.source?.player;
  if (body) u.uHubPlayer.value.copy(body);
  const dir = windDirection();
  u.uHubDir.value.set(dir.x, dir.z);
  const wind = CFG.hub?.wind ?? {};
  windUniforms.uTime.value = u.uHubTime.value;
  windUniforms.uWindDir.value.set(dir.x, dir.z);
  if (windUniforms.uWindDir.value.lengthSq() < 1e-6) windUniforms.uWindDir.value.set(1, 0);
  windUniforms.uWindStrength.value = strength;
  windUniforms.uTreeSway.value = 0.18 * Math.max(0, Number(wind.sway ?? 1));
  windUniforms.uBranchSway.value = 0.16 * Math.max(0, Number(wind.sway ?? 1)) * BOUGH_SHARE;
  windUniforms.uLeafFlutter.value = 0.05 * Math.max(0, Number(wind.flutter ?? 1.2));
  windUniforms.uGustStrength.value = Number(CFG.wind?.gust ?? 1);
  windUniforms.uGustScale.value = Number(CFG.wind?.gustScale ?? 0.05);
  windUniforms.uGustSpeed.value = Number(CFG.wind?.gustSpeed ?? 4);
  hubGustUniforms.uHubGustTree.value = Math.max(0, Number(wind.attack ?? 2));
  const packed = extra ?? hubWind.source?.gusts?.pack?.() ?? null;
  if (!packed) return;
  for (let i = 0; i < u.uHubGust.value.length; i += 1) {
    const at = i * 8;
    u.uHubGust.value[i].set(packed[at], packed[at + 1], packed[at + 2], packed[at + 3]);
    u.uHubGustArc.value[i].set(packed[at + 4], packed[at + 5], packed[at + 6], packed[at + 7]);
  }
}

// The vertex-stage snippet every hub material includes. `base` is the vertex's own world position, `whip`
// how far up the plant it stands (0 at the ground, 1 at the tip), `phase` a value shared by a limb and its
// leaves so they move together, and `flutter` the fine leaf shake at the tips.
export const HUB_WIND_GLSL = /* glsl */ `
uniform float uHubTime;
uniform float uHubWind;
uniform vec2 uHubDir;
uniform vec4 uHubGust[ ${HUB_GUST_MAX} ];
uniform vec4 uHubGustArc[ ${HUB_GUST_MAX} ];
uniform float uHubGustScale;
uniform float uHubGustSpeed;
uniform float uHubGustStrength;
uniform vec3 uHubPlayer;

float hubHash( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float hubNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hubHash( i ), hubHash( i + vec2( 1.0, 0.0 ) ), u.x ),
              mix( hubHash( i + vec2( 0.0, 1.0 ) ), hubHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// The blades' travelling gust, term for term (grass.js sharedGust), so a gust crosses both in one motion.
float hubFieldGust( vec2 xz ) {
  vec2 d = normalize( uHubDir + vec2( 1e-5 ) );
  vec2 q = ( xz - d * uHubTime * uHubGustSpeed ) * uHubGustScale;
  float n = hubNoise( q ) * 0.65 + hubNoise( q * 2.17 + 13.7 ) * 0.35;
  return smoothstep( 0.3, 0.85, n );
}

// A world-space offset at the tip. height is the plant's height in metres: the lean scales with it the
// way a blade's does, so a flower and the blade beside it bow by the same share of themselves.
vec3 hubWindOffset( vec3 base, float whip, float phase, float flutter, float height ) {
  float t = uHubTime;
  float sway = sin( t * 1.6 + base.x * 0.35 + base.z * 0.2 + phase * 0.15 ) * 0.5
             + sin( t * 2.7 + base.x * 0.9 + base.z * 0.4 + phase * 0.3 ) * 0.2;
  float gust = hubFieldGust( base.xz ) * uHubGustStrength;
  vec2 cross2 = vec2( -uHubDir.y, uHubDir.x );
  vec2 lean = ( uHubDir * ( sway + gust * 0.8 ) * 0.3 + cross2 * sway * 0.08 ) * uHubWind * height;
  // The body parts them as it parts the blades.
  vec2 away = base.xz - uHubPlayer.xz;
  float near = length( away );
  lean += away / ( near + 0.001 ) * ( 1.0 - smoothstep( 0.0, 1.1, near ) ) * height * 0.55;
  for ( int i = 0; i < ${HUB_GUST_MAX}; i++ ) {
    vec4 gust = uHubGust[ i ];
    if ( gust.w <= 0.0 ) continue;
    vec4 sweep = uHubGustArc[ i ];
    vec2 away = base.xz - gust.xy;
    float span = length( away );
    if ( span > gust.z ) continue;
    float face = dot( away, sweep.xy ) / ( span + 0.001 );
    float inside = sweep.z < -0.99 ? 1.0 : smoothstep( sweep.z - sweep.w, sweep.z + sweep.w, face );
    float bend = inside * smoothstep( 0.25, 0.8, span ) * ( 1.0 - smoothstep( 0.0, gust.z, span ) ) * gust.w;
    lean += ( ( sweep.z < -0.99 && sweep.x < -0.5 ) ? -1.0 : 1.0 ) * away / ( span + 0.001 ) * bend * 0.22;
  }
  float leanLength = length( lean );
  if ( leanLength > height * 0.85 ) lean *= height * 0.85 / leanLength;
  float w = whip * whip;
  // Bowed, not slid: the tip drops as it leans so the stem keeps its length.
  float reach = length( lean * w );
  float drop = height * whip - sqrt( max( 0.0, height * height * whip * whip - reach * reach ) );
  vec3 out3 = vec3( lean.x * w, -drop, lean.y * w );
  out3.xz += vec2( sin( t * 3.1 + phase * 3.0 ), cos( t * 2.7 + phase * 2.0 ) ) * flutter * whip;
  return out3;
}
`;

// Add the shared wind uniforms to a material's compiled shader.
export function attachHubWind(shader) {
  for (const [name, uniform] of Object.entries(hubWind.uniforms)) shader.uniforms[name] = uniform;
}

// How hard a move's gust shakes the trees and bushes it passes, against how it bends the blades.
const hubGustUniforms = { uHubGustTree: { value: 2 } };

// The gusts a swing, a shot or a charge pushes into the blades, on the lab's trees and bushes: the bough
// leans away from where the gust started and the leaves on it shake. Added after the lab's own wind, and it
// uses that wind's tree origin and basis, so a tree that is instanced, turned or scaled moves in its frame.
const HUB_GUST_GLSL = /* glsl */ `
uniform float uHubTime;
uniform vec4 uHubGust[ ${HUB_GUST_MAX} ];
uniform vec4 uHubGustArc[ ${HUB_GUST_MAX} ];
uniform float uHubGustTree;
vec3 hubGustOffset( vec3 p, vec4 wd ) {
  if ( uHubGustTree <= 0.0 ) return vec3( 0.0 );
  mat3 basis = treeBasis();
  vec2 at = ( treeOrigin() + basis * p ).xz;
  vec2 lean = vec2( 0.0 );
  for ( int i = 0; i < ${HUB_GUST_MAX}; i++ ) {
    vec4 gust = uHubGust[ i ];
    if ( gust.w <= 0.0 ) continue;
    vec4 sweep = uHubGustArc[ i ];
    vec2 away = at - gust.xy;
    float span = length( away );
    // A crown is wider than a blade: the gust reaches it a little past the radius the grass feels.
    float reach = gust.z * 1.4;
    if ( span > reach ) continue;
    float face = dot( away, sweep.xy ) / ( span + 0.001 );
    float inside = sweep.z < -0.99 ? 1.0 : smoothstep( sweep.z - sweep.w, sweep.z + sweep.w, face );
    float bend = inside * ( 1.0 - smoothstep( 0.0, reach, span ) ) * gust.w;
    lean += ( ( sweep.z < -0.99 && sweep.x < -0.5 ) ? -1.0 : 1.0 ) * away / ( span + 0.001 ) * bend * 0.22;
  }
  float amount = length( lean );
  if ( amount <= 0.0 ) return vec3( 0.0 );
  // The trunk barely moves, the limbs more, the leaf cards most; and the cards shake as well as lean.
  float give = wd.x * 0.35 + wd.z * 0.9 + wd.w * 0.6;
  vec3 off = vec3( lean.x, 0.0, lean.y ) * give * uHubGustTree;
  float shake = sin( uHubTime * 19.0 + dot( p, vec3( 3.1, 2.3, 1.7 ) ) );
  off += ( vec3( -lean.y, 0.0, lean.x ) + vec3( 0.0, amount * 0.6, 0.0 ) ) * shake * wd.w * uHubGustTree * 0.5;
  return inverse( basis ) * off;
}
`;

// The patch in the lab's mod shape, for createTreeMaterials({ mods }). It reads the hub's own uniforms, so
// one write a frame in syncHubWind moves every tree and bush.
export const hubGustMod = {
  key: 'hubGust',
  apply(shader) {
    Object.assign(shader.uniforms, {
      uHubTime: hubWind.uniforms.uHubTime,
      uHubGust: hubWind.uniforms.uHubGust,
      uHubGustArc: hubWind.uniforms.uHubGustArc,
      ...hubGustUniforms,
    });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${HUB_GUST_GLSL}\nvoid main() {`)
      .replace(
        'transformed += treeWindOffset( transformed, normal, windData );',
        '$&\ntransformed += hubGustOffset( transformed, windData );',
      );
  },
};
