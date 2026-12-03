// House footprint on a compressed grid, and its maximal rectangles.
// Pure functions (no three, no DOM) so roof, decorations and tests share them.
//
// Why a compressed grid: for axis-aligned plans every wall lies on one of the
// distinct x or y coordinates, so cells between consecutive coordinates are
// either fully inside or fully outside the house. Flood-filling from the border
// without crossing a wall finds the outside exactly, including courtyards.

const EPS = 1e-3;

function uniqSorted(vals) {
  const s = [...vals].sort((a, b) => a - b);
  const out = [];
  for (const v of s) if (!out.length || v - out[out.length - 1] > EPS) out.push(v);
  return out;
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function isOrthogonal(layout) {
  return layout.walls.every(w => Math.abs(w.a[0] - w.b[0]) < EPS || Math.abs(w.a[1] - w.b[1]) < EPS);
}

// Cells enclosed by walls, or covered by a room polygon.
// Returns { xs, ys, cols, rows, inside(c, r) } or null when the layout is empty.
export function footprintGrid(layout) {
  const walls = layout.walls;
  if (!walls.length && !layout.rooms.length) return null;
  const xsIn = [], ysIn = [];
  for (const w of walls) { xsIn.push(w.a[0], w.b[0]); ysIn.push(w.a[1], w.b[1]); }
  for (const r of layout.rooms) for (const [x, y] of r.poly) { xsIn.push(x); ysIn.push(y); }
  const core = { xs: uniqSorted(xsIn), ys: uniqSorted(ysIn) };
  // One sentinel band all round, so the flood fill can start outside.
  const xs = [core.xs[0] - 1, ...core.xs, core.xs[core.xs.length - 1] + 1];
  const ys = [core.ys[0] - 1, ...core.ys, core.ys[core.ys.length - 1] + 1];
  const cols = xs.length - 1, rows = ys.length - 1;

  const vWalls = walls.filter(w => Math.abs(w.a[0] - w.b[0]) < EPS)
    .map(w => ({ x: w.a[0], y0: Math.min(w.a[1], w.b[1]), y1: Math.max(w.a[1], w.b[1]) }));
  const hWalls = walls.filter(w => Math.abs(w.a[1] - w.b[1]) < EPS && Math.abs(w.a[0] - w.b[0]) >= EPS)
    .map(w => ({ y: w.a[1], x0: Math.min(w.a[0], w.b[0]), x1: Math.max(w.a[0], w.b[0]) }));

  const blockedV = (x, y0, y1) => vWalls.some(w => Math.abs(w.x - x) < EPS && w.y0 <= y0 + EPS && w.y1 >= y1 - EPS);
  const blockedH = (y, x0, x1) => hWalls.some(w => Math.abs(w.y - y) < EPS && w.x0 <= x0 + EPS && w.x1 >= x1 - EPS);

  const outside = new Uint8Array(cols * rows);
  const stack = [0];
  outside[0] = 1;
  while (stack.length) {
    const k = stack.pop(), c = k % cols, r = (k - c) / cols;
    const tryCell = (nc, nr, blocked) => {
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) return;
      const nk = nr * cols + nc;
      if (outside[nk] || blocked) return;
      outside[nk] = 1; stack.push(nk);
    };
    tryCell(c + 1, r, blockedV(xs[c + 1], ys[r], ys[r + 1]));
    tryCell(c - 1, r, blockedV(xs[c], ys[r], ys[r + 1]));
    tryCell(c, r + 1, blockedH(ys[r + 1], xs[c], xs[c + 1]));
    tryCell(c, r - 1, blockedH(ys[r], xs[c], xs[c + 1]));
  }

  const inside = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c;
    if (!outside[k]) { inside[k] = 1; continue; }
    const mx = (xs[c] + xs[c + 1]) / 2, my = (ys[r] + ys[r + 1]) / 2;
    if (layout.rooms.some(rm => pointInPoly(mx, my, rm.poly))) inside[k] = 1;
  }
  return { xs, ys, cols, rows, cells: inside, inside: (c, r) => inside[r * cols + c] === 1 };
}

// Grow the footprint by e in every axis direction (Minkowski sum with a square).
// Exact on the grid because the new grid contains every x +/- e.
export function expandGrid(g, e) {
  const xs = uniqSorted(g.xs.flatMap(x => [x - e, x, x + e]));
  const ys = uniqSorted(g.ys.flatMap(y => [y - e, y, y + e]));
  const cols = xs.length - 1, rows = ys.length - 1;
  const src = gridRects(g);
  const cells = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const mx = (xs[c] + xs[c + 1]) / 2, my = (ys[r] + ys[r + 1]) / 2;
    if (src.some(b => mx > b.x0 - e && mx < b.x1 + e && my > b.y0 - e && my < b.y1 + e)) cells[r * cols + c] = 1;
  }
  return { xs, ys, cols, rows, cells, inside: (c, r) => cells[r * cols + c] === 1 };
}

