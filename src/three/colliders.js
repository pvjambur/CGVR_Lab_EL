import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { wallPieces, pieceToBox, obbFromBoxDesc, obbFromLocalBox, obbFromObject } from '../core/geometry.js';
import { DOOR_MODEL } from '../core/door-model.js';

// Walk-mode collision: a static world octree (walls, door frames, furniture boxes) and a
// separate door octree (house door leaves and open furniture doors) rebuilt when a pose settles.
// Everything here is DOM-free so it runs in Node tests.

// A zero-cost stand-in mesh sharing the source geometry but frozen at its current world matrix.
function proxy(mesh) {
  const m = new THREE.Mesh(mesh.geometry);
  m.matrixAutoUpdate = false;
  m.matrix.copy(mesh.matrixWorld);
  return m;
}

// An invisible solid box for a floor item (catalog size, bottom-centre origin, item transform).
function boxFor(item) {
  const [w, h, d] = item.catalog.size;
  const geo = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const m = new THREE.Mesh(geo);
  m.matrixAutoUpdate = false;
  m.matrix.copy(item.object.matrixWorld);
  return m;
}

// A floor item blocks the player unless it is a ceiling item, rug, or currently being carried.
function collides(item) {
  const c = item.catalog;
  return c && c.mount === 'floor' && !c.noCollide && !item.isCarried;
}

export function buildWorldOctree(house, furniture) {
  // The source meshes must carry current world matrices: a stale (identity) matrix collapses
  // every wall onto the origin, and the overlapping full-size triangles blow up the octree split.
  house.group.updateMatrixWorld(true);
  furniture.group.updateMatrixWorld(true);

  const g = new THREE.Group();
  for (const mesh of [...house.wallMeshes, ...house.doorFrames]) g.add(proxy(mesh));
  for (const item of furniture.items.values()) {
    if (!collides(item) || item.catalog.ground) continue; // stairs, pools and platforms are handled by groundAt
    if (item.catalog.open) item.object.traverse(o => { if (o.isMesh) g.add(proxy(o)); }); else g.add(boxFor(item));
  }
  g.updateMatrixWorld(true);
  return new Octree().fromGraphNode(g);
}

// Door leaves (in their current pose) plus any open furniture doors. Rebuild when a swing settles.
export function buildDoorOctree(house, furniture) {
  house.group.updateMatrixWorld(true);
  const g = new THREE.Group();
  for (const door of house.doors.values()) {
    door.leaf.traverse(o => { if (o.isMesh) g.add(proxy(o)); });
  }
  // Open furniture doors (fridge, wardrobe, ...) join here once part animations land in a later task.
  for (const item of furniture.items.values()) {
    const open = item.openParts;
    if (!open || !open.size) continue;
    for (const name of open) {
      const part = item.object.getObjectByName(name);
      part?.traverse(o => { if (o.isMesh) g.add(proxy(o)); });
    }
  }
  g.updateMatrixWorld(true);
  return new Octree().fromGraphNode(g);
}

// OBB of all meshes in root's subtree expressed in world space (for door leaves at any pose).
function subtreeObb(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const box = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const local = new THREE.Matrix4().copy(inv).multiply(o.matrixWorld);
    const bb = o.geometry.boundingBox.clone().applyMatrix4(local);
    box.union(bb);
  });
  if (box.isEmpty()) return null;
  return obbFromLocalBox(box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()).multiplyScalar(0.5), root.matrixWorld);
}

// All solid OBBs in the scene except excludeId (the carried item).
// Returned objects: { id: string, obb: OBB }
export function buildObstacleObbs(layout, house, furniture, excludeId) {
  house.group.updateMatrixWorld(true);
  if (furniture.group) furniture.group.updateMatrixWorld(true);
  const H = layout.defaults.wallHeight;
  const obbs = [];

  // Every wall piece (solid segments between openings).
  for (const wall of layout.walls) {
    const ops = layout.openings.filter(o => o.wall === wall.id);
    for (const piece of wallPieces(wall, ops, H)) {
      obbs.push({ id: wall.id, obb: obbFromBoxDesc(pieceToBox(wall, piece)) });
    }
  }

  // Door jambs (two solid posts flanking each opening) and door leaves.
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  for (const [doorId, door] of house.doors) {
    const p = door.placement;
    const opening = layout.openings.find(o => o.id === doorId);
    if (!opening) continue;
    const jW = p.jambWidth;
    const doorH = opening.height;
    const wallT = p.frameScale[2] * DOOR_MODEL.depth;
    const halfW = opening.width / 2;

    for (const lx of [-(halfW - jW / 2), (halfW - jW / 2)]) {
      const offset = new THREE.Vector3(lx, doorH / 2, 0).applyAxisAngle(Y_AXIS, p.rotY);
      const center = [p.position[0] + offset.x, offset.y, p.position[2] + offset.z];
      obbs.push({ id: doorId + ' jamb', obb: obbFromBoxDesc({ center, size: [jW, doorH, wallT], rotY: p.rotY }) });
    }

    const leafObb = subtreeObb(door.leaf);
    if (leafObb) obbs.push({ id: doorId + ' leaf', obb: leafObb });
  }

  // Other floor items.
  for (const [id, item] of furniture.items) {
    if (id === excludeId) continue;
    const c = item.catalog;
    if (!c || c.mount !== 'floor' || c.noCollide || c.open) continue;
    obbs.push({ id: id + ' ' + (c.label || id), obb: obbFromObject(item.object, c.size) });
  }

  return obbs;
}

// Binary-search smallest clearance, then report ok/blockers/clearance.
export function fitTest(object, size, obstacles) {
  const obb = obbFromObject(object, size);
  const blockers = [...new Set(obstacles.filter(o => obb.intersectsOBB(o.obb)).map(o => o.id))];
  if (blockers.length) return { ok: false, blockers, clearance: 0 };
  let lo = 0, hi = 0.10;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    const grown = obb.clone(); grown.halfSize.addScalar(mid);
    if (obstacles.some(o => grown.intersectsOBB(o.obb))) hi = mid; else lo = mid;
  }
  return { ok: true, blockers: [], clearance: lo };
}

// Push the capsule out of each octree: 2 passes, horizontal only (single floor, never up or down).
export function resolveCapsule(capsule, octrees) {
  for (const octree of octrees) {
    if (!octree) continue;
    for (let pass = 0; pass < 2; pass++) {
      const hit = octree.capsuleIntersect(capsule);
      if (!hit) break;
      const push = hit.normal.multiplyScalar(hit.depth);
      push.y = 0;
      capsule.translate(push);
    }
  }
}
