// The blade layer: instanced tapered blades over the grass floor and the apron outside the walls, built
// from the test page's blade shape and wind maths.
//
// The field is cut into chunks of ground, one instanced mesh each, so the frustum throws a chunk away
// before any of its blades are transformed. Inside a chunk the blades are drawn in one call, and their
// width, height and shade all ride in the instance matrix: a blade costs its matrix and nothing else.
// The wind is applied in world space after instancing, so every blade leans the same way whatever way it
// is turned, and a blade near the player is pushed aside. Past CFG.grass.fade metres from the player a
// blade is folded into the ground and clipped, which is where most of the apron's cost used to go.
// The fade is measured from the player, not the camera: the follow camera sits 16.8 m from the ground it
// looks at, so a camera-measured fade under 17 m hid every blade in the scene at once.
//
// Shading goes through the project's own toon ramp, so a band change moves the grass with the room.
//
// Anything that collides breaks the wind. Each blade carries how sheltered it is as its own instance
// attribute, baked once when the blades are planted (see wind.js): behind a wall the blades stand still,
// behind a log they move a little, and in the open they are untouched. The bake is per blade and costs
// nothing per frame, and `rebake` refreshes it when a world's colliders arrive or change.

import * as THREE from 'three';
import { CFG, PALETTE } from '../config.js';
import { toonRamp } from '../render/toon.js';
import { sampleBlades } from './grassPatch.js';
import { createGusts, GUST_STRIDE } from './gusts.js';
import { createWindShadow, windDirection } from './wind.js';

const BLADE_SEGMENTS = 3;
// How many gusts the shader is told about at once. Set in config and read here and in gusts.js, so the
// ring buffer and the uniform array cannot disagree about their length.
const GUST_MAX = CFG.gust.max;
// How many bodies besides the player lean the blades: the enemies walking the field (combat/creeps.js
// hands them over through bodies()). Four is a Creep pack; a fifth waits for a free slot.
const BODY_MAX = 4;
// A rebuild while the count slider is being dragged would reallocate the buffer every frame, so a
// change is only taken up once the slider has been still for this long.
const REBUILD_MS = 120;

// One blade in local space: y from 0 to 1, x ±half a unit at the root tapering to an eighth at the tip,
// with a shallow forward arc so a leaning blade is not a flat card.
function bladeGeometry(segments = BLADE_SEGMENTS) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const half = 0.5 * (1 - 0.88 * t);
    const arc = 0.16 * t * t;
    positions.push(-half, t, arc, half, t, arc);
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.name = 'blade';
  return geometry;
}

