// Path finding for the auto walker: A* on a 10 cm grid of the plan, with walls, jambs,
// furniture and open door leaves as obstacles. Pure functions, no three.js.
import { wallFrame, wallPieces } from './geometry.js';
import { pointInPoly, polyBounds } from './placement.js';
import { holesAt } from './storeys.js';

const CELL = 0.1, BODY = 0.3, JAMB = 0.05, MARGIN = 3;

// Oriented rectangles { x, y, ux, uy, hw, hd } a walker cannot enter.
export function obstacles(l, itemInfo) {
  const out = [];
  for (const w of l.walls) {
    const f = wallFrame(w), ops = l.openings.filter(o => o.wall === w.id), solid = o => o.kind === 'window';
    for (const p of wallPieces(w, ops.map(o => (solid(o) ? o : { ...o, width: o.width - (o.kind === 'door' ? 2 * JAMB : 0) })), l.defaults.wallHeight)) {
      if (p.kind === 'lintel') continue;
      const u = (p.u0 + p.u1) / 2; out.push({ x: f.ax + f.ux * u, y: f.az + f.uz * u, ux: f.ux, uy: f.uz, hw: (p.u1 - p.u0) / 2, hd: w.t / 2 });
    }
    for (const o of ops) if (o.kind === 'door') {
      const r = l.rooms.find(q => q.id === o.swingInto), b = r && polyBounds(r.poly); let nx = -f.uz, ny = f.ux;
      const u = o.offset + (o.hinge === 'end' ? 1 : -1) * (o.width / 2 - 0.03), x = f.ax + f.ux * u, y = f.az + f.uz * u;
      if (b && (b.cx - x) * nx + (b.cy - y) * ny < 0) { nx = -nx; ny = -ny; }
      out.push({ x: x + nx * o.width / 2, y: y + ny * o.width / 2, ux: nx, uy: ny, hw: o.width / 2, hd: 0.03 });
    }
  }
  for (const [p, q, , r] of holesAt(l)) { const w = Math.hypot(q[0] - p[0], q[1] - p[1]), d = Math.hypot(r[0] - p[0], r[1] - p[1]); out.push({ x: (q[0] + r[0]) / 2, y: (q[1] + r[1]) / 2, ux: (q[0] - p[0]) / w, uy: (q[1] - p[1]) / w, hw: w / 2, hd: d / 2 }); }
  for (const f of l.furniture) {
    const c = itemInfo(f.type); if (!c || c.mount !== 'floor' || c.noCollide || c.open || (c.made?.kind === 'platform') || (f.elev || 0) > 1.4) continue;
    const a = (f.rot?.[1] || 0) * Math.PI / 180, s = f.scale || [1, 1, 1];
    out.push({ x: f.x, y: f.y, ux: Math.cos(a), uy: -Math.sin(a), hw: c.size[0] * s[0] / 2, hd: c.size[2] * s[2] / 2 });
  }
  return out;
}

export function clearance(obs, x, y) {
  let best = 9;
  for (const o of obs) {
    const dx = x - o.x, dy = y - o.y, a = Math.abs(dx * o.ux + dy * o.uy) - o.hw, b = Math.abs(-dx * o.uy + dy * o.ux) - o.hd;
    const d = a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); if (d < best) best = d;
  }
  return best;
}

export function buildNav(l, itemInfo) {
  const obs = obstacles(l, itemInfo), xs = l.walls.flatMap(w => [w.a[0], w.b[0]]), ys = l.walls.flatMap(w => [w.a[1], w.b[1]]);
  const x0 = Math.min(...xs) - MARGIN, y0 = Math.min(...ys) - MARGIN, cols = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL), rows = Math.ceil((Math.max(...ys) + MARGIN - y0) / CELL);
  const clear = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) clear[r * cols + c] = clearance(obs, x0 + (c + 0.5) * CELL, y0 + (r + 0.5) * CELL);
  const nav = { l, obs, x0, y0, cols, rows, clear };
  nav.at = (x, y) => { const c = Math.floor((x - x0) / CELL), r = Math.floor((y - y0) / CELL); return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c; };
  nav.pos = k => [x0 + ((k % cols) + 0.5) * CELL, y0 + (Math.floor(k / cols) + 0.5) * CELL];
  // Heading (0 faces north, grows to the left) with the longest open view from a point.
  nav.openHeading = (x, y) => {
    const far = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; let d = 0.3; while (d < 7 && clearance(obs, x - Math.sin(a) * d, y - Math.cos(a) * d) > 0.02) d += 0.15; return d; });
    let best = 0, v = -1; for (let i = 0; i < 24; i++) { const s = [-2, -1, 0, 1, 2].reduce((q, k) => q + far[(i + k + 24) % 24], 0); if (s > v) { v = s; best = i; } }
    return (best / 24) * Math.PI * 2;
  };
  return nav;
}

