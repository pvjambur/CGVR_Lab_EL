// Blueprint set: five A3 sheets, white linework on blue, drawn to a true print scale.
import { createPdf } from './pdf.js';
import { planDrawing, schedules, extents, roomArea } from './plan-drawing.js';
import { elevation, section, sectionCut } from './elevation-drawing.js';
import { structureSheets } from './structure-sheets.js';
import { roofSettings } from '../core/roof-settings.js';
import { WALL_FINISHES } from '../core/finishes.js';

const PW = 420, PH = 297, M = 12, BLOCK = 74; // mm; BLOCK is the title column on the right
const BG = [0.055, 0.2, 0.4], INK = [0.95, 0.97, 1], SOFT = [0.62, 0.75, 0.9];
const TINT = { FURNITURE: SOFT, FIXTURES: [0.78, 0.87, 0.97], ELECTRICAL: [0.98, 0.86, 0.55], DIMENSIONS: [0.72, 0.84, 0.96], DOORS: INK, WINDOWS: [0.7, 0.92, 1] };
const PEN = [0.13, 0.13, 0.22, 0.42];
const SCALES = [20, 25, 50, 75, 100, 150, 200, 250, 500];
const pick = (w, h, aw, ah) => SCALES.find(s => (w * 1000) / s <= aw && (h * 1000) / s <= ah) || 1000;

function draw(pdf, prims, scale, ox, oy) {
  const k = 1000 / scale, P = p => [ox + p[0] * k, oy + p[1] * k];
  for (const p of prims) {
    const c = TINT[p.layer] || INK;
    if (p.t === 'fill') { pdf.fill(0.33, 0.5, 0.72).path(p.pts.map(P), 'f'); continue; }
    if (p.t === 'text') { pdf.fill(...c).text(p.s, ...P(p.p), Math.max(1.5, p.h * k * 1.25), { font: p.bold ? 1 : 0, align: p.align, rot: p.rot }); continue; }
    pdf.stroke(...c, PEN[p.weight || 1]).dash(p.dash ? 1.2 : 0, 0.8);
    if (p.t === 'line') pdf.line(P(p.a), P(p.b));
    else if (p.t === 'poly') pdf.path(p.pts.map(P), p.closed ? 's' : 'S');
    else if (p.t === 'arc') pdf.arc(...P(p.c), p.r * k, p.a0, p.a1);
  }
  pdf.dash(0);
}

function sheet(pdf, l, no, name, scale, date) {
  pdf.page().fill(...BG).rect(0, 0, PW, PH, 'f');
  pdf.stroke(0.12, 0.28, 0.5, 0.08); for (let x = M; x < PW - M; x += 5) pdf.line([x, M], [x, PH - M]); for (let y = M; y < PH - M; y += 5) pdf.line([M, y], [PW - M, y]);
  pdf.stroke(...INK, 0.6).rect(M, M, PW - 2 * M, PH - 2 * M).stroke(...INK, 0.25);
  const x = PW - M - BLOCK; pdf.fill(...BG).rect(x, M, BLOCK, PH - 2 * M, 'B');
  const y = PH - M - 62; pdf.fill(...INK).text('PLANWALK', x + 5, M + 12, 7, { font: 3 }).text('Drawing set generated from the 3D model', x + 5, M + 17, 2.5, { font: 2 });
  for (const v of [y, y + 18, y + 32, y + 46]) pdf.line([x, v], [x + BLOCK, v]);
  const cell = (cy, k, v, s = 3.4) => pdf.fill(...SOFT).text(k, x + 5, cy + 5, 2.1, { font: 2 }).fill(...INK).text(v, x + 5, cy + 11, s, { font: 1 });
  const nm = (l.name || 'House').slice(0, 60), cut = nm.length > 30 ? nm.lastIndexOf(' ', 30) : nm.length;
  cell(y, 'PROJECT', nm.slice(0, cut), 3.2); if (cut < nm.length) pdf.text(nm.slice(cut + 1, cut + 32), x + 5, y + 15, 3.2, { font: 1 });
  cell(y + 18, 'SHEET', name); cell(y + 32, 'SCALE ON A3', scale ? `1:${scale}` : 'AS SHOWN'); pdf.fill(...SOFT).text('DATE', x + 42, y + 37, 2.1, { font: 2 }).fill(...INK).text(date, x + 42, y + 43, 3.1, { font: 1 });
  pdf.fill(...SOFT).text('DRAWING NO', x + 5, y + 51, 2.1, { font: 2 }).fill(...INK).text(`${no > 3 ? 'S' : 'A'}-10${no}`, x + 5, y + 59, 7, { font: 3 }).text(`${no} of 5`, x + BLOCK - 5, y + 59, 3.4, { font: 0, align: 'right' });
  return { x, y: M + 26 };
}

