// Structural sheets of the blueprint set: stress on one, vibration and earthquake on the other.
import { checkStructure } from '../structure/index.js';
import { stressGraphs, dynamicGraphs } from '../structure/graphs.js';
import { plot, stressPlan, band, BANDS } from '../structure/plot.js';
import { A } from '../structure/loads.js';

const INK = [0.95, 0.97, 1], SOFT = [0.72, 0.83, 0.95], FS = 2.5;
const COL = { ink: INK, soft: SOFT, axis: SOFT, grid: [0.17, 0.33, 0.55], limit: INK, bad: [1, 0.6, 0.55], s1: [0.55, 0.8, 1], s2: [1, 0.7, 0.45], s3: [0.5, 0.9, 0.78] };
const RAMP = [[0.2, 0.38, 0.62], [0.33, 0.55, 0.82], [0.55, 0.78, 1], [0.9, 0.96, 1], [1, 0.6, 0.55]];

const head = (pdf, title, note, x, y) => { pdf.fill(...INK).text(title, x, y, 3.4, { font: 3 }); if (note) pdf.fill(...SOFT).text(note, x, y + 4, 2.2, { font: 2 }); };
function graph(pdf, g, x, y, w, h) {
  head(pdf, g.title, g.note, x, y);
  const oy = y + 6.5; for (const p of plot(g, w, h - 6.5, FS).prims) {
    const c = COL[p.role], at = q => [x + q[0], oy + q[1]];
    if (p.t === 'text') pdf.fill(...c).text(p.s, x + p.x, oy + p.y, FS * 0.95, { font: 2, align: p.align });
    else if (p.t === 'rect') { if (p.h > 0) pdf.fill(...c).rect(x + p.x, oy + p.y, p.w, p.h, 'f'); }
    else if (p.t === 'dot') pdf.fill(...c).arc(x + p.x, oy + p.y, p.r, 0, 360, 'f');
    else if (p.t === 'area') pdf.fill(0.13, 0.32, 0.56).path(p.pts.map(at), 'f');
    else { pdf.stroke(...c, p.bold ? 0.5 : p.role === 'grid' ? 0.12 : 0.22).dash(p.dash ? 1.6 : 0, 1.1); pdf.path(p.pts.map(at)); pdf.dash(0); }
  }
}
function wrap(s, n) { const out = ['']; for (const w of s.split(' ')) { if ((out[out.length - 1] + ' ' + w).trim().length > n) out.push(w); else out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim(); } return out; }

// open(no, name) starts a sheet and returns the corner of its title column.
export function structureSheets(pdf, l, { open, x0, y0, w, h, table, column }) {
  const r = checkStructure(l), gw = w / 3, para = (x, y, title, lines) => { pdf.fill(...INK).text(title, x, y, 3.4, { font: 3 }); y += 5; for (const s of lines) for (const q of wrap(s, 46)) { pdf.fill(...INK).text(q, x, y, 2.35, { font: 2 }); y += 3.7; } return y + 4; };
  { const c = open(4, 'STRUCTURE: STRESS'), list = stressGraphs(r), n = r.loads.floors.length, ph = h * 0.36, gh = (h - ph) / 2;
    head(pdf, 'Wall stress', 'Share of the allowable compression in use, by floor', x0 + 4, y0 + 8);
    r.loads.floors.forEach((f, i) => { const pw = (w - 40) / n, px = x0 + pw * i; pdf.fill(...INK).text(f.name, px + pw / 2, y0 + ph - 4, 2.8, { font: 3, align: 'middle' });
      for (const q of stressPlan(f, pw, ph - 26, 3)) pdf.stroke(...RAMP[band(q.use)], q.width * 0.9).line([px + q.a[0], y0 + 15 + q.a[1]], [px + q.b[0], y0 + 15 + q.b[1]]); });
    BANDS.forEach((b, i) => { pdf.fill(...RAMP[i]).rect(x0 + w - 36, y0 + 20 + i * 6, 4, 4, 'f'); pdf.fill(...INK).text(b[1], x0 + w - 30, y0 + 23.2 + i * 6, 2.5, { font: 2 }); });
    list.forEach((g, i) => graph(pdf, g, x0 + 4 + gw * (i % 3), y0 + ph + 6 + gh * Math.floor(i / 3), gw - 8, gh - 8));
    let y = table(pdf, c.x + 5, c.y + 4, column, 'CHECKS', ['CHECK', 'RESULT', ''], r.checks.map(q => [q.name, q.value.replace(', aim over 8', ' (8)'), q.ok ? 'OK' : 'CHECK']), [0.36, 0.46, 0.18]);
    if (r.advice.length) y = para(c.x + 5, y, 'WHAT TO CHANGE', r.advice);
    para(c.x + 5, y, 'NOTES', ['Preliminary estimate, not a certified design. A structural engineer must check a real building.', `Slab ${A.slab * 1000} mm, M20 concrete, simply supported.`, `Brick walls, allowable ${A.basic} MPa before slenderness.`, `Live load ${A.live} kN/m2, roof ${A.roofLive} kN/m2.`, 'Loads follow IS 875, walls IS 1905, slabs IS 456.']); }
  { const c = open(5, 'STRUCTURE: DYNAMICS'), S = r.seismic, gh = h / 2; dynamicGraphs(r).forEach((g, i) => graph(pdf, g, x0 + 4 + gw * (i % 3), y0 + 10 + gh * Math.floor(i / 3), gw - 8, gh - 16));
    const lv = i => (i === r.loads.floors.length - 1 ? 'Roof' : `Floor ${i + 1}`);
    let y = table(pdf, c.x + 5, c.y + 4, column, 'NATURAL MODES', ['DIRECTION', 'PERIOD s', 'Hz'], [['x', 'E-W'], ['y', 'N-S']].flatMap(([a, n]) => S.dirs[a].modes.map((m, i) => [`${n} mode ${i + 1}`, m.T.toFixed(3), (1 / m.T).toFixed(1)])), [0.5, 0.28, 0.22]);
    y = table(pdf, c.x + 5, y, column, 'STOREY DRIFT', ['LEVEL', 'E-W mm', 'N-S mm', 'LIMIT'], S.dirs.x.drift.map((d, i) => [lv(i), d.toFixed(2), S.dirs.y.drift[i].toFixed(2), S.dirs.x.limit.toFixed(1)]), [0.28, 0.25, 0.25, 0.22]);
    para(c.x + 5, y, 'NOTES', ['Each floor is one mass on the shear stiffness of the walls below it.', `Zone II, medium soil, R = 1.5, 5% damping. Values assumed from IS 1893 (Part 1): 2016.`, 'The ground record is simulated, not a real earthquake.', 'Newmark average acceleration method, 2 ms steps.']); }
}
