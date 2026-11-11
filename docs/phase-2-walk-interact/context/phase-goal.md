# Phase 2 goal: walk in and touch everything

By the end of this phase:
1. Walk tab: first-person walkthrough. Click to lock the pointer, WASD or arrows, Shift faster, mouse look. Walls, door frames, closed doors, open furniture doors and furniture stop you. Start outside the main door.
2. Everything is interactable with E (or left click) while walking: house doors, every moving part in the catalog (fridge, wardrobe, TV unit and cabinet doors, oven door, washer door, toilet lid, drawers, chair swivel), windows (slide), switches (room lights), lamps, TV, ceiling fans. The crosshair highlights the target and a prompt says what E will do.
3. G picks up a floor item, R rotates it, T stands it upright, G drops it; dropping is refused with a red glow and a reason if it would collide. I shows an info card (name, size, model source, credit).
4. Design tab editing: select any item, gizmo move/rotate/scale, live 4x4 matrix panel with worked point, Apply matrix and Animate; add, duplicate, delete; add ceiling lights; add primitives (cube, sphere, cylinder) and switch their materials (lab experiment 1).
5. Fit test: green when clear, red with blockers when not; "Centre in doorway" and "Stand upright" make the sofa demo reliable (flat blocked at D2, upright fits with about 2 cm).
6. Optional minimap (M).

## Quality bar
- Walking is smooth: no jitter against walls, no slipping through corners, no hitch when a door opens.
- 60 fps while walking on a laptop.
- Every interaction is reachable from the debug API, and `npm run smoke:p2` prints `SMOKE: GREEN`.
