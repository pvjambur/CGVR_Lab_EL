// Elevations and a cross section, in metres with y down (ground line at y = 0).
import { wallFrame } from '../core/geometry.js';
import { footprintGrid, expandGrid, maximalRects, isOrthogonal } from '../core/footprint.js';
import { roofSettings } from '../core/roof-settings.js';
import { pointInPoly, polyBounds } from '../core/placement.js';
import { extents, roomArea } from './plan-drawing.js';

const OV = 0.45;
const line = (layer, a, b, extra) => ({ t: 'line', layer, a, b, ...extra });
const poly = (layer, pts, extra) => ({ t: 'poly', layer, pts, closed: true, ...extra });
const text = (layer, p, s, h, o) => ({ t: 'text', layer, p, s, h, align: 'middle', rot: 0, ...o });
const mm = v => String(Math.round(v * 1000));

// Roof height above ground at a plan point; -1 outside the eaves.
export function roofHeight(l) {
  const s = roofSettings(l), H = l.defaults.wallHeight, k = Math.tan(s.pitchDeg * Math.PI / 180);
  const e = extents(l), g = isOrthogonal(l) ? footprintGrid(l) : null;
  const rects = g ? maximalRects(expandGrid(g, (l.defaults.extT ?? 0.23) / 2 + OV)) : [{ x0: e.x0 - OV, x1: e.x1 + OV, y0: e.y0 - OV, y1: e.y1 + OV }];
  return (x, y) => {
    let best = -1;
    for (const b of rects) { const d = Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y); if (d >= -1e-6) best = Math.max(best, H + k * (d - OV)); }
    return best;
  };
}

// Upper outline of a sampled profile, reduced to its corner points.
function profile(f, a, b, n = 480) {
  const pts = []; for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; pts.push([u, f(u)]); }
  const out = [pts[0]];
  for (let i = 1; i < n; i++) if (Math.abs((pts[i + 1][1] - pts[i][1]) - (pts[i][1] - pts[i - 1][1])) > 2e-4) out.push(pts[i]);
  out.push(pts[n]); return out;
}

export function elevation(l, side) {
  const e = extents(l), H = l.defaults.wallHeight, out = [], roof = roofSettings(l);
  const horiz = side === 'north' || side === 'south', flip = side === 'north' || side === 'east' ? -1 : 1;
  const lo = horiz ? e.x0 : e.y0, hi = horiz ? e.x1 : e.y1, mid = (lo + hi) / 2, U = v => (v - mid) * flip;
  const dlo = horiz ? e.y0 : e.x0, dhi = horiz ? e.y1 : e.x1;
  const box = (a, b, y0, y1, layer, ex) => out.push(poly(layer, [[U(a), -y0], [U(b), -y0], [U(b), -y1], [U(a), -y1]], ex));
  // The eaves hang below wall height and hide the last strip of wall.
  box(lo, hi, 0, roof.style === 'hip' ? H - OV * Math.tan(roof.pitchDeg * Math.PI / 180) : H, 'WALLS', { weight: 3 });
  const n = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[side];
  let nw = 0, nd = 0;
  for (const o of l.openings) {
    const tag = o.kind === 'window' ? 'W' + ++nw : o.kind === 'door' ? 'D' + ++nd : '';
    const w = l.walls.find(v => v.id === o.wall), f = wallFrame(w);
    if (Math.abs(horiz ? f.ux : f.uz) < 0.9) continue;
    const cx = f.ax + f.ux * o.offset, cy = f.az + f.uz * o.offset, d = w.t / 2 + 0.1;
    // Seen from this side only when nothing but open air lies in front of the wall.
    if (l.rooms.some(r => pointInPoly(cx + n[0] * d, cy + n[1] * d, r.poly))) continue;
    if (!l.rooms.some(r => pointInPoly(cx - n[0] * d, cy - n[1] * d, r.poly))) continue;
    const c = horiz ? cx : cy, a = c - o.width / 2, b = c + o.width / 2, y0 = o.sill || 0, y1 = y0 + o.height, L = o.kind === 'window' ? 'WINDOWS' : 'DOORS';
    box(a, b, y0, y1, L, { weight: 2 });
    if (o.kind === 'window') { box(a + 0.05, c, y0 + 0.05, y1 - 0.05, L); box(c, b - 0.05, y0 + 0.05, y1 - 0.05, L); out.push(line(L, [U(a - 0.06), -y0 + 0.05], [U(b + 0.06), -y0 + 0.05])); }
    else { box(a + 0.07, b - 0.07, 0, y1 - 0.07, L); out.push({ t: 'arc', layer: L, c: [U(b - 0.17), -1], r: 0.03, a0: 0, a1: 360 }); }
    out.push(text('TEXT', [U(c), -(y0 + y1) / 2 + 0.04], tag, 0.13));
  }
  let top = H;
  if (roof.style === 'hip') {
    const h = roofHeight(l), ends = horiz ? [e.x0, e.x1] : [e.y0, e.y1];
    const p = profile(u => { let m = -1; for (let i = 0; i <= 60; i++) { const v = dlo + (dhi - dlo) * i / 60; m = Math.max(m, horiz ? h(u, v) : h(v, u)); } return m; }, ends[0] - OV, ends[1] + OV);
    top = Math.max(...p.map(q => q[1]));
    out.push(poly('ROOF', p.map(([u, y]) => [U(u), -y]), { weight: 3 }));
    const eave = Math.min(p[0][1], p[p.length - 1][1]);
    for (let y = eave + 0.32; y < top - 0.05; y += 0.32) { const xs = p.map((q, i) => { const r = p[i + 1]; return r && (q[1] - y) * (r[1] - y) < 0 ? q[0] + (r[0] - q[0]) * (y - q[1]) / (r[1] - q[1]) : null; }).filter(v => v !== null); for (let i = 0; i + 1 < xs.length; i += 2) out.push(line('ROOF', [U(xs[i]), -y], [U(xs[i + 1]), -y])); }
  } else if (roof.style === 'flat') { top = H + 1.05; box(lo, hi, H, H + 0.15, 'ROOF', { weight: 2 }); box(lo, hi, H + 0.15, top, 'ROOF', { weight: 3 }); }
  out.push(line('SECTION', [U(lo) - flip * 1.4, 0], [U(hi) + flip * 1.4, 0], { weight: 3 }));
  out.push(...levels([['FFL', 0], ['CEILING', H], ['TOP', top]], (hi - lo) / 2 + 0.75));
  return { prims: out, w: hi - lo + 3.2, h: top + 0.5, top };
}

