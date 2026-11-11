# Render settings (tuned on real renders, use exactly)

These values were tuned by rendering the sample house in Chrome and comparing day, night, lights-on and lights-off views. Reference results are in `../info/reference-renders/`. The working prototype that produced them is `../info/reference-render-prototype.js`.

## Renderer

```js
renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // NOT PCFSoftShadowMap (deprecated in r183)
```

Resize with a ResizeObserver on the viewport element. Render on demand in Plan mode (no 3D), continuously in Design and Walk.

## Cameras

| Camera | fov | near | far | Notes |
|---|---|---|---|---|
| Design (orbit) | 50 | 0.05 | 200 | OrbitControls, damping 0.08, target = house centre, maxPolarAngle 89 degrees |
| Walk | 70 | 0.05 | 200 | eye height 1.6 m |

## Sun, sky, ambient (all driven by `sunDirection()` from geometry.js)

```text
dayFactor   = clamp(altitudeDeg / 15, 0, 1)
sun         = DirectionalLight(0xfff4e0, 3.0 * dayFactor)
sun.position = houseCentre + dir * 25 ; sun.target at houseCentre (add target to scene)
sun.castShadow = true ; shadow.mapSize 2048 x 2048
shadow camera: orthographic, left/right/top/bottom = +/- (max(houseWidth, houseDepth) / 2 + 3), near 0.5, far 60
shadow.bias = -0.0005 ; shadow.normalBias = 0.02
hemisphere  = HemisphereLight(sky 0xdfeaff, ground 0xb8ad9c, 0.08 + 1.7 * dayFactor)
background  = Color(0x0b1020).lerp(Color(0xbfd6ea), dayFactor)
ground      = PlaneGeometry(60, 60) at y = -0.01, colour 0x8d9a78, roughness 1, receiveShadow
```

The time slider range is 06:00 to 20:00. Date: today. Location and UTC offset come from `layout.location`, converted with `localTimeToDate()`.

## Room lights and fixtures
```text
PointLight(color, on ? intensity : 0, distance 0, decay 2) at world (x, h, y)   // h = 2.55
castShadow = false (always)
Fixture: ceiling_light model clone at (x, wallHeight, y) (it hangs 0.40 m)
  on  -> its "lamp" material clone: emissive = light colour, emissiveIntensity 2
  off -> emissive black
Sample intensities: bedrooms 20, baths 12, living 30, kitchen 22.
Lamps from the catalog: floor lamp 8, table lamp 4 (catalog "light" field), same emissive rule.
```
Toggle by changing `intensity` and the emissive values. Never add or remove lights at runtime except on rebuild or when the user adds a light or lamp.

## Materials (one shared cache in `materials.js`)

| Key | Material | Values |
|---|---|---|
| wall | Standard | color 0xe6dfd3, roughness 0.95. Plain colour, NO texture (textured pieces show seams where they meet) |
| wallTop | Standard | color 0x3a3a40, roughness 1. The cut top of walls, like a section drawing |
| wood | Standard | map: procedural planks, repeat every 1.6 m, roughness 0.55 |
| tileLarge | Standard | map: 2x2 vitrified tiles per 1.2 m (60 cm tiles), roughness 0.25 |
| tileSmall | Standard | map: 4x4 bathroom tiles per 1.2 m (30 cm), roughness 0.3 |
| tileMatte | Standard | map: 3x3 matte tiles per 1.2 m (40 cm), roughness 0.7 |
| ceiling | Standard | color 0xf6f4ef, roughness 1 |
| door | Standard | color 0x8a5a33, roughness 0.6 |
| handle | Standard | color 0xb8b8b8, metalness 0.8, roughness 0.3 (sphere r 0.03) |
| glass | Standard | color 0xa9cbe0, roughness 0.05, transparent, opacity 0.28, depthWrite false; mesh castShadow false |
| frame | Standard | color 0xf2f2f2, roughness 0.5 |
| switch | Standard | color 0xfafafa, roughness 0.4 |
| ground | Standard | color 0x8d9a78, roughness 1 |

Wall meshes use a 6-material array `[wall, wall, wallTop, wall, wall, wall]` (BoxGeometry group order +x, -x, +y, -y, +z, -z).

All materials single-sided (`FrontSide`). No `MeshBasicMaterial`, `MeshLambertMaterial` or `MeshPhongMaterial` on anything that gets exported to AR. Furniture and door materials come from the GLB files (already MeshStandardMaterial, metal and glass set by the build); only clone them per item.

## Procedural textures

CanvasTexture 512 x 512, `colorSpace = SRGBColorSpace`, `wrapS = wrapT = RepeatWrapping`, `repeat.set(1 / repeatM, 1 / repeatM)`, anisotropy `min(8, renderer.capabilities.getMaxAnisotropy())`. Use a seeded RNG (mulberry32) so screenshots are identical across runs. Port the four drawing functions from `reference-render-prototype.js` (wood, tileLarge, tileSmall, tileMatte). Floor UVs are already in metres (ShapeGeometry), so repeat in metres works directly.

## Ceilings

Ceilings always exist and always cast shadows (so daylight inside is correct). In Design mode, when the camera is above the wall height, the shared ceiling material gets `colorWrite = false` and `depthWrite = false`: invisible from above, still casting shadows. When the camera goes below wall height (room presets, Walk mode), restore both to true.

## Performance targets

The furnished sample (37 models, 5 door models, 6 fixtures) renders about 520 draw calls per frame including the shadow pass, measured during verification. Budget: under 900 (the smoke test enforces it). 60 fps on a laptop in Design and Walk. If the count grows past 700, first merge each wall's pieces with `mergeGeometries` (keep groups for the material array), then exclude small items (table lamp, plant) from shadow casting.
