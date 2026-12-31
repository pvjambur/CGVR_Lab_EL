// Height of the ground under a walker: floors, stairs, platforms and holes. Pure functions.
import { specOf, TREAD } from './maker.js';
import { levelOf, storeyHeight, floors, stairsIn, floorRects, quadOf } from './storeys.js';
import { pointInPoly } from './placement.js';

const STEP = 0.42, HEAD = 1.9, DROP = 0.5;

// Plan point in the frame of an item: x to its right, z to its front.
export function toLocal(f, x, y) {
  const a = (f.rot?.[1] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - f.x, dy = y - f.y, k = f.scale || [1, 1, 1];
  return [(c * dx - s * dy) / k[0], (s * dx + c * dy) / k[2]];
}
export function toPlan(f, x, z) {
  const a = (f.rot?.[1] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = f.scale || [1, 1, 1];
  return [f.x + c * x * k[0] + s * z * k[2], f.y - s * x * k[0] + c * z * k[2]];
}

// Height of a stair at a local point, or null beside it. People enter from the front (+z).
export function stairHeight(s, x, z) {
  const W = s.w / 2, D = s.d / 2, f = s.f, e = 0.02; if (Math.abs(x) > W + e || Math.abs(z) > D + e) return null;
  if (s.s === 'spiral') { const r = Math.hypot(x, z); if (r > W + e) return null; const a = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2); return s.h * a / (Math.PI * 2); }
  const run = (from, len, h0, h1, t) => h0 + (h1 - h0) * Math.min(1, Math.max(0, (from - t) / len));
  if (s.s === 'straight') return run(D, s.d, 0, s.h, z);
  const mid = s.h * s.na / s.risers, back = -D + f;
  if (s.s === 'l') {
    if (x > W - f) return z < back ? mid : run(D, D - back, 0, mid, z);
    return z > back + e ? null : run(W - f, s.w - f, mid, s.h, x);
  }
  if (z < back) return mid;
  const aEnd = back + (s.na - 1) * TREAD, bEnd = back + (s.nb - 1) * TREAD;
  if (x >= 0) return z > aEnd + e ? 0 : run(aEnd, aEnd - back, 0, mid, z);
  return z > bEnd + e ? s.h : mid + (s.h - mid) * Math.min(1, Math.max(0, (z - back) / (bEnd - back)));
}

// Walking line up a stair in plan coordinates: [x, y] from the foot to just past the top.
export function stairLine(f, s, out = 0.55) {
  const W = s.w / 2, D = s.d / 2, w = s.f, P = (x, z) => toPlan(f, x, z);
  if (s.s === 'straight') return [P(0, D + out), P(0, D), P(0, -D), P(0, -D - out)];
  if (s.s === 'l') return [P(W - w / 2, D + out), P(W - w / 2, -D + w / 2), P(-W, -D + w / 2), P(-W - out, -D + w / 2)];
  if (s.s === 'spiral') { const r = W * 0.62, pts = [P(0.12, D + out)]; for (let i = 0; i <= 22; i++) { const a = 0.1 + (i / 22) * (Math.PI * 2 - 0.16); pts.push(P(Math.sin(a) * r, Math.cos(a) * r)); } pts.push(P(-0.06, D + out)); return pts; }
  return [P(W - w / 2, D + out), P(W - w / 2, -D + w / 2), P(-W + w / 2, -D + w / 2), P(-W + w / 2, D + out)];
}

const _cache = new WeakMap();
function parts(l) {
  let c = _cache.get(l.furniture); const below = floors(l).find(q => q.level === levelOf(l) - 1);
  if (c && c.below === below) return c;
  const flat = kind => l.furniture.map(f => ({ f, s: specOf(f.type) })).filter(q => q.s?.kind === kind);
  c = { below, up: stairsIn(l), down: stairsIn(below), rects: levelOf(l) ? floorRects(l) : null, platforms: flat('platform'), pools: flat('pool'), balconies: flat('balcony') };
  _cache.set(l.furniture, c); return c;
}

// The height a walker standing at `feet` would have at (x, y), or null when a wall of
// stairs, a hole or the edge of the floor is in the way.
export function groundAt(l, x, y, feet = 0) {
  const c = parts(l), S = storeyHeight(l), cand = []; let hole = false, blocked = false;
  const offer = h => { if (h <= feet + STEP) cand.push(h); else if (h < feet + HEAD) blocked = true; };
  for (const { f, s } of c.down) { const [lx, lz] = toLocal(f, x, y), h = stairHeight(s, lx, lz); if (s.h > S - 0.4 && Math.abs(lx) < s.w / 2 && Math.abs(lz) < s.d / 2) hole = true; if (h !== null) offer(h * (f.scale?.[1] || 1) + (f.elev || 0) - S); }
  for (const { f, s } of c.pools) if (pointInPoly(x, y, quadOf(f, [s.w - 0.9, 0, s.d - 0.9], 0.2))) return null;
  const base = !c.rects || c.rects.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) || c.balconies.some(({ f, s }) => pointInPoly(x, y, quadOf(f, [s.w, s.h, s.d])));
  if (base && !hole) offer(0);
  for (const { f, s } of c.up) { const [lx, lz] = toLocal(f, x, y), h = stairHeight(s, lx, lz); if (h !== null) offer(h * (f.scale?.[1] || 1) + (f.elev || 0)); }
  for (const { f, s } of c.platforms) if (pointInPoly(x, y, quadOf(f, [s.w, s.h, s.d]))) offer((f.elev || 0) + s.h);
  if (blocked || !cand.length) return null;
  const g = Math.max(...cand);
  return g < feet - DROP ? null : g;
}

// Where a person arrives on this floor: the garden, or the head of the stairs from below.
export function entrySpot(l) {
  const q = parts(l).down.find(d => d.s.h > storeyHeight(l) - 0.4); return q ? stairLine(q.f, q.s).at(-1) : null;
}
// The stair that leads up from this floor, as { foot, line } or null.
export function wayUp(l) {
  const S = storeyHeight(l), q = floors(l).some(f => f.level === levelOf(l) + 1) && parts(l).up.find(d => d.s.h > S - 0.4); if (!q) return null;
  const line = stairLine(q.f, q.s); return { foot: line[0], line };
}
// The same walk in the other direction, from this floor to the one below.
export function stairDown(l) { const q = parts(l).down.find(d => d.s.h > storeyHeight(l) - 0.4); return q ? stairLine(q.f, q.s).reverse() : null; }
