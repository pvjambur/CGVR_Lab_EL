// Measured floor plan as plain primitives in plan metres (y grows down the sheet).
// Both the DXF file and the blueprint PDF are drawn from this one list.
//   { t: 'line'|'poly'|'arc'|'text'|'fill', layer, ... }
import { wallFrame, wallPieces } from '../core/geometry.js';
import { polyBounds, pointInPoly } from '../core/placement.js';

export const LAYERS = {
  WALLS: 7, DOORS: 30, WINDOWS: 4, FURNITURE: 8, FIXTURES: 5, ELECTRICAL: 2, DIMENSIONS: 3, TEXT: 7, ROOF: 1, SECTION: 6,
};
const line = (layer, a, b, extra) => ({ t: 'line', layer, a, b, ...extra });
const poly = (layer, pts, closed = true) => ({ t: 'poly', layer, pts, closed });
const arc = (layer, c, r, a0 = 0, a1 = 360) => ({ t: 'arc', layer, c, r, a0, a1 }); // degrees, sheet y down
const text = (layer, p, s, h, o) => ({ t: 'text', layer, p, s, h, align: 'middle', rot: 0, ...o });

const quadOf = (w, u0, u1) => {
  const f = wallFrame(w), h = w.t / 2, P = (u, v) => [f.ax + f.ux * u - f.uz * v, f.az + f.uz * u + f.ux * v];
  return [P(u0, -h), P(u1, -h), P(u1, h), P(u0, h)];
};

// Solid wall parts at window height, as quads.
export function wallQuads(l) {
  return l.walls.flatMap(w => wallPieces(w, l.openings.filter(o => o.wall === w.id), l.defaults.wallHeight)
    .filter(p => p.kind === 'solid').map(p => quadOf(w, p.u0, p.u1)));
}

// Parts of segment ab that are not strictly inside the convex quad q.
function outsideOf([a, b], q) {
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  const area = q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0), sg = Math.sign(area);
  for (let i = 0; i < 4; i++) {
    const p = q[i], n = q[(i + 1) % 4], ex = n[0] - p[0], ey = n[1] - p[1], len = Math.hypot(ex, ey);
    const at = t => (sg * (ex * (a[1] + dy * t - p[1]) - ey * (a[0] + dx * t - p[0]))) / len - 1e-4;
    const d0 = at(0), d1 = at(1);
    if (d0 <= 0 && d1 <= 0) return [[a, b]];
    if (d0 <= 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 <= 0) t1 = Math.min(t1, d0 / (d0 - d1));
  }
  if (t1 - t0 < 1e-6) return [[a, b]];
  const P = t => [a[0] + dx * t, a[1] + dy * t], out = [];
  if (t0 > 1e-4) out.push([a, P(t0)]);
  if (t1 < 1 - 1e-4) out.push([P(t1), b]);
  return out;
}

// Outline of all wall quads together: no lines where walls run into each other.
export function wallOutline(quads) {
  const segs = [];
  quads.forEach((q, i) => q.forEach((p, k) => {
    let parts = [[p, q[(k + 1) % 4]]];
    quads.forEach((o, j) => { if (j !== i) parts = parts.flatMap(s => outsideOf(s, o)); });
    segs.push(...parts);
  }));
  return mergeCollinear(segs.filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.004));
}

function mergeCollinear(segs) {
  const lines = new Map();
  for (const [a, b] of segs) {
    let dx = b[0] - a[0], dy = b[1] - a[1]; const n = Math.hypot(dx, dy); dx /= n; dy /= n;
    if (dx < -1e-6 || (Math.abs(dx) < 1e-6 && dy < 0)) { dx = -dx; dy = -dy; }
    const off = a[0] * -dy + a[1] * dx, key = [dx.toFixed(3), dy.toFixed(3), off.toFixed(3)].join();
    if (!lines.has(key)) lines.set(key, { dx, dy, off, iv: [] });
    const s = [a[0] * dx + a[1] * dy, b[0] * dx + b[1] * dy].sort((p, q) => p - q); lines.get(key).iv.push(s);
  }
  const out = [];
  for (const { dx, dy, off, iv } of lines.values()) {
    iv.sort((p, q) => p[0] - q[0]); let cur = null;
    const P = s => [dx * s - dy * off, dy * s + dx * off];
    for (const s of iv) { if (cur && s[0] <= cur[1] + 0.006) cur[1] = Math.max(cur[1], s[1]); else { if (cur) out.push([P(cur[0]), P(cur[1])]); cur = [...s]; } }
    if (cur) out.push([P(cur[0]), P(cur[1])]);
  }
  return out;
}

