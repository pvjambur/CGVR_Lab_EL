// Tinted glass, grilles and sunshades for windows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TINTS, tintOf } from '../core/glazing.js';
import { getMaterials } from './materials.js';
import { pointInPoly } from '../core/placement.js';
import { wallFrame } from '../core/geometry.js';

const _glass = new Map();
export function glassMaterial(layout, o) {
  const key = tintOf(layout, o); if (key === 'clear') return getMaterials().glass;
  if (!_glass.has(key)) { const t = TINTS[key]; const m = new THREE.MeshStandardMaterial({ name: 'glass-' + key, color: t.color, opacity: t.opacity, transparent: true, depthWrite: false, roughness: t.roughness ?? 0.05, metalness: t.metalness ?? 0 }); m.userData.shared = true; _glass.set(key, m); }
  return _glass.get(key);
}

export function windowExtras(layout, w, o, node, barMat) {
  if (!o.grille && !o.shade) return; const f = wallFrame(w), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset;
  // Local +z is the wall's left normal; the outside is the side without a room.
  const out = layout.rooms.some(r => pointInPoly(x - f.uz * 0.4, y + f.ux * 0.4, r.poly)) ? -1 : 1, bars = [];
  const mesh = (g, m) => { const b = new THREE.Mesh(g, m); b.castShadow = b.receiveShadow = true; b.userData.interactive = { kind: 'window', id: o.id }; node.add(b); }, box = (bw, bh, bd, px, py, pz) => new THREE.BoxGeometry(bw, bh, bd).translate(px, py, pz), bar = (...q) => bars.push(box(...q));
  const z = out * (w.t / 2 - 0.03);
  if (o.grille) { const n = Math.max(2, Math.round(o.width / 0.14)); for (let i = 1; i < n; i++) bar(0.014, o.height - 0.08, 0.014, -o.width / 2 + (o.width * i) / n, 0, z); const rows = o.grille === 'grid' ? Math.max(2, Math.round(o.height / 0.14)) : 3; for (let i = 1; i < rows; i++) bar(o.width - 0.08, 0.014, 0.014, 0, -o.height / 2 + (o.height * i) / rows, z); mesh(mergeGeometries(bars), barMat); }
  if (o.shade) mesh(box(o.width + 0.4, 0.08, 0.6, 0, o.height / 2 + 0.12, out * (w.t / 2 + 0.3)), getMaterials().wallTop);
}
