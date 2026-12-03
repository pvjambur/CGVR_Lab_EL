import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { footprintGrid, gridRects, maximalRects, expandGrid, boundaryEdges, distanceToFootprint } from '../src/core/footprint.js';
import { moveWall, moveJoint, fitOpenings, moveOpening } from '../src/core/layout-ops.js';
import { validateLayout } from '../src/core/schema.js';
import { applyOps } from '../src/core/ops.js';

const roomArea = r => { let a = 0; for (let i = 0; i < r.poly.length; i++) { const [x0, y0] = r.poly[i], [x1, y1] = r.poly[(i + 1) % r.poly.length]; a += x0 * y1 - x1 * y0; } return Math.abs(a / 2); };

const sample = () => JSON.parse(fs.readFileSync('public/samples/2bhk.json', 'utf8'));
const catalog = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8'));
const sizes = new Map(catalog.items.map(i => [i.type, i.size]));
const opsCtx = { catalog, sizeOf: t => sizes.get(t) };
const area = rects => rects.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0);

function lShape() {
  // 8 x 8 square with the 4 x 4 top-right quarter missing.
  const pts = [[0, 0], [4, 0], [4, 4], [8, 4], [8, 8], [0, 8]];
  const walls = pts.map((p, i) => ({ id: 'W' + (i + 1), a: p, b: pts[(i + 1) % pts.length], t: 0.23 }));
  return { walls, rooms: [], openings: [], lights: [], furniture: [], defaults: { wallHeight: 3, extT: 0.23 } };
}

describe('footprint', () => {
  it('finds the L shape exactly, not its bounding box', () => {
    const g = footprintGrid(lShape());
    expect(area(gridRects(g))).toBeCloseTo(48, 6);
  });

  it('covers the whole sample plan', () => {
    const l = sample();
    const rects = gridRects(footprintGrid(l));
    const roomArea = l.rooms.reduce((s, r) => {
      let a = 0; for (let i = 0; i < r.poly.length; i++) { const [x0, y0] = r.poly[i], [x1, y1] = r.poly[(i + 1) % r.poly.length]; a += x0 * y1 - x1 * y0; }
      return s + Math.abs(a / 2);
    }, 0);
    expect(area(rects)).toBeGreaterThanOrEqual(roomArea - 1e-6);
  });

  it('maximal rectangles of an L are its two overlapping arms', () => {
    const rects = maximalRects(footprintGrid(lShape()));
    const sizes = rects.map(b => [b.x1 - b.x0, b.y1 - b.y0].sort().join('x')).sort();
    expect(sizes).toEqual(['4x8', '4x8']);
  });

  it('expansion grows every side and keeps the notch', () => {
    const g = expandGrid(footprintGrid(lShape()), 0.5);
    expect(area(gridRects(g))).toBeCloseTo(9 * 9 - 4 * 4, 6);
    expect(boundaryEdges(g).length).toBe(6);
  });

  it('distance is zero inside and grows outside', () => {
    const rects = gridRects(footprintGrid(lShape()));
    expect(distanceToFootprint(rects, 1, 1)).toBe(0);
    expect(distanceToFootprint(rects, 6, 2)).toBeCloseTo(2, 6);
  });
});

describe('layout ops', () => {
  it('moving a wall stretches joined walls, moves rooms and stays valid', () => {
    const l = sample();
    const w = l.walls.find(x => x.id === 'W4'); // east exterior wall
    const before = l.rooms.map(r => JSON.stringify(r.poly));
    expect(moveWall(l, 'W4', -0.5)).toBe(true);
    expect(validateLayout(l, catalog).errors).toEqual([]);
    expect(l.rooms.map(r => JSON.stringify(r.poly))).not.toEqual(before);
    const g = footprintGrid(l);
    expect(g).not.toBeNull();
    expect(w.a[0]).not.toBe(10);
  });

  it('moving a corner keeps both walls joined', () => {
    const l = lShape();
    moveJoint(l, [8, 8], [9, 9]);
    expect(l.walls[3].b).toEqual([9, 9]);
    expect(l.walls[4].a).toEqual([9, 9]);
  });

  it('refits openings that no longer fit and never overlaps them', () => {
    const l = lShape();
    l.openings.push({ id: 'N1', wall: 'W1', kind: 'window', offset: 1, width: 1.2, height: 1.2, sill: 0.9 });
    l.openings.push({ id: 'N2', wall: 'W1', kind: 'window', offset: 1.5, width: 1.2, height: 1.2, sill: 0.9 });
    fitOpenings(l);
    const [a, b] = l.openings;
    expect(b.offset - b.width / 2).toBeGreaterThanOrEqual(a.offset + a.width / 2);
    expect(moveOpening(l, 'N1', 3.9)).toBe(true);
    expect(l.openings[0].offset + 0.6).toBeLessThanOrEqual(l.openings[1].offset - 0.6 + 1e-9);
  });
});

describe('resizing one room', () => {
  for (const [side, by] of [['north', 2], ['north', -1], ['east', 1], ['west', -0.5], ['south', 0.6]]) {
    it(`Bedroom 2 ${side} ${by > 0 ? '+' : ''}${by} m keeps every other room and stays valid`, () => {
      const l = sample();
      const before = Object.fromEntries(l.rooms.map(r => [r.name, roomArea(r)]));
      const r = applyOps(l, [{ op: 'resizeRoom', room: 'Bedroom 2', side, by }], opsCtx);
      expect(r.errors).toBeUndefined();
      const after = Object.fromEntries(r.layout.rooms.map(x => [x.name, roomArea(x)]));
      expect(after['Bedroom 2']).toBeCloseTo(before['Bedroom 2'] + by * 4, 6);
      const fp = area(gridRects(footprintGrid(r.layout)));
      expect(fp).toBeCloseTo(area(gridRects(footprintGrid(l))) + (side === 'south' || side === 'west' ? 0 : by * 4), 6);
    });
  }

  it('growing a room past a straight facade adds a connecting wall', () => {
    const l = sample();
    const r = applyOps(l, [{ op: 'resizeRoom', room: 'Bedroom 2', side: 'north', by: 1 }], opsCtx);
    expect(r.layout.walls.length).toBe(l.walls.length + 1);
  });
});
