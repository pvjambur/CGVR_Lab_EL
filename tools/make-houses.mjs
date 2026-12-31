// Writes the ready-made two-storey houses in public/samples. Run: node tools/make-houses.mjs
import fs from 'node:fs';
import { buildPlanFromRooms } from '../src/core/plan-builder.js';
import { applyOps } from '../src/core/ops.js';
import { furnishRoom } from '../src/core/furnish.js';
import { lookups, toType } from '../src/core/maker.js';
import { validateLayout, nextId } from '../src/core/schema.js';
import { floors, atLevel, storeyHeight } from '../src/core/storeys.js';

const catalog = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8')), { sizeOf } = lookups(catalog), ctx = { catalog, sizeOf };
const R = (name, x, y, w, h, floor) => ({ name, x, y, w, h, floor });

function floorOf(spec, level, spots = []) {
  const l = buildPlanFromRooms(spec), n = level * 100, re = id => id && id.replace(/\d+/, d => +d + n);
  if (level) l.openings = l.openings.filter(o => o.label !== 'Main door');
  for (const s of spots) { // extra openings: [room, side, kind, offset along the side, width, height, sill]
    const w = applyWall(l, s); const id = nextId(l, s.kind === 'door' ? 'D' : s.kind === 'window' ? 'N' : 'O');
    l.openings = l.openings.filter(o => o.wall !== w.id || Math.abs(o.offset - w.off) > (o.width + s.width) / 2 + 0.1);
    l.openings.push({ id, wall: w.id, kind: s.kind, offset: w.off, width: s.width, height: s.height || 2.1, sill: s.sill || 0, ...(s.kind === 'door' ? { hinge: 'start', swingInto: w.room, label: s.label || 'Balcony door' } : {}), ...(s.tint ? { tint: s.tint } : {}), ...(s.shade ? { shade: true } : {}) });
  }
  if (!level) return l;
  const m = o => ({ ...o, id: re(o.id), ...(o.wall ? { wall: re(o.wall) } : {}), ...(o.swingInto ? { swingInto: re(o.swingInto) } : {}), ...(o.room ? { room: re(o.room) } : {}), ...(o.switch ? { switch: { ...o.switch, wall: re(o.switch.wall) } } : {}) });
  return { level, walls: l.walls.map(m), openings: l.openings.map(m), rooms: l.rooms.map(m), lights: l.lights.map(m), furniture: [] };
}
function applyWall(l, s) {
  const [x, y] = s.at; let best = null, d = 9;
  for (const w of l.walls) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / L, uy = (w.b[1] - w.a[1]) / L, u = (x - w.a[0]) * ux + (y - w.a[1]) * uy, q = Math.abs(-(x - w.a[0]) * uy + (y - w.a[1]) * ux); if (u > 0 && u < L && q < d) { d = q; best = { id: w.id, off: u }; } }
  const room = l.rooms.find(r => r.name === s.room); return { ...best, room: room?.id };
}

function put(l, type, x, y, rot = 0, elev = 0, extra = {}) { l.furniture.push({ id: nextId(l, 'F'), type, x, y, elev, rot: [0, rot, 0], scale: [1, 1, 1], ...extra }); }
function finish(l, file, furnish = () => true) {
  for (const f of floors(l)) { l = atLevel(l, f.level); for (const r of l.rooms) if (furnish(r)) furnishRoom(l, r, sizeOf); }
  l = atLevel(l, 0); const v = validateLayout(l, catalog); if (v.errors.length) throw new Error(file + ': ' + v.errors.join('; '));
  fs.writeFileSync('public/samples/' + file, JSON.stringify(l)); console.log(file, floors(l).map(f => `${f.rooms.length} rooms, ${f.furniture.length} items`).join(' | '), v.warnings);
}
const LOUNGER = 'make:custom;w=0.7;d=1.9;h=0.75;m=teak;q=b,0,22,10,70,6,170|b,-30,0,85,6,22,6|b,30,0,85,6,22,6|b,-30,0,-60,6,22,6|b,30,0,-60,6,22,6|s,0,28,25,64,8,138,white|s,0,34,-68,64,40,16,white';
const PARASOL = 'make:custom;w=2.4;d=2.4;h=2.5;m=teak;q=c,0,0,0,50,8,50,concrete|c,0,0,0,5,240,5|c,0,214,0,240,6,240,white|c,0,220,0,170,8,170,white|c,0,228,0,90,10,90,white';

