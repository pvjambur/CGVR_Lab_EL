# Phase 1 file map

Paths and responsibilities are fixed; internals are yours. Files marked VERIFIED already exist from Prompt 0.2 and are never edited.

| File | Responsibility | Exports (minimum) |
|---|---|---|
| src/core/geometry.js | VERIFIED | walls, floors, sun, OBB helpers |
| src/core/door-model.js | VERIFIED | `buildDoorModel`, `setDoorOpen`, `clearGap`, `doorPlacement`, `DOOR_MODEL` |
| src/core/bus.js | Event emitter | `on(name, fn) -> off`, `emit(name, payload)` |
| src/core/schema.js | Layout creation and validation (layout-schema.md) | `createEmptyLayout()`, `validateLayout(l, catalog)`, `nextId(l, prefix)`, `FLOOR_TYPES`, `OPENING_KINDS`, `PRIMITIVE_TYPES`, `PRIMITIVE_MATERIALS` |
| src/core/store.js | Single source of truth, undo/redo (100 steps, structuredClone) | `getLayout()`, `setLayout(next, { record, reason })`, `update(fn, reason)`, `undo()`, `redo()`, `canUndo()`, `canRedo()` ; emits `layout:changed` |
| src/core/url.js | URL params (debug-api.md) | `params` |
| src/three/renderer.js | Renderer, resize, loop, stats | `createRenderer(canvas)`, `startLoop(update)`, `getStats()` |
| src/three/materials.js | Procedural floor textures, wall, ceiling, glass, frame, switch, ground; primitive materials | `getMaterials(renderer?)`, `wallMaterialArray()`, `primitiveMaterial(key)` |
| src/three/assets.js | Catalog and GLB loading, caching, per-item cloning, fallbacks (model-loading-notes.md) | `loadCatalog(base?)`, `getTemplate(type)`, `instantiate(entry)`, `assetStatus()` |
| src/three/lights.js | Sun, hemisphere, ground, sky, room lights and fixtures, day/night | `createEnvironment(scene)`, `setSunTime(hhmm, layout)`, `buildRoomLights(layout, group, templates)`, `setLightOn(id, on)` |
| src/three/house-builder.js | Layout to scene graph (house-builder-notes.md) | `buildHouse(layout, materials, templates) -> { group, doors, windows, switches, wallMeshes, doorFrames, bounds }`, `disposeHouse(result)` |
| src/three/furniture.js | Furniture from catalog models (and primitives from Phase 2) | `buildFurniture(layout, assets) -> { group, items: Map }`, `applyEntryTransform(object, entry)`, `disposeFurniture(result)` |
| src/three/views.js | Presets (view-presets.md) | `applyView(name, camera, controls, layout, { animate })`, `listViews(layout)` |
| src/plan/plan-render.js | Draw the layout on a 2D canvas | `drawPlan(ctx, layout, view, overlays)` |
| src/plan/tools.js | Tool state machines | one object per tool with `down/move/up/key/cancel` |
| src/plan/plan-editor.js | Mount/unmount, view transform, snapping, hit testing | `mountPlanEditor(container)`, `unmountPlanEditor()`, `planStats()` |
| src/modes/design-mode.js | Orbit camera, presets, ceiling ghosting by camera height | `enter()`, `exit()`, `update(dt)` |
| src/ui/shell.js | Top bar (tabs with `data-mode-tab`), rail, inspector, status bar, About dialog with credits | `mountShell()`, `setRail(items)`, `setInspector(node)`, `setStatus(text)` |
| src/ui/inspector.js | Form builders | `field(...)`, `section(...)` |
| src/ui/sun-panel.js | Time slider 06:00 to 20:00 | `mountSunPanel(container)` |
| src/debug/debug-api.js | Phase 1 functions of debug-api.md | `installDebugApi(ctx)` |
| src/main.js | Boot sequence | |
| src/styles.css | Tokens and layout (ui-tokens.md) | |
| tests/schema.test.js | validateLayout: sample ok; broken variants (bad wall ref, overlapping openings, opening past wall end, duplicate id, tiny room, bad floor, unknown furniture type, door under 0.7 m) | |

Boot sequence: parse params, mount shell, create renderer and environment, load the catalog, load the layout, validate, load the needed templates in parallel, build house and furniture, enter the start mode, apply `view` and `t`, install the debug API, render one frame, set `__app.ready = true`.
