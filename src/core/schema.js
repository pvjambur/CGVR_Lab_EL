import { FINISH_KEYS, ITEM_FINISHES } from './finishes.js';
import { TRAFFIC, GLAZING, TREE_BELT } from './acoustics.js';
import { TINTS, GRILLES } from './glazing.js';
import { isMade, specOf } from './maker.js';
import { PARTS, floors, MAX_STOREYS } from './storeys.js';

export const FLOOR_TYPES       = ['wood', 'tileLarge', 'tileSmall', 'tileMatte', 'marble', 'concrete', 'terracotta'];
export const OPENING_KINDS     = ['door', 'window', 'opening'];
export const PRIMITIVE_TYPES   = ['prim_cube', 'prim_sphere', 'prim_cylinder'];
export const PRIMITIVE_MATERIALS = ['wood', 'marble', 'metal', 'glass', 'fabric', 'terracotta'];

export function createEmptyLayout() {
  return {
    version: 1,
    name: 'New layout',
    units: 'm',
    northDeg: 0,
    location: { label: 'Bengaluru', lat: 12.9716, lon: 77.5946, utcOffsetMin: 330 },
    defaults: { wallHeight: 3.0, extT: 0.23, intT: 0.115, doorHeight: 2.1 },
    plan: { image: null, pxPerM: 80, originPx: [0, 0] },
    spawn: { x: 0, y: 0, yawDeg: 0 },
    walls: [], openings: [], rooms: [], lights: [], furniture: [],
  };
}

