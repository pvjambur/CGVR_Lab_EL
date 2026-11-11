# Collision notes (verified on the furnished sample with the real door model)

## Walking: capsule against two octrees

Verified in Node with three 0.183.2, the real door model and the catalog furniture boxes (these numbers are what the smoke tests expect):
- Walking north along x = 4.2 from (4.2, 5.6) stops at y = 4.358 against wall W11 (face 4.0575 + radius 0.30).
- Walking north from the spawn (6.41, 10.4) with the main door closed stops at y = 9.307 (closed leaf face + radius).
- With the main door open, the player walks in and continues to y = 4.307 (stopped by the closed bedroom 2 door).
- A full octree build of the sample takes about 90 ms, so door leaves and open furniture doors get their own small octree.

```js
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';

// worldOctree: wall meshes + door frame meshes + one invisible box per floor furniture item
// (catalog size, the item's transform). Exclude floors, ceilings, glass, ground, ceiling items, rugs,
// switches, fixtures, door leaves and furniture parts that move.
function buildWorldOctree(house, furniture) {
  const g = new THREE.Group();
  for (const m of [...house.wallMeshes, ...house.doorFrames]) g.add(proxy(m));
  for (const item of furniture.items.values()) if (collides(item)) g.add(boxFor(item));
  g.updateMatrixWorld(true);
  return new Octree().fromGraphNode(g);
}
// proxy(m): new THREE.Mesh(m.geometry) with matrix = m.matrixWorld, matrixAutoUpdate = false
// boxFor(item): Mesh(BoxGeometry(w, h, d).translate(0, h / 2, 0)) with the item's matrixWorld (bottom-centre origin)

// doorOctree: house door leaves and OPEN furniture doors (fridge, wardrobe) in their current pose.
// Rebuild when any door or part animation finishes.

const R = 0.30;
const capsule = new Capsule(new THREE.Vector3(x, 0.35, z), new THREE.Vector3(x, 1.40, z), R);
function resolve(octree) {
  for (let pass = 0; pass < 2; pass++) {
    const hit = octree.capsuleIntersect(capsule);
    if (!hit) return;
    const push = hit.normal.multiplyScalar(hit.depth);
    push.y = 0;                                   // single floor: never push up or down
    capsule.translate(push);
  }
}
// per frame
const dt = Math.min(frameDt, 0.05), steps = 5, h = dt / steps;
for (let i = 0; i < steps; i++) {
  capsule.translate(velocity.clone().multiplyScalar(h));
  resolve(worldOctree);
  if (doorOctree) resolve(doorOctree);
}
camera.position.set(capsule.end.x, 1.6, capsule.end.z);
```
Forward is the camera direction projected on xz and normalised; right = forward x up. Target velocity = normalised (forward * f + right * r) * speed; velocity eases toward it with the damping constant in controls.md. The 0.8 m bath doors leave a 0.69 m clear gap for a 0.6 m wide player; do not make the radius larger than 0.30.

## Interaction raycast
Each Walk frame: `raycaster.setFromCamera({ x: 0, y: 0 }, camera)`, `far = 2.2`, against: door leaves, furniture part meshes, furniture bodies, window panes and frames, switch plates, light fixtures, and wall meshes (so nothing is reachable through a wall). The nearest hit decides the target via its `userData.interactive` (walk up the parent chain to find it). A wall hit means no target.

## Fit test: OBB against OBB
Use only the helpers from `src/core/geometry.js` and `src/core/door-model.js`. Never `new OBB().fromBox3(b).applyMatrix4(m)` directly: three's `OBB.applyMatrix4` adds the translation without rotating an offset centre, which misplaces any tilted bottom-origin box. Caught during verification; guarded by a ground-truth test.

Obstacles for item F:
- every wall piece: `obbFromBoxDesc(pieceToBox(wall, piece))` (or `obbFromMesh(wallMesh)`),
- two jambs per door: thin boxes just inside each opening edge, width `placement.jambWidth`, full door height, wall thickness, built with `obbFromBoxDesc` (see `tests/door-model.test.js`, function `obstacles`),
- every door leaf in its current pose: OBB of the leaf subtree in the leaf's own frame (`obbFromLocalBox` with the union of its mesh boxes, as `subtreeObb` in the tests does),
- every other floor item: `obbFromObject(item.object, item.size)`.
Ignore ceiling items and rugs. The floor is not an obstacle.

```js
function fitTest(object, size, obstacles) {
  const obb = obbFromObject(object, size);
  const blockers = [...new Set(obstacles.filter((o) => obb.intersectsOBB(o.obb)).map((o) => o.id))];
  if (blockers.length) return { ok: false, blockers, clearance: 0 };
  let lo = 0, hi = 0.10;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2, grown = obb.clone(); grown.halfSize.addScalar(mid);
    obstacles.some((o) => grown.intersectsOBB(o.obb)) ? (hi = mid) : (lo = mid);
  }
  return { ok: true, blockers: [], clearance: lo };
}
```
Blocker ids: walls `W10`, jambs `D2 jamb`, leaves `D2 leaf`, furniture `F15 Double bed`.

## Settle after any rotation
`settlePiece(object, size, cx, cz)` keeps (or sets) the visual centre and rests the lowest corner on the floor. Call it after Stand upright, Lay flat, Apply matrix, Centre in doorway and any gizmo rotation that changes rx or rz. Write the resulting position back to the entry (`x`, `y`, `elev`).

## Centre in doorway
```js
const gap = clearGap(wall, opening);                 // from door-model.js
const wallAngle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
entry.rot[1] = THREE.MathUtils.radToDeg(-wallAngle) + 90; // long side crosses the wall
apply rotation, then settlePiece(object, size, gap.center[0], gap.center[1]);
```

## Verified sofa numbers (real door model, doors open, sofa 2.10 x 0.82 x 0.95 m)
| Pose | Centre | Result |
|---|---|---|
| flat, ry 90 | main door D1 clear-gap centre (6.41, 9.00) | Fits, 4.5 cm to spare |
| flat, ry 90 | bedroom door D2 clear-gap centre (3.34, 4.00) | Blocked by D2 leaf, D2 jamb |
| upright (rx 90), ry 90 | (3.34, 4.00) | Fits, 2.2 cm to spare |
