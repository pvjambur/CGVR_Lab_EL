import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';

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

// A floor item blocks the player unless it is a ceiling item (fan, ceiling light) or a rug.
function collides(item) {
  const c = item.catalog;
  return c && c.mount === 'floor' && !c.noCollide;
}

export function buildWorldOctree(house, furniture) {
  // The source meshes must carry current world matrices: a stale (identity) matrix collapses
  // every wall onto the origin, and the overlapping full-size triangles blow up the octree split.
  house.group.updateMatrixWorld(true);
  furniture.group.updateMatrixWorld(true);

  const g = new THREE.Group();
  for (const mesh of [...house.wallMeshes, ...house.doorFrames]) g.add(proxy(mesh));
  for (const item of furniture.items.values()) if (collides(item)) g.add(boxFor(item));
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
