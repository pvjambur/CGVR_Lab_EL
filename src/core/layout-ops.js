// Structural edits that keep the whole layout consistent: when a wall moves, the
// walls joined to it stretch, room floors follow, and doors and windows are refitted
// so they always lie inside their wall without overlapping. Pure functions on a
// layout object (mutated in place), shared by the plan editor, Design mode and the AI.

const TOL = 0.02;
const END_GAP = 0.05;   // schema: openings keep 5 cm from each wall end
const MIN_W = { door: 0.7, window: 0.4, opening: 0.4 };
const r3 = v => Math.round(v * 1000) / 1000;

export function wallLength(w) { return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); }

function frame(w) {
  const len = wallLength(w) || 1e-9;
  const ux = (w.b[0] - w.a[0]) / len, uy = (w.b[1] - w.a[1]) / len;
  return { len, ux, uy, nx: -uy, ny: ux };
}

const same = (p, q) => Math.abs(p[0] - q[0]) < TOL && Math.abs(p[1] - q[1]) < TOL;

// Is p on the segment of w (including its ends)?
function onWall(w, p) {
  const f = frame(w);
  const t = (p[0] - w.a[0]) * f.ux + (p[1] - w.a[1]) * f.uy;
  const d = Math.abs((p[0] - w.a[0]) * f.nx + (p[1] - w.a[1]) * f.ny);
  return d < TOL && t > -TOL && t < f.len + TOL;
}

// Openings and switches are stored as offsets from wall end a. When end a moves,
// shift them so they stay where they were in the room instead of sliding along.
function moveEnd(l, w, end, to) {
  if (end === 'a') {
    const old = w.a;
    w.a = [...to];
    const f = frame(w);
    const dOff = (old[0] - w.a[0]) * f.ux + (old[1] - w.a[1]) * f.uy;
    if (Math.abs(dOff) > 1e-6) {
      for (const o of l.openings) if (o.wall === w.id) o.offset = r3(o.offset + dOff);
      for (const lt of l.lights) if (lt.switch?.wall === w.id) lt.switch.offset = r3(lt.switch.offset + dOff);
    }
  } else w.b = [...to];
}

// Move every wall end and room corner sitting at `from` to `to`.
export function moveJoint(l, from, to) {
  const tgt = [r3(to[0]), r3(to[1])];
  const f = [...from];
  for (const w of l.walls) {
    if (same(w.a, f)) moveEnd(l, w, 'a', tgt);
    if (same(w.b, f)) moveEnd(l, w, 'b', tgt);
  }
  for (const r of l.rooms) r.poly = r.poly.map(p => (same(p, f) ? [...tgt] : p));
  fitOpenings(l);
}

// Slide one wall sideways by `d` metres along its normal (-uy, ux).
export function moveWall(l, wallId, d) { return moveWalls(l, [wallId], d); }

