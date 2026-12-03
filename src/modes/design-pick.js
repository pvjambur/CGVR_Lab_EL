// Design mode: pick and drag the house itself (walls, doors, windows, rooms, roof).
// Dragging moves the 3D object live for instant feedback; the layout edit (and the
// rebuild of walls, roof and floors around it) happens once, on release.
import * as THREE from 'three';
import { wallFrame } from '../core/geometry.js';

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

export function setRay(e, canvas, camera) {
  const r = canvas.getBoundingClientRect();
  _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  return _ray;
}

// What house element is under the ray, and how far. Roof is skipped when hidden.
export function pickStructure(ray, house) {
  if (!house) return null;
  const hits = ray.intersectObject(house.group, true);
  for (const h of hits) {
    let o = h.object;
    if (!o.visible) continue;
    const ik = o.userData.interactive;
    if (ik?.kind === 'window' || ik?.kind === 'door') return { kind: 'opening', id: ik.id, distance: h.distance, point: h.point };
    if (ik?.kind === 'switch') continue;
    const k = o.userData.kind;
    if (k === 'wall') return { kind: 'wall', id: o.userData.wallId, distance: h.distance, point: h.point };
    if (k === 'floor') return { kind: 'room', id: o.userData.roomId, distance: h.distance, point: h.point };
    if (k === 'roof') return { kind: 'roof', id: 'roof', distance: h.distance, point: h.point };
    if (k === 'ceiling') continue; // ceilings are hidden from above but still raycastable
  }
  return null;
}

// Objects in the scene that make up a selected element (for the outline box).
export function structureObjects(sel, house) {
  if (!house || !sel) return [];
  if (sel.kind === 'wall') return house.wallMeshes.filter(m => m.userData.wallId === sel.id);
  if (sel.kind === 'opening') return [house.windows.get(sel.id)?.object || house.doors.get(sel.id)?.object].filter(Boolean);
  if (sel.kind === 'roof') return house.roofMeshes;
  if (sel.kind === 'room') { const out = []; house.group.traverse(o => { if (o.userData.kind === 'floor' && o.userData.roomId === sel.id) out.push(o); }); return out; }
  return [];
}

export function boxOf(objects) {
  const b = new THREE.Box3();
  for (const o of objects) b.expandByObject(o);
  return b;
}

// Drag state for an opening (slides along its wall) or a wall (slides along its normal).
export function startDrag(sel, layout, house, point) {
  if (sel.kind === 'opening') {
    const o = layout.openings.find(x => x.id === sel.id);
    const w = layout.walls.find(x => x.id === o?.wall);
    const obj = house.windows.get(sel.id)?.object || house.doors.get(sel.id)?.object;
    if (!o || !w || !obj) return null;
    const f = wallFrame(w);
    // Vertical plane through the wall centreline.
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(-f.uz, 0, f.ux), new THREE.Vector3(f.ax, 0, f.az));
    return { kind: 'opening', id: sel.id, f, plane, obj, start: obj.position.clone(), offset0: o.offset, offset: o.offset, len: f.len ?? Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), width: o.width, moved: false };
  }
  if (sel.kind === 'wall') {
    const w = layout.walls.find(x => x.id === sel.id);
    if (!w) return null;
    const f = wallFrame(w);
    const n = new THREE.Vector3(-f.uz, 0, f.ux);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -point.y);
    const meshes = house.wallMeshes.filter(m => m.userData.wallId === sel.id);
    return { kind: 'wall', id: sel.id, n, plane, start: point.clone(), meshes, base: meshes.map(m => m.position.clone()), by: 0, moved: false };
  }
  return null;
}

const _p = new THREE.Vector3();
export function moveDrag(d, ray) {
  if (!ray.ray.intersectPlane(d.plane, _p)) return;
  if (d.kind === 'opening') {
    const t = (_p.x - d.f.ax) * d.f.ux + (_p.z - d.f.az) * d.f.uz;
    const lo = 0.05 + d.width / 2, hi = d.len - 0.05 - d.width / 2;
    d.offset = Math.round(Math.max(lo, Math.min(hi, t)) / 0.05) * 0.05;
    const delta = d.offset - d.offset0;
    d.obj.position.set(d.start.x + d.f.ux * delta, d.start.y, d.start.z + d.f.uz * delta);
    d.moved = d.moved || Math.abs(delta) > 0.001;
  } else {
    let by = (_p.x - d.start.x) * d.n.x + (_p.z - d.start.z) * d.n.z;
    by = Math.round(by / 0.05) * 0.05;
    d.by = by;
    d.meshes.forEach((m, i) => m.position.set(d.base[i].x + d.n.x * by, d.base[i].y, d.base[i].z + d.n.z * by));
    d.moved = d.moved || Math.abs(by) > 0.001;
  }
}

// The op that commits a finished drag, or null when nothing moved.
export function dragOp(d) {
  if (!d?.moved) return null;
  if (d.kind === 'opening') return { op: 'moveOpening', id: d.id, offset: d.offset };
  if (d.kind === 'wall' && d.by) return { op: 'moveWall', wall: d.id, by: d.by };
  return null;
}
