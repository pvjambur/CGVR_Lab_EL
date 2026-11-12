import * as THREE from 'three';
import {
  wallFrame, wallPieces, pieceToBox, floorGeometry, ceilingGeometry, polygonCentroid, boxWithWorldUVs,
} from '../core/geometry.js';
import { buildDoorModel, setDoorOpen } from '../core/door-model.js';
import { getMaterials, wallMaterialArray } from './materials.js';
import { buildRoomLights } from './lights.js';

function planBounds(layout) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const w of layout.walls) for (const [x, y] of [w.a, w.b]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function buildWalls(layout, group, wallMeshes) {
  const H = layout.defaults.wallHeight;
  const mats = wallMaterialArray();
  for (const w of layout.walls) {
    const ops = layout.openings.filter(o => o.wall === w.id);
    for (const piece of wallPieces(w, ops, H)) {
      const b = pieceToBox(w, piece);
      const mesh = new THREE.Mesh(boxWithWorldUVs(...b.size, 1), mats);
      mesh.position.set(...b.center); mesh.rotation.y = b.rotY;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData = { kind: 'wall', wallId: w.id, piece: piece.kind };
      group.add(mesh); wallMeshes.push(mesh);
    }
  }
}

function buildFloorsCeilings(layout, group, ceilings) {
  const m = getMaterials();
  const H = layout.defaults.wallHeight;
  for (const r of layout.rooms) {
    const floor = new THREE.Mesh(floorGeometry(r.poly), m[r.floor]);
    floor.receiveShadow = true; floor.userData = { kind: 'floor', roomId: r.id };
    group.add(floor);
    const ceil = new THREE.Mesh(ceilingGeometry(r.poly, H), m.ceiling);
    ceil.castShadow = ceil.receiveShadow = true; ceil.userData = { kind: 'ceiling', roomId: r.id };
    group.add(ceil); ceilings.push(ceil);
  }
}

function buildWindow(layout, w, o, group) {
  const m = getMaterials();
  const f = wallFrame(w);
  const node = new THREE.Group();
  node.position.set(f.ax + f.ux * o.offset, o.sill + o.height / 2, f.az + f.uz * o.offset);
  node.rotation.y = f.rotY;
  const depth = w.t + 0.01;
  const fr = 0.05;
  const half = [[0, o.height / 2 - fr / 2], [0, -(o.height / 2 - fr / 2)], [o.width / 2 - fr / 2, 0], [-(o.width / 2 - fr / 2), 0]];
  const sizes = [[o.width, fr], [o.width, fr], [fr, o.height], [fr, o.height]];
  half.forEach(([x, y], i) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sizes[i][0], sizes[i][1], depth), m.frame);
    bar.position.set(x, y, 0); bar.castShadow = bar.receiveShadow = true;
    bar.userData.interactive = { kind: 'window', id: o.id };
    node.add(bar);
  });
  const paneW = o.width / 2 + 0.02, paneH = o.height - 0.1;
  [-1, 1].forEach((dir, i) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(paneW, paneH, 0.012), m.glass);
    pane.position.set(dir * (o.width / 4), 0, (i === 0 ? -0.0075 : 0.0075));
    pane.castShadow = false;
    pane.userData.interactive = { kind: 'window', id: o.id };
    node.add(pane);
  });
  node.userData = { kind: 'window', id: o.id, width: o.width };
  group.add(node);
  return { id: o.id, object: node, inner: node.children[node.children.length - 1], open: false, width: o.width };
}

function buildDoor(layout, w, o, templates, doors, doorFrames, group) {
  const room = layout.rooms.find(r => r.id === o.swingInto);
  const tpl = templates.get(o.label === 'Main door' ? 'door_main' : 'door_interior')
    || templates.get('door_interior');
  const d = buildDoorModel(tpl, w, o, polygonCentroid(room.poly));
  setDoorOpen(d, 0); // closed by default
  d.object.traverse(mesh => {
    if (mesh.isMesh) {
      mesh.castShadow = mesh.receiveShadow = true;
      if (mesh === d.leaf || d.leaf.getObjectById(mesh.id)) mesh.userData.interactive = { kind: 'door', id: o.id };
    }
  });
  d.leaf.traverse(mesh => { if (mesh.isMesh) mesh.userData.interactive = { kind: 'door', id: o.id }; });
  group.add(d.object);
  const frameMesh = []; d.object.traverse(mesh => { if (mesh.isMesh && !d.leaf.getObjectById(mesh.id)) frameMesh.push(mesh); });
  doorFrames.push(...frameMesh);
  doors.set(o.id, { id: o.id, object: d.object, leaf: d.leaf, openAngle: d.openAngle, open: false, label: o.label, placement: d.placement });
}

