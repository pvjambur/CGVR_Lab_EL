# Conventions

## Coordinates and units
- Distances in metres, angles stored in degrees and converted with `THREE.MathUtils.degToRad` at the edge.
- Plan space `(x, y)`: x to the right, y downward (like the plan image). Wall coordinates are centrelines.
- World space: `world.x = plan.x`, `world.y = height`, `world.z = plan.y`. Floor at y = 0.
- North is plan-up (-z) when `layout.northDeg = 0`; `northDeg` rotates the north arrow clockwise.
- Top view: camera straight above the centre with a 0.01 m offset toward +z, looking at the centre. Keeps OrbitControls' default up and shows the plan unmirrored, north at the top.
- Walking yaw: 0 looks north (-z), 90 looks west (-x), 180 looks south. Pitch negative looks down.
- Furniture: origin at the bottom centre of the footprint (ceiling items: top centre), width along local +x, depth along local +z, front faces +z, `rotation.order = 'YXZ'` so `rot = [rx, ry, rz]` means yaw first, then tilt about the piece's own width axis.
- Walls: exterior 0.23 m, interior 0.115 m, height 3.0 m. Doors 2.1 m high; main door 1.2 m, bedroom doors 1.0 m, bathroom doors 0.8 m in the sample.

## IDs
Walls `W1..`, doors `D1..`, windows `N1..`, plain openings `O1..`, rooms `R1..`, lights `L1..`, furniture `F1..`. New ids take the next free number of their prefix and never change.

## Final source tree (build toward exactly this)
```
CLAUDE.md                     from docs/phase-0-setup/manifests/CLAUDE.md
index.html                    app shell
ar.html                       phone AR page
vite.config.js
public/
  models/                     28 GLB models + catalog.json (+ LICENSE-Kenney-Furniture-Kit.txt)
  samples/2bhk.json           sample layout
  samples/2bhk-plan.png       matching plan image
  icons/                      PWA icons (Phase 3)
  demo/house-mini.glb, house-full.glb   hosted AR fallback (Phase 3)
tools/
  assets/                     fetch-kenney.mjs, build-models.mjs, asset-manifest.json, compare-catalogs.mjs
src/
  main.js                     boot: params, layout, UI, loop
  styles.css
  core/
    geometry.js               VERIFIED, verbatim copy, never edited
    door-model.js             VERIFIED, verbatim copy, never edited
    store.js  schema.js  bus.js  url.js
  three/
    renderer.js               renderer, resize, loop, stats
    materials.js              procedural floor textures, wall/ceiling/glass materials, primitive materials
    assets.js                 catalog + GLB loading and caching, per-item cloning
    house-builder.js          walls, floors, ceilings, windows, door models, switches, light fixtures
    lights.js                 sun, hemisphere, sky, room lights, day/night
    furniture.js              items from catalog (and primitives), parts, lamp lights, fan spin, TV glow
    colliders.js              octrees for walking, OBB obstacle lists, fitTest
    views.js                  camera presets
  plan/                       plan-editor.js, plan-render.js, tools.js
  modes/                      design-mode.js, walk-mode.js, interactions.js, ar-mode.js
  ui/                         shell.js, inspector.js, matrix-panel.js, furniture-panel.js, hud.js, minimap.js,
                              sun-panel.js, save-menu.js, demo-mode.js, about.js
  share/                      codec.js, persist.js
  ar/                         ar-main.js, export.js
  debug/debug-api.js          window.__app
tests/
  geometry.test.js            VERIFIED, verbatim copy
  door-model.test.js          VERIFIED, verbatim copy
  assets.test.js              VERIFIED, verbatim copy
  sample-layout.test.js       VERIFIED, verbatim copy (+ helpers/validate-basics.js)
  schema.test.js  codec.test.js  fit.test.js  furniture.test.js
  smoke/run-smoke.mjs, smoke/checks.mjs   from docs/phase-0-setup/manifests/smoke (change only with the user's approval)
assets-src/                   downloaded kit (git-ignored)
smoke-results/                smoke output (git-ignored)
evidence/                     final screenshots and RESULTS.md for the report (Phase 3)
```

## .gitignore
```
node_modules
dist
assets-src
smoke-results
.vercel
.DS_Store
```

## Code style
- ES modules, named exports. Files under about 250 lines, functions under about 40.
- No global mutable state except the store and `window.__app`.
- Bus events: `layout:changed`, `mode:changed`, `selection:changed`, `door:toggled`, `part:toggled`, `light:toggled`, `item:toggled`, `fit:result`, `sun:changed`, `assets:ready`.
- Never block the render loop with work over about 5 ms (octree rebuilds, GLB export): do it after the action ends.
- `house-builder.js`, `furniture.js`, `assets.js` (given a loader) and `colliders.js` must not touch the DOM, so they run in Node tests and on the phone page.
