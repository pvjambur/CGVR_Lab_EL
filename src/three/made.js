// Entry point for made-to-size pieces: type string in, ready 3D object out.
import * as THREE from 'three';
import { madeInfo, specOf } from '../core/maker.js';
import { kit, madeMaterial } from './shapes.js';
import { FURNITURE_BUILDERS } from './made-furniture.js';
import { STRUCTURE_BUILDERS } from './made-structure.js';

export function buildMade(type, id) {
  const s = specOf(type), root = new THREE.Group(), k = kit(), main = k.mat('m', () => madeMaterial(s.m, s.c));
  (FURNITURE_BUILDERS[s.kind] || STRUCTURE_BUILDERS[s.kind])(root, s, k, main);
  k.build(root); root.rotation.order = 'YXZ';
  const cat = madeInfo(type); root.userData = { id, type, size: cat.size, catalog: cat };
  return root;
}
