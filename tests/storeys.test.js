import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { applyOps } from '../src/core/ops.js';
import { lookups, toType, specOf, KINDS } from '../src/core/maker.js';
import { describe as fromWords } from '../src/core/describe.js';
import { floors, atLevel, floorView, storeyHeight, levelOf } from '../src/core/storeys.js';
import { groundAt, stairLine, wayUp, entrySpot } from '../src/core/climb.js';
import { validateLayout } from '../src/core/schema.js';
import { encodeLayout, decodeLayout, encodeAgainst, decodeAgainst } from '../src/share/codec.js';
import { buildNav, tourOrder, outsideSpot } from '../src/core/nav.js';
import { buildMade } from '../src/three/made.js';
import { pointInPoly } from '../src/core/placement.js';

const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), catalog = read('public/models/catalog.json'), { sizeOf, info } = lookups(catalog), ctx = { catalog, sizeOf };
const houses = ['2bhk', 'duplex', 'villa'].map(n => [n, read(`public/samples/${n}.json`)]);
const walk = (l, line, feet = 0) => { for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02); for (let j = 0; j <= n; j++) { const g = groundAt(l, a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, feet); if (g === null) return { stuck: [i, j / n], feet }; expect(Math.abs(g - feet)).toBeLessThan(0.43); feet = g; if (feet > storeyHeight(l) - 0.03) return { feet }; } } return { feet }; };

describe('stairs', () => {
  for (const s of ['straight', 'l', 'u', 'spiral']) for (const rot of [0, 90, 180, 270]) it(`${s} stairs turned ${rot} can be climbed`, () => {
    const l = { ...houses[0][1], furniture: [{ id: 'F1', type: toType({ kind: 'stairs', s, h: 3.15 }), x: 20, y: 20, elev: 0, rot: [0, rot, 0] }] };
    expect(walk(l, stairLine(l.furniture[0], specOf(l.furniture[0].type))).feet).toBeGreaterThan(3.11);
  });
  it('keep to the building rule of thumb', () => { for (const s of ['straight', 'l', 'u']) { const q = specOf(toType({ kind: 'stairs', s, h: 3.15 })), r = q.h / q.risers; expect(r).toBeGreaterThan(0.15); expect(r).toBeLessThan(0.19); } });
});

describe.each(houses.slice(1))('%s', (name, l) => {
  it('is valid on each floor', () => { for (const f of floors(l)) expect(validateLayout(atLevel(l, f.level), catalog).errors).toEqual([]); });
  it('can be climbed and leads into a room', () => {
    const w = wayUp(l); expect(w).toBeTruthy(); expect(walk(l, w.line).feet).toBeGreaterThan(storeyHeight(l) - 0.03);
    const up = atLevel(l, 1), e = entrySpot(up); expect(up.rooms.some(r => pointInPoly(...e, r.poly))).toBe(true); expect(groundAt(up, ...e, 0)).toBe(0);
  });
  it('lets the walker reach every room on both floors', () => {
    expect(tourOrder(buildNav(l, info), outsideSpot(l)).map(q => q.room.name).sort()).toEqual(l.rooms.map(r => r.name).sort());
    const up = atLevel(l, 1); expect(tourOrder(buildNav(up, info), entrySpot(up)).map(q => q.room.name).sort()).toEqual(up.rooms.map(r => r.name).sort());
  });
  it('has nowhere to fall off upstairs', () => { const up = atLevel(l, 1); expect(groundAt(up, -5, -5, 0)).toBe(null); });
  it('survives the share link', () => {
    const d = decodeLayout(encodeLayout(atLevel(l, 1), catalog.items), catalog.items); expect(validateLayout(d, catalog).errors).toEqual([]); expect(levelOf(d)).toBe(0);
    expect(floors(d).map(f => [f.walls.length, f.rooms.length, f.furniture.map(q => q.type)])).toEqual(floors(l).map(f => [f.walls.length, f.rooms.length, f.furniture.map(q => q.type)]));
    expect(d.openings.map(o => o.tint)).toEqual(l.openings.map(o => o.tint));
  });
  it('shares an edited house as a short link', () => {
    const r = applyOps(atLevel(l, 1), [{ op: 'makeFurniture', describe: 'round teak table 1 m wide', room: 'Family Lounge' }, { op: 'setTint', tint: 'bronze' }], ctx); expect(r.errors || []).toEqual([]);
    const s = encodeAgainst(l, r.layout, catalog.items), d = decodeAgainst(l, s, catalog.items); expect(s.length).toBeLessThan(900);
    expect(d).toEqual(decodeLayout(encodeLayout(r.layout, catalog.items), catalog.items));
  });
  it('switching floors changes nothing', () => expect(atLevel(atLevel(l, 1), 0)).toEqual(l));
});

