# Phase 1 prompt library: real models, core state, 3D house, plan editor

Run in order. `/clear` before each. Every prompt ends with Claude Code's HANDOVER block; you commit and push.

---

## Prompt 1.1: fetch the real furniture models from Kenney

Model: Sonnet 5.5. Plan first: no. About 10 minutes.

```text
Task 1.1: fetch the furniture and door models from the official Kenney Furniture Kit and rebuild them with the verified pipeline. Read only:
@docs/phase-0-setup/context/06_assets_and_models.md
@docs/phase-1-foundation/manifests/models-catalog.md

1. Run: npm run assets:fetch
   - Exit code 2 means kenney.nl could not be reached automatically. STOP and tell me: "Download https://kenney.nl/assets/furniture-kit in your browser and give me the zip path." When I give the path, run: node tools/assets/fetch-kenney.mjs "<path>". If I say "use bundled", skip to step 4.
2. Build into a temporary folder: node tools/assets/build-models.mjs "assets-src/kenney_furniture-kit/Models/GLTF format" .tmp/models
3. Compare with the verified catalog: node tools/assets/compare-catalogs.mjs .tmp/models/catalog.json docs/phase-1-foundation/manifests/models/catalog.json
   - MATCH: copy .tmp/models/* to public/models/ and copy assets-src/kenney_furniture-kit/License.txt to public/models/LICENSE-Kenney-Furniture-Kit.txt.
   - MISMATCH: keep the bundled models already in public/models and report the differences. Do not change asset-manifest.json.
4. Delete .tmp. Make sure assets-src is git-ignored.
5. npm test must pass (assets tests: 29 model checks).
6. With the chrome-devtools MCP open http://localhost:5173/ and take one screenshot: furniture models visible in the rooms.

Report: fetch result (downloaded, manual zip, or bundled), compare result, test count. Then HANDOVER.
```

---

## Prompt 1.2: core state and validation

Model: Sonnet 5.5. Plan first: no. About 20 minutes.

```text
Task 1.2: the core state layer. Read only:
@docs/phase-0-setup/manifests/layout-schema.md
@docs/phase-1-foundation/manifests/file-map.md (rows for src/core/* and tests/schema.test.js)
@docs/phase-0-setup/manifests/debug-api.md (URL parameters table only)

Build src/core/bus.js, schema.js, store.js, url.js and tests/schema.test.js as the file map says.
- validateLayout(layout, catalog) implements every rule in layout-schema.md, messages name the id ("Opening D2 extends past the end of wall W10"). Furniture types are valid if they are in catalog.items or are prim_cube, prim_sphere, prim_cylinder.
- store: max 100 undo snapshots via structuredClone; update(fn) clones, applies, validates, emits layout:changed with { reason }.
- The sample must validate with zero errors and zero warnings against public/models/catalog.json.
- Do not modify the verified tests (geometry, door-model, assets, sample-layout and tests/helpers).

Done when npm test and npm run build pass. Report in 6 lines, then HANDOVER.
```

---

## Prompt 1.3: renderer, materials, models, lights, house and furniture

Model: Opus 5.5. Plan first: yes. About 50 minutes.

```text
Task 1.3: render the furnished sample house from the layout. Read only:
@CLAUDE.md
@docs/phase-1-foundation/manifests/render-settings.md
@docs/phase-1-foundation/manifests/models-catalog.md
@docs/phase-1-foundation/info/model-loading-notes.md
@docs/phase-1-foundation/info/house-builder-notes.md
@docs/phase-1-foundation/info/geometry-notes.md
@docs/phase-1-foundation/manifests/view-presets.md
@docs/phase-1-foundation/manifests/file-map.md (rows for src/three/*)
Mine, do not copy the structure of: @docs/phase-1-foundation/info/reference-render-prototype.js (it rendered the reference images; port its floor texture functions and seeded RNG into materials.js).

Build src/three/renderer.js, materials.js, assets.js, lights.js, house-builder.js (door models via buildDoorModel, sliding-pane windows, switches, ceiling_light fixtures), furniture.js (catalog models, per-item material clones, lamp lights, fan spin and TV glow hooks; primitives come in Phase 2), views.js. Only geometry.js and door-model.js for geometry maths. Temporary src/main.js: load catalog and sample, build everything, OrbitControls, apply ?view= and ?t=, window.__app = { ready, stats, view, sun, assets, doors } (full debug API in 1.4).

Checks (chrome-devtools MCP, dev server running):
1. /?view=iso&t=10:00 : zero console errors, warnings and failed requests. Matches docs/phase-1-foundation/info/reference-renders/ref-iso-day.png in layout and lighting.
2. /?view=living&t=19:30 : like ref-living-night.png (dark window, warm lit room, fan and dining set visible).
3. /?view=master&t=16:30 : sunlit patch from the west window like ref-master-evening.png; __app.stats().calls under 900.
4. /?view=kitchen&t=11:00 : fridge, stove, sink run against the east wall like ref-kitchen-day.png.
5. __app.assets().failed is empty; __app.doors() has 5 closed doors.
Fix anything that differs before reporting. Report in 8 lines, then HANDOVER.
```

