// Minimal reference checks used before src/core/schema.js exists. Phase 1 replaces calls with validateLayout.
export function validateLayoutBasics(L) {
  const errs = [];
  const ids = new Set();
  for (const coll of ['walls', 'openings', 'rooms', 'lights', 'furniture']) for (const x of L[coll]) { if (ids.has(x.id)) errs.push('duplicate id ' + x.id); ids.add(x.id); }
  const walls = new Set(L.walls.map(w => w.id)), rooms = new Set(L.rooms.map(r => r.id));
  for (const o of L.openings) { if (!walls.has(o.wall)) errs.push(o.id + ' bad wall'); if (o.swingInto && !rooms.has(o.swingInto)) errs.push(o.id + ' bad room'); }
  for (const l of L.lights) { if (!rooms.has(l.room)) errs.push(l.id + ' bad room'); if (l.switch && !walls.has(l.switch.wall)) errs.push(l.id + ' bad switch wall'); }
  return errs;
}
