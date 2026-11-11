# UI system: Basecoat (shadcn/ui design system, no React)

All PlanWalk interface work uses this system. Markup contracts here are verified against basecoat-css 1.1.0 with Tailwind 4.3.5 and Vite 8.3.8; the class and attribute names are read from the library's own CSS, not from a tutorial. Do not hand-roll a control that Basecoat already provides.

Look and feel: an architect's drafting table. Warm paper chrome, charcoal ink, one terracotta accent, generous whitespace, tabular numbers. The 3D viewport is the hero; the chrome floats over it and never competes with it.

## Stack addition (only these)

```bash
npm i -D tailwindcss@~4.3.5 @tailwindcss/vite@~4.3.5 basecoat-css@~1.1.0 lucide-static@~1.72.0
```

Tailwind and Basecoat are MIT, lucide is ISC. Still banned: React, Vue, Radix, Base UI, the shadcn CLI, any component library that needs a framework runtime, and CDN script tags.

`vite.config.js`: add the plugin and change nothing else.
```js
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({ plugins: [tailwindcss()], /* existing build and test config unchanged */ });
```

## CSS entry (src/styles.css)

```css
@import "tailwindcss";
@import "basecoat-css/vega";

:root {
  --radius: 0.5rem;
  --background: oklch(0.971 0.006 84);
  --foreground: oklch(0.248 0.012 265);
  --card: oklch(0.988 0.004 84);
  --card-foreground: var(--foreground);
  --popover: oklch(0.994 0.003 84);
  --popover-foreground: var(--foreground);
  --primary: oklch(0.556 0.146 38);
  --primary-foreground: oklch(0.99 0.004 84);
  --secondary: oklch(0.932 0.008 84);
  --secondary-foreground: var(--foreground);
  --muted: oklch(0.936 0.007 84);
  --muted-foreground: oklch(0.503 0.012 265);
  --accent: oklch(0.928 0.014 60);
  --accent-foreground: var(--foreground);
  --destructive: oklch(0.504 0.192 26);
  --destructive-foreground: oklch(0.99 0.004 84);
  --border: oklch(0.878 0.008 84);
  --input: oklch(0.878 0.008 84);
  --ring: oklch(0.556 0.146 38);
  --sidebar: oklch(0.956 0.006 84);
  --sidebar-foreground: var(--foreground);
  --sidebar-accent: oklch(0.912 0.012 60);
  --sidebar-accent-foreground: var(--foreground);
  --sidebar-border: var(--border);
  --sidebar-ring: var(--ring);
  --chart-1: oklch(0.556 0.146 38);
  --chart-2: oklch(0.55 0.08 230);
  --chart-3: oklch(0.6 0.1 150);
  --chart-4: oklch(0.72 0.12 85);
  --chart-5: oklch(0.52 0.1 300);
  --ok: oklch(0.55 0.12 150);
  --bad: oklch(0.504 0.192 26);
}
.dark {
  --background: oklch(0.198 0.008 265);
  --foreground: oklch(0.945 0.005 84);
  --card: oklch(0.242 0.009 265);
  --card-foreground: var(--foreground);
  --popover: oklch(0.262 0.009 265);
  --popover-foreground: var(--foreground);
  --primary: oklch(0.672 0.142 42);
  --primary-foreground: oklch(0.18 0.01 265);
  --secondary: oklch(0.292 0.01 265);
  --secondary-foreground: var(--foreground);
  --muted: oklch(0.292 0.01 265);
  --muted-foreground: oklch(0.702 0.01 265);
  --accent: oklch(0.322 0.016 50);
  --accent-foreground: var(--foreground);
  --border: oklch(0.322 0.01 265);
  --input: oklch(0.342 0.01 265);
  --ring: oklch(0.672 0.142 42);
  --sidebar: oklch(0.222 0.009 265);
  --sidebar-accent: oklch(0.312 0.014 50);
}

@theme inline {
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}

.pw-glass {
  background: color-mix(in oklab, var(--card) 86%, transparent);
  backdrop-filter: blur(10px) saturate(1.1);
  border: 1px solid color-mix(in oklab, var(--border) 80%, transparent);
}
.pw-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.pw-fit-ok { color: var(--ok); }
.pw-fit-bad { color: var(--bad); }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
```

No other hand-written component CSS. If a control needs a tweak, use Tailwind utilities in the markup, not a new class.

## Basecoat JavaScript (import once in src/main.js)

```js
import 'basecoat-css/tabs';
import 'basecoat-css/toast';
import 'basecoat-css/command';
import 'basecoat-css/popover';
import 'basecoat-css/dropdown-menu';
import 'basecoat-css/select';
```
Verified subpaths (package exports): `tabs`, `toast`, `command`, `combobox`, `popover`, `dropdown-menu`, `select`, `drawer`, `sidebar`, `accordion`, `range`, `chart`, and `all` for everything at once. There is no `dialog` module: dialogs are the native `<dialog>` element styled by the `dialog` class, opened with `showModal()`. Import only what is used.

## Component contracts (verified against the library CSS)

