# Phase 2 smoke test (gate before Phase 3)

## Automated (Prompt 2.6 runs it)
```bash
npm test
npm run build
npm run smoke:p2      # Phase 0, 1 and 2 checks; must print SMOKE: GREEN
```
| Check | Passes when |
|---|---|
| all p0 and p1 checks | still pass (regression) |
| p2-walk-wall-blocks | walking north at x 4.2 stops between y 4.28 and 4.47 (verified 4.358) |
| p2-walk-through-door | closed main door stops you (y over 9.2; verified 9.307); open, you get in (y under 8.2) |
| p2-switch-with-E | standing in the master bedroom at (2.7, 3.0) facing south, pitch -23, the crosshair is on the L1 switch and E toggles L1 |
| p2-moving-parts | fridge doorLeft, wardrobe doorRight, oven door, desk drawer and toilet cover all open |
| p2-toggles | floor lamp, table lamp, TV and ceiling fan each toggle on and off |
| p2-fit-test-story | sofa centred in the D2 doorway: flat is blocked by D2, upright fits with over 1 cm |
| p2-matrix-panel | after rot [0, 90, 0] the matrix is a 90 degree Y rotation with the right translation column |
| p2-primitives-materials | cube marble, sphere glass, cylinder metal |
| p2-grab-in-walk | grabbing the armchair works and dropping returns a result |

## Manual (10 minutes, you, in your own Chrome)
1. Walk tab, click to start. Walk in through the main door: press E to open it first.
2. Open the bedroom door, switch on the light, open the wardrobe, open a bedside drawer, turn the fan on and off.
3. Kitchen: open the fridge (both doors), drop the oven door, open the sink cabinet. Bathroom: lift the toilet lid. Slide a window open.
4. Press G on the armchair, R to turn it, walk it into a wall: it glows red and refuses to drop. Drop it in open space.
5. Design tab: select the sofa, drag it, watch the matrix panel. Apply a matrix by hand, then Animate.
6. Add a sphere from Primitives, switch it to glass, then metal.
7. Fit test on: add a sofa, press C near the master bedroom door: red. U: green, about 2 cm to spare.
8. If movement feels slow or the mouse is too fast, tell Claude Code the exact change before Phase 3. Then commit and push.
