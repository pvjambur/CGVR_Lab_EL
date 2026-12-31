import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { beam, slabs, lintels } from '../src/structure/members.js';
import { wallLoads, slenderness, slabLoad } from '../src/structure/loads.js';
import { modes, oscillator, Sa } from '../src/structure/dynamics.js';
import { checkStructure } from '../src/structure/index.js';
import { stressGraphs, dynamicGraphs, graphsCsv } from '../src/structure/graphs.js';
import { plot, ticks } from '../src/structure/plot.js';
import { roomArea } from '../src/export/plan-drawing.js';
import { floors } from '../src/core/storeys.js';
import { parseCommand } from '../src/ai/commands.js';

const house = n => JSON.parse(fs.readFileSync(`public/samples/${n}.json`, 'utf8'));

describe('beam against textbook answers', () => {
  it('uniform load: wL/2, wL2/8 and 5wL4/384EI', () => { const b = beam(4, () => 10, 5000); expect(b.Vmax).toBeCloseTo(20, 3); expect(b.Mmax).toBeCloseTo(20, 2); expect(b.Dmax).toBeCloseTo(5 * 10 * 256 / 384 / 5000 * 1000, 1); });
  it('triangular load peaking at the middle: WL/6', () => { const b = beam(3, x => 8 * Math.min(x, 3 - x), 5000); expect(b.Mmax).toBeCloseTo(b.total * 3 / 6, 1); });
  it('uneven load shares the reactions', () => { const b = beam(2, x => (x < 1 ? 10 : 0), 5000); expect(b.Ra).toBeCloseTo(7.5, 3); expect(b.Rb).toBeCloseTo(2.5, 3); expect(b.V.at(-1)).toBeCloseTo(-2.5, 3); expect(b.M.at(-1)).toBeCloseTo(0, 6); });
});

describe('vibration against exact answers', () => {
  it('one mass: 2 pi sqrt(m/k)', () => expect(modes([10], [4000])[0].T).toBeCloseTo(2 * Math.PI * Math.sqrt(10 / 4000), 6));
  it('two equal storeys: 0.618 and 1.618 times sqrt(k/m)', () => { const m = modes([5, 5], [2000, 2000]); expect(m[0].omega / 20).toBeCloseTo(0.618, 3); expect(m[1].omega / 20).toBeCloseTo(1.618, 3); expect(m[0].shape[0]).toBeCloseTo(0.618, 3); });
  it('three storeys keep their order', () => { const w = modes([3, 3, 3], [900, 900, 900]).map(m => m.omega); expect(w[0]).toBeLessThan(w[1]); expect(w[1]).toBeLessThan(w[2]); });
  it('free vibration decays by exp(-2 pi z) per cycle', () => { const w = 2 * Math.PI, u = oscillator(w, 0.05, () => 0, 0.001, 3000, 1), peak = (a, b) => Math.max(...u.slice(a, b)); expect(peak(1600, 2500) / peak(600, 1500)).toBeCloseTo(Math.exp(-2 * Math.PI * 0.05 / Math.sqrt(1 - 0.0025)), 2); });
  it('spectrum has a plateau and falls', () => { expect(Sa(0.3)).toBe(2.5); expect(Sa(1)).toBeCloseTo(1.36); });
});

describe('loads in the houses', () => {
  for (const n of ['2bhk', 'duplex', 'villa']) it(`${n}: everything above reaches the ground`, () => {
    const l = house(n), all = floors(l), W = wallLoads(l), ground = W.floors[0].walls.reduce((a, w) => a + w.total, 0), self = W.floors.reduce((a, f) => a + f.weight, 0);
    const area = all.map(f => f.rooms.reduce((a, r) => a + roomArea(r), 0)), up = area[1] || 0;
    // Upper floor area is a floor slab, everything else is roof.
    const low = self + up * slabLoad(false) * 0.9 + (area[0] - up) * slabLoad(true) * 0.9; expect(ground).toBeGreaterThan(low); expect(ground).toBeLessThan(self + area.reduce((a, b) => a + b, 0) * slabLoad(false) * 1.05);
  });
  it('thicker walls carry less stress', () => { const l = house('duplex'), a = checkStructure(l); const bad = a.walls.filter(w => !w.ok).map(w => w.id); expect(bad.length).toBeGreaterThan(0); const b = checkStructure({ ...l, walls: l.walls.map(w => (bad.includes(w.id) ? { ...w, t: 0.23 } : w)) }); expect(b.checks[0].ok).toBe(true); });
  it('longer spans sag more, thicker slabs less', () => { const s = slabs(house('villa')).sort((a, b) => a.span - b.span); expect(s.at(-1).defl).toBeGreaterThan(s[0].defl); expect(slabs(house('villa'), 0.2).every(q => q.ok)).toBe(true); });
  it('every lintel is within its limit', () => { for (const n of ['2bhk', 'duplex', 'villa']) { const l = house(n); expect(lintels(l, wallLoads(l)).every(q => q.ok)).toBe(true); } });
  it('slenderness factor follows the table', () => { expect(slenderness(6)).toBe(1); expect(slenderness(15)).toBeCloseTo(0.755); expect(slenderness(30)).toBe(0.43); });
});

describe('graphs', () => {
  it('have finite points, and prims inside the box', () => { for (const n of ['2bhk', 'duplex', 'villa']) { const r = checkStructure(house(n)); for (const g of [...stressGraphs(r), ...dynamicGraphs(r)]) for (const p of plot(g, 330, 208, 11).prims) for (const [x, y] of p.pts || [[p.x, p.y]]) { expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true); expect(x).toBeGreaterThanOrEqual(-1); expect(x).toBeLessThanOrEqual(331); expect(y).toBeGreaterThanOrEqual(-1); expect(y).toBeLessThanOrEqual(209); } } });
  it('tick at round numbers', () => expect(ticks(0, 19)).toEqual([0, 5, 10, 15]));
  it('export as a table', () => expect(graphsCsv(stressGraphs(checkStructure(house('2bhk'))))).toContain('Bending moment'));
});

it('the assistant opens the graphs without a key', () => { const l = house('2bhk'); for (const t of ['show me the stress graphs', 'is the structure ok', 'will it survive an earthquake']) expect(parseCommand(t, l)?.actions?.[0]?.do).toBe('structure'); expect(parseCommand('make the sofa blue', l)?.actions?.[0]?.do).not.toBe('structure'); });
