# Model and token guide

## Which model for what

| Work | Model | Why |
|---|---|---|
| Scaffolding, configs, wiring UI panels, persistence, deploy, checks | Sonnet 5.5 (`/model sonnet`) | Fast and cheap, very reliable on well-specified tasks |
| House builder, materials, walk collisions, doors, fit test, matrix maths, AR export | Opus 5.5 (`/model opus`) | Better at spatial reasoning and at debugging from screenshots |
| A failing fix after two attempts on Sonnet | switch to Opus | Fresh reasoning usually finds the real cause |

## Keeping tokens low

1. `/clear` before each prompt. Prompts are self-contained and list their files.
2. Prompts reference docs with `@path`. Claude Code reads exactly those, nothing else.
3. `CLAUDE.md` forbids echoing code and caps reports at 8 lines.
4. At most 3 screenshots per task. Screenshots are the most expensive thing in the loop.
5. Use `window.__app` checks (text) before screenshots (images).
6. If Claude Code starts exploring unrelated files, interrupt with Esc and say "stay within the listed files".
7. `/compact` only if a single prompt runs very long; otherwise `/clear` between prompts is better.

## Plan mode

Prompts marked `Plan first: yes` are big. Press Shift+Tab until plan mode is on, paste, read the plan (30 seconds), accept. If the plan lists files that are not in `conventions.md`, reject and say "use the file map".

## Git and gates
- Claude Code never commits or pushes. After each HANDOVER, you run the suggested commit and push.
- At the end of each phase: `/smoke N` inside Claude Code (or `npm run smoke:pN` yourself), then the manual list in that phase's `SMOKE_TEST.md`.
- Smoke screenshots are images; Claude Code reads only the FAILED ones, which keeps tokens low.
