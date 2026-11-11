# UI tokens and app shell layout

Look and feel: an architect's drafting table. Warm paper panels, charcoal ink, one terracotta accent (Bengaluru brick). Calm, precise, no gradients on UI chrome, no glassmorphism, no emoji.

## Tokens (CSS custom properties in `src/styles.css`)

```css
:root {
  --paper: #f6f3ee;      /* panels */
  --paper-2: #ece7df;    /* hover, inputs */
  --ink: #23262b;        /* text, icons */
  --ink-2: #5d6168;      /* secondary text */
  --line: #d6d0c6;       /* borders, dividers */
  --accent: #c25a34;     /* active tab, primary button, selection */
  --accent-ink: #ffffff;
  --ok: #2f7d4f;         /* "Fits" */
  --bad: #b3261e;        /* "Blocked", collision red */
  --night: #12151b;      /* top bar */
  --radius: 6px;
  --gap: 8px;
  --font: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
```

Type: 13 px base, 12 px labels in `--ink-2`, 15 px section titles at weight 600, numbers in `--mono` with tabular figures. No web fonts (offline demo).

## Shell layout (desktop, 1280 px and wider)

```
+--------------------------------------------------------------------------+
| PlanWalk  [ Plan ][ Design ][ Walk ][ AR ]          Sample 2BHK   Save v | top bar 44px, --night
+------+-----------------------------------------------------+-------------+
| tool |                                                     |  Inspector  |
| rail |                 viewport (canvas)                   |   280px     |
| 52px |                                                     |  --paper    |
|      |                                                     |             |
+------+-----------------------------------------------------+-------------+
| status: 6 rooms . 19 walls . 11 items . 10:00 sun         fps 60  calls 140 | 28px
+--------------------------------------------------------------------------+
```

- Tool rail content changes per mode (Plan: Select, Calibrate, Wall, Door, Window, Room, Delete. Design: Select, Add furniture, Add light, Fit test, Views).
- Inspector shows the selected thing's properties, the matrix panel for furniture, the sun panel when nothing is selected.
- Walk mode hides the rail and inspector; the HUD overlays the canvas.
- Phone (under 700 px): top bar collapses to the mode tabs, rail and inspector become a bottom sheet. Plan editing is desktop-only; phones get Design (view and orbit) and AR.

## Components

- Buttons: 32 px high, `--radius`, primary uses `--accent`. Icon buttons in the rail are 40x40 with an inline SVG and a tooltip.
- Inputs: 28 px, `--paper-2` fill, 1 px `--line` border, focus ring 2 px `--accent`.
- Toasts: bottom centre, `--night` background, auto-hide 2.5 s.
- Collision red and fit green also drive 3D emissive colours, so they must match the CSS tokens.
