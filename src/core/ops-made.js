// Edit operations for made-to-size pieces, stairs, floors and window glass.
import { nextId } from './schema.js';
import { polyBounds, pointInPoly, findPlacement, quadsOverlap, rectCorners } from './placement.js';
import { isMade, specOf, toType, madeInfo, KINDS } from './maker.js';
import { describe } from './describe.js';
import { furnishRoom } from './furnish.js';
import { wallFrame } from './geometry.js';
import { TINTS, GRILLES, tintFrom } from './glazing.js';
import { atLevel, floors, levelOf, stairQuads, storeyHeight, MAX_STOREYS, PARTS, quadOf, stairsIn } from './storeys.js';

const r3 = v => Math.round(v * 1000) / 1000;
const need = (c, m) => { if (!c) throw new Error(m); };
const roomOf = (l, ref) => { const s = String(ref || '').toLowerCase(); return s ? l.rooms.find(r => r.id.toLowerCase() === s) || l.rooms.find(r => r.name.toLowerCase() === s) || l.rooms.find(r => r.name.toLowerCase().includes(s)) : null; };
const replace = (l, next) => { const n = { ...next }; for (const k of Object.keys(l)) delete l[k]; Object.assign(l, n); };
const area = r => { const b = polyBounds(r.poly); return (b.x1 - b.x0) * (b.y1 - b.y0); };
const add = (l, type, x, y, rotDeg = 0, elev = 0) => { const e = { id: nextId(l, 'F'), type, x: r3(x), y: r3(y), elev: r3(elev), rot: [0, rotDeg, 0], scale: [1, 1, 1] }; l.furniture.push(e); return e; };
const LOOSE = /^(coffee_table|rug|plant|armchair|floor_lamp|side_table|table_lamp|make:(carpet|planter|stool|lamp|table))/;

// Does a wall of this floor pass through the quad?
const wallCuts = (walls, quad) => walls.some(w => { const f = wallFrame(w), m = f.len / 2; return quadsOverlap(rectCorners({ x: f.ax + f.ux * m, y: f.az + f.uz * m, hw: f.len / 2, hd: w.t / 2, yawDeg: Math.atan2(-f.uz, f.ux) * 180 / Math.PI }), quad, 0.02); });

export function placeStairs(l, ctx, { shape, room, width } = {}) {
  const S = storeyHeight(l), above = floors(l).find(q => q.level === levelOf(l) + 1);
  const rooms = room ? [room] : [...l.rooms].sort((a, b) => (/living|hall|lounge|dining/i.test(b.name) - /living|hall|lounge|dining/i.test(a.name)) || area(b) - area(a));
  const shapes = shape ? [shape] : ['u', 'l', 'spiral'];
  for (const clear of [0, 1, 2]) for (const r of rooms) {
    if (/bath|toilet|wc/i.test(r.name) && !room) continue;
    // Second round: small loose pieces may make way. Third: the room is laid out again around the stairs.
    const goes = f => pointInPoly(f.x, f.y, r.poly) && !/^ceiling|^make:(stairs|column|beam)/.test(f.type) && (clear === 2 || LOOSE.test(f.type));
    if (clear === 2 && /kitchen/i.test(r.name) && !room) continue;
    const trial = clear ? { ...l, furniture: l.furniture.filter(f => !goes(f)) } : l;
    for (const s of shapes) for (const f of width ? [width] : [0.9, 0.8]) {
      const type = toType({ kind: 'stairs', s, h: S, f }), q = specOf(type), both = s === 'straight' || s === 'l', front = 0.75;
      // Reserve standing room at the foot (and at the far end for stairs that leave there).
      const spot = findPlacement(trial, r, [q.w + (s === 'l' ? 0.7 : 0), 2.4, q.d + front * (s === 'straight' ? 2 : 1)], ctx.sizeOf, both ? { prefer: 'centre' } : {}); if (!spot) continue;
      const a = spot.rotDeg * Math.PI / 180, back = s === 'straight' ? 0 : front / 2, side = s === 'l' ? 0.35 : 0, x = spot.x - Math.sin(a) * back + Math.cos(a) * side, y = spot.y - Math.cos(a) * back - Math.sin(a) * side;
      const entry = { type, x, y, rot: [0, spot.rotDeg, 0] }, quad = quadOf(entry, [q.w, q.h, q.d]);
      if (above && wallCuts(above.walls, quad)) continue;
      const moved = clear === 2 ? l.furniture.filter(goes) : clear ? l.furniture.filter(g => LOOSE.test(g.type) && quadsOverlap(quadOf(g, ctx.sizeOf(g.type) || [0.4, 0, 0.4]), quadOf(entry, [q.w, 1, q.d + 0.6]), 0.01)) : [];
      l.furniture = l.furniture.filter(g => !moved.some(m => m === g || Math.hypot(m.x - g.x, m.y - g.y) < 0.05));
      if (above) above.furniture = above.furniture.filter(g => !quadsOverlap(quadOf(g, ctx.sizeOf(g.type) || [0.4, 0, 0.4]), quad, 0.01) || /^ceiling/.test(g.type));
      const e = add(l, type, x, y, spot.rotDeg);
      if (clear === 2) furnishRoom(l, r, ctx.sizeOf);
      return e;
    }
  }
  return null;
}