---

## Prompt 1.4: app shell, Design mode, sun panel, debug API

Model: Sonnet 5.5. Plan first: no. About 35 minutes.

```text
Task 1.4: the app shell and Design mode. Read only:
@docs/phase-0-setup/manifests/ui-tokens.md
@docs/phase-0-setup/manifests/debug-api.md
@docs/phase-1-foundation/manifests/file-map.md (rows for src/ui/*, src/modes/design-mode.js, src/debug/debug-api.js, src/main.js)
@docs/phase-1-foundation/manifests/view-presets.md

Use the frontend-design skill within the fixed tokens of ui-tokens.md.
1. styles.css with the tokens; shell.js: top bar (PlanWalk wordmark, tabs with data-mode-tab, layout name, Save menu placeholder, About dialog with the Kenney credit), 52 px rail, 280 px inspector, 28 px status bar. Walk and AR tabs show "Coming in Phase 2/3" for now.
2. design-mode.js: OrbitControls (damping 0.08, maxPolarAngle 89 deg), rail buttons for presets (Iso, Top, Front, one per room), ceiling ghosting when the camera is above wall height.
3. sun-panel.js when nothing is selected: 06:00 to 20:00 in 15 min steps, readout "Sun 54 deg, SSE" or "Night".
4. Status bar: "6 rooms . 19 walls . 37 items . 10:00"; with ?debug=1 add "fps 60 . calls 520".
5. debug-api.js with every Phase 1 function in debug-api.md (ready, version, stats, mode, view, layout, load, validate, assets, sun, doors). plan.stats() arrives in 1.5. Rewrite src/main.js to the boot sequence in the file map.
6. Validation errors show in the status bar in --bad and the last valid house stays.

Checks: /?layout=sample&debug=1&view=iso ; __app.view('top') then screenshot: north up, not mirrored (main door at the bottom, kitchen on the right). __app.sun('07:00').isDay true and azimuthDeg between 60 and 130; __app.sun('20:00').isDay false. Console clean. Report in 8 lines, then HANDOVER.
```

---

## Prompt 1.5: plan editor

Model: Opus 5.5. Plan first: yes. About 60 minutes.

```text
Task 1.5: the 2D plan editor in the Plan tab. Read only:
@docs/phase-1-foundation/context/plan-editor-ux.md
@docs/phase-0-setup/manifests/layout-schema.md
@docs/phase-1-foundation/manifests/file-map.md (rows for src/plan/*)
Drawing style target: docs/phase-1-foundation/manifests/sample/2bhk-plan.png

Build plan-render.js, tools.js, plan-editor.js and the Plan inspector exactly as plan-editor-ux.md describes (view transform, image underlay with pxPerM and originPx, grid, every tool and key, snapping order, Shift lock, T-junction splitting, dragging openings along walls, room polygons, inspector forms, image upload downscaled to a JPEG data URL, Load sample and New empty, undo/redo one step per action). All edits go through store.update. Add __app.plan.stats() -> { walls, openings, rooms }.

Checks:
1. /?mode=plan&layout=sample : walls, door arcs, windows and labels line up exactly with the underlay image (screenshot).
2. Drive a mini session with pointer events (or a small __app.plan test hook): New empty layout, a 4 m x 3 m room of 4 chained walls, a door on one wall, a window on another, close a room polygon. __app.validate().ok must be true and Design must show the room in 3D with a door model and window.
3. Undo 3 times, redo 3 times: counts return to the same values.
4. __app.load('sample') then __app.plan.stats() equals { walls: 19, openings: 14, rooms: 6 }.
Console clean. Report in 8 lines, then HANDOVER.
```

---

## Prompt 1.6: Phase 1 gate (smoke test)

Model: Sonnet 5.5. Plan first: no. About 15 minutes.

```text
Task 1.6: verify Phase 1 and fix only what fails. Read only:
@docs/phase-1-foundation/context/phase-goal.md
@docs/phase-1-foundation/SMOKE_TEST.md

1. npm test and npm run build.
2. /smoke 1  (node tests/smoke/run-smoke.mjs --phase 1). For each FAIL, read its FAILED screenshot, find the cause in the app code and fix it. Never edit tests/smoke/*. Rerun until SMOKE: GREEN.
3. Look at smoke-results/phase-1/p1-camera-views-*.png and compare with docs/phase-1-foundation/info/reference-renders/. List any real visual defect and fix it.
4. Mark every item of phase-goal.md pass or fail with one line of evidence.
Report the checklist (max 12 lines), the final SMOKE line, then HANDOVER.
```

You: do the manual part of `SMOKE_TEST.md`, then commit and push. Next: `docs/phase-2-walk-interact/prompt_library.md`.
