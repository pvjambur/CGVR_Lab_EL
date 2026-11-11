// GLB export pipeline per docs/phase-3-ar-ship/manifests/ar-config.md steps 1–9.
// Pass { house, furniture } from the main app to avoid rebuilding and preserve module-level state.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { loadCatalog, preloadTemplates } from '../three/assets.js';
import { getMaterials } from '../three/materials.js';
import { buildHouse } from '../three/house-builder.js';
import { buildFurniture } from '../three/furniture.js';
import { setDoorOpen } from '../core/door-model.js';

// Tag-based filter: objects to strip from the export group.
// Ceiling meshes, PointLights, switch plates, ceiling fixtures, ceiling fans.
function collectRemovable(root) {
  const out = [];
  root.traverse(o => {
    if (o.isPointLight) { out.push(o); return; }
    const k = o.userData.kind;
    const ik = o.userData.interactive?.kind;
    if (k === 'ceiling' || ik === 'switch' || ik === 'fan') out.push(o);
  });
  return out;
}

export async function exportLayoutGLB(layout, { scale = 1, house = null, furniture = null } = {}) {
  let houseGroup, furnGroup;

  if (house && furniture) {
    // Laptop path: clone from the live scene so module-level state in lights.js is not disturbed.
    // Temporarily open every door so the clone captures the open pose.
    const savedDoor = [...house.doors.entries()].map(([id, d]) => [id, d.open]);
    for (const d of house.doors.values()) { d.open = true; setDoorOpen(d, 1); }
    houseGroup = house.group.clone(true);
    furnGroup  = furniture.group.clone(true);
    for (const [id, wasOpen] of savedDoor) {
      const d = house.doors.get(id);
      d.open = wasOpen; setDoorOpen(d, wasOpen ? 1 : 0);
    }
  } else {
    // AR-page path: build a fresh scene.
    const catalog  = await loadCatalog('/models/');
    const materials = getMaterials(null); // null renderer — no anisotropy
    const needed = [...new Set([
      ...layout.furniture.filter(f => !f.type.startsWith('prim_')).map(f => f.type),
      'door_interior', 'door_main', 'ceiling_light',
    ])];
    const templates = await preloadTemplates(needed);
    const houseResult = buildHouse(layout, materials, templates);
    const furnResult  = await buildFurniture(layout);
    for (const d of houseResult.doors.values()) { d.open = true; setDoorOpen(d, 1); }
    houseGroup = houseResult.group;
    furnGroup  = furnResult.group;
  }

  // Combine into an inner group and strip unwanted objects.
  const inner = new THREE.Group();
  inner.add(houseGroup);
  inner.add(furnGroup);
  for (const o of collectRemovable(inner)) o.parent?.remove(o);

  // Centre: bbox centre → (0, 0, 0), floor → y = 0.
  inner.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(inner);
  if (bbox.isEmpty()) throw new Error('Export scene is empty');
  inner.position.set(
    -((bbox.min.x + bbox.max.x) / 2),
    -bbox.min.y,
    -((bbox.min.z + bbox.max.z) / 2),
  );

  // Orient: rotate so the main door faces +z (toward the model-viewer default camera).
  // spawn.yawDeg is the walk-mode yaw at the main door; negating it aligns the door to +z.
  const root = new THREE.Group();
  root.add(inner);
  root.rotation.order = 'YXZ';
  root.rotation.y = -THREE.MathUtils.degToRad((layout.spawn?.yawDeg) ?? 0);
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);

  const exporter = new GLTFExporter();
  const buffer = await exporter.parseAsync(root, {
    binary: true,
    onlyVisible: true,
    maxTextureSize: 1024,
  });
  return new Blob([buffer], { type: 'model/gltf-binary' });
}
