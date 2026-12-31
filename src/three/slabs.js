// Floors, ceilings and the concrete slab between storeys, with openings for the stairs.
import * as THREE from 'three';
import { floorGeometry, ceilingGeometry } from '../core/geometry.js';
import { cutRects, touches } from '../core/cut.js';
import { pointInPoly } from '../core/placement.js';
import { footprintGrid, expandGrid, gridRects, boundaryEdges } from '../core/footprint.js';
import { SLAB } from '../core/storeys.js';
import { roofMaterial } from './materials.js';
import { roofSettings } from '../core/roof-settings.js';

// Horizontal surface of a room; up = floor, otherwise a ceiling at height h.
export function roomSurface(poly, holes, up, h = 0) {
  const cut = (holes || []).filter(q => touches(poly, q));
  if (!cut.length) return up ? floorGeometry(poly) : ceilingGeometry(poly, h);
  const pos = [], nor = [], uv = [];
  for (const b of cutRects(poly.map(p => p[0]), poly.map(p => p[1]), (x, y) => pointInPoly(x, y, poly), cut)) {
    const q = [[b.x0, b.y0], [b.x0, b.y1], [b.x1, b.y1], [b.x1, b.y0]];
    for (const i of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(q[i][0], h, q[i][1]); nor.push(0, up ? 1 : -1, 0); uv.push(q[i][0], up ? -q[i][1] : q[i][1]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

const within = (rects, x, y) => rects.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);

// Slab over a storey that has another one above it. Where nothing stands on top it is an
// open terrace with a parapet.
export function buildSlab(layout, group, meshes) {
  const H = layout.defaults.wallHeight, e = (layout.defaults.extT ?? 0.23) / 2, base = footprintGrid(layout); if (!base) return;
  const g = expandGrid(base, e), rects = gridRects(g), mat = roofMaterial(layout.roof?.style === 'flat' ? roofSettings(layout).color : '#b9b2a6', true);
  mat.name = 'slab'; // stays when the phone page lifts the roof
  const upper = footprintGrid({ walls: layout.above.walls, rooms: layout.above.rooms }), over = upper ? gridRects(expandGrid(upper, e)) : [];
  const add = geo => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData = { kind: 'roof' }; group.add(m); meshes.push(m); };
  const box = (x0, x1, y0, y1, z0, z1) => add(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0).translate((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2));
  // The top stays 3 mm under the next floor, so floor tiles and slab never flicker.
  for (const b of cutRects(rects.flatMap(r => [r.x0, r.x1]), rects.flatMap(r => [r.y0, r.y1]), (x, y) => within(rects, x, y), layout.ceilHoles || [])) box(b.x0, b.x1, b.y0, b.y1, H + 0.002, H + SLAB - 0.003);
  const T = 0.12, top = H + SLAB - 0.003;
  for (const ed of boundaryEdges(g)) {
    const horiz = Math.abs(ed.a[1] - ed.b[1]) < 1e-6, k = horiz ? 0 : 1, lo = Math.min(ed.a[k], ed.b[k]), hi = Math.max(ed.a[k], ed.b[k]);
    const cuts = [lo, hi, ...over.flatMap(b => (horiz ? [b.x0, b.x1] : [b.y0, b.y1])).filter(v => v > lo && v < hi)].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const m = (cuts[i] + cuts[i + 1]) / 2, c = horiz ? ed.a[1] : ed.a[0], n = horiz ? ed.normal[1] : ed.normal[0]; if (cuts[i + 1] - cuts[i] < 0.05) continue;
      if (horiz ? within(over, m, c - n * 0.2) : within(over, c - n * 0.2, m)) continue;
      const a = Math.min(c, c - n * T), b = Math.max(c, c - n * T); if (horiz) box(cuts[i], cuts[i + 1], a, b, top, top + 0.95); else box(a, b, cuts[i], cuts[i + 1], top, top + 0.95);
    }
  }
}
