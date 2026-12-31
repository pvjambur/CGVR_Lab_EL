// Wall meshes: one mesh per wall, with each side finished by the room it faces.
// Quads are grouped by material, so a wall costs a few draw calls instead of six per
// piece, and texture coordinates run in metres along the wall, so brick courses and
// panels continue across doors and windows without seams.
import * as THREE from 'three';
import { wallFrame, wallPieces } from '../core/geometry.js';
import { faceFinish, faceSpans } from '../core/finishes.js';
import { finishMaterial, getMaterials } from './materials.js';

function builder() {
  const groups = new Map(); // material -> { pos, nor, uv }
  return {
    quad(mat, p, n, uv) {
      if (!groups.has(mat)) groups.set(mat, { pos: [], nor: [], uv: [] });
      const g = groups.get(mat);
      for (const i of [0, 1, 2, 0, 2, 3]) { g.pos.push(...p[i]); g.nor.push(...n); g.uv.push(...uv[i]); }
    },
    build() {
      const geo = new THREE.BufferGeometry(), mats = [], pos = [], nor = [], uv = [];
      let start = 0;
      for (const [mat, g] of groups) {
        const count = g.pos.length / 3;
        geo.addGroup(start, count, mats.length); mats.push(mat); start += count;
        pos.push(...g.pos); nor.push(...g.nor); uv.push(...g.uv);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return { geo, mats };
    },
  };
}

export function buildWallMesh(layout, w) {
  const H = layout.defaults.wallHeight, f = wallFrame(w), h = w.t / 2, top = getMaterials().wallTop;
  const b = builder();
  // Start the texture at the wall's position on its own line, so walls in one line match up.
  const base = f.ax * f.ux + f.az * f.uz;
  const sides = [1, -1].map(side => ({ side, spans: faceSpans(layout, w, side) }));
  const matOf = room => { const s = faceFinish(layout, w, room); return finishMaterial(s.texture, s.color); };
  const inner = sides.flatMap(s => s.spans).find(s => s.room)?.room || null;
  const reveal = matOf(inner);

  for (const p of wallPieces(w, layout.openings.filter(o => o.wall === w.id), H)) {
    const { u0, u1, y0, y1 } = p;
    for (const { side, spans } of sides) {
      spans.forEach((s, i) => {
        // End caps reach past the wall ends into the corner; the outer spans cover them.
        const a = Math.max(u0, i === 0 ? -1e3 : s.u0), c = Math.min(u1, i === spans.length - 1 ? 1e3 : s.u1);
        if (c - a < 1e-4) return;
        const z = h * side;
        // Local +z is the wall's left normal (-uz, ux). Mirror u on the back so text and bricks read forward.
        const P = side > 0 ? [[a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z]] : [[c, y0, z], [a, y0, z], [a, y1, z], [c, y1, z]];
        b.quad(matOf(s.room), P, [0, 0, side], P.map(q => [(q[0] + base) * side, q[1]]));
      });
    }
    b.quad(reveal, [[u1, y0, h], [u1, y0, -h], [u1, y1, -h], [u1, y1, h]], [1, 0, 0], [[0, y0], [w.t, y0], [w.t, y1], [0, y1]]);
    b.quad(reveal, [[u0, y0, -h], [u0, y0, h], [u0, y1, h], [u0, y1, -h]], [-1, 0, 0], [[0, y0], [w.t, y0], [w.t, y1], [0, y1]]);
    const topMat = y1 > H - 1e-6 ? top : reveal;
    b.quad(topMat, [[u0, y1, h], [u1, y1, h], [u1, y1, -h], [u0, y1, -h]], [0, 1, 0], [[u0, 0], [u1, 0], [u1, w.t], [u0, w.t]]);
    if (y0 > 1e-6) b.quad(reveal, [[u0, y0, -h], [u1, y0, -h], [u1, y0, h], [u0, y0, h]], [0, -1, 0], [[u0, 0], [u1, 0], [u1, w.t], [u0, w.t]]);
  }
  const { geo, mats } = b.build();
  const mesh = new THREE.Mesh(geo, mats);
  mesh.position.set(f.ax, 0, f.az); mesh.rotation.y = f.rotY;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData = { kind: 'wall', wallId: w.id };
  return mesh;
}
