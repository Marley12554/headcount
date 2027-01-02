// What gets the line round it when E works on a thing (highlight.js): the whole of it, as a person would call it. A thing that's a piece
// of its own in the world (a door, a key) is its own shape. Most of the building, though, is drawn in a few big lumps with no edges
// between one thing and the next, and those need a stand-in: a plain copy of the shape, never drawn but for the line.
import * as THREE from 'three';

const UNIT = new THREE.BoxGeometry(1, 1, 1), PM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // (nothing to see, even if something shows it)
export function standIn(geo, root = null) { const m = new THREE.Mesh(geo, PM); m.visible = false; m.userData.hlProxy = true; if (root) root.add(m); return m; }
// plain boxes [x, y (its bottom), z, w, h, d, tilt]
export function outline(boxes, root = new THREE.Group()) {
  for (const [x, y, z, w, h, d, rx = 0] of boxes) { const m = standIn(UNIT, root); m.position.set(x, y + h / 2, z); m.scale.set(w, h, d); m.rotation.x = rx; }
  return root;
}
// the same, on a floor or in a group of its own
export const outlineOn = (group, boxes) => { const o = outline(boxes); group.add(o); return o; };
// what to draw the line round for something you can use: { list of things, how far behind another surface still counts as in sight (m) }
export function shapeOf(it) {
  let o = typeof it.hlObj === 'function' ? it.hlObj() : it.hlObj;
  if (!o) o = (it.door && it.door.pivot) || (it.group && it.group.isObject3D && it.group) || null;
  return o ? [].concat(o).filter(Boolean) : [];
}
