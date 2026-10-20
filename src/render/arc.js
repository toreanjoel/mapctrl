// Flat ring-segment geometry in the XZ plane, centred on +Z: even bands for debug arcs, a tapered ribbon for slashes.

import * as THREE from 'three';

export function arcGeometry(inner, outer, arcDegrees, segments = 28) {
  const arc = Math.min(arcDegrees, 360) * (Math.PI / 180);
  const closed = arcDegrees >= 360;
  const count = closed ? segments : segments;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= count; i++) {
    const angle = -arc / 2 + (arc * i) / count;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    positions.push(sin * outer, 0, cos * outer);
    positions.push(sin * inner, 0, cos * inner);
  }

  for (let i = 0; i < count; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Crescent ribbon: thickness swells toward the middle, uv.x runs along the arc and uv.y across it.
export function slashRibbon(radius, thickness, arcDegrees, segments = 48) {
  const arc = Math.min(arcDegrees, 360) * (Math.PI / 180);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = -arc / 2 + arc * u;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const width = thickness * (0.4 + 0.6 * Math.pow(Math.sin(Math.PI * u), 0.5));
    positions.push(sin * radius, 0, cos * radius);
    positions.push(sin * (radius - width), 0, cos * (radius - width));
    uvs.push(u, 1, u, 0);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
