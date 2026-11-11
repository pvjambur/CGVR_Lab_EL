# Phase 2 prompt library: walk, interact with everything, edit, fit test

Run in order. `/clear` before each. Every prompt ends with HANDOVER; you commit and push.

---

## Prompt 2.1: walk mode with collisions

Model: Opus 5.5. Plan first: yes. About 45 minutes.

```text
Task 2.1: first-person Walk mode. Read only:
@docs/phase-2-walk-interact/info/collision-notes.md (Walking section)
@docs/phase-2-walk-interact/manifests/controls.md
@docs/phase-2-walk-interact/context/interaction-design.md (Walk mode section only)
@docs/phase-2-walk-interact/manifests/file-map.md (rows: colliders.js, walk-mode.js, hud.js, debug-api.js)

Build src/three/colliders.js (buildWorldOctree with walls, door frames and furniture boxes; buildDoorOctree; resolveCapsule), src/modes/walk-mode.js and src/ui/hud.js (crosshair, room label, walk card, toasts). PointerLockControls with the pitch limit, exact constants, 5 substeps, 2 resolve passes, horizontal-only push-out. worldOctree rebuilds on layout:changed only. Ceilings visible in Walk. Spawn at layout.spawn. fov 70.
Add __app.walk.teleport(x, y, yawDeg, pitchDeg), pos(), move(f, r, seconds) (same velocity code as the keys, fixed 60 Hz).

Checks via evaluate_script, doors closed:
1. teleport(4.2, 5.6, 0); move(1, 0, 3) -> y between 4.28 and 4.47 (verified 4.358).
2. teleport(6.41, 10.4, 0); move(1, 0, 3) -> y over 9.2 (closed main door; verified 9.307).
3. teleport(1.4, 8.2, 0); move(1, 0, 2) -> stopped by the sofa F5 (never inside its box).
4. Walk 10 s in circles in the living room: no jitter (pos changes smoothly), fps reported.
Screenshot from teleport(6.4, 7.6, 90): natural eye height, dining set, fan and fixtures visible.
Report in 8 lines, then HANDOVER.
```

---

## Prompt 2.2: everything interactable (doors, parts, windows, switches, lamps, TV, fans)

Model: Opus 5.5. Plan first: yes. About 50 minutes.

```text
Task 2.2: the interaction dispatcher. Read only:
@docs/phase-2-walk-interact/context/interaction-design.md (interaction matrix, Walk mode, Doors and parts)
@docs/phase-2-walk-interact/info/collision-notes.md (Interaction raycast)
@docs/phase-1-foundation/info/model-loading-notes.md (parts, lamps, fan, TV)
@docs/phase-1-foundation/manifests/models-catalog.md (parts and motions)
@docs/phase-0-setup/manifests/debug-api.md (target, interact, door, lights, light, parts, part, toggle, windows, window)

Build src/modes/interactions.js and wire it into Walk: userData.interactive on every interactive mesh (house builder and furniture), crosshair raycast at 2.2 m including walls as blockers, target highlight that restores materials exactly, HUD prompt with label, E or left click acts. House doors 450 ms; furniture parts 350 ms per catalog motion (hinge, slide, swivel); windows slide 350 ms; switches and fixtures toggle room lights (intensity plus emissive, never visible); lamps, TV glow and fan spin toggle. Door octree rebuilt when any door or furniture-door animation ends. Refuse to close a door onto the player. Part states saved in furniture[].state.parts. Add the debug API functions listed.

Checks via evaluate_script:
1. teleport(6.41, 9.9, 0): target() is D1; interact() opens it; after door('D1', true) resolves, teleport(6.41, 10.4, 0) and move(1, 0, 4) gets to y under 8.2.
2. teleport(2.7, 3.0, 180, -23): target() is { kind: 'switch', id: 'L1' }; interact() toggles L1.
3. part() opens fridge doorLeft, wardrobe doorRight, stove door, desk drawer, toilet cover; parts() reports them open.
4. toggle() flips floor_lamp, table_lamp, tv, ceiling_fan.
5. window('N7', true) slides; windows() reports it.
Screenshots: /shot kitchen with the fridge and oven open; /shot living 19:30 with L5 off then on.
Report in 8 lines, then HANDOVER.
```

---

## Prompt 2.3: carry furniture and info card in Walk mode

Model: Opus 5.5. Plan first: no. About 30 minutes.

```text
Task 2.3: carrying and info. Read only:
@docs/phase-2-walk-interact/context/interaction-design.md (Carrying furniture, Info card)
@docs/phase-2-walk-interact/info/collision-notes.md (Fit test, Settle after any rotation)
@docs/phase-2-walk-interact/manifests/controls.md (Walk keys and constants)

Add buildObstacleObbs and fitTest to colliders.js exactly as collision-notes.md (OBB helpers from geometry.js only; jambs from door placement; leaves as subtree OBBs). Implement G pick up / drop, R rotate 90, T upright via settlePiece, Esc cancel, translucent carried item, 15 Hz fit test with red/green emissive and the blocker under the crosshair, drop refused with a toast when red, one undo step on drop. I shows the info card with the Kenney credit. Add __app.walk.grab(id) and __app.walk.drop().

Checks: grab the armchair F6 from near it, carry it into the wall W8 area: drop() returns ok false with W8 in blockers; move to open floor: drop() ok true and layout() shows the new position. Esc during carry restores the original position.
Report in 6 lines, then HANDOVER.
```

