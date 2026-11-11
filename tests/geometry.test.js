import * as THREE from 'three';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import fs from 'node:fs';
import {
  wallFrame, wallPieces, pieceToBox, boxWithWorldUVs, floorGeometry, ceilingGeometry,
  polygonCentroid, doorHinge, sunDirection, localTimeToDate, obbFromObject, obbFromBoxDesc,
  obbFromMesh, obbCorners, settlePiece,
} from '../src/core/geometry.js';

const L = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const H = L.defaults.wallHeight;
const wallsById = Object.fromEntries(L.walls.map(w => [w.id, w]));
const roomsById = Object.fromEntries(L.rooms.map(r => [r.id, r]));
const ok = (name, fn) => test(name, fn);

ok('wall rotY maps local +x onto wall direction', () => {
  for (const w of L.walls) {
    const f = wallFrame(w);
    const v = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), f.rotY);
    assert.ok(Math.abs(v.x - f.ux) < 1e-9 && Math.abs(v.z - f.uz) < 1e-9, w.id);
  }
});

ok('openings fit inside their walls and do not overlap', () => {
  for (const w of L.walls) {
    const ops = L.openings.filter(o => o.wall === w.id).sort((a, b) => a.offset - b.offset);
    const len = wallFrame(w).len;
    let prev = 0;
    for (const o of ops) {
      assert.ok(o.offset - o.width / 2 >= prev + 0.05, `${o.id} too close to previous edge`);
      assert.ok(o.offset + o.width / 2 <= len - 0.05, `${o.id} past wall end`);
      prev = o.offset + o.width / 2;
    }
  }
});

ok('wall pieces: door gives 2 solids + lintel, window gives sill + lintel', () => {
  const p7 = wallPieces(wallsById.W7, L.openings.filter(o => o.wall === 'W7'), H);
  assert.equal(p7.filter(p => p.kind === 'solid').length, 3); // door + window on one wall
  assert.equal(p7.filter(p => p.kind === 'lintel').length, 2);
  assert.equal(p7.filter(p => p.kind === 'sill').length, 1);
  const p13 = wallPieces(wallsById.W13, [], H);
  assert.equal(p13.length, 1);
});

ok('box UVs scale to metres', () => {
  const g = boxWithWorldUVs(4, 3, 0.23, 1);
  const uv = g.attributes.uv;
  let maxU = 0; for (let i = 16; i < 20; i++) maxU = Math.max(maxU, uv.getX(i)); // +z face
  assert.ok(Math.abs(maxU - 4) < 1e-6);
});

ok('floor faces up and maps plan y to world z', () => {
  const g = floorGeometry([[0, 0], [4, 0], [4, 3], [0, 3]]);
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.max.z - 3) < 1e-9 && Math.abs(g.boundingBox.min.z) < 1e-9);
  assert.ok(g.attributes.normal.getY(0) > 0.99);
  const c = ceilingGeometry([[0, 0], [4, 0], [4, 3], [0, 3]], 3);
  c.computeBoundingBox();
  assert.ok(Math.abs(c.boundingBox.max.z - 3) < 1e-9 && c.attributes.normal.getY(0) < -0.99);
});

ok('every door swings into its swingInto room', () => {
  for (const o of L.openings.filter(o => o.kind === 'door')) {
    const w = wallsById[o.wall];
    const cen = polygonCentroid(roomsById[o.swingInto].poly);
    const h = doorHinge(w, o, cen);
    const pivot = new THREE.Object3D();
    pivot.position.set(h.pivot[0], 0, h.pivot[1]);
    pivot.rotation.y = h.rotY + h.openSign * Math.PI / 2;
    pivot.updateMatrixWorld(true);
    const tip = new THREE.Vector3(h.leafDir * o.width * 0.9, 1, 0).applyMatrix4(pivot.matrixWorld);
    const room = roomsById[o.swingInto].poly;
    const xs = room.map(p => p[0]), zs = room.map(p => p[1]);
    assert.ok(tip.x > Math.min(...xs) && tip.x < Math.max(...xs) && tip.z > Math.min(...zs) && tip.z < Math.max(...zs), `${o.id} tip ${tip.x.toFixed(2)},${tip.z.toFixed(2)}`);
  }
});

