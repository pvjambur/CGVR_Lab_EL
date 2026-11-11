---
description: Run the end-of-phase smoke test and explain any failure
argument-hint: <phase number 0-3> [--build]
---
Run `node tests/smoke/run-smoke.mjs --phase $1 $2` (it starts its own server on port 5174; it does not need the dev server).

Then report:
1. The PASS/FAIL table as printed (check name, time, detail).
2. For each FAIL: open `smoke-results/phase-$1/<check>-FAILED.png` with the Read tool, say what is visible, and name the most likely cause in the code (file and function). Do not edit `tests/smoke/*` to make a check pass.
3. Finish with the exact final line: `SMOKE: GREEN` or `SMOKE: RED (<names>)`.
