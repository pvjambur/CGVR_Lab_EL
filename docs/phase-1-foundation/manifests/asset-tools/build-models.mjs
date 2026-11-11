// Build normalised furniture models for PlanWalk from the Kenney Furniture Kit.
// Usage: node tools/assets/build-models.mjs <kenney "Models/GLTF format" folder> <out dir, e.g. public/models>
// Output per item: <type>.glb in metres, origin at the bottom centre of the footprint, front facing +z,
// every moving part a direct child of the root with translation only (its origin is the hinge),
// standard PBR materials only (no unlit), plus catalog.json describing sizes, parts and motions.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { transformMesh, getBounds, prune, dedup } from '@gltf-transform/functions';
import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';

const [srcDir, outDir] = process.argv.slice(2);
if (!srcDir || !outDir) { console.error('usage: build-models.mjs <srcDir> <outDir>'); process.exit(1); }
const manifestPath = new URL('./asset-manifest.json', import.meta.url);
const M = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(outDir, { recursive: true });

const mat4 = (arr) => new THREE.Matrix4().fromArray(arr);
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

async function rawSize(file) {
  const doc = await io.read(path.join(srcDir, file + '.glb'));
  const b = getBounds(doc.getRoot().listScenes()[0]);
  return b.max.map((v, i) => v - b.min[i]);
}

function scaleFor(item, size, groups) {
  if (item.native) return [1, 1, 1];
  if (item.fit) return item.fit.map((t, i) => t / size[i]);
  if (item.uniformWidth) return Array(3).fill(item.uniformWidth / size[0]);
  if (item.uniformHeight) return Array(3).fill(item.uniformHeight / size[1]);
  if (item.scaleAs) return groups[item.scaleAs];
  throw new Error('no scale rule for ' + item.type);
}

// Classify how a part moves from its geometry relative to its hinge (the node origin).
function detectMotion(name, bb, partSize) {
  const n = name.toLowerCase();
  if (n.includes('drawer')) return { kind: 'slide', axis: 'z', distance: round(partSize[2] * 0.7, 3) };
  const ext = { px: bb.max[0], nx: -bb.min[0], py: bb.max[1], pz: bb.max[2], nz: -bb.min[2] };
  const horiz = Math.max(ext.px, ext.nx);
  if (n.includes('cover')) return { kind: 'hinge', axis: 'x', angleDeg: -95 };              // lid lifts up
  if (ext.py > horiz * 1.2 && partSize[1] < partSize[0] * 1.2 && !n.includes('door') ) return { kind: 'hinge', axis: 'x', angleDeg: 90 };
  if (ext.py > horiz * 1.3 && (n.includes('washer') || n.includes('stove') || n === 'door' && partSize[1] < 0.5)) return { kind: 'hinge', axis: 'x', angleDeg: 85 };
  // vertical-axis hinge: part extends +x from hinge -> open with negative angle so the free edge swings to +z
  return { kind: 'hinge', axis: 'y', angleDeg: ext.px >= ext.nx ? -100 : 100 };
}

function deepCloneMesh(doc, mesh) {
  const out = doc.createMesh(mesh.getName());
  for (const prim of mesh.listPrimitives()) {
    const p = prim.clone();
    for (const sem of p.listSemantics()) p.setAttribute(sem, p.getAttribute(sem).clone());
    if (p.getIndices()) p.setIndices(p.getIndices().clone());
    out.addPrimitive(p);
  }
  return out;
}

