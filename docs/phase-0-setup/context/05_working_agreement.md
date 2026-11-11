# Working agreement (Claude Code and the user)

## Git and GitHub: the user only
- You never run `git commit`, `git push`, `git reset`, `git checkout`, `git restore`, `git stash`, `git rebase`, `git merge`, `git tag` or `git clean`. These are denied in `.claude/settings.json` as well.
- You may run read-only git: `git status`, `git diff`, `git log`.
- At the end of every prompt, stop and print a handover block:

```text
HANDOVER
Checks: npm test PASS (N tests) | npm run build PASS | prompt checks PASS
Files changed: <short list>
Suggested commit: git add -A && git commit -m "<prompt id>: <summary>"
Then: git push   (Vercel redeploys automatically from GitHub)
```

- Deployment happens when the user pushes to GitHub (Vercel is connected to the repo). You never run `vercel` or any deploy command.

## Dependencies
- Install only what `manifests/tech-stack.md` lists, with the exact version ranges. Never `npm update`, never bump majors, never add a library to solve a problem without asking.
- If a needed API seems missing, check context7 docs for the pinned version first.

## Scope
- Do the task in the prompt, nothing more. No drive-by refactors of other modules.
- Keep the file tree from `conventions.md`. New files only where the phase file map says.
- Never edit files copied from `docs/*/info/reference-*` (geometry, door model). If they seem wrong, stop and report with a failing test.
- Never edit anything under `docs/`.

## When to stop and ask (one short question)
- Two docs contradict each other on data format, coordinates, names or behaviour.
- A check fails three times after reasonable fixes.
- A step needs something only the user can do (pushing, Vercel, phone test, a file download behind a browser).
- A change would delete or rewrite user data (layouts, models).

## Reporting
- At most 8 lines plus the handover block. No code dumps, no restating the spec.
- Say exactly which checks ran and their results. If something was skipped, say so and why.

## Quality bar for every change
- Tests and build green, no console errors, screenshots look right (compare with `phase-1-foundation/info/reference-renders/`).
- 3D changes are verified visually with the chrome-devtools MCP, not only by reading code.
