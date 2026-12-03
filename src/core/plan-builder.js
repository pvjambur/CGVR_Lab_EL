// Room rectangles -> a complete, valid layout (walls, openings, rooms, lights, spawn).
// Used by "Scan a drawing" and by AI prompts like "make a 3 bedroom house".
//
// 1. Snap: room edges within 0.3 m of each other are merged to one coordinate, so a
//    slightly wobbly sketch or a vision read-out still shares walls exactly.
// 2. Walls: every room edge lies on a horizontal or vertical line. On each line the
//    covered intervals are cut at every edge end point; each piece is labelled with
//    the rooms on its two sides; neighbouring pieces with the same label merge.
//    A piece with "outside" on one side is exterior (0.23 m), else interior (0.115 m).
// 3. Doors connect every room to the largest public room with a spanning tree over
//    shared walls (unless doors are given); the main door goes on an exterior wall.
// 4. Windows on the longest exterior wall of each room; lights at room centres.
import { createEmptyLayout } from './schema.js';
import { fitOpenings } from './layout-ops.js';

const SNAP_TOL = 0.3;
const r3 = v => Math.round(v * 1000) / 1000;
const q05 = v => Math.round(v / 0.05) * 0.05;
const PUBLIC = /living|hall|lounge|family|drawing|foyer|lobby|corridor|passage|dining/i;
const WET = /bath|toilet|wc|powder|wash/i;
const PRIVATE = /bed|bath|toilet|wc|kitchen|store|study|pooja|utility/i;

function cluster(vals) {
  const s = [...vals].sort((a, b) => a - b), map = new Map();
  let group = [];
  const flush = () => { const m = q05(group.reduce((a, b) => a + b, 0) / group.length); for (const v of group) map.set(v, m); group = []; };
  for (const v of s) { if (group.length && v - group[group.length - 1] > SNAP_TOL) flush(); group.push(v); }
  if (group.length) flush();
  return map;
}

export function snapRooms(rooms) {
  const xs = cluster(rooms.flatMap(r => [r.x, r.x + r.w]));
  const ys = cluster(rooms.flatMap(r => [r.y, r.y + r.h]));
  return rooms.map(r => {
    const x0 = xs.get(r.x), x1 = xs.get(r.x + r.w), y0 = ys.get(r.y), y1 = ys.get(r.y + r.h);
    return { ...r, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
  }).filter(r => r.x1 - r.x0 >= 0.9 && r.y1 - r.y0 >= 0.9);
}

const roomAt = (rects, x, y) => rects.findIndex(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);

function buildWalls(rects, extT, intT) {
  const lines = new Map(); // key 'h:y' or 'v:x' -> list of [lo, hi]
  const add = (k, lo, hi) => { if (!lines.has(k)) lines.set(k, []); lines.get(k).push([lo, hi]); };
  for (const r of rects) {
    add('h:' + r.y0, r.x0, r.x1); add('h:' + r.y1, r.x0, r.x1);
    add('v:' + r.x0, r.y0, r.y1); add('v:' + r.x1, r.y0, r.y1);
  }
  const pieces = [];
  for (const [key, ivs] of lines) {
    const horiz = key[0] === 'h', c = parseFloat(key.slice(2));
    const cuts = [...new Set(ivs.flat())].sort((a, b) => a - b);
    let cur = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const lo = cuts[i], hi = cuts[i + 1], m = (lo + hi) / 2;
      if (!ivs.some(([a, b]) => a <= m && b >= m)) { if (cur) pieces.push(cur); cur = null; continue; }
      const p1 = horiz ? [m, c - 0.05] : [c - 0.05, m], p2 = horiz ? [m, c + 0.05] : [c + 0.05, m];
      const sides = [roomAt(rects, ...p1), roomAt(rects, ...p2)];
      const sig = sides.join(',');
      if (cur && cur.sig === sig && Math.abs(cur.hi - lo) < 1e-9) cur.hi = hi;
      else { if (cur) pieces.push(cur); cur = { horiz, c, lo, hi, sig, sides }; }
    }
    if (cur) pieces.push(cur);
  }
  return pieces.filter(p => p.hi - p.lo >= 0.3).map((p, i) => ({
    id: 'W' + (i + 1),
    a: p.horiz ? [r3(p.lo), r3(p.c)] : [r3(p.c), r3(p.lo)],
    b: p.horiz ? [r3(p.hi), r3(p.c)] : [r3(p.c), r3(p.hi)],
    t: p.sides.includes(-1) ? extT : intT,
    _sides: p.sides, _len: p.hi - p.lo,
  }));
}

