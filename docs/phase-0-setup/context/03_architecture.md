# Architecture

## Data flow

```
              +--------------------+
 sample /     |  store (layout)    |<---- plan editor edits (Plan tab)
 saved  ----->|  undo / redo       |<---- design edits: furniture, lights, primitives (Design tab)
              +---------+----------+<---- walk edits: carried furniture dropped (Walk tab)
                        | layout:changed (bus)
     +------------------+--------------------+---------------------+
     v                  v                    v                     v
 house-builder.js   furniture.js         persist.js            codec.js
 walls, floors,     catalog.json +       autosave              share link
 ceilings, windows, GLB models -> items  JSON in/out               |
 door models,       (parts, lights,                                v
 switches, fixtures  fans, TV)                               ar.html on phone:
     |                  |                                    decode, rebuild with
     +--------+---------+                                    the same builders,
              v                                              export GLB, model-viewer
        scene graph ---> colliders.js (octrees for walking, OBBs for fit test)
              |
              v
   render loop: the active mode updates camera, HUD, raycast target, animations
```

The 3D scene is always rebuilt from the layout, so plan edits, saved files and share links all produce the same house. The phone AR page imports the same `house-builder.js` and `furniture.js`, so the AR model matches the laptop.

## Models
`src/three/assets.js` loads `public/models/catalog.json` once, then loads each GLB the layout needs with GLTFLoader (cached per type). Each furniture item is `template.clone(true)` with per-item material clones (so highlights and toggles do not leak to other items). Moving parts are found by name and animated per the catalog's `motion`. House doors use `src/core/door-model.js` (verified) to scale the door model to each opening and decide the swing direction.

## Scene graph

```
scene
  env          sky colour, hemisphere light, sun + target, ground plane
  house        rebuilt on layout change
    walls      one Mesh per wall piece (solid, sill, lintel)
    floors     one Mesh per room
    ceilings   one Mesh per room (invisible from above, still cast shadows)
    windows    frame + two sliding glass panes per window
    doors      door model per door opening: frame Mesh + leaf node (hinge at node origin)
    switches   wall plates, interactable
    fixtures   ceiling_light model + PointLight per layout light
  furniture    one Group per item: clone of its GLB (parts as named children) or a primitive mesh;
               userData { id, type, size, parts, light?, spin?, screen? }
  helpers      TransformControls helper, selection outline, fit-test outlines
```

## Modes

| Mode | Camera | Input | Per frame |
|---|---|---|---|
| Plan | none (2D canvas) | mouse, keys | redraw on change only |
| Design | perspective + OrbitControls, presets | click select, gizmo, rail tools | gizmo, fit test while dragging, part animations |
| Walk | perspective fov 70, eye 1.6 m | pointer lock, WASD, Shift, E, G, R, T, I, M, Esc | capsule vs octrees, crosshair raycast, carried item, animations |
| AR (laptop) | design camera frozen | none | QR panel |
| ar.html (phone) | model-viewer | touch, AR session | model-viewer |

## Collisions
- Walking: `worldOctree` = wall meshes + door frame meshes + one collider box per floor furniture item (catalog size), rebuilt on layout change. `doorOctree` = house door leaves and open furniture doors in their current pose, rebuilt when an animation ends (a full rebuild takes about 90 ms, a small one a few ms).
- Fit test and carrying: OBBs for wall pieces, door jambs, door leaves (current pose) and other furniture, against the tested item's OBB. Ceiling items and rugs are ignored.

## Interaction model
Everything interactive carries `userData.interactive = { kind, id, part? }` on the meshes the raycast can hit. Kinds: `door`, `part`, `switch`, `lamp`, `tv`, `fan`, `window`, `furniture` (grab and info). One dispatcher in `src/modes/interactions.js` handles E, G and I for all kinds, so Walk mode and the debug API share the same code.
