# Phase 3 file map

| File | Responsibility | Exports (minimum) |
|---|---|---|
| src/share/codec.js | Compact encode/decode per share-codec.md | `encodeLayout(layout) -> string`, `decodeLayout(str) -> layout`, `shareUrl(layout, origin)` |
| src/share/persist.js | localStorage autosave (key `planwalk:layout:v1`, 800 ms debounce), download JSON, open JSON file, reset to sample | `initPersistence()`, `loadSaved()`, `downloadJson()`, `openJsonFile(file)` |
| src/ar/export.js | Scene to GLB per ar-config.md export pipeline | `exportLayoutGLB(layout, { scale, openDoors }) -> Promise<Blob>` |
| src/ar/ar-main.js | Entry for ar.html: decode hash or demo, export, drive model-viewer, scale toggle, status, errors | none |
| ar.html | Phone page per ar-config.md | none |
| src/modes/ar-mode.js | Laptop AR tab: QR (qrcode, 380 px, EC level L), URL with Copy, link length, localhost warning, Download GLB (tabletop and life size), small preview | `enter()`, `exit()` |
| src/ui/demo-mode.js | `?demo=1` step card with Next/Prev (N/P keys) and per-step setup actions | `mountDemoMode()` |
| src/ui/save-menu.js | Top bar Save menu: Download JSON, Open JSON, Download GLB, Reset to sample | `mountSaveMenu()` |
| public/demo/house-mini.glb, house-full.glb | Hosted fallback models | none |
| public/icons/* | From docs icons | none |
| tests/codec.test.js | Per share-codec.md | none |
