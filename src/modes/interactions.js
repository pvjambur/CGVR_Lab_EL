// Interaction dispatcher shared by walk mode and the debug API.
// Tags are set on meshes by furniture.js (parts, lamp, tv, fan, furniture)
// and house-builder.js (door, window, switch) during scene construction.
import * as THREE from 'three';
import { setDoorOpen } from '../core/door-model.js';
import { setLightOn, roomLights } from '../three/lights.js';

const REACH = 2.2;
// Terracotta, matches --primary (oklch 0.556 0.146 38° ≈ #c05b30)
const ACCENT = new THREE.Color(0xc05b30);
const DOOR_MS = 450, PART_MS = 350;

// ── Highlight ────────────────────────────────────────────────────────────────
const _saved = new Map(); // material -> { emissive: Color, i: number }

function highlightObj(root) {
  _clearHL();
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      _saved.set(m, { emissive: m.emissive.clone(), i: m.emissiveIntensity });
      m.emissive.copy(ACCENT); m.emissiveIntensity = 0.25;
    }
  });
}

function _clearHL() {
  for (const [m, s] of _saved) { m.emissive.copy(s.emissive); m.emissiveIntensity = s.i; }
  _saved.clear();
}

export const clearHighlight = _clearHL;

// ── Raycast ──────────────────────────────────────────────────────────────────
const _ray = new THREE.Raycaster();
_ray.far = REACH;
let _target = null;

function collectMeshes(house, furniture) {
  const out = [...house.wallMeshes];
  house.doors.forEach(d => d.leaf.traverse(o => { if (o.isMesh) out.push(o); }));
  house.windows.forEach(w => w.object.traverse(o => { if (o.isMesh) out.push(o); }));
  house.switches.forEach(p => out.push(p));
  house.lights?.forEach(r => r.fixture?.traverse(o => { if (o.isMesh) out.push(o); }));
  furniture.items.forEach(it => it.object.traverse(o => { if (o.isMesh) out.push(o); }));
  return out;
}

function findInteractive(hitObj) {
  let o = hitObj;
  while (o) { if (o.userData.interactive) return o.userData.interactive; o = o.parent; }
  return null;
}

function hlRoot(iv, house, furniture) {
  const { kind, id, partName } = iv;
  if (kind === 'door')      { const d = house.doors.get(id); if (d) highlightObj(d.leaf); }
  else if (kind === 'part') { const n = furniture.items.get(id)?.object.getObjectByName(partName); if (n) highlightObj(n); }
  else if (kind === 'window') { const w = house.windows.get(id); if (w) highlightObj(w.object); }
  else if (kind === 'switch') { const s = house.switches.get(id); if (s) highlightObj(s); }
  else { const it = furniture.items.get(id); if (it) highlightObj(it.object); }
}

function ivLabel(iv, house, furniture, layout) {
  const { kind, id } = iv;
  if (kind === 'door')      return house.doors.get(id)?.label || id;
  if (kind === 'switch')    return layout.lights.find(l => l.id === id)?.on ? 'Light on' : 'Light off';
  if (kind === 'window')    return house.windows.get(id)?.open ? 'Window (open)' : 'Window';
  return furniture.items.get(id)?.catalog?.label || id;
}

export function castTarget(camera, house, furniture, layout) {
  _ray.setFromCamera({ x: 0, y: 0 }, camera);
  const hits = _ray.intersectObjects(collectMeshes(house, furniture), false);
  if (!hits.length) { _clearHL(); _target = null; return null; }
  const iv = findInteractive(hits[0].object);
  if (!iv) { _clearHL(); _target = null; return null; }
  hlRoot(iv, house, furniture);
  _target = { kind: iv.kind, id: iv.id, ...(iv.partName ? { part: iv.partName } : {}),
              label: ivLabel(iv, house, furniture, layout), distance: hits[0].distance };
  return _target;
}

export function getTarget() { return _target; }

// ── Prompt ───────────────────────────────────────────────────────────────────
export function promptFor(target, house, furniture, layout) {
  if (!target) return null;
  const { kind, id, part } = target;
  if (kind === 'door') {
    const open = house.doors.get(id)?.open;
    return { key: 'E', action: open ? 'Close door' : 'Open door', sub: target.label };
  }
  if (kind === 'part') {
    const item = furniture.items.get(id);
    const isOpen = !!(item?.partStates?.[part]);
    return { key: 'E', action: (isOpen ? 'Close ' : 'Open ') + (part || 'door'), sub: item?.catalog?.label };
  }
  if (kind === 'switch') {
    const on = roomLights().get(id)?.on;
    return { key: 'E', action: on ? 'Light off' : 'Light on', sub: 'Switch' };
  }
  if (kind === 'lamp')  { const on = furniture.items.get(id)?.on; return { key: 'E', action: on ? 'Light off' : 'Light on', sub: target.label }; }
  if (kind === 'tv')    { const on = furniture.items.get(id)?.on; return { key: 'E', action: on ? 'Screen off' : 'Screen on', sub: target.label }; }
  if (kind === 'fan')   { const on = furniture.items.get(id)?.on; return { key: 'E', action: on ? 'Fan off' : 'Fan on', sub: target.label }; }
  if (kind === 'window') { const open = house.windows.get(id)?.open; return { key: 'E', action: open ? 'Close window' : 'Open window', sub: 'Window' }; }
  return null;
}

// ── Animation ─────────────────────────────────────────────────────────────────
function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }

