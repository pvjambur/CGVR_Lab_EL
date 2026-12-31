import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { layoutToDxf, facesToDxf } from '../src/export/dxf.js';
import { blueprintPdf } from '../src/export/blueprint.js';
import { planDrawing, wallQuads, wallOutline } from '../src/export/plan-drawing.js';
import { elevation, section, roofHeight } from '../src/export/elevation-drawing.js';

const l = JSON.parse(fs.readFileSync('public/samples/2bhk.json', 'utf8'));
const items = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8')).items;
const sizeOf = t => items.find(i => i.type === t)?.size;

// Reads a DXF back as group code pairs, the way a CAD program does.
function read(dxf) {
  const t = dxf.split('\r\n'); if (t[t.length - 1] === '') t.pop(); expect(t.length % 2).toBe(0);
  const ents = []; let inEnt = false, cur = null;
  for (let i = 0; i < t.length; i += 2) {
    const c = Number(t[i]), v = t[i + 1]; expect(Number.isInteger(c)).toBe(true); if (c === 2 && v === 'ENTITIES') { inEnt = true; continue; }
    if (!inEnt) continue; if (c === 0) { cur = { type: v }; ents.push(cur); } else if (cur) { if (c >= 10 && c < 60) expect(Number.isFinite(Number(v))).toBe(true); cur[c] ??= v; }
  }
  expect(t.slice(-2)).toEqual(['0', 'EOF']); return ents;
}

describe('CAD file', () => {
  const dxf = layoutToDxf(l, { sizeOf }), ents = read(dxf);
  it('has every layer declared before use', () => { const used = new Set(ents.map(e => e[8]).filter(Boolean)); for (const u of used) expect(dxf).toContain(`LAYER\r\n2\r\n${u}\r\n`); for (const n of ['WALLS', 'DOORS', 'WINDOWS', 'FURNITURE', 'DIMENSIONS', 'TEXT', 'ROOF']) expect(used.has(n)).toBe(true); });
  it('is in millimetres at full size', () => { const x = ents.filter(e => e.type === 'LINE' && e[8] === 'WALLS').flatMap(e => [+e[10], +e[11]]); expect(Math.max(...x) - Math.min(...x)).toBe(10230); });
  it('names every room and shows the overall size', () => { const s = ents.filter(e => e.type === 'TEXT').map(e => e[1]); for (const r of l.rooms) expect(s).toContain(r.name.toUpperCase()); expect(s).toContain('10230'); expect(s).toContain('9230'); });
  it('closes each polyline', () => expect(ents.filter(e => e.type === 'POLYLINE').length).toBe(ents.filter(e => e.type === 'SEQEND').length));
  it('writes 3D faces', () => { const e = read(facesToDxf([{ layer: 'WALLS_3D', p: [[0, 0, 0], [1, 0, 0], [1, 3, 0]] }])); expect(e[0].type).toBe('3DFACE'); expect(+e[0][32]).toBe(3000); });
});

describe('drawings', () => {
  it('has a wall outline without inner joints', () => { const q = wallQuads(l), o = wallOutline(q); expect(o.length).toBeLessThan(q.length * 4); expect(o.some(([a, b]) => Math.abs(a[0] - 3.885) < 0.01 && Math.abs(b[0] - 3.885) < 0.01 && Math.max(a[1], b[1]) < 0.12)).toBe(false); });
  it('draws the main door on the south side only', () => { const has = s => elevation(l, s).prims.some(p => p.s === 'D1'); expect(has('south')).toBe(true); expect(has('north')).toBe(false); });
  it('shows every outside window exactly once', () => { const tags = ['north', 'south', 'east', 'west'].flatMap(s => elevation(l, s).prims.filter(p => /^W\d/.test(p.s || '')).map(p => p.s)); expect(tags.sort()).toEqual(['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8']); });
  it('has the ridge at the height of the 3D roof', () => expect(roofHeight(l)(5, 4.5)).toBeCloseTo(3 + Math.tan(26 * Math.PI / 180) * (9.23 / 2), 2));
  it('works for flat and missing roofs', () => { for (const style of ['flat', 'none']) { const q = { ...l, roof: { style } }; expect(section(q).prims.length).toBeGreaterThan(5); expect(blueprintPdf(q, { sizeOf }).startsWith('%PDF')).toBe(true); } });
  it('hides dimensions on request', () => expect(planDrawing(l, { sizeOf, dims: false }).some(p => p.layer === 'DIMENSIONS')).toBe(false));
});

it('blueprint is a valid three-page PDF', () => {
  const s = blueprintPdf(l, { sizeOf, date: new Date('2026-12-31') }); expect(s.match(/\/Type \/Page /g)).toHaveLength(3); expect([...s].every(c => c.charCodeAt(0) < 256)).toBe(true);
  const at = Number(/startxref\n(\d+)/.exec(s)[1]); expect(s.slice(at, at + 4)).toBe('xref');
  [...s.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(s.slice(+m[1]).startsWith(`${i + 1} 0 obj`)).toBe(true));
});