function levels(list, x) {
  const out = [];
  for (const [n, y] of list) out.push(line('DIMENSIONS', [x - 0.15, -y], [x + 0.75, -y]), text('DIMENSIONS', [x + 0.3, -y - 0.05], `${n} +${mm(y)}`, 0.11));
  return out;
}

// Section on a vertical plane y = cut, looking north. Default: through the largest room.
export function sectionCut(l) {
  const big = [...l.rooms].sort((a, b) => roomArea(b) - roomArea(a))[0], b = polyBounds(big.poly);
  return b.y0 + (b.y1 - b.y0) * 0.36;
}

export function section(l, cut = sectionCut(l)) {
  const e = extents(l), H = l.defaults.wallHeight, out = [], roof = roofSettings(l), mid = (e.x0 + e.x1) / 2, U = v => v - mid;
  const solid = (x0, x1, y0, y1) => { const pts = [[U(x0), -y0], [U(x1), -y0], [U(x1), -y1], [U(x0), -y1]]; out.push({ t: 'fill', layer: 'SECTION', pts }, poly('SECTION', pts, { weight: 2 })); };
  solid(e.x0 - 0.3, e.x1 + 0.3, -0.15, 0);
  for (const w of l.walls) {
    const f = wallFrame(w); if (Math.abs(f.uz) < 0.05) continue;
    const u = (cut - f.az) / f.uz; if (u < 0 || u > f.len) continue;
    const x = f.ax + f.ux * u, h = w.t / 2 / Math.abs(f.uz), o = l.openings.find(q => q.wall === w.id && Math.abs(q.offset - u) < q.width / 2);
    if (!o) solid(x - h, x + h, 0, H);
    else { if (o.sill > 0.01) solid(x - h, x + h, 0, o.sill); solid(x - h, x + h, (o.sill || 0) + o.height, H); }
  }
  // Doors and windows of the walls seen beyond the cut.
  for (const r of l.rooms) {
    const b = polyBounds(r.poly); if (!(cut > b.y0 && cut < b.y1)) continue;
    for (const o of l.openings) {
      const w = l.walls.find(v => v.id === o.wall); if (Math.abs(w.a[1] - w.b[1]) > 0.01 || Math.abs(w.a[1] - b.y0) > 0.15) continue;
      const f = wallFrame(w), c = f.ax + f.ux * o.offset; if (c < b.x0 || c > b.x1) continue;
      const y0 = o.sill || 0; out.push(poly(o.kind === 'window' ? 'WINDOWS' : 'DOORS', [[U(c - o.width / 2), -y0], [U(c + o.width / 2), -y0], [U(c + o.width / 2), -y0 - o.height], [U(c - o.width / 2), -y0 - o.height]]));
    }
    out.push(text('TEXT', [U(b.cx), -H + 0.4], r.name.toUpperCase(), 0.15, { bold: true }));
  }
  let top = H;
  if (roof.style === 'hip') {
    const h = roofHeight(l), p = profile(x => h(x, cut), e.x0 - OV, e.x1 + OV); top = Math.max(...p.map(q => q[1]));
    out.push(poly('ROOF', [...p.map(([x, y]) => [U(x), -y]), ...[...p].reverse().map(([x, y]) => [U(x), -y + 0.12])], { weight: 2 }), line('ROOF', [U(e.x0), -H], [U(e.x1), -H], { weight: 2 }));
  } else if (roof.style === 'flat') { top = H + 1.05; solid(e.x0, e.x1, H, H + 0.15); solid(e.x0, e.x0 + 0.15, H + 0.15, top); solid(e.x1 - 0.15, e.x1, H + 0.15, top); }
  out.push(line('SECTION', [U(e.x0) - 1.2, 0], [U(e.x1) + 1.2, 0], { weight: 3 }), ...levels([['FFL', 0], ['CEILING', H], ['TOP', top]], (e.x1 - e.x0) / 2 + 0.85));
  return { prims: out, w: e.x1 - e.x0 + 3.4, h: top + 0.7, top, cut };
}
