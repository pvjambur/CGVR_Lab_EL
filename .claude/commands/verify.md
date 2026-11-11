---
description: Quick check after a task: tests, build, one browser look
argument-hint: [optional URL query, default ?layout=sample&debug=1&view=iso]
---
Verify the app. Be brief.

1. `npm test`: report pass/fail counts.
2. `npm run build`: report pass/fail and the largest chunk.
3. Make sure the dev server runs on http://localhost:5173 (start `npm run dev` in the background only if it is not running).
4. With the chrome-devtools MCP open `http://localhost:5173/$ARGUMENTS` (default `?layout=sample&debug=1&view=iso`). Wait for `window.__app?.ready === true`.
5. List console errors and warnings (ignore only the favicon 404 and "GPU stall due to ReadPixels").
6. Evaluate `JSON.stringify(window.__app.stats())`: report draw calls, triangles, fps.
7. One screenshot; say in one line whether it matches the expected view.

End with `VERIFY: GREEN` or `VERIFY: RED (<reason>)`. Never commit.
