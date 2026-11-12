// Procedural environment decorations: trees, ground cover.
// All materials are single-sided MeshStandardMaterial (iPhone AR export rule).
import * as THREE from 'three';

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

export function addDecorations(scene, bounds) {
  const rng = lcg(42);
  const { minX, maxX, minY: minZ, maxY: maxZ } = bounds;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const hW = (maxX - minX) / 2, hD = (maxZ - minZ) / 2;

  // Place trees in a ring around the house, 4–10 m out from the bounds edge
  const decorGroup = new THREE.Group();
  decorGroup.userData.kind = 'decorations';

  const treeCount = 24;
  for (let i = 0; i < treeCount; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 4 + rng() * 8;
    const radiusX = hW + dist;
    const radiusZ = hD + dist;
    const x = cx + Math.cos(angle) * radiusX;
    const z = cz + Math.sin(angle) * radiusZ;
    // Skip if too close to house (would clip through walls)
    if (Math.abs(x - cx) < hW + 1.5 && Math.abs(z - cz) < hD + 1.5) continue;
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
