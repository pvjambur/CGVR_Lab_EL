# Phase 0 prompt library

Before these prompts: finish `SETUP_GUIDE.md` steps 1 to 7 (`PREFLIGHT: GREEN`, first commit pushed). Start Claude Code in the project root.

---

## Prompt 0.1: orientation (read only, no code)

Model: Sonnet 5.5. Plan first: no. About 5 minutes.

```text
Task 0.1: orientation. Do not create or change any files in this task.
Read, in order:
@docs/phase-0-setup/context/00_START_HERE.md
@docs/phase-0-setup/context/01_product_brief.md
@docs/phase-0-setup/context/02_user_journeys.md
@docs/phase-0-setup/context/03_architecture.md
@docs/phase-0-setup/context/04_glossary.md
@docs/phase-0-setup/context/05_working_agreement.md
@docs/phase-0-setup/context/06_assets_and_models.md
@docs/phase-0-setup/manifests/tech-stack.md
@docs/phase-0-setup/manifests/conventions.md

Then reply with:
1. PlanWalk in 5 lines, in your own words.
2. The 3 lab experiments and where each shows up in the app.
3. The coordinate convention (plan to world, north, furniture origin and front, Euler order).
4. What you must never do (git, deploy, docs, reference files, dependencies).
5. Where furniture models come from and what makes their doors and drawers movable.
6. Any contradiction or unclear point you found (or "none").
Maximum 25 lines. No HANDOVER needed for this task.
```

You: read the answer. If anything is wrong, correct it in one line before continuing.

---

## Prompt 0.2: scaffold, verified references, models, smoke harness

Model: Sonnet 5.5. Plan first: no. About 15 minutes.

```text
Task 0.2: scaffold PlanWalk and prove the toolchain. Read only:
@docs/phase-0-setup/manifests/tech-stack.md
@docs/phase-0-setup/manifests/conventions.md (Final source tree and .gitignore)
@docs/phase-0-setup/SMOKE_TEST.md

1. package.json (name planwalk, private, type module, scripts exactly as tech-stack.md). Run both install commands from tech-stack.md exactly. Confirm three resolved to 0.183.x and playwright to 1.65.x. Do not run npx playwright install.
2. vite.config.js per tech-stack.md (two inputs, es2022, chunkSizeWarningLimit 1500, basic-ssl only in mode https, vitest node environment with include ['tests/**/*.test.js']). No PWA plugin yet. .gitignore per conventions.md.
3. Copy verbatim (never edit these later):
   docs/phase-1-foundation/info/reference-geometry.js        -> src/core/geometry.js
   docs/phase-1-foundation/info/reference-door-model.js      -> src/core/door-model.js
   docs/phase-1-foundation/info/reference-geometry-tests.js  -> tests/geometry.test.js
   docs/phase-1-foundation/info/reference-door-model-tests.js -> tests/door-model.test.js
   docs/phase-1-foundation/info/reference-assets-tests.js    -> tests/assets.test.js
   docs/phase-1-foundation/info/reference-sample-layout-tests.js -> tests/sample-layout.test.js
   docs/phase-1-foundation/info/reference-validate-basics.js -> tests/helpers/validate-basics.js
   docs/phase-1-foundation/manifests/sample/*                -> public/samples/
   docs/phase-1-foundation/manifests/models/*                -> public/models/   (bundled models; Prompt 1.1 refetches them from Kenney)
   docs/phase-1-foundation/manifests/asset-tools/*           -> tools/assets/
   docs/phase-0-setup/manifests/smoke/*                      -> tests/smoke/
4. Minimal index.html with canvas#viewport and src/main.js: load public/samples/2bhk.json, render the walls (wallPieces + pieceToBox + boxWithWorldUVs, plain MeshStandardMaterial 0xe6dfd3, PCFShadowMap), the floor polygons, and every furniture item as its GLB from public/models (GLTFLoader, clone, position (x, elev, y), rotation order YXZ). Hemisphere light 1.6 plus a directional light. Camera at (-4, 13, 17) looking at (5, 0, 4.5). After the first frame with all models: window.__app = { ready: true, stats: () => ({ calls, triangles }) } from renderer.info.render. Minimal ar.html that says "AR page".
5. npm test: 47 tests must pass. npm run build must pass.
6. npm run smoke:p0 must print SMOKE: GREEN. If Chrome cannot start, tell me exactly what the runner printed.
7. Chrome DevTools MCP: start npm run dev in the background, open http://localhost:5173/ , confirm a clean console, one screenshot: walls with gaps and furniture models in the rooms.
8. context7: resolve the three.js library id and run one query ("TransformControls getHelper"). If context7 is not connected, say so and continue.

Report in 8 lines max (versions, test count, build, smoke result, screenshot verdict, context7), then the HANDOVER block.
```

Done when: 47 tests pass, build passes, `SMOKE: GREEN`, and you have committed and pushed. Then do the manual part of `SMOKE_TEST.md`. Next: `docs/phase-1-foundation/prompt_library.md`.
