import { test, expect } from 'vitest';
import fs from 'node:fs';
import { validateLayout, createEmptyLayout, nextId, FLOOR_TYPES, PRIMITIVE_TYPES, PRIMITIVE_MATERIALS } from '../src/core/schema.js';

const sample  = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const catalog = JSON.parse(fs.readFileSync(new URL('../public/models/catalog.json', import.meta.url)));

// ---- golden path ----

test('sample layout validates with 0 errors and 0 warnings', () => {
  const r = validateLayout(sample, catalog);
  expect(r.errors).toEqual([]);
  expect(r.warnings).toEqual([]);
  expect(r.ok).toBe(true);
});

// ---- broken variants ----

test('opening with bad wall reference is an error', () => {
  const l = {
    ...sample,
    openings: [...sample.openings, {
      id: 'D99', wall: 'WXXX', kind: 'door',
      offset: 1, width: 1, height: 2.1, sill: 0, hinge: 'start', swingInto: 'R1',
    }],
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('D99') && e.includes('WXXX'))).toBe(true);
});

test('overlapping openings on the same wall is an error', () => {
  // W3: a=[6,0], b=[10,0], length=4. N3 is offset=2.0, width=1.5 (u0=1.25, u1=2.75).
  // N99 at offset=2.4, width=1.0 (u0=1.9, u1=2.9) — u0=1.9 < N3 u1=2.75.
  const l = {
    ...sample,
    openings: [...sample.openings, {
      id: 'N99', wall: 'W3', kind: 'window',
      offset: 2.4, width: 1.0, height: 1.2, sill: 0.9,
    }],
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('N99') && e.toLowerCase().includes('overlap'))).toBe(true);
});

test('opening extending past wall end is an error', () => {
  // W2: a=[4,0], b=[6,0], length=2. Push a window past the end.
  const l = {
    ...sample,
    openings: [...sample.openings, {
      id: 'N99', wall: 'W2', kind: 'window',
      offset: 1.85, width: 0.5, height: 1.2, sill: 0.9, // u1=2.1 > 2-0.05=1.95
    }],
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('N99') && e.includes('end'))).toBe(true);
});

test('duplicate id is an error', () => {
  const l = { ...sample, walls: [...sample.walls, { id: 'W1', a: [0, 0], b: [1, 0], t: 0.23 }] };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.toLowerCase().includes('duplicate') && e.includes('W1'))).toBe(true);
});

test('room with area under 0.5 m² is an error', () => {
  const l = {
    ...sample,
    rooms: [...sample.rooms, {
      id: 'R99', name: 'Tiny',
      poly: [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], floor: 'wood',
    }],
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('R99') && e.includes('small'))).toBe(true);
});

test('unknown floor type is an error', () => {
  const l = {
    ...sample,
    rooms: sample.rooms.map((r, i) => i === 0 ? { ...r, floor: 'carpet' } : r),
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('R1') && e.includes('carpet'))).toBe(true);
});

test('unknown furniture type is an error', () => {
  const l = {
    ...sample,
    furniture: [...sample.furniture, {
      id: 'F99', type: 'hot_tub', x: 2, y: 2, elev: 0, rot: [0, 0, 0], scale: [1, 1, 1],
    }],
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('F99') && e.includes('hot_tub'))).toBe(true);
});

test('door width under 0.7 m is an error', () => {
  const l = {
    ...sample,
    openings: sample.openings.map(o => o.id === 'D3' ? { ...o, width: 0.6 } : o),
  };
  const r = validateLayout(l, catalog);
  expect(r.errors.some(e => e.includes('D3') && e.includes('0.7'))).toBe(true);
});

// ---- utility functions ----

test('createEmptyLayout produces a valid version-1 layout', () => {
  const l = createEmptyLayout();
  expect(l.version).toBe(1);
  expect(l.walls).toEqual([]);
  expect(l.furniture).toEqual([]);
});

test('nextId returns the next free number for a prefix', () => {
  expect(nextId(sample, 'W')).toBe('W20'); // W1..W19
  expect(nextId(sample, 'F')).toBe('F38'); // F1..F37
  expect(nextId(sample, 'L')).toBe('L7');  // L1..L6
});

test('FLOOR_TYPES, PRIMITIVE_TYPES, PRIMITIVE_MATERIALS are exported correctly', () => {
  expect(FLOOR_TYPES).toContain('wood');
  expect(PRIMITIVE_TYPES).toContain('prim_sphere');
  expect(PRIMITIVE_MATERIALS).toContain('glass');
});
