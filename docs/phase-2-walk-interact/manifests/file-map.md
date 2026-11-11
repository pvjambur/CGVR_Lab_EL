# Phase 2 file map

| File | Responsibility | Exports (minimum) |
|---|---|---|
| src/three/colliders.js | Walk octrees (walls, door frames, furniture boxes; door leaves and open furniture doors separately), OBB obstacle lists (wall pieces, jambs, leaves, furniture), fit test | `buildWorldOctree(house, furniture)`, `buildDoorOctree(house, furniture)`, `resolveCapsule(capsule, octrees)`, `buildObstacleObbs(house, furniture, excludeId)`, `fitTest(object, size, obstacles) -> { ok, blockers, clearance }` |
| src/three/furniture.js (extend) | Primitives with materials; part animation helpers; lamp, TV, fan toggles | `buildPrimitive(entry, materials)`, `animatePart(item, name, open)`, `setItemOn(item, on)` |
| src/modes/walk-mode.js | Pointer lock, input, movement, capsule physics, camera, target raycast, carry mode | `enter()`, `exit()`, `update(dt)`, `teleport(x, y, yawDeg, pitchDeg)`, `simulateMove(f, r, s)`, `grab(id)`, `drop()` |
| src/modes/interactions.js | One dispatcher for E, G and I on every kind in the interaction matrix; door, part, window, light, lamp, TV and fan state; door octree rebuild after animations | `interact(target)`, `setDoor(id, open)`, `setPart(id, name, open)`, `setWindow(id, open)`, `setLight(id, on)`, `toggleItem(id)`, `targetFromHit(hit)` |
| src/modes/design-mode.js (extend) | Selection, TransformControls (getHelper), keys, add/duplicate/delete, add light, primitives, fit test, centre in doorway, upright | as before plus `select(id)` |
| src/ui/hud.js | Crosshair, prompt, room label, walk card, carry status, info card, toasts | `mountHud()`, `setPrompt(text, sub)`, `setRoom(name)`, `showInfo(card)`, `toast(text)`, `showWalkCard(show)` |
| src/ui/matrix-panel.js | Live matrix, decomposition, worked point, apply-matrix form, animate | `mountMatrixPanel(container, getObject, onCommit)` |
| src/ui/furniture-panel.js | Catalog grid (with Primitives), item inspector, parts toggles, material picker, fit result, buttons | `mountFurniturePanel(...)` |
| src/ui/minimap.js | Optional minimap | `mountMinimap(container)`, `updateMinimap(pos, yaw)` |
| src/debug/debug-api.js (extend) | All Phase 2 functions in debug-api.md | |
| tests/fit.test.js | Node test with the real builders and models: the sofa story (flat blocked at D2, upright fits) through `fitTest`, plus every sample item clear | |
| tests/furniture.test.js | Primitives build with each material; part animation end states match catalog motions | |

`house-builder.js`, `furniture.js`, `assets.js` and `colliders.js` stay free of DOM references (they run in Node tests and on the phone).
