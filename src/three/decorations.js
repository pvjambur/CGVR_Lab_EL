// Procedural environment decorations: trees, ground cover.
// All materials are single-sided MeshStandardMaterial (iPhone AR export rule).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSite, roadFrame, ROAD_W } from './site.js';
import { getMaterials } from './materials.js';
import { siteOf } from '../core/acoustics.js';
import { specOf } from '../core/maker.js';
import { quadOf } from '../core/storeys.js';
import { boxOf } from '../core/cut.js';
import { footprintRects, distanceToFootprint } from '../core/footprint.js';

// Seeded LCG RNG so scene is deterministic across builds.
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 0x100000000; };
}

// Broadleaf canopy: a few lumpy blobs merged into one geometry (unit size, trunk 1.7 high).
export function canopyGeometry(seed, detail = 3) {
  const r = lcg(seed), parts = [];
  for (const [x, y, z, s] of [[0, 2.6, 0, 1.0], [0.62, 2.25, 0.2, 0.68], [-0.55, 2.3, 0.3, 0.7], [0.08, 2.2, -0.62, 0.66], [0.1, 3.2, 0.1, 0.62]]) {
    const g = new THREE.IcosahedronGeometry(s, detail), p = g.attributes.position, k = r() * 9;
    for (let i = 0; i < p.count; i++) {
      // Same offset for the same corner position, so faces stay joined.
      const a = p.getX(i), b2 = p.getY(i), c = p.getZ(i), d = 1 + 0.16 * Math.sin(a * 7 + k) * Math.sin(b2 * 8 + k * 2) + 0.1 * Math.sin(c * 11 + k);
      p.setXYZ(i, a * d + x, b2 * d * 0.86 + y, c * d + z);
    }
    // Normals point away from the blob centre: soft foliage shading instead of facets.
    const n = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - x, p.getY(i) - y + 0.15, p.getZ(i) - z).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// All trees in two draw calls each for trunk and canopy.
function buildTrees(spots, rng) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const trunkGeo = new THREE.CylinderGeometry(0.07, 0.13, 2.1, 7).translate(0, 1.05, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5f4632, roughness: 0.95 }), spots.length);
  const kinds = [canopyGeometry(5), canopyGeometry(9)].map((geo, k) => {
    const n = spots.filter((_, i) => i % 2 === k).length;
    return n ? new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.35 }), n) : null;
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), at = [0, 0];
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, rng() * Math.PI * 2);
    m.compose(new THREE.Vector3(s.x, 0, s.z), q, new THREE.Vector3(s.s, s.s * (0.9 + rng() * 0.3), s.s));
    trunks.setMatrixAt(i, m);
    const k = i % 2; kinds[k].setMatrixAt(at[k], m); kinds[k].setColorAt(at[k]++, c.setHSL(0.235 + rng() * 0.06, 0.3 + rng() * 0.14, 0.13 + rng() * 0.07));
  });
  for (const o of [trunks, ...kinds]) if (o) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); }
  return g;
}

// Outward side of the main door, from the footprint: the side whose probe point is outside.
function mainDoorPath(layout, rects) {
  const doors = layout.openings.filter(o => o.kind === 'door');
  const main = doors.find(o => /main/i.test(o.label || '')) || doors[0];
  if (!main) return null;
  const w = layout.walls.find(x => x.id === main.wall);
  if (!w) return null;
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
  const ux = (w.b[0] - w.a[0]) / len, uy = (w.b[1] - w.a[1]) / len;
  const cx = w.a[0] + ux * main.offset, cy = w.a[1] + uy * main.offset;
  for (const s of [1, -1]) {
    const nx = -uy * s, ny = ux * s;
    if (distanceToFootprint(rects, cx + nx * 0.6, cy + ny * 0.6) > 0.3) {
      return { x: cx + nx * (w.t / 2), y: cy + ny * (w.t / 2), nx, ny, width: main.width + 0.4 };
    }
  }
  return null;
}