function doorBetween(walls, rects, ia, ib) {
  const cand = walls.filter(w => w._sides.includes(ia) && w._sides.includes(ib) && w._len >= 1.0);
  return cand.sort((p, q) => q._len - p._len)[0] || null;
}

function makeDoor(id, wall, rects, ia, ib, names, isMain) {
  const nameA = ia >= 0 ? names[ia] : '', nameB = ib >= 0 ? names[ib] : '';
  let width = isMain ? 1.0 : (WET.test(nameA) || WET.test(nameB) ? 0.8 : 0.9);
  width = Math.min(width, wall._len - 0.3);
  // Swing into the private room (bedroom, bath), or into the house for the main door.
  let into = ib;
  if (isMain) into = ia >= 0 ? ia : ib;
  else if (PRIVATE.test(nameA) && !PRIVATE.test(nameB)) into = ia;
  else if (!PRIVATE.test(nameA) && !PRIVATE.test(nameB)) into = rectArea(rects[ia]) < rectArea(rects[ib]) ? ia : ib;
  const offset = Math.min(wall._len / 2, 0.3 + width / 2);
  return {
    id, wall: wall.id, kind: 'door', offset: r3(offset), width: r3(width), height: 2.1, sill: 0,
    hinge: 'start', swingInto: 'R' + (into + 1), label: isMain ? 'Main door' : `${names[into]} door`,
  };
}
const rectArea = r => (r.x1 - r.x0) * (r.y1 - r.y0);

