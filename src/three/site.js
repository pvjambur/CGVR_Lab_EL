// The street and its life: road, kerb, moving cars and a small flock of birds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getMaterials } from './materials.js';
import { siteOf } from '../core/acoustics.js';

export const ROAD_W = 6;
const CARS = { none: 0, quiet: 1, city: 4, highway: 7 }, SPEED = { quiet: 6, city: 9, highway: 20 };

// Road frame in plan terms: centre line position, direction and outward normal.
export function roadFrame(layout, bounds) {
  const s = siteOf(layout);
  if (s.road === 'none') return null;
  const n = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[s.side];
  const half = n[0] ? (bounds.maxX - bounds.minX) / 2 : (bounds.maxY - bounds.minY) / 2;
  const cx = (bounds.minX + bounds.maxX) / 2, cy = (bounds.minY + bounds.maxY) / 2, d = half + s.distance;
  return { x: cx + n[0] * d, z: cy + n[1] * d, n, t: [-n[1], n[0]], road: s.road };
}

export function carGeometry() {
  const paint = (g, r, gr, b) => { const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = gr; c[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g.index ? g.toNonIndexed() : g; };
  const box = (w, h, d, x, y, z, ...c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
  const cabin = new THREE.CylinderGeometry(1.0, 1.42, 0.52, 4, 1).rotateY(Math.PI / 4).scale(1.02, 1, 0.56).translate(-0.15, 1.12, 0);
  const wheels = [[1.3, 0.78], [1.3, -0.78], [-1.3, 0.78], [-1.3, -0.78]].map(([x, z]) => paint(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16).rotateX(Math.PI / 2).translate(x, 0.32, z), 0.05, 0.05, 0.05));
  return mergeGeometries([box(4.1, 0.52, 1.7, 0, 0.6, 0, 1, 1, 1), paint(cabin, 0.12, 0.15, 0.18), ...wheels,
    box(0.06, 0.12, 1.3, 2.05, 0.66, 0, 1.6, 1.5, 1.2), box(0.06, 0.12, 1.3, -2.05, 0.66, 0, 1.2, 0.08, 0.05)]);
}

export function birdGeometry(up) {
  // Slim body, swept wings and a tail, drawn from both sides because materials are single sided.
  const y = up ? 0.07 : -0.06, tris = [], both = (a, b, c) => tris.push(...a, ...b, ...c, ...a, ...c, ...b);
  for (const s of [1, -1]) {
    both([0.02 * s, 0.01, 0.05], [0.02 * s, 0.01, -0.025], [0.12 * s, y, 0.015]);
    both([0.12 * s, y, 0.015], [0.02 * s, 0.01, 0.05], [0.13 * s, y, 0.045]);
    both([0.12 * s, y, 0.015], [0.13 * s, y, 0.045], [0.25 * s, y * 0.75, -0.045]);
    both([0.022 * s, 0, 0.03], [0, 0.022, -0.09], [0, 0.01, 0.14]); both([0.022 * s, 0, 0.03], [0, -0.022, -0.02], [0, 0.01, 0.14]);
    both([0, 0.012, -0.07], [0.035 * s, 0.012, -0.17], [0, 0.012, -0.15]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); g.computeVertexNormals(); return g;
}

export function buildSite(layout, bounds) {
  const g = new THREE.Group(); g.userData.kind = 'site';
  const f = roadFrame(layout, bounds), ticks = [];
  if (f) {
    const L = 260, yaw = Math.atan2(-f.t[1], f.t[0]);
    const strip = (w, off, y, m, h = 0.02) => {
      const geo = new THREE.BoxGeometry(L, h, w), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L, uv.getY(i) * w);
      const o = new THREE.Mesh(geo, m); o.position.set(f.x + f.n[0] * off, y, f.z + f.n[1] * off); o.rotation.y = yaw; o.receiveShadow = true; g.add(o); return o;
    };
    strip(ROAD_W, 0, 0, getMaterials().asphalt);
    const kerb = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.95 });
    for (const s of [1, -1]) strip(1.4, s * (ROAD_W / 2 + 0.7), 0.03, kerb, 0.12);
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.01, 0.12), new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.8 }), 40);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    for (let i = 0; i < 40; i++) { const a = (i - 20) * 5; m.compose(new THREE.Vector3(f.x + f.t[0] * a, 0.017, f.z + f.t[1] * a), q, new THREE.Vector3(1, 1, 1)); dash.setMatrixAt(i, m); }
    dash.frustumCulled = false; g.add(dash);

    const n = CARS[f.road];
    if (n) {
      const cars = new THREE.InstancedMesh(carGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 }), n);
      const tint = [0xd9dadb, 0x9c2f28, 0x2c4a6e, 0x2f3236, 0xc7b17c, 0x55685a, 0xeeeeea], state = [];
      for (let i = 0; i < n; i++) { cars.setColorAt(i, new THREE.Color(tint[i % tint.length])); state.push({ a: -80 + (160 / n) * i + (i * 37) % 13, dir: i % 2 ? 1 : -1, v: SPEED[f.road] * (0.85 + ((i * 31) % 10) / 30) }); }
      cars.frustumCulled = false; cars.castShadow = true; g.add(cars);
      const qa = q.clone(), qb = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      g.userData.cars = state;
      ticks.push(dt => {
        state.forEach((c, i) => {
          c.a += c.dir * c.v * dt; if (c.a > 90) c.a = -90; if (c.a < -90) c.a = 90;
          const lane = c.dir * 1.5;
          p.set(f.x + f.t[0] * c.a + f.n[0] * lane, 0.02, f.z + f.t[1] * c.a + f.n[1] * lane); c.x = p.x; c.z = p.z;
          m.compose(p, c.dir > 0 ? qa : qb, one); cars.setMatrixAt(i, m);
        });
        cars.instanceMatrix.needsUpdate = true;
      });
    }
  }
  const NB = 9, bm = new THREE.MeshStandardMaterial({ color: 0x2c2b2a, roughness: 1 });
  const wings = [birdGeometry(true), birdGeometry(false)].map(geo => { const o = new THREE.InstancedMesh(geo, bm, NB); o.frustumCulled = false; g.add(o); return o; });
  const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minY + bounds.maxY) / 2, mm = new THREE.Matrix4(), pos = new THREE.Vector3(), qq = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  let t = 0;
  const flock = dt => {
    t += dt;
    for (let i = 0; i < NB; i++) {
      const r = 15 + (i % 3) * 2.4, a = t * 0.2 + i * 0.13, y = 9.5 + Math.sin(t * 0.5 + i) * 0.7 + (i % 4) * 0.5;
      pos.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r * 0.8);
      qq.setFromEuler(e.set(0, -a, 0.25));
      const flap = Math.sin(t * 9 + i * 1.7) > 0 ? 0 : 1;
      wings.forEach((w, k) => { sc.setScalar(k === flap ? 1 : 0.0001); w.setMatrixAt(i, mm.compose(pos, qq, sc)); });
    }
    wings.forEach(w => { w.instanceMatrix.needsUpdate = true; });
  };
  ticks.push(flock);
  g.userData.tick = dt => { for (const fn of ticks) fn(dt); };
  g.userData.tick(0);
  return g;
}
