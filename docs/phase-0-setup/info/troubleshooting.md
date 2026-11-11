# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `npm i` fails with ERESOLVE mentioning three and model-viewer | three newer than 0.183 | `npm i three@~0.183.2` |
| Black or very dark textures | texture colour space not set | `texture.colorSpace = THREE.SRGBColorSpace` for colour maps |
| Console warning "PCFSoftShadowMap has been deprecated" | old shadow type | use `THREE.PCFShadowMap` |
| Gizmo not visible, or error adding TransformControls | r183 API | `scene.add(controls.getHelper())` |
| Sun on the wrong side of the house | suncalc 2.x units | use `sunDirection()` from `src/core/geometry.js` unchanged |
| Flickering stripes where walls meet | coplanar faces with different textures | walls use the plain wall material (no texture), end caps 2 mm short (already in geometry.js) |
| Ceiling blown out white | light too close to ceiling or too strong | light source at `h` 2.55, intensities from render-settings.md |
| Frame hitch when a door opens | full Octree rebuild | rebuild only the door Octree, after the animation ends |
| Pointer lock does nothing in the automated Chrome | pointer lock needs a real click | verify with `__app.walk.move()` instead; test by hand in your own Chrome |
| WebGL context lost in the MCP browser | too many tabs or reloads | close extra pages via the MCP, reload once |
| Phone shows "AR not supported" | phone lacks ARCore or the page is http | install Google Play Services for AR; use the https Vercel URL |
| Phone AR button opens Scene Viewer which fails to load the model | Scene Viewer cannot read blob URLs | `ar-modes="webxr scene-viewer quick-look"` keeps WebXR first; for Scene Viewer use the `?demo=1` hosted GLB |
| iPhone Quick Look shows nothing or untextured | non-standard materials or double-sided | MeshStandardMaterial only, `side: FrontSide` |
| QR code will not scan | QR drawn too small | render at least 360 px wide, error correction L, high contrast |
| Stale app after deploy on phone | service worker cache | pull to refresh twice, or open in a private tab; `autoUpdate` fixes it on next load |
| Chrome DevTools MCP cannot launch Chrome | Chrome missing or blocked | install Chrome stable; on Windows run the terminal normally, not as admin |
| `npm run smoke:pN` says it could not start Google Chrome | Chrome missing or in an unusual path | install Chrome stable, or set `CHROME_PATH` to the chrome executable |
| Smoke check fails with `HTTP 404 /models/...` | a model file missing from public/models | rerun Prompt 1.1, or copy `docs/phase-1-foundation/manifests/models/*` to `public/models/` |
| Smoke check fails on a console warning | a real warning in the app (deprecated API, missing texture) | fix the cause; do not edit the smoke checks |
| `fetch-kenney.mjs` exits with code 2 | kenney.nl blocked or the page changed | download the zip in your browser and pass its path, or keep the bundled models |
| `compare-catalogs.mjs` prints MISMATCH after a fresh fetch | Kenney published a different kit version | keep the bundled models from docs (they are verified) |
| Furniture looks flat and ignores the sun | unprocessed Kenney files used directly | only load models from public/models (processed by build-models.mjs) |
| A fridge or wardrobe door shears or stretches when it opens | a non-uniform scale on the item | items with moving parts only scale uniformly (the build already bakes real-world size) |
| Claude Code tries to commit | it should not | permissions deny it; remind it of 05_working_agreement.md and commit yourself |
| Vitest runs files inside docs/ and fails on imports | missing include filter | `test.include: ['tests/**/*.test.js']` in vite.config.js |

