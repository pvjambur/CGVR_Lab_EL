import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import { buildDoorModel, setDoorOpen, clearGap } from '../src/core/door-model.js';
import { wallPieces, pieceToBox, obbFromBoxDesc, obbFromLocalBox, obbFromObject, settlePiece, polygonCentroid } from '../src/core/geometry.js';

const L = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const H = L.defaults.wallHeight;
const walls = Object.fromEntries(L.walls.map(w => [w.id, w]));
const rooms = Object.fromEntries(L.rooms.map(r => [r.id, r]));
let template;
beforeAll(async () => {
  const buf = fs.readFileSync(new URL('../public/models/door_interior.glb', import.meta.url));
  template = (await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene;
});

// OBB of everything under `obj`, measured in obj's own frame (handles offset centres correctly).
function obbOfSubtree(obj) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const box = new THREE.Box3();
  obj.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
  return obbFromLocalBox(box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()).multiplyScalar(0.5), obj.matrixWorld);
}
function doorsOpen() {
  return L.openings.filter(o => o.kind === 'door').map(o => {
    const d = buildDoorModel(template, walls[o.wall], o, polygonCentroid(rooms[o.swingInto].poly));
    setDoorOpen(d, 1);
    return { o, d };
  });
}
function obstacles() {
  const list = [];
  for (const w of L.walls) for (const p of wallPieces(w, L.openings.filter(o => o.wall === w.id), H)) list.push({ id: w.id, obb: obbFromBoxDesc(pieceToBox(w, p)) });
  for (const { o, d } of doorsOpen()) {
    list.push({ id: o.id + ' leaf', obb: obbOfSubtree(d.leaf) });
    const w = walls[o.wall], j = d.placement.jambWidth;
    for (const side of [-1, 1]) {   // jambs: thin boxes just inside each opening edge
      const u = o.offset + side * (o.width / 2 - j / 2);
      const f = { ax: w.a[0], az: w.a[1], len: Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) };
      const ux = (w.b[0] - w.a[0]) / f.len, uz = (w.b[1] - w.a[1]) / f.len;
      list.push({ id: o.id + ' jamb', obb: obbFromBoxDesc({ center: [f.ax + ux * u, o.height / 2, f.az + uz * u], size: [j, o.height, w.t], rotY: -Math.atan2(uz, ux) }) });
    }
  }
  return list;
}
const SOFA = [2.10, 0.82, 0.95];
function fit(x, z, ry, rx) {
  const s = new THREE.Object3D(); s.rotation.order = 'YXZ';
  s.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), 0);
  settlePiece(s, SOFA, x, z);
  const obb = obbFromObject(s, SOFA);
  const obs = obstacles();
  const blockers = [...new Set(obs.filter(o => obb.intersectsOBB(o.obb)).map(o => o.id))];
  if (blockers.length) return { ok: false, blockers };
  let lo = 0, hi = 0.1;
  for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, g = obb.clone(); g.halfSize.addScalar(m); obs.some(o => g.intersectsOBB(o.obb)) ? (hi = m) : (lo = m); }
  return { ok: true, clearance: lo };
}

test('door model fills the opening: frame width = opening width, height = door height', () => {
  for (const { o, d } of doorsOpen()) {
    setDoorOpen(d, 0);
    const b = new THREE.Box3().setFromObject(d.object);
    const along = Math.abs(walls[o.wall].a[0] - walls[o.wall].b[0]) > 0.01 ? b.max.x - b.min.x : b.max.z - b.min.z;
    expect(Math.abs(along - o.width)).toBeLessThan(0.002);
    expect(Math.abs(b.max.y - o.height)).toBeLessThan(0.002);
  }
});

test('every model door swings into its swingInto room', () => {
  for (const { o, d } of doorsOpen()) {
    const c = new THREE.Box3().setFromObject(d.leaf).getCenter(new THREE.Vector3());
    const xs = rooms[o.swingInto].poly.map(p => p[0]), zs = rooms[o.swingInto].poly.map(p => p[1]);
    expect(c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.z > Math.min(...zs) && c.z < Math.max(...zs), o.id).toBe(true);
  }
});

test('clear gaps of the sample doors', () => {
  const g = (id) => { const o = L.openings.find(x => x.id === id); return clearGap(walls[o.wall], o); };
  expect(g('D1').width).toBeGreaterThan(1.03);                      // main door 1.2 m
  expect(Math.abs(g('D2').width - 0.864)).toBeLessThan(0.002);      // bedroom door 1.0 m
  expect(g('D3').width).toBeGreaterThan(0.66);                      // bath door 0.8 m, wider than the 0.6 m player
});

test('sofa story with the real door model, centred in each clear gap', () => {
  const d1 = (() => { const o = L.openings.find(x => x.id === 'D1'); return clearGap(walls[o.wall], o).center; })();
  const d2 = (() => { const o = L.openings.find(x => x.id === 'D2'); return clearGap(walls[o.wall], o).center; })();
  const main = fit(d1[0], d1[1], 90, 0);
  const flat = fit(d2[0], d2[1], 90, 0);
  const up = fit(d2[0], d2[1], 90, 90);
  console.log('gap centres', d1, d2, '| main flat', main, '| bedroom flat', flat, '| bedroom upright', up);
  expect(main.ok).toBe(true);
  expect(main.clearance).toBeGreaterThan(0.03);
  expect(flat.ok).toBe(false);
  expect(up.ok).toBe(true);
  expect(up.clearance).toBeGreaterThan(0.015);
});
