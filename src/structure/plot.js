// Turns a graph into lines, shapes and text in a w x h box, y down. The SVG and PDF
// writers only colour these in. fs is the text size in the same unit as w and h.
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
export function ticks(lo, hi, n = 4) { const s = nice((hi - lo) / n), out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v); return out; }
const fmt = v => (Math.abs(v) >= 100 ? v.toFixed(0) : String(+v.toFixed(2)));

export function plot(g, w, h, fs) {
  const p = [], legend = (g.kind === 'bar' ? g.names : g.series.map(s => s.name)), key = legend.length > 1;
  const wide = g.ticksY ? Math.max(...g.ticksY.map(t => t[1].length)) * fs * 0.56 : fs * 2.6;
  const L = wide + fs * 1.1, R = w - fs * 0.8, T = fs * (key ? 3.6 : 2.2), B = h - fs * (g.xLabel ? 3.2 : 1.9);
  const text = (s, x, y, role = 'soft', align = 'left') => p.push({ t: 'text', s, x, y, role, align, size: fs });
  if (key) { let x = L; legend.forEach((s, i) => { p.push({ t: 'rect', x, y: fs * 0.35, w: fs * 0.8, h: fs * 0.8, role: 's' + (i + 1) }); text(s, x + fs * 1.15, fs * 1.1, 'ink'); x += fs * (2.4 + s.length * 0.52); }); }
  text(g.yLabel, 0, T - fs * 0.75);
  if (g.kind === 'bar') {
    const hi = Math.max(g.limit?.y || 0, ...g.rows.flatMap(r => r.values)) * 1.12 || 1, Y = v => B - v / hi * (B - T), cell = (R - L) / g.rows.length, k = g.names.length, bw = Math.min(fs * 2.4, cell * 0.7 / k);
    for (const v of ticks(0, hi)) { p.push({ t: 'line', pts: [[L, Y(v)], [R, Y(v)]], role: 'grid' }); text(fmt(v), L - fs * 0.5, Y(v) + fs * 0.35, 'soft', 'right'); }
    const hits = [];
    g.rows.forEach((r, i) => { const cx = L + cell * (i + 0.5), gap = fs * 0.15; r.values.forEach((v, j) => { const x = cx + (j - k / 2) * bw + gap / 2; p.push({ t: 'rect', x, y: Y(v), w: bw - gap, h: B - Y(v), role: g.limit && v > g.limit.y ? 'bad' : 's' + (j + 1), round: fs * 0.3 }); const near = g.limit && v <= g.limit.y && v > g.limit.y * 0.85; if (k > 1 || (i < 3 && !near) || (g.limit && v > g.limit.y)) text(fmt(+v.toFixed(v < 10 ? 1 : 0)), x + (bw - gap) / 2, Y(v) - fs * 0.35, 'ink', 'middle'); }); text(r.label, cx, B + fs * 1.3, 'soft', 'middle'); hits.push({ x: L + cell * i, w: cell, text: [r.label, ...r.values.map((v, j) => `${g.names[j]} ${fmt(v)}${k > 1 ? ' ' + g.yLabel : '%'}`), r.tip].filter(Boolean) }); });
    if (g.limit) { p.push({ t: 'line', pts: [[L, Y(g.limit.y)], [R, Y(g.limit.y)]], role: 'limit', dash: true }); text(g.limit.label, R, Y(g.limit.y) - fs * 0.4, 'ink', 'right'); }
    p.push({ t: 'line', pts: [[L, B], [R, B]], role: 'axis' });
    return { prims: p, hits, box: { L, R, T, B } };
  }
  const xs = g.series.flatMap(s => s.pts.map(q => q[0])), ys = g.series.flatMap(s => s.pts.map(q => q[1])).concat(g.limit?.y ?? []), x0 = g.xRange?.[0] ?? Math.min(...xs), x1 = g.xRange?.[1] ?? Math.max(...xs);
  let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys); const pad = (hi - lo) * 0.1 || 1; if (lo < -1e-9 && !g.ticksY) lo -= pad; else lo = 0; hi += pad;
  const X = v => L + (v - x0) / (x1 - x0) * (R - L), Y = g.down ? v => T + (v - lo) / (hi - lo) * (B - T) : v => B - (v - lo) / (hi - lo) * (B - T);
  for (const [v, s] of g.ticksY || ticks(lo, hi).map(v => [v, fmt(v)])) { p.push({ t: 'line', pts: [[L, Y(v)], [R, Y(v)]], role: 'grid' }); text(s, L - fs * 0.5, Y(v) + fs * 0.35, 'soft', 'right'); }
  for (const v of ticks(x0, x1, 5)) text(fmt(v), X(v), B + fs * 1.3, 'soft', 'middle');
  text(g.xLabel, (L + R) / 2, B + fs * 2.7, 'soft', 'middle');
  if (g.fill) p.push({ t: 'area', pts: [[X(x0), Y(0)], ...g.series[0].pts.map(q => [X(q[0]), Y(q[1])]), [X(x1), Y(0)]], role: 's1' });
  p.push({ t: 'line', pts: [[L, Y(0)], [R, Y(0)]], role: 'axis' }); if (g.xRange) p.push({ t: 'line', pts: [[X(0), T], [X(0), B]], role: 'axis' });
  g.series.forEach((s, i) => { p.push({ t: 'line', pts: s.pts.map(q => [X(q[0]), Y(q[1])]), role: 's' + (i + 1), bold: true }); if (g.dots) for (const q of s.pts.slice(1)) p.push({ t: 'dot', x: X(q[0]), y: Y(q[1]), r: fs * 0.38, role: 's' + (i + 1) }); });
  if (g.limit) { p.push({ t: 'line', pts: [[L, Y(g.limit.y)], [R, Y(g.limit.y)]], role: 'limit', dash: true }); text(g.limit.label, R, Y(g.limit.y) + fs * (g.down ? 1.2 : -0.4), 'ink', 'right'); }
  for (const m of g.marks || []) { p.push({ t: 'dot', x: X(m.x), y: Y(m.y), r: fs * 0.45, role: 's2' }); text(m.label, X(m.x) + fs * 0.4, Y(m.y) - fs * 0.7, 'ink'); }
  if (!key && !g.zero && !g.limit) { const q = g.series[0].pts.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a)), left = X(q[0]) > R - fs * 5, first = X(q[0]) < L + fs * 5; text(`${fmt(q[1])} ${g.yLabel}`, X(q[0]) + (left ? 0 : first ? fs * 0.6 : 0), Y(q[1]) + (q[1] < 0 ? fs * 1.2 : -fs * 0.45), 'ink', left ? 'right' : first ? 'left' : 'middle'); }
  return { prims: p, X, Y, box: { L, R, T, B }, x0, x1 };
}

// Plan of one floor with each wall shaded by how much of its strength is used.
export function stressPlan(floor, w, h, fs) {
  const xs = floor.walls.flatMap(q => [q.w.a[0], q.w.b[0]]), ys = floor.walls.flatMap(q => [q.w.a[1], q.w.b[1]]), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0, k = Math.min((w - fs * 2) / W, (h - fs * 2) / H), ox = (w - W * k) / 2 - x0 * k, oy = (h - H * k) / 2 - y0 * k;
  return [...floor.walls].sort((a, b) => a.use - b.use).map(q => ({ a: [ox + q.w.a[0] * k, oy + q.w.a[1] * k], b: [ox + q.w.b[0] * k, oy + q.w.b[1] * k], width: Math.max(fs * 0.5, q.w.t * k * 1.6), use: q.use, id: q.id, tip: `${q.id}: ${q.stress.toFixed(2)} of ${q.allow.toFixed(2)} MPa, ${q.perMetre.toFixed(0)} kN per metre` }));
}
export const BANDS = [[0.25, 'Under 25%'], [0.5, '25 to 50%'], [0.75, '50 to 75%'], [1, '75 to 100%'], [Infinity, 'Over the limit']];
export const band = use => BANDS.findIndex(b => use <= b[0]);
