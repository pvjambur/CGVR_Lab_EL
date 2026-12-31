// Turns the scroll position into one pose of the scene. Everything is a pure function of
// (chapter, fraction), so scrolling back simply plays the same thing in reverse.
import * as THREE from 'three';
import { ease } from './stage.js';
import { buildNav, findPath, standSpot, outsideSpot, doorsOnPath } from '../core/nav.js';

export const CH = ['hero', 'plan', 'walls', 'fit', 'roof', 'light', 'inside', 'finish', 'ask', 'street', 'ar'];
const D = Math.PI / 180, lerp = (a, b, f) => a + (b - a) * f;
// t (chapter + fraction), azimuth, height angle, distance, target dx, dy, dz
const CAM = [
  [0, 32, 17, 25, 0, 1.4, 0], [0.45, 52, 20, 24, 0, 1.4, 0], [1, 14, 60, 23, 0, 0, 0.2], [1.75, 2, 74, 22, 0, 0, 0.2], [2.2, 24, 46, 22, 0, 0.6, 0], [2.95, 58, 30, 21, 0, 1.2, 0],
  [3.5, 38, 42, 22, 0, 0.8, 0], [3.95, 18, 46, 21, 0, 0.8, 0], [4.5, 30, 25, 23, 0, 1.9, 0], [5, 40, 19, 25, 0, 1.6, 0], [5.95, -26, 14, 27, 0, 1.6, 0],
  [7.3, 34, 17, 21, 0, 1.5, 0], [7.75, 92, 19, 21, 0, 1.5, 0], [8, 30, 46, 19, 0, 0.8, 0], [8.4, 26, 22, 23, 0, 1.4, 0], [8.95, 48, 34, 22, 0, 1.1, 0],
  [9.3, 20, 40, 26, 0, 0.6, 1.2], [9.95, 6, 52, 27, 0, 0.6, 1.2], [10.35, 24, 38, 56, 0, 0, 0], [11, 62, 34, 53, 0, 0, 0],
];
const HOURS = [[0, 16.75], [1, 16.6], [1.5, 10], [5, 10], [5.05, 6.4], [5.95, 20.6], [6.45, 20.6], [6.75, 33], [7, 33.5], [8, 34], [9, 33.5], [10, 34], [11, 34.5]];
const LAMPS = [[0, 1], [0.8, 0.4], [1.2, 0], [5.72, 0], [5.8, 1], [6.55, 1], [6.7, 0], [11, 0]];
const VOIDS = [[0, 1], [5.95, 1], [6.3, 0.1], [6.95, 0.1], [7.25, 1], [11, 1]];
const track = (keys, t, smooth) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], f = smooth ? ease(a[0], b[0], t) : THREE.MathUtils.clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((v, j) => lerp(v, b[j + 1], f)); };

// Smooth walking line from the garden to the living room and on to the main bedroom.
function walkLine(S) {
  const l = S.layout, nav = buildNav(l, S.itemInfo), from = outsideSpot(l), big = [...l.rooms].find(r => /living|hall/i.test(r.name)) || l.rooms[0], bed = l.rooms.find(r => /master/i.test(r.name)) || l.rooms.find(r => r !== big) || big;
  const a = standSpot(nav, big, from), b = standSpot(nav, bed, a || from), p1 = a && findPath(nav, from, a), p2 = a && b && findPath(nav, a, b); if (!p1) return null;
  const raw = [...p1, ...(p2 || []).slice(1)], pts = []; for (let i = 1; i < raw.length; i++) { const [x0, y0] = raw[i - 1], [x1, y1] = raw[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.08)); for (let j = 0; j < n; j++) pts.push([lerp(x0, x1, j / n), lerp(y0, y1, j / n)]); } pts.push(raw[raw.length - 1]);
  const soft = (r) => pts.map((_, i) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(pts.length - 1, i + r); j++) { x += pts[j][0]; y += pts[j][1]; n++; } return [x / n, y / n]; });
  const line = soft(4), look = soft(9), doors = new Map(doorsOnPath(l, raw).map(d => { const w = S.house.doors.get(d.id).object.position; let best = 0, v = 99; line.forEach((p, i) => { const q = Math.hypot(p[0] - w.x, p[1] - w.z); if (q < v) { v = q; best = i; } }); return [d.id, best / line.length]; }));
  return { line, look, doors, end: b && p2 ? nav.openHeading(...b) : 0 };
}

