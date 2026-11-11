# PlanWalk UI upgrade (Phase 1.5): shadcn-quality interface

Hand this file to Claude Code after Phase 1 is committed. It upgrades the interface before Phase 2 builds the Walk and Design panels, so those are built on the new system instead of being restyled later.

## The decision, stated up front

shadcn/ui itself is React-only: it is a set of React components built on Tailwind plus Radix or Base UI primitives. Adding React to PlanWalk would mean rewriting every UI module and re-wiring the imperative Three.js viewport into a React lifecycle. That is a multi-hour rewrite with real risk to a working build.

Basecoat is the official-style answer to exactly this problem: a framework-agnostic implementation of the shadcn/ui design system in Tailwind CSS v4 plus small vanilla JavaScript, MIT licensed, with no React and no Radix. It is compatible with shadcn/ui themes, so the look, the tokens and the component anatomy are the real thing.

So: we adopt shadcn's design system through Basecoat. Two dev dependencies, no framework, no rewrite, and the existing file map stays exactly as it is.

Verified on this project's pinned stack before writing this: `@tailwindcss/vite` 4.3.5 declares Vite `^5.2 || ^6 || ^7 || ^8`, and Tailwind 4.3.5 + basecoat-css 1.1.0 + Vite 8.3.8 built and rendered the PlanWalk shell correctly.

## What this changes in the docs

`docs/phase-0-setup/manifests/ui-tokens.md` is replaced by the version shipped with this file. Every later prompt in Phases 2 and 3 already reads that path, so they pick up the new system automatically.

Two existing lines contradict this change. Run this once, from the project root, before starting (it patches the docs so Claude Code is not working against its own rules):

```bash
node -e "const fs=require('fs');const t='docs/phase-0-setup/manifests/tech-stack.md';let s=fs.readFileSync(t,'utf8');s=s.replace('React, Vue, TypeScript, Tailwind, any UI kit,','React, Vue, TypeScript, any React or Vue UI kit,');s=s.replace('npm i -D vite@~8.3.8','npm i -D tailwindcss@~4.3.5 @tailwindcss/vite@~4.3.5 basecoat-css@~1.1.0 lucide-static@~1.72.0 vite@~8.3.8');fs.writeFileSync(t,s);const c='CLAUDE.md';let m=fs.readFileSync(c,'utf8');m=m.replace('## Gates','## Interface\nAll UI is built with the Basecoat component system (shadcn/ui design system, no React). Markup contracts, tokens and layout: docs/phase-0-setup/manifests/ui-tokens.md. Never install shadcn/ui, React or Radix. Never hand-roll a button, input, dialog, tooltip or toast that Basecoat already provides.\n\n## Gates');fs.writeFileSync(c,m);console.log('docs patched')"
```

## Where exactly to run this

In Claude Code, in the project root, with Phase 1 committed and pushed. Three prompts, in order, `/clear` between each.

| Prompt | What it does | Model | Time |
|---|---|---|---|
| UI-1 | Install the stack, theme tokens, convert shell, rail, inspector, status bar, sun panel | Opus 5.5, plan first | about 75 min |
| UI-2 | Command palette, tooltips with shortcuts, toasts, empty and loading states, first-run tour, mode transitions, highlight-interactables | Opus 5.5 | about 60 min |
| UI-3 | Dark mode, accessibility, reduced motion, regression and smoke additions | Sonnet 5.5 | about 30 min |

If the demo is close, UI-1 alone gets most of the visual win and leaves the app fully working. UI-2 is what makes it feel discoverable and interactive. UI-3 is polish and safety.

Sequencing advice: Phase 2 (walking and interaction) and Phase 3 (AR) are worth more marks than chrome. If both are still outstanding and time is short, run UI-1 now so Phase 2 inherits the system, then do Phases 2 and 3, then UI-2 and UI-3 with whatever time is left.

---

## Prompt UI-1: install Basecoat and convert the shell

Model: Opus 5.5 (`/model opus`). Plan first: yes (Shift+Tab).

```text
Task UI-1: adopt the Basecoat component system (shadcn/ui design system, no React) and convert the existing shell. Read only:
@docs/phase-0-setup/manifests/ui-tokens.md
@docs/phase-1-foundation/manifests/file-map.md (rows for src/ui/*, src/modes/design-mode.js, src/main.js)

The ban on Tailwind in tech-stack.md is lifted for this task only in the form described in ui-tokens.md: Tailwind v4 plus basecoat-css. React, Vue, Radix and the shadcn CLI stay banned.

1. Install exactly: npm i -D tailwindcss@~4.3.5 @tailwindcss/vite@~4.3.5 basecoat-css@~1.1.0 lucide-static@~1.72.0
2. Add the Tailwind plugin to vite.config.js (import tailwindcss from '@tailwindcss/vite'; plugins: [tailwindcss()]). Change nothing else in that file.
3. Rewrite src/styles.css as the CSS entry in ui-tokens.md: the Tailwind and Basecoat imports, the PlanWalk light and dark token blocks, the @theme inline fonts, and the small PlanWalk-specific classes (pw-glass, pw-num, pw-fit-ok, pw-fit-bad). Delete the old hand-written tokens and component CSS that Basecoat now provides. Keep any rule that styles the 3D canvas or the plan canvas.
4. Import the Basecoat JS modules listed in ui-tokens.md once in src/main.js.
5. Convert src/ui/shell.js, inspector.js and sun-panel.js, and the Design mode rail, to the markup contracts in ui-tokens.md. Use the exact API: class="btn" with data-variant and data-size, class="input" for inputs, switches and range sliders, .card with header/section/footer, .tabs wrapping a [role=tablist], .badge, .kbd, data-tooltip for tooltips. Keep every data-mode-tab, data-* hook and DOM id that the debug API and smoke tests rely on.
6. Follow the layout spec in ui-tokens.md: 48 px top bar, 56 px rail, 300 px inspector, 28 px status bar, and the floating pw-glass panels over the viewport (view switcher top left, daylight bottom left, result callout top right, search hint bottom right).
7. Icons: copy only the lucide-static SVG files you use into src/ui/icons/ and inline them; do not add a runtime icon dependency.

Checks:
1. npm run build passes. npm test still passes (47+).
2. npm run smoke:p1 prints SMOKE: GREEN (all existing checks must still pass; the UI changed but the hooks did not).
3. With the chrome-devtools MCP open /?layout=sample&debug=1&view=iso : screenshot at 1280x800. Compare against the look described in ui-tokens.md: real tabs, segmented view switcher, cards in the inspector, a working range slider, switch toggles, kbd chips in the status bar. No console errors.
4. Keyboard: Tab through the top bar and rail; every control shows a visible focus ring.
Report in 8 lines, then HANDOVER.
```

