// A small kit for building solid pieces: boxes, rods and tubes are collected per material
// and merged, so a bookshelf full of books is still only a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxWithWorldUVs } from '../core/geometry.js';
import { finishMaterial, primitiveMaterial } from './materials.js';
import { WOODS } from '../core/maker.js';

const plain = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// A fresh material per piece, so a highlight on one never shows on another.
export function madeMaterial(m, c) {
  let mat;
  if (WOODS[m]) { mat = primitiveMaterial('wood'); mat.color = new THREE.Color(c ? '#' + c : WOODS[m]).multiplyScalar(1.35); }
  else if (m === 'white') mat = plain(c ? '#' + c : 0xf1efe9, 0.45);
  else if (m === 'black') mat = plain(c ? '#' + c : 0x24262a, 0.4);
  else if (m === 'metal') mat = plain(c ? '#' + c : 0x9aa0a6, 0.32, 0.85);
  else if (m === 'glass') mat = primitiveMaterial('glass');
  else if (m === 'fabric') mat = plain(c ? '#' + c : 0x8b9299, 0.95);
  else if (m === 'leather') mat = plain(c ? '#' + c : 0x6a452c, 0.42);
  else if (m === 'rattan') mat = plain(c ? '#' + c : 0xc79a5e, 0.8);
  else mat = finishMaterial(m, c ? '#' + c : null).clone();
  mat.name = 'made-' + m; return mat;
}

export function kit() {
  const groups = new Map(); // key -> { mat, geos }
  const mats = new Map();
  const put = (mat, geo) => { if (!groups.has(mat)) groups.set(mat, []); groups.get(mat).push(geo.index ? geo.toNonIndexed() : geo); };
  const k = {
    mat(key, make) { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); },
    color: (key, color, rough = 0.6, metal = 0) => k.mat(key, () => { const m = plain(color, rough, metal); m.name = 'made-' + key; return m; }),
    // x, z are the centre and y the underside.
    box(mat, w, h, d, x = 0, y = 0, z = 0, rot = 0, tilt = 0) { const g = boxWithWorldUVs(Math.max(w, 0.002), Math.max(h, 0.002), Math.max(d, 0.002)); if (tilt) g.rotateX(tilt); if (rot) g.rotateY(rot); put(mat, g.translate(x, y + h / 2, z)); return k; },
    rod(mat, r0, r1, h, x = 0, y = 0, z = 0, seg = 20) { put(mat, new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y + h / 2, z)); return k; },
    // A round bar between two points.
    bar(mat, a, b, r = 0.02, seg = 8) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(); if (len < 1e-4) return k;
      const g = new THREE.CylinderGeometry(r, r, len, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); put(mat, g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)); return k;
    },
    // Box with softened edges, for cushions and mattresses.
    soft(mat, w, h, d, x = 0, y = 0, z = 0, r = 0.05, rot = 0) {
      const q = Math.min(r, h / 2.1, w / 2.1, d / 2.1), s = new THREE.Shape(), a = w / 2 - q, b = h / 2 - q; s.moveTo(-a, -b - 0.0001); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * q), bevelEnabled: true, bevelThickness: q, bevelSize: q, bevelSegments: 4, steps: 1 }); g.translate(0, 0, -(d - 2 * q) / 2); if (rot) g.rotateY(rot); put(mat, g.translate(x, y + h / 2, z)); return k;
    },
    geo(mat, g) { put(mat, g); return k; },
    // One mesh per material inside `parent`.
    build(parent = new THREE.Group()) {
      for (const [mat, geos] of groups) { for (const g of geos) for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); const g = geos.length > 1 ? mergeGeometries(geos) : geos[0]; g.userData.owned = true; const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; parent.add(m); }
      groups.clear(); return parent;
    },
  };
  return k;
}