function copyFloor(l, from) {
  const map = new Map(), next = { level: from.level + 1, walls: [], openings: [], rooms: [], lights: [], furniture: [] }, pre = { walls: 'W', rooms: 'R', openings: '', lights: 'L' };
  const max = {}; for (const f of floors(l)) for (const k of PARTS) for (const o of f[k]) { const p = o.id.replace(/\d+$/, ''), n = parseInt(o.id.slice(p.length), 10); max[p] = Math.max(max[p] || 0, n || 0); }
  const id = p => p + (max[p] = (max[p] || 0) + 1);
  for (const w of from.walls) { const c = { ...structuredClone(w), id: id(pre.walls) }; map.set(w.id, c.id); next.walls.push(c); }
  let bed = Math.max(1, ...floors(l).flatMap(f => f.rooms).map(r => +(/bed\D*(\d+)/i.exec(r.name)?.[1] || 0))), bath = 0;
  for (const r of from.rooms) {
    const c = { ...structuredClone(r), id: id(pre.rooms) }; map.set(r.id, c.id);
    if (/living|hall|dining/i.test(r.name)) c.name = 'Family Lounge'; else if (/kitchen/i.test(r.name)) { c.name = 'Study'; c.floor = 'wood'; } else if (/bath|toilet|wc/i.test(r.name)) c.name = `Upper Bath ${++bath}`; else if (/bed/i.test(r.name)) c.name = `Bedroom ${++bed}`; else c.name = `Upper ${r.name}`.slice(0, 40);
    if (next.rooms.some(q => q.name === c.name)) c.name += ' 2'; next.rooms.push(c);
  }
  for (const o of from.openings) {
    const c = { ...structuredClone(o), wall: map.get(o.wall) };
    if (o.kind === 'door') {
      const f = wallFrame(from.walls.find(w => w.id === o.wall)), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset, in1 = d => from.rooms.some(r => pointInPoly(x - f.uz * d, y + f.ux * d, r.poly));
      // An outside door up here would open into the air: it becomes a window.
      if (!in1(0.4) || !in1(-0.4)) Object.assign(c, { id: id('N'), kind: 'window', height: 1.2, sill: 0.9, label: undefined, hinge: undefined, swingInto: undefined, color: undefined });
      else { c.id = id('D'); c.swingInto = map.get(o.swingInto); c.label = `Door ${c.id}`; }
    } else c.id = id(o.id.replace(/\d+$/, ''));
    next.openings.push(JSON.parse(JSON.stringify(c)));
  }
  for (const t of from.lights) next.lights.push({ ...structuredClone(t), id: id(pre.lights), room: map.get(t.room), ...(t.switch ? { switch: { ...t.switch, wall: map.get(t.switch.wall) } } : {}) });
  return next;
}