function buildPath(p, length) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xbdb6a8, roughness: 0.95 });
  const geo = new THREE.BoxGeometry(p.width, 0.03, length);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(p.x + p.nx * length / 2, 0.005, p.y + p.ny * length / 2);
  mesh.rotation.y = Math.atan2(p.nx, p.ny);
  mesh.receiveShadow = true;
  mesh.userData.kind = 'path';
  return mesh;
}

// Trees ring the real footprint (not its bounding box), so L and U shaped houses
// never get a tree growing through a wing, and none stand on the entrance path.
export function addDecorations(scene, bounds, layout) {
  const rng = lcg(42);
  const { minX, maxX, minY: minZ, maxY: maxZ } = bounds;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const hW = (maxX - minX) / 2, hD = (maxZ - minZ) / 2;
  const rects = layout ? footprintRects(layout) : [{ x0: minX, x1: maxX, y0: minZ, y1: maxZ }];

  // Nothing grows in a pool or on a terrace.
  for (const f of layout?.furniture || []) { const s = specOf(f.type); if (s && ['pool', 'pergola', 'platform'].includes(s.kind)) rects.push(boxOf(quadOf(f, [s.w, 0, s.d]))); }

  const decorGroup = new THREE.Group();
  decorGroup.userData.kind = 'decorations';
  const PATH_LEN = 5;
  const path = layout ? mainDoorPath(layout, rects) : null;
  if (path) decorGroup.add(buildPath(path, PATH_LEN));

  const nearPath = (x, z) => {
    if (!path) return false;
    const dx = x - path.x, dz = z - path.y;
    const along = dx * path.nx + dz * path.ny, across = Math.abs(dx * -path.ny + dz * path.nx);
    return along > -1 && along < PATH_LEN + 3 && across < path.width / 2 + 2.2;
  };

  const road = layout ? roadFrame(layout, bounds) : null;
  const onRoad = (x, z) => road && Math.abs((x - road.x) * road.n[0] + (z - road.z) * road.n[1]) < ROAD_W / 2 + 2.4;
  const spots = [], free = (x, z, gap) => distanceToFootprint(rects, x, z) >= gap && !nearPath(x, z) && !onRoad(x, z);
  for (let i = 0; i < 46; i++) {
    const angle = rng() * Math.PI * 2, dist = 4.5 + rng() * 22;
    const x = cx + Math.cos(angle) * (hW + dist), z = cz + Math.sin(angle) * (hD + dist), s = 0.85 + rng() * 0.75;
    if (free(x, z, 3.6) && spots.every(p => Math.hypot(p.x - x, p.z - z) > 2.6)) spots.push({ x, z, s });
  }
  // The planted belt between the house and the street.
  const belt = layout ? { none: 0, some: 4, dense: 16 }[siteOf(layout).trees] : 0;
  if (road) for (let i = 0; i < belt; i++) {
    const a = (Math.floor(i / 2) - (belt / 2 - 1) / 2) * (belt > 8 ? 2.3 : 6), row = ROAD_W / 2 + 2.6 + (belt > 8 ? (i % 2) * 1.6 : 0);
    const x = road.x - road.n[0] * row + road.t[0] * (a + (i % 2) * 1.1), z = road.z - road.n[1] * row + road.t[1] * (a + (i % 2) * 1.1);
    if (distanceToFootprint(rects, x, z) > 2 && !nearPath(x, z)) spots.push({ x, z, s: 0.8 + rng() * 0.3 });
  }
  decorGroup.add(buildTrees(spots, rng));
  if (layout) { const site = buildSite(layout, bounds); decorGroup.add(site); decorGroup.userData.tick = site.userData.tick; decorGroup.userData.cars = site.userData.cars; }

  scene.add(decorGroup);
  return decorGroup;
}

export function removeDecorations(scene, decorGroup) {
  if (!decorGroup) return;
  const shared = new Set(Object.values(getMaterials())); // cached materials outlive a rebuild
  decorGroup.traverse(o => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    if (!shared.has(o.material)) o.material?.dispose();
    o.dispose?.();
  });
  scene.remove(decorGroup);
}
