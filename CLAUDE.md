# CLAUDE.md: PlanWalk

## What this project is
PlanWalk is a browser app (laptop Chrome plus a phone page for AR) that turns a 2D floor plan into a furnished 3D house. You can walk through it with WASD, open doors, fridges, wardrobes, drawers and lids with E, switch lights and fans, carry furniture around, test whether furniture fits through doors, follow the sun through the day, and place the house on a table in AR from a phone. It is an RVCE CGVR lab project demonstrated live to examiners, so correctness, smoothness and a clean console matter more than extra features.

Furniture and doors are real 3D models (Kenney Furniture Kit, CC0) prepared by a verified pipeline into `public/models/` with `catalog.json`. Walls, floors, ceilings, windows and the lab's primitive objects are generated in code.

## Before your first task in a session
If you have not read them in this session, read `docs/phase-0-setup/context/00_START_HERE.md` and the files it lists. Each prompt also names the exact docs to read for that task. Read those and nothing else.

## Hard rules
1. Git and deployment belong to the user. Never run git commit, push, reset, checkout, restore, stash, rebase, merge, tag or clean, and never run vercel or any deploy command. Read-only git (status, diff, log) is fine. End every task with the HANDOVER block from `docs/phase-0-setup/context/05_working_agreement.md`.
2. Stack is pinned (`docs/phase-0-setup/manifests/tech-stack.md`): Vanilla JS modules, Vite 8, three `~0.183.2` (model-viewer 4.4 needs it), suncalc 2.x, lz-string, qrcode, Vitest, Playwright for smoke tests. No React, TypeScript, CSS frameworks, physics engines, backends or CDN scripts. Never `npm update`.
3. Never edit `docs/`. Never edit files copied from `docs/**/info/reference-*` (`src/core/geometry.js`, `src/core/door-model.js` and their tests). If one looks wrong, stop and report with a failing test.
4. Units are metres. Plan (x, y) maps to world (x, height, y). North is -z when `northDeg` is 0. Furniture origin is the bottom centre of its footprint, front faces +z, `rotation.order = 'YXZ'`.
5. Use the OBB helpers in `src/core/geometry.js`. Never call `OBB.applyMatrix4` on a box with an offset centre yourself (three does not rotate the centre).
6. Every visible material is single-sided MeshStandardMaterial (or Physical). Needed for the iPhone AR export.
7. Shadows: `PCFShadowMap` only (PCFSoft is deprecated in r183). Only the sun casts shadows.
8. `TransformControls`: add `controls.getHelper()` to the scene, never the controls.
9. suncalc 2.x: `import { getPosition } from 'suncalc'`; returns degrees, azimuth clockwise from north.
10. Toggle lights by `intensity`, never by `visible` or add/remove. Toggle glow by swapping emissive on the item's own material clone.
11. Clone models with `template.clone(true)` and clone materials per item. Dispose per-item geometries and materials on rebuild; never dispose cached templates.
12. All renderer, light and material numbers come from `docs/phase-1-foundation/manifests/render-settings.md`.

## Working loop for every task
1. Read the listed docs. Use context7 for library APIs of the pinned versions when unsure.
2. Implement in small modules (under about 250 lines) in the places the file map names.
3. `npm test` and `npm run build` must pass.
4. Visual check with the chrome-devtools MCP: start `npm run dev` once in the background (port 5173) and reuse it. Open the URL in the prompt, read the console, drive the app with `window.__app`, take at most 3 screenshots. Fix any console error or wrong-looking render before reporting.
5. Report in at most 8 lines, then the HANDOVER block. No code dumps.

## Interface
All UI uses the Basecoat component system: the shadcn/ui design system for vanilla JS and Tailwind v4, no React. The authoritative spec is `docs/uikit/docs/phase-0-setup/manifests/ui-tokens.md`; it supersedes `docs/phase-0-setup/manifests/ui-tokens.md`. Tailwind v4 and basecoat-css are allowed in this project (despite the general ban on CSS frameworks). React, Vue, Radix, Base UI and the shadcn CLI remain banned. Never hand-roll a button, input, dialog, tooltip, toast or tab that Basecoat already provides.

## Gates
- End of each phase: `npm run smoke:pN` must print `SMOKE: GREEN`, plus the manual checklist in that phase's `SMOKE_TEST.md`.
- If a smoke check fails, fix the cause, not the check. Changing `tests/smoke/*` needs the user's approval.

## Style
Plain, specific UI copy ("Open door", "Fits, 2 cm to spare", "Blocked by wall W10"). No emoji, no exclamation marks. Comments explain why, not what.
