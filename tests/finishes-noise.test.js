import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { faceSpans, faceFinish, finishKey } from '../src/core/finishes.js';
import { houseNoise, roomNoise, levelOutside, recommendGlazing } from '../src/core/acoustics.js';
import { encodeLayout, decodeLayout } from '../src/share/codec.js';
import { validateLayout } from '../src/core/schema.js';

const l = JSON.parse(fs.readFileSync('public/samples/2bhk.json', 'utf8'));
const items = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8')).items;
const wall = id => l.walls.find(w => w.id === id), site = s => ({ ...l, site: { road: 'city', side: 'south', distance: 9, trees: 'none', glazing: 'single', ...s } });
const living = q => roomNoise(q, q.rooms.find(r => r.id === 'R5')).level;

describe('wall faces', () => {
  it('splits a long outside wall by the rooms behind it', () => { const s = [1, -1].map(k => faceSpans(l, wall('W5'), k)); expect(s.some(q => q.length === 1 && !q[0].room)).toBe(true); expect(s.some(q => q[0].room?.name === 'Kitchen')).toBe(true); });
  it('gives each side its own finish', () => {
    const q = { ...l, style: { extTexture: 'brick' }, rooms: l.rooms.map(r => (r.id === 'R6' ? { ...r, wallTexture: 'tile' } : r)) };
    expect(faceFinish(q, wall('W5'), null).texture).toBe('brick'); expect(faceFinish(q, wall('W5'), q.rooms[5]).texture).toBe('tile'); expect(faceFinish(q, wall('W1'), q.rooms[0]).texture).toBe('plaster');
  });
  it('understands everyday names', () => { expect(finishKey('Exposed brick')).toBe('brick'); expect(finishKey('wooden')).toBe('woodPanel'); expect(finishKey('jelly')).toBeNull(); });
});

describe('street noise', () => {
  it('falls 3 dB per doubling of distance', () => expect(levelOutside(site({ distance: 10 }), 5, 9) - levelOutside(site({ distance: 20 }), 5, 9)).toBeCloseTo(3, 0));
  it('a busier road is louder and better glass is quieter', () => { expect(living(site({ road: 'highway' }))).toBeGreaterThan(living(site({ road: 'quiet' }))); expect(living(site({ glazing: 'laminated' }))).toBeLessThan(living(site({}))); });
  it('opening a window makes a room louder', () => { const r = l.rooms[4]; expect(roomNoise(site({}), r, { openWindows: new Set(['N8']) }).level).toBeGreaterThan(roomNoise(site({}), r).level + 8); });
  it('the street side is louder than the far side', () => { const n = houseNoise(site({})); expect(n.find(r => r.id === 'R5').level).toBeGreaterThan(n.find(r => r.id === 'R1').level); });
  it('suggests glazing only when it helps', () => { expect(recommendGlazing(site({ road: 'none' }))).toBe('single'); expect([null, 'double', 'laminated']).toContain(recommendGlazing(site({ road: 'highway' }))); });
});

it('finishes and street survive the share link', () => {
  const q = structuredClone(l); q.rooms[5].wallTexture = 'tile'; q.rooms[5].wallColor = '#b9dcc6'; q.walls[2].texture = 'stone'; q.furniture[4].finish = 'leather'; q.style = { extTexture: 'brick' }; q.site = { road: 'highway', side: 'east', distance: 12, trees: 'dense', glazing: 'double' }; q.rooms[0].floor = 'marble';
  const d = decodeLayout(encodeLayout(q, items), items); expect(validateLayout(d, { items }).errors).toEqual([]);
  expect(d.rooms[5]).toMatchObject({ wallTexture: 'tile', wallColor: '#b9dcc6' }); expect(d.walls[2].texture).toBe('stone'); expect(d.furniture[4].finish).toBe('leather'); expect(d.style.extTexture).toBe('brick'); expect(d.site).toEqual(q.site); expect(d.rooms[0].floor).toBe('marble');
});