const heading = (pdf, s, scale, x, y) => pdf.fill(...INK).text(s, x, y, 4.2, { font: 3, align: 'middle' }).fill(...SOFT).text(scale, x, y + 4.4, 2.6, { font: 0, align: 'middle' });

function north(pdf, x, y, deg) {
  const a = (deg || 0) * Math.PI / 180, R = (px, py) => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)];
  pdf.stroke(...INK, 0.3).arc(x, y, 9, 0, 360).fill(...INK).path([R(0, -8), R(3.2, 5), R(0, 2.5)], 'f').path([R(0, -8), R(-3.2, 5), R(0, 2.5)], 's');
  const p = R(0, -11.5); pdf.text('N', p[0], p[1] + 1.4, 4.4, { font: 3, align: 'middle' });
}

function scaleBar(pdf, x, y, scale) {
  const m = 1000 / scale; pdf.stroke(...INK, 0.25);
  for (let i = 0; i < 5; i++) { pdf.fill(...(i % 2 ? BG : INK)).rect(x + i * m, y, m, 1.6, 'B'); pdf.fill(...INK).text(String(i), x + i * m, y + 5, 2.4, { align: 'middle' }); }
  pdf.text('5 m', x + 5 * m, y + 5, 2.4, { align: 'middle' });
}

function table(pdf, x, y, w, title, head, rows, cols) {
  pdf.fill(...INK).text(title, x, y, 3.4, { font: 3 }); y += 3; pdf.stroke(...SOFT, 0.15);
  const row = (r, bold, yy) => { let cx = x; r.forEach((v, i) => { pdf.fill(...(bold ? SOFT : INK)).text(String(v).slice(0, Math.floor(cols[i] * w / 1.45)), cx + 1, yy + 3.6, 2.35, { font: bold ? 1 : 0 }); cx += cols[i] * w; }); pdf.line([x, yy + 5], [x + w, yy + 5]); };
  pdf.line([x, y], [x + w, y]); row(head, true, y); rows.forEach((r, i) => row(r, false, y + 5 * (i + 1)));
  return y + 5 * (rows.length + 1) + 7;
}