export function buildPlanFromRooms(spec) {
  const L = createEmptyLayout();
  L.name = spec.name || 'Scanned plan';
  const rects = snapRooms(spec.rooms || []);
  if (!rects.length) throw new Error('No rooms large enough to build (each side must be at least 0.9 m)');
  const names = rects.map(r => r.name || 'Room');
  const { extT, intT, wallHeight: H } = L.defaults;
  const walls = buildWalls(rects, extT, intT);
  L.rooms = rects.map((r, i) => ({ id: 'R' + (i + 1), name: names[i], poly: [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(p => p.map(r3)), floor: r.floor || (WET.test(names[i]) ? 'tileSmall' : /kitchen/i.test(names[i]) ? 'tileMatte' : /living|hall|dining/i.test(names[i]) ? 'tileLarge' : 'wood') }));

  // Doors: given pairs, else a spanning tree from the hub over shared walls.
  const idx = n => { const k = names.findIndex(x => x.toLowerCase() === String(n).toLowerCase()); return k >= 0 ? k : names.findIndex(x => x.toLowerCase().includes(String(n).toLowerCase())); };
  let hub = rects.map((r, i) => i).sort((a, b) => (PUBLIC.test(names[b]) - PUBLIC.test(names[a])) || rectArea(rects[b]) - rectArea(rects[a]))[0];
  const pairs = [];
  if (spec.doors?.length) {
    for (const d of spec.doors) {
      const [a, b] = d.between || [];
      const ia = idx(a), ib = /outside|exterior|entrance/i.test(b) ? -1 : idx(b);
      if (ia >= 0 && (ib >= 0 || ib === -1)) pairs.push([ia, ib]);
    }
  } else {
    const seen = new Set([hub]), queue = [hub];
    while (queue.length) {
      const a = queue.shift();
      const nbrs = rects.map((_, b) => b).filter(b => !seen.has(b) && doorBetween(walls, rects, a, b))
        .sort((p, q) => PUBLIC.test(names[q]) - PUBLIC.test(names[p]));
      for (const b of nbrs) { seen.add(b); queue.push(b); pairs.push([a, b]); }
    }
    pairs.push([hub, -1]);
  }
  let dn = 0;
  for (const [a, b] of pairs) {
    const w = doorBetween(walls, rects, a, b);
    if (!w) continue;
    const isMain = b === -1;
    if (isMain && L.openings.some(o => o.label === 'Main door')) continue;
    L.openings.push(makeDoor('D' + (++dn), w, rects, a, b, names, isMain));
  }
  if (!L.openings.some(o => o.label === 'Main door')) {
    // Fall back to any room with an exterior wall.
    for (let i = 0; i < rects.length && !L.openings.some(o => o.label === 'Main door'); i++) {
      const w = doorBetween(walls, rects, i, -1);
      if (w) { hub = i; L.openings.push(makeDoor('D' + (++dn), w, rects, i, -1, names, true)); }
    }
  }

  // Windows: longest free exterior wall of each room.
  let wn = 0;
  rects.forEach((r, i) => {
    const ext = walls.filter(w => w._sides.includes(i) && w._sides.includes(-1)).sort((p, q) => q._len - p._len);
    const wet = WET.test(names[i]);
    const count = wet ? 1 : rectArea(r) > 15 ? 2 : 1;
    for (const w of ext.slice(0, count)) {
      const used = L.openings.filter(o => o.wall === w.id).reduce((s, o) => s + o.width + 0.3, 0);
      const width = Math.min(wet ? 0.6 : 1.5, w._len - used - 0.4);
      if (width < 0.5) continue;
      L.openings.push({ id: 'N' + (++wn), wall: w.id, kind: 'window', offset: r3(used ? w._len - 0.25 - width / 2 : w._len / 2), width: r3(width), height: wet ? 0.6 : 1.2, sill: wet ? 1.5 : 0.9 });
    }
  });

  L.walls = walls.map(({ _sides, _len, ...w }) => w);
  fitOpenings(L);

  // One ceiling light per room, switch beside the room's door.
  L.lights = rects.map((r, i) => {
    const lt = { id: 'L' + (i + 1), room: 'R' + (i + 1), x: r3((r.x0 + r.x1) / 2), y: r3((r.y0 + r.y1) / 2), h: r3(H - 0.45), intensity: WET.test(names[i]) ? 12 : 20, color: WET.test(names[i]) ? '#f4f8ff' : '#ffd6a0', on: false };
    const d = L.openings.find(o => o.kind === 'door' && o.swingInto === lt.room);
    if (d) {
      const w = L.walls.find(x => x.id === d.wall), len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      const off = d.offset + d.width / 2 + 0.2;
      if (off < len - 0.1) lt.switch = { wall: w.id, offset: r3(off) };
    }
    return lt;
  });

  // Spawn 1.5 m outside the main door, facing it.
  const main = L.openings.find(o => o.label === 'Main door');
  if (main) {
    const w = L.walls.find(x => x.id === main.wall), len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const ux = (w.b[0] - w.a[0]) / len, uy = (w.b[1] - w.a[1]) / len;
    const cx = w.a[0] + ux * main.offset, cy = w.a[1] + uy * main.offset;
    let nx = -uy, ny = ux;
    if (roomAt(rects, cx + nx * 0.5, cy + ny * 0.5) >= 0) { nx = -nx; ny = -ny; }
    L.spawn = { x: r3(cx + nx * 1.5), y: r3(cy + ny * 1.5), yawDeg: Math.round(Math.atan2(nx, ny) * 180 / Math.PI) };
  } else {
    L.spawn = { x: r3((rects[0].x0 + rects[0].x1) / 2), y: r3((rects[0].y0 + rects[0].y1) / 2), yawDeg: 0 };
  }
  return L;
}
