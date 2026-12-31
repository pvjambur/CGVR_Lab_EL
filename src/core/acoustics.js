// Street noise estimate for each room. Pure functions, no audio.
//
// Outside level: a road is a line source, so the level falls 3 dB per doubling of distance.
// Facade: each element (wall, closed window, open window, door) passes a share of the sound
// set by its sound reduction index R; the shares add up by area.
// Inside: L_in = L_facade - R_facade + 10 log10(S / A), with A the absorption of the room.
// These are single-number engineering estimates in dB(A), not a certified calculation.
import { polyBounds } from './placement.js';
import { faceSpans } from './finishes.js';
import { wallFrame } from './geometry.js';

// Typical daytime level at 10 m from the road centre line, dB(A).
export const TRAFFIC = {
  none:    { label: 'No road', level: 38 },
  quiet:   { label: 'Quiet lane', level: 55 },
  city:    { label: 'City street', level: 68 },
  highway: { label: 'Highway', level: 78 },
};
// Sound reduction index R in dB for typical constructions.
export const GLAZING = {
  single:    { label: 'Single 4 mm glass', R: 28 },
  double:    { label: 'Double glazed 4-12-4', R: 31 },
  laminated: { label: 'Laminated acoustic double', R: 40 },
};
const R_WALL_EXT = 50, R_WALL_INT = 40, R_DOOR = 24, R_OPEN = 0;
export const DEFAULT_SITE = { road: 'city', side: 'south', distance: 9, trees: 'some', glazing: 'single' };
export const TREE_BELT = { none: 0, some: 1, dense: 3 }; // dB; planting a few metres deep does little

export const siteOf = layout => ({ ...DEFAULT_SITE, ...(layout.site || {}) });

// Advice levels used for the colour code: bedrooms 30 dB(A), other rooms 35 (WHO, 1999).
export const targetFor = name => (/bed/i.test(name) ? 30 : 35);

const SIDE_N = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const db = x => 10 * Math.log10(x), un = x => Math.pow(10, x / 10);

export function planExtent(layout) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const w of layout.walls) for (const [x, y] of [w.a, w.b]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}

// Free-field road level at a plan point.
export function levelOutside(layout, x, y) {
  const s = siteOf(layout), b = planExtent(layout), [nx, ny] = SIDE_N[s.side];
  const edge = nx > 0 ? b.x1 : nx < 0 ? b.x0 : ny > 0 ? b.y1 : b.y0;
  const along = nx ? x : y, sign = nx || ny;
  const d = Math.max(2, (edge - along) * sign + s.distance);
  if (s.road === 'none') return TRAFFIC.none.level;
  return TRAFFIC[s.road].level - db(d / 10) - TREE_BELT[s.trees];
}

// openWindows / openDoors: Sets of ids open right now.
export function roomNoise(layout, room, { openWindows = new Set(), openDoors = new Set() } = {}) {
  const s = siteOf(layout), H = layout.defaults.wallHeight, road = SIDE_N[s.side];
  let power = 0, area = 0;
  for (const w of layout.walls) {
    const f = wallFrame(w);
    for (const side of [1, -1]) {
      for (const span of faceSpans(layout, w, side)) {
        if (span.room !== room) continue;
        const mid = (span.u0 + span.u1) / 2;
        const other = faceSpans(layout, w, -side).find(q => mid >= q.u0 && mid <= q.u1);
        if (other?.room) continue; // only facades let street sound in directly
        const n = [f.uz * side, -f.ux * side]; // outward normal of this facade
        const facing = n[0] * road[0] + n[1] * road[1];
        // Side facades see half the road; the far side is screened by the house itself.
        const screen = facing > 0.5 ? 0 : facing > -0.5 ? 3 : 12;
        const L = levelOutside(layout, f.ax + f.ux * mid, f.az + f.uz * mid) - screen;
        let solid = (span.u1 - span.u0) * H;
        for (const o of layout.openings) {
          if (o.wall !== w.id || o.offset < span.u0 || o.offset > span.u1) continue;
          const S = o.width * o.height; solid -= S;
          if (o.kind === 'window') {
            const open = openWindows.has(o.id);
            // A sliding window opens half its area.
            power += S * (open ? 0.5 * un(L - R_OPEN) + 0.5 * un(L - GLAZING[s.glazing].R) : un(L - GLAZING[s.glazing].R));
          } else power += S * un(L - (o.kind === 'door' && !openDoors.has(o.id) ? R_DOOR : R_OPEN));
        }
        solid = Math.max(0, solid); power += solid * un(L - R_WALL_EXT);
        area += (span.u1 - span.u0) * H;
      }
    }
  }
  const b = polyBounds(room.poly), vol = (b.x1 - b.x0) * (b.y1 - b.y0) * H;
  const A = Math.max(4, (0.16 * vol) / 0.5); // furnished room, reverberation time about 0.5 s
  const own = 22; // quiet room with no street at all
  const inside = area ? db(power / A + un(own)) : db(un(levelOutside(layout, b.cx, b.cy) - 12 - R_WALL_INT) + un(own));
  const target = targetFor(room.name);
  return { id: room.id, name: room.name, level: Math.round(inside), target, ok: inside <= target + 0.5, facade: area > 0 };
}

export const houseNoise = (layout, state) => layout.rooms.map(r => roomNoise(layout, r, state));

// The cheapest glazing that brings every closed-window room to its target, or null.
export function recommendGlazing(layout) {
  for (const g of Object.keys(GLAZING)) {
    const l = { ...layout, site: { ...siteOf(layout), glazing: g } };
    if (houseNoise(l).every(r => r.ok)) return g;
  }
  return null;
}