// sheets of the same content as the CAD file; returns the PDF as a binary string.
export function blueprintPdf(l, { sizeOf, date = new Date() }) {
  const d = date.toISOString().slice(0, 10), pdf = createPdf(PW, PH, `${l.name || 'House'} blueprint`), e = extents(l), S = schedules(l);
  const aw = PW - 2 * M - BLOCK, cx = M + aw / 2, H = l.defaults.wallHeight;
  { // Sheet 1: plan
    const w = e.x1 - e.x0 + 3.3, h = e.y1 - e.y0 + 3.3, s = pick(w, h, aw - 8, PH - 2 * M - 20), k = 1000 / s;
    const { x, y } = sheet(pdf, l, 1, 'GROUND FLOOR PLAN', s, d);
    draw(pdf, planDrawing(l, { sizeOf, cut: sectionCut(l) }), s, cx - (e.x0 + e.x1) / 2 * k, M + (PH - 2 * M - 16) / 2 - (e.y0 + e.y1) / 2 * k);
    heading(pdf, 'GROUND FLOOR PLAN', `Scale 1:${s}   All dimensions in millimetres`, cx, PH - M - 6.5); scaleBar(pdf, M + 8, PH - M - 12, s); north(pdf, M + aw - 14, PH - M - 14, l.northDeg);
    const total = l.rooms.reduce((a, r) => a + roomArea(r), 0);
    let ty = table(pdf, x + 5, y + 4, BLOCK - 10, 'ROOMS', ['ROOM', 'AREA m2'], [...S.rooms.map(r => r.slice(0, 2)), ['TOTAL', total.toFixed(2)]], [0.7, 0.3]);
    const st = l.style || {}, fin = k2 => WALL_FINISHES[k2 || 'plaster'].label;
    const notes = [`Outside: ${fin(st.extTexture || st.wallTexture)}`, `Inside: ${fin(st.wallTexture)}`, `Exterior walls ${Math.round(l.defaults.extT * 1000)} mm`, `Interior walls ${Math.round(l.defaults.intT * 1000)} mm`, `Ceiling height ${Math.round(H * 1000)} mm`, `Roof: ${roofSettings(l).style}`];
    pdf.fill(...INK).text('NOTES', x + 5, ty, 3.4, { font: 3 }); notes.forEach((n, i) => pdf.text(n, x + 5, ty + 5 + i * 4.2, 2.6));
  }
  { // Sheet 2: elevations
    const els = ['south', 'north', 'east', 'west'].map(s => [s, elevation(l, s)]), cw = aw / 2, ch = (PH - 2 * M) / 2;
    const s = pick(Math.max(...els.map(q => q[1].w)), Math.max(...els.map(q => q[1].h)), cw - 6, ch - 26), k = 1000 / s;
    sheet(pdf, l, 2, 'ELEVATIONS', s, d);
    els.forEach(([n, q], i) => { const x0 = M + cw * (i % 2) + cw / 2, y0 = M + ch * Math.floor(i / 2) + ch / 2 + q.top * k / 2 - 3; draw(pdf, q.prims, s, x0 - 0.35 * k, y0); heading(pdf, `${n.toUpperCase()} ELEVATION`, `Scale 1:${s}`, x0, y0 + 10); });
  }
  { // Sheet 3: section and schedules
    const q = section(l), s = pick(q.w, q.h, aw - 10, 120), k = 1000 / s; const { x, y } = sheet(pdf, l, 3, 'SECTION AND SCHEDULES', s, d);
    const y0 = M + 18 + q.top * k; draw(pdf, q.prims, s, cx - 0.35 * k, y0); heading(pdf, 'SECTION A-A', `Scale 1:${s}   Cut at ${Math.round(q.cut * 1000)} mm from the north wall line, looking north`, cx, y0 + 12);
    const ty = Math.max(y0 + 30, 160), c = [0.1, 0.42, 0.16, 0.16, 0.16], hd = ['NO', 'TYPE', 'WIDTH', 'HEIGHT', 'SILL'];
    table(pdf, M + 8, ty, aw / 2 - 14, 'DOOR SCHEDULE', hd, S.doors, c); table(pdf, M + aw / 2 + 4, ty, aw / 2 - 14, 'WINDOW SCHEDULE', hd, S.windows, c);
    table(pdf, x + 5, y + 4, BLOCK - 10, 'FLOOR FINISHES', ['ROOM', 'FINISH'], S.rooms.map(r => [r[0], r[2]]), [0.62, 0.38]);
  }
  structureSheets(pdf, l, { open: (no, name) => sheet(pdf, l, no, name, 0, d), x0: M, y0: M, w: aw, h: PH - 2 * M, table, column: BLOCK - 10 }); // Sheets 4 and 5
  return pdf.output();
}