export function createTimeline(S) {
  let walk = walkLine(S); const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), p2 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const at = (list, f) => { const x = THREE.MathUtils.clamp(f, 0, 1) * (list.length - 1), i = Math.floor(x), q = list[i], r = list[Math.min(i + 1, list.length - 1)]; return [lerp(q[0], r[0], x - i), lerp(q[1], r[1], x - i)]; };
  const out = { hour: 10, inside: 0, sun: null };

  function camera(t, spin, view) {
    const [az, el, dist, dx, dy, dz] = track(CAM, t, true), a = (az + spin) * D, r = dist * view.zoom;
    tgt.set(S.C.x + dx, dy, S.C.z + dz); pos.set(tgt.x + Math.sin(a) * Math.cos(el * D) * r, tgt.y + Math.sin(el * D) * r, tgt.z + Math.cos(a) * Math.cos(el * D) * r);
    let inside = 0, fov = view.fov;
    if (walk && t > 5.95 && t < 7.3) {
      const w = ease(6.08, 6.95, t) * 0.55 + THREE.MathUtils.clamp((t - 6.08) / 0.87, 0, 1) * 0.45, [x, z] = at(walk.line, w), [lx, lz] = at(walk.look, Math.min(1, w + 0.09));
      p2.set(x, 1.55, z); let hx = lx - x, hz = lz - z; const n = Math.hypot(hx, hz) || 1; hx /= n; hz /= n;
      const e2 = ease(0.86, 1, w); hx = lerp(hx, -Math.sin(walk.end), e2); hz = lerp(hz, -Math.cos(walk.end), e2); t2.set(x + hx * 3, 1.42, z + hz * 3);
      inside = ease(5.95, 6.12, t) * (1 - ease(6.99, 7.28, t));
      pos.lerp(p2, inside); tgt.lerp(t2, inside); fov = lerp(fov, view.portrait ? 74 : 60, inside);
      if (inside < 1 && t > 6.9) pos.y += Math.sin(inside * Math.PI) * 5; // leave straight up, through the lifted roof
    }
    const c = S.camera; c.position.copy(pos); c.up.set(0, 1, 0); c.lookAt(tgt); c.fov = fov; const s = 1 - inside * 0.75;
    c.setViewOffset(view.w, view.h, -view.shift * view.w * s, view.lift * view.h * s, view.w, view.h); out.inside = inside;
  }

  function apply(t, clock, view, still) {
    const h = (a, b) => ease(a, b, t), undo = 1 - h(0.42, 0.98);
    const lift = Math.max(h(6.93, 7.02) * (1 - h(7.2, 7.4)), h(7.78, 7.98) * (1 - h(8.12, 8.35)), h(8.72, 8.9)), roof = t < 1 ? 1 - h(0.38, 0.72) : h(4.02, 4.7) * (1 - lift);
    S.setBuild({ draw: t < 1 ? 0 : h(1, 1.7), walls: t < 1 ? 1 - h(0.66, 0.95) : h(2.02, 2.92), fit: t < 1 ? 1 - h(0.56, 0.76) : h(3, 3.42), furn: t < 1 ? 1 - h(0.44, 0.72) : h(3.34, 3.98), roof: Math.min(roof, t < 1 ? undo + 0.02 : 1) });
    out.hour = track(HOURS, t)[0]; out.sun = S.setTime(out.hour, track(LAMPS, t)[0], track(VOIDS, t, true)[0]);
    S.setGarden(h(5.02, 5.5)); S.setPerson(t > 10.2);
    const w = ease(6.08, 6.95, t) * 0.55 + THREE.MathUtils.clamp((t - 6.08) / 0.87, 0, 1) * 0.45, all = h(3.6, 3.95) * (1 - h(4.05, 4.3)) + h(8.55, 8.72);
    S.setDoors(id => Math.max(all, walk?.doors.has(id) && t < 7.8 ? ease(walk.doors.get(id) - 0.16, walk.doors.get(id) - 0.05, w) * (1 - h(7.2, 7.4)) : 0));
    S.setWindows(Math.max(h(3.6, 3.95) * (1 - h(4.05, 4.3)), h(9.02, 9.2) * (1 - h(9.4, 9.55))));
    camera(t, still ? 0 : Math.sin(clock * 0.12) * 7, view);
  }
  return { apply, state: out, refresh() { walk = walkLine(S); }};
}
