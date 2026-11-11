# AR configuration (use exactly)

## ar.html structure

```html
<model-viewer id="mv"
  ar ar-modes="webxr scene-viewer quick-look"
  ar-placement="floor" ar-scale="auto"
  camera-controls touch-action="pan-y"
  environment-image="neutral" exposure="1" shadow-intensity="1" shadow-softness="0.8"
  interaction-prompt="auto" alt="PlanWalk house model">
  <button slot="ar-button" id="arBtn">View in your space</button>
</model-viewer>
```

Page layout on the phone (portrait):
- Top: wordmark "PlanWalk" and the layout name.
- Middle: model-viewer, 65 vh, orbitable preview.
- Segmented control: "Tabletop 1:50" (default) and "Life size".
- Primary button (the slotted ar-button): "View in your space".
- Help text: "Point at a table and move the phone slowly until the house appears. Drag to move it, pinch to resize, twist to rotate." For Life size: "Stand in an open space. The front door appears in front of you."
- Status line driven by model-viewer's `ar-status` event: "Starting AR", "Looking for a surface", "Placed", "AR is not available on this device. You can still rotate the model above."
- Errors (bad link, validation failure) in a red card with the attribute `data-error` and "Open the demo model instead" linking to `?demo=1`.

## Export pipeline (src/ar/export.js, also used by the laptop "Download GLB")

1. Decode the layout (from `#L=`) or load the sample for `?demo=1` when no hosted GLB exists yet.
2. `buildHouse` and `buildFurniture` with the same modules as the app (no renderer: pass `null` and skip anisotropy).
3. Open every house door (`setDoorOpen(door, 1)`); furniture parts stay closed. This reads better as a dollhouse.
4. Remove from the export group: ceilings, ground, ceiling-mounted items (fans, light fixtures), all PointLights, switch plates, helpers. Keep walls (with dark tops), floors, windows, door models, floor furniture and primitives.
5. Centre: translate so the bounding-box centre is at x = 0, z = 0 and the floor at y = 0. Then rotate so the main door faces +z (toward the viewer in model-viewer's default camera): use `spawn` to find the side.
6. Scale: tabletop export multiplies the root scale by 0.02 (1:50). Life size is scale 1.
7. `new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true, maxTextureSize: 1024 })` -> ArrayBuffer -> `new Blob([buf], { type: 'model/gltf-binary' })` -> object URL -> `mv.src`.
8. Life size: set `ar-scale="fixed"`. Tabletop: `ar-scale="auto"`.
9. Revoke the previous object URL when switching.

Do not set `ios-src`: model-viewer 4.4 generates the USDZ for Quick Look from the loaded scene (its bundle includes the USDZ exporter). This needs MeshStandardMaterial and single-sided materials everywhere, which the material rules already guarantee.

## Platform matrix

| Device | Path | Notes |
|---|---|---|
| Android Chrome, ARCore device | WebXR (first in ar-modes) | Works with blob URLs. This is the demo path. |
| Android without WebXR | Scene Viewer | Scene Viewer is a separate app and cannot read blob URLs. Use `?demo=1` (hosted GLB). The page detects a blob src and, if `mv.canActivateAR` is false or the session fails, offers the demo link. |
| iPhone Safari | Quick Look (auto USDZ) | Test once if you can borrow an iPhone. |
| Laptop | no AR | The laptop AR tab only shows the QR panel and a 3D preview. |

## Hosted fallback model

`public/demo/house-mini.glb` and `public/demo/house-full.glb`: exported once from the sample (furnished, doors open) with the laptop "Download GLB" buttons and committed. `ar.html?demo=1` uses these https URLs, so Scene Viewer works too.

## Requirements
- HTTPS (the Vercel deploy). Camera permission prompt on first use.
- GLB under 5 MB. The furniture models are tiny (351 KB together); most of the size is the floor textures at 1024 px.
