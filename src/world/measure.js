// Collision footprints measured from a kit piece's own geometry, in the piece's local frame.
//
// Nothing here looks at the placeholder sizes: a wall's box is the mesh's bounding box, a pillar's box
// is only its shaft, and the gate arch's box is split so the lane through it stays open. Every helper
// returns a plain {minX, maxX, minZ, maxZ} once the piece is placed.

import * as THREE from 'three';

const vertex = new THREE.Vector3();

// The piece's own bounds, with its node transform ignored: templates are detached at the origin.
export function localBox(object) {
  return new THREE.Box3().setFromObject(object);
}

// Bounds of the vertices above `minY` only, which for the broken pillar is the standing shaft: the
// scattered debris around its base stays outside the box and so can be walked over.
export function upperBox(object, minY) {
  const box = new THREE.Box3();
  box.makeEmpty();
  object.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i);
      if (vertex.y >= minY) box.expandByPoint(vertex);
    }
  });
  return box;
}

// The xs the piece actually occupies below `height`, as spans, plus the widest empty span between
// them. The gate arch's posts are solid up to its lintel while its lane is clear all the way down,
// so those two spans are its real footprint; dropping the widest gap would wall the gate up.
export function clearance(object, height, step = 0.1) {
  const box = localBox(object);
  const count = Math.max(1, Math.ceil((box.max.x - box.min.x) / step));
  const hit = new Uint8Array(count);

  object.traverse((node) => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i);
      if (vertex.y >= height) continue;
      const index = Math.floor((vertex.x - box.min.x) / step);
      hit[Math.min(count - 1, Math.max(0, index))] = 1;
    }
  });

  const spans = [];
  for (let i = 0; i < count; i += 1) {
    if (!hit[i]) continue;
    let end = i;
    while (end + 1 < count && hit[end + 1]) end += 1;
    spans.push({ min: box.min.x + i * step, max: box.min.x + (end + 1) * step });
    i = end;
  }

  let gap = { min: box.min.x, max: box.max.x, width: box.max.x - box.min.x };
  for (let i = 0; i <= spans.length; i += 1) {
    const min = i === 0 ? box.min.x : spans[i - 1].max;
    const max = i === spans.length ? box.max.x : spans[i].min;
    if (max - min > gap.width) gap = { min, max, width: max - min };
  }

  return { box, spans, gap };
}

// A local box turned a quarter turn (or any yaw) about the piece's origin and moved into the room.
export function worldBox(box, x, z, rotY = 0) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const corners = [
    [box.min.x, box.min.z],
    [box.max.x, box.min.z],
    [box.max.x, box.max.z],
    [box.min.x, box.max.z],
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    minX = Math.min(minX, wx);
    maxX = Math.max(maxX, wx);
    minZ = Math.min(minZ, wz);
    maxZ = Math.max(maxZ, wz);
  }
  return { minX, maxX, minZ, maxZ };
}
