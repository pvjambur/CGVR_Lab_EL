// Fit test: buildObstacleObbs + fitTest against the real sample layout with all doors open.
// Ground-truth numbers come from docs/phase-2-walk-interact/info/collision-notes.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import { buildDoorModel, setDoorOpen, clearGap } from '../src/core/door-model.js';
import { settlePiece, polygonCentroid } from '../src/core/geometry.js';
import { buildObstacleObbs, fitTest } from '../src/three/colliders.js';

const L = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const H = L.defaults.wallHeight;
const walls = Object.fromEntries(L.walls.map(w => [w.id, w]));
const rooms = Object.fromEntries(L.rooms.map(r => [r.id, r]));
const catalogJson = JSON.parse(fs.readFileSync(new URL('../public/models/catalog.json', import.meta.url)));
const SOFA_SIZE = [2.10, 0.82, 0.95];

let doorTemplate;
beforeAll(async () => {
  const buf = fs.readFileSync(new URL('../public/models/door_interior.glb', import.meta.url));
  doorTemplate = (await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene;
});

// Minimal house mock: door models in correct poses, empty wall/frame lists (not needed by buildObstacleObbs).
function mockHouse(allDoorsOpen = true) {
  const doors = new Map();
  const group = new THREE.Group();
  for (const o of L.openings.filter(op => op.kind === 'door')) {
    const d = buildDoorModel(doorTemplate, walls[o.wall], o, polygonCentroid(rooms[o.swingInto].poly));
    if (allDoorsOpen) setDoorOpen(d, 1);
    group.add(d.object);
    doors.set(o.id, d);
  }
  group.updateMatrixWorld(true);
  return { group, wallMeshes: [], doorFrames: [], doors, bounds: { cx: 5, cy: 5 } };
}

// Minimal furniture mock from layout: floor, non-rug items only. Optionally exclude one id.
function mockFurniture(excludeId = null) {
  const items = new Map();
  const group = new THREE.Group();
  for (const e of L.furniture) {
    if (e.id === excludeId) continue;
    const cat = catalogJson.items.find(c => c.type === e.type);
    if (!cat || cat.mount !== 'floor' || cat.noCollide) continue;
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ';
    o.position.set(e.x, e.elev ?? 0, e.y);
    if (e.rot) o.rotation.set(THREE.MathUtils.degToRad(e.rot[0]), THREE.MathUtils.degToRad(e.rot[1]), THREE.MathUtils.degToRad(e.rot[2]));
    if (e.scale) o.scale.set(...e.scale);
    group.add(o);
    o.updateMatrixWorld(true);
    items.set(e.id, { id: e.id, catalog: cat, object: o, type: e.type });
  }
  group.updateMatrixWorld(true);
  return { group, items };
}

// Place a sofa at world (x, z) with the given ry and rx, then settle it onto the floor.
function placesofa(x, z, ry, rx) {
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  o.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), 0);
  settlePiece(o, SOFA_SIZE, x, z);
  return o;
}

test('sofa flat at D1 clear gap: fits with 3.5–5.5 cm clearance', () => {
  const house = mockHouse();
  const furniture = mockFurniture();
  const d1 = L.openings.find(o => o.id === 'D1');
  const gap = clearGap(walls[d1.wall], d1);
  const o = placesofa(gap.center[0], gap.center[1], 90, 0);
  const obs = buildObstacleObbs(L, house, furniture, null);
  const r = fitTest(o, SOFA_SIZE, obs);
  expect(r.ok).toBe(true);
  expect(r.clearance).toBeGreaterThan(0.035);
  expect(r.clearance).toBeLessThan(0.055);
});

test('sofa flat at D2 clear gap: blocked, D2 in blockers', () => {
  const house = mockHouse();
  const furniture = mockFurniture();
  const d2 = L.openings.find(o => o.id === 'D2');
  const gap = clearGap(walls[d2.wall], d2);
  const o = placesofa(gap.center[0], gap.center[1], 90, 0);
  const obs = buildObstacleObbs(L, house, furniture, null);
  const r = fitTest(o, SOFA_SIZE, obs);
  expect(r.ok).toBe(false);
  expect(r.blockers.some(b => b.startsWith('D2'))).toBe(true);
});

test('sofa upright at D2 clear gap: fits with 1.5–3 cm clearance', () => {
  const house = mockHouse();
  const furniture = mockFurniture();
  const d2 = L.openings.find(o => o.id === 'D2');
  const gap = clearGap(walls[d2.wall], d2);
  const o = placesofa(gap.center[0], gap.center[1], 90, 90);
  const obs = buildObstacleObbs(L, house, furniture, null);
  const r = fitTest(o, SOFA_SIZE, obs);
  expect(r.ok).toBe(true);
  expect(r.clearance).toBeGreaterThan(0.015);
  expect(r.clearance).toBeLessThan(0.030);
});

test('every sample floor item in its layout position: all clear', () => {
  const house = mockHouse();
  for (const e of L.furniture) {
    const cat = catalogJson.items.find(c => c.type === e.type);
    if (!cat || cat.mount !== 'floor' || cat.noCollide || !cat.size) continue;
    const furniture = mockFurniture(e.id);
    const obs = buildObstacleObbs(L, house, furniture, e.id);
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ';
    o.position.set(e.x, e.elev ?? 0, e.y);
    if (e.rot) o.rotation.set(THREE.MathUtils.degToRad(e.rot[0]), THREE.MathUtils.degToRad(e.rot[1]), THREE.MathUtils.degToRad(e.rot[2]));
    if (e.scale) o.scale.set(...e.scale);
    o.updateMatrixWorld(true);
    const r = fitTest(o, cat.size, obs);
    expect(r.ok, `${e.id} ${e.type} at (${e.x}, ${e.y})`).toBe(true);
  }
});