---

## Prompt UI-2: make it discoverable and interactive

Model: Opus 5.5 (`/model opus`). Plan first: no.

```text
Task UI-2: interaction polish. Read only:
@docs/phase-0-setup/manifests/ui-tokens.md (Interaction patterns section)
@docs/phase-2-walk-interact/manifests/controls.md (the key tables; the palette and hints must match them exactly)

Build, using Basecoat components only:
1. Command palette (Ctrl+K or Cmd+K, Basecoat command inside a native <dialog class="dialog"> opened with showModal()): fuzzy search over commands (switch tab, camera presets, sun times, toggle fit test, add any catalog item, open About, reset to sample). Each row shows its keyboard shortcut as a kbd chip. Arrow keys and Enter work; Esc closes.
2. Tooltips on every icon-only control via data-tooltip, each ending with its shortcut, for example "Fit test  F".
3. Toasts through the Basecoat toaster for every state change that is not visible on screen (light on, part opened, item duplicated, layout saved, fit result). Auto-dismiss 2.5 s, max 3 stacked.
4. Empty and loading states: Basecoat .empty for "No layout yet" in the Plan tab and "Nothing selected" in the inspector, each with one primary action; .skeleton cards in the inspector while models load.
5. First-run tour: a small dismissible popover sequence (4 steps: tabs, rail, inspector, Ctrl+K), shown once and remembered in localStorage under planwalk:tour:v1, re-openable from Help in the rail.
6. Mode transitions: a 180 ms cross-fade of the rail and inspector when the tab changes, and a 400 ms camera ease when a view preset is applied. Respect prefers-reduced-motion.
7. Press H in Design or Walk to pulse every interactive object in the scene for 1.5 s (emissive flash on doors, switches, lamps, parts) and show a toast "12 interactive objects". This is the discovery feature; keep the pulse cheap, no octree rebuild.
8. A one-line keyboard hint bar in the status bar that changes per mode, for example in Walk: "WASD move · E interact · G carry · I info · M map".

Hooks for tests: data-command-palette on the dialog, data-tour-step on the tour popover, data-toast on each toast.

Checks: npm run build; npm run smoke:p1 GREEN; open the app, press Ctrl+K and screenshot the palette; press H in Design and screenshot the pulse; console clean.
Report in 8 lines, then HANDOVER.
```

---

## Prompt UI-3: dark mode, accessibility, regression

Model: Sonnet 5.5 (`/model sonnet`). Plan first: no.

```text
Task UI-3: finish the interface work. Read only:
@docs/phase-0-setup/manifests/ui-tokens.md (Dark mode, Accessibility sections)

1. Dark mode: toggle in the top bar (sun and moon lucide icons), class="dark" on <html>, default from prefers-color-scheme, remembered in localStorage planwalk:theme. The 3D scene keeps its own daylight logic and does not change with the UI theme; only the chrome does.
2. Accessibility: every icon-only control has aria-label; the palette dialog traps focus and returns it on close; tab order follows the visual order; focus-visible rings everywhere; prefers-reduced-motion disables transitions and the fan spin.
3. You have my approval to add exactly three checks to tests/smoke/checks.mjs, phase 1, and nothing else:
   ui-shell-renders: /?layout=sample&debug=1 , expect one [data-mode-tab="design"] with aria-selected true, at least 3 .card in the inspector, a .toaster present, and a non-blank screenshot.
   ui-command-palette: press Control+k, expect [data-command-palette] visible, type "kitchen", expect at least one result row, Escape closes it.
   ui-dark-mode: toggle dark, expect document.documentElement.classList contains dark and the computed background colour changes; toggle back.
4. Run npm test, npm run build, npm run smoke:p1 and npm run smoke:p2 if Phase 2 exists. All must be GREEN.
5. Save three screenshots into evidence/ui/: light shell, dark shell, command palette open.
Report in 8 lines, then HANDOVER.
```

---

## What you do between prompts

1. When Claude Code prints HANDOVER, run its suggested commit, then `git push`.
2. Look at the screenshot it reports. If something feels off (spacing, colour, a control that reads as decorative), say exactly what you see in one line and let it fix that one thing before moving on.
3. After UI-1, take 30 seconds in your own Chrome: tab through the interface and press Ctrl+K later. If the focus ring is invisible anywhere, that is a bug worth naming.

## What this will not do

It will not change the 3D rendering, the models, the collision maths or the AR pipeline. It touches `src/ui/*`, `src/styles.css`, `src/modes/*` presentation code, `index.html`, `ar.html` and `vite.config.js` only. If a prompt starts changing `src/three/*` or `src/core/*`, stop it.