// Disjoint rectangles covering the inside cells (row runs merged downward).
export function gridRects(g) {
  const used = new Uint8Array(g.cols * g.rows), out = [];
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    if (!g.inside(c, r) || used[r * g.cols + c]) continue;
    let c1 = c; while (c1 + 1 < g.cols && g.inside(c1 + 1, r) && !used[r * g.cols + c1 + 1]) c1++;
    let r1 = r;
    const rowFree = rr => { for (let k = c; k <= c1; k++) if (!g.inside(k, rr) || used[rr * g.cols + k]) return false; return true; };
    while (r1 + 1 < g.rows && rowFree(r1 + 1)) r1++;
    for (let rr = r; rr <= r1; rr++) for (let k = c; k <= c1; k++) used[rr * g.cols + k] = 1;
    out.push({ x0: g.xs[c], x1: g.xs[c1 + 1], y0: g.ys[r], y1: g.ys[r1 + 1] });
  }
  return out;
}

// Every maximal axis-aligned rectangle of inside cells.
// The union of hip roofs over these equals the straight-skeleton roof of an
// orthogonal footprint: roof height is pitch times the L-infinity distance to
// the outline, and that distance is the largest over the maximal rectangles.
export function maximalRects(g) {
  const out = [];
  const rowAll = (r, c0, c1) => { if (r < 0 || r >= g.rows) return false; for (let c = c0; c <= c1; c++) if (!g.inside(c, r)) return false; return true; };
  for (let r0 = 0; r0 < g.rows; r0++) {
    const ok = new Array(g.cols).fill(true);
    for (let r1 = r0; r1 < g.rows; r1++) {
      let any = false;
      for (let c = 0; c < g.cols; c++) { ok[c] = ok[c] && g.inside(c, r1); any = any || ok[c]; }
      if (!any) break;
      for (let c = 0; c < g.cols; c++) {
        if (!ok[c] || (c > 0 && ok[c - 1])) continue;
        let c1 = c; while (c1 + 1 < g.cols && ok[c1 + 1]) c1++;
        if (!rowAll(r0 - 1, c, c1) && !rowAll(r1 + 1, c, c1))
          out.push({ x0: g.xs[c], x1: g.xs[c1 + 1], y0: g.ys[r0], y1: g.ys[r1 + 1] });
      }
    }
  }
  return out;
}

// Outline edges of the inside region, merged into straight runs.
// Each edge carries the outward normal so parapets can sit on the right side.
export function boundaryEdges(g) {
  const edges = [];
  const In = (c, r) => c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.inside(c, r);
  for (let r = 0; r <= g.rows; r++) {
    let run = null;
    for (let c = 0; c <= g.cols; c++) {
      const up = In(c, r - 1), dn = In(c, r);
      const kind = c < g.cols && up !== dn ? (dn ? -1 : 1) : 0;
      if (run && (kind !== run.n)) { edges.push({ a: [g.xs[run.c0], g.ys[r]], b: [g.xs[c], g.ys[r]], normal: [0, run.n] }); run = null; }
      if (!run && kind) run = { c0: c, n: kind };
    }
  }
  for (let c = 0; c <= g.cols; c++) {
    let run = null;
    for (let r = 0; r <= g.rows; r++) {
      const lf = In(c - 1, r), rt = In(c, r);
      const kind = r < g.rows && lf !== rt ? (rt ? -1 : 1) : 0;
      if (run && (kind !== run.n)) { edges.push({ a: [g.xs[c], g.ys[run.r0]], b: [g.xs[c], g.ys[r]], normal: [run.n, 0] }); run = null; }
      if (!run && kind) run = { r0: r, n: kind };
    }
  }
  return edges;
}

// Distance from a point to the footprint (0 inside). Used to keep trees clear.
export function distanceToFootprint(rects, x, y) {
  let best = Infinity;
  for (const b of rects) {
    const dx = Math.max(b.x0 - x, 0, x - b.x1), dy = Math.max(b.y0 - y, 0, y - b.y1);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

export function footprintRects(layout) {
  const g = footprintGrid(layout);
  return g ? gridRects(g) : [];
}
