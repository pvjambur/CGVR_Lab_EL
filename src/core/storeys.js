// Upper floors. The layout's own walls, rooms and furniture are the floor being edited
// (layout.level); the other floors wait in layout.storeys. Every tool therefore works on
// any floor without knowing about the rest, and switching floors is a swap.
import { specOf } from './maker.js';
import { footprintGrid, gridRects } from './footprint.js';

export const SLAB = 0.15, MAX_STOREYS = 3;
export const PARTS = ['walls', 'openings', 'rooms', 'lights', 'furniture'];
export const levelOf = l => l.level || 0;
export const storeyHeight = l => l.defaults.wallHeight + SLAB;
export const storeyCount = l => 1 + (l.storeys?.length || 0);
export const storeyName = k => ['Ground floor', 'First floor', 'Second floor'][k] || `Floor ${k}`;

const take = (src, level) => ({ level, ...Object.fromEntries(PARTS.map(k => [k, src[k]])) });

// All floors in order, lowest first, each as { level, walls, openings, rooms, lights, furniture }.
export const floors = l => [take(l, levelOf(l)), ...(l.storeys || [])].sort((a, b) => a.level - b.level);

// The layout with another floor made the active one. The spawn point stays on the ground.
export function atLevel(l, level) {
  if (levelOf(l) === level) return l;
  const next = (l.storeys || []).find(s => s.level === level); if (!next) return l;
  const out = { ...l, ...next, storeys: [...l.storeys.filter(s => s !== next), take(l, levelOf(l))].sort((a, b) => a.level - b.level) };
  if (!level) delete out.level;
  return out;
}

// Plan rectangle of a stair, as a quad.
export function quadOf(f, size, grow = 0) {
  const a = (f.rot?.[1] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = f.scale || [1, 1, 1], hw = size[0] * k[0] / 2 + grow, hd = size[2] * k[2] / 2 + grow;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [f.x + c * x + s * z, f.y - s * x + c * z]);
}
export const stairsIn = floor => (floor?.furniture || []).map(f => ({ f, s: specOf(f.type) })).filter(q => q.s?.kind === 'stairs');
const reaches = (q, S) => (q.f.elev || 0) + q.s.h * (q.f.scale?.[1] || 1) > S - 0.4;
export const stairQuads = (floor, S, grow = 0) => stairsIn(floor).filter(q => reaches(q, S)).map(({ f, s }) => quadOf(f, [s.w, s.h, s.d], grow));

// Holes in this floor where the stairs from below arrive.
export function holesAt(l, level = levelOf(l)) {
  if (!level) return [];
  return stairQuads(floors(l).find(q => q.level === level - 1), storeyHeight(l));
}

// One floor ready for the builders: a plain layout plus what it needs to know of its neighbours.
export function floorView(l, level) {
  const all = floors(l), me = all.find(q => q.level === level), above = all.find(q => q.level === level + 1), S = storeyHeight(l);
  const view = { ...l, ...me, storeys: undefined, holes: holesAt(l, level), openings: me.openings };
  if (above) { view.above = { walls: above.walls, rooms: above.rooms }; view.ceilHoles = stairQuads(me, S); }
  return view;
}

const _solid = new WeakMap();
// Rectangles of solid floor under a level: the footprint of the floor below, plus balconies.
export function floorRects(l) {
  const key = l.walls; let v = _solid.get(key); const below = floors(l).find(q => q.level === levelOf(l) - 1);
  if (v && v.below === below?.walls) return v.rects;
  const e = (l.defaults.extT ?? 0.23) / 2, g = below && footprintGrid({ walls: below.walls, rooms: below.rooms });
  v = { below: below?.walls, rects: g ? gridRects(g).map(b => ({ x0: b.x0 - e, x1: b.x1 + e, y0: b.y0 - e, y1: b.y1 + e })) : [] };
  _solid.set(key, v); return v.rects;
}
