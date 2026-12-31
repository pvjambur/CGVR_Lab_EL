// Roof that follows the real footprint of the plan, rebuilt with the house.
// Styles: 'hip' (default), 'flat' (RCC slab with parapet), 'none'.
import * as THREE from 'three';
import { ROOF_STYLES, DEFAULT_ROOF, roofSettings } from '../core/roof-settings.js';
import { roofMaterial } from './materials.js';
import { footprintGrid, expandGrid, maximalRects, gridRects, boundaryEdges, isOrthogonal } from '../core/footprint.js';

export { ROOF_STYLES, DEFAULT_ROOF, roofSettings };

function bboxGrid(layout) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const w of layout.walls) for (const [x, y] of [w.a, w.b]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x0 === Infinity) return null;
  return { xs: [x0, x1], ys: [y0, y1], cols: 1, rows: 1, cells: new Uint8Array([1]), inside: () => true };
}

function hipFaces(b, H, k, e) {
  // Height = H + k * (Linf distance to rect edge - e), so the slope passes through
  // the outer wall face exactly at wall height and the eaves hang below it.
  const W = b.x1 - b.x0, D = b.y1 - b.y0;
  const h = d => H + k * (d - e);
  const eave = h(0);
  const pos = [];
  const quad = (p) => pos.push([p[0], p[1], p[2]], [p[0], p[2], p[3]]);
  if (W >= D) {
    const r = D / 2, top = h(r), cy = (b.y0 + b.y1) / 2;
    const A = [b.x0, eave, b.y0], B = [b.x1, eave, b.y0], C = [b.x1, eave, b.y1], Dd = [b.x0, eave, b.y1];
    const R0 = [b.x0 + r, top, cy], R1 = [b.x1 - r, top, cy];
    quad([B, A, R0, R1]);        // north slope (faces -z)
    quad([Dd, C, R1, R0]);       // south slope
    pos.push([A, Dd, R0]);       // west hip
    pos.push([C, B, R1]);        // east hip
  } else {
    const r = W / 2, top = h(r), cx = (b.x0 + b.x1) / 2;
    const A = [b.x0, eave, b.y0], B = [b.x1, eave, b.y0], C = [b.x1, eave, b.y1], Dd = [b.x0, eave, b.y1];
    const R0 = [cx, top, b.y0 + r], R1 = [cx, top, b.y1 - r];
    quad([A, Dd, R1, R0]);       // west slope
    quad([C, B, R0, R1]);        // east slope
    pos.push([B, A, R0]);        // north hip
    pos.push([Dd, C, R1]);       // south hip
  }
  return pos;
}

function trianglesToGeometry(tris, flip = false) {
  const arr = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => {
    const order = flip ? [t[0], t[2], t[1]] : t;
    order.forEach((p, j) => arr.set(p, i * 9 + j * 3));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.computeVertexNormals();
  // Tiles run along the eave (u) and up the slope (v), in metres, on every face.
  const n = geo.attributes.normal, uv = new Float32Array(tris.length * 6);
  for (let i = 0; i < tris.length * 3; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), run = Math.hypot(nx, nz) || 1;
    const ex = nz / run, ez = -nx / run;
    const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
    uv[i * 2] = x * ex + z * ez;
    uv[i * 2 + 1] = y / Math.max(0.05, Math.sqrt(1 - ny * ny));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function buildHip(layout, s, group, meshes) {
  const H = layout.defaults.wallHeight;
  const extT = layout.defaults.extT ?? 0.23;
  const ov = 0.45;
  const base = isOrthogonal(layout) ? footprintGrid(layout) : bboxGrid(layout);
  if (!base) return;
  const g = expandGrid(base, extT / 2 + ov);
  const k = Math.tan(THREE.MathUtils.degToRad(s.pitchDeg));
  const tris = [];
  for (const b of maximalRects(g)) tris.push(...hipFaces(b, H, k, ov));
  if (!tris.length) return;
  const mat = roofMaterial(s.color, false);
  const top = new THREE.Mesh(trianglesToGeometry(tris), mat);
  top.castShadow = top.receiveShadow = true;
  top.userData = { kind: 'roof' };
  // Underside so the eaves are not see-through from below (materials are single sided).
  const softMat = new THREE.MeshStandardMaterial({ name: 'roofUnder', color: 0xe9e2d6, roughness: 0.95 });
  const under = new THREE.Mesh(trianglesToGeometry(tris, true), softMat);
  under.receiveShadow = true;
  under.userData = { kind: 'roof' };
  group.add(top, under); meshes.push(top, under);
}

function buildFlat(layout, s, group, meshes) {
  const H = layout.defaults.wallHeight;
  const extT = layout.defaults.extT ?? 0.23;
  const base = isOrthogonal(layout) ? footprintGrid(layout) : bboxGrid(layout);
  if (!base) return;
  const g = expandGrid(base, extT / 2);
  const slabT = 0.15, parH = 0.9, parT = 0.15;
  const geos = [];
  for (const b of gridRects(g)) {
    const geo = new THREE.BoxGeometry(b.x1 - b.x0, slabT, b.y1 - b.y0);
    geo.translate((b.x0 + b.x1) / 2, H + slabT / 2, (b.y0 + b.y1) / 2);
    geos.push(geo);
  }
  for (const e of boundaryEdges(g)) {
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    const horiz = Math.abs(e.a[1] - e.b[1]) < 1e-6;
    // Parapet sits just inside the edge so corners overlap instead of leaving gaps.
    const cx = (e.a[0] + e.b[0]) / 2 - e.normal[0] * parT / 2;
    const cz = (e.a[1] + e.b[1]) / 2 - e.normal[1] * parT / 2;
    const geo = new THREE.BoxGeometry(horiz ? len : parT, parH, horiz ? parT : len);
    geo.translate(cx, H + slabT + parH / 2, cz);
    geos.push(geo);
  }
  const mat = roofMaterial(s.color, true);
  for (const geo of geos) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    m.userData = { kind: 'roof' };
    group.add(m); meshes.push(m);
  }
}

export function buildRoof(layout, group, meshes) {
  const s = roofSettings(layout);
  if (s.style === 'none') return;
  if (s.style === 'flat') buildFlat(layout, s, group, meshes);
  else buildHip(layout, s, group, meshes);
}
