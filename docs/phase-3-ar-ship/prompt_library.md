# Phase 3 prompt library: AR, save, ship, demo

Run in order. `/clear` before each. Every prompt ends with HANDOVER; you commit and push. Pushing deploys (Vercel is connected to GitHub); Claude Code never deploys.

---

## Prompt 3.1: persistence and the share codec

Model: Sonnet 5.5. Plan first: no. About 25 minutes.

```text
Task 3.1: save, load and the share codec. Read only:
@docs/phase-3-ar-ship/manifests/share-codec.md
@docs/phase-3-ar-ship/manifests/file-map.md (rows: codec.js, persist.js, save-menu.js, tests/codec.test.js)

Build src/share/codec.js (typeIndex from catalog order then primitives, flag for scale and material), src/share/persist.js (autosave key planwalk:layout:v1, 800 ms debounce; drop plan images over 2.5 MB from autosave with a toast), src/ui/save-menu.js (Download JSON, Open JSON, Reset to sample) and tests/codec.test.js with the three tests in share-codec.md. Boot loads the saved layout when ?layout is absent. Add __app.shareUrl().

Checks: npm test green. Browser: move F6 0.2 m in x with transform, wait 1.2 s, reload / : still moved; load('sample') restores. __app.shareUrl().length under 1500.
Report in 6 lines, then HANDOVER.
```

---

## Prompt 3.2: GLB export and the phone AR page

Model: Opus 5.5. Plan first: yes. About 45 minutes.

```text
Task 3.2: the AR export and ar.html. Read only:
@docs/phase-3-ar-ship/manifests/ar-config.md
@docs/phase-3-ar-ship/info/ar-notes.md
@docs/phase-3-ar-ship/manifests/file-map.md (rows: export.js, ar-main.js, ar.html)
@docs/phase-1-foundation/info/model-loading-notes.md (Loading section: the phone uses the same assets.js)
@docs/phase-0-setup/manifests/ui-tokens.md (tokens only)

Build src/ar/export.js (pipeline steps 1 to 9 exactly; uses house-builder.js, furniture.js and assets.js unchanged), src/ar/ar-main.js and ar.html (layout, Tabletop 1:50 / Life size, slotted AR button, ar-status line, [data-error] card with the demo link). Add "Download GLB (tabletop)" and "Download GLB (life size)" to the Save menu and __app.exportGLB(scale).

Checks (desktop cannot enter AR; check the page and the model):
1. exportGLB(0.02) and exportGLB(1) under 5 MB; no GLTFExporter or USDZ warnings in the console.
2. Open the share URL in a new page: model-viewer loads the furnished house, centred, main door toward the camera, house doors open, no ceilings, fans or fixtures. Screenshot.
3. Viewport 390 x 844: layout fits, buttons reachable. Screenshot.
4. /ar.html#L=garbage shows the [data-error] card.
Report in 8 lines, then HANDOVER.
```

---

## Prompt 3.3: AR tab with QR, then your first phone test

Model: Sonnet 5.5. Plan first: no. About 20 minutes plus your phone test.

```text
Task 3.3: the laptop AR tab. Read only:
@docs/phase-3-ar-ship/manifests/file-map.md (row: ar-mode.js)
@docs/phase-3-ar-ship/manifests/share-codec.md (Encode section and the 2000 character rule)
@docs/phase-3-ar-ship/manifests/pwa-and-deploy.md (LAN fallback)

Build src/modes/ar-mode.js: a 420 px QR (qrcode toCanvas, error correction L, margin 2, #23262b on white), the URL with Copy, link length, a localhost warning ("Your phone cannot open localhost. Push to deploy, or run npm run dev:https and open this tab via the laptop's LAN IP."), a warning plus demo link above 2000 characters, Download GLB buttons, and a small model-viewer preview (lazy import).

Checks: screenshots of the AR tab on localhost (warning visible) and via npm run dev:https on the LAN IP (no warning). Confirm the QR encodes exactly __app.shareUrl().
Then STOP and tell me the LAN IP and: "Phone test: open https://<LAN-IP>:5173 on the laptop, AR tab, scan with the phone, accept the certificate warning, tap View in your space."
Report in 6 lines, then HANDOVER.
```

You: do the phone test. If WebXR refuses on the self-signed LAN origin, that is expected on some phones; it works after the deploy in 3.4.

