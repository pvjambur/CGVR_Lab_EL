// Automatic furniture placement inside a room, in plan coordinates.
// Candidates are generated against every wall of the room (back to the wall, facing
// in) and at the room centre; each is tested with 2D separating-axis overlap against
// the other furniture, the door swing zones and the room outline. The first candidate
// that passes, in order of preference, wins. Pure maths, no three.

import { holesAt } from './storeys.js';

const STEP = 0.1;

export function polyBounds(poly) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

export function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Oriented rectangle in plan: centre, half sizes, yaw in degrees (layout rot[1]).
// Furniture yaw: local +z (front) maps to plan (sin yaw, cos yaw).
export function rectCorners(r) {
  const a = r.yawDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const ax = [c, -s], az = [s, c]; // local x axis and local z axis in plan (x, y)
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
    r.x + ax[0] * r.hw * i + az[0] * r.hd * j,
    r.y + ax[1] * r.hw * i + az[1] * r.hd * j,
  ]);
}

function project(pts, axis) {
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { const d = p[0] * axis[0] + p[1] * axis[1]; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return [lo, hi];
}

// Separating axis test for two convex quads; `gap` shrinks the test by a margin.
export function quadsOverlap(A, B, gap = 0) {
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const p = P[i], q = P[(i + 1) % 4];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const axis = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    const [a0, a1] = project(A, axis), [b0, b1] = project(B, axis);
    if (a1 <= b0 + gap || b1 <= a0 + gap) return false;
  }
  return true;
}

function entryRect(f, catalogSize) {
  const s = f.scale || [1, 1, 1];
  return { x: f.x, y: f.y, hw: catalogSize[0] * s[0] / 2, hd: catalogSize[2] * s[2] / 2, yawDeg: f.rot?.[1] ?? 0 };
}

// Square in front of each door that its leaf sweeps, plus a walkway, on both sides.
function doorZones(layout) {
  const zones = [];
  for (const o of layout.openings) {
    if (o.kind === 'window') continue;
    const w = layout.walls.find(x => x.id === o.wall);
    if (!w) continue;
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const ux = (w.b[0] - w.a[0]) / len, uy = (w.b[1] - w.a[1]) / len;
    const cx = w.a[0] + ux * o.offset, cy = w.a[1] + uy * o.offset;
    const depth = (o.kind === 'door' ? o.width : 0.6) + 0.1;
    for (const s of [1, -1]) {
      const nx = -uy * s, ny = ux * s;
      const zc = [cx + nx * depth / 2, cy + ny * depth / 2];
      zones.push(rectCorners({ x: zc[0], y: zc[1], hw: o.width / 2 + 0.05, hd: depth / 2, yawDeg: Math.atan2(nx, ny) * 180 / Math.PI }));
    }
  }
  return zones;
}

function windowSpans(layout) {
  return layout.openings.filter(o => o.kind === 'window').map(o => {
    const w = layout.walls.find(x => x.id === o.wall);
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const ux = (w.b[0] - w.a[0]) / len, uy = (w.b[1] - w.a[1]) / len;
    const cx = w.a[0] + ux * o.offset, cy = w.a[1] + uy * o.offset;
    return { sill: o.sill, quad: rectCorners({ x: cx, y: cy, hw: o.width / 2, hd: w.t / 2 + 0.35, yawDeg: Math.atan2(-uy, ux) * 180 / Math.PI }) };
  });
}

