// Extra content for the AR model: a garden plate with street, trees and birds, and a
// person who walks in through the front door. Plain meshes and baked clips only, so
// Scene Viewer, Quick Look and WebXR can all play them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPerson, bakeWalkClip } from '../three/person.js';
import { birdGeometry, carGeometry } from '../three/site.js';
import { canopyGeometry } from '../three/decorations.js';
import { buildNav, findPath, standSpot, outsideSpot } from '../core/nav.js';
import { entrySpot } from '../core/climb.js';
import { specOf } from '../core/maker.js';
import { quadOf } from '../core/storeys.js';
import { boxOf, cutRects } from '../core/cut.js';
import { polygonCentroid } from '../core/geometry.js';
import { siteOf } from '../core/acoustics.js';
import { footprintRects, distanceToFootprint } from '../core/footprint.js';

const mat = (name, color, roughness = 0.95) => new THREE.MeshStandardMaterial({ name, color, roughness });
const YUP = new THREE.Vector3(0, 1, 0);

// Person walking from the garden through the main door to the roomiest open room and back.
export function addPerson(inner, layout, itemInfo) {
  const nav = buildNav(layout, itemInfo), from = outsideSpot(layout), living = layout.rooms.find(r => /living|hall/i.test(r.name)) || layout.rooms[0];
  const spot = living && standSpot(nav, living, from), path = spot && findPath(nav, from, spot);
  const main = layout.openings.find(o => o.kind === 'door' && /main|front/i.test(o.label || '')) || layout.openings.find(o => o.kind === 'door');
  const p = createPerson(); inner.add(p.object);
  p.object.traverse(o => { if (o.isMesh) o.material.name = 'person'; });
  if (!path) { p.object.position.set(from[0], 0, from[1]); return { clip: null, door: null }; }
  const clip = bakeWalkClip(p, path, { name: 'Walk' });
  p.object.position.set(path[0][0], 0, path[0][1]); p.object.rotation.y = Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]);
  return { clip, door: main?.id || null };
}

function circleTrack(o, cx, cz, r, y, phase, T, dir = 1) {
  const t = [], p = [], q = [], n = 24, quat = new THREE.Quaternion(); let last = null;
  for (let i = 0; i <= n; i++) {
    const a = phase + dir * (i / n) * Math.PI * 2; t.push((i / n) * T); p.push(cx + Math.cos(a) * r, y + Math.sin(a * 2) * 0.35, cz + Math.sin(a) * r);
    quat.setFromAxisAngle(YUP, -a + (dir > 0 ? 0 : Math.PI)); const k = quat.clone(); if (last && last.dot(k) < 0) k.set(-k.x, -k.y, -k.z, -k.w); last = k; q.push(k.x, k.y, k.z, k.w);
  }
  return [new THREE.VectorKeyframeTrack(o.uuid + '.position', t, p), new THREE.QuaternionKeyframeTrack(o.uuid + '.quaternion', t, q)];
}

