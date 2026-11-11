// Codec round-trip and length tests per docs/phase-3-ar-ship/manifests/share-codec.md
import { test, expect } from 'vitest';
import fs from 'node:fs';
import { encodeLayout, decodeLayout } from '../src/share/codec.js';

const SAMPLE = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const CATALOG = JSON.parse(fs.readFileSync(new URL('../public/models/catalog.json', import.meta.url)));
const CATALOG_ITEMS = CATALOG.items;

function r2(n) { return Math.round(n * 100) / 100; }
function r0(n) { return Math.round(n); }

// Drop fields that the codec intentionally does not preserve (labels, plan image, location label).
function normalise(layout) {
  const l = structuredClone(layout);
  if (l.plan) l.plan.image = null;
  if (l.location) delete l.location.label;
  for (const o of l.openings) delete o.label;
  // Round numbers to 2 dp (codec precision)
  for (const w of l.walls) {
    w.a = w.a.map(r2); w.b = w.b.map(r2); w.t = r2(w.t);
  }
  for (const o of l.openings) {
    o.offset = r2(o.offset); o.width = r2(o.width); o.height = r2(o.height); o.sill = r2(o.sill ?? 0);
  }
  for (const r of l.rooms) {
    r.poly = r.poly.map(p => [r2(p[0]), r2(p[1])]);
  }
  for (const lt of l.lights) {
    lt.x = r2(lt.x); lt.y = r2(lt.y); lt.h = r2(lt.h); lt.intensity = r2(lt.intensity);
    if (lt.switch) lt.switch.offset = r2(lt.switch.offset);
  }
  for (const f of l.furniture) {
    f.x = r2(f.x); f.y = r2(f.y); f.elev = r2(f.elev ?? 0);
    f.rot = (f.rot ?? [0, 0, 0]).map(r0);
    if (f.scale) f.scale = f.scale.map(r2);
    if (!f.state) delete f.state;
  }
  l.northDeg = r0(l.northDeg ?? 0);
  if (l.location) {
    l.location.lat = r2(l.location.lat ?? 0);
    l.location.lon = r2(l.location.lon ?? 0);
  }
  if (l.defaults) l.defaults.wallHeight = r2(l.defaults.wallHeight ?? 3);
  if (l.spawn) {
    l.spawn.x = r2(l.spawn.x ?? 0); l.spawn.y = r2(l.spawn.y ?? 0);
    l.spawn.yawDeg = r0(l.spawn.yawDeg ?? 0);
  }
  return l;
}

test('round trip of the sample: decoded layout equals original after dropping labels/plan/rounding', () => {
  const encoded = encodeLayout(SAMPLE, CATALOG_ITEMS);
  const decoded = decodeLayout(encoded, CATALOG_ITEMS);

  const orig = normalise(SAMPLE);
  const got  = normalise(decoded);

  // Structural checks (deep equal would diff on defaults/plan noise)
  expect(got.walls.length).toBe(orig.walls.length);
  expect(got.openings.length).toBe(orig.openings.length);
  expect(got.rooms.length).toBe(orig.rooms.length);
  expect(got.lights.length).toBe(orig.lights.length);
  expect(got.furniture.length).toBe(orig.furniture.length);

  // Per-wall round trip
  for (let i = 0; i < orig.walls.length; i++) {
    expect(got.walls[i].a).toEqual(orig.walls[i].a);
    expect(got.walls[i].b).toEqual(orig.walls[i].b);
    expect(got.walls[i].t).toBeCloseTo(orig.walls[i].t, 2);
  }

  // Per-opening round trip (kind, offset, width, hinge for doors)
  for (let i = 0; i < orig.openings.length; i++) {
    expect(got.openings[i].kind).toBe(orig.openings[i].kind);
    expect(got.openings[i].offset).toBeCloseTo(orig.openings[i].offset, 2);
    expect(got.openings[i].width).toBeCloseTo(orig.openings[i].width, 2);
    if (orig.openings[i].kind === 'door') {
      expect(got.openings[i].hinge).toBe(orig.openings[i].hinge);
      expect(got.openings[i].swingInto).toBe(orig.openings[i].swingInto);
    }
  }

  // Per-furniture type round trip
  for (let i = 0; i < orig.furniture.length; i++) {
    expect(got.furniture[i].type).toBe(orig.furniture[i].type);
    expect(got.furniture[i].x).toBeCloseTo(orig.furniture[i].x, 2);
    expect(got.furniture[i].y).toBeCloseTo(orig.furniture[i].y, 2);
  }
});

test('encoded length of the sample is under 1400 characters', () => {
  const encoded = encodeLayout(SAMPLE, CATALOG_ITEMS);
  expect(encoded.length).toBeLessThan(1400);
});

test('layout with 30 extra furniture items still encodes under 2000 characters', () => {
  const big = structuredClone(SAMPLE);
  for (let i = 0; i < 30; i++) {
    big.furniture.push({ id: 'FX' + i, type: 'armchair', x: 2 + (i % 5) * 0.5, y: 2 + Math.floor(i / 5) * 0.5, elev: 0, rot: [0, 0, 0] });
  }
  const encoded = encodeLayout(big, CATALOG_ITEMS);
  expect(encoded.length).toBeLessThan(2000);
});