function animateAsync(ms, tick) {
  return new Promise(resolve => {
    const start = performance.now();
    const step = now => {
      const raw = Math.min(1, (now - start) / ms);
      tick(ease(raw));
      if (raw < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

// ── Door ─────────────────────────────────────────────────────────────────────
export async function animateDoor(id, open, house, furniture, cbs) {
  const door = house.doors.get(id);
  if (!door) return { did: false, reason: 'Unknown door ' + id };
  if (!open && cbs?.getCapsule) {
    const cap = cbs.getCapsule();
    if (cap) {
      const hp = new THREE.Vector3(); door.leaf.getWorldPosition(hp);
      const dx = cap.end.x - hp.x, dz = cap.end.z - hp.z;
      if (Math.sqrt(dx * dx + dz * dz) < 0.6) return { did: false, reason: 'Step back to close the door' };
    }
  }
  const from = door.open ? 1 : 0, to = open ? 1 : 0;
  if (from === to) return { did: true, state: { open } };
  door.open = open;
  await animateAsync(DOOR_MS, t => setDoorOpen(door, from + (to - from) * t));
  cbs?.onDoorOctreeRebuild?.();
  return { did: true, kind: 'door', id, state: { open } };
}

// ── Part ─────────────────────────────────────────────────────────────────────
export async function animatePart(itemId, partName, open, furniture, cbs) {
  const item = furniture.items.get(itemId);
  if (!item) return { did: false, reason: 'Unknown item ' + itemId };
  const partDef = item.catalog?.parts?.find(p => p.name === partName);
  if (!partDef) return { did: false, reason: 'Unknown part ' + partName };
  const node = item.object.getObjectByName(partName);
  if (!node) return { did: false, reason: 'Part node not found: ' + partName };

  if (!node.userData.closed) {
    node.userData.closed = { px: node.position.x, py: node.position.y, pz: node.position.z,
                             rx: node.rotation.x, ry: node.rotation.y, rz: node.rotation.z };
  }
  const c = node.userData.closed;
  const { kind, axis, angleDeg, distance } = partDef.motion;
  const from = !!(item.partStates?.[partName]) ? 1 : 0, to = open ? 1 : 0;
  if (from === to) return { did: true, state: { open } };

  item.partStates = item.partStates || {};
  item.partStates[partName] = open;
  if (!item.openParts) item.openParts = new Set();
  if (open) item.openParts.add(partName); else item.openParts.delete(partName);

  const ang = THREE.MathUtils.degToRad(angleDeg);
  await animateAsync(PART_MS, t => {
    const v = from + (to - from) * t;
    if (kind === 'slide') node.position[axis] = c['p' + axis] + distance * v;
    else node.rotation[axis] = c['r' + axis] + ang * v; // hinge or swivel
  });
  cbs?.onDoorOctreeRebuild?.();
  return { did: true, kind: 'part', id: itemId, part: partName, state: { open } };
}

// ── Window ───────────────────────────────────────────────────────────────────
export async function animateWindow(id, open, house) {
  const win = house.windows.get(id);
  if (!win) return { did: false, reason: 'Unknown window ' + id };
  const inner = win.inner;
  if (!inner.userData.baseX) inner.userData.baseX = inner.position.x;
  const base = inner.userData.baseX;
  const fromX = win.open ? base + win.width / 2 : base;
  const toX   = open     ? base + win.width / 2 : base;
  win.open = open;
  await animateAsync(PART_MS, t => { inner.position.x = fromX + (toX - fromX) * t; });
  return { did: true, kind: 'window', id, state: { open } };
}

// ── Switch / Toggle ───────────────────────────────────────────────────────────
function toggleLight(id, layout) {
  const lt = layout.lights.find(l => l.id === id);
  if (!lt) return { did: false, reason: 'Unknown light ' + id };
  lt.on = !lt.on;
  setLightOn(id, lt.on);
  return { did: true, kind: 'switch', id, state: { on: lt.on } };
}

export function doToggle(id, furniture) {
  const item = furniture.items.get(id);
  if (!item) return { did: false, reason: 'Unknown item ' + id };
  const on = !item.on; item.setOn(on);
  const kind = item.spin ? 'fan' : item.screen ? 'tv' : 'lamp';
  return { did: true, kind, id, state: { on } };
}

// ── Main dispatcher ───────────────────────────────────────────────────────────
export function doInteract(house, furniture, layout, capsule, cbs) {
  if (!_target) return null;
  const { kind, id, part } = _target;
  if (kind === 'door')   return animateDoor(id, !house.doors.get(id).open, house, furniture, cbs);
  if (kind === 'part')   return animatePart(id, part, !(furniture.items.get(id)?.partStates?.[part]), furniture, cbs);
  if (kind === 'switch') return Promise.resolve(toggleLight(id, layout));
  if (kind === 'window') return animateWindow(id, !house.windows.get(id).open, house);
  if (kind === 'lamp' || kind === 'tv' || kind === 'fan') return Promise.resolve(doToggle(id, furniture));
  return null;
}

// ── Query helpers (debug API) ─────────────────────────────────────────────────
export function getParts(id, furniture) {
  const item = furniture.items.get(id);
  if (!item) return [];
  return (item.catalog?.parts || []).map(p => ({
    name: p.name, motion: p.motion, open: !!(item.partStates?.[p.name]),
  }));
}

export function getWindows(house) {
  const out = [];
  house.windows.forEach(w => out.push({ id: w.id, open: !!w.open }));
  return out;
}