// Slide a run of collinear walls (one room side) by d along the first wall's normal.
// - Walls ending on the run between its two ends stretch with it (T-junctions).
// - At each end of the run: with no wall continuing straight on, it is a corner and
//   the joined walls stretch. With a wall continuing straight on, that wall stays and
//   a short connecting wall closes the step (unless a wall already runs that way).
// - Room outlines along the run move; a room whose edge is longer than the run gets
//   a step in its outline, so floors and the footprint (and so the roof) stay exact.
export function moveWalls(l, wallIds, d) {
  const group = wallIds.map(id => l.walls.find(x => x.id === id)).filter(Boolean);
  if (!group.length || !d) return false;
  const f = frame(group[0]);
  const nx = f.nx * Math.sign(d), ny = f.ny * Math.sign(d); // direction of travel
  const dx = f.nx * d, dy = f.ny * d;
  const shift = p => [r3(p[0] + dx), r3(p[1] + dy)];
  const O = group[0].a;
  const tOf = p => (p[0] - O[0]) * f.ux + (p[1] - O[1]) * f.uy;
  const onLine = p => Math.abs((p[0] - O[0]) * f.nx + (p[1] - O[1]) * f.ny) < TOL;
  const ts = group.flatMap(w => [tOf(w.a), tOf(w.b)]);
  const lo = Math.min(...ts), hi = Math.max(...ts);
  const at = t => [r3(O[0] + f.ux * t), r3(O[1] + f.uy * t)];
  const ends = [at(lo), at(hi)];
  const inSpan = p => onLine(p) && tOf(p) > lo - TOL && tOf(p) < hi + TOL;
  const strictlyInside = p => onLine(p) && tOf(p) > lo + TOL && tOf(p) < hi - TOL;
  const isEnd = p => same(p, ends[0]) || same(p, ends[1]);
  const others = l.walls.filter(w => !group.includes(w));
  const continues = P => others.some(w => (same(w.a, P) && onLine(w.b) && !inSpan(w.b)) || (same(w.b, P) && onLine(w.a) && !inSpan(w.a)));
  const runsWithMove = P => others.some(w => {
    const q = same(w.a, P) ? w.b : same(w.b, P) ? w.a : null;
    return q && ((q[0] - P[0]) * nx + (q[1] - P[1]) * ny) > TOL;
  });
  const stepEnds = ends.filter(continues);

  // 1. Joined walls.
  for (const w of others) {
    for (const end of ['a', 'b']) {
      const p = w[end];
      if (strictlyInside(p) || (isEnd(p) && !stepEnds.some(P => same(P, p)) && !onLine(w[end === 'a' ? 'b' : 'a']))) moveEnd(l, w, end, shift(p));
    }
  }
  // 2. Connectors at stepped ends.
  for (const P of stepEnds) {
    // A wall already running from P the way the run moves now meets the run part-way
    // along (a T-junction), so no connector is needed.
    if (runsWithMove(P)) continue;
    l.walls.push({ id: nextWallId(l), a: [...P], b: shift(P), t: group[0].t });
  }
  // 3. Room outlines.
  for (const r of l.rooms) r.poly = movePoly(r.poly, { onLine, inSpan, strictlyInside, isEnd, stepEnds, shift, tOf, lo, hi, at });
  // 4. The run itself.
  for (const w of group) { moveEnd(l, w, 'a', shift(w.a)); w.b = shift(w.b); }
  if (l.spawn && inSpan([l.spawn.x, l.spawn.y])) [l.spawn.x, l.spawn.y] = shift([l.spawn.x, l.spawn.y]);
  fitOpenings(l);
  return true;
}

function nextWallId(l) {
  let max = 0;
  for (const w of l.walls) { const n = parseInt(w.id.slice(1), 10); if (!isNaN(n) && n > max) max = n; }
  return 'W' + (max + 1);
}

// Move the part of a room outline that lies on the run, inserting step vertices where
// the outline continues past the run along the same line.
function movePoly(poly, g) {
  // Split edges on the line at the run's ends, so the run's span has its own vertices.
  const split = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    split.push(a);
    if (g.onLine(a) && g.onLine(b)) {
      const ta = g.tOf(a), tb = g.tOf(b);
      const cuts = [g.lo, g.hi].filter(t => t > Math.min(ta, tb) + TOL && t < Math.max(ta, tb) - TOL).sort((x, y) => (ta < tb ? x - y : y - x));
      for (const t of cuts) split.push(g.at(t));
    }
  }
  const n = split.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = split[i], prev = split[(i - 1 + n) % n], next = split[(i + 1) % n];
    if (!g.inSpan(p)) { out.push(p); continue; }
    const alongPrev = g.inSpan(prev) && !same(prev, p), alongNext = g.inSpan(next) && !same(next, p);
    if (!alongPrev && !alongNext) { out.push(p); continue; } // touches the run at one point only
    if (g.strictlyInside(p) || !g.isEnd(p)) { out.push(g.shift(p)); continue; }
    // Run end: keep the original corner when the outline carries on along the line.
    const outside = alongPrev ? next : prev;
    const carriesOn = g.onLine(outside) && !g.inSpan(outside);
    if (carriesOn) { if (alongPrev) out.push(g.shift(p), p); else out.push(p, g.shift(p)); }
    else out.push(g.shift(p));
  }
  // Drop repeated points.
  return out.filter((p, i) => !same(p, out[(i - 1 + out.length) % out.length]));
}