function doorSymbol(l, o, w) {
  const f = wallFrame(w), room = l.rooms.find(r => r.id === o.swingInto), out = [];
  const end = o.hinge === 'end', u = o.offset + (end ? 1 : -1) * o.width / 2, dir = end ? -1 : 1;
  const c = room ? polyBounds(room.poly) : null;
  let nx = -f.uz, nz = f.ux;
  if (c && (c.cx - f.ax) * nx + (c.cy - f.az) * nz < 0) { nx = -nx; nz = -nz; }
  const base = [f.ax + f.ux * u + nx * w.t / 2, f.az + f.uz * u + nz * w.t / 2];
  const tip = [base[0] + nx * o.width, base[1] + nz * o.width];
  out.push(line('DOORS', base, tip, { weight: 2 }));
  let a0 = Math.atan2(f.uz * dir, f.ux * dir) * 180 / Math.PI, a1 = Math.atan2(nz, nx) * 180 / Math.PI;
  if (((a1 - a0) % 360 + 360) % 360 > 180) [a0, a1] = [a1, a0];
  out.push(arc('DOORS', base, o.width, a0, a1 < a0 ? a1 + 360 : a1));
  return out;
}

const FIXED = /toilet|sink|stove|fridge|washer|cabinet/;
function furnitureSymbol(f, size) {
  const [w, , d] = size, a = (f.rot?.[1] || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), s = f.scale || [1, 1, 1];
  const L = FIXED.test(f.type) ? 'FIXTURES' : 'FURNITURE';
  const P = (x, z) => [f.x + ca * x * s[0] + sa * z * s[2], f.y - sa * x * s[0] + ca * z * s[2]];
  const box = (x0, z0, x1, z1) => poly(L, [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]);
  const W = w / 2, D = d / 2, out = [];
  const ring = (x, z, r) => arc(L, P(x, z), r);
  if (f.type === 'plant' || f.type.endsWith('lamp')) { out.push(ring(0, 0, Math.min(W, D))); out.push(line(L, P(-W * 0.6, 0), P(W * 0.6, 0)), line(L, P(0, -D * 0.6), P(0, D * 0.6))); return out; }
  out.push(box(-W, -D, W, D));
  if (/^bed_/.test(f.type)) { const n = f.type === 'bed_double' ? 2 : 1, g = w / n; for (let i = 0; i < n; i++) out.push(box(-W + g * i + 0.08, -D + 0.1, -W + g * (i + 1) - 0.08, -D + 0.48)); out.push(line(L, P(-W, -D + 0.62), P(W, -D + 0.62))); }
  if (/sofa|armchair/.test(f.type)) { out.push(box(-W + 0.14, -D + 0.2, W - 0.14, D)); if (f.type === 'sofa') out.push(line(L, P(0, -D + 0.2), P(0, D))); }
  if (f.type === 'toilet') out.push(line(L, P(-W, -D + d * 0.32), P(W, -D + d * 0.32)), ring(0, d * 0.14, Math.min(W, D * 0.6) * 0.8));
  if (/sink/.test(f.type)) out.push(box(-W * 0.65, -D * 0.5, W * 0.65, D * 0.6));
  if (f.type === 'stove') for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(ring(x * W * 0.45, z * D * 0.45, W * 0.28));
  if (/wardrobe|cabinet|tv_unit/.test(f.type)) out.push(line(L, P(-W, -D), P(W, D)));
  if (/fridge|washer/.test(f.type)) out.push(line(L, P(-W, -D), P(W, D)), line(L, P(W, -D), P(-W, D)));
  if (/chair/.test(f.type)) out.push(line(L, P(-W, -D * 0.65), P(W, -D * 0.65)));
  return out;
}

const mm = v => String(Math.round(v * 1000));
function dimension(a, b, off, n) {
  // a, b on the measured line; the dimension line sits `off` away along n.
  const A = [a[0] + n[0] * off, a[1] + n[1] * off], B = [b[0] + n[0] * off, b[1] + n[1] * off];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, k = 0.07;
  const tick = p => line('DIMENSIONS', [p[0] - (ux + n[0]) * k, p[1] - (uy + n[1]) * k], [p[0] + (ux + n[0]) * k, p[1] + (uy + n[1]) * k], { weight: 2 });
  const ext = (p, q) => line('DIMENSIONS', [p[0] + n[0] * 0.2, p[1] + n[1] * 0.2], [q[0] + n[0] * 0.08, q[1] + n[1] * 0.08]);
  const vert = Math.abs(uy) > Math.abs(ux);
  const s = mm(len), h = len < 0.62 ? 0.1 : 0.14;
  // Text sits above a horizontal line and left of a vertical one, readable from the bottom or right.
  const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], p = vert ? [m[0] - 0.05, m[1]] : [m[0], m[1] - 0.05];
  return [line('DIMENSIONS', A, B), tick(A), tick(B), ext(a, A), ext(b, B), text('DIMENSIONS', p, s, h, { rot: vert ? 90 : 0 })];
}

