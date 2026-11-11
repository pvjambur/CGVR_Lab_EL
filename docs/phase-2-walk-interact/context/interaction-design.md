# Interaction design: everything is interactable

## The interaction matrix

| Target | How it is found | E (or click) in Walk | Design mode | Debug API |
|---|---|---|---|---|
| House door (frame model leaf) | leaf meshes, `interactive.kind = 'door'` | open / close, 450 ms swing into its room | inspector: width, hinge, swing room (edits layout) | `door(id, open)` |
| Furniture part (doorLeft, door, drawer, cover, washerDoor...) | part meshes, `kind = 'part'` | toggle that part per its motion, 350 ms | inspector: open/close each part | `part(id, name, open)`, `parts(id)` |
| Desk chair | `kind = 'part'` (swivel) | swivel 40 degrees and back | same | `part(id, 'chair', open)` |
| Window | panes and frame, `kind = 'window'` | slide inner pane open / closed | inspector: open | `window(id, open)` |
| Light switch | plate, `kind = 'switch'` | room light on / off | inspector on the light | `light(id, on)` |
| Ceiling light fixture | fixture meshes, `kind = 'switch'` with the light id | same as its switch | select light, intensity, colour | `light(id, on)` |
| Floor / table lamp | lamp meshes, `kind = 'lamp'` | light on / off, shade glows | inspector toggle | `toggle(id)` |
| TV | `kind = 'tv'` | screen glow on / off | inspector toggle | `toggle(id)` |
| Ceiling fan | `kind = 'fan'` | start / stop spinning | inspector toggle | `toggle(id)` |
| Any floor furniture | body meshes, `kind = 'furniture'` | G grab, I info | select, gizmo, fit test | `walk.grab`, `select`, `transform` |
| Primitive | `kind = 'furniture'` | G grab, I info | material picker | `material(id, key)` |

One dispatcher in `src/modes/interactions.js` handles all kinds. Walk mode and the debug API both call it, so tests exercise the same code as a user.

## Walk mode
Entering Walk dims the canvas with a card: "Click to walk. WASD to move, mouse to look, E to interact, G to carry, I for info, Esc to stop." Clicking locks the pointer. Esc unlocks and shows the card again. A "Reset position" button returns to `layout.spawn`.

HUD:
- Crosshair: 6 px ring, white with a 1 px dark outline.
- Prompt under the crosshair when a target is within 2.2 m: `E  Open door` / `E  Close fridge door` / `E  Open drawer` / `E  Light on` / `E  Fan on` / `E  Open window` / `G  Pick up sofa`, with the label in --ink-2 underneath ("Master bedroom door", "Fridge (double door)").
- Top left: current room (point in polygon; "Outside" if none) and sun time.
- Bottom right: optional minimap (M).
- Toasts for state changes.

Target highlight: the targeted object's material clones get emissive `--accent` at 0.25 while targeted (restore exactly on leave, including lamps that are already glowing).

## Doors and parts
- House doors: 450 ms ease-in-out. While animating they are in no collider; when they stop, the leaf goes into the door octree in its pose.
- If closing a house door would hit the player (capsule within 0.6 m of the hinge on the swing side), refuse with "Step back to close the door".
- Furniture parts: 350 ms. Open furniture doors (fridge, wardrobe) also join the door octree when they stop, so you bump into an open fridge door.
- Part and door states persist in the layout (`furniture[].state.parts`, door open flags are not saved: doors start closed).

## Carrying furniture (G, Walk mode)
- G on a floor item within 2.2 m picks it up: it floats 1.4 m in front of the player at its own floor height, follows the camera yaw, and turns translucent (opacity 0.85).
- R rotates 90 degrees about y; T toggles upright (tilt about its own width axis, `settlePiece` keeps the centre).
- The carried item runs the fit test at 15 Hz: green emissive when clear, red when blocked, with "Blocked by wall W10" under the crosshair.
- G again drops it if clear (one undo step, saved to the layout). If red, it refuses with a toast naming the blocker.
- Esc while carrying cancels and returns the item.
- Ceiling items, rugs and doors cannot be carried.

## Info card (I)
A small card next to the crosshair: label, type, size W x H x D, parts list, and "Model: Kenney Furniture Kit (CC0)". For primitives: "Primitive: sphere, material marble". Disappears after 4 s or on the next I.

## Design mode editing
- Rail: Select, Add furniture, Add light, Fit test (toggle, F), Views.
- Click to select (outline plus gizmo). Esc or empty click deselects.
- Gizmo keys: T translate, R rotate, S scale, Q local/world, G snapping (0.05 m, 15 degrees, on by default). Translate in the floor plane unless Alt is held. Items with moving parts scale uniformly only.
- Ctrl+D duplicates (0.3 m offset), Delete removes. Every completed drag is one undo step (commit on TransformControls mouseUp).
- Add furniture: catalog grid grouped by category (Living, Dining, Bedroom, Kitchen, Bathroom, Lighting, Decor, Primitives) with label and size. New items spawn on the floor under the screen centre (clamped inside the house) and are selected.
- Add light: click a floor point; a ceiling light appears there. Inspector: on/off, intensity 0 to 60, colour presets Warm #ffd6a0, Neutral #fff1dc, Cool #f4f8ff.

## Furniture inspector
1. Label, type, size; source credit.
2. Position x, y, elev; rotation rx, ry, rz; scale. Live while dragging.
3. Matrix panel (matrix-panel-notes.md).
4. Parts: one toggle per part (Open / Close). Lamps, TV, fan: one On/Off toggle.
5. Primitives: material picker (wood, marble, metal, glass, fabric, terracotta) with swatches.
6. Fit test result when Fit test is on.
7. Buttons: Centre in doorway (nearest door within 2 m), Stand upright, Lay flat, Duplicate, Delete.

## Fit test
- Toggle in the rail (F). While on, the selected item is tested during drags (15 Hz) and on release.
- Red: emissive #b3261e at 0.6 on the item's material clones. Green: #2f7d4f at 0.35. Off: restore.
- Thin red outline on the blocking wall pieces, jambs or leaves.
- Message: "Blocked by door D2 leaf, D2 jamb" or "Fits, 2 cm to spare" ("Fits" when clearance is 10 cm or more).
- Centre in doorway: yaw the item so its longest horizontal side crosses the wall (ry = wall angle + 90), move its centre to `clearGap(wall, opening).center`, keep its tilt, settle on the floor.
