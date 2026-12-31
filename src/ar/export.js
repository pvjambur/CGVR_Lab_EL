// GLB export pipeline per docs/phase-3-ar-ship/manifests/ar-config.md steps 1–9.
// Pass { house, furniture } from the main app to avoid rebuilding and preserve module-level state.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { loadCatalog, preloadTemplates } from '../three/assets.js';
import { lookups } from '../core/maker.js';
import { atLevel, floors, floorView, storeyHeight } from '../core/storeys.js';
import { modelTypes } from '../three/storeys.js';
import { getMaterials } from '../three/materials.js';
import { buildHouse } from '../three/house-builder.js';
import { buildFurniture } from '../three/furniture.js';
import { addPerson, addGarden, viewpoints } from './extras.js';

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
// `owner` groups the nodes of one door or one piece of furniture into its own clip pair.
function tagMotion(house, furniture) {
  for (const d of house.doors.values()) {
    const label = /main/i.test(d.label || '') ? 'Main door' : 'Door';
    d.leaf.userData.anim = { kind: 'hinge', axis: 'y', base: 0, delta: d.openAngle, owner: d.id, label, door: true };
  }
  for (const w of house.windows.values()) {
    const x = w.inner.userData.baseX || (w.inner.userData.baseX = w.inner.position.x);
    w.inner.userData.anim = { kind: 'slide', axis: 'x', base: x, delta: w.width / 2, owner: w.id, label: 'Window', door: false };
  }
  for (const item of furniture.items.values()) {
    const glow = item.screen ? 'metalDark' : item.catalog?.light ? 'lamp' : null;
    if (glow) item.object.userData.glow = { id: item.id, mat: glow, label: item.screen ? 'TV' : 'Lamp', color: item.screen ? '#9fc4ff' : item.catalog.light.color };
    for (const p of item.catalog?.parts || []) {
      const m = p.motion; if (!m || m.kind === 'static') continue;
      const node = item.object.getObjectByName(p.name); if (!node) continue;
      const c = node.userData.closed;
      const base = m.kind === 'slide' ? (c ? c['p' + m.axis] : node.position[m.axis]) : (c ? c['r' + m.axis] : node.rotation[m.axis]);
      const own = { owner: item.id, label: (item.catalog?.label || item.catalog?.type || 'Item').replace(/\s*\(.*\)$/, ''), door: false };
      node.userData.anim = m.kind === 'slide'
        ? { kind: 'slide', axis: m.axis, base, delta: m.distance, ...own }
        : { kind: 'hinge', axis: m.axis, base, delta: THREE.MathUtils.degToRad(m.angleDeg), ...own };
    }
  }
}

// Put every tagged node in its closed pose and build the clips: "Open"/"Close" move
// everything (laptop preview), "Open:<id>"/"Close:<id>" move one door or one piece,
// so each can be toggled on its own from a hotspot on the phone.
function buildClips(root) {
  const open = [], close = [];
  const per = new Map(); // owner -> { open: [], close: [], nodes: [], label, door }
  const T = [0, 1.2];
  root.traverse(o => {
    const a = o.userData.anim; if (!a) return;
    let tOpen, tClose;
    if (a.kind === 'slide') {
      o.position[a.axis] = a.base;
      const p0 = o.position.toArray(), p1 = o.position.clone(); p1[a.axis] = a.base + a.delta;
      tOpen = new THREE.VectorKeyframeTrack(o.uuid + '.position', T, [...p0, ...p1.toArray()]);
      tClose = new THREE.VectorKeyframeTrack(o.uuid + '.position', T, [...p1.toArray(), ...p0]);
    } else {
      o.rotation[a.axis] = a.base;
      const q0 = o.quaternion.clone();
      const e = o.rotation.clone(); e[a.axis] = a.base + a.delta;
      const q1 = new THREE.Quaternion().setFromEuler(e);
      tOpen = new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', T, [...q0.toArray(), ...q1.toArray()]);
      tClose = new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', T, [...q1.toArray(), ...q0.toArray()]);
    }
    open.push(tOpen); close.push(tClose);
    if (a.owner) {
      if (!per.has(a.owner)) per.set(a.owner, { open: [], close: [], nodes: [], label: a.label, door: a.door });
      const g = per.get(a.owner);
      g.open.push(tOpen.clone()); g.close.push(tClose.clone()); g.nodes.push(o);
    }
    o.updateMatrix();
  });
  if (!open.length) return { clips: [], owners: per };
  const clips = [new THREE.AnimationClip('Open', T[1], open), new THREE.AnimationClip('Close', T[1], close)];
  for (const [id, g] of per) clips.push(new THREE.AnimationClip('Open:' + id, T[1], g.open), new THREE.AnimationClip('Close:' + id, T[1], g.close));
  return { clips, owners: per };
}