// The wind and the player's push, written into the toon shader's vertex stage. Three's own
// project_vertex is replaced rather than prefixed, because the bend has to happen after the instance
// matrix has put the blade where it stands: a bend applied before it would turn with each blade.
const projectBend = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
vec3 bladeBase = vec3( 0.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  bladeBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#endif
vec4 bladeWorld = modelMatrix * mvPosition;
float bladeH = clamp( position.y, 0.0, 1.0 );
float bladeHH = bladeH * bladeH;
// The measure is the player's own ground position, so view distance means a radius around the player
// and does not change when the camera pulls back or looks down. Past uFade a blade is folded flat into
// the ground, and a folded blade is clipped before it ever reaches a fragment.
float bladeReach = distance( uPlayer.xz, bladeBase.xz );
float bladeFade = 1.0 - smoothstep( uFade * 0.75, uFade, bladeReach );
// The field has an edge of its own, where the sampler stopped placing blades. A field that stops dead shows
// up as a line of bare ground, so its last few metres fold the same way the far edge of the view does. The
// measure is square and not radial, so the four corners of a square field are folded like its sides instead
// of being left bare. An edge of 0 is the room, whose field ends at the apron's rim instead.
if ( uField.w > 0.0 ) {
  vec2 fieldAway = abs( bladeBase.xz - uField.xy );
  float fieldOut = max( fieldAway.x, fieldAway.y );
  bladeFade *= 1.0 - smoothstep( uField.z * 0.86, uField.z, fieldOut );
}
if ( bladeFade < 0.004 ) {
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  return;
}
float bladePhase = fract( sin( dot( bladeBase.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.2831;
float bladeSway = sin( uTime * 1.6 + bladeBase.x * 0.35 + bladeBase.z * 0.2 + bladePhase * 0.15 ) * 0.5
                + sin( uTime * 2.7 + bladeBase.x * 0.9 + bladeBase.z * 0.4 + bladePhase * 0.3 ) * 0.2;
float bladeGust = sharedGust( bladeBase.xz ) * uGustStrength;
// How much of the wind reaches this blade: 1 in the open, next to nothing behind a wall. Baked from the
// world's colliders when the blades are planted, so it costs one attribute read here and nothing per frame.
float bladeShelter = 1.0;
#ifdef USE_INSTANCING
  bladeShelter = 1.0 - aShelter;
#endif
float bladeWind = uWind * bladeShelter;
// The sway runs along the wind and a little across it, so turning the wind turns the whole field with it
// instead of the bend staying on one axis.
float bladeWave = ( bladeSway + bladeGust * 0.8 ) * bladeWind * bladeHH * 0.3;
vec2 bladeCross = vec2( -uWindDir.y, uWindDir.x );
// Every lean is collected as an offset at the tip and turned into a bend once, at the end of this block.
// Sliding the vertex sideways on its own would move the tip out while leaving its height where it was,
// and a blade that is 0.45 m tall with its tip 1.7 m out is a blade three times its own length: that is
// the stretch that showed up on a dash or a slash. bladeFlat below is what keeps it a lean instead.
vec2 bladeLean = uWindDir * bladeWave + bladeCross * bladeSway * bladeWind * bladeHH * 0.08;
float bladeSink = 0.0;
vec2 bladeAway = bladeBase.xz - uPlayer.xz;
float bladeNear = length( bladeAway );
float bladePush = 1.0 - smoothstep( 0.0, 1.1, bladeNear );
bladeLean += bladeAway / ( bladeNear + 0.001 ) * bladePush * bladeHH * 0.55;
bladeSink += bladePush * bladeH * 0.25;
// The other bodies walking the field, an enemy as much as a hero: each is x, z, the radius it holds the
// blades down over, and how hard it shoves — the same bend as the player's push, so a Creep crossing the
// apron parts the grass the way the Vagrant does, at its own size. An empty slot is w = 0.
for ( int i = 0; i < ${BODY_MAX}; i++ ) {
  vec4 body = uBodies[ i ];
  if ( body.w <= 0.0 ) continue;
  vec2 bodyAway = bladeBase.xz - body.xy;
  float bodyNear = length( bodyAway );
  float bodyPush = ( 1.0 - smoothstep( 0.0, body.z, bodyNear ) ) * body.w;
  bladeLean += bodyAway / ( bodyNear + 0.001 ) * bodyPush * bladeHH * 0.55;
  bladeSink += bodyPush * bladeH * 0.25;
}
// A gust: something happened at a point — a slash, a dash — and the blades inside its wedge lean with
// the swing and sink a little. The wedge is aimed along the body's facing and is as wide as the move's
// own hitbox arc, so grass behind the character is left standing. The reach, the aim and the push are
// packed on the CPU each frame; an idle slot is w = 0, so a still field costs eight tests and no bend.
for ( int i = 0; i < ${GUST_MAX}; i++ ) {
  vec4 gust = uGust[ i ];
  if ( gust.w <= 0.0 ) continue;
  vec4 sweep = uGustArc[ i ];
  vec2 gustAway = bladeBase.xz - gust.xy;
  float gustSpan = length( gustAway );
  // a full circle with x = -1 in its aim is a well: everything leans toward its middle
  float gustSign = ( sweep.z < -0.99 && sweep.x < -0.5 ) ? -1.0 : 1.0;
  if ( gustSpan > gust.z ) continue;
  // How close this blade stands to the middle of the swing: 1 on the line the body faces, -1 directly
  // behind it. A blade outside sweep.z (the cosine of half the arc) is not touched.
  float gustFace = dot( gustAway, sweep.xy ) / ( gustSpan + 0.001 );
  // A full circle has no front to be outside of, so its test is skipped outright rather than left at the
  // half-strength a cosine of -1 would give directly behind the body.
  float gustIn = sweep.z < -0.99 ? 1.0 : smoothstep( sweep.z - sweep.w, sweep.z + sweep.w, gustFace );
  // Nothing right under the body: those blades are already held down by the player's own push.
  float gustFoot = smoothstep( 0.25, 0.8, gustSpan );
  float gustBend = gustIn * gustFoot * ( 1.0 - smoothstep( 0.0, gust.z, gustSpan ) ) * gust.w;
  if ( gustBend <= 0.0 ) continue;
  vec2 gustSide = vec2( -sweep.y, sweep.x );
  float gustFan = dot( gustAway, gustSide ) / ( gustSpan + 0.001 );
  // A narrow cut sweeps the blades round with it and fans them off the centre line. A full spin has no
  // front — sweep.z is -1 there — so the blades go back to being pushed straight out from the body.
  vec2 gustSwipe = normalize( sweep.xy * 0.85 + gustSide * gustFan * 0.45 + vec2( 0.0001 ) );
  vec2 gustOut = mix( gustSign * gustAway / ( gustSpan + 0.001 ), gustSwipe, smoothstep( -0.4, 0.9, sweep.z ) );
  // A held wind (a charge) is a full circle whose w carries a swirl: the blades lean round the body as
  // well as out from it, and ripples run outward through the ring so the wind reads as moving air rather
  // than a flat push.
  if ( sweep.z < -0.99 && sweep.w != 0.0 ) {
    vec2 gustRadial = gustSign * gustAway / ( gustSpan + 0.001 );
    gustOut = normalize( gustRadial + vec2( -gustRadial.y, gustRadial.x ) * sweep.w );
    gustBend *= 0.7 + 0.3 * sin( uTime * 11.0 - gustSpan * 4.5 + bladePhase * 0.4 );
  }
  bladeLean += gustOut * gustBend * bladeHH * 1.7;
  bladeSink += gustBend * bladeH * 0.4;
}
// The bend. A blade keeps its length: each vertex swings about the root by an angle whose cosine is
// bladeFlat, so the tip comes down as it goes out and no vertex can ever sit further from the root than
// its own height along the blade. bladeFlat is 1 on a still blade, which leaves the geometry exactly
// where it was, and it tends to 0 as a lean grows, which lays the blade flat instead of pulling it out.
// The blade's own width and baked arc ride along untouched, so a leaning blade is still a blade and not
// a narrow card.
vec2 bladeGeom = bladeWorld.xz - bladeBase.xz;
float bladeStraight = max( bladeWorld.y - bladeBase.y, 0.0 );
float bladeLeanLen = length( bladeLean );
float bladeArc = sqrt( bladeLeanLen * bladeLeanLen + bladeStraight * bladeStraight );
float bladeFlat = bladeArc > 0.00001 ? bladeStraight / bladeArc : 1.0;
bladeWorld.xz = bladeBase.xz + bladeGeom + bladeLean * bladeFlat;
bladeWorld.y = bladeBase.y + bladeStraight * bladeFlat - bladeSink;
// A blade on its way out sinks into the ground rather than popping off the frame.
bladeWorld.y = bladeBase.y + ( bladeWorld.y - bladeBase.y ) * bladeFade;
mvPosition = viewMatrix * bladeWorld;
gl_Position = projectionMatrix * mvPosition;
`;

export function createGrassField(scene) {
  const gusts = createGusts(GUST_MAX);
  const gustUniform = Array.from({ length: GUST_MAX }, () => new THREE.Vector4());
  // The aim half of a gust: direction, the cosine of half its arc, and how soft the wedge's edge is.
  const gustArcUniform = Array.from({ length: GUST_MAX }, () => new THREE.Vector4());
  // The enemy bodies pressing the field: x, z, the radius each holds the blades down over, and its push.
  const bodiesUniform = Array.from({ length: BODY_MAX }, () => new THREE.Vector4(0, 0, 1, 0));

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: CFG.grass.wind },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uGustScale: { value: 0.05 },
    uGustSpeed: { value: 4 },
    uGustStrength: { value: 1 },
    uHeight: { value: CFG.grass.height },
    uWidth: { value: CFG.grass.width },
    uFade: { value: CFG.grass.fade },
    uPlayer: { value: new THREE.Vector3(0, 0, 0) },
    uBodies: { value: bodiesUniform },
    uGust: { value: gustUniform },
    uGustArc: { value: gustArcUniform },
    // The field's own edge: centre x/z, half-extent in metres, and 1 when there is an edge at all.
    uField: { value: new THREE.Vector4(0, 0, 1, 0) },
    // The blade's own ramp, root to tip, and the accent blades. These are panel values now, so the field
    // can be re-tinted live; the default is the olive it has always been.
    uRootColour: { value: new THREE.Color(CFG.grass.root ?? '#2C3617') },
    uMidColour: { value: new THREE.Color(CFG.grass.mid ?? '#56622A') },
    uTipColour: { value: new THREE.Color(CFG.grass.tip ?? '#8A8A3A') },
    uAccentColour: { value: new THREE.Color(CFG.grass.accent ?? '#D8742A') },
    uAccentRatio: { value: Number(CFG.grass.accentRatio ?? 0.14) },
  };

  const material = new THREE.MeshToonMaterial({
    // White: the blade's colour comes out of the three stops below, so the material's own tint would
    // darken every one of them.
    color: 0xffffff,
    gradientMap: toonRamp(),
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.uniforms.uWindDir = uniforms.uWindDir;
    shader.uniforms.uGustScale = uniforms.uGustScale;
    shader.uniforms.uGustSpeed = uniforms.uGustSpeed;
    shader.uniforms.uGustStrength = uniforms.uGustStrength;
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.uniforms.uWidth = uniforms.uWidth;
    shader.uniforms.uFade = uniforms.uFade;
    shader.uniforms.uPlayer = uniforms.uPlayer;
    shader.uniforms.uBodies = uniforms.uBodies;
    shader.uniforms.uGust = uniforms.uGust;
    shader.uniforms.uGustArc = uniforms.uGustArc;
    shader.uniforms.uField = uniforms.uField;
    shader.uniforms.uRootColour = uniforms.uRootColour;
    shader.uniforms.uMidColour = uniforms.uMidColour;
    shader.uniforms.uTipColour = uniforms.uTipColour;
    shader.uniforms.uAccentColour = uniforms.uAccentColour;
    shader.uniforms.uAccentRatio = uniforms.uAccentRatio;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWind;
        uniform vec2 uWindDir;
        uniform float uGustScale;
        uniform float uGustSpeed;
        uniform float uGustStrength;
        // The one gust field: the same travelling noise the trees and bushes read (hub/lab/wind.js
        // windGust), on the same clock, so a gust rolls through the blades and the crowns together.
        float gwHash( vec2 p ) {
          vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
          p3 += dot( p3, p3.yzx + 33.33 );
          return fract( ( p3.x + p3.y ) * p3.z );
        }
        float gwNoise( vec2 p ) {
          vec2 i = floor( p ); vec2 f = fract( p );
          vec2 u = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( gwHash( i ), gwHash( i + vec2( 1.0, 0.0 ) ), u.x ),
                      mix( gwHash( i + vec2( 0.0, 1.0 ) ), gwHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
        }
        float sharedGust( vec2 xz ) {
          vec2 d = normalize( uWindDir + vec2( 1e-5 ) );
          vec2 q = ( xz - d * uTime * uGustSpeed ) * uGustScale;
          float n = gwNoise( q ) * 0.65 + gwNoise( q * 2.17 + 13.7 ) * 0.35;
          return smoothstep( 0.3, 0.85, n );
        }
        uniform float uHeight;
        uniform float uWidth;
        uniform float uFade;
        uniform vec3 uPlayer;
        uniform vec4 uBodies[ ${BODY_MAX} ];
        uniform vec4 uGust[ ${GUST_MAX} ];
        uniform vec4 uGustArc[ ${GUST_MAX} ];
        uniform vec4 uField;
        uniform vec3 uRootColour;
        uniform vec3 uMidColour;
        uniform vec3 uTipColour;
        uniform vec3 uAccentColour;
        uniform float uAccentRatio;
        // How sheltered a blade is from the wind, one value per blade, baked from the world's colliders.
        attribute float aShelter;
        varying float vBladeH;
        varying float vBladeShade;`,
      )
      .replace(
        '#include <begin_vertex>',
        // The per-blade width and height jitter rides in the instance matrix's scale, and the shade
        // variation comes from where the blade stands, so a blade costs its matrix and nothing else.
        `vec3 transformed = vec3( position.x * uWidth, position.y * uHeight, position.z * uWidth );
        vBladeH = position.y;
        #ifdef USE_INSTANCING
          vBladeShade = fract( instanceMatrix[ 3 ][ 0 ] * 7.0 + instanceMatrix[ 3 ][ 2 ] * 13.0 );
        #else
          vBladeShade = 0.5;
        #endif`,
      )
      .replace('#include <project_vertex>', projectBend);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRootColour;
        uniform vec3 uMidColour;
        uniform vec3 uTipColour;
        uniform vec3 uAccentColour;
        uniform float uAccentRatio;
        varying float vBladeH;
        varying float vBladeShade;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Three stops up the blade — root, mid, tip — with the same hard banding as the rest of the scene,
        // and a share of the blades carrying the accent colour. Both are uniforms, so a colour can be
        // changed from the panel without a blade being rebuilt.
        vec3 bladeRamp = vBladeH < 0.42
          ? mix( uRootColour, uMidColour, vBladeH / 0.42 )
          : mix( uMidColour, uTipColour, ( vBladeH - 0.42 ) / 0.58 );
        float bladeStep = vBladeH < 0.42 ? 0.86 : ( vBladeH < 0.78 ? 1.0 : 1.18 );
        float bladeAccent = step( 1.0 - uAccentRatio, vBladeShade );
        vec3 bladeColour = mix( bladeRamp, uAccentColour * ( 0.8 + vBladeH * 0.45 ), bladeAccent * 0.85 );
        diffuseColor.rgb = bladeColour * bladeStep * ( 0.88 + vBladeShade * 0.22 );`,
      );
  };

  const dummy = new THREE.Object3D();
  let chunks = [];
  let region = null;
  let placed = 0;
  let built = 0;
  let chunked = 0;
  let reached = 0;
  let wanted = Math.round(CFG.grass.count);
  // Where the detail pass last looked from, so a player standing still costs one comparison a frame.
  let detailed = { x: Infinity, z: Infinity, distance: -1, shadows: null, fade: -1 };
  // How many chunks the pass last left drawn, so the console reports a move and not every frame.
  let reported = -1;
  let changedAt = 0;

  // What breaks the wind in the live world: its walls, its props, the arch's stone. Supplied by the world
  // (see worlds.js), so the blade layer never reads a collision set itself.
  function blockers() {
    return region?.blockers?.() ?? [];
  }

  function clear() {
    for (const mesh of chunks) {
      scene.remove(mesh);
      // Each chunk owns its own geometry: the shelter attribute is per instance, and an instance
      // attribute lives on the geometry, so chunks sharing one geometry would all read the same values.
      // The far detail level is a second geometry the chunk also owns, and leaks unless it goes too.
      const near = mesh.userData.near ?? mesh.geometry;
      const far = mesh.userData.far;
      near.dispose();
      if (far && far !== near) far.dispose();
      if (mesh.geometry !== near && mesh.geometry !== far) mesh.geometry.dispose();
      mesh.dispose();
    }
    chunks = [];
  }

  // The field is one instanced mesh per square of ground, not one for the whole apron. Each square gets
  // its own bounding sphere, so the frustum throws away everything behind the camera and off to the
  // sides before a single blade of it is transformed: from a follow camera that is most of the apron.
  function build() {
    if (!region) return;
    const settings = region.settings();
    const receiveShadows = settings.receiveShadow !== false;
    const sample = region.sample(wanted);
    clear();
    const shadow = createWindShadow(blockers());

    const size = Math.max(4, settings.chunk);
    chunked = size;
    const buckets = new Map();
    for (let i = 0; i < sample.count; i += 1) {
      const key = `${Math.floor(sample.x[i] / size)}|${Math.floor(sample.z[i] / size)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = [];
        buckets.set(key, bucket);
      }
      bucket.push(i);
    }

    let sheltered = 0;
    for (const bucket of buckets.values()) {
      const geometry = bladeGeometry();
      const shelter = new Float32Array(bucket.length);
      const mesh = new THREE.InstancedMesh(geometry, material, bucket.length);
      mesh.name = 'grass-chunk';
      mesh.castShadow = false;
      mesh.receiveShadow = receiveShadows;
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      for (let slot = 0; slot < bucket.length; slot += 1) {
        const i = bucket[slot];
        dummy.position.set(sample.x[i], sample.y[i], sample.z[i]);
        dummy.rotation.set(0, sample.spin[i], 0);
        // Width and height jitter ride in the matrix's scale; the shader reads them back for free.
        dummy.scale.set(sample.jitter[i * 2], sample.jitter[i * 2 + 1], 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(slot, dummy.matrix);
        const shade = shadow.at(sample.x[i], sample.z[i]);
        shelter[slot] = shade;
        if (shade > 0.15) sheltered += 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
      // One number per blade: 0 in the open, near 1 in the lee of a wall. One attribute object on both
      // geometries, so the two detail levels read the same GPU buffer and a rebake updates it once.
      const shelterAttr = new THREE.InstancedBufferAttribute(shelter, 1);
      geometry.setAttribute('aShelter', shelterAttr);
      // The far half of the distance swap: the same blades, one segment each instead of three, so a
      // chunk past the detail distance draws 4 vertices and 2 triangles a blade rather than 8 and 6.
      const far = bladeGeometry(1);
      far.setAttribute('aShelter', shelterAttr);
      mesh.userData.near = geometry;
      mesh.userData.far = far;
      mesh.computeBoundingSphere();
      // The chunk's own centre, so the distance test is one subtract per chunk and not per blade.
      mesh.userData.at = mesh.boundingSphere
        ? { x: mesh.boundingSphere.center.x, z: mesh.boundingSphere.center.z }
        : { x: 0, z: 0 };
      scene.add(mesh);
      chunks.push(mesh);
    }

    placed = sample.count;
    // A fresh field is all near geometry, so the detail pass has to look at it again even if the player
    // has not moved since the last one.
    detailed = { x: Infinity, z: Infinity, distance: -1, shadows: null, fade: -1 };
    reported = -1;
    // What this build was asked for, not what it managed: the sampler can fall a blade or two short of
    // the request, and comparing the request against the placed count would then rebuild every frame.
    built = wanted;
    reached = Number(settings.edge) || 0;
    const share = sample.count ? Math.round((sheltered / sample.count) * 100) : 0;
    console.info(
      `grass · ${region.name} · ${sample.count} blades in ${chunks.length} chunks of ${size} m · ` +
        `${sample.inside} inside (${sample.cells} grass cells) · ${sample.outside} outside · ` +
        `${sample.density.toFixed(1)}/m² over ${Math.round(sample.area)} m² · ` +
        `fades ${settings.fade} m from the player · ${reached > 0 ? `field ${reached * 2} m square · ` : ''}` +
        `${sample.onCobble} on cobble · ${sample.inProp} in props · ` +
        `wind broken by ${shadow.count} colliders, ${share}% of blades sheltered`,
    );
    if (sample.count !== sample.requested) {
      console.warn(`grass · only ${sample.count} of ${sample.requested} blades placed`);
    }
    if (sample.count === 0) {
      console.warn('grass · nothing placed: check the blade count and the floor plan');
    }
  }

  // Which detail level each chunk is drawn at, whether it is drawn at all, and whether the blades take
  // the sun's shadows. Past `distance` metres from the player a chunk switches to the one-segment
  // geometry: at that distance a blade is a few pixels tall and its own curve is invisible, while the
  // chunk still costs a vertex transform per blade. The test is per chunk and not per blade, because the
  // geometry is shared by the whole chunk; the player has to move a metre before it is worth looking
  // again.
  //
  // A chunk whose near edge is past `fade` is not drawn at all. The field is the whole ground square, so
  // without this every blade of it is submitted on every frame wherever the player stands, and the
  // view distance only folds blades into the ground after the vertex shader has already run for them:
  // the field reads as one painted on the scene rather than one around the player. Hiding the chunk
  // makes the drawn grass a radius around the player that follows them, and costs nothing beyond the
  // per-chunk test this pass already does.
  function detail(player, distance, shadows, fade) {
    if (!region || !chunks.length) return;
    const x = player?.x ?? 0;
    const z = player?.z ?? 0;
    if (
      Math.abs(x - detailed.x) < 1 &&
      Math.abs(z - detailed.z) < 1 &&
      distance === detailed.distance &&
      shadows === detailed.shadows &&
      fade === detailed.fade
    ) {
      return;
    }
    detailed = { x, z, distance, shadows, fade };
    const reach = fade > 0 ? fade : Infinity;
    let shown = 0;
    for (const mesh of chunks) {
      if (mesh.receiveShadow !== shadows) mesh.receiveShadow = shadows;
      const away = Math.hypot(mesh.userData.at.x - x, mesh.userData.at.z - z);
      // The chunk's near edge, not its middle: a 20 m square centred 70 m out still has blades at 60 m.
      const radius = mesh.boundingSphere ? mesh.boundingSphere.radius : 0;
      const holds = away - radius < reach;
      if (mesh.visible !== holds) mesh.visible = holds;
      if (holds) shown += 1;
      const wanted = distance > 0 && away > distance ? mesh.userData.far : mesh.userData.near;
      if (mesh.geometry !== wanted) mesh.geometry = wanted;
    }
    // The count only changes as the player walks, so the line is printed once it has moved by a fifth:
    // a field drawn on the scene and one drawn around the player are otherwise indistinguishable.
    if (Math.abs(shown - reported) > Math.max(2, chunks.length * 0.2)) {
      reported = shown;
      console.info(`grass · drawing ${shown} of ${chunks.length} chunks within ${fade} m of the player`);
    }
  }

  return {
    meshes: () => chunks,
    get count() {
      return placed;
    },
    // The wind's clock: the hub's trees read the same one, so the gust field is in one place for both.
    get time() {
      return uniforms.uTime.value;
    },
    // The strength the blades bend to and where the body stands in them, so the flowers bend the same way.
    get wind() {
      return uniforms.uWind.value;
    },
    get player() {
      return uniforms.uPlayer.value;
    },
    get chunks() {
      return chunks.length;
    },
    get world() {
      return region?.name ?? null;
    },
    // The enemy bodies the blades are leaning to right now, as the shader has them — { x, z, radius,
    // strength }, with strength 0 for an empty slot. For the checks, and for the panel if it ever wants to
    // draw what the field is answering.
    get bodiesInField() {
      return bodiesUniform.map((v) => ({ x: v.x, z: v.y, radius: v.z, strength: v.w }));
    },
    // Which ground the blades grow on. One region is live at a time, so switching clears the old set and
    // samples the new one instead of holding two fields in memory. There is one region now — the room and
    // its apron — but the seam is kept, because a second ground is the obvious next thing to want.
    use(next) {
      region = next;
      wanted = Math.round(next.settings().count);
      chunked = 0;
      reached = 0;
      build();
      return region.name;
    },
    // A gust pushed into the field: a wedge at (x, z), aimed along `dir` and as wide as `arc` degrees,
    // that bends the blades with the swing for `life` seconds. Called by whatever made the noise — a slash
    // going active, a dash, a landing — so the grass answers the fight without the fight knowing what a
    // blade is.
    gust({ x, z, radius, strength, dir, arc } = {}) {
      return gusts.push({ x, z, radius, strength, dir, arc });
    },
    // A held wind under `key`, steered every frame: a charge winding up holds one round the body.
    holdGust(key, options) {
      return gusts.hold(key, options);
    },
    // The enemy bodies standing in the field, as { x, z, radius, strength }, refreshed once a frame. The
    // blades lean away from each of them exactly as they do from the player, so anything that walks the
    // apron — a Creep now, whatever comes after — parts the grass it walks through. The last BODY_MAX are
    // taken and the rest ignored; an empty list leaves the field to the wind and the player alone.
    bodies(list = []) {
      for (let i = 0; i < BODY_MAX; i += 1) {
        const body = list[i];
        if (body) bodiesUniform[i].set(body.x, body.z, Number(body.radius) || 1, Number(body.strength) || 0);
        else bodiesUniform[i].set(0, 0, 1, 0);
      }
    },
    get gusts() {
      return gusts;
    },
    // Fresh shelter values over the field already standing, without resampling a blade: a world's
    // colliders arrive after its ground does (the kit loads behind the room, the wood is planted behind
    // the field), and the lee has to follow them instead of being frozen at the frame the field was laid.
    rebake() {
      if (!region || !chunks.length) return 0;
      const shadow = createWindShadow(blockers());
      let sheltered = 0;
      let total = 0;
      for (const mesh of chunks) {
        const attribute = mesh.geometry.getAttribute('aShelter');
        const matrix = mesh.instanceMatrix.array;
        for (let i = 0; i < attribute.count; i += 1) {
          // The blade's own ground position is the translation column of its instance matrix.
          const shade = shadow.at(matrix[i * 16 + 12], matrix[i * 16 + 14]);
          attribute.array[i] = shade;
          if (shade > 0.15) sheltered += 1;
          total += 1;
        }
        attribute.needsUpdate = true;
      }
      const share = total ? Math.round((sheltered / total) * 100) : 0;
      console.info(
        `grass · wind rebaked · ${shadow.count} colliders break it · ${share}% of ${total} blades sheltered`,
      );
      return sheltered;
    },
    // Called once a frame: the wind clock, the three shape uniforms, the player's push, and the gusts.
    update(dt, player) {
      // Gusts decay whether or not there is a field to bend: a crossing should not leave one stuck.
      gusts.update(dt);
      const packed = gusts.pack();
      for (let i = 0; i < gustUniform.length; i += 1) {
        const at = i * GUST_STRIDE;
        gustUniform[i].set(packed[at], packed[at + 1], packed[at + 2], packed[at + 3]);
        gustArcUniform[i].set(packed[at + 4], packed[at + 5], packed[at + 6], packed[at + 7]);
      }
      if (!region) return;
      const settings = region.settings();
      uniforms.uTime.value += dt;
      uniforms.uWind.value = settings.wind;
      const dir = windDirection();
      uniforms.uWindDir.value.set(dir.x, dir.z);
      uniforms.uGustScale.value = Number(CFG.wind?.gustScale ?? 0.05);
      uniforms.uGustSpeed.value = Number(CFG.wind?.gustSpeed ?? 4);
      uniforms.uGustStrength.value = Number(CFG.wind?.gust ?? 1);
      uniforms.uHeight.value = settings.height;
      uniforms.uWidth.value = settings.width;
      uniforms.uFade.value = settings.fade;
      const edge = Number(settings.edge) || 0;
      uniforms.uField.value.set(0, 0, edge > 0 ? edge : 1, edge > 0 ? 1 : 0);
      uniforms.uRootColour.value.set(CFG.grass.root ?? '#2C3617');
      uniforms.uMidColour.value.set(CFG.grass.mid ?? '#56622A');
      uniforms.uTipColour.value.set(CFG.grass.tip ?? '#8A8A3A');
      uniforms.uAccentColour.value.set(CFG.grass.accent ?? '#D8742A');
      uniforms.uAccentRatio.value = Number(CFG.grass.accentRatio ?? 0.14);
      if (player) uniforms.uPlayer.value.set(player.x, 0, player.z);

      const next = Math.round(settings.count);
      const recut = Math.max(4, settings.chunk) !== chunked;
      if (next !== wanted) {
        wanted = next;
        changedAt = performance.now();
      } else if (recut || edge !== reached || (next !== built && performance.now() - changedAt > REBUILD_MS)) {
        build();
      }
      detail(
        player,
        Number(settings.detail) || 0,
        settings.receiveShadow !== false,
        Number(settings.fade) || 0,
      );
    },
  };
}
