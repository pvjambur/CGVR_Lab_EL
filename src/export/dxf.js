// DXF R12 writer: the oldest format every CAD program opens and edits (AutoCAD, FreeCAD,
// LibreCAD, BricsCAD, SketchUp). Units are millimetres, one layer per building element.
import { planDrawing, LAYERS } from './plan-drawing.js';
import { elevation, section } from './elevation-drawing.js';

const g = (c, v) => `${c}\r\n${v}\r\n`;
const n = v => (Math.round(v * 1000 * 100) / 100).toString(); // metres to mm
const ascii = s => String(s).replace(/[^\x20-\x7e]/g, '?');

function head(layers, ext) {
  let s = g(0, 'SECTION') + g(2, 'HEADER') + g(9, '$ACADVER') + g(1, 'AC1009') + g(9, '$INSUNITS') + g(70, 4) + g(9, '$MEASUREMENT') + g(70, 1);
  s += g(9, '$EXTMIN') + g(10, n(ext[0])) + g(20, n(ext[1])) + g(30, 0) + g(9, '$EXTMAX') + g(10, n(ext[2])) + g(20, n(ext[3])) + g(30, 0) + g(0, 'ENDSEC');
  s += g(0, 'SECTION') + g(2, 'TABLES') + g(0, 'TABLE') + g(2, 'LTYPE') + g(70, 2);
  s += g(0, 'LTYPE') + g(2, 'CONTINUOUS') + g(70, 64) + g(3, 'Solid line') + g(72, 65) + g(73, 0) + g(40, 0);
  s += g(0, 'LTYPE') + g(2, 'DASHED') + g(70, 64) + g(3, '__ __ __') + g(72, 65) + g(73, 2) + g(40, 150) + g(49, 100) + g(49, -50) + g(0, 'ENDTAB');
  s += g(0, 'TABLE') + g(2, 'LAYER') + g(70, Object.keys(layers).length + 1) + g(0, 'LAYER') + g(2, '0') + g(70, 64) + g(62, 7) + g(6, 'CONTINUOUS');
  for (const [k, c] of Object.entries(layers)) s += g(0, 'LAYER') + g(2, k) + g(70, 64) + g(62, c) + g(6, 'CONTINUOUS');
  s += g(0, 'ENDTAB') + g(0, 'TABLE') + g(2, 'STYLE') + g(70, 1) + g(0, 'STYLE') + g(2, 'STANDARD') + g(70, 0) + g(40, 0) + g(41, 1) + g(50, 0) + g(71, 0) + g(42, 150) + g(3, 'txt') + g(4, '') + g(0, 'ENDTAB') + g(0, 'ENDSEC');
  return s;
}

// Drawing primitives have y down; CAD has y up.
function entity(p, ox, oy) {
  const X = q => n(q[0] + ox), Y = q => n(-q[1] + oy), base = g(8, p.layer) + (p.dash ? g(6, 'DASHED') : '');
  if (p.t === 'line') return g(0, 'LINE') + base + g(10, X(p.a)) + g(20, Y(p.a)) + g(30, 0) + g(11, X(p.b)) + g(21, Y(p.b)) + g(31, 0);
  if (p.t === 'poly') return g(0, 'POLYLINE') + base + g(66, 1) + g(10, 0) + g(20, 0) + g(30, 0) + g(70, p.closed ? 1 : 0)
    + p.pts.map(q => g(0, 'VERTEX') + g(8, p.layer) + g(10, X(q)) + g(20, Y(q)) + g(30, 0)).join('') + g(0, 'SEQEND') + g(8, p.layer);
  if (p.t === 'arc') {
    if (p.a1 - p.a0 >= 359.9) return g(0, 'CIRCLE') + base + g(10, X(p.c)) + g(20, Y(p.c)) + g(30, 0) + g(40, n(p.r));
    const w = a => (((a % 360) + 360) % 360).toFixed(3); // flipping y reverses the sweep
    return g(0, 'ARC') + base + g(10, X(p.c)) + g(20, Y(p.c)) + g(30, 0) + g(40, n(p.r)) + g(50, w(-p.a1)) + g(51, w(-p.a0));
  }
  if (p.t === 'text') return g(0, 'TEXT') + base + g(10, X(p.p)) + g(20, Y(p.p)) + g(30, 0) + g(40, n(p.h)) + g(1, ascii(p.s)) + g(50, p.rot || 0) + g(7, 'STANDARD') + g(72, 1) + g(11, X(p.p)) + g(21, Y(p.p)) + g(31, 0);
  return ''; // fills are for print only
}

// Plan, four elevations and a section laid out side by side at 1:1 in model space.
export function layoutToDxf(l, { sizeOf }) {
  const ents = [], put = (prims, ox, oy) => { for (const p of prims) ents.push(entity(p, ox, oy)); };
  const title = (s, x, y) => put([{ t: 'text', layer: 'TEXT', p: [0, 0], s, h: 0.3 }], x, y);
  put(planDrawing(l, { sizeOf }), 0, 0);
  const xs = l.walls.flatMap(w => [w.a[0], w.b[0]]), ys = l.walls.flatMap(w => [w.a[1], w.b[1]]), x1 = Math.max(...xs), y1 = Math.max(...ys);
  title('FLOOR PLAN 1:1 (mm)', (Math.min(...xs) + x1) / 2, -y1 - 2.4);
  let ox = x1 + 6, top = 0;
  [['SOUTH ELEVATION', elevation(l, 'south')], ['NORTH ELEVATION', elevation(l, 'north')], ['EAST ELEVATION', elevation(l, 'east')], ['WEST ELEVATION', elevation(l, 'west')], ['SECTION A-A', section(l)]].forEach(([s, d], i) => {
    const cx = ox + d.w / 2 + (i % 2) * 18, cy = -(Math.floor(i / 2) * 9) - 5; put(d.prims, cx, cy); title(s, cx, cy - 0.9); top = Math.max(top, cx + d.w / 2);
  });
  return head(LAYERS, [Math.min(...xs) - 2, -y1 - 3, top, 2]) + g(0, 'SECTION') + g(2, 'ENTITIES') + ents.join('') + g(0, 'ENDSEC') + g(0, 'EOF');
}

// Every triangle of the 3D house as 3DFACE entities, on a layer per kind of element.
export function facesToDxf(faces) {
  const colors = { WALLS_3D: 7, ROOF_3D: 1, FLOORS_3D: 8, DOORS_3D: 30, WINDOWS_3D: 4, FURNITURE_3D: 9 }, out = [];
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const { layer, p } of faces) {
    const q = p.map(([x, y, z]) => [x, -z, y]); // world (x, up, south) to CAD (x, north, up)
    for (const v of q) for (const i of [0, 1]) { lo[i] = Math.min(lo[i], v[i]); hi[i] = Math.max(hi[i], v[i]); }
    q.push(q[2]);
    out.push(g(0, '3DFACE') + g(8, layer) + q.map((v, i) => g(10 + i, n(v[0])) + g(20 + i, n(v[1])) + g(30 + i, n(v[2]))).join(''));
  }
  return head(colors, [...lo, ...hi]) + g(0, 'SECTION') + g(2, 'ENTITIES') + out.join('') + g(0, 'ENDSEC') + g(0, 'EOF');
}
