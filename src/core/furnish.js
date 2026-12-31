// Furnish a room by its name, placing each piece with findPlacement so nothing
// overlaps, blocks a door swing or stands in front of a low window.
import { findPlacement, polyBounds, makeChecker, pointInPoly } from './placement.js';
import { nextId } from './schema.js';

const r3 = v => Math.round(v * 1000) / 1000;

// Pieces per room kind, most important first (later ones are skipped if no space).
const KITS = [
  // Wet rooms first: "Guest Bath" and "Master Bath" are not bedrooms.
  [/bath|toilet|wc|powder/i, ['toilet', 'bathroom_sink']],
  [/master|bed ?room ?1|^bed ?room$|guest/i, ['bed_double', 'wardrobe', 'side_table', 'side_table', 'ceiling_fan']],
  [/bed|kid|child/i, ['bed_single', 'wardrobe', 'desk', 'side_table', 'ceiling_fan']],
  [/study|office/i, ['desk', 'side_table', 'plant', 'ceiling_fan']],
  [/living|hall|lounge|family|drawing/i, ['sofa', 'tv_unit', 'coffee_table@centre', 'armchair', 'rug@centre', 'plant', 'floor_lamp', 'ceiling_fan']],
  [/dining/i, ['dining_table@centre', 'plant', 'ceiling_fan']],
  [/kitchen/i, ['fridge', 'stove', 'kitchen_sink', 'kitchen_cabinet', 'kitchen_cabinet', 'washer']],
  [/utility|laundry/i, ['washer']],
];

export function kitFor(name) {
  for (const [re, list] of KITS) if (re.test(name)) return list;
  return ['plant'];
}

function addEntry(l, type, x, y, rotDeg, elev = 0) {
  const e = { id: nextId(l, 'F'), type, x: r3(x), y: r3(y), elev: r3(elev), rot: [0, rotDeg, 0], scale: [1, 1, 1] };
  l.furniture.push(e);
  return e;
}

// Place one item in a room. Returns the new entry or null when there is no free spot.
export function placeItem(l, room, type, sizeOf, opts = {}) {
  const size = sizeOf(type);
  if (!size) return null;
  const H = l.defaults.wallHeight;
  if (type === 'ceiling_fan' || type === 'ceiling_light') {
    const b = polyBounds(room.poly);
    if (l.furniture.some(f => f.type === type && f.x > b.x0 && f.x < b.x1 && f.y > b.y0 && f.y < b.y1)) return null;
    return addEntry(l, type, b.cx, b.cy, 0, H);
  }
  // A bed reserves room for a bedside table on each side of its head.
  const st = sizeOf('side_table');
  const fitSize = /^bed_/.test(type) && st ? [size[0] + 2 * (st[0] + 0.04), size[1], size[2]] : size;
  const spot = (type === 'side_table' && besideBed(l, room, size, sizeOf)) || findPlacement(l, room, fitSize, sizeOf, opts)
    || (fitSize !== size ? findPlacement(l, room, size, sizeOf, opts) : null);
  if (!spot) return null;
  const e = addEntry(l, type, spot.x, spot.y, spot.rotDeg);
  // Pieces that sit on another piece.
  if (type === 'tv_unit' && sizeOf('tv')) addEntry(l, 'tv', spot.x, spot.y, spot.rotDeg, size[1] + 0.001);
  if (type === 'side_table' && sizeOf('table_lamp') && opts.lamp !== false) addEntry(l, 'table_lamp', spot.x, spot.y, spot.rotDeg, size[1] + 0.001);
  if (type === 'dining_table') addChairs(l, e, size, sizeOf);
  if (type === 'desk' && sizeOf('desk_chair')) {
    const a = spot.rotDeg * Math.PI / 180, fx = Math.sin(a), fy = Math.cos(a);
    addEntry(l, 'desk_chair', spot.x + fx * (size[2] / 2 + 0.25), spot.y + fy * (size[2] / 2 + 0.25), (spot.rotDeg + 180) % 360);
  }
  return e;
}

// Bedside tables go at the head of a bed in the room, left side first.
function besideBed(l, room, size, sizeOf) {
  const bed = [...l.furniture].reverse().find(f => /^bed_/.test(f.type) && pointInPoly(f.x, f.y, room.poly));
  if (!bed) return null;
  const bs = sizeOf(bed.type), yaw = bed.rot[1], a = yaw * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const ok = makeChecker(l, room, size[1], sizeOf);
  for (const side of [-1, 1]) {
    const lx = side * (bs[0] / 2 + size[0] / 2 + 0.04), lz = -bs[2] / 2 + size[2] / 2;
    const x = bed.x + ca * lx + sa * lz, y = bed.y - sa * lx + ca * lz;
    if (ok({ x, y, hw: size[0] / 2, hd: size[2] / 2, yawDeg: yaw })) return { x: r3(x), y: r3(y), rotDeg: yaw };
  }
  return null;
}

function addChairs(l, table, size, sizeOf) {
  const c = sizeOf('dining_chair');
  if (!c) return;
  const a = table.rot[1] * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const along = size[0] / 4, out = size[2] / 2 + c[2] / 2 - 0.05;
  for (const side of [1, -1]) for (const k of [-1, 1]) {
    // Local (k*along, side*out) -> plan; chairs face the table.
    const lx = k * along, lz = side * out;
    addEntry(l, 'dining_chair', table.x + ca * lx + sa * lz, table.y - sa * lx + ca * lz, (table.rot[1] + (side > 0 ? 180 : 0)) % 360);
  }
}

export function furnishRoom(l, room, sizeOf) {
  const placed = [], skipped = [];
  for (const spec of kitFor(room.name)) {
    const [type, mode] = spec.split('@');
    const e = placeItem(l, room, type, sizeOf, { prefer: mode === 'centre' ? 'centre' : 'wall' });
    (e ? placed : skipped).push(type);
  }
  return { placed, skipped };
}