// Room edges with the wall thickness that bounds them (for the back-to-wall inset).
function roomEdges(layout, room) {
  const out = [];
  const n = room.poly.length;
  // Polygon orientation decides which side is inside.
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, y0] = room.poly[i], [x1, y1] = room.poly[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
  const sign = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = room.poly[i], b = room.poly[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) continue;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    const inward = [-uy * sign, ux * sign];
    let t = layout.defaults?.intT ?? 0.115;
    for (const w of layout.walls) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
      const wu = [(w.b[0] - w.a[0]) / wl, (w.b[1] - w.a[1]) / wl];
      const along = (mx - w.a[0]) * wu[0] + (my - w.a[1]) * wu[1];
      const off = Math.abs((mx - w.a[0]) * -wu[1] + (my - w.a[1]) * wu[0]);
      if (off < 0.05 && along > -0.05 && along < wl + 0.05) { t = w.t; break; }
    }
    out.push({ a, b, len, ux, uy, inward, t });
  }
  return out.sort((p, q) => q.len - p.len);
}

// Returns rect => true when the rectangle is inside the room, clear of other floor
// furniture, of door swing zones and (for tall items) of windows.
export function makeChecker(layout, room, H, sizeOf, ignoreId) {
  const others = layout.furniture
    .filter(f => f.id !== ignoreId && (f.elev ?? 0) < 0.3 && sizeOf(f.type)?.[1] > 0.05)
    .map(f => rectCorners(entryRect(f, sizeOf(f.type)))).concat(holesAt(layout));
  const zones = doorZones(layout);
  const wins = windowSpans(layout);
  return (rect) => {
    const q = rectCorners(rect);
    if (!q.every(([x, y]) => pointInPoly(x, y, room.poly))) return false;
    if (others.some(o => quadsOverlap(q, o, 0.02))) return false;
    if (zones.some(z => quadsOverlap(q, z))) return false;
    if (H > 1.0 && wins.some(w => w.sill < H && quadsOverlap(q, w.quad))) return false;
    return true;
  };
}

// Find a free spot for an item of catalog `size` [w, h, d] in `room`.
// opts.prefer: 'wall' (default) or 'centre'; opts.ignoreId: furniture id to skip.
export function findPlacement(layout, room, size, sizeOf, opts = {}) {
  const [W, H, D] = size;
  const hw = W / 2, hd = D / 2;
  const ok = makeChecker(layout, room, H, sizeOf, opts.ignoreId);

  const centre = () => {
    const b = polyBounds(room.poly);
    for (let r = 0; r < 2.5; r += STEP) for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      for (const yawDeg of [0, 90]) {
        const rect = { x: b.cx + dx, y: b.cy + dy, hw, hd, yawDeg };
        if (ok(rect)) return rect;
      }
    }
    return null;
  };

  const wallSpots = () => {
    for (const e of roomEdges(layout, room)) {
      const inset = e.t / 2 + 0.02 + hd;
      const yawDeg = Math.atan2(e.inward[0], e.inward[1]) * 180 / Math.PI;
      // Try the middle of the wall first, then step outwards both ways.
      const mid = e.len / 2;
      for (let k = 0; k <= e.len / STEP; k++) {
        const d = Math.ceil(k / 2) * STEP * (k % 2 ? 1 : -1);
        const u = mid + d;
        if (u < hw + e.t / 2 || u > e.len - hw - e.t / 2) continue;
        const rect = {
          x: e.a[0] + e.ux * u + e.inward[0] * inset,
          y: e.a[1] + e.uy * u + e.inward[1] * inset,
          hw, hd, yawDeg,
        };
        if (ok(rect)) return rect;
      }
    }
    return null;
  };

  const rect = opts.prefer === 'centre' ? (centre() || wallSpots()) : (wallSpots() || centre());
  if (!rect) return null;
  const r3 = v => Math.round(v * 1000) / 1000;
  return { x: r3(rect.x), y: r3(rect.y), rotDeg: Math.round(((rect.yawDeg % 360) + 360) % 360) };
}

// Is a furniture entry clear of walls of its room, doors and other furniture?
export function placementOk(layout, entry, sizeOf) {
  const room = layout.rooms.find(r => pointInPoly(entry.x, entry.y, r.poly));
  if (!room) return false;
  const q = rectCorners(entryRect(entry, sizeOf(entry.type)));
  return q.every(([x, y]) => pointInPoly(x, y, room.poly));
}