// Closest free cell to a point (the walker may start touching something).
function freeNear(nav, x, y) {
  const k = nav.at(x, y); if (k >= 0 && nav.clear[k] >= BODY) return k;
  let best = -1, bd = 1.2;
  for (let i = 0; i < nav.clear.length; i++) { if (nav.clear[i] < BODY) continue; const p = nav.pos(i), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = i; } }
  return best;
}

function search(nav, start, goal) {
  const { cols, rows, clear } = nav, g = new Float32Array(cols * rows).fill(Infinity), from = new Int32Array(cols * rows).fill(-1), heap = [];
  const h = k => (goal < 0 ? 0 : Math.hypot((k % cols) - (goal % cols), Math.floor(k / cols) - Math.floor(goal / cols)));
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const done = new Uint8Array(cols * rows); g[start] = 0; push(start, h(start));
  while (heap.length) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === goal) break;
    const c = k % cols, r = Math.floor(k / cols);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const q = nr * cols + nc; if (clear[q] < BODY) continue;
      // Hugging walls costs more, so paths run down the middle of rooms and doorways.
      const v = g[k] + Math.hypot(dr, dc) * (1 + 2.2 * Math.max(0, 0.6 - clear[q])); if (v < g[q]) { g[q] = v; from[q] = k; push(q, v + h(q)); }
    }
  }
  return { g, from };
}

const seen = (nav, a, b, keep) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05); for (let i = 0; i <= n; i++) if (clearance(nav.obs, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < keep) return false; return true; };

// Shortest comfortable path as a list of [x, y], or null when the goal cannot be reached.
export function findPath(nav, a, b) {
  const s = freeNear(nav, ...a), t = freeNear(nav, ...b); if (s < 0 || t < 0) return null;
  const { from, g } = search(nav, s, t); if (!isFinite(g[t])) return null;
  const pts = []; for (let k = t; k >= 0; k = from[k]) pts.push(nav.pos(k)); pts.reverse(); pts[0] = [...a];
  // Straighten: skip ahead to the furthest point with a clear straight line.
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !seen(nav, pts[i], pts[j], 0.31)) j--; out.push(pts[j]); i = j; }
  return out;
}

// A good place to stand in a room: reachable, roomy and near the middle.
export function standSpot(nav, room, start) {
  const s = freeNear(nav, ...start); if (s < 0) return null;
  const { g } = search(nav, s, -1), b = polyBounds(room.poly); let best = null, score = -Infinity;
  for (let k = 0; k < g.length; k++) {
    if (!isFinite(g[k])) continue; const p = nav.pos(k); if (!pointInPoly(p[0], p[1], room.poly)) continue;
    const v = Math.min(nav.clear[k], 0.9) - 0.25 * Math.hypot(p[0] - b.cx, p[1] - b.cy); if (v > score) { score = v; best = p; }
  }
  return best;
}

export function outsideSpot(l) { const s = l.spawn; if (s && !l.rooms.some(r => pointInPoly(s.x, s.y, r.poly))) return [s.x, s.y]; const b = polyBounds(l.walls.flatMap(w => [w.a, w.b])); return [b.cx, b.y1 + 1.5]; }

// Doors a path walks through, with the distance along the path of each.
export function doorsOnPath(l, path) {
  const out = []; let d0 = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const o of l.openings) {
      if (o.kind !== 'door') continue; const f = wallFrame(l.walls.find(w => w.id === o.wall));
      const side = p => (p[0] - f.ax) * -f.uz + (p[1] - f.az) * f.ux, s0 = side(a), s1 = side(b); if (s0 * s1 > 0 || s0 === s1) continue;
      const t = s0 / (s0 - s1), u = (a[0] + (b[0] - a[0]) * t - f.ax) * f.ux + (a[1] + (b[1] - a[1]) * t - f.az) * f.uz; if (Math.abs(u - o.offset) < o.width / 2) out.push({ id: o.id, d: d0 + L * t });
    }
    d0 += L;
  }
  return out;
}

// Rooms in the order of a short walk: always the nearest room not yet seen.
export function tourOrder(nav, start) {
  const left = [...nav.l.rooms], out = []; let at = start;
  while (left.length) {
    let best = null, bd = Infinity;
    const s = freeNear(nav, ...at); if (s < 0) break; const { g } = search(nav, s, -1);
    for (const r of left) { const p = standSpot(nav, r, at); if (!p) continue; const d = g[nav.at(...p)]; if (d < bd) { bd = d; best = { room: r, spot: p }; } }
    if (!best) break; out.push(best); left.splice(left.indexOf(best.room), 1); at = best.spot;
  }
  return out;
}
