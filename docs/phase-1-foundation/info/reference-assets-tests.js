// Guards the furniture models: every catalog entry loads, matches its size, has its moving parts,
// and uses only materials that survive the AR export (MeshStandardMaterial, single-sided).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test, expect } from 'vitest';
import fs from 'node:fs';

const dir = new URL('../public/models/', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(new URL('catalog.json', dir)));
async function load(file) {
  const buf = fs.readFileSync(new URL(file, dir));
  return (await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene;
}

test('catalog lists the expected furniture and structure types', () => {
  const types = catalog.items.map(i => i.type);
  for (const t of ['sofa', 'bed_double', 'wardrobe', 'fridge', 'stove', 'kitchen_sink', 'toilet', 'door_interior', 'door_main', 'ceiling_fan', 'ceiling_light', 'floor_lamp', 'tv'])
    expect(types).toContain(t);
  expect(new Set(types).size).toBe(types.length);
});

test.each(catalog.items.map(i => [i.type, i]))('%s: loads, fits its size, parts and materials are valid', async (type, item) => {
  const scene = await load(item.file);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3()).toArray();
  size.forEach((v, i) => expect(Math.abs(v - item.size[i])).toBeLessThan(0.003));
  if (item.mount === 'ceiling') expect(Math.abs(box.max.y)).toBeLessThan(0.002);
  else expect(Math.abs(box.min.y)).toBeLessThan(0.002);
  expect(Math.abs((box.min.x + box.max.x) / 2)).toBeLessThan(0.002);
  expect(Math.abs((box.min.z + box.max.z) / 2)).toBeLessThan(0.002);
  for (const p of item.parts) {
    const node = scene.getObjectByName(p.name);
    expect(node, `${type} part ${p.name}`).toBeTruthy();
    expect(node.rotation.x === 0 && node.rotation.y === 0 && node.rotation.z === 0).toBe(true);
    expect(node.scale.toArray()).toEqual([1, 1, 1]);
  }
  scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      expect(m.isMeshStandardMaterial, `${type} ${m.name}`).toBe(true);
      expect(m.side).toBe(THREE.FrontSide);
    }
  });
  expect(item.bytes).toBeLessThan(80 * 1024);
});
