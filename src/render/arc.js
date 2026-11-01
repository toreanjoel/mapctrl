// Flat ring-segment geometry in the XZ plane, centred on +Z: even bands, for debug arcs.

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