// ── Two-storey flat ─────────────────────────────────────────────────────────
{
  const base = { name: 'Two-storey flat' };
  const l = floorOf({ ...base, rooms: [R('Living and Dining', 0, 3.6, 7.2, 5.4, 'tileLarge'), R('Kitchen', 7.2, 5.4, 3, 3.6), R('Guest Bedroom', 0, 0, 4.2, 3.6), R('Bath', 4.2, 0, 1.7, 3.6), R('Study', 5.9, 0, 4.3, 3.6), R('Utility', 7.2, 3.6, 3, 1.8, 'tileMatte')],
    doors: [{ between: ['Living and Dining', 'outside'] }, { between: ['Living and Dining', 'Guest Bedroom'] }, { between: ['Living and Dining', 'Bath'] }, { between: ['Living and Dining', 'Study'] }, { between: ['Kitchen', 'Utility'] }] }, 0,
  [{ at: [7.2, 7.8], kind: 'opening', width: 1.3 }, { at: [6, 9], kind: 'window', width: 1.8, height: 1.9, sill: 0.2 }]);
  l.openings.find(o => o.label === 'Main door').offset = 4.3; l.spawn = { x: 4.3, y: 10.5, yawDeg: 0 };
  const west = l.openings.find(o => o.kind === 'window' && l.walls.some(w => w.id === o.wall && w.a[0] === 0 && w.b[0] === 0 && w.a[1] === 3.6)); if (west) west.offset = 1.6;
  const S = storeyHeight(l); put(l, toType({ kind: 'stairs', s: 'u', h: S, f: 0.9 }), 1.64, 7.92, 90);
  l.storeys = [floorOf({ ...base, rooms: [R('Family Lounge', 0, 3.6, 7.2, 5.4, 'wood'), R('Bedroom 3', 7.2, 3.6, 3, 5.4), R('Master Bedroom', 0, 0, 4.2, 3.6), R('Upper Bath', 4.2, 0, 1.7, 3.6), R('Kids Bedroom', 5.9, 0, 4.3, 3.6)] }, 1,
    [{ at: [4.3, 9], kind: 'door', width: 1, room: 'Family Lounge' }, { at: [6, 9], kind: 'window', width: 1.8, height: 1.4, sill: 0.7 }])];
  l.style = { extColor: '#e9e2d4', glassTint: 'grey', doorColor: '#6d4a30' }; l.roof = { style: 'flat', color: '#b9b2a6' }; l.site = { road: 'city', side: 'north' };
  l.storeys[0].furniture = []; const up = atLevel(l, 1); put(up, toType({ kind: 'balcony', w: 4.4, d: 1.5, s: 'glass' }), 5, 9.115 + 0.75, 0); l.storeys[0].furniture = up.furniture;
  finish(l, 'duplex.json');
}
// ── Villa with a pool ───────────────────────────────────────────────────────
{
  const base = { name: 'Villa with a pool' };
  const l = floorOf({ ...base, rooms: [R('Living Room', 0, 4, 7, 6, 'marble'), R('Dining', 7, 4, 5.4, 6, 'marble'), R('Kitchen', 12.4, 4, 3.4, 6), R('Guest Bedroom', 0, 0, 4.6, 4), R('Guest Bath', 4.6, 0, 2.4, 4), R('Study', 7, 0, 5.4, 4), R('Utility', 12.4, 0, 3.4, 4, 'tileMatte')],
    doors: [{ between: ['Dining', 'outside'] }, { between: ['Living Room', 'Guest Bedroom'] }, { between: ['Living Room', 'Guest Bath'] }, { between: ['Dining', 'Study'] }, { between: ['Kitchen', 'Utility'] }] }, 0,
  [{ at: [7, 7.6], kind: 'opening', width: 2.4, height: 2.3 }, { at: [12.4, 8.3], kind: 'opening', width: 1.5 }, { at: [2, 10], kind: 'window', width: 2.6, height: 2.1, sill: 0.15, tint: 'blue', shade: true }, { at: [5.2, 10], kind: 'window', width: 2.4, height: 2.1, sill: 0.15, tint: 'blue', shade: true }, { at: [0, 7], kind: 'window', width: 2.4, height: 1.8, sill: 0.4, tint: 'blue' }]);
  const S = storeyHeight(l); put(l, toType({ kind: 'stairs', s: 'u', h: S, f: 1.1 }), 11.15, 5.62, 0);
  put(l, 'dining_table', 8.95, 6.6, 90); for (const a of [-1, 1]) for (const b of [-1, 1]) put(l, 'dining_chair', 8.95 + a * 0.625, 6.6 + b * 0.375, a > 0 ? 270 : 90); put(l, 'ceiling_fan', 8.95, 7, 0, l.defaults.wallHeight);
  const main = l.openings.find(o => o.label === 'Main door'); main.offset = 1.4; main.width = 1.2; l.spawn = { x: 8.4, y: 12, yawDeg: 0 };
  put(l, toType({ kind: 'pool', w: 7.4, d: 4.2, m: 'stone' }), 3.4, 14.6); put(l, LOUNGER, 8.3, 15.6, 90); put(l, LOUNGER, 8.3, 14.1, 90); put(l, PARASOL, 9.6, 14.9);
  l.storeys = [floorOf({ ...base, rooms: [R('Family Lounge', 4.6, 4, 7.8, 6, 'wood'), R('Master Bedroom', 0, 4, 4.6, 6), R('Master Bath', 0, 0, 4.6, 4), R('Kids Bedroom', 4.6, 0, 4, 4), R('Upper Bath', 8.6, 0, 3.8, 4)],
    doors: [{ between: ['Family Lounge', 'Master Bedroom'] }, { between: ['Master Bedroom', 'Master Bath'] }, { between: ['Family Lounge', 'Kids Bedroom'] }, { between: ['Family Lounge', 'Upper Bath'] }] }, 1,
  [{ at: [12.4, 8.6], kind: 'door', width: 1, room: 'Family Lounge', label: 'Terrace door' }, { at: [6.8, 10], kind: 'door', width: 1, room: 'Family Lounge' }, { at: [8.8, 10], kind: 'window', width: 1.6, height: 1.5, sill: 0.6, tint: 'blue' }, { at: [2.3, 10], kind: 'window', width: 2.6, height: 1.8, sill: 0.4, tint: 'blue', shade: true }])];
  l.style = { extColor: '#f3efe6', glassTint: 'lowE', doorColor: '#5c3f2b' }; l.roof = { style: 'hip', color: '#6b4a3a', pitchDeg: 22 }; l.site = { road: 'quiet', side: 'east', distance: 12, trees: 'some' };
  const up = atLevel(l, 1); put(up, toType({ kind: 'balcony', w: 3.4, d: 1.5, s: 'glass' }), 7.2, 10.115 + 0.75); put(up, toType({ kind: 'planter', w: 1.2, d: 0.4, h: 1, s: 'rect' }), 14, 0.6); put(up, toType({ kind: 'table', w: 0.9, s: 'round', m: 'teak' }), 14.2, 5.5); put(up, toType({ kind: 'chair', m: 'rattan' }), 14.2, 6.4, 180); put(up, toType({ kind: 'chair', m: 'rattan' }), 14.2, 4.6, 0); l.storeys[0].furniture = up.furniture;
  finish(l, 'villa.json', r => r.name !== 'Dining');
}
