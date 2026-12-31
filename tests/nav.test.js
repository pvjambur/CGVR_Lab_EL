import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { buildNav, findPath, standSpot, clearance, tourOrder, doorsOnPath } from '../src/core/nav.js';
import { createWalker } from '../src/modes/auto-walk.js';
import { pointInPoly } from '../src/core/placement.js';

const l = JSON.parse(fs.readFileSync('public/samples/2bhk.json', 'utf8'));
const items = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8')).items;
const info = t => items.find(i => i.type === t);
const nav = buildNav(l, info), start = [l.spawn.x, l.spawn.y];
const roomAt = (x, y) => l.rooms.find(r => pointInPoly(x, y, r.poly))?.name || 'outside';

function drive(cmd, seconds, at = { x: start[0], z: start[1], yaw: 0 }) {
  let s = { ...at }; const open = new Set(), seen = new Set(), said = []; let min = 9;
  const w = createWalker({ get: () => s, set: (x, z, yaw) => { s = { x, z, yaw }; } }, { layout: () => l, itemInfo: info, isOpen: id => open.has(id), openDoor: async id => { open.add(id); }, say: t => said.push(t) });
  cmd(w); for (let i = 0; i < seconds * 30 && w.busy(); i++) { w.update(1 / 30); min = Math.min(min, clearance(nav.obs, s.x, s.z)); seen.add(roomAt(s.x, s.z)); }
  return { s, open, seen, said, min, w };
}

describe('paths', () => {
  it.each(l.rooms.map(r => [r.name, r]))('reaches the %s with room for the body', (_, r) => {
    const spot = standSpot(nav, r, start); expect(spot).toBeTruthy(); expect(pointInPoly(...spot, r.poly)).toBe(true);
    const p = findPath(nav, start, spot); expect(p).toBeTruthy(); expect(doorsOnPath(l, p)[0].id).toBe('D1');
    for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += 0.05) expect(clearance(nav.obs, p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t)).toBeGreaterThan(0.29);
  });
  it('tours every room once', () => expect(tourOrder(nav, start).map(t => t.room.id).sort()).toEqual(l.rooms.map(r => r.id).sort()));
});

describe('auto walker', () => {
  it('walks the whole house, opening doors, without touching anything', () => {
    const r = drive(w => w.tour(), 240); for (const m of l.rooms) expect(r.seen.has(m.name)).toBe(true);
    expect([...r.open].sort()).toEqual(['D1', 'D2', 'D3', 'D4', 'D5']); expect(r.min).toBeGreaterThan(0.28); expect(r.w.busy()).toBe(false);
  });
  it('goes to a named room', () => { const r = drive(w => w.goTo(l.rooms.find(q => q.name === 'Kitchen')), 60); expect(roomAt(r.s.x, r.s.z)).toBe('Kitchen'); });
  it('turns left by a quarter', () => { const r = drive(w => w.turn(90), 10); expect(r.s.yaw).toBeCloseTo(Math.PI / 2, 1); });
  it('keeps walking after a turn given on the move and stops before a wall', () => {
    const r = drive(w => { w.forward(0); for (let i = 0; i < 20; i++) w.update(1 / 30); w.turn(-90); }, 40, { x: 5.6, z: 5.2, yaw: 0 }); expect(r.min).toBeGreaterThan(0.25); expect(r.s.x).toBeGreaterThan(6);
  });
});
