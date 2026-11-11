# Model loading notes (src/three/assets.js and furniture.js)

## Loading
```js
const catalog = await (await fetch('/models/catalog.json')).json();
const byType = new Map(catalog.items.map((i) => [i.type, i]));
const loader = new GLTFLoader();
const templates = new Map();                    // type -> Promise<Object3D>
function template(type) {
  if (!templates.has(type)) templates.set(type, loader.loadAsync('/models/' + byType.get(type).file).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g.scene;
  }));
  return templates.get(type);
}
```
Load only the types the layout uses, in parallel (`Promise.all`). Report failures in `__app.assets().failed` and the status bar; never block the whole house on one missing model (use a grey box of the catalog size as a fallback and log one warning).

For Node tests and the phone page, `assets.js` exports a function that accepts a loader and a base path, so it does not depend on `fetch` or the DOM.

## One item
```js
const tpl = await template(entry.type);
const object = tpl.clone(true);                         // shares geometry with the template
object.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });   // per-item materials
object.rotation.order = 'YXZ';
object.position.set(entry.x, entry.elev, entry.y);
object.rotation.set(...entry.rot.map(THREE.MathUtils.degToRad));
object.scale.set(...entry.scale);
object.userData = { id: entry.id, type: entry.type, size: cat.size, catalog: cat };
```
- Ceiling items (`mount: 'ceiling'`) use `elev` = wall height; the model hangs below its origin.
- Parts: `object.getObjectByName(part.name)`. Save the closed transform (`part.userData.closed = { pos, rot }`) and animate from it: hinge sets `rotation[axis] = angle * t`, slide adds `distance * t` on the axis, swivel rotates y. 350 ms ease in-out.
- Lamps: add a `PointLight(light.color, on ? light.intensity : 0, 0, 2)` as a child at `(0, light.y * size[1], 0)`, castShadow false. On: the `lamp` material gets `emissive = light.color`, `emissiveIntensity = 2`. Off: emissive black.
- Ceiling fan: when on, `object.rotation.y += 4.0 * dt` (about 38 rpm) every frame; the whole model spins, which reads correctly at ceiling height.
- TV: on sets the `metalDark` material clone `emissive = #9fc4ff`, `emissiveIntensity = 0.8`; off resets.
- Dispose on rebuild: per-item materials and any per-item geometry. Never dispose template geometry.

## Doors
House doors are not layout furniture. `house-builder.js` uses the `door_main` template for the door whose `label` is "Main door" (or the first door on an exterior wall) and `door_interior` for the rest, through `buildDoorModel(template, wall, opening, roomCentroid)` from `src/core/door-model.js`. It returns `{ object, leaf, openAngle, placement }`; animate with `setDoorOpen(door, t)`.

## Room light fixtures
Each layout light gets a `ceiling_light` clone at `(x, wallHeight, y)` and a PointLight at `(x, h, y)`. On/off swaps the fixture's `lamp` material emissive like the lamps.

## Credits
Show "Furniture and doors: Kenney Furniture Kit (CC0), www.kenney.nl" in an About dialog (top bar menu) and in the report.