// Hotspot anchor for each owner: centre of its moving parts, in model coordinates.
function hotspotsFor(owners) {
  const out = [], box = new THREE.Box3(), c = new THREE.Vector3();
  for (const [id, g] of owners) {
    box.makeEmpty();
    for (const n of g.nodes) box.expandByObject(n);
    if (box.isEmpty()) continue;
    box.getCenter(c);
    out.push({ id, label: g.label, door: g.door, position: [c.x, c.y, c.z] });
  }
  return out;
}

// Lamps and screens get a named material of their own, so a tap on the phone can light them.
function tagGlow(root) {
  const out = [];
  root.traverse(o => {
    const g = o.userData.glow; if (!g) return; const box = new THREE.Box3(), c = new THREE.Vector3(); let on = false;
    o.traverse(m => { if (!m.isMesh) return; const swap = q => { if (q.name !== g.mat) return q; const k = q.clone(); k.name = 'glow:' + g.id; on = k.emissive.r + k.emissive.g + k.emissive.b > 0; return k; }; m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material); });
    out.push({ g, node: o, on, box, c });
  });
  return out;
}

export async function exportLayoutGLB(layout, opts = {}) {
  return (await exportLayoutAR(layout, opts)).blob;
}

// Returns { blob, hotspots }: hotspots are [{ id, label, door, position: [x, y, z] }]
// in the exported model's coordinates, for model-viewer hotspot buttons.
export async function exportLayoutAR(layout, { scale = 1, house = null, furniture = null, animate = true, person = true, garden = scale < 1 } = {}) {
  let houseGroup, furnGroup, bounds;
  const itemInfo = lookups(await loadCatalog('/models/')).info; layout = atLevel(layout, 0);
  const all = floors(layout), rise = storeyHeight(layout), pool = layout.furniture.some(f => /^make:pool/.test(f.type));

  if (house && furniture && all.length === 1 && !pool) {
    // Laptop path: clone from the live scene so module-level state in lights.js is not disturbed.
    tagMotion(house, furniture);
    houseGroup = house.group.clone(true);
    furnGroup  = furniture.group.clone(true);
    bounds = house.bounds;
  } else {
    // AR-page path: build a fresh scene.
    const materials = getMaterials(null); // null renderer — no anisotropy
    const templates = await preloadTemplates(modelTypes(layout));
    houseGroup = new THREE.Group(); furnGroup = new THREE.Group();
    for (const fl of all) {
      const view = floorView(layout, fl.level), h = buildHouse(view, materials, templates, { register: false }), f = await buildFurniture(view);
      tagMotion(h, f); h.group.position.y = f.group.position.y = fl.level * rise; houseGroup.add(h.group); furnGroup.add(f.group); bounds ||= h.bounds;
    }
    // The garden plate is thin, so the pool is modelled shallow.
    furnGroup.traverse(o => { if (o.name === 'basin') o.scale.y = 0.2; });
  }

  // Combine into an inner group and strip unwanted objects.
  const inner = new THREE.Group();
  inner.add(houseGroup);
  inner.add(furnGroup);
  for (const o of collectRemovable(inner)) o.parent?.remove(o);
  const glows = animate ? tagGlow(inner) : [];
  const { clips, owners } = animate ? buildClips(inner) : { clips: [], owners: new Map() };

  let walkDoor = null;
  if (animate && garden) clips.push(addGarden(inner, layout, bounds));
  if (animate && person) { const p = addPerson(inner, layout, itemInfo); if (p.clip) { clips.push(p.clip); walkDoor = p.door; } }

  // Centre: bbox centre → (0, 0, 0), floor → y = 0.
  inner.updateMatrixWorld(true);
  // Measured on the house alone, so the person or birds never shift the placement.
  const bbox = new THREE.Box3().setFromObject(houseGroup);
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
  const hotspots = hotspotsFor(owners);
  for (const { g, node, on, box, c } of glows) { box.setFromObject(node).getCenter(c); hotspots.push({ id: g.id, label: g.label, glow: g.color, on, position: [c.x, c.y, c.z] }); }
  const toModel = (x, y, z) => inner.localToWorld(new THREE.Vector3(x, y, z)).toArray();
  const views = animate ? all.flatMap(f => viewpoints(atLevel(layout, f.level), itemInfo).map(v => ({ id: v.id, name: v.name, at: toModel(v.spot[0], f.level * rise + 1.55, v.spot[1]), floor: toModel(v.mid[0], f.level * rise + 0.3, v.mid[1]), yaw: v.yaw + root.rotation.y }))) : [];

  const exporter = new GLTFExporter();
  const buffer = await exporter.parseAsync(root, {
    binary: true,
    onlyVisible: true,
    maxTextureSize: 512,
    animations: clips,
  });
  return { blob: new Blob([buffer], { type: 'model/gltf-binary' }), hotspots, views, walkDoor };
}