export function nextId(l, prefix) {
  let max = 0;
  for (const coll of floors(l).flatMap(s => PARTS.map(k => s[k]))) {
    for (const item of coll) {
      if (item.id.startsWith(prefix)) {
        const n = parseInt(item.id.slice(prefix.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    }
  }
  return prefix + (max + 1);
}

function polyArea(poly) {
  let area = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  return Math.abs(area / 2);
}

function pointInPoly(px, py, poly) {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

export function validateLayout(l, catalog) {
  const errors = [], warnings = [];

  // Every other floor is checked the same way as the active one.
  if (l.storeys) {
    if (l.storeys.length + 1 > MAX_STOREYS) errors.push(`At most ${MAX_STOREYS} floors`);
    if (new Set(floors(l).map(s => s.level)).size !== l.storeys.length + 1) errors.push('Two floors share one level');
    for (const s of l.storeys) {
      if (PARTS.some(k => !Array.isArray(s[k]))) { errors.push(`Floor ${s.level} is incomplete`); return { ok: false, errors, warnings }; }
      const v = validateLayout({ ...l, ...s, storeys: undefined }, catalog); errors.push(...v.errors.map(e => `Floor ${s.level}: ${e}`)); warnings.push(...v.warnings);
    }
  }
  if (l.version !== 1) errors.push('Layout version must be 1');

  // unique ids across all collections
  const seen = new Set();
  for (const coll of floors(l).flatMap(s => PARTS.map(k => s[k]))) {
    for (const x of coll) {
      if (seen.has(x.id)) errors.push(`Duplicate id ${x.id}`);
      seen.add(x.id);
    }
  }

  const wallSet  = new Set(l.walls.map(w => w.id));
  const roomSet  = new Set(l.rooms.map(r => r.id));
  const wallById = Object.fromEntries(l.walls.map(w => [w.id, w]));
  const validTypes = new Set([...catalog.items.map(i => i.type), ...PRIMITIVE_TYPES]);

  // walls
  for (const w of l.walls) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (len < 0.3)
      errors.push(`Wall ${w.id} is too short (${len.toFixed(3)} m, min 0.3)`);
    if (w.t < 0.08 || w.t > 0.4)
      errors.push(`Wall ${w.id} thickness ${w.t} is outside 0.08–0.4`);
  }

  // group openings by wall for overlap/fit checks
  const openingsByWall = new Map();
  for (const o of l.openings) {
    if (!OPENING_KINDS.includes(o.kind))
      errors.push(`Opening ${o.id} has unknown kind "${o.kind}"`);
    if (!wallSet.has(o.wall)) {
      errors.push(`Opening ${o.id} references unknown wall ${o.wall}`);
    } else {
      if (!openingsByWall.has(o.wall)) openingsByWall.set(o.wall, []);
      openingsByWall.get(o.wall).push(o);
    }
    if (o.tint && !(o.tint in TINTS)) errors.push(`Window ${o.id} has unknown glass tint "${o.tint}"`);
    if (o.grille && !(o.grille in GRILLES)) errors.push(`Window ${o.id} has unknown grille "${o.grille}"`);
    if (o.kind === 'door') {
      if (!o.hinge)
        errors.push(`Door ${o.id} missing hinge`);
      if (!o.swingInto)
        errors.push(`Door ${o.id} missing swingInto`);
      else if (!roomSet.has(o.swingInto))
        errors.push(`Door ${o.id} swingInto references unknown room ${o.swingInto}`);
      if (typeof o.width === 'number' && o.width < 0.7)
        errors.push(`Door ${o.id} width ${o.width} m is under the 0.7 m minimum`);
    }
  }

  // opening fit and overlap per wall
  for (const [wallId, ops] of openingsByWall) {
    const w = wallById[wallId];
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const sorted = [...ops].sort((a, b) => a.offset - b.offset);
    for (const o of sorted) {
      const u0 = o.offset - o.width / 2, u1 = o.offset + o.width / 2;
      if (u0 < 0.05 - 1e-9)
        errors.push(`Opening ${o.id} extends past the start of wall ${wallId} (u0=${u0.toFixed(3)}, min 0.05)`);
      if (u1 > len - 0.05 + 1e-9)
        errors.push(`Opening ${o.id} extends past the end of wall ${wallId} (u1=${u1.toFixed(3)}, max ${(len - 0.05).toFixed(3)})`);
    }
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1], curr = sorted[i];
      if (curr.offset - curr.width / 2 < prev.offset + prev.width / 2 - 1e-9)
        errors.push(`Opening ${curr.id} overlaps ${prev.id} on wall ${wallId}`);
    }
  }

  // rooms
  for (const r of l.rooms) {
    if (!FLOOR_TYPES.includes(r.floor))
      errors.push(`Room ${r.id} has unknown floor type "${r.floor}"`);
    if (!r.poly || r.poly.length < 3)
      errors.push(`Room ${r.id} polygon has fewer than 3 vertices`);
    else if (polyArea(r.poly) < 0.5)
      errors.push(`Room ${r.id} area is too small (< 0.5 m²)`);
  }

  // lights
  for (const lt of l.lights) {
    if (!roomSet.has(lt.room))
      errors.push(`Light ${lt.id} references unknown room ${lt.room}`);
    if (lt.switch && !wallSet.has(lt.switch.wall))
      errors.push(`Light ${lt.id} switch references unknown wall ${lt.switch.wall}`);
    const room = l.rooms.find(r => r.id === lt.room);
    if (room && !pointInPoly(lt.x, lt.y, room.poly))
      warnings.push(`Light ${lt.id} position is outside room ${lt.room}`);
  }

  // finishes and street
  const finish = (v, who) => { if (v && !FINISH_KEYS.includes(v)) errors.push(`${who} has unknown wall finish "${v}"`); };
  for (const r of l.rooms) finish(r.wallTexture, `Room ${r.id}`);
  for (const w of l.walls) finish(w.texture, `Wall ${w.id}`);
  finish(l.style?.wallTexture, 'House'); finish(l.style?.extTexture, 'Outside');
  if (l.style?.glassTint && !(l.style.glassTint in TINTS)) errors.push(`Unknown glass tint "${l.style.glassTint}"`);
  if (l.site) {
    const s = l.site;
    if (s.road && !(s.road in TRAFFIC)) errors.push(`Unknown road type "${s.road}"`);
    if (s.glazing && !(s.glazing in GLAZING)) errors.push(`Unknown glazing "${s.glazing}"`);
    if (s.trees && !(s.trees in TREE_BELT)) errors.push(`Unknown tree setting "${s.trees}"`);
    if (s.side && !['north', 'south', 'east', 'west'].includes(s.side)) errors.push(`Unknown road side "${s.side}"`);
    if (s.distance != null && !(s.distance >= 3 && s.distance <= 60)) errors.push('Road distance must be 3 to 60 m');
  }

  // furniture
  for (const f of l.furniture) {
    if (f.finish && !ITEM_FINISHES.includes(f.finish)) errors.push(`Furniture ${f.id} has unknown finish "${f.finish}"`);
    if (isMade(f.type) ? !specOf(f.type) : !validTypes.has(f.type))
      errors.push(`Furniture ${f.id} has unknown type "${f.type}"`);
    if (f.scale) {
      for (const s of f.scale) {
        if (s < 0.25 || s > 3)
          errors.push(`Furniture ${f.id} scale component ${s} is outside 0.25–3`);
      }
    }
    if (PRIMITIVE_TYPES.includes(f.type) && f.material && !PRIMITIVE_MATERIALS.includes(f.material))
      errors.push(`Furniture ${f.id} has unknown primitive material "${f.material}"`);
    if (!l.rooms.some(r => pointInPoly(f.x, f.y, r.poly)))
      warnings.push(`Furniture ${f.id} (${f.type}) is outside every room`);
  }

  return { ok: errors.length === 0, errors, warnings };
}