export const MADE_OPS = {
  // Furniture or structure from words ("describe") or from a type string.
  makeFurniture(l, op, ctx) {
    const made = isMade(op.type) ? { type: op.type } : describe(op.describe || op.text || ''); need(made && specOf(made.type), 'Describe a piece such as a table, shelf, cabinet, sofa, bed, stairs, column or railing');
    let { type } = made; const s = specOf(type), size = ctx.sizeOf(type), H = l.defaults.wallHeight;
    if (s.kind === 'stairs') { const e = placeStairs(l, ctx, { shape: s.s, room: roomOf(l, op.room), width: s.f }); need(e, `No free space for ${madeInfo(type).label.toLowerCase()}. Clear some furniture or try spiral stairs`); return e.id; }
    if ((s.kind === 'column' || s.kind === 'pergola') && !/\bh=/.test(op.type || '') && s.kind === 'column') type = toType({ ...s, h: H });
    if (op.x != null && op.y != null) return add(l, type, op.x, op.y, Number(op.rotDeg) || 0, op.elev || (s.kind === 'beam' ? H : 0)).id;
    if (['balcony', 'pergola', 'pool'].includes(s.kind)) return outside(l, type, s, op.side).id;
    const room = roomOf(l, op.room) || [...l.rooms].sort((a, b) => area(b) - area(a))[0]; need(room, 'No room to put it in');
    if (s.kind === 'beam') { const b = polyBounds(room.poly), long = b.x1 - b.x0 >= b.y1 - b.y0; return add(l, toType({ ...s, w: long ? b.y1 - b.y0 : b.x1 - b.x0 }), b.cx, b.cy, long ? 90 : 0, H).id; }
    const spot = findPlacement(l, room, size, ctx.sizeOf, { prefer: op.centre || ['table', 'carpet', 'counter', 'column', 'platform'].includes(s.kind) ? 'centre' : 'wall' });
    need(spot, `No free space for a ${madeInfo(type).label.toLowerCase()} in ${room.name}`);
    return add(l, type, spot.x, spot.y, spot.rotDeg).id;
  },
  addStairs(l, op, ctx) { const e = placeStairs(l, ctx, { shape: op.shape && String(op.shape), room: roomOf(l, op.room), width: Number(op.width) || undefined }); need(e, 'No free space for stairs. Clear some furniture or enlarge a room'); return e.id; },
  // Change the size, material or colour of a made piece.
  reshape(l, op) {
    const f = l.furniture.find(x => x.id === op.id); need(f && isMade(f.type), `${op.id} is not a made piece`);
    const raw = { ...specOf(f.type) }; for (const k of [...Object.keys(KINDS[raw.kind].p), 'm', 'c']) if (op[k] !== undefined) raw[k] = op[k];
    f.type = toType(raw);
  },
  // Glass of one window, the windows of a room, or every window.
  setTint(l, op) {
    const t = tintFrom(op.tint); need(t, `Glass must be one of ${Object.keys(TINTS).join(', ')}`);
    if (op.id) { const o = l.openings.find(x => x.id === op.id && x.kind === 'window'); need(o, `No window ${op.id}`); o.tint = t; return; }
    const room = roomOf(l, op.room);
    if (room) { let n = 0; for (const o of l.openings) if (o.kind === 'window' && windowOf(l, o, room)) { o.tint = t; n++; } need(n, `${room.name} has no window`); return; }
    l.style = { ...l.style, glassTint: t }; for (const f of floors(l)) for (const o of f.openings) delete o.tint;
  },
  // Grille and sunshade of one window, or of every window when no id is given.
  setWindow(l, op) {
    const list = op.id ? l.openings.filter(o => o.id === op.id && o.kind === 'window') : floors(l).flatMap(f => f.openings).filter(o => o.kind === 'window'); need(list.length, 'No such window');
    if (op.grille) need(op.grille in GRILLES, `Grille must be one of ${Object.keys(GRILLES).join(', ')}`);
    for (const o of list) { if (op.grille) { if (op.grille === 'none') delete o.grille; else o.grille = op.grille; } if (op.shade != null) { if (op.shade) o.shade = true; else delete o.shade; } }
  },
  addStorey(l, op, ctx) {
    const all = floors(l), top = all[all.length - 1]; need(all.length < MAX_STOREYS, `PlanWalk supports up to ${MAX_STOREYS} floors`); need(top.rooms.length, 'Draw the ground floor first');
    replace(l, atLevel(l, top.level));
    if (!stairQuads(l, storeyHeight(l)).length) need(placeStairs(l, ctx, { shape: op.shape }), 'There is no free space for stairs. Clear some furniture or enlarge a room, then add the floor');
    const next = copyFloor(l, floors(l)[all.length - 1]); l.storeys = [...(l.storeys || []), next];
    replace(l, atLevel(l, next.level));
    if (op.furnish !== false) for (const r of l.rooms) furnishRoom(l, r, ctx.sizeOf);
    return next.level;
  },
  removeStorey(l) {
    const all = floors(l), top = all[all.length - 1]; need(all.length > 1, 'There is only one floor');
    replace(l, atLevel(l, top.level - 1)); l.storeys = l.storeys.filter(s => s.level !== top.level); if (!l.storeys.length) delete l.storeys;
    const gone = new Set(stairsIn(l).map(q => q.f.id)); l.furniture = l.furniture.filter(f => !gone.has(f.id));
  },
  setLevel(l, op) { need(floors(l).some(s => s.level === Number(op.level)), `There is no floor ${op.level}`); replace(l, atLevel(l, Number(op.level))); },
};

