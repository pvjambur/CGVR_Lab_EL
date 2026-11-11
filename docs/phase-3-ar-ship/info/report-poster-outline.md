# Report and poster outline

## Report (8 to 12 pages)
1. Title, team, guide, course (CGVR Lab Part B, open-ended).
2. Problem statement: brochure plans hide space, light and fit. Who suffers and why it matters.
3. Existing tools (Planner 5D, Houzz, Homestyler) and the gap: viewers, not checkers.
4. Objectives mapped to Part B experiments 1 to 3 and the VR case study.
5. System architecture: data flow diagram (layout, then builder, then scene, then modes; AR link to phone).
6. Modules: plan editor, asset pipeline (Kenney models to real-size, hinge-correct GLBs), house builder (wall splitting, floors, door models fitted to openings), materials and lighting, walk mode (capsule and octree), interaction dispatcher (doors, parts, switches, lamps, fans, windows, carrying), design mode and the matrix panel, primitives and PBR materials, fit test (OBB and SAT), AR pipeline (glTF, model-viewer, WebXR).
7. Algorithms with figures: wall splitting at openings, the door hinge and swing side, the capsule push-out, OBB separating-axis test, sun position.
8. Results: screenshots (iso day, living night, master evening, fit test red and green, AR on phone photo), performance table (draw calls, fps, GLB size, load time on phone).
9. Testing: unit tests (geometry, door model, 28 model checks, sample layout, schema, codec, fit, furniture), the end-of-phase smoke tests in real Chrome, and two bugs found by testing (the OBB centre, and shearing hinged parts).
10. Limitations and future work.
11. References (Three.js docs, model-viewer docs, WebXR spec, the OBB/SAT paper by Gottschalk et al., suncalc).

## Poster (A2 portrait, 3 columns)
- Header: PlanWalk, one-line pitch, team, RVCE logo.
- Left: Problem (3 lines), plan image to 3D house hero visual.
- Middle: How it works (architecture diagram), the matrix panel close-up with the T x R x S formula, the fit-test red/green pair.
- Right: Walkthrough and AR photos, results table, QR code to the live app.
- Footer: tech stack icons as plain text (Three.js, WebXR, glTF, model-viewer, Vite), future work.

Screenshots and numbers come from `evidence/` (Prompt 3.7). Credit: "Furniture and door models: Kenney Furniture Kit (CC0), www.kenney.nl".
