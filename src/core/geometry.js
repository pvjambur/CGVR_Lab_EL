// core-geometry.js
// Pure geometry helpers for PlanWalk. Verified against three@0.183.x with Node tests.
// Conventions: plan (x, y) in metres, y grows downward like an image.
// World mapping: world.x = plan.x, world.y = height, world.z = plan.y. North = -z by default.

import * as THREE from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { getPosition } from 'suncalc'; // suncalc 2.x: named ESM exports, DEGREES, azimuth clockwise from north

export const EPS_END = 0.002; // wall end caps stop 2 mm short of the neighbour's face (prevents z-fighting)

// Frame of a wall: unit direction d, length, and the Three.js rotation.y that aligns local +x with d.
export function wallFrame(wall) {
  const [ax, ay] = wall.a;
  const [bx, by] = wall.b;
  const dx = bx - ax;
  const dz = by - ay;
  const len = Math.hypot(dx, dz);
  return { ax, az: ay, ux: dx / len, uz: dz / len, len, rotY: -Math.atan2(dz, dx) };
}

// Split a wall into solid rectangles (wall-local u = distance along wall from a, v = height).
// Openings: { offset (centre, from a), width, height, sill }. Doors and plain openings use sill 0.
export function wallPieces(wall, openings, wallHeight) {
  const { len } = wallFrame(wall);
  const ext = wall.t / 2 - EPS_END;
  const ops = openings
    .map(o => ({ u0: o.offset - o.width / 2, u1: o.offset + o.width / 2, y0: o.sill || 0, y1: (o.sill || 0) + o.height }))
    .sort((p, q) => p.u0 - q.u0);
  const pieces = [];
  let cursor = -ext;
  for (const o of ops) {
    if (o.u0 > cursor + 1e-6) pieces.push({ u0: cursor, u1: o.u0, y0: 0, y1: wallHeight, kind: 'solid' });
    if (o.y0 > 1e-6) pieces.push({ u0: o.u0, u1: o.u1, y0: 0, y1: o.y0, kind: 'sill' });
    if (o.y1 < wallHeight - 1e-6) pieces.push({ u0: o.u0, u1: o.u1, y0: o.y1, y1: wallHeight, kind: 'lintel' });
    cursor = o.u1;
  }
  if (len + ext > cursor + 1e-6) pieces.push({ u0: cursor, u1: len + ext, y0: 0, y1: wallHeight, kind: 'solid' });
  return pieces;
}

// Convert a wall-local piece to a world box description.
export function pieceToBox(wall, piece) {
  const f = wallFrame(wall);
  const uc = (piece.u0 + piece.u1) / 2;
  return {
    center: [f.ax + f.ux * uc, (piece.y0 + piece.y1) / 2, f.az + f.uz * uc],
    size: [piece.u1 - piece.u0, piece.y1 - piece.y0, wall.t],
    rotY: f.rotY,
  };
}

// BoxGeometry whose UVs are in world metres / repeatM, so one texture repeat = repeatM metres on every face.
export function boxWithWorldUVs(w, h, d, repeatM = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z ; 4 vertices per face (no segments).
  const faceSize = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceSize[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * su) / repeatM, (uv.getY(k) * sv) / repeatM);
    }
  }
  uv.needsUpdate = true;
  return g;
}

// Floor polygon (plan coords) -> horizontal geometry at y = 0, normal +y, UVs in metres.
export function floorGeometry(poly) {
  const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  return g;
}

// Ceiling polygon at height h, normal -y (visible from inside the room).
export function ceilingGeometry(poly, h) {
  const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(Math.PI / 2);
  g.translate(0, h, 0);
  return g;
}

export function polygonCentroid(poly) {
  let x = 0, y = 0;
  for (const [px, py] of poly) { x += px; y += py; }
  return [x / poly.length, y / poly.length];
}