function windowOf(l, o, room) { const f = wallFrame(l.walls.find(w => w.id === o.wall)), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset; return [0.4, -0.4].some(d => pointInPoly(x - f.uz * d, y + f.ux * d, room.poly)); }

// Balconies and pergolas stand against the outside of the longest free wall.
function outside(l, type, s, side) {
  const want = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[side];
  const spots = l.walls.flatMap(w => { const f = wallFrame(w), x = f.ax + f.ux * f.len / 2, y = f.az + f.uz * f.len / 2; return [1, -1].map(k => ({ w, f, n: [-f.uz * k, f.ux * k], x, y })); })
    .filter(q => q.f.len >= s.w * 0.6 && !l.rooms.some(r => pointInPoly(q.x + q.n[0] * 0.5, q.y + q.n[1] * 0.5, r.poly)) && l.rooms.some(r => pointInPoly(q.x - q.n[0] * 0.5, q.y - q.n[1] * 0.5, r.poly)) && (!want || want[0] * q.n[0] + want[1] * q.n[1] > 0.7))
    .sort((a, b) => b.f.len - a.f.len);
  const q = spots[0]; need(q, 'No outside wall is long enough for it'); const d = q.w.t / 2 + s.d / 2 + (s.kind === 'pool' ? 2.2 : 0); need(s.kind !== 'pool' || !levelOf(l), 'A pool belongs on the ground floor');
  return add(l, type, q.x + q.n[0] * d, q.y + q.n[1] * d, Math.round(Math.atan2(q.n[0], q.n[1]) * 180 / Math.PI));
}

// Keep full-height stairs matched to the floor height after any edit.
export function syncStairs(l) {
  const S = storeyHeight(l);
  for (const fl of floors(l)) for (const { f, s } of stairsIn(fl)) if (s.h > 2 && Math.abs(s.h - S) > 0.005) f.type = toType({ ...s, h: S });
}
