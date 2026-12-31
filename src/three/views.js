import * as THREE from 'three';

function planBounds(layout) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const w of layout.walls) for (const [x, y] of [w.a, w.b]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

function roomBox(room) {
  const xs = room.poly.map(p => p[0]), ys = room.poly.map(p => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// Resolve a named alias to a room id, by case-insensitive substring of the room name.
function resolveRoom(name, layout) {
  const needles = { living: 'living', master: 'master', bedroom2: 'bedroom 2', kitchen: 'kitchen', bath: 'bath' };
  const needle = needles[name];
  if (!needle) return null;
  const r = layout.rooms.find(rm => rm.name.toLowerCase().includes(needle));
  return r ? r.id : null;
}

function presetFor(name, layout) {
  const b = planBounds(layout);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const sx = b.maxX - b.minX, sy = b.maxY - b.minY;
  const k = Math.max(sx, sy) / 10 * (1 + 0.2 * (layout.storeys?.length || 0)); // taller houses need more distance
  if (name === 'iso')   return { pos: [cx - 9 * k, 13 * k, cy + 12.5 * k], target: [cx, 0, cy], fov: 50 };
  if (name === 'top')   return { pos: [cx, 16 * k + 4, cy + 0.01], target: [cx, 0, cy], fov: 50 };
  if (name === 'front') return { pos: [cx, 2.2, cy + sy / 2 + 9 * k], target: [cx, 1.4, cy], fov: 50 };

  let roomId = name.startsWith('room:') ? name.slice(5) : resolveRoom(name, layout);
  const room = roomId && layout.rooms.find(r => r.id === roomId);
  if (!room) return null;
  const rb = roomBox(room), w = rb.maxX - rb.minX, h = rb.maxY - rb.minY;
  return {
    pos: [rb.maxX - 0.4, 1.6, rb.maxY - 0.4],
    target: [rb.minX + 0.3 * w, 1.0, rb.minY + 0.3 * h],
    fov: 50,
  };
}

export function listViews(layout) {
  const base = ['iso', 'top', 'front'];
  for (const alias of ['living', 'master', 'bedroom2', 'kitchen', 'bath'])
    if (resolveRoom(alias, layout)) base.push(alias);
  return base;
}

let _tween = null;

export function applyView(name, camera, controls, layout, { animate = false } = {}) {
  const p = presetFor(name, layout);
  if (!p) return false;
  const toPos = new THREE.Vector3(...p.pos), toTgt = new THREE.Vector3(...p.target);
  if (camera.fov !== p.fov) { camera.fov = p.fov; camera.updateProjectionMatrix(); }

  if (!animate) {
    camera.position.copy(toPos);
    if (controls) { controls.target.copy(toTgt); controls.update(); }
    else camera.lookAt(toTgt);
    return true;
  }
  const fromPos = camera.position.clone();
  const fromTgt = controls ? controls.target.clone() : toTgt.clone();
  const start = performance.now(), dur = 600;
  _tween = () => {
    const t = Math.min((performance.now() - start) / dur, 1);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
    camera.position.lerpVectors(fromPos, toPos, e);
    if (controls) { controls.target.lerpVectors(fromTgt, toTgt, e); controls.update(); }
    if (t >= 1) _tween = null;
  };
  const step = () => { if (_tween) { _tween(); requestAnimationFrame(step); } };
  requestAnimationFrame(step);
  return true;
}