function buildSwitch(layout, lt, group, switches) {
  const w = layout.walls.find(x => x.id === lt.switch.wall);
  if (!w) return;
  const room = layout.rooms.find(r => r.id === lt.room);
  const cen = polygonCentroid(room.poly);
  const f = wallFrame(w);
  const px = f.ax + f.ux * lt.switch.offset, pz = f.az + f.uz * lt.switch.offset;
  const normals = [[-f.uz, f.ux], [f.uz, -f.ux]];
  const pick = normals.find(([nx, nz]) => (cen[0] - px) * nx + (cen[1] - pz) * nz > 0) || normals[0];
  const off = w.t / 2 + 0.008;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.015), getMaterials().switch);
  plate.position.set(px + pick[0] * off, 1.2, pz + pick[1] * off);
  plate.rotation.y = f.rotY;
  plate.userData.interactive = { kind: 'switch', id: lt.id };
  group.add(plate); switches.set(lt.id, plate);
}

function buildRoof(layout, group, roofMeshes) {
  const b = planBounds(layout);
  if (b.minX === Infinity) return;
  const H = layout.defaults.wallHeight;
  const ov = 0.4, rise = 1.6;
  const x0 = b.minX - ov, x1 = b.maxX + ov;
  const z0 = b.minY - ov, z1 = b.maxY + ov;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const peakY = H + rise;
  const W = x1 - x0, D = z1 - z0;
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb84a1a, roughness: 0.9 });

  function face(pts, idxs) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flat()), 3));
    geo.setIndex(idxs);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roofMat);
    m.castShadow = m.receiveShadow = true;
    m.userData.kind = 'roof';
    group.add(m); roofMeshes.push(m);
  }

  if (W >= D) {
    // Ridge along X axis
    const inset = D * 0.4;
    const rx0 = x0 + inset, rx1 = x1 - inset;
    face([[x1,H,z0],[x0,H,z0],[rx0,peakY,cz],[rx1,peakY,cz]], [0,1,2, 0,2,3]); // south
    face([[x0,H,z1],[x1,H,z1],[rx1,peakY,cz],[rx0,peakY,cz]], [0,1,2, 0,2,3]); // north
    face([[x0,H,z0],[x0,H,z1],[rx0,peakY,cz]], [0,1,2]);                        // west hip
    face([[x1,H,z1],[x1,H,z0],[rx1,peakY,cz]], [0,1,2]);                        // east hip
  } else {
    // Ridge along Z axis
    const inset = W * 0.4;
    const rz0 = z0 + inset, rz1 = z1 - inset;
    face([[x0,H,z0],[x0,H,z1],[cx,peakY,rz1],[cx,peakY,rz0]], [0,1,2, 0,2,3]); // west
    face([[x1,H,z1],[x1,H,z0],[cx,peakY,rz0],[cx,peakY,rz1]], [0,1,2, 0,2,3]); // east
    face([[x1,H,z0],[x0,H,z0],[cx,peakY,rz0]], [0,1,2]);                        // south hip
    face([[x0,H,z1],[x1,H,z1],[cx,peakY,rz1]], [0,1,2]);                        // north hip
  }
}

export function buildHouse(layout, materials, templates) {
  const group = new THREE.Group();
  const wallMeshes = [], doorFrames = [], ceilings = [], roofMeshes = [];
  const doors = new Map(), windows = new Map(), switches = new Map();

  buildWalls(layout, group, wallMeshes);
  buildFloorsCeilings(layout, group, ceilings);
  for (const o of layout.openings) {
    const w = layout.walls.find(x => x.id === o.wall);
    if (o.kind === 'window') windows.set(o.id, buildWindow(layout, w, o, group));
    else if (o.kind === 'door') buildDoor(layout, w, o, templates, doors, doorFrames, group);
  }
  for (const lt of layout.lights) if (lt.switch) buildSwitch(layout, lt, group, switches);
  const lights = buildRoomLights(layout, group, templates);
  buildRoof(layout, group, roofMeshes);

  return { group, doors, windows, switches, lights, wallMeshes, doorFrames, ceilings, roofMeshes, bounds: planBounds(layout) };
}

export function setRoofVisible(house, visible) {
  if (!house) return;
  for (const m of house.roofMeshes) m.visible = visible;
}

export function disposeHouse(result) {
  if (!result) return;
  for (const mesh of [...result.wallMeshes]) mesh.geometry?.dispose();
  for (const mesh of result.doorFrames) mesh.geometry?.dispose();
  for (const mesh of result.roofMeshes) { mesh.geometry?.dispose(); mesh.material?.dispose(); }
  result.group.traverse(o => {
    if (!o.isMesh) return;
    const k = o.userData.kind || o.userData.interactive?.kind;
    if (k === 'floor' || k === 'ceiling' || k === 'window' || k === 'switch' || k === 'door') o.geometry?.dispose();
  });
}

export { setDoorOpen };
