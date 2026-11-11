# Phase 0 smoke test (gate before Phase 1)

## Automated (Claude Code runs these in Prompt 0.2; you can rerun any time)
```bash
node docs/phase-0-setup/manifests/preflight.mjs     # PREFLIGHT: GREEN
npm test                                            # all reference tests pass (47 at the end of Phase 0)
npm run build                                       # builds index.html and ar.html
npm run smoke:p0                                    # SMOKE: GREEN
```
`smoke:p0` starts its own dev server on port 5174, opens the app in your Chrome (headless), and checks:
| Check | Passes when |
|---|---|
| p0-boot-renders | the page has a canvas, `__app.ready` becomes true, the screenshot is not blank, no console errors or failed requests |
| p0-debug-api | `__app.stats()` returns draw-call numbers |

Results and screenshots: `smoke-results/phase-0/`.

## Manual (2 minutes, you)
1. `npm run dev`, open http://localhost:5173 . You see the sample house's walls with door and window gaps, and furniture models in the rooms.
2. Open DevTools Console: no red errors.
3. `git status` shows only the files from the HANDOVER list; you commit and push them.

Phase 0 is done when all of the above pass.
