// Earthquake response. Each floor is one mass on the shear stiffness of the walls below it.
import { A, slabDead } from './loads.js';
import { floors, storeyHeight } from '../core/storeys.js';
import { roomArea } from '../export/plan-drawing.js';

const G9 = 9.81, E_BRICK = 550 * 4.0 * 1000; // kN/m2: 550 times an assumed brickwork strength of 4 MPa
export const Q = { zone: 'II', Z: 0.1, importance: 1, R: 1.5, damping: 0.05 }; // Bengaluru, IS 1893 (Part 1): 2016
// Design spectrum, medium soil.
export const Sa = T => (T < 0.1 ? 1 + 15 * T : T <= 0.55 ? 2.5 : T <= 4 ? 1.36 / T : 0.34);

// Stiffness of one wall pushed along its length: bending and shear of a cantilever pier.
const pier = (L, t, h) => { const r = h / L; return E_BRICK * t / (4 * r ** 3 + 3 * r); };
export function storeyStiffness(fl, H, axis) {
  let k = 0;
  for (const w of fl.walls) {
    const dx = Math.abs(w.b[0] - w.a[0]), dy = Math.abs(w.b[1] - w.a[1]); if ((axis === 'x' ? dx : dy) < 0.5 || (axis === 'x' ? dy : dx) > 0.05) continue;
    // Openings split a wall into piers.
    let at = 0; const L = Math.hypot(dx, dy); for (const o of fl.openings.filter(q => q.wall === w.id).sort((a, b) => a.offset - b.offset)) { const e = o.offset - o.width / 2; if (e - at > 0.2) k += pier(e - at, w.t, H); at = o.offset + o.width / 2; }
    if (L - at > 0.2) k += pier(L - at, w.t, H);
  }
  return k;
}

// Modes of the storey model by inverse iteration with deflation: at most three floors.
export function modes(m, k) {
  const n = m.length, K = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? k[i] + (k[i + 1] || 0) : Math.abs(i - j) === 1 ? -k[Math.max(i, j)] : 0)));
  const solve = f => { const a = K.map((r, i) => [...r, f[i]]); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const q = a[j][i] / a[i][i]; for (let c = i; c <= n; c++) a[j][c] -= q * a[i][c]; } const x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) x[i] = (a[i][n] - a[i].slice(i + 1, n).reduce((s, v, c) => s + v * x[i + 1 + c], 0)) / a[i][i]; return x; };
  const dot = (a, b) => a.reduce((s, v, i) => s + v * m[i] * b[i], 0), found = [];
  for (let q = 0; q < n; q++) {
    let v = m.map((_, i) => 1 + (i + 1) * (q ? (-1) ** i * 2 : 1));
    for (let it = 0; it < 400; it++) { for (const p of found) { const c = dot(v, p.raw); v = v.map((x, i) => x - c * p.raw[i]); } v = solve(v.map((x, i) => x * m[i])); const s = Math.sqrt(dot(v, v)); v = v.map(x => x / s); }
    const w2 = v.reduce((s, x, i) => s + x * K[i].reduce((r, y, j) => r + y * v[j], 0), 0), top = v.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)), part = v.reduce((s, x, i) => s + x * m[i], 0);
    found.push({ raw: v, omega: Math.sqrt(w2), T: 2 * Math.PI / Math.sqrt(w2), shape: v.map(x => x / top), part });
  }
  return found;
}

