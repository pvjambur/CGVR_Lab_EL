# Tech stack (pinned and verified on 11 Nov 2026)

## Install commands (run exactly these)

```bash
npm i three@~0.183.2 @google/model-viewer@~4.4.0 suncalc@~2.1.4 lz-string@~1.5.0 qrcode@~1.5.4
npm i -D vite@~8.3.8 vitest@~5.1.0 vite-plugin-pwa@~2.0.0 @vitejs/plugin-basic-ssl@~2.3.0 \
         playwright@~1.65.0 pngjs@~7.0.0 fflate@~0.8.3 \
         @gltf-transform/core@~4.5.1 @gltf-transform/functions@~4.5.1 @gltf-transform/extensions@~4.5.1
```

Node 22 LTS. `package.json` has `"type": "module"`. Playwright uses your installed Google Chrome (`channel: 'chrome'`), so never run `npx playwright install`.

## Scripts (package.json)

```json
{
  "dev": "vite --port 5173 --strictPort --host",
  "dev:https": "vite --port 5173 --strictPort --host --mode https",
  "build": "vite build",
  "preview": "vite preview --port 4173 --strictPort --host",
  "test": "vitest run",
  "smoke:p0": "node tests/smoke/run-smoke.mjs --phase 0",
  "smoke:p1": "node tests/smoke/run-smoke.mjs --phase 1",
  "smoke:p2": "node tests/smoke/run-smoke.mjs --phase 2",
  "smoke:p3": "node tests/smoke/run-smoke.mjs --phase 3 --build",
  "smoke:prod": "node tests/smoke/run-smoke.mjs --phase 3 --url",
  "assets:fetch": "node tools/assets/fetch-kenney.mjs",
  "assets:build": "node tools/assets/build-models.mjs \"assets-src/kenney_furniture-kit/Models/GLTF format\" public/models",
  "preflight": "node docs/phase-0-setup/manifests/preflight.mjs"
}
```

`smoke:prod` takes the URL as the next argument: `npm run smoke:prod -- https://planwalk-xxxx.vercel.app`.

## vite.config.js essentials
- Two HTML entry points: `index.html` (app) and `ar.html` (phone AR page) via `build.rollupOptions.input` (works in Vite 8, verified).
- `build.target: 'es2022'` (top-level await in entry modules), `build.chunkSizeWarningLimit: 1500` (the model-viewer chunk is about 780 kB).
- `@vitejs/plugin-basic-ssl` only when `mode === 'https'`.
- `vite-plugin-pwa` added in Phase 3 only, `registerType: 'autoUpdate'`, `devOptions.enabled: false`.
- `test: { environment: 'node', include: ['tests/**/*.test.js'] }`. Tests run in Node and only from `tests/` (never from `docs/` or `tests/smoke/`).

## Imports that are correct for these versions

```js
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { OBB } from 'three/addons/math/OBB.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPosition } from 'suncalc';          // named export, not default
import LZString from 'lz-string';
import QRCode from 'qrcode';
import '@google/model-viewer';                     // only in src/ar/ar-main.js (and lazily in the AR tab)
```

GLTFLoader also works in Node (no textures in the models), which the asset and door tests rely on.

## Version gotchas (each one was hit during verification)

| Area | Wrong (old examples) | Right for this stack |
|---|---|---|
| three + model-viewer | three@latest (0.187) | three `~0.183.2`, or npm refuses the model-viewer peer |
| Soft shadows | `THREE.PCFSoftShadowMap` | `THREE.PCFShadowMap` (PCFSoft logs a deprecation warning, which fails smoke tests) |
| TransformControls | `scene.add(controls)` | `scene.add(controls.getHelper())` |
| suncalc import / units | default import, radians, azimuth from south | `import { getPosition }`, degrees, azimuth clockwise from north |
| OBB with offset centre | `new OBB().fromBox3(b).applyMatrix4(m)` | `obbFromObject` / `obbFromMesh` from geometry.js |
| Colour space | `outputEncoding`, `texture.encoding` | `outputColorSpace = SRGBColorSpace`, `texture.colorSpace = SRGBColorSpace` |
| Light units | point light intensity around 1 | physically based values with `decay = 2`, from render-settings.md |
| Kenney models | used as loaded | only the processed files in `public/models/` (scaled to metres, unlit removed, parts flattened) |
| Vitest picking up docs | default include | `include: ['tests/**/*.test.js']` |

## Banned
React, Vue, TypeScript, Tailwind, any UI kit, cannon, rapier, ammo, any backend or database SDK, analytics, CDN script tags.
