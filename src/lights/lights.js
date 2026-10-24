// Key light, fill, a rim from the far side, and a point light in each corner brazier. The brazier cone
// in render/passes/atmosphere.js is haze only: it brightens the air, never a surface. The surface
// light comes from here, off the kit's brazier pieces, so the glow in the air and the glow on a dummy
// agree. None of these is taken from the loaded kit: the file carries no lights.

import * as THREE from 'three';
import { CFG, shadowMapSizeFor } from '../config.js';

export function createLights(scene) {
  const key = new THREE.DirectionalLight(CFG.lights.keyColor, CFG.lights.keyIntensity);
  key.position.set(...CFG.lights.keyPosition);
  key.castShadow = true;
  key.shadow.mapSize.set(CFG.lights.shadowMapSize, CFG.lights.shadowMapSize);
  key.shadow.bias = -0.0006;

  const shadow = key.shadow.camera;
  shadow.left = -17;
  shadow.right = 17;
  shadow.top = 15;
  shadow.bottom = -15;
  shadow.near = 1;
  shadow.far = 70;

  const hemi = new THREE.HemisphereLight('#8899B8', '#241F26', CFG.lights.hemiIntensity);

  // A rim from the far side of the room, aimed at the centre like the key: a cool edge on a silhouette
  // against a dark floor. Off at 0, and hidden when it is, so it costs nothing until it is raised.
  const rim = new THREE.DirectionalLight(CFG.lights.rimColor, CFG.lights.rimIntensity);
  rim.position.set(...CFG.lights.rimPosition);
  rim.visible = false;

  // One point light per corner brazier, all four sharing the panel's colour, reach and falloff. A
  // loaded GLB never supplies one: these are the room's own rig, placed on the kit's brazier pieces.
  const braziers = CFG.room.braziers.map(
    () =>
      new THREE.PointLight(
        CFG.lights.brazierColor,
        CFG.lights.brazierIntensity,
        CFG.lights.brazierDistance,
        CFG.lights.brazierDecay,
      ),
  );

  // The panel writes CFG and this reads it back each frame, so the braziers are live while playing.
  function sync() {
    const lights = CFG.lights;
    const spots = CFG.room.braziers ?? [];
    const height = Number(lights.brazierHeight) || 1.25;
    for (let i = 0; i < braziers.length; i += 1) {
      const brazier = braziers[i];
      const spot = spots[i];
      brazier.visible = Boolean(spot);
      if (!spot) continue;
      brazier.intensity = Number(lights.brazierIntensity) || 0;
      brazier.distance = Number(lights.brazierDistance) || 0;
      brazier.decay = Number(lights.brazierDecay) || 0;
      brazier.color.set(lights.brazierColor);
      brazier.position.set(spot.x, height, spot.z);
    }
    key.intensity = Number(lights.keyIntensity) || 0;
    if (/^#[0-9a-f]{6}$/i.test(lights.keyColor)) key.color.set(lights.keyColor);
    // The atmosphere pass marches the key cone from this same position, so moving the light moves the
    // beam with it and the two can never disagree about where the light is.
    const at = lights.keyPosition;
    if (Array.isArray(at) && at.length >= 3) key.position.set(at[0], at[1], at[2]);
    // A shadow map is allocated once at its size, so a size change has to drop the old one and let
    // three build the new one on the next shadow render. Guarded, so a drag rebuilds at most per stop.
    const size = shadowMapSizeFor(lights.shadowSoftness);
    if (size !== key.shadow.mapSize.x) {
      key.shadow.mapSize.set(size, size);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    hemi.intensity = Number(lights.hemiIntensity) || 0;
    const rimIntensity = Number(lights.rimIntensity) || 0;
    rim.intensity = rimIntensity;
    rim.visible = rimIntensity > 0;
    if (/^#[0-9a-f]{6}$/i.test(lights.rimColor)) rim.color.set(lights.rimColor);
    const far = lights.rimPosition;
    if (Array.isArray(far) && far.length >= 3) rim.position.set(far[0], far[1], far[2]);
  }

  sync();

  scene.add(key, key.target, hemi, rim, rim.target, ...braziers);
  return { key, hemi, rim, braziers, brazier: braziers[0], sync };
}
