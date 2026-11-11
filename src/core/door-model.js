// Placing the Kenney doorway model (frame + hinged leaf) into a wall opening.
// Verified against public/models/door_interior.glb with tests/door-model.test.js.
import * as THREE from 'three';
import { wallFrame } from './geometry.js';

// Native dimensions of doorway.glb / doorwayFront.glb after build-models.mjs (metres, model units).
export const DOOR_MODEL = { width: 0.486, height: 1.01, depth: 0.113, jamb: 0.028, leafPivotX: -0.215, leafName: 'door' };
export const LEAF_THICKNESS = 0.04;   // real door leaf thickness; the frame takes the wall thickness
const Y = new THREE.Vector3(0, 1, 0);

// Pure maths: where and how to place a door model for one opening.
export function doorPlacement(wall, opening, roomCentroid) {
  const f = wallFrame(wall);
  const sx = opening.width / DOOR_MODEL.width;
  const sy = opening.height / DOOR_MODEL.height;
  const rotY = f.rotY + (opening.hinge === 'end' ? Math.PI : 0); // model's leaf hinge sits on its local -x side
  const cx = f.ax + f.ux * opening.offset, cz = f.az + f.uz * opening.offset;
  const pivotLocal = new THREE.Vector3(DOOR_MODEL.leafPivotX * sx, 0, 0);
  const pivotWorld = pivotLocal.clone().applyAxisAngle(Y, rotY).add(new THREE.Vector3(cx, 0, cz));
  const toRoom = new THREE.Vector3(roomCentroid[0] - pivotWorld.x, 0, roomCentroid[1] - pivotWorld.z);
  const leafDirOpenPlus = new THREE.Vector3(1, 0, 0).applyAxisAngle(Y, rotY + Math.PI / 2);
  const openAngle = leafDirOpenPlus.dot(toRoom) > 0 ? Math.PI / 2 : -Math.PI / 2;
  return {
    position: [cx, 0, cz], rotY,
    frameScale: [sx, sy, wall.t / DOOR_MODEL.depth],
    leafScale: [sx, sy, LEAF_THICKNESS / DOOR_MODEL.depth],
    pivotLocal: pivotLocal.toArray(), openAngle,
    jambWidth: DOOR_MODEL.jamb * sx,
  };
}

// Scale every mesh geometry under `node` (geometry is cloned, so the template stays untouched).
function bakeGeometryScale(node, s) {
  node.traverse((o) => { if (o.isMesh) { o.geometry = o.geometry.clone(); o.geometry.scale(s[0], s[1], s[2]); o.geometry.computeBoundingBox(); } });
}

// Clone the template and fit it to the opening. Returns { object, leaf, openAngle, closedAngle: 0 }.
export function buildDoorModel(template, wall, opening, roomCentroid) {
  const p = doorPlacement(wall, opening, roomCentroid);
  const object = template.clone(true);
  const leaf = object.getObjectByName(DOOR_MODEL.leafName);
  if (!leaf) throw new Error('door model has no "' + DOOR_MODEL.leafName + '" node');
  leaf.removeFromParent();
  bakeGeometryScale(object, p.frameScale);
  bakeGeometryScale(leaf, p.leafScale);
  leaf.position.set(...p.pivotLocal);
  leaf.rotation.set(0, 0, 0);
  object.add(leaf);
  object.position.set(...p.position);
  object.rotation.set(0, p.rotY, 0);
  object.updateMatrixWorld(true);
  return { object, leaf, openAngle: p.openAngle, placement: p };
}

export function setDoorOpen(door, t) { // t in [0, 1]
  door.leaf.rotation.y = door.openAngle * t;
  door.leaf.updateMatrixWorld(true);
}

// Clear passage of an open door along the wall: between the far jamb and the open leaf on the hinge side.
// Returns plan-space centre and width, used by the fit test UI ("Centre in doorway") and tests.
export function clearGap(wall, opening) {
  const f = wallFrame(wall);
  const sx = opening.width / DOOR_MODEL.width;
  const jamb = DOOR_MODEL.jamb * sx;
  const hingeSide = jamb + LEAF_THICKNESS / 2;
  const u0 = opening.offset - opening.width / 2 + (opening.hinge === 'end' ? jamb : hingeSide);
  const u1 = opening.offset + opening.width / 2 - (opening.hinge === 'end' ? hingeSide : jamb);
  const uc = (u0 + u1) / 2;
  return { width: u1 - u0, center: [f.ax + f.ux * uc, f.az + f.uz * uc], u0, u1 };
}