---

## Prompt 3.4: PWA and hosted demo models (you deploy by pushing)

Model: Sonnet 5.5. Plan first: no. About 25 minutes.

```text
Task 3.4: installable app and hosted fallback models. Read only:
@docs/phase-3-ar-ship/manifests/pwa-and-deploy.md
@docs/phase-3-ar-ship/manifests/ar-config.md (Hosted fallback model section)

1. Copy docs/phase-3-ar-ship/manifests/icons/* to public/icons/, add the head tags, configure vite-plugin-pwa exactly.
2. Generate public/demo/house-mini.glb and house-full.glb from the sample (house doors open) by running the export in the browser and saving the bytes to those paths. ar.html?demo=1 loads them by URL.
3. npm run build, then npm run smoke:p3 (it serves the production build itself). Fix app code until SMOKE: GREEN.
4. Do not deploy. In the HANDOVER, tell me to push, then to send you the Vercel production URL.
Report in 6 lines, then HANDOVER.
```

You: commit, push, wait for Vercel, send the URL. Then scan the production QR with your phone and place the house: this is the real AR test.

---

## Prompt 3.5: verify production

Model: Sonnet 5.5. Plan first: no. About 10 minutes.

```text
Task 3.5: check the live site. The production URL is <paste URL>.
Run: npm run smoke:prod -- <URL>
For any FAIL, read the FAILED screenshot and explain the cause; fix app code if it is a code issue (then I push again and you rerun). Confirm the AR tab QR on production encodes a URL starting with the production origin.
Report the table and the SMOKE line, then HANDOVER (if there were fixes).
```

---

## Prompt 3.6: demo mode, performance and polish

Model: Opus 5.5. Plan first: no. About 40 minutes.

```text
Task 3.6: make the demo bulletproof. Read only:
@docs/phase-3-ar-ship/context/demo-script.md
@docs/phase-3-ar-ship/manifests/file-map.md (row: demo-mode.js)
@docs/phase-1-foundation/manifests/render-settings.md (Performance targets)

1. src/ui/demo-mode.js for ?demo=1: a step card (bottom left, 300 px, --paper, data-demo-card) with number, title, one-line hint, Prev/Next (P/N keys). Setup per step: 1 Design iso 10:00; 2 Plan tab with the sample image and an empty layout; 3 load sample, Design iso; 4 Walk at spawn, all doors closed, L1 off; 5 Design, select the sofa F5, matrix panel open, a marble sphere added; 6 doors open, a sofa added and centred in D2 with Fit test on; 7 sun 08:00 animating to 17:00 over 6 s, then 19:30 with lights on; 8 AR tab.
2. Performance: pixel ratio cap 1.5 under 900 px width, shadow map 1024 on phones, no allocations in the render loop (reuse vectors), Design under 900 calls, Walk 60 fps on this machine.
3. Polish with the frontend-design skill inside ui-tokens.md: spacing, focus states, rail tooltips, empty states, HUD readable on bright and dark walls, About dialog with the Kenney credit.
4. Run all 8 demo steps by script; screenshots of steps 4, 6 and 7; zero console errors. npm run smoke:p3 GREEN.
Report in 8 lines, then HANDOVER.
```

---

## Prompt 3.7: final acceptance and evidence for the report

Model: Sonnet 5.5. Plan first: no. About 15 minutes.

```text
Task 3.7: final acceptance. The production URL is <paste URL>. Read only:
@docs/phase-3-ar-ship/context/phase-goal.md
@docs/phase-2-walk-interact/context/phase-goal.md
@docs/phase-1-foundation/context/phase-goal.md

1. npm test, npm run smoke:p3, npm run smoke:prod -- <URL>. All GREEN.
2. Mark every checklist item from the three phase-goal files pass or fail with one line of evidence.
3. Save evidence for the report into evidence/ (not docs/): iso day, living night, master evening, kitchen with fridge and oven open, fit red, fit green, matrix panel, primitives, carrying an item, AR page phone size. Use 1920 x 1080 for the desktop shots.
4. Write evidence/RESULTS.md: test counts, smoke results, draw calls, fps, GLB sizes, share URL length, model count and total size, production URL.
Report the checklist (max 15 lines), then HANDOVER.
```

After 3.7: record the full demo video (with the phone AR part) and follow `info/report-poster-outline.md`.