it('the pool cannot be walked into', () => { const l = houses[2][1], p = l.furniture.find(f => /pool/.test(f.type)); expect(groundAt(l, p.x, p.y, 0)).toBe(null); expect(groundAt(l, p.x, p.y + 4, 0)).toBe(0); });

describe('floors as edits', () => {
  it('adds a furnished floor with stairs, then removes it', () => {
    const a = applyOps(houses[0][1], [{ op: 'addStorey' }], ctx); expect(a.errors || []).toEqual([]); const l = atLevel(a.layout, 0);
    expect(floors(l)).toHaveLength(2); expect(wayUp(l)).toBeTruthy(); expect(floorView(l, 1).holes).toHaveLength(1);
    const b = applyOps(a.layout, [{ op: 'removeStorey' }], ctx); expect(b.ok).toBe(true); expect(floors(b.layout)).toHaveLength(1); expect(b.layout.furniture.some(f => /stairs/.test(f.type))).toBe(false);
  });
  it('stairs follow a new wall height', () => { const r = applyOps(houses[1][1], [{ op: 'setWallHeight', height: 3.4 }], ctx); if (r.ok) expect(specOf(r.layout.furniture.find(f => /stairs/.test(f.type)).type).h).toBeCloseTo(r.layout.defaults.wallHeight + 0.15, 2); });
});

// Textures are drawn on a canvas; Node has none, so the drawing calls go nowhere here.
const ctx2d = new Proxy({}, { get: (t, k) => t[k] ?? (k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : () => ctx2d), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };

describe('made pieces', () => {
  it('every kind builds inside its own size', () => {
    for (const kind of Object.keys(KINDS)) {
      const t = toType({ kind, q: kind === 'custom' ? 'b,0,0,0,50,50,50' : undefined }), o = buildMade(t, 'F1'); let n = 0; o.traverse(m => { if (m.isMesh) { n++; expect([].concat(m.material).every(q => q.isMeshStandardMaterial && q.side === 0)).toBe(true); expect(Number.isFinite(m.geometry.attributes.position.array.reduce((a, b) => a + b, 0))).toBe(true); } });
      expect(n, kind).toBeGreaterThan(0); for (const p of info(t).parts) expect(o.getObjectByName(p.name), `${kind} ${p.name}`).toBeTruthy();
    }
  });
  it('reads descriptions', () => {
    expect(fromWords('a round walnut table 1.2 m wide').spec).toMatchObject({ kind: 'table', s: 'round', w: 1.2, m: 'walnut' });
    expect(fromWords('white bookshelf 2 m tall with 6 shelves').spec).toMatchObject({ kind: 'shelf', h: 2, n: 6, m: 'white' });
    expect(fromWords('desk 140 x 70 cm with two drawers').spec).toMatchObject({ w: 1.4, d: 0.7, k: 2 });
    expect(fromWords('nothing in particular')).toBe(null);
  });
  it('are placed by a request, and windows take a tint', () => {
    const r = applyOps(houses[0][1], [{ op: 'makeFurniture', describe: 'small oak bookshelf 60 cm wide', room: 'Bedroom 2' }, { op: 'setTint', tint: 'bronze' }], ctx); expect(r.ok, r.errors?.join()).toBe(true); expect(r.layout.furniture.at(-1).type).toMatch(/^make:shelf;w=0.6/); expect(r.layout.style.glassTint).toBe('bronze');
  });
});