ok('sun: Bengaluru noon is high in the south, 7am is in the east', () => {
  const noon = sunDirection(localTimeToDate(2026, 11, 12, 12, 15, 330), 12.9716, 77.5946);
  assert.ok(noon.dir.z > 0.3 && noon.altitudeDeg > 50 && noon.altitudeDeg < 65, JSON.stringify(noon));
  const am = sunDirection(localTimeToDate(2026, 11, 12, 7, 30, 330), 12.9716, 77.5946);
  assert.ok(am.dir.x > 0.5 && am.altitudeDeg > 5, JSON.stringify(am));
  const night = sunDirection(localTimeToDate(2026, 11, 12, 20, 0, 330), 12.9716, 77.5946);
  assert.ok(night.altitudeDeg < 0);
});

// Fit test: obstacles = all wall pieces + open door leaves (0.04 thick, centred on the hinge line).
function obstacles() {
  const list = [];
  for (const w of L.walls) {
    const ops = L.openings.filter(o => o.wall === w.id);
    for (const p of wallPieces(w, ops, H)) list.push({ id: w.id + ':' + p.kind, obb: obbFromBoxDesc(pieceToBox(w, p)) });
  }
  for (const o of L.openings.filter(o => o.kind === 'door')) {
    const w = wallsById[o.wall];
    const h = doorHinge(w, o, polygonCentroid(roomsById[o.swingInto].poly));
    const pivot = new THREE.Group();
    pivot.position.set(h.pivot[0], 0, h.pivot[1]);
    pivot.rotation.y = h.rotY + h.openSign * Math.PI / 2;
    const leafW = o.width - 0.02;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, o.height - 0.01, 0.04));
    leaf.position.set(h.leafDir * (leafW / 2 + 0.01), (o.height - 0.01) / 2, 0);
    pivot.add(leaf);
    pivot.updateMatrixWorld(true);
    list.push({ id: o.id + ':leaf', obb: obbFromMesh(leaf) });
  }
  return list;
}
const SOFA = [2.10, 0.82, 0.95]; // w, h, d
// Place the sofa so its visual centre is at plan (x, z), resting on the floor.
function sofaAt(x, z, ryDeg, rxDeg) {
  const s = new THREE.Object3D();
  s.rotation.order = 'YXZ';
  s.rotation.set(THREE.MathUtils.degToRad(rxDeg), THREE.MathUtils.degToRad(ryDeg), 0);
  settlePiece(s, SOFA, x, z);
  return { obj: s, obb: obbFromObject(s, SOFA) };
}
const hits = (obb) => obstacles().filter(o => obb.intersectsOBB(o.obb)).map(o => o.id);

ok('OBB matches transformed box corners for arbitrary rotations (guards the three OBB centre trap)', () => {
  const size = [2.1, 0.82, 0.95];
  for (const [rx, ry, rz] of [[0, 0, 0], [90, 90, 0], [30, -45, 10], [-90, 180, 0], [45, 0, 60]]) {
    const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
    o.rotation.set(...[rx, ry, rz].map(THREE.MathUtils.degToRad)); o.position.set(1, 0.3, -2); o.scale.set(1.2, 0.8, 1);
    o.updateMatrixWorld(true);
    const truth = new THREE.Box3(new THREE.Vector3(-1.05, 0, -0.475), new THREE.Vector3(1.05, 0.82, 0.475)).applyMatrix4(o.matrixWorld);
    const c = obbCorners(obbFromObject(o, size));
    const bb = new THREE.Box3().setFromPoints(c);
    assert.ok(bb.min.distanceTo(truth.min) < 1e-6 && bb.max.distanceTo(truth.max) < 1e-6, `rot ${rx},${ry},${rz}`);
  }
});

ok('settlePiece keeps the centre and rests an upright sofa on the floor', () => {
  const { obb } = sofaAt(3.39, 4.0, 90, 90);
  const ys = obbCorners(obb).map(c => c.y);
  assert.ok(Math.abs(Math.min(...ys)) < 1e-6 && Math.abs(Math.max(...ys) - 0.95) < 1e-6);
  assert.ok(Math.abs(obb.center.x - 3.39) < 1e-6 && Math.abs(obb.center.z - 4.0) < 1e-6);
});

ok('OBB helpers with a thin procedural leaf: flat sofa passes the main door', () => {
  assert.deepEqual(hits(sofaAt(6.41, 9.0, 90, 0).obb), []);
});
ok('OBB helpers with a thin procedural leaf: flat sofa off-centre in the bedroom door is blocked', () => {
  const h = hits(sofaAt(3.39, 4.0, 90, 0).obb);
  assert.ok(h.length > 0);
});
ok('OBB helpers with a thin procedural leaf: upright sofa passes the bedroom door', () => {
  assert.deepEqual(hits(sofaAt(3.39, 4.0, 90, 90).obb), []);
});

