# Assets and models

All furniture, fixtures and house doors are real 3D models from the Kenney Furniture Kit, not shapes drawn in code. Only walls, floors, ceilings, windows and the lab's primitive objects (cube, sphere, cylinder) are generated.

## Why the Kenney Furniture Kit
- Complete for an Indian flat: beds, sofa, armchair, dining table and chairs, wardrobe, TV and TV unit, fridge, stove with oven, sink and cabinets, washing machine, toilet, wash basin, ceiling fan, ceiling light, floor and table lamps, plants, rugs, and doors with frames.
- Moving parts are separate nodes with the pivot at the hinge: door leaves, fridge doors, wardrobe doors, cabinet doors, oven door, washer door, toilet lid, drawers, swivel chair. That is what makes everything interactable.
- Tiny: all 28 prepared models are 351 KB in total, so the phone AR page loads fast.
- License CC0 (public domain). Credit "Kenney (www.kenney.nl)" is shown in the app's About dialog and the report even though it is not required.
- Considered and rejected as the main source: Poly Haven (photoscanned and CC0, but no modern bed, fridge, kitchen, wardrobe, door or TV, and files are heavier).

## The pipeline (verified)
1. `tools/assets/fetch-kenney.mjs` downloads the official kit zip from kenney.nl and extracts the 140 GLB models into `assets-src/` (not committed). If the download is blocked, it prints a 1-minute manual download instruction and accepts the zip path as an argument.
2. `tools/assets/build-models.mjs` reads `asset-manifest.json` and, for each of the 28 types:
   - bakes every node's world transform and the real-world scale into the vertices, so each moving part becomes a direct child with translation only (its origin is still the hinge, so rotation never shears),
   - scales to real metres (for example sofa 2.10 x 0.82 x 0.95 m, double bed 1.60 x 0.75 x 2.05 m, fridge 0.80 x 1.80 x 0.70 m),
   - moves the origin to the bottom centre of the footprint (ceiling items: top centre), front facing +z,
   - converts materials to plain PBR (removes the unlit extension, single-sided, metals get metalness, glass becomes translucent), applies colour overrides,
   - writes `public/models/<type>.glb` and `public/models/catalog.json` (sizes, parts, motions, light and spin settings).
3. `tools/assets/compare-catalogs.mjs` compares a fresh build with the verified reference catalog in `docs/phase-1-foundation/manifests/models/catalog.json`.

The build is deterministic: rebuilding from the kit produced byte-identical files during verification.

## The verified bundle (fallback)
`docs/phase-1-foundation/manifests/models/` holds the 28 prepared GLBs and `catalog.json` exactly as the pipeline produced them during verification, plus Kenney's licence file. If kenney.nl cannot be reached, these are copied into `public/models/` instead. Either way the app gets identical models.

## Tests that guard the models
- `tests/assets.test.js`: every catalog entry loads in Node with GLTFLoader, matches its size within 3 mm, is centred, sits on the floor (or hangs from the ceiling), has every named part with identity rotation and unit scale, uses only single-sided MeshStandardMaterial, and is under 80 KB.
- `tests/sample-layout.test.js`: all 37 items of the sample house are clear of walls, door jambs, door leaves (closed, half open, open) and each other.
- `tests/door-model.test.js`: the door model fills each opening exactly, swings into the right room, and the sofa story works with real jambs and leaves.

## Moving parts summary
| Model | Parts and motion |
|---|---|
| door_interior, door_main | `door`: hinge y, swing into the room (angle decided per door) |
| fridge | `doorLeft` hinge y -100, `doorRight` hinge y +100 |
| wardrobe, tv_unit | `doorLeft` hinge y -100, `doorRight` hinge y +100 |
| kitchen_cabinet, kitchen_sink | `door` hinge y -100 |
| stove | `door` (oven) hinge x +85, drops forward |
| washer | `washerDoor` hinge y -100 |
| toilet | `cover` hinge x -95, lifts |
| desk, side_table | `drawer` / `drawerLeft`, `drawerRight` slide z |
| desk_chair | `chair` swivel y 40 |
| bed_double, bed_single, plant | static parts (blanket, pillows, leaves) |
| floor_lamp, table_lamp, ceiling_light, ceiling_fan, tv | no parts; toggles: light, spin, screen glow |