function chain(l, side, e) {
  const horiz = side === 'north' || side === 'south', n = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[side];
  const at = { north: e.y0, south: e.y1, east: e.x1, west: e.x0 }[side], k = horiz ? 0 : 1, out = [];
  const lo = horiz ? e.x0 : e.y0, hi = horiz ? e.x1 : e.y1, P = v => (horiz ? [v, at] : [at, v]);
  const walls = l.walls.filter(w => Math.abs(w.a[1 - k] - w.b[1 - k]) < 0.01 && Math.abs(w.a[1 - k] - at) <= w.t);
  const row = (vals, off) => {
    const v = [...new Set(vals.map(q => Math.round(q * 1000) / 1000))].sort((p, q) => p - q);
    for (let i = 0; i + 1 < v.length; i++) if (v[i + 1] - v[i] > 0.05) out.push(...dimension(P(v[i]), P(v[i + 1]), off, n));
  };
  const ops = l.openings.filter(o => walls.some(w => w.id === o.wall)).flatMap(o => {
    const f = wallFrame(walls.find(w => w.id === o.wall)), c = (horiz ? f.ax : f.az) + (horiz ? f.ux : f.uz) * o.offset;
    return [c - o.width / 2, c + o.width / 2];
  });
  if (ops.length) row([lo, hi, ...ops], 0.55);
  const joints = l.walls.flatMap(w => [w.a, w.b]).filter(p => Math.abs(p[1 - k] - at) <= 0.2).map(p => p[k]).filter(v => v > lo + 0.3 && v < hi - 0.3);
  if (joints.length) row([lo, hi, ...joints], 1.0);
  row([lo, hi], 1.45);
  return out;
}

export function extents(l) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of wallQuads(l)) for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}

const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
export const roomArea = r => area(r.poly);

// Label position: a rectangle of lw x lh as clear as possible of furniture, door swings and lamps.
function labelSpot(l, room, sizeOf, lw, lh) {
  const b = polyBounds(room.poly), rects = [];
  for (const f of l.furniture) {
    const s = sizeOf(f.type); if (!s || f.elev > 1 || f.type === 'rug') continue;
    const turned = Math.abs(Math.sin((f.rot?.[1] || 0) * Math.PI / 180)) > 0.7; rects.push([f.x, f.y, (turned ? s[2] : s[0]) / 2, (turned ? s[0] : s[2]) / 2]);
  }
  for (const o of l.openings) if (o.kind === 'door' && o.swingInto === room.id) {
    const f = wallFrame(l.walls.find(w => w.id === o.wall)), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset;
    const sx = Math.abs(f.ux) > 0.5 ? 0 : Math.sign(b.cx - x), sy = Math.abs(f.ux) > 0.5 ? Math.sign(b.cy - y) : 0; rects.push([x + sx * o.width / 2, y + sy * o.width / 2, o.width / 2, o.width / 2]);
  }
  for (const t of l.lights) rects.push([t.x, t.y, 0.1, 0.1]);
  let best = [b.cx, b.cy], score = -Infinity;
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const x = b.x0 + (b.x1 - b.x0) * i / 24, y = b.y0 + (b.y1 - b.y0) * j / 24;
    if (!pointInPoly(x, y, room.poly)) continue;
    let d = Math.min(x - b.x0 - lw / 2, b.x1 - x - lw / 2, y - b.y0 - lh / 2, b.y1 - y - lh / 2) - 0.08, bad = d < 0 ? d * 30 : 0;
    for (const [fx, fy, hw, hd] of rects) { const px = Math.abs(x - fx) - hw - lw / 2, py = Math.abs(y - fy) - hd - lh / 2; if (px < 0 && py < 0) bad += Math.max(px, py) * (hw < 0.2 ? 0.4 : 1); else d = Math.min(d, Math.max(px, py)); }
    const v = bad < 0 ? bad : Math.min(d, 0.6) - Math.hypot(x - b.cx, y - b.cy) * 0.05;
    if (v > score) { score = v; best = [x, y]; }
  }
  return best;
}

