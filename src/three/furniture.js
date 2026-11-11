import * as THREE from 'three';
import { instantiate, entryFor } from './assets.js';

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
  const object = await instantiate(entry);
  applyEntryTransform(object, entry);
  const cat = entryFor(entry.type) || {};
  const record = { id: entry.id, type: entry.type, object, catalog: cat, spin: !!cat.spin, screen: !!cat.screen, on: false };

  if (cat.light) {
    const pl = new THREE.PointLight(new THREE.Color(cat.light.color), 0, 0, 2);
    pl.position.set(0, cat.light.y * cat.size[1], 0); pl.castShadow = false;
    object.add(pl);
    record.light = pl; record.lightIntensity = cat.light.intensity; record.lightColor = cat.light.color;
    setLampOn(record, entry.state?.on ?? true); // lamps start on (matches the reference renders)
  }
  if (cat.screen) setScreenGlow(object, entry.state?.on ?? false);
  record.setOn = (on) => {
    if (cat.light) setLampOn(record, on);
    else if (cat.screen) { record.on = on; setScreenGlow(object, on); }
    else record.on = on;
  };
  tagInteractive(object, entry, cat);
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
    for (const m of [].concat(o.material)) m?.dispose?.();
  });
}
