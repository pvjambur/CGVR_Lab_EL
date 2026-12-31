// One edit engine for the inspector, the AI assistant and the drawing scanner.
// applyOps(layout, ops, ctx) mutates a copy op by op; every op is checked and refitted
// (walls stretch, openings stay inside walls, furniture is placed without overlaps),
// and the result must pass validateLayout before it is accepted.
import { nextId, validateLayout, FLOOR_TYPES } from './schema.js';
import { moveWall, moveWalls, moveOpening, fitOpenings, setWallHeight, wallLength } from './layout-ops.js';
import { placeItem, furnishRoom } from './furnish.js';
import { findPlacement, pointInPoly, polyBounds } from './placement.js';
import { buildPlanFromRooms } from './plan-builder.js';
import { WALL_FINISHES, ITEM_FINISHES, finishKey } from './finishes.js';
import { siteOf } from './acoustics.js';
import { namedColor } from './colors.js';
import { MADE_OPS, syncStairs } from './ops-made.js';
export { COLORS, namedColor } from './colors.js';

const r3 = v => Math.round(v * 1000) / 1000;
const SIDES = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const COLOR_RE = /^#[0-9a-f]{6}$/i;

export function findRoom(l, ref) {
  if (!ref) return null;
  const s = String(ref).toLowerCase();
  return l.rooms.find(r => r.id.toLowerCase() === s)
    || l.rooms.find(r => r.name.toLowerCase() === s)
    || l.rooms.find(r => r.name.toLowerCase().includes(s) || s.includes(r.name.toLowerCase()));
}

function need(cond, msg) { if (!cond) throw new Error(msg); }

function color(c) {
  need(typeof c === 'string', 'Colour missing');
  const v = namedColor(c) || c;
  need(COLOR_RE.test(v), `Not a colour: ${c}`);
  return v.toLowerCase();
}

// Walls lying along the given side of a room (north = smallest y when northDeg is 0).
export function roomSideWalls(l, room, side) {
  const dir = SIDES[side];
  need(dir, `Side must be north, south, east or west, not ${side}`);
  const b = polyBounds(room.poly);
  const horiz = dir[1] !== 0;
  const c = horiz ? (dir[1] < 0 ? b.y0 : b.y1) : (dir[0] < 0 ? b.x0 : b.x1);
  return l.walls.filter(w => {
    const on = horiz ? Math.abs(w.a[1] - c) < 0.02 && Math.abs(w.b[1] - c) < 0.02 : Math.abs(w.a[0] - c) < 0.02 && Math.abs(w.b[0] - c) < 0.02;
    if (!on) return false;
    const lo = horiz ? Math.min(w.a[0], w.b[0]) : Math.min(w.a[1], w.b[1]);
    const hi = horiz ? Math.max(w.a[0], w.b[0]) : Math.max(w.a[1], w.b[1]);
    return hi > (horiz ? b.x0 : b.y0) + 0.05 && lo < (horiz ? b.x1 : b.y1) - 0.05;
  }).sort((p, q) => wallLength(q) - wallLength(p));
}

function roomWalls(l, room) {
  return Object.keys(SIDES).flatMap(s => roomSideWalls(l, room, s));
}

function getOpening(l, id) { const o = l.openings.find(x => x.id === id); need(o, `No door or window ${id}`); return o; }
function getWall(l, id) { const w = l.walls.find(x => x.id === id); need(w, `No wall ${id}`); return w; }
function getFurn(l, id) { const f = l.furniture.find(x => x.id === id); need(f, `No furniture ${id}`); return f; }