// Damped oscillator under a base acceleration, Newmark average acceleration method.
export function oscillator(omega, z, ag, dt, n, u0 = 0) {
  let u = u0, v = 0, a = -ag(0) - 2 * z * omega * v - omega ** 2 * u; const out = [u], k = omega ** 2 + 2 * z * omega * 2 / dt + 4 / dt ** 2;
  for (let i = 1; i <= n; i++) {
    const p = -ag(i * dt) + (4 / dt ** 2 * u + 4 / dt * v + a) + 2 * z * omega * (2 / dt * u + v), un = p / k, vn = 2 / dt * (un - u) - v; a = 4 / dt ** 2 * (un - u) - 4 / dt * v - a; u = un; v = vn; out.push(u);
  }
  return out;
}
// A made-up ground shake: several sine waves inside a rise and fall, scaled to a peak.
const WAVES = [[1.7, 0.5, 0.3], [3.1, 0.9, 1.9], [4.6, 1, 4.1], [6.9, 0.7, 0.8], [9.7, 0.45, 2.7]];
const raw = t => (t > 8 ? 0 : (t < 1.5 ? (t / 1.5) ** 2 : t < 4 ? 1 : Math.exp(-0.9 * (t - 4))) * WAVES.reduce((s, [f, a, p]) => s + a * Math.sin(2 * Math.PI * f * t + p), 0));
const PEAK = (() => { let m = 0; for (let t = 0; t < 8; t += 0.002) m = Math.max(m, Math.abs(raw(t))); return m; })();
export const ground = (t, pga) => pga * raw(t) / PEAK;

export function seismic(l, loads) {
  const all = floors(l), H = l.defaults.wallHeight, S = storeyHeight(l), n = all.length;
  // Seismic mass: dead load, a quarter of the live load on floors, half of the walls above and below.
  const W = all.map((fl, i) => { const roof = i === n - 1, area = fl.rooms.reduce((a, r) => a + roomArea(r), 0); return area * (slabDead(roof) + (roof ? 0 : 0.25 * A.live)) + loads.floors[i].weight / 2 + (roof ? 0 : loads.floors[i + 1].weight / 2); });
  const m = W.map(w => w / G9), xs = all[0].walls.flatMap(w => [w.a[0], w.b[0]]), ys = all[0].walls.flatMap(w => [w.a[1], w.b[1]]), size = { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) }, dirs = {};
  for (const axis of ['x', 'y']) {
    const k = all.map(fl => Math.max(1, storeyStiffness(fl, H, axis))), md = modes(m, k), h = n * S, Ta = 0.09 * h / Math.sqrt(size[axis]);
    const Ah = Q.Z / 2 * Q.importance / Q.R * Math.max(2.5 * (Ta < 0.55), Sa(Ta)), V = Ah * W.reduce((a, b) => a + b, 0), den = W.reduce((s, w, i) => s + w * ((i + 1) * S) ** 2, 0), F = W.map((w, i) => V * w * ((i + 1) * S) ** 2 / den);
    const shear = F.map((_, i) => F.slice(i).reduce((a, b) => a + b, 0)); let y = 0; const drift = shear.map((v, i) => v / k[i] * 1000), disp = drift.map(d => (y += d));
    const area = all.map(fl => fl.walls.reduce((s, w) => { const along = axis === 'x' ? Math.abs(w.b[0] - w.a[0]) : Math.abs(w.b[1] - w.a[1]); return s + Math.max(0, along - (along > 0.05 ? fl.openings.filter(o => o.wall === w.id).reduce((q, o) => q + o.width, 0) : 0)) * w.t; }, 0));
    dirs[axis] = { k, modes: md, Ta, V, F, shear, drift, disp, limit: 0.004 * S * 1000, stress: shear.map((v, i) => v / area[i] / 1000) };
  }
  const weak = dirs.x.disp[n - 1] > dirs.y.disp[n - 1] ? 'x' : 'y', D = dirs[weak], pga = Q.Z / 2 * G9, dt = 0.002, N = 4000, t = Array.from({ length: N + 1 }, (_, i) => i * dt);
  const parts = D.modes.map(q => oscillator(q.omega, Q.damping, x => ground(x, pga), dt, N).map(u => u * q.part * q.raw[n - 1] * 1000)), top = t.map((_, i) => parts.reduce((s, p) => s + p[i], 0));
  const u0 = Math.max(...top.map(Math.abs)) || 1, free = oscillator(D.modes[0].omega, Q.damping, () => 0, D.modes[0].T / 60, 900, 1).map(v => v * u0);
  return { W, total: W.reduce((a, b) => a + b, 0), dirs, weak, size, pga, t, ground: t.map(x => ground(x, pga)), top, peak: u0, free, freeDt: D.modes[0].T / 60, allowShear: 0.1 };
}