export function planDrawing(l, { sizeOf, dims = true, furniture = true, cut = null } = {}) {
  const out = [], quads = wallQuads(l), e = extents(l);
  for (const q of quads) out.push({ t: 'fill', layer: 'WALLS', pts: q });
  for (const [a, b] of wallOutline(quads)) out.push(line('WALLS', a, b, { weight: 3 }));
  if (furniture) for (const f of [...l.furniture].sort((p, q) => (p.elev || 0) - (q.elev || 0))) {
    const s = sizeOf(f.type); if (!s) continue;
    if (/ceiling/.test(f.type)) { out.push({ ...arc('ELECTRICAL', [f.x, f.y], 0.3), dash: true }, line('ELECTRICAL', [f.x - 0.3, f.y], [f.x + 0.3, f.y], { dash: true }), line('ELECTRICAL', [f.x, f.y - 0.3], [f.x, f.y + 0.3], { dash: true })); continue; }
    out.push(...furnitureSymbol(f, s));
  }
  let nd = 0, nw = 0;
  for (const o of l.openings) {
    const w = l.walls.find(v => v.id === o.wall); if (!w) continue;
    const f = wallFrame(w), P = (u, v) => [f.ax + f.ux * u - f.uz * v, f.az + f.uz * u + f.ux * v], a = o.offset - o.width / 2, b = o.offset + o.width / 2, h = w.t / 2;
    // Tags sit on the outside of the wall for windows and beside the leaf for doors.
    const inside = l.rooms.some(r => pointInPoly(...P(o.offset, h + 0.1), r.poly)) ? -1 : 1;
    if (o.kind === 'window') {
      for (const v of [-h, 0, h]) out.push(line('WINDOWS', P(a, v), P(b, v)));
      out.push(line('WINDOWS', P(a, -h), P(a, h)), line('WINDOWS', P(b, -h), P(b, h)));
      const p = P(o.offset, inside * (h + 0.2)); out.push(text('WINDOWS', [p[0], p[1] + 0.05], 'W' + ++nw, 0.13));
    } else if (o.kind === 'door') {
      out.push(...doorSymbol(l, o, w)); const p = P(o.offset, inside * (h + 0.2)); out.push(text('DOORS', [p[0], p[1] + 0.05], 'D' + ++nd, 0.13));
    } else for (const v of [-h, h]) out.push(line('DOORS', P(a, v), P(b, v), { dash: true }));
  }
  for (const lt of l.lights) { const r = 0.09, k = r * 0.7; out.push(arc('ELECTRICAL', [lt.x, lt.y], r), line('ELECTRICAL', [lt.x - k, lt.y - k], [lt.x + k, lt.y + k]), line('ELECTRICAL', [lt.x - k, lt.y + k], [lt.x + k, lt.y - k])); }
  for (const r of l.rooms) {
    const b = polyBounds(r.poly), h = Math.min(0.17, (b.x1 - b.x0) / (r.name.length * 1.55));
    const [x, my] = labelSpot(l, r, sizeOf, Math.max(r.name.length * 0.76, 7) * h, h * 3.4), y = my - h * 0.7;
    out.push(text('TEXT', [x, y - 0.02], r.name.toUpperCase(), h, { bold: true }),
      text('TEXT', [x, y + h * 1.15], `${mm(b.x1 - b.x0)} x ${mm(b.y1 - b.y0)}`, h * 0.74), text('TEXT', [x, y + h * 2.15], roomArea(r).toFixed(1) + ' m2', h * 0.74));
  }
  if (cut !== null) for (const [x, k] of [[e.x0 - 0.42, -1], [e.x1 + 0.42, 1]]) {
    // Section marks point in the viewing direction (north).
    out.push(line('SECTION', [x, cut], [x + k * 0.1, cut], { weight: 3 }), { t: 'fill', layer: 'SECTION', pts: [[x - 0.09, cut], [x + 0.09, cut], [x, cut - 0.17]] }, text('SECTION', [x, cut + 0.2], 'A', 0.17, { bold: true }));
  }
  if (dims) for (const s of ['north', 'south', 'east', 'west']) out.push(...chain(l, s, e));
  return out;
}

// Rows for the door, window and room schedules, numbered like the tags on the plan.
export function schedules(l) {
  let nd = 0, nw = 0; const doors = [], windows = [];
  for (const o of l.openings) {
    if (o.kind === 'door') doors.push(['D' + ++nd, (o.label || 'Door'), mm(o.width), mm(o.height), '-']);
    else if (o.kind === 'window') windows.push(['W' + ++nw, 'Sliding window', mm(o.width), mm(o.height), mm(o.sill)]);
  }
  return { doors, windows, rooms: l.rooms.map(r => [r.name, roomArea(r).toFixed(2), r.floor]) };
}