async function build(item, groups) {
  const doc = await io.read(path.join(srcDir, item.file + '.glb'));
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const before = getBounds(scene);
  const size0 = before.max.map((v, i) => v - before.min[i]);
  const S = scaleFor(item, size0, groups);
  const Sm = new THREE.Matrix4().makeScale(...S);

  const top = scene.listChildren();
  if (top.length !== 1) throw new Error(item.file + ': expected one root node');
  const oldRoot = top[0];
  const meshNodes = [];
  scene.traverse((n) => { if (n.getMesh()) meshNodes.push(n); });
  // Deep-clone every mesh so baking one node never moves another node that shares geometry (e.g. two pillows).
  for (const n of meshNodes) n.setMesh(deepCloneMesh(doc, n.getMesh()));

  const newRoot = doc.createNode(item.type);
  const parts = [];
  for (const n of meshNodes) {
    const W = mat4(n.getWorldMatrix());
    const isPart = n !== oldRoot;
    const pivot = new THREE.Vector3().setFromMatrixPosition(W);
    // vertices: S * (W * v - pivot) for parts, S * W * v for the body
    const toLocal = isPart ? new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).premultiply(new THREE.Matrix4()) : new THREE.Matrix4();
    const bake = new THREE.Matrix4().multiplyMatrices(Sm, new THREE.Matrix4().multiplyMatrices(toLocal, W));
    transformMesh(n.getMesh(), bake.toArray());
    const t = isPart ? pivot.clone().applyMatrix4(Sm) : new THREE.Vector3();
    const node = doc.createNode(n.getName()).setMesh(n.getMesh()).setTranslation([t.x, t.y, t.z]);
    newRoot.addChild(node);
    if (isPart) parts.push(node);
  }
  for (const c of scene.listChildren()) scene.removeChild(c);
  scene.addChild(newRoot);

  // recentre: footprint centre at x = z = 0, floor at y = 0 (ceiling items: top at y = 0 instead)
  const b = getBounds(scene);
  const off = [-(b.min[0] + b.max[0]) / 2, item.mount === 'ceiling' ? -b.max[1] : -b.min[1], -(b.min[2] + b.max[2]) / 2];
  for (const node of newRoot.listChildren()) {
    if (parts.includes(node)) {
      const tr = node.getTranslation();
      node.setTranslation([tr[0] + off[0], tr[1] + off[1], tr[2] + off[2]]);
    } else {
      transformMesh(node.getMesh(), new THREE.Matrix4().makeTranslation(...off).toArray());
    }
  }

  // materials: plain PBR, no unlit, colour overrides, glass translucent
  for (const m of root.listMaterials()) {
    m.setExtension('KHR_materials_unlit', null);
    const name = (m.getName() || '').toLowerCase();
    const metal = name.startsWith('metal');
    m.setMetallicFactor(metal ? M.defaults.metalMetalness : 0).setRoughnessFactor(metal ? M.defaults.metalRoughness : M.defaults.roughness);
    m.setDoubleSided(false);
    if (name.startsWith('glass')) m.setAlphaMode('BLEND').setBaseColorFactor([...m.getBaseColorFactor().slice(0, 3), M.defaults.glassOpacity]);
    const over = item.colors && item.colors[m.getName()];
    if (over) {
      const c = new THREE.Color(over); // stored linear in glTF
      m.setBaseColorFactor([c.r, c.g, c.b, m.getBaseColorFactor()[3]]);
    }
  }
  for (const ext of root.listExtensionsUsed()) if (ext.extensionName === 'KHR_materials_unlit') ext.dispose();
  await doc.transform(dedup(), prune());

  const fb = getBounds(scene);
  const size = fb.max.map((v, i) => round(v - fb.min[i]));
  const partInfo = parts.map((p) => {
    const pb = getBounds(p);
    const tr = p.getTranslation();
    const rel = { min: pb.min.map((v, i) => v - tr[i]), max: pb.max.map((v, i) => v - tr[i]) };
    const psize = pb.max.map((v, i) => v - pb.min[i]);
    return { name: p.getName(), pivot: tr.map((v) => round(v)), size: psize.map((v) => round(v)), motion: (item.motions && item.motions[p.getName()]) || detectMotion(p.getName(), rel, psize) };
  });
  const out = path.join(outDir, item.type + '.glb');
  await io.write(out, doc);
  return {
    type: item.type, label: item.label, category: item.category, file: item.type + '.glb', source: item.file,
    size, scale: S.map((v) => round(v, 4)), bytes: fs.statSync(out).size,
    parts: partInfo, mount: item.mount || 'floor', light: item.light || null, spin: !!item.spin, screen: !!item.screen,
    noCollide: !!item.noCollide, native: !!item.native,
  };
}

const groups = {};
for (const [g, def] of Object.entries(M.scaleGroups || {})) {
  const s = await rawSize(def.reference);
  groups[g] = def.fit.map((t, i) => t / s[i]);
}
const catalog = { version: 1, source: M.source, items: [] };
for (const item of M.items) {
  const entry = await build(item, groups);
  catalog.items.push(entry);
  console.log(entry.type.padEnd(16), entry.size.join(' x ').padEnd(22), (entry.bytes / 1024).toFixed(0).padStart(4) + ' KB', entry.parts.map((p) => `${p.name}:${p.motion.kind}/${p.motion.axis}/${p.motion.angleDeg ?? p.motion.distance}`).join(' '));
}
fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log(`\n${catalog.items.length} models, ${(catalog.items.reduce((a, b) => a + b.bytes, 0) / 1024).toFixed(0)} KB total -> ${outDir}`);
