// A walking person built from simple solids (1.72 m tall): used by the auto walker view,
// the landing page and AR. Limbs are pivot groups, so the walk is a few sine curves and
// the same motion can be baked into an animation clip for the phone.
import * as THREE from 'three';

const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

export function createPerson({ shirt = 0x3f6b8f, trousers = 0x2e3440 } = {}) {
  const M = { skin: mat(0xb98262, 0.7), shirt: mat(shirt), trousers: mat(trousers), shoe: mat(0x1d1c1b, 0.6), hair: mat(0x231a15, 0.9) };
  const g = new THREE.Group(); g.name = 'person'; g.userData.kind = 'person';
  const add = (parent, geo, m, x, y, z, name) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; if (name) o.name = name; parent.add(o); return o; };
  const pivot = (parent, name, x, y, z) => { const p = new THREE.Group(); p.name = name; p.position.set(x, y, z); parent.add(p); return p; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);

  const body = pivot(g, 'body', 0, 0.9, 0);
  const torso = add(body, cap(0.15, 0.3), M.shirt, 0, 0.33, 0); torso.scale.set(1.18, 1, 0.78);
  const hips = add(body, cap(0.135, 0.06), M.trousers, 0, 0.03, 0); hips.scale.set(1.15, 1, 0.85);
  add(body, new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12), M.skin, 0, 0.6, 0);
  const head = pivot(body, 'head', 0, 0.71, 0);
  const skull = add(head, new THREE.SphereGeometry(0.105, 20, 16), M.skin, 0, 0, 0); skull.scale.set(0.88, 1.12, 0.98);
  const hair = add(head, new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), M.hair, 0, 0.022, -0.012); hair.scale.set(0.92, 1.1, 1.02);

  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const hip = pivot(body, 'hip' + (s > 0 ? 'L' : 'R'), 0.085 * s, 0, 0);
    add(hip, cap(0.072, 0.3), M.trousers, 0, -0.21, 0);
    const knee = pivot(hip, 'knee' + (s > 0 ? 'L' : 'R'), 0, -0.43, 0);
    add(knee, cap(0.055, 0.3), M.trousers, 0, -0.19, 0);
    const shoe = add(knee, cap(0.045, 0.14), M.shoe, 0, -0.425, 0.045); shoe.rotation.x = Math.PI / 2;
    legs.push({ hip, knee, s });
    const sh = pivot(body, 'shoulder' + (s > 0 ? 'L' : 'R'), 0.205 * s, 0.5, 0); sh.rotation.z = 0.07 * s;
    add(sh, cap(0.048, 0.2), M.shirt, 0, -0.13, 0);
    const el = pivot(sh, 'elbow' + (s > 0 ? 'L' : 'R'), 0, -0.28, 0);
    add(el, cap(0.038, 0.2), M.skin, 0, -0.12, 0);
    add(el, new THREE.SphereGeometry(0.044, 10, 8), M.skin, 0, -0.265, 0);
    arms.push({ sh, el, s });
  }
  return { object: g, body, legs, arms, head, phase: 0 };
}

// phase in radians (one stride = 2 pi), amount 0 (standing) .. 1 (walking).
export function posePerson(p, phase, amount = 1) {
  for (const { hip, knee, s } of p.legs) {
    const a = phase + (s > 0 ? 0 : Math.PI);
    hip.rotation.x = -Math.sin(a) * 0.5 * amount;
    knee.rotation.x = (0.12 + Math.max(0, Math.cos(a)) * 0.85) * amount;
  }
  for (const { sh, el, s } of p.arms) {
    const a = phase + (s > 0 ? Math.PI : 0);
    sh.rotation.x = -Math.sin(a) * 0.42 * amount;
    el.rotation.x = -(0.18 + 0.22 * amount);
  }
  p.body.position.y = 0.9 + (Math.abs(Math.cos(phase)) * 0.028 - 0.022) * amount;
  p.body.rotation.y = Math.sin(phase) * 0.06 * amount;
  p.head.rotation.y = -p.body.rotation.y;
}

export const STRIDE_M = 1.36; // metres covered by one full stride at the pose above

// Move along a polyline of [x, z] points. Returns { x, z, yaw, done } at distance d.
export function alongPath(path, d) {
  let left = d;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az);
    if (left <= len || i + 2 === path.length) {
      const t = len ? Math.min(1, left / len) : 1;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(bx - ax, bz - az), done: left >= len && i + 2 === path.length };
    }
    left -= len;
  }
  return { x: path[0][0], z: path[0][1], yaw: 0, done: true };
}
export const pathLength = path => path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

// Bake the walk along a path into one looping clip: out, a pause, and back.
export function bakeWalkClip(p, path, { speed = 1.1, fps = 12, name = 'Walk' } = {}) {
  const there = pathLength(path), back = [...path].reverse(), T = there / speed, pause = 1.2, total = 2 * (T + pause);
  const times = [], track = new Map(), n = Math.ceil(total * fps);
  const nodes = [p.object, p.body, ...p.legs.flatMap(l => [l.hip, l.knee]), ...p.arms.flatMap(a => [a.sh, a.el])];
  for (const o of nodes) track.set(o, { q: [], pos: o === p.object || o === p.body ? [] : null });
  let yaw = null; const last = new Map();
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * total, out = t < T + pause, tt = out ? t : t - T - pause, d = Math.min(there, tt * speed), a = alongPath(out ? path : back, d);
    const moving = tt < T ? Math.min(1, tt * 4, (T - tt) * 4 + 0.05) : 0;
    let dy = a.yaw - (yaw ?? a.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw = yaw === null ? a.yaw : yaw + dy * Math.min(1, 7 / fps);
    p.object.position.set(a.x, 0, a.z); p.object.rotation.y = yaw;
    posePerson(p, (d / STRIDE_M) * Math.PI * 2, moving);
    times.push(t);
    for (const [o, k] of track) {
      const q = o.quaternion.clone(), pq = last.get(o);
      if (pq && pq.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); // take the short way round between keys
      last.set(o, q); k.q.push(q.x, q.y, q.z, q.w); k.pos?.push(...o.position.toArray());
    }
  }
  const tracks = [];
  for (const [o, k] of track) {
    tracks.push(new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', times, k.q));
    if (k.pos) tracks.push(new THREE.VectorKeyframeTrack(o.uuid + '.position', times, k.pos));
  }
  return new THREE.AnimationClip(name, total, tracks);
}
