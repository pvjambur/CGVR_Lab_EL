# Geometry notes (read with reference-geometry.js)

`reference-geometry.js` is copied verbatim to `src/core/geometry.js`. It is covered by `tests/geometry.test.js` (12 checks, all passing on three 0.183.2). Do not edit it. If something needs a new helper, add it in a different file.

## wallFrame(wall)
Unit direction `(ux, uz)` of the wall, its length, and `rotY = -atan2(dz, dx)`. With `mesh.rotation.y = rotY`, the mesh's local +x runs along the wall from `a` to `b`. Tested for all 19 sample walls.

## wallPieces(wall, openings, wallHeight)
Splits one wall into solid rectangles in wall-local coordinates (`u` along the wall, `y` up). A door or opening produces a gap with a lintel above it; a window produces a sill piece below and a lintel above. Each wall is extended at both ends by `t/2 - 2 mm`, so corners and T-junctions close without visible gaps, and the 2 mm shortfall keeps end caps just behind the neighbouring wall's face (no z-fighting).

## pieceToBox(wall, piece)
World centre, size `[length, height, thickness]` and `rotY` for one piece. Build with `boxWithWorldUVs(...size)`, set `position` and `rotation.y`.

## boxWithWorldUVs(w, h, d, repeatM)
A BoxGeometry whose UVs are in metres. Only needed if a textured wall is ever added. Walls are plain colour by design.

## floorGeometry(poly), ceilingGeometry(poly, h)
ShapeGeometry rotated into the ground plane. Floors face up, ceilings face down, both map plan y to world z correctly (tested), and their UVs are in metres, so a texture with `repeat = 1 / repeatM` tiles at real size. Floors at y = 0; the parts under walls are hidden by the walls.

## doorHinge(wall, opening, roomCentroid)
Returns:
- `pivot`: hinge point on the wall centreline (plan coords).
- `rotY`: the wall's rotation.
- `leafDir`: +1 if the leaf extends along local +x from the pivot (hinge at `start`), -1 for `end`.
- `openSign`: +1 or -1 so that `pivot.rotation.y = rotY + openSign * angle` swings the leaf into the target room. Tested for all 5 sample doors.

Build a door as: `pivot = Group` at `(pivot.x, 0, pivot.y)`, `rotation.y = rotY`; `leaf = Mesh(BoxGeometry(width - 0.02, height - 0.01, 0.04))` at local `(leafDir * ((width - 0.02) / 2 + 0.01), (height - 0.01) / 2, 0)`. Open angle 90 degrees. Animate `pivot.rotation.y` between `rotY` and `rotY + openSign * PI/2`.

## sunDirection(date, lat, lon, northDeg) and localTimeToDate(...)
`localTimeToDate(y, m, d, hh, mm, utcOffsetMin)` builds the instant for a local clock time in the house's timezone, independent of the laptop's timezone. `sunDirection` returns the unit vector toward the sun in world space plus altitude and azimuth in degrees. Tested: Bengaluru noon is high in the south (+z), 7:30 am is in the east (+x), 8 pm is below the horizon, and `northDeg = 90` rotates south to -x.

## OBB helpers: obbFromObject, obbFromMesh, obbFromBoxDesc, obbFromLocalBox, obbCorners, settlePiece
Three's `OBB.applyMatrix4` adds the matrix translation to the centre but does not rotate the centre. Any box whose centre is offset from the object origin (furniture boxes sit on their bottom face) is misplaced once tilted. These helpers transform the centre correctly; a ground-truth test compares their corners with `Box3.applyMatrix4` for five arbitrary rotations.
- `obbFromObject(object, [w, h, d])`: furniture, bottom-centre origin.
- `obbFromMesh(mesh)`: any mesh from its geometry bounding box (wall pieces).
- `obbFromLocalBox(centre, halfSize, matrixWorld)`: building block; the door tests use it for a door leaf subtree.
- `obbFromBoxDesc(desc)`: a `pieceToBox` result (also used for door jambs).
- `obbCorners(obb)`: the 8 world corners.
- `settlePiece(object, size, cx?, cz?)`: after a rotation, keep (or set) the visual centre in xz and rest the lowest corner on the floor.

The procedural `doorHinge` helper and the thin-leaf sofa tests in this file test the maths only. The house uses real door models through `door-model.js` (next section), and the demo numbers come from those.

## door-model.js (reference-door-model.js, verified with the real door GLB)
- `DOOR_MODEL`: native door model numbers (0.486 x 1.01 x 0.113, jamb 0.028, leaf pivot at x -0.215, leaf node "door").
- `doorPlacement(wall, opening, roomCentroid)`: scale (frame takes the wall thickness, leaf is 40 mm thick), rotation (hinge side), leaf pivot and the open angle sign that swings into the room.
- `buildDoorModel(template, wall, opening, roomCentroid)`: clones the template, bakes the scales into cloned geometry, places it. `setDoorOpen(door, t)` animates.
- `clearGap(wall, opening)`: usable passage between the far jamb and the open leaf, with its plan-space centre. A 1.0 m door has 0.864 m.

Tested (tests/door-model.test.js): the frame fills each opening to the millimetre, every door swings into its room, clear gaps are as above, and the sofa story holds with real jambs and leaves: the 2.10 x 0.82 x 0.95 m sofa clears the 1.2 m main door flat with 4.5 cm to spare, is blocked by the D2 leaf and jamb at the 1.0 m master bedroom door when flat, and clears it with 2.2 cm when stood upright and centred in the gap.

## Sample house facts worth knowing
- 10 m x 9 m on wall centrelines, 19 walls, 5 doors, 1 doorless opening (kitchen), 8 windows, 6 rooms, 6 ceiling lights with switches, 37 furniture items (all real models).
- Spawn at plan (6.4, 10.4) looking north, about 1.4 m outside the main door.
- Main door D1 is 1.2 m, bedroom doors 1.0 m, bath doors 0.8 m. Clear gaps: about 1.04, 0.864 and 0.69 m. The player is 0.6 m wide.
- Every furniture item starts clear of walls, jambs, door swings and other items (tests/sample-layout.test.js).
