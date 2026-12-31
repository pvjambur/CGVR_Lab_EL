// The whole check in one call: used by the panel, the drawings and the tests.
import { A, wallLoads } from './loads.js';
import { slabs, lintels, slabNeeded } from './members.js';
import { seismic } from './dynamics.js';

const _seen = new WeakMap();
export function checkStructure(l) {
  if (_seen.has(l)) return _seen.get(l);
  const loads = wallLoads(l), S = slabs(l), T = lintels(l, loads), Q = seismic(l, loads), walls = loads.floors.flatMap(f => f.walls.map(w => ({ ...w, floor: f.name })));
  const most = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a), list[0]), D = Q.dirs[Q.weak];
  const r = { loads, slabs: S, lintels: T, seismic: Q, walls, worst: { wall: most(walls, w => w.use), slab: most(S, s => s.defl / s.limit), lintel: T.length ? most(T, q => q.h * 100 + q.beam.Mmax) : null } };
  const w = r.worst, drift = Math.max(...D.drift), shear = Math.max(...Q.dirs.x.stress, ...Q.dirs.y.stress), un = loads.floors.flatMap(f => f.unsupported);
  const walk = S.filter(s => !s.roof), soft = walk.length ? walk.reduce((a, b) => (b.freq < a.freq ? b : a)) : null;
  r.checks = [
    { name: 'Wall stress', value: `${w.wall.stress.toFixed(2)} of ${w.wall.allow.toFixed(2)} MPa`, note: `Wall ${w.wall.id}, ${w.wall.floor.toLowerCase()}`, ok: w.wall.ok },
    { name: 'Slab deflection', value: `${w.slab.defl.toFixed(1)} of ${w.slab.limit.toFixed(1)} mm`, note: `${w.slab.name}, ${w.slab.span.toFixed(1)} m span`, ok: w.slab.ok },
    w.lintel && { name: 'Deepest lintel', value: `${Math.round(w.lintel.h * 1000)} mm`, note: `${w.lintel.name}, ${w.lintel.floor.toLowerCase()}`, ok: w.lintel.ok },
soft && { name: 'Floor vibration', value: `${soft.freq.toFixed(1)} Hz, aim over 8`, note: `Above ${soft.name}`, ok: soft.freq >= 8 },
    { name: 'Quake shear', value: `${shear.toFixed(3)} of ${Q.allowShear.toFixed(2)} MPa`, note: `Zone II, base shear ${D.V.toFixed(0)} kN`, ok: shear <= Q.allowShear },
    { name: 'Quake drift', value: `${drift.toFixed(2)} of ${D.limit.toFixed(1)} mm`, note: `Period ${D.modes[0].T.toFixed(3)} s`, ok: drift <= D.limit },
    { name: 'Soil pressure', value: `${loads.soil.pressure.toFixed(0)} of ${loads.soil.allow} kN/m2`, note: 'Footing 0.75 m wide', ok: loads.soil.pressure <= loads.soil.allow },
    loads.floors.length > 1 && { name: 'Upper walls', value: un.length ? `${un.length} need a beam` : 'All supported', note: un.length ? 'Walls ' + un.map(u => u.wall).join(', ') : 'Each upper wall stands on a lower one', ok: !un.length },
  ].filter(Boolean);
  // What to change, in the words the panels use.
  const thin = walls.filter(q => !q.ok).map(q => q.id), t = slabNeeded(l); r.advice = [];
  if (thin.length) r.advice.push(`Make wall${thin.length > 1 ? 's' : ''} ${thin.join(', ')} thicker (select the wall, then Thickness).`);
  if (t > A.slab + 0.001) r.advice.push(`Use a ${Math.round(t * 1000)} mm slab instead of ${A.slab * 1000} mm.`); else if (!t) r.advice.push('Add a beam or wall under the longest slab.');
  if (un.length) r.advice.push(`Put a beam under wall${un.length > 1 ? 's' : ''} ${un.map(u => u.wall).join(', ')} on the floor above.`);
  _seen.set(l, r); return r;
}
