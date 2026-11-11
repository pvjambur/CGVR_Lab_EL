# Phase 1 goal: a real, furnished house from data, and a way to draw one

By the end of this phase:
1. The furniture models have been fetched from the Kenney Furniture Kit and rebuilt by the pipeline (or the verified bundle is used if kenney.nl is unreachable), and the asset tests pass.
2. The app shell exists: top bar with Plan, Design, Walk, AR tabs, tool rail, inspector, status bar, About dialog with credits.
3. The sample layout loads and validates. Bad layouts show readable errors.
4. Design tab: the 3D house renders from the layout: walls with door gaps and lintels, windows with frames and glass, procedural wood and tile floors, ceilings, real door models (closed), switches, ceiling light fixtures with room lights, and all 37 furniture models in place. Sun follows the clock with correct shadows. OrbitControls and presets work.
5. Plan tab: a 2D editor over the plan image: calibrate, draw walls, doors, windows, openings, rooms; select, edit, delete, undo. Edits rebuild the 3D house.
6. `window.__app` has the Phase 1 functions in debug-api.md.

Not in this phase: walking, E interactions, part animations in use, furniture editing, fit test, primitives, AR.

## Quality bar
- Design view of the sample matches `info/reference-renders/ref-iso-day.png`; interior presets match `ref-living-night.png`, `ref-master-evening.png`, `ref-kitchen-day.png`.
- No console errors or warnings, no failed requests.
- Under 900 draw calls per frame including the shadow pass (about 520 expected).
- `npm run smoke:p1` prints `SMOKE: GREEN`.
