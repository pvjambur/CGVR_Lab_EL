// The graphs as plain data, so the app and the PDF sheets show exactly the same curves.
// kind 'line': series of points; kind 'bar': rows with a value per series.
import { Sa, Q } from './dynamics.js';
import { FCR } from './members.js';

const zip = (x, y, step = 1) => x.map((v, i) => [v, y[i]]).filter((_, i) => i % step === 0 || i === x.length - 1);
const line = (id, title, xLabel, yLabel, series, more = {}) => ({ id, kind: 'line', title, xLabel, yLabel, series, ...more });

export function stressGraphs(r, { slab, lintel } = {}) {
  const s = r.slabs.find(q => q.id === slab) || r.worst.slab, t = r.lintels.find(q => q.id === lintel) || r.worst.lintel, b = s.beam, z = s.t, on = `Slab over ${s.name}, per metre width`;
  const out = [
    line('moment', 'Bending moment', 'Along the short span (m)', 'kN m', [{ name: 'Moment', pts: zip(b.x, b.M, 4) }], { note: on, fill: true }),
    line('shear', 'Shear force', 'Along the short span (m)', 'kN', [{ name: 'Shear', pts: zip(b.x, b.V, 4) }], { note: on, fill: true }),
    line('sag', 'Deflection', 'Along the short span (m)', 'mm down', [{ name: 'Long-term deflection', pts: zip(b.x, b.D.map(v => 2 * v), 4) }], { note: on, down: true, limit: { y: s.limit, label: `Limit ${s.limit.toFixed(1)} mm` } }),
    line('bend', 'Bending stress in the slab', 'Along the short span (m)', 'MPa', [{ name: 'Stress at the bottom face', pts: zip(b.x, b.M.map(m => 6 * m / z ** 2 / 1000), 4) }], { note: `${on}. Steel needed past cracking: ${Math.round(s.Ast)} mm2`, limit: { y: FCR, label: `Cracks at ${FCR.toFixed(1)}` } }),
  ];
  if (t) out.push(line('lintel', 'Bending moment in a lintel', 'Along the lintel (m)', 'kN m', [{ name: 'Moment', pts: zip(t.beam.x, t.beam.M, 4) }], { note: `${t.name}, ${Math.round(t.h * 1000)} mm deep, ${t.arch ? 'carries a triangle of brickwork' : 'carries the slab load too'}`, fill: true }));
  const top = [...r.walls].sort((a, q) => q.use - a.use).slice(0, 8);
  out.push({ id: 'walls', kind: 'bar', title: 'Most loaded walls', yLabel: '% of allowable stress', names: ['Used'], rows: top.map(w => ({ label: w.id, values: [w.use * 100], tip: `${w.floor}: ${w.stress.toFixed(2)} of ${w.allow.toFixed(2)} MPa` })), limit: { y: 100, label: 'Allowable' }, note: 'Compression from slabs, roof, floors above and own weight' });
  return out;
}

export function dynamicGraphs(r) {
  const S = r.seismic, D = S.dirs[S.weak], n = D.F.length, T = D.modes[0].T, lv = i => (i ? (i === n ? 'Roof' : `Floor ${i}`) : 'Ground');
  const spec = []; for (let t = 0; t <= 2.0001; t += 0.02) spec.push([t, Sa(t)]);
  const along = S.weak === 'x' ? 'east-west' : 'north-south';
  return [
    line('ground', 'Simulated ground shaking', 'Time (s)', 'm/s2', [{ name: 'Ground acceleration', pts: zip(S.t, S.ground, 10) }], { note: `Made-up record scaled to the zone ${Q.zone} design level, ${S.pga.toFixed(2)} m/s2` }),
    line('roof', 'Movement of the roof', 'Time (s)', 'mm', [{ name: 'Roof movement', pts: zip(S.t, S.top, 10) }], { note: `Largest ${S.peak.toFixed(2)} mm, ${along}, 5% damping` }),
    line('free', 'Vibration dying away', 'Time (s)', 'mm', [{ name: 'Roof movement', pts: S.free.slice(0, 600).map((v, i) => [i * S.freeDt, v]).filter((_, i) => i % 2 === 0) }], { note: `First mode, ${(1 / T).toFixed(1)} Hz, after a push of ${S.peak.toFixed(2)} mm` }),
    line('spectrum', 'Design response spectrum', 'Period (s)', 'Sa/g', [{ name: 'Medium soil', pts: spec }], { zero: true, marks: [{ x: T, y: Sa(T), label: `This house ${T.toFixed(2)} s` }], note: 'How strongly a building of each period responds' }),
    line('modes', 'Mode shapes', 'Relative sideways movement', 'Floor', D.modes.slice(0, 3).map((m, i) => ({ name: `Mode ${i + 1}, ${(1 / m.T).toFixed(1)} Hz`, pts: [[0, 0], ...m.shape.map((v, k) => [v, k + 1])] })), { note: 'The pattern the house sways in', ticksY: Array.from({ length: n + 1 }, (_, i) => [i, lv(i)]), xRange: [-1.1, 1.1], dots: true }),
    { id: 'force', kind: 'bar', title: 'Earthquake force per level', yLabel: 'kN', names: ['Force at this level', 'Shear in the walls below'], rows: D.F.map((f, i) => ({ label: lv(i + 1), values: [f, D.shear[i]] })), note: `Base shear ${D.V.toFixed(0)} kN, ${(D.V / S.total * 100).toFixed(1)}% of the weight of ${S.total.toFixed(0)} kN` },
  ];
}

// Every point behind a graph, for a spreadsheet.
export function graphsCsv(list) {
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  return list.map(g => [q(g.title) + (g.note ? ',' + q(g.note) : ''), ...(g.kind === 'bar' ? [['', ...g.names].map(q).join(','), ...g.rows.map(r => [q(r.label), ...r.values.map(v => v.toFixed(3))].join(','))] : g.series.flatMap(s => [[g.xLabel, `${s.name} (${g.yLabel})`].map(q).join(','), ...s.pts.map(p => p.map(v => v.toFixed(4)).join(','))]))].join('\r\n')).join('\r\n\r\n');
}
