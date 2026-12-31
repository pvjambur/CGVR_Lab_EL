// Vertical loads carried down the walls, floor by floor, and the stress in each wall.
//
// The house is treated as load-bearing brickwork with solid concrete slabs. Each piece of
// slab hands its load to the nearest wall, which is the 45 degree yield-line rule for any
// shape of room. This is a preliminary estimate, not a design by a structural engineer.
import { floors, storeyHeight, storeyName } from '../core/storeys.js';
import { polyBounds, pointInPoly } from '../core/placement.js';
import { roofSettings } from '../core/roof-settings.js';

// Assumptions, printed with every result. kN, m; stresses in MPa.
export const A = {
  slab: 0.15, concrete: 25, brick: 20, finish: 1.0, live: 2.0, roofLive: 0.75, tiles: 0.8, // kN/m3 and kN/m2
  basic: 0.96,     // basic compressive stress: 10 MPa brick in 1:5 cement mortar (M1), IS 1905
  soil: 150,       // safe bearing capacity, kN/m2; a soil test replaces this
  footing: 0.75,   // width of the wall footing, m
};
// Slenderness reduction for loads without eccentricity, IS 1905.
const KS = [[6, 1], [8, 0.95], [10, 0.89], [12, 0.84], [14, 0.78], [16, 0.73], [18, 0.67], [20, 0.62], [22, 0.56], [24, 0.51], [26, 0.45], [27, 0.43]];
export function slenderness(sr) {
  if (sr <= 6) return 1; if (sr >= 27) return 0.43;
  const i = KS.findIndex(k => k[0] >= sr), [a, u] = KS[i - 1], [b, v] = KS[i]; return u + (v - u) * (sr - a) / (b - a);
}

const len = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
function distance(w, x, y) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x - w.a[0]) * dx + (y - w.a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(w.a[0] + t * dx - x, w.a[1] + t * dy - y);
}
const nearest = (walls, x, y) => { let best = null, d = Infinity; for (const w of walls) { const q = distance(w, x, y); if (q < d) { d = q; best = w; } } return { w: best, d }; };

// Load per square metre of the slab above a floor: a room above it, or the roof.
export const slabLoad = roof => (roof ? A.slab * A.concrete + A.finish + A.tiles + A.roofLive : A.slab * A.concrete + A.finish + A.live);
export const slabDead = roof => slabLoad(roof) - (roof ? A.roofLive : A.live);

export function wallLoads(l) {
  const all = floors(l), H = l.defaults.wallHeight, top = all.length - 1, out = []; let carried = [];
  for (let k = top; k >= 0; k--) {
    const fl = all[k], load = new Map(fl.walls.map(w => [w.id, 0])), warn = [], N = 0.2;
    const up = all[k + 1], roof = roofSettings(l).style;
    // Slab over this floor.
    for (const r of fl.rooms) {
      const b = polyBounds(r.poly), nx = Math.max(1, Math.round((b.x1 - b.x0) / N)), ny = Math.max(1, Math.round((b.y1 - b.y0) / N)), da = (b.x1 - b.x0) * (b.y1 - b.y0) / (nx * ny);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = b.x0 + (i + 0.5) * (b.x1 - b.x0) / nx, y = b.y0 + (j + 0.5) * (b.y1 - b.y0) / ny; if (!pointInPoly(x, y, r.poly)) continue;
        const isRoof = !up?.rooms.some(q => pointInPoly(x, y, q.poly)); if (isRoof && roof === 'none' && k === top) continue;
        const { w } = nearest(fl.walls, x, y); if (w) load.set(w.id, load.get(w.id) + da * slabLoad(isRoof));
      }
    }
    // Walls of the floor above, spread along their length onto the walls below.
    for (const c of carried) {
      const L = len(c.w), n = Math.max(1, Math.round(L / 0.25)); let off = 0;
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, q = nearest(fl.walls, c.w.a[0] + t * (c.w.b[0] - c.w.a[0]), c.w.a[1] + t * (c.w.b[1] - c.w.a[1])); if (q.d > 0.3) off += L / n; load.set(q.w.id, load.get(q.w.id) + c.total / n); }
      if (off > 0.5) warn.push({ wall: c.w.id, length: off });
    }
    const walls = fl.walls.map(w => {
      const L = len(w), ops = fl.openings.filter(o => o.wall === w.id), gap = ops.reduce((a, o) => a + o.width, 0), hole = ops.reduce((a, o) => a + o.width * o.height, 0);
      const self = Math.max(0, L * H - hole) * w.t * A.brick, total = load.get(w.id) + self, net = Math.max(0.2, L - gap);
      const sr = 0.75 * H / w.t, allow = A.basic * slenderness(sr), stress = total / (net * w.t) / 1000;
      return { id: w.id, w, length: L, net, self, total, perMetre: total / L, stress, allow, use: stress / allow, slender: sr, ok: stress <= allow && sr <= 27 };
    });
    carried = walls; out[k] = { level: fl.level, name: storeyName(fl.level), walls, unsupported: warn, weight: walls.reduce((a, w) => a + w.self, 0) };
  }
  const line = Math.max(...out[0].walls.map(w => w.perMetre)); // kN per metre of footing
  return { floors: out, H, rise: storeyHeight(l), soil: { line, pressure: line * 1.1 / A.footing, allow: A.soil, width: Math.ceil(line * 1.1 / A.soil * 20) / 20 } };
}
