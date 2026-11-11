# Plan editor UX

The Plan tab replaces the 3D viewport with a 2D canvas (same element area). It should feel like a light CAD tool: precise, quick, nothing surprising.

## Canvas

- World units are metres. Keep a view transform `{ scale (px per m), offsetX, offsetY }`. Mouse wheel zooms about the cursor (0.5 to 400 px per m). Middle-drag or Space+drag pans. `F` fits the layout (or the image) to the view.
- Background: the plan image when `layout.plan.image` is set, drawn using `pxPerM` and `originPx` so image pixels line up with metres. Opacity slider in the inspector (default 0.6).
- Grid: 0.5 m minor lines (very light), 1 m major lines (light). Hidden below 20 px per m.
- Drawing style matches `manifests/sample/2bhk-plan.png`: walls as filled dark quads of their true thickness with gaps at openings, door leaf line plus swing arc in brown, windows as three thin blue lines across the gap, plain openings as a thin grey line, rooms tinted by floor type with name and size label in the centre.
- Hover highlight: the wall or room under the cursor gets an accent outline. Selection: accent outline plus endpoint handles.

## Tools (left rail, with keys)

| Tool | Key | Behaviour |
|---|---|---|
| Select | V | Click to select a wall, opening, room. Drag wall endpoints (connected endpoints move together). Drag an opening along its wall. Drag a room vertex. |
| Calibrate | C | Click two points on the image, then type the real distance in metres in the inspector. Sets `plan.pxPerM`. Shows a measured line with its length. |
| Wall | W | Click to start, click to add corners (chained). Esc or right-click ends the chain. Live length label while drawing. Inspector toggle: Exterior 230 mm or Interior 115 mm (default Interior). |
| Door | D | Hover a wall: a ghost door follows the cursor along it. Click places a 1.0 m door (inspector presets: 0.8 bath, 1.0 room, 1.2 main). Minimum 0.7 m. `swingInto` defaults to the room on the cursor's side, `hinge` defaults to `start`. |
| Window | N | Same as door, 1.2 m wide, sill 0.9, height 1.2. |
| Opening | O | Same as door, 1.2 m wide, no leaf. |
| Room | R | Click polygon corners (snapping to wall endpoints), click the first point or double-click to close. Inspector asks name and floor type. |
| Delete | Del or Backspace | Deletes the selection. Deleting a wall deletes its openings. |

Snapping, in priority order: existing wall endpoints within 12 px, then points on existing walls (T-junctions, which split the wall into two walls), then a 0.05 m grid. Holding Shift locks the new segment to horizontal or vertical.

Undo: Ctrl+Z, redo: Ctrl+Shift+Z or Ctrl+Y. Every completed action is one undo step (a whole drag is one step, not every mouse move).

## Inspector in Plan mode

- Nothing selected: layout name, upload plan image, image opacity, calibration status (`80 px per m`), north direction dial (0 to 359 degrees), buttons "Load sample layout" and "New empty layout".
- Wall: length (read-only), thickness (select), delete.
- Door: width, height, hinge start or end, swing into (room select), label.
- Window: width, height, sill.
- Room: name, floor type, area (read-only).

## Plan image upload

File input accepts png and jpg. Downscale to at most 1600 px on the long side and store as a JPEG data URL (quality 0.85) in `layout.plan.image`, so it survives reloads without overflowing localStorage. New images start with `pxPerM = 50` and `originPx = [0, 0]` until calibrated.

## Demo moment

The presenter opens the sample plan image, calibrates on the 10.0 m top dimension line, draws two walls over the image, places a door, then presses "Load sample layout" to load the full traced version. Make all of that work smoothly in under a minute.
