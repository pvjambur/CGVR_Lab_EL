# Start here (for Claude Code)

You are building PlanWalk, a browser app that turns a 2D floor plan into a 3D house you can walk through, furnish with real furniture models, interact with, check for fit and daylight, and place on a table in AR from a phone. It is a student project for a Computer Graphics and Virtual Reality lab at RVCE, Bengaluru, demonstrated live to examiners.

Read this file fully before doing anything else. Then read the files below in order. Do not write code during orientation.

## Reading order (orientation, Prompt 0.1)

1. `01_product_brief.md`: what we are building, for whom, and what the demo must show.
2. `02_user_journeys.md`: exactly what the user does, screen by screen. This is the behaviour you are implementing.
3. `03_architecture.md`: how the code is organised and how data flows.
4. `04_glossary.md`: domain words (lintel, sill, 2BHK, OBB, octree...). Use these names in code.
5. `05_working_agreement.md`: what you may and may not do. Git is the user's job, not yours.
6. `06_assets_and_models.md`: where the 3D furniture and doors come from and how they are prepared.
7. `../manifests/tech-stack.md` and `../manifests/conventions.md`: fixed versions, coordinates, file tree.

## How the docs are organised

```
docs/
  README.md                     overview for the human
  phase-0-setup/                orientation, global rules and manifests used by every phase
  phase-1-foundation/           data model, real furniture models, 3D house, plan editor
  phase-2-walk-interact/        walking, interacting with everything, editing, fit test
  phase-3-ar-ship/              AR on the phone, saving, PWA, deployment, demo mode
Each phase folder:
  context/          why and how it should feel (read for understanding)
  manifests/        hard requirements: versions, numbers, schemas, file lists, assets (follow exactly)
  info/             verified reference code and notes (reuse; do not reinvent)
  prompt_library.md the tasks, one prompt at a time, pasted by the user
  SMOKE_TEST.md     the gate at the end of the phase
```

## Which source wins when two disagree

1. The current prompt from the user.
2. `manifests/` of the current phase, then `phase-0-setup/manifests/`.
3. Verified reference code in `info/` (it has passing tests; keep its behaviour).
4. `context/` documents.
5. Your own judgement.

If a real contradiction remains, stop and ask the user one short question. Do not guess on anything that changes data formats, coordinates, file names or public functions.

## What "done" means for any task

- `npm test` passes.
- `npm run build` passes.
- The prompt's own checks pass (using the chrome-devtools MCP and `window.__app`).
- No console errors or warnings on the pages you touched.
- You stop and hand over to the user with a suggested commit message. You never commit or push.

At the end of each phase there is also a smoke test (`npm run smoke:pN`) and a short manual checklist in that phase's `SMOKE_TEST.md`.