// Square plate centred on the house, so the model stays centred when it is placed.
export function addGarden(inner, layout, bounds) {
  const g = new THREE.Group(), s = siteOf(layout), cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minY + bounds.maxY) / 2;
  const R = 6.6, hx = (bounds.maxX - bounds.minX) / 2 + R, hz = (bounds.maxY - bounds.minY) / 2 + R, tracks = [], T = 16;
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  // The lawn leaves an opening for the pool.
  const wet = layout.furniture.map(f => ({ f, s: specOf(f.type) })).filter(q => q.s?.kind === 'pool'), holes = wet.map(({ f, s }) => quadOf(f, [s.w - 0.9, 0, s.d - 0.9]));
  const lawn = cutRects([cx - hx, cx + hx], [cz - hz, cz + hz], () => true, holes).map(b => new THREE.BoxGeometry(b.x1 - b.x0, 0.3, b.y1 - b.y0).translate((b.x0 + b.x1) / 2, 0, (b.y0 + b.y1) / 2));
  add(lawn.length > 1 ? mergeGeometries(lawn) : lawn[0], mat('site-lawn', 0x7d9160), 0, -0.17, 0);
  const n = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[s.side], along = n[0] ? hz : hx, off = (n[0] ? hx : hz) - 1.9;
  if (s.road !== 'none') {
    const rx = cx + n[0] * off, rz = cz + n[1] * off, flat = (w, l, h) => new THREE.BoxGeometry(n[0] ? w : l, h, n[0] ? l : w);
    add(flat(3, along * 2, 0.04), mat('site-road', 0x45464a), rx, 0, rz);
    add(flat(0.35, along * 2, 0.12), mat('site-kerb', 0xb9b4a8), rx - n[0] * 1.68, 0.02, rz - n[1] * 1.68);
    const dash = []; for (let a = -along + 0.8; a < along - 0.6; a += 1.8) dash.push(flat(0.08, 0.9, 0.012).translate(n[0] ? 0 : a, 0.027, n[0] ? a : 0)); add(mergeGeometries(dash), mat('site-line', 0xe9e4d6), rx, 0, rz);
    const count = { quiet: 1, city: 2, highway: 3 }[s.road], tint = [0x9c2f28, 0xd9dadb, 0x2c4a6e], base = carGeometry(), time = { quiet: 8, city: 5.5, highway: 3.2 }[s.road];
    for (let i = 0; i < count; i++) {
      // Vertex colours are not read by every phone viewer, so body and dark parts are split.
      const c = base.attributes.color, body = [], dark = [];
      for (let k = 0; k < c.count; k += 3) (c.getX(k) > 0.5 ? body : dark).push(k, k + 1, k + 2);
      const car = new THREE.Group(); for (const [ix, m] of [[body, mat('site-car' + i, tint[i], 0.35)], [dark, mat('site-glass', 0x1c2126, 0.3)]]) { const o = new THREE.BufferGeometry(); for (const a of ['position', 'normal']) { const src = base.attributes[a], arr = new Float32Array(ix.length * 3); ix.forEach((v, j) => arr.set([src.getX(v), src.getY(v), src.getZ(v)], j * 3)); o.setAttribute(a, new THREE.BufferAttribute(arr, 3)); } car.add(new THREE.Mesh(o, m)); }
      car.scale.setScalar(0.72); const dir = i % 2 ? -1 : 1, lane = dir * 0.72; car.rotation.y = (n[0] ? -Math.PI / 2 : 0) + (dir < 0 ? Math.PI : 0); g.add(car);
      const P = a => [cx + n[0] * (off + lane) + (n[0] ? 0 : a), 0.03, cz + n[1] * (off + lane) + (n[0] ? a : 0)], end = along - 1.5, times = [], pos = [], reps = Math.round(T / time), step = T / reps, shift = i / count;
      // Each pass starts off the plate edge: drive across, then jump back with no visible slide.
      for (let k = 0; k < reps; k++) { const a = step * k; times.push(a + (k ? 0.001 : 0), a + step); pos.push(...P(-dir * end), ...P(dir * end)); }
      if (shift) { const w = step * shift; for (let k = 0; k < times.length; k++) times[k] += w; times.unshift(0); pos.unshift(...P(-dir * end)); while (times[times.length - 1] > T) { const a = times[times.length - 2], b = times[times.length - 1], f = (T - a) / (b - a); if (f <= 0) { times.pop(); pos.splice(-3); continue; } const j = pos.length - 6; for (let q = 0; q < 3; q++) pos[j + 3 + q] = pos[j + q] + (pos[j + 3 + q] - pos[j + q]) * f; times[times.length - 1] = T; } }
      car.position.set(...P(-dir * end)); tracks.push(new THREE.VectorKeyframeTrack(car.uuid + '.position', times, pos));
    }
  }
  // Trees in the garden, merged so the whole planting costs two draw calls.
  const rects = [...footprintRects(layout), ...wet.map(({ f, s }) => boxOf(quadOf(f, [s.w, 0, s.d])))], spots = [], want = { none: 3, some: 7, dense: 14 }[s.trees], main = outsideSpot(layout); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400 && spots.length < want; i++) {
    const x = cx + (rnd() * 2 - 1) * (hx - 1.1), z = cz + (rnd() * 2 - 1) * (hz - 1.1), road = (x - cx) * n[0] + (z - cz) * n[1];
    if (distanceToFootprint(rects, x, z) < 1.9 || (s.road !== 'none' && road > off - 2.7) || Math.hypot(x - main[0], (z - main[1]) * 0.5) < 1.7 || spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.9)) continue; spots.push([x, z, 0.75 + rnd() * 0.35]);
  }
  const place = (geo, [x, z, k]) => geo.clone().rotateY(x * 3).scale(k, k, k).translate(x, 0, z), leaf = canopyGeometry(5, 2), trunk = new THREE.CylinderGeometry(0.07, 0.13, 2.1, 7).translate(0, 1.05, 0);
  if (spots.length) { add(mergeGeometries(spots.map(p => place(leaf, p))), mat('site-leaf', 0x55713a), 0, 0, 0); add(mergeGeometries(spots.map(p => place(trunk, p))), mat('site-trunk', 0x5f4632), 0, 0, 0); }
  const bm = mat('site-bird', 0x2c2b2a), bg = birdGeometry(true).scale(1.5, 1.5, 1.5);
  for (let i = 0; i < 5; i++) { const b = add(bg, bm, 0, 0, 0); b.castShadow = false; const tr = circleTrack(b, cx, cz, Math.min(hx, hz) * (0.62 + (i % 3) * 0.07), 7 + (i % 2) * 0.6, i * 0.32, T); tracks.push(...tr); b.position.fromArray(tr[0].values); b.quaternion.fromArray(tr[1].values); }
  inner.add(g);
  return new THREE.AnimationClip('Street', T, tracks);
}

// Named viewpoints for "step inside", in plan coordinates at eye height.
export function viewpoints(layout, itemInfo) {
  const nav = buildNav(layout, itemInfo), from = entrySpot(layout) || outsideSpot(layout);
  return layout.rooms.map(r => ({ id: r.id, name: r.name, mid: polygonCentroid(r.poly), spot: standSpot(nav, r, from) })).filter(v => v.spot).map(v => ({ ...v, yaw: nav.openHeading(...v.spot) }));
}