// Door hinge data. Returns pivot (plan coords), wall rotY, leaf direction sign along the wall,
// and openSign (+1 or -1) such that pivot.rotation.y = rotY + openSign * angle swings the leaf into the target room.
export function doorHinge(wall, opening, roomCentroid) {
  const f = wallFrame(wall);
  const hingeU = opening.hinge === 'end' ? opening.offset + opening.width / 2 : opening.offset - opening.width / 2;
  const leafDir = opening.hinge === 'end' ? -1 : 1; // leaf extends along local -x for 'end' hinges
  const pivot = [f.ax + f.ux * hingeU, f.az + f.uz * hingeU];
  // Leaf direction in world xz when closed:
  const lx = f.ux * leafDir, lz = f.uz * leafDir;
  // Rotating a world vector (x, z) about +Y by +90deg gives (z, -x).
  const rx = lz, rz = -lx;
  const toRoomX = roomCentroid[0] - pivot[0], toRoomZ = roomCentroid[1] - pivot[1];
  const openSign = rx * toRoomX + rz * toRoomZ > 0 ? 1 : -1;
  return { pivot, rotY: f.rotY, leafDir, openSign };
}

// Sun direction (unit vector pointing from the scene toward the sun) in world space.
// suncalc 2.x getPosition returns DEGREES: azimuth clockwise from north (east = 90), altitude above horizon.
// World: east = +x, north = -z when northDeg = 0. northDeg rotates the plan's north arrow clockwise from -z.
export function sunDirection(date, lat, lon, northDeg = 0) {
  const { altitude, azimuth } = getPosition(date, lat, lon);
  const alt = THREE.MathUtils.degToRad(altitude);
  const az = THREE.MathUtils.degToRad(azimuth);
  const c = Math.cos(alt);
  const v = new THREE.Vector3(Math.sin(az) * c, Math.sin(alt), -Math.cos(az) * c);
  v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(northDeg));
  return { dir: v.normalize(), altitudeDeg: altitude, azimuthDeg: azimuth };
}

// Local wall-clock time at a fixed UTC offset (e.g. IST = 330 minutes) -> Date.
export function localTimeToDate(y, m, d, hh, mm, utcOffsetMin) {
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - utcOffsetMin * 60000);
}

// OBB for an axis-aligned local box of size [w,h,d] whose bottom-centre is the object origin.
// NOTE: three's OBB.applyMatrix4 adds the translation to the centre WITHOUT rotating it, so a box whose
// centre is offset from the origin (here by h/2 in y) must have its centre transformed separately.
export function obbFromObject(object3d, size) {
  const [w, h, d] = size;
  object3d.updateMatrixWorld(true);
  return obbFromLocalBox(new THREE.Vector3(0, h / 2, 0), new THREE.Vector3(w / 2, h / 2, d / 2), object3d.matrixWorld);
}

// OBB for any mesh from its geometry bounding box (walls, door leaves). Call geometry.computeBoundingBox() first.
export function obbFromMesh(mesh) {
  mesh.updateMatrixWorld(true);
  const bb = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
  return obbFromLocalBox(bb.getCenter(new THREE.Vector3()), bb.getSize(new THREE.Vector3()).multiplyScalar(0.5), mesh.matrixWorld);
}

export function obbFromLocalBox(localCenter, halfSize, matrixWorld) {
  const obb = new OBB(new THREE.Vector3(), halfSize.clone());
  obb.applyMatrix4(matrixWorld);                      // rotation, scale and translation of the origin
  obb.center.copy(localCenter).applyMatrix4(matrixWorld); // correct centre
  return obb;
}

export function obbFromBoxDesc(desc) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...desc.center),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), desc.rotY),
    new THREE.Vector3(1, 1, 1)
  );
  const [w, h, d] = desc.size;
  return obbFromLocalBox(new THREE.Vector3(), new THREE.Vector3(w / 2, h / 2, d / 2), m);
}

export function obbCorners(obb) {
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    out.push(new THREE.Vector3(sx * obb.halfSize.x, sy * obb.halfSize.y, sz * obb.halfSize.z).applyMatrix3(obb.rotation).add(obb.center));
  }
  return out;
}

// After any rotation: keep the piece's visual centre at (cx, cz) in world xz and rest its lowest corner on the floor.
// Pass cx/cz = undefined to keep the current centre. Mutates object3d.position.
export function settlePiece(object3d, size, cx, cz) {
  let obb = obbFromObject(object3d, size);
  const tx = cx === undefined ? obb.center.x : cx;
  const tz = cz === undefined ? obb.center.z : cz;
  object3d.position.x += tx - obb.center.x;
  object3d.position.z += tz - obb.center.z;
  obb = obbFromObject(object3d, size);
  const minY = Math.min(...obbCorners(obb).map(c => c.y));
  object3d.position.y -= minY;
  object3d.updateMatrixWorld(true);
  return object3d.position;
}
