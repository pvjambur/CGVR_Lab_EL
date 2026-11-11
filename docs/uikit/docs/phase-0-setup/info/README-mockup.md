# UI reference mockup

`ui-reference-mockup.html` plus `ui-reference-mockup.css` is a working, verified example of every Basecoat contract PlanWalk uses: top bar with tabs, icon rail with tooltips, floating glass panels over a fake viewport, inspector cards, range slider, switches, badges, kbd chips, toaster. `ui-reference-mockup.png` is what it renders as.

It was built and screenshotted against basecoat-css 1.1.0, Tailwind 4.3.5 and Vite 8.3.8. Use it as the markup reference when converting `src/ui/*`. It is a reference, not a file to ship: do not copy it into the app, and do not add it to vite's build inputs.
