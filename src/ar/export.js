// GLB export pipeline per docs/phase-3-ar-ship/manifests/ar-config.md steps 1–9.
// Pass { house, furniture } from the main app to avoid rebuilding and preserve module-level state.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { loadCatalog, preloadTemplates } from '../three/assets.js';
import { getMaterials } from '../three/materials.js';
import { buildHouse } from '../three/house-builder.js';
import { buildFurniture } from '../three/furniture.js';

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

// Mark each moving node with its closed and open pose (userData survives clone()).
// Doors are exported closed; the "Open" clip swings them, so the phone can open and
// close them, even inside the AR session.
function tagMotion(house, furniture) {
  for (const d of house.doors.values()) d.leaf.userData.anim = { kind: 'hinge', axis: 'y', base: 0, delta: d.openAngle };
  for (const item of furniture.items.values()) {
    for (const p of item.catalog?.parts || []) {
      const m = p.motion; if (!m || m.kind === 'static') continue;
      const node = item.object.getObjectByName(p.name); if (!node) continue;
      const c = node.userData.closed;
      const base = m.kind === 'slide' ? (c ? c['p' + m.axis] : node.position[m.axis]) : (c ? c['r' + m.axis] : node.rotation[m.axis]);
      node.userData.anim = m.kind === 'slide'
        ? { kind: 'slide', axis: m.axis, base, delta: m.distance }
        : { kind: 'hinge', axis: m.axis, base, delta: THREE.MathUtils.degToRad(m.angleDeg) };
    }
  }
}

// Put every tagged node in its closed pose and build the Open and Close clips.
function buildClips(root) {
  const open = [], close = [];
  const T = [0, 1.2];
  root.traverse(o => {
    const a = o.userData.anim; if (!a) return;
    if (a.kind === 'slide') {
      o.position[a.axis] = a.base;
      const p0 = o.position.toArray(), p1 = o.position.clone(); p1[a.axis] = a.base + a.delta;
      open.push(new THREE.VectorKeyframeTrack(o.uuid + '.position', T, [...p0, ...p1.toArray()]));
      close.push(new THREE.VectorKeyframeTrack(o.uuid + '.position', T, [...p1.toArray(), ...p0]));
    } else {
      o.rotation[a.axis] = a.base;
      const q0 = o.quaternion.clone();
      const e = o.rotation.clone(); e[a.axis] = a.base + a.delta;
      const q1 = new THREE.Quaternion().setFromEuler(e);
      open.push(new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', T, [...q0.toArray(), ...q1.toArray()]));
      close.push(new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', T, [...q1.toArray(), ...q0.toArray()]));
    }
    o.updateMatrix();
  });
  return open.length ? [new THREE.AnimationClip('Open', T[1], open), new THREE.AnimationClip('Close', T[1], close)] : [];
}

export async function exportLayoutGLB(layout, { scale = 1, house = null, furniture = null, animate = true } = {}) {
  let houseGroup, furnGroup;

  if (house && furniture) {
    // Laptop path: clone from the live scene so module-level state in lights.js is not disturbed.
    tagMotion(house, furniture);
    houseGroup = house.group.clone(true);
    furnGroup  = furniture.group.clone(true);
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
    tagMotion(houseResult, furnResult);
    houseGroup = houseResult.group;
    furnGroup  = furnResult.group;
  }

  // Combine into an inner group and strip unwanted objects.
  const inner = new THREE.Group();
  inner.add(houseGroup);
  inner.add(furnGroup);
  for (const o of collectRemovable(inner)) o.parent?.remove(o);
  const clips = animate ? buildClips(inner) : [];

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
    animations: clips,
  });
  return new Blob([buffer], { type: 'model/gltf-binary' });
}
