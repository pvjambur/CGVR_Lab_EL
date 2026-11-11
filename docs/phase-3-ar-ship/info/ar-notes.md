# AR notes and gotchas

1. model-viewer 4.4 imports `three` as a peer and Vite resolves it to the app's three 0.183.x, so the AR page and the app share one copy of Three in the build (verified: the build produced a shared `three.core` chunk).
2. Import model-viewer only in `src/ar/ar-main.js` (and lazily in the laptop AR tab if a preview is shown) to keep the main app bundle small. The AR chunk is about 780 kB minified, which is expected.
3. Use the `ar-status` event to drive the status line: values include `not-presenting`, `session-started`, `object-placed`, `failed`.
4. `mv.canActivateAR` tells you whether any AR mode is available after load. Show the "not available" message when false.
5. Blob URLs work for WebXR and Quick Look (model-viewer builds the USDZ itself) but not for Scene Viewer, which is a separate Android app that downloads the model by URL. That is why WebXR comes first in `ar-modes` and why `?demo=1` uses hosted files.
6. USDZ rules: MeshStandardMaterial or Physical only, single-sided, no negative scales. The exporter warns in the console otherwise. Treat any such warning as a bug.
7. Keep textures at 1024 px max in the export (the option is set) so the GLB stays small and loads fast on 4G.
8. Transparent glass exports as alpha blend. If it renders opaque in Quick Look, it is acceptable for the demo.
9. Life size mode: walls are 3 m tall, so stand back. It is a "wow" moment rather than a precise tool; keep it to 20 seconds in the demo.
10. Test on the phone as soon as Prompt 3.3 is done: open the deployed or LAN URL, scan the QR, place the house. Fix issues while there is time.
