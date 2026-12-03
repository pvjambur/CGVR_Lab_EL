// Procedural environment decorations: trees, ground cover.
// All materials are single-sided MeshStandardMaterial (iPhone AR export rule).
import * as THREE from 'three';
import { footprintRects, distanceToFootprint } from '../core/footprint.js';

// Seeded LCG RNG so scene is deterministic across builds.
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 0x100000000; };
}

function buildTree(rng) {
  const scale = 0.7 + rng() * 0.9;
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.95 });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09 * scale, 0.14 * scale, 1.6 * scale, 6),
    trunkMat,
  );
  trunk.position.y = 0.8 * scale;
  trunk.castShadow = trunk.receiveShadow = true;
  group.add(trunk);

  // Per-channel variation to avoid byte-boundary carry distorting hue.
  const cr = 0x28 + Math.round(rng() * 0x14);  // R: 40–60
  const cg = 0x5c + Math.round(rng() * 0x20);  // G: 92–124
  const cb = 0x14 + Math.round(rng() * 0x10);  // B: 20–36
  const canopyMat = new THREE.MeshStandardMaterial({ color: (cr << 16) | (cg << 8) | cb, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const r = (1.3 - i * 0.3) * scale;
    const h = (1.1 + i * 0.1) * scale;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), canopyMat);
    cone.position.y = (1.6 + i * 0.75) * scale;
    cone.castShadow = true;
    group.add(cone);
  }
  group.rotation.y = rng() * Math.PI * 2;
  return group;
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

  const treeCount = 28;
  for (let i = 0; i < treeCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 4 + rng() * 8;
    const x = cx + Math.cos(angle) * (hW + dist);
    const z = cz + Math.sin(angle) * (hD + dist);
    if (distanceToFootprint(rects, x, z) < 3.2 || nearPath(x, z)) continue;
    const tree = buildTree(rng);
    tree.position.set(x, 0, z);
    decorGroup.add(tree);
  }

  scene.add(decorGroup);
  return decorGroup;
}

export function removeDecorations(scene, decorGroup) {
  if (!decorGroup) return;
  decorGroup.traverse(o => {
    if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose(); }
  });
  scene.remove(decorGroup);
}
