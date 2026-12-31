// Bending of slabs and lintels: shear, moment, deflection and stress along the span.
import { floors, storeyName } from '../core/storeys.js';
import { polyBounds, pointInPoly } from '../core/placement.js';
import { A, slabLoad, slabDead } from './loads.js';

const EC = 5000 * Math.sqrt(20) * 1000; // kN/m2, M20 concrete, IS 456
export const FCR = 0.7 * Math.sqrt(20);  // MPa, tension at which plain concrete cracks

// Simply supported beam under any load w(x), kN/m, solved by summing over n strips.
export function beam(L, w, EI, n = 200) {
  const dx = L / n, q = Array.from({ length: n }, (_, i) => w((i + 0.5) * dx) * dx), total = q.reduce((a, b) => a + b, 0);
  const Rb = q.reduce((a, b, i) => a + b * (i + 0.5) * dx, 0) / L, Ra = total - Rb, V = [Ra], M = [0];
  for (let i = 0; i < n; i++) { V.push(V[i] - q[i]); M.push(M[i] + V[i] * dx - q[i] * dx / 2); }
  // Curvature M/EI integrated twice; the start slope is chosen so that the far end stays level.
  const th = [0], y = [0]; for (let i = 0; i < n; i++) { const c = (M[i] + M[i + 1]) / 2 / EI; th.push(th[i] + c * dx); y.push(y[i] + th[i] * dx + c * dx * dx / 2); }
  const s = y[n] / L, D = y.map((v, i) => (s * i * dx - v) * 1000); // mm, down is positive
  const x = V.map((_, i) => i * dx); return { L, x, V, M, D, Ra, Rb, total, Mmax: Math.max(...M), Vmax: Math.max(Ra, Rb), Dmax: Math.max(...D), w: x.map(w) };
}

// Slab of each room as a 1 m strip across the short span. Two-way slabs share the load by
// the Rankine-Grashof rule, which gives equal deflection to the two crossing strips.
export function slabs(l, t = A.slab) {
  const all = floors(l), out = [], I = t ** 3 / 12, d = t - 0.025, more = (t - A.slab) * A.concrete;
  for (const [k, fl] of all.entries()) for (const r of fl.rooms) {
    const b = polyBounds(r.poly), a = Math.min(b.x1 - b.x0, b.y1 - b.y0), c = Math.max(b.x1 - b.x0, b.y1 - b.y0);
    const roof = !all[k + 1]?.rooms.some(q => pointInPoly(b.cx, b.cy, q.poly));
    const ratio = c / a, share = ratio > 2 ? 1 : ratio ** 4 / (1 + ratio ** 4), w = (slabLoad(roof) + more) * share;
    const B = beam(a, () => w, EC * I), stress = 6 * B.Mmax / t ** 2 / 1000;              // MPa, uncracked section
    const Mu = 1.5 * B.Mmax, Ast = 0.5 * 20 / 415 * (1 - Math.sqrt(1 - 4.6 * Mu * 1e6 / (20 * 1000 * (d * 1000) ** 2))) * 1000 * d * 1000; // mm2 per m, IS 456
    // Long-term deflection: twice the elastic value, for creep and shrinkage.
    const defl = 2 * B.Dmax, m = (slabDead(roof) + more) / 9.81, limit = a * 1000 / 250;
    // First frequency of a simply supported plate carrying its dead load.
    const freq = Math.PI / 2 * Math.sqrt(EC * I / m) * (1 / a ** 2 + 1 / c ** 2);
    out.push({ id: `${fl.level}:${r.id}`, name: r.name, floor: storeyName(fl.level), roof, span: a, long: c, share, w, t, beam: B, stress, Ast: Math.max(Ast, 1.2 * t * 1000), defl, limit, freq, ok: defl <= limit && Number.isFinite(Ast) });
  }
  return out;
}
// Vibration is only felt where people walk, so roof slabs are left out.
export const slabFine = s => s.ok && (s.roof || s.freq >= 8);
export function slabNeeded(l) { for (let t = A.slab; t <= 0.3001; t += 0.025) if (slabs(l, t).every(slabFine)) return t; return null; }

// Lintel over each opening: it carries the 60 degree triangle of brickwork above it, or the
// full slab load as well when the wall above is too low for the load to arch across.
export function lintels(l, loads) {
  const out = [], H = l.defaults.wallHeight;
  for (const [k, fl] of floors(l).entries()) for (const o of fl.openings) {
    const w = fl.walls.find(q => q.id === o.wall); if (!w) continue; const L = o.width + 0.15, above = Math.max(0, H - (o.sill || 0) - o.height), tri = L * Math.sin(Math.PI / 3); if (above < 0.05) continue;
    const W = loads.floors[k].walls.find(q => q.id === w.id), arch = above >= 1.25 * tri, from = arch ? 0 : (W.total - W.self) / W.length;
    // The shallowest standard depth that stays within the deflection limit.
    let q; for (const h of [0.15, 0.225, 0.3, 0.375, 0.45]) {
      const B = beam(L, x => Math.min(above, Math.tan(Math.PI / 3) * Math.min(x, L - x)) * w.t * A.brick + from + w.t * h * A.concrete, EC * w.t * h ** 3 / 12);
      q = { h, beam: B, stress: 6 * B.Mmax / (w.t * h * h) / 1000, defl: 2 * B.Dmax, limit: L * 1000 / 250 }; q.ok = q.defl <= q.limit; if (q.ok) break;
    }
    out.push({ id: o.id, name: `${o.kind[0].toUpperCase() + o.kind.slice(1)} ${o.id}`, floor: storeyName(fl.level), wall: w.id, arch, ...q });
  }
  return out;
}
