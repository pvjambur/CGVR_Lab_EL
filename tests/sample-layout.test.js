// The sample house must start clean: every floor item clear of walls, door jambs, door leaves
// (closed, half open, open) and every other item. Otherwise the fit test would start red.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test, expect } from 'vitest';
import fs from 'node:fs';
import { wallPieces, pieceToBox, obbFromBoxDesc, obbFromLocalBox, obbFromObject, polygonCentroid } from '../src/core/geometry.js';
import { buildDoorModel, setDoorOpen } from '../src/core/door-model.js';
import { validateLayoutBasics } from './helpers/validate-basics.js';

const L = JSON.parse(fs.readFileSync(new URL('../public/samples/2bhk.json', import.meta.url)));
const cat = JSON.parse(fs.readFileSync(new URL('../public/models/catalog.json', import.meta.url)));
const C = Object.fromEntries(cat.items.map(i => [i.type, i]));

function subtreeObb(obj) {
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert(); const b = new THREE.Box3();
  obj.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))); } });
  return obbFromLocalBox(b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).multiplyScalar(0.5), obj.matrixWorld);
}

test('every furniture type in the sample exists in the catalog', () => {
  for (const f of L.furniture) expect(C[f.type], f.type).toBeTruthy();
  expect(validateLayoutBasics(L)).toEqual([]);
});

test('sample furniture is collision free with doors closed, half open and open', async () => {
  const buf = fs.readFileSync(new URL('../public/models/door_interior.glb', import.meta.url));
  const tpl = (await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene;
  const W = Object.fromEntries(L.walls.map(w => [w.id, w])), R = Object.fromEntries(L.rooms.map(r => [r.id, r]));
  const obs = [];
  for (const w of L.walls) for (const p of wallPieces(w, L.openings.filter(o => o.wall === w.id), L.defaults.wallHeight)) obs.push({ id: w.id, obb: obbFromBoxDesc(pieceToBox(w, p)) });
  for (const o of L.openings.filter(o => o.kind === 'door')) {
    const d = buildDoorModel(tpl, W[o.wall], o, polygonCentroid(R[o.swingInto].poly));
    for (const t of [0, 0.5, 1]) { setDoorOpen(d, t); obs.push({ id: `${o.id} leaf ${t}`, obb: subtreeObb(d.leaf) }); }
  }
  const items = L.furniture.filter(f => C[f.type].mount !== 'ceiling' && !C[f.type].noCollide).map(f => {
    const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
    o.rotation.set(...f.rot.map(THREE.MathUtils.degToRad)); o.position.set(f.x, f.elev, f.y); o.scale.set(...f.scale);
    return { id: f.id + ' ' + f.type, obb: obbFromObject(o, C[f.type].size) };
  });
  const problems = [];
  for (const it of items) {
    const hits = [...obs, ...items.filter(x => x !== it)].filter(o => it.obb.intersectsOBB(o.obb)).map(o => o.id);
    if (hits.length) problems.push(`${it.id} -> ${[...new Set(hits)].join(', ')}`);
  }
  expect(problems).toEqual([]);
});
