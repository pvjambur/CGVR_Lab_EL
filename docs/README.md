# PlanWalk docs pack

PlanWalk turns a 2D floor plan into a furnished house you can walk through with WASD and interact with completely: doors, fridge, wardrobe, oven, drawers, toilet lid, windows, switches, lamps, TV and ceiling fans. You can carry furniture around, test whether it fits through doors, follow the sun through the day, and drop the house on a table in AR from your phone. It is the CGVR Lab Part B open-ended project.

This folder is the complete build spec for Claude Code. Put it at the project root as `docs/`.

## Start here
1. You: `phase-0-setup/SETUP_GUIDE.md` (tools, GitHub, plugins, preflight).
2. Claude Code: `phase-0-setup/context/00_START_HERE.md` (orientation, read in Prompt 0.1).

## Who does what
| | You | Claude Code |
|---|---|---|
| Write code, run tests, check in Chrome | | yes |
| git commit, push, any git write | yes | never (blocked in settings) |
| Deploy | yes, by pushing (Vercel builds from GitHub) | never |
| Phone AR test, demo, video | yes | |
| End-of-phase smoke test | review | runs and fixes |

Every prompt ends with a HANDOVER block: checks run, files changed, and the exact commit command for you.

## How the pack is organised
Each phase folder has:
| Part | Purpose |
|---|---|
| `context/` | Why and how it should feel; how it fits the whole app |
| `manifests/` | Hard requirements: versions, numbers, schemas, file lists, assets. Follow exactly. |
| `info/` | Verified reference code (with passing tests) and notes on tricky parts |
| `prompt_library.md` | The prompts you paste, one at a time, with the model to use |
| `SMOKE_TEST.md` | The gate at the end of the phase: automated smoke test plus a short manual checklist |

## Phases
| Phase | Outcome | Main model | Gate |
|---|---|---|---|
| 0 setup | Orientation, scaffold, verified references, models, smoke harness | Sonnet 5.5 | `npm run smoke:p0` |
| 1 foundation | Real models fetched from Kenney, furnished 3D house from data, sun, plan editor | Opus 5.5 / Sonnet 5.5 | `npm run smoke:p1` |
| 2 walk and interact | WASD walk with collisions, E on everything, carrying furniture, matrix panel, primitives, fit test | Opus 5.5 | `npm run smoke:p2` |
| 3 AR and ship | Save/share, phone AR via QR, PWA, deploy by push, demo mode, evidence | Sonnet 5.5 / Opus 5.5 | `npm run smoke:p3` and `smoke:prod` |

## What was verified before writing this pack (by actually running it)
1. Pinned stack installs together on Node 22 (three 0.183.2, because model-viewer 4.4 needs it), builds the two-page app on Vite 8, runs tests on Vitest 5, and drives Chrome through Playwright 1.65 without downloading a browser.
2. Real models: the Kenney Furniture Kit (CC0) was fetched, all 28 needed models rebuilt to real metres with hinge-correct moving parts, and rendered closed and open in Chrome (`phase-1-foundation/info/reference-renders/ref-models-parts-open.png`). Rebuilding is byte-identical. Total 351 KB.
3. Two traps found and fixed: three's `OBB.applyMatrix4` does not rotate an offset box centre (a tilted sofa was tested in the wrong place), and non-uniformly scaled models shear their doors when they rotate (the pipeline bakes each part's transform into its vertices).
4. The real door model fits every opening exactly and swings into the right room. With real jambs and leaves, the sofa clears the 1.2 m main door by 4.5 cm, is blocked by the 1.0 m bedroom door when flat, and clears it by 2.2 cm stood upright and centred in the gap.
5. The furnished sample (37 items) starts collision-free against walls, jambs, door swings and each other.
6. Walking with the capsule and octrees: a wall stops the player at 4.358, the closed main door at 9.307, and the open door lets the player in. The smoke tests use these numbers.
7. Lighting values were tuned on real renders (day, night, evening sun, kitchen).
8. `suncalc` 2.x returns degrees with azimuth from north; `PCFSoftShadowMap` is deprecated; `TransformControls` needs `getHelper()`. All written into the rules.
9. The furnished layout compresses to a 1330-character link: a version-26 QR that scans off a laptop screen at 420 px.
10. 47 reference tests pass; the smoke runner passes in both dev and production-build modes; the preflight script reports every missing tool with its fix.
