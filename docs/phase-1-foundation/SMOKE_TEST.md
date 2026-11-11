# Phase 1 smoke test (gate before Phase 2)

## Automated (Prompt 1.6 runs it; you can rerun any time)
```bash
npm test            # reference tests + schema tests
npm run build
npm run smoke:p1    # runs Phase 0 and Phase 1 checks; must print SMOKE: GREEN
```
| Check | Passes when |
|---|---|
| p0-boot-renders, p0-debug-api | still pass (regression) |
| p1-sample-valid | `validate()` ok; 19 walls, 14 openings, 6 rooms, 6 lights, 37 furniture |
| p1-models-loaded | every model type the sample needs loaded, none failed |
| p1-camera-views | iso, top, front, living, master, kitchen presets all render non-blank |
| p1-doors-and-budget | 5 doors, all closed; draw calls under 900 |
| p1-sun-day-night | 07:00 is day with the sun in the east; 20:00 is night |
| p1-plan-editor | Plan tab reports 19 walls, 14 openings, 6 rooms; canvas not blank |

Screenshots go to `smoke-results/phase-1/`. Look at the view screenshots once: they should look like `info/reference-renders/`.

## Manual (5 minutes, you)
1. `npm run dev`, open http://localhost:5173 . Orbit around: real beds, sofa, kitchen run, toilets, fans, doors with handles. Nothing floating, sunk into the floor, or poking through walls.
2. Sun slider from 06:00 to 20:00: the shadow swings from west to east; the sky darkens; at 20:00 the rooms are lit by their lights.
3. Plan tab: calibrate on the 10 m line of the sample image (about 80 px per m), draw two walls, place a door, undo three times, redo three times. Then "Load sample layout".
4. Switch back to Design: the house matches the plan.
5. Console clean. Commit and push.
