# House builder notes

`buildHouse(layout, materials, templates)` returns a fresh `THREE.Group` plus lookup maps. It never touches the store or the DOM. `templates` holds the loaded `door_interior`, `door_main` and `ceiling_light` scenes.

## Build order
1. Index walls, openings by wall, rooms by id.
2. Walls: for each wall, `wallPieces(wall, openingsOfWall, H)`, one Mesh per piece with `wallMaterialArray()`, castShadow and receiveShadow, `userData = { kind: 'wall', wallId, piece }`. Keep them in `wallMeshes`.
3. Floors: one Mesh per room, `floorGeometry(room.poly)`, material by `room.floor`, receiveShadow.
4. Ceilings: one Mesh per room, `ceilingGeometry(room.poly, H)`, shared ceiling material, castShadow and receiveShadow, `userData.kind = 'ceiling'`.
5. Windows (procedural, interactive): frame of four boxes 0.05 m wide, depth `t + 0.01`. Two glass panes, each `(width / 2 + 0.02) x (height - 0.1) x 0.012`, offset 0.015 m apart in depth so they can slide past each other. Open = the inner pane slides along the wall by `width / 2 - 0.05` over 350 ms. Glass castShadow false. `userData.interactive = { kind: 'window', id }` on the panes and frame.
6. Doors (`kind: 'door'`): `buildDoorModel(template, wall, opening, polygonCentroid(room.poly))`. Frame meshes cast and receive shadows. Leaf meshes carry `userData.interactive = { kind: 'door', id }`. Closed by default. Map entry `{ id, object, leaf, openAngle, open: false, label, placement }`. Keep the frame mesh in `doorFrames` (walk octree) and compute jamb boxes for the fit test from `placement.jambWidth`.
7. Plain openings (`kind: 'opening'`): only the gap and the lintel.
8. Switches: plate `BoxGeometry(0.08, 0.12, 0.015)` at 1.2 m on the wall face toward the light's room centroid: point on the centreline at `offset` + normal x (t / 2 + 0.008), normal being whichever of `(-uz, ux)` or `(uz, -ux)` points to the centroid. `rotation.y = wall rotY`. `userData.interactive = { kind: 'switch', id: lightId }`.
9. Fixtures and room lights: per layout light, a `ceiling_light` clone at `(x, H, y)` and a PointLight at `(x, h, y)` (see render-settings.md).
10. Bounds from wall endpoints, for views and the shadow camera.

## Rebuild and dispose
On `layout:changed`: `disposeHouse(prev)` (dispose per-house geometries and materials such as cloned door geometry and fixture materials; never the cached templates or shared materials), remove it, build the new one, rebuild colliders. Preserve door, window and light states across rebuilds by id.