const OPS = {
  setColor(l, op) {
    const c = color(op.color);
    switch (op.target) {
      case 'wall': getWall(l, op.id).color = c; break;
      case 'allWalls':
        l.style = { ...l.style, wallColor: c }; delete l.style.extColor;
        for (const w of l.walls) delete w.color; for (const r of l.rooms) delete r.wallColor;
        break;
      case 'interior': l.style = { ...l.style, extColor: l.style?.extColor || l.style?.wallColor || '#e6dfd3', wallColor: c }; for (const r of l.rooms) delete r.wallColor; break;
      case 'exterior': l.style = { ...l.style, extColor: c }; break;
      case 'roomWalls': {
        const r = findRoom(l, op.id); need(r, `No room ${op.id}`); r.wallColor = c;
        // A colour set on one wall would hide the room colour, so clear it on this room's walls.
        for (const w of roomWalls(l, r)) delete w.color;
        break;
      }
      case 'floor': { const r = findRoom(l, op.id); need(r, `No room ${op.id}`); r.floorColor = c; break; }
      case 'door': case 'window': getOpening(l, op.id).color = c; break;
      case 'allDoors': l.style = { ...l.style, doorColor: c }; break;
      case 'allWindows': l.style = { ...l.style, frameColor: c }; break;
      case 'roof': l.roof = { ...l.roof, color: c }; break;
      case 'furniture': getFurn(l, op.id).color = c; break;
      default: throw new Error(`Unknown colour target ${op.target}`);
    }
  },
  // Material of a wall surface: plaster, brick, stone, concrete, woodPanel, tile, marble, metal, wallpaper.
  setTexture(l, op) {
    const t = finishKey(op.texture); need(t, `Wall finish must be one of ${Object.keys(WALL_FINISHES).join(', ')}`);
    const c = op.color ? color(op.color) : null, drop = !c && WALL_FINISHES[t].natural;
    const put = (o, tk, ck) => { o[tk] = t; if (c) o[ck] = c; else if (drop) delete o[ck]; };
    l.style = { ...l.style };
    switch (op.target || 'allWalls') {
      case 'wall': put(getWall(l, op.id), 'texture', 'color'); break;
      case 'roomWalls': { const r = findRoom(l, op.id); need(r, `No room ${op.id}`); put(r, 'wallTexture', 'wallColor'); for (const w of roomWalls(l, r)) { delete w.texture; delete w.color; } break; }
      case 'exterior': put(l.style, 'extTexture', 'extColor'); if (drop && l.style.wallColor) l.style.extColor = '#ffffff'; break;
      case 'interior': l.style.extTexture = l.style.extTexture || l.style.wallTexture || 'plaster'; put(l.style, 'wallTexture', 'wallColor'); for (const r of l.rooms) { delete r.wallTexture; delete r.wallColor; } break;
      case 'allWalls':
        put(l.style, 'wallTexture', 'wallColor'); delete l.style.extTexture; delete l.style.extColor;
        for (const w of l.walls) { delete w.texture; delete w.color; } for (const r of l.rooms) { delete r.wallTexture; delete r.wallColor; }
        break;
      default: throw new Error(`Unknown wall target ${op.target}`);
    }
  },
  // Surface of a furniture piece: real metal, fabric, glass and so on.
  setFinish(l, op) { need(ITEM_FINISHES.includes(op.finish), `Furniture finish must be one of ${ITEM_FINISHES.join(', ')}`); const f = getFurn(l, op.id); f.finish = op.finish; if (op.color) f.color = color(op.color); else delete f.color; },
  // Street and glazing for the noise simulation.
  setSite(l, op) {
    const s = siteOf(l);
    for (const k of ['road', 'side', 'trees', 'glazing']) if (op[k]) s[k] = String(op[k]);
    if (op.distance != null) s.distance = r3(Number(op.distance));
    l.site = s;
  },
  clearColor(l, op) {
    if (op.target === 'furniture') delete getFurn(l, op.id).color;
    else if (op.target === 'wall') { const w = getWall(l, op.id); delete w.color; delete w.texture; }
    else if (op.target === 'roomWalls') { const r = findRoom(l, op.id); if (r) { delete r.wallColor; delete r.wallTexture; } }
    else if (op.target === 'floor') { const r = findRoom(l, op.id); if (r) delete r.floorColor; }
    else if (op.target === 'door' || op.target === 'window') delete getOpening(l, op.id).color;
  },
  setFloor(l, op) { const r = findRoom(l, op.room); need(r, `No room ${op.room}`); need(FLOOR_TYPES.includes(op.floor), `Floor must be one of ${FLOOR_TYPES.join(', ')}`); r.floor = op.floor; },
  renameRoom(l, op) { const r = findRoom(l, op.room); need(r, `No room ${op.room}`); r.name = String(op.name).slice(0, 40); },
  moveWall(l, op) { getWall(l, op.wall); need(Math.abs(op.by) <= 6, 'Move a wall at most 6 m at a time'); moveWall(l, op.wall, Number(op.by)); },
  resizeRoom(l, op) {
    const r = findRoom(l, op.room); need(r, `No room ${op.room}`);
    const walls = roomSideWalls(l, r, op.side);
    need(walls.length, `Room ${r.name} has no wall on its ${op.side} side`);
    const w = walls[0], len = wallLength(w);
    // Walls move along the first wall's normal (-uy, ux); convert "grow outwards" to that sign.
    const n = [-(w.b[1] - w.a[1]) / len, (w.b[0] - w.a[0]) / len], d = SIDES[op.side];
    need(Math.abs(op.by) <= 6, 'Resize a room by at most 6 m at a time');
    moveWalls(l, walls.map(x => x.id), Number(op.by) * Math.sign(n[0] * d[0] + n[1] * d[1]));
  },
  setWallThickness(l, op) { const w = getWall(l, op.wall); need(op.t >= 0.08 && op.t <= 0.4, 'Thickness must be 0.08 to 0.4 m'); w.t = r3(op.t); },
  setWallHeight(l, op) { setWallHeight(l, Number(op.height)); },
  addOpening(l, op) {
    const kind = op.kind || 'window';
    need(['door', 'window', 'opening'].includes(kind), `Unknown opening kind ${kind}`);
    let w = op.wall && getWall(l, op.wall);
    const room = findRoom(l, op.room);
    if (!w) { need(room && op.side, 'Give a wall id, or a room and side'); w = roomSideWalls(l, room, op.side)[0]; need(w, `No wall on the ${op.side} of ${room.name}`); }
    const width = Number(op.width) || (kind === 'door' ? 0.9 : 1.2);
    const id = nextId(l, kind === 'door' ? 'D' : kind === 'window' ? 'N' : 'O');
    const o = { id, wall: w.id, kind, offset: r3(op.offset ?? wallLength(w) / 2), width, height: Number(op.height) || (kind === 'window' ? 1.2 : 2.1), sill: Number(op.sill ?? (kind === 'window' ? 0.9 : 0)) };
    if (kind === 'door') { o.hinge = 'start'; o.swingInto = (room || l.rooms[0]).id; o.label = op.label || 'Door'; }
    l.openings.push(o);
    const removed = fitOpenings(l);
    need(!removed.includes(id), `No room for a ${width} m ${kind} on wall ${w.id}`);
    return id;
  },
  moveOpening(l, op) {
    need(op.offset === undefined || op.offset >= 0, "offset is measured from the wall start and cannot be negative; use \"by\" for a relative move");
    const o = getOpening(l, op.id);
    const target = op.offset != null ? Number(op.offset) : o.offset + Number(op.by || 0);
    need(moveOpening(l, op.id, target), `Cannot move ${op.id} there`);
  },
  resizeOpening(l, op) {
    const o = getOpening(l, op.id);
    if (op.width != null) o.width = r3(Number(op.width));
    if (op.height != null) o.height = r3(Number(op.height));
    if (op.sill != null) o.sill = r3(Number(op.sill));
    const removed = fitOpenings(l);
    need(!removed.includes(o.id), `${o.id} no longer fits its wall`);
  },
  removeOpening(l, op) { getOpening(l, op.id); l.openings = l.openings.filter(o => o.id !== op.id); },
  addFurniture(l, op, ctx) {
    need(ctx.sizeOf(op.type), `Unknown furniture type ${op.type}`);
    if (op.x != null && op.y != null) {
      const id = nextId(l, 'F');
      l.furniture.push({ id, type: op.type, x: r3(op.x), y: r3(op.y), elev: r3(op.elev || 0), rot: [0, Number(op.rotDeg) || 0, 0], scale: [1, 1, 1] });
      return id;
    }
    const room = findRoom(l, op.room) || l.rooms[0];
    need(room, 'No room to put it in');
    const e = placeItem(l, room, op.type, ctx.sizeOf, { prefer: op.centre ? 'centre' : 'wall', lamp: false });
    need(e, `No free space for ${op.type} in ${room.name}`);
    return e.id;
  },
  moveFurniture(l, op, ctx) {
    const f = getFurn(l, op.id);
    if (op.room) {
      const room = findRoom(l, op.room); need(room, `No room ${op.room}`);
      const spot = findPlacement(l, room, ctx.sizeOf(f.type), ctx.sizeOf, { ignoreId: f.id });
      need(spot, `No free space for ${f.type} in ${room.name}`);
      Object.assign(f, { x: spot.x, y: spot.y }); f.rot = [0, spot.rotDeg, 0];
    }
    if (op.x != null) f.x = r3(op.x);
    if (op.y != null) f.y = r3(op.y);
    if (op.by) { f.x = r3(f.x + op.by[0]); f.y = r3(f.y + op.by[1]); }
    if (op.rotDeg != null) f.rot = [f.rot?.[0] || 0, Number(op.rotDeg), f.rot?.[2] || 0];
  },
  removeFurniture(l, op, ctx) {
    const f = getFurn(l, op.id), size = ctx.sizeOf(f.type) || [0.4, 0.4, 0.4];
    // Things standing on it (a TV on its unit, a lamp on a table) would be left in mid-air.
    const rides = g => g.id !== f.id && g.elev > 0.2 && Math.abs(g.elev - (f.elev + size[1])) < 0.06 && Math.hypot(g.x - f.x, g.y - f.y) < Math.max(size[0], size[2]) / 2;
    l.furniture = l.furniture.filter(g => g.id !== f.id && !rides(g));
  },
  furnishRoom(l, op, ctx) { const r = findRoom(l, op.room); need(r, `No room ${op.room}`); return furnishRoom(l, r, ctx.sizeOf).placed.length; },
  clearRoom(l, op) {
    const r = findRoom(l, op.room); need(r, `No room ${op.room}`);
    l.furniture = l.furniture.filter(f => !pointInPoly(f.x, f.y, r.poly));
  },
  setRoof(l, op) {
    const roof = { ...l.roof };
    if (op.style) { need(['hip', 'flat', 'none'].includes(op.style), 'Roof style must be hip, flat or none'); roof.style = op.style; }
    if (op.color) roof.color = color(op.color);
    if (op.pitchDeg != null) { need(op.pitchDeg >= 10 && op.pitchDeg <= 50, 'Roof pitch must be 10 to 50 degrees'); roof.pitchDeg = Number(op.pitchDeg); }
    l.roof = roof;
  },
  addLight(l, op) {
    const r = findRoom(l, op.room); need(r, `No room ${op.room}`);
    const b = polyBounds(r.poly);
    const id = nextId(l, 'L');
    l.lights.push({ id, room: r.id, x: r3(op.x ?? b.cx), y: r3(op.y ?? b.cy), h: r3(l.defaults.wallHeight - 0.45), intensity: 20, color: op.color ? color(op.color) : '#ffd6a0', on: true });
    return id;
  },
  setLight(l, op) {
    const lt = l.lights.find(x => x.id === op.id); need(lt, `No light ${op.id}`);
    if (op.on != null) lt.on = !!op.on;
    if (op.color) lt.color = color(op.color);
    if (op.intensity != null) lt.intensity = Math.max(0, Math.min(60, Number(op.intensity)));
  },
  rename(l, op) { l.name = String(op.name).slice(0, 40); },
  newLayout(l, op, ctx) {
    const next = buildPlanFromRooms(op);
    for (const k of Object.keys(l)) delete l[k];
    Object.assign(l, next);
    if (op.furnish !== false) for (const r of l.rooms) furnishRoom(l, r, ctx.sizeOf);
  },
};

Object.assign(OPS, MADE_OPS);
export const OP_NAMES = Object.keys(OPS);

// Apply ops to a copy. Returns { ok, layout, errors, results }. Nothing is changed
// unless every op succeeds and the final layout validates.
export function applyOps(layout, ops, ctx) {
  const l = structuredClone(layout);
  const results = [];
  for (const [i, op] of ops.entries()) {
    const fn = OPS[op?.op];
    if (!fn) return { ok: false, errors: [`Step ${i + 1}: unknown operation "${op?.op}"`] };
    try { results.push(fn(l, op, ctx) ?? null); }
    catch (e) { return { ok: false, errors: [`Step ${i + 1} (${op.op}): ${e.message}`] }; }
  }
  syncStairs(l);
  const v = validateLayout(l, ctx.catalog);
  if (v.errors.length) return { ok: false, errors: v.errors };
  return { ok: true, layout: l, results, warnings: v.warnings };
}
