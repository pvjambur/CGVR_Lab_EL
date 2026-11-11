# User journeys

Each journey is a sequence the app must support end to end. The demo uses all of them. Behaviour details live in the phase context files; this is the map.

## J1. Open the app
1. User opens the app (laptop Chrome). It loads the last saved layout, or the sample 2BHK the first time.
2. Design tab shows the furnished house from a 3/4 aerial view, ceilings hidden from above, sun at 10:00.
3. Status bar: rooms, walls, items, sun time. With `?debug=1`, fps and draw calls.

## J2. Draw or trace a plan (Plan tab)
1. User uploads a floor plan image (or uses the sample image).
2. Calibrate: click two points on a known dimension, type the real length (for example 10 m).
3. Draw walls (chained clicks), place doors, windows and doorless openings on walls, close room polygons and name them.
4. Edit: drag wall endpoints, slide openings along walls, change door width, hinge side and which room it swings into. Undo and redo.
5. "Load sample layout" replaces the drawing with the full traced sample for the demo.
6. Switching to Design rebuilds the 3D house from the same data.

## J3. Look around the 3D house (Design tab)
1. Orbit, pan, zoom. View presets: Iso, Top, Front, and one per room.
2. Sun slider 06:00 to 20:00: shadows and light through windows move; at night the sky goes dark.
3. Everything visible is a real model: beds, sofa, wardrobe, fridge, stove, sink, toilets, fans, lamps, TV, doors.

## J4. Walk through it (Walk tab)
1. Click to start. WASD or arrow keys move, mouse looks, Shift is faster, Esc releases the mouse.
2. Start outside the main door. Walls, closed doors and furniture stop you.
3. Look at things and press E:
   - house doors open and close with a swing,
   - fridge, wardrobe, kitchen cabinet, sink cabinet, TV unit doors swing open,
   - oven door drops open, toilet lid lifts, washing machine door opens, drawers slide out,
   - light switches turn room lights on and off; lamps, TV and ceiling fans toggle,
   - windows slide open and closed,
   - desk chair swivels.
4. Press G on a piece of furniture to pick it up. It moves with you; R rotates it 90 degrees, T stands it upright, G puts it down. If it would hit a wall or something else it glows red and refuses to drop, and says why.
5. Press I to see what you are looking at: name, size, where the model comes from.
6. Optional minimap in the corner (M).

## J5. Furnish and check (Design tab)
1. Add furniture from a catalog grid grouped by room (Living, Dining, Bedroom, Kitchen, Bathroom, Lighting, Decor, Primitives).
2. Click to select. A gizmo moves, rotates and scales it; snapping is on by default.
3. The inspector shows the live 4x4 transformation matrix, T, R, S, a worked point transform, an "Apply matrix" form and "Animate".
4. Primitives (cube, sphere, cylinder) can be added and given materials (wood, marble, metal, glass, fabric, terracotta). This is the lab's experiment 1.
5. Fit test on: the selected piece glows green when clear and red when it hits a wall, a door, a jamb or other furniture, with the reason. "Centre in doorway" lines it up with the nearest door's clear gap. "Stand upright" tilts it onto its back.
6. Add ceiling lights; set intensity and colour temperature.

## J6. See it on the phone in AR (AR tab and phone)
1. The AR tab shows a QR code that encodes the whole furnished layout in the link.
2. On the phone, the link opens a page with a 3D preview and "View in your space".
3. Tabletop mode puts a 1:50 dollhouse on a table. Life size puts the house around you.

## J7. Save, share, reset
1. Every change autosaves in the browser.
2. Save menu: download JSON, open JSON, download GLB (tabletop or life size), reset to sample.

## J8. Demo mode
`?demo=1` shows a small step card; N and P move between the 8 demo steps and set up each one (tab, camera, time, items) so the presenter never fumbles.