---

## Prompt 2.4: Design mode editing, matrix panel, primitives

Model: Opus 5.5. Plan first: yes. About 50 minutes.

```text
Task 2.4: editing in Design mode. Read only:
@docs/phase-2-walk-interact/context/interaction-design.md (Design mode editing, Furniture inspector)
@docs/phase-2-walk-interact/info/matrix-panel-notes.md
@docs/phase-1-foundation/manifests/models-catalog.md (Primitives section)
@docs/phase-2-walk-interact/manifests/controls.md (Design keys and constants)
@docs/phase-2-walk-interact/manifests/file-map.md (design-mode.js, matrix-panel.js, furniture-panel.js, furniture.js, debug-api.js)

Build selection (raycast, outline), TransformControls (scene.add(controls.getHelper()), floor-plane translate unless Alt, snapping, T/R/S/Q/G keys, OrbitControls disabled while dragging, uniform scale for items with parts), commit on mouseUp only; catalog grid by category including Primitives; primitives with the six materials and a material picker; add light tool; duplicate and delete; the furniture inspector with part toggles and lamp/TV/fan toggles; the matrix panel exactly per matrix-panel-notes.md (column-major to rows, T/R/S, worked point, Apply = explicit T Ry Rx S multiply then decompose with YXZ then settlePiece, Animate 1.2 s).
Add __app.add, select, transform, matrix, material.

Checks:
1. id = add('armchair', { x: 3.0, y: 7.5 }); transform(id, { rot: [0, 90, 0] }); matrix(id): e[0] 0, e[8] 1, e[2] -1, e[10] 0, e[12] 3.0, e[14] 7.5.
2. Apply form via evaluate_script (tx 3.0, ty 6.0, elev 0, ry 45, rx 0, s 1): position (3.0, 0, 6.0), rotation y 45 degrees; one undo restores the pose.
3. add('prim_sphere') then material(id, 'glass') returns 'glass'; screenshot of the sphere in glass next to a marble cube.
4. Screenshot with the sofa selected: gizmo visible, matrix panel with the translation column highlighted.
Report in 8 lines, then HANDOVER.
```

---

## Prompt 2.5: fit test with centre in doorway

Model: Opus 5.5. Plan first: no. About 30 minutes.

```text
Task 2.5: the fit test in Design mode. Read only:
@docs/phase-2-walk-interact/info/collision-notes.md (Fit test, Settle, Centre in doorway, Verified sofa numbers)
@docs/phase-2-walk-interact/context/interaction-design.md (Fit test)

Reuse fitTest from colliders.js. Fit toggle (rail and F), 15 Hz during drags, test on release, red/green emissive on the item's material clones, red outlines on blocking walls, jambs and leaves, inspector message ("Blocked by D2 leaf, D2 jamb" / "Fits, 2 cm to spare" / "Fits"), Centre in doorway (C) with clearGap, Stand upright and Lay flat (U) with settlePiece. Add __app.fit, upright, centreInDoorway.
Write tests/fit.test.js in Node with the real builders and models: all doors open; the verified sofa table (main door flat fits with clearance 3.5 to 5.5 cm; D2 flat blocked with D2 among blockers; D2 upright fits with clearance 1.5 to 3 cm); every sample item clear.

Checks: npm test green. Browser: door('D2', true); id = add('sofa', { x: 3.34, y: 5.6, rot: [0, 90, 0] }); centreInDoorway(id, 'D2'); fit(id) blocked by D2; upright(id); fit(id) ok with clearance over 0.01. Two screenshots (red, then green) from the master preset.
Report in 6 lines, then HANDOVER.
```

---

## Prompt 2.6: minimap, polish and Phase 2 gate (smoke test)

Model: Sonnet 5.5. Plan first: no. About 25 minutes.

```text
Task 2.6: finish Phase 2. Read only:
@docs/phase-2-walk-interact/context/phase-goal.md
@docs/phase-2-walk-interact/SMOKE_TEST.md

1. Minimap (M): 180 px canvas bottom right in Walk, plan-render.js at a fixed scale, player dot and a 60 degree view cone.
2. npm test, npm run build.
3. /smoke 2 . For each FAIL read the FAILED screenshot, fix the app code (never tests/smoke/*), rerun until SMOKE: GREEN.
4. Mark every item of phase-goal.md pass or fail with one line of evidence.
Report the checklist (max 12 lines), the final SMOKE line, then HANDOVER.
```

You: do the manual part of `SMOKE_TEST.md` in your own Chrome (pointer lock needs a real click), then commit and push. Next: `docs/phase-3-ar-ship/prompt_library.md`.