Buttons: base class `btn`, variant and size as data attributes. Omitting `data-variant` gives the default solid button.
```html
<button class="btn" data-variant="primary" data-size="sm">Share in AR</button>
<button class="btn" data-variant="outline" data-size="sm">Save</button>
<button class="btn" data-variant="ghost" data-size="xs">Top</button>
<button class="btn" data-variant="destructive" data-size="sm">Delete</button>
<button class="btn" data-variant="outline" data-size="icon" data-tooltip="Fit test  F" aria-label="Fit test"><svg …></svg></button>
```
Variants: `primary`, `secondary`, `outline`, `ghost`, `link`, `destructive`. Sizes: `xs`, `sm`, `default`, `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`.

Inputs, switches, sliders: all use class `input`.
```html
<div class="field"><label class="label" for="px">X</label><input id="px" class="input pw-num" value="3.34"></div>
<label class="flex items-center justify-between"><span>Ceiling fan</span>
  <input type="checkbox" role="switch" class="input" checked></label>
<input type="range" min="360" max="1200" value="600" class="input w-full" aria-label="Time of day">
```

Tabs: a `.tabs` wrapper containing a `[role="tablist"]` child. The tablist must not be the `.tabs` element itself.
```html
<div class="tabs">
  <nav role="tablist" aria-orientation="horizontal">
    <button type="button" role="tab" aria-selected="true" data-mode-tab="design">Design</button>
  </nav>
</div>
```

Card: `.card` with `header` (h2 and optional p), `section`, optional `footer`.
```html
<div class="card">
  <header><h2>Sofa (3 seat)</h2><p class="pw-num">2.10 × 0.82 × 0.95 m</p></header>
  <section>…</section>
  <footer class="flex gap-2">…</footer>
</div>
```

Other classes, used as the library defines them: `badge` (with `data-variant="secondary|outline|destructive"`), `kbd`, `alert`, `dialog`, `dropdown-menu`, `popover`, `select`, `command`, `table`, `skeleton`, `empty`, `progress`, `accordion`, `sidebar`, `scrollbar-thin`.

Tooltips are attribute-driven, no JS: `data-tooltip="Add furniture  2"` plus `data-side="right|top|bottom|left"`.

Toasts need a container: `<div class="toaster" data-align="center">` holding `.toast` elements with `role="status"`.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ top bar  h-12  bg-sidebar  border-b                          │  wordmark · tabs · layout name · Save · Share in AR
├────┬────────────────────────────────────────┬────────────────┤
│rail│            viewport (canvas)           │   inspector    │
│w-14│   floating pw-glass panels over it     │   w-[300px]    │
├────┴────────────────────────────────────────┴────────────────┤
│ status bar  h-7  text-[11px]  text-muted-foreground          │  counts · time · draw calls · fps · keyboard hints
└──────────────────────────────────────────────────────────────┘
```
Base text size 13px, labels 11px, numbers in `pw-num`.

Floating panels over the viewport, all `pw-glass rounded-lg shadow-sm`:
- top left: view preset segmented row (`btn` `data-size="xs"`, active one `data-variant="primary"`, others `ghost`),
- bottom left: daylight card with the range slider and a `pw-num` readout,
- top right: result callout (fit test, validation), icon plus one line plus one action button,
- bottom right: search hint pill with `kbd` chips.

Phone (under 700 px): the rail and inspector become a Basecoat drawer; the top bar keeps only the tabs.

## Interaction patterns

| Pattern | Component | Rule |
|---|---|---|
| Command palette | `command` inside `dialog` | Ctrl+K or Cmd+K. Every row shows its shortcut as a `kbd`. |
| Tooltips | `data-tooltip` | On every icon-only control, text ends with the shortcut. |
| State feedback | `toaster` + `toast` | Only for changes not visible on screen. 2.5 s, max 3 stacked. |
| Nothing selected | `empty` | One line plus one primary action, never a blank panel. |
| Loading models | `skeleton` | Card-shaped skeletons, never a spinner over the canvas. |
| Destructive action | `dialog` | Confirm before delete-all or reset to sample. |
| Discovery | H key | Pulse every interactive object for 1.5 s and toast the count. |
| Keyboard hints | status bar | One line per mode, matching controls.md exactly. |

Motion: 150 ms for hover and focus, 180 ms for panel changes, 400 ms for camera eases, 450 ms doors, 350 ms parts. Ease-out for entries, ease-in-out for camera. Nothing animates longer than 600 ms except the deliberate matrix Animate (1.2 s).

## Dark mode
`class="dark"` on `<html>`, default from `prefers-color-scheme`, remembered under `planwalk:theme`. The chrome changes; the 3D scene keeps its own daylight state, so a dark interface at 10:00 still shows a sunlit house.

## Accessibility
Every icon-only control has `aria-label`. Focus-visible rings come from `--ring` and are never removed. The palette and dialogs trap focus and restore it on close. Tab order follows visual order. `prefers-reduced-motion` disables transitions, the ceiling-fan spin and the camera eases. Body text and labels keep at least 4.5:1 contrast against their background in both themes; `muted-foreground` is for secondary text only, never for the only copy that carries meaning.

## Rules
1. Never install shadcn/ui, React, Vue or Radix. Basecoat is the shadcn design system for this stack.
2. Never write a bespoke button, input, dialog, tooltip, toast or tab.
3. Keep every `data-mode-tab`, `data-*` test hook and DOM id that the debug API and smoke tests use; the look changes, the contract does not.
4. Utilities go in the markup. No new CSS classes except the four `pw-` ones above.
5. The viewport is never covered by more than the floating panels listed here.
