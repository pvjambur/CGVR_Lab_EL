import * as THREE from 'three';
import { instantiate, entryFor } from './assets.js';
import { isMade, madeInfo } from '../core/maker.js';
import { buildMade } from './made.js';
import { primitiveMaterial, applyItemFinish } from './materials.js';

export const PRIM_CATALOG = {
  prim_cube:     { type: 'prim_cube',     label: 'Cube',     size: [0.5, 0.5, 0.5], mount: 'floor', parts: [], category: 'Primitives' },
  prim_sphere:   { type: 'prim_sphere',   label: 'Sphere',   size: [0.6, 0.6, 0.6], mount: 'floor', parts: [], category: 'Primitives' },
  prim_cylinder: { type: 'prim_cylinder', label: 'Cylinder', size: [0.5, 0.7, 0.5], mount: 'floor', parts: [], category: 'Primitives' },
};

function buildPrimMesh(type, matKey) {
  let geo;
  if (type === 'prim_sphere')   geo = new THREE.SphereGeometry(0.3, 48, 24);
  else if (type === 'prim_cylinder') geo = new THREE.CylinderGeometry(0.25, 0.25, 0.7, 48);
  else                          geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const mesh = new THREE.Mesh(geo, primitiveMaterial(matKey));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = '__prim__';
  return mesh;
}

// Apply a layout entry's placement to an object (plan x/y -> world x/z, elev -> world y, YXZ Euler).
export function applyEntryTransform(object, entry) {
  object.rotation.order = 'YXZ';
  object.position.set(entry.x, entry.elev, entry.y);
  object.rotation.set(...entry.rot.map(THREE.MathUtils.degToRad));
  object.scale.set(...(entry.scale || [1, 1, 1]));
}

function setScreenGlow(object, on) {
  object.traverse(o => {
    if (o.isMesh) for (const m of [].concat(o.material)) {
      if (m.name === 'metalDark') { m.emissive = new THREE.Color(on ? 0x9fc4ff : 0x000000); m.emissiveIntensity = on ? 0.8 : 0; }
    }
  });
}

function setLampOn(record, on) {
  record.on = on;
  if (record.light) record.light.intensity = on ? record.lightIntensity : 0;
  record.object.traverse(o => {
    if (o.isMesh) for (const m of [].concat(o.material)) {
      if (m.name === 'lamp') { m.emissive = new THREE.Color(on ? record.lightColor : 0x000000); m.emissiveIntensity = on ? 2 : 0; }
    }
  });
}

// Recolour the item's main material: the one covering the most triangles (the fabric
// of a sofa, the body of a fridge), so trims, metal and glass keep their own colours.
// Materials here are already per-item clones, so this never leaks to other items.
export function applyItemColor(object, color, finish) {
  const area = new Map();
  object.traverse(o => {
    if (!o.isMesh) return;
    const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    for (const m of [].concat(o.material)) {
      if (m.transparent || m.metalness > 0.5 || m.name === 'lamp') continue;
      area.set(m, (area.get(m) || 0) + tris);
    }
  });
  let best = null, n = -1;
  for (const [m, t] of area) if (t > n) { best = m; n = t; }
  if (!best) return;
  if (finish) applyItemFinish(best, finish, !!color);
  if (color) best.color = new THREE.Color(color);
}

// Tag every mesh in the item so the interaction raycast can identify it.
function tagInteractive(object, entry, cat) {
  const partNames = new Set((cat.parts || []).map(p => p.name));
  object.traverse(o => {
    if (!o.isMesh) return;
    // Walk up to find the named part ancestor.
    let cur = o, inPart = null;
    while (cur && cur !== object) {
      if (partNames.has(cur.name)) { inPart = cur.name; break; }
      cur = cur.parent;
    }
    if (!inPart && partNames.has(o.name)) inPart = o.name;
    if (inPart)        o.userData.interactive = { kind: 'part',      id: entry.id, partName: inPart };
    else if (cat.light) o.userData.interactive = { kind: 'lamp',      id: entry.id };
    else if (cat.screen) o.userData.interactive = { kind: 'tv',       id: entry.id };
    else if (cat.spin)   o.userData.interactive = { kind: 'fan',      id: entry.id };
    else                 o.userData.interactive = { kind: 'furniture', id: entry.id };
  });
}

async function buildItem(entry) {
  const isPrim = entry.type in PRIM_CATALOG;
  let object, cat;

  if (isPrim) {
    cat = PRIM_CATALOG[entry.type];
    const matKey = entry.state?.material || 'wood';
    const mesh = buildPrimMesh(entry.type, matKey);
    mesh.position.y = cat.size[1] / 2;
    object = new THREE.Group();
    object.rotation.order = 'YXZ';
    object.userData = { id: entry.id, type: entry.type, size: cat.size, catalog: cat };
    object.add(mesh);
  } else if (isMade(entry.type)) {
    object = buildMade(entry.type, entry.id); cat = madeInfo(entry.type);
  } else {
    object = await instantiate(entry);
    cat = entryFor(entry.type) || {};
  }

  applyEntryTransform(object, entry);
  if (entry.color || entry.finish) applyItemColor(object, entry.color, entry.finish);
  const record = { id: entry.id, type: entry.type, object, catalog: cat, spin: !!cat.spin, screen: !!cat.screen, on: false };

  if (isPrim) {
    record.materialKey = entry.state?.material || 'wood';
    record.setMaterial = (key) => {
      record.materialKey = key;
      const mesh = object.getObjectByName('__prim__');
      if (mesh) { mesh.material.dispose(); mesh.material = primitiveMaterial(key); }
    };
  }

  if (cat.light) {
    const pl = new THREE.PointLight(new THREE.Color(cat.light.color), 0, 0, 2);
    pl.position.set(0, cat.light.y * cat.size[1], 0); pl.castShadow = false;
    object.add(pl);
    record.light = pl; record.lightIntensity = cat.light.intensity; record.lightColor = cat.light.color;
    setLampOn(record, entry.state?.on ?? true);
  }
  if (cat.screen) setScreenGlow(object, entry.state?.on ?? false);
  record.setOn = (on) => {
    if (cat.light) setLampOn(record, on);
    else if (cat.screen) { record.on = on; setScreenGlow(object, on); }
    else record.on = on;
  };
  if (isPrim) object.traverse(o => { if (o.isMesh) o.userData.interactive = { kind: 'furniture', id: entry.id }; });
  else tagInteractive(object, entry, cat);
  return record;
}

export async function buildFurniture(layout) {
  const group = new THREE.Group();
  const items = new Map();
  const records = await Promise.all(layout.furniture.map(buildItem));
  for (const r of records) { group.add(r.object); items.set(r.id, r); }
  return { group, items };
}

// Spin ceiling fans that are on; call once per frame from the render loop.
export function tickFurniture(items, dt) {
  for (const r of items.values()) if (r.spin && r.on) r.object.rotation.y += 4.0 * dt;
}

export function disposeFurniture(result) {
  if (!result) return;
  result.group.traverse(o => {
    if (!o.isMesh) return;
    o.geometry?.userData?.owned && o.geometry.dispose();
    for (const m of [].concat(o.material)) if (!m?.userData?.shared) m?.dispose?.();
  });
}