// Clamp each opening into its wall and push apart any that overlap.
// Openings that cannot fit at their minimum width are removed and returned.
export function fitOpenings(l) {
  const removed = [];
  for (const w of l.walls) {
    const len = wallLength(w);
    const ops = l.openings.filter(o => o.wall === w.id).sort((a, b) => a.offset - b.offset);
    let cursor = END_GAP;
    for (const o of ops) {
      const maxW = len - 2 * END_GAP;
      if (o.width > maxW) o.width = r3(maxW);
      if (o.width < (MIN_W[o.kind] ?? 0.4) || cursor + o.width > len - END_GAP + 1e-9) { removed.push(o.id); continue; }
      o.offset = r3(Math.max(o.offset, cursor + o.width / 2));
      o.offset = r3(Math.min(o.offset, len - END_GAP - o.width / 2));
      cursor = o.offset + o.width / 2 + 0.02;
    }
    for (const lt of l.lights) if (lt.switch?.wall === w.id) lt.switch.offset = r3(Math.max(0.1, Math.min(len - 0.1, lt.switch.offset)));
  }
  if (removed.length) l.openings = l.openings.filter(o => !removed.includes(o.id));
  // Second pass right to left, for openings pushed past the end by a left neighbour.
  for (const w of l.walls) {
    const len = wallLength(w);
    const ops = l.openings.filter(o => o.wall === w.id).sort((a, b) => b.offset - a.offset);
    let limit = len - END_GAP;
    for (const o of ops) {
      o.offset = r3(Math.min(o.offset, limit - o.width / 2));
      limit = o.offset - o.width / 2 - 0.02;
    }
  }
  return removed;
}

// Move one opening along its wall, keeping clear of its neighbours.
export function moveOpening(l, id, offset) {
  const o = l.openings.find(x => x.id === id);
  if (!o) return false;
  const w = l.walls.find(x => x.id === o.wall);
  const len = wallLength(w);
  let lo = END_GAP + o.width / 2, hi = len - END_GAP - o.width / 2;
  for (const n of l.openings) {
    if (n === o || n.wall !== o.wall) continue;
    if (n.offset < o.offset) lo = Math.max(lo, n.offset + n.width / 2 + 0.02 + o.width / 2);
    else hi = Math.min(hi, n.offset - n.width / 2 - 0.02 - o.width / 2);
  }
  if (hi < lo) return false;
  o.offset = r3(Math.max(lo, Math.min(hi, offset)));
  return true;
}

// Move an opening to the position nearest a plan point on any wall.
export function wallAt(l, x, y, maxDist = 0.5) {
  let best = null, bestD = maxDist;
  for (const w of l.walls) {
    const f = frame(w);
    const t = (x - w.a[0]) * f.ux + (y - w.a[1]) * f.uy;
    if (t < 0 || t > f.len) continue;
    const d = Math.abs((x - w.a[0]) * f.nx + (y - w.a[1]) * f.ny);
    if (d < bestD) { bestD = d; best = { wall: w, offset: t }; }
  }
  return best;
}

export function setWallHeight(l, h) {
  l.defaults.wallHeight = Math.max(2.4, Math.min(5, h));
  for (const o of l.openings) {
    const H = l.defaults.wallHeight;
    if (o.sill + o.height > H - 0.15) o.height = r3(Math.max(0.3, H - 0.15 - o.sill));
  }
  for (const lt of l.lights) lt.h = r3(Math.min(lt.h, l.defaults.wallHeight - 0.3));
}
