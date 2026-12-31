// Made-to-size pieces: furniture and structure described by a few numbers. A piece is
// stored in the furniture type itself ("make:table;w=1.4;d=0.8;m=oak"), so moving, sharing,
// undo, collision and drawings treat it like any catalogue item.
export const WOODS = { oak: '#d8b98a', pine: '#ecd3a0', teak: '#b98350', walnut: '#7d5a40', mahogany: '#7a3f2a', bamboo: '#e2cc8c' };
export const MADE_MATERIALS = [...Object.keys(WOODS), 'white', 'black', 'metal', 'glass', 'marble', 'fabric', 'leather', 'concrete', 'brick', 'stone', 'rattan'];
const n = (def, lo, hi) => ({ def, lo, hi }), one = (...v) => v;

// Every parameter: a number with limits, or a list of words whose first is the default.
export const KINDS = {
  table:     { label: 'Table', group: 'Made to size', p: { w: n(1.4, 0.4, 3.2), d: n(0.8, 0.4, 2), h: n(0.75, 0.25, 1.2), s: one('rect', 'round', 'oval'), b: one('legs', 'pedestal', 'trestle', 'panel') } },
  desk:      { label: 'Desk', group: 'Made to size', p: { w: n(1.4, 0.7, 2.4), d: n(0.65, 0.4, 1), h: n(0.75, 0.6, 1.2), k: n(3, 0, 4) } },
  chair:     { label: 'Chair', group: 'Made to size', p: { w: n(0.48, 0.4, 0.9), d: n(0.5, 0.4, 0.9), h: n(0.9, 0.7, 1.3), a: one('no', 'arms') } },
  stool:     { label: 'Stool', group: 'Made to size', p: { w: n(0.38, 0.25, 0.7), d: n(0.38, 0.25, 0.7), h: n(0.65, 0.3, 0.9), s: one('round', 'rect') } },
  bench:     { label: 'Bench', group: 'Made to size', p: { w: n(1.2, 0.6, 2.6), d: n(0.38, 0.3, 0.8), h: n(0.45, 0.35, 1.1), a: one('no', 'back') } },
  sofa:      { label: 'Sofa', group: 'Made to size', p: { w: n(2.1, 0.8, 3.6), d: n(0.92, 0.75, 1.2), h: n(0.82, 0.65, 1.1), n: n(3, 1, 5), s: one('straight', 'corner') } },
  bed:       { label: 'Bed', group: 'Made to size', p: { w: n(1.6, 0.8, 2.1), d: n(2.05, 1.6, 2.3), h: n(1, 0.5, 2), n: n(1, 1, 2), k: n(0, 0, 3) } },
  shelf:     { label: 'Bookshelf', group: 'Made to size', p: { w: n(0.9, 0.3, 3), d: n(0.3, 0.18, 0.6), h: n(1.8, 0.3, 2.7), n: n(5, 1, 9), k: n(1, 1, 5), b: one('books', 'empty') } },
  cabinet:   { label: 'Cabinet', group: 'Made to size', p: { w: n(1, 0.3, 3), d: n(0.45, 0.25, 0.8), h: n(0.9, 0.3, 2.7), n: n(2, 0, 6), k: n(0, 0, 4) } },
  counter:   { label: 'Kitchen island', group: 'Made to size', p: { w: n(1.6, 0.6, 3.6), d: n(0.7, 0.45, 1.2), h: n(0.9, 0.75, 1.15), n: n(3, 0, 6) } },
  mirror:    { label: 'Standing mirror', group: 'Made to size', p: { w: n(0.6, 0.3, 1.6), d: n(0.3, 0.2, 0.5), h: n(1.7, 0.6, 2.2), s: one('rect', 'round') } },
  screen:    { label: 'Folding screen', group: 'Made to size', p: { w: n(1.6, 0.6, 3), d: n(0.35, 0.2, 0.6), h: n(1.7, 1, 2.2), n: n(4, 2, 7) } },
  lamp:      { label: 'Lamp', group: 'Made to size', p: { w: n(0.42, 0.2, 0.8), d: n(0.42, 0.2, 0.8), h: n(1.6, 0.3, 2.1) }, light: { y: 0.88, color: '#ffd6a0', intensity: 9 } },
  planter:   { label: 'Planter', group: 'Made to size', p: { w: n(0.45, 0.2, 2.4), d: n(0.45, 0.2, 0.8), h: n(1, 0.3, 2.4), s: one('round', 'rect') } },
  carpet:    { label: 'Carpet', group: 'Made to size', p: { w: n(2, 0.5, 5), d: n(1.4, 0.5, 4), h: n(0.012, 0.012, 0.012), s: one('rect', 'round') }, noCollide: true },
  custom:    { label: 'Custom piece', group: 'Made to size', p: { w: n(1, 0.05, 4), d: n(1, 0.05, 4), h: n(1, 0.02, 3.5) } },
  stairs:    { label: 'Stairs', group: 'Structure', ground: true, p: { f: n(0.9, 0.6, 1.6), h: n(3.15, 0.3, 5.2), s: one('u', 'straight', 'l', 'spiral'), a: one('rail', 'none') } },
  column:    { label: 'Column', group: 'Structure', p: { w: n(0.3, 0.15, 0.8), d: n(0.3, 0.15, 0.8), h: n(3, 0.5, 5), s: one('rect', 'round') } },
  beam:      { label: 'Beam', group: 'Structure', p: { w: n(4, 0.5, 9), d: n(0.23, 0.15, 0.5), h: n(0.35, 0.15, 0.7) }, mount: 'ceiling' },
  railing:   { label: 'Railing', group: 'Structure', p: { w: n(2, 0.4, 8), d: n(0.06, 0.04, 0.2), h: n(1, 0.6, 1.4), s: one('bars', 'glass') } },
  halfwall:  { label: 'Half wall', group: 'Structure', p: { w: n(1.5, 0.3, 6), d: n(0.12, 0.08, 0.4), h: n(1.1, 0.3, 2.6) } },
  arch:      { label: 'Arch', group: 'Structure', open: true, p: { w: n(1.6, 0.9, 4), d: n(0.23, 0.1, 0.6), h: n(2.6, 2.1, 4) } },
  platform:  { label: 'Raised platform', group: 'Structure', ground: true, p: { w: n(2, 0.5, 6), d: n(1.5, 0.5, 6), h: n(0.15, 0.08, 0.45) } },
  balcony:   { label: 'Balcony', group: 'Structure', open: true, p: { w: n(2.4, 1, 8), d: n(1.2, 0.8, 2.4), h: n(1.05, 0.9, 1.3), s: one('bars', 'glass') } },
  pool:      { label: 'Swimming pool', group: 'Structure', p: { w: n(6, 2, 14), d: n(3, 1.5, 8), h: n(0.06, 0.06, 0.06) }, ground: true },
  pergola:   { label: 'Pergola', group: 'Structure', open: true, p: { w: n(3, 1.2, 8), d: n(2.4, 1, 6), h: n(2.5, 2.1, 3.4) } },
  fireplace: { label: 'Fireplace', group: 'Structure', p: { w: n(1.4, 0.8, 2.4), d: n(0.45, 0.35, 0.8), h: n(1.15, 0.8, 3) } },
};
const DEFAULT_M = { pool: 'stone', sofa: 'fabric', carpet: 'fabric', lamp: 'metal', planter: 'concrete', mirror: 'oak', stairs: 'concrete', column: 'concrete', beam: 'concrete', railing: 'metal', halfwall: 'white', arch: 'white', platform: 'concrete', balcony: 'concrete', pergola: 'teak', fireplace: 'brick', counter: 'white' };
export const isMade = type => typeof type === 'string' && type.startsWith('make:');
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

export const TREAD = 0.26, RISER = 0.18;
// Footprint of a stair from its shape, flight width and rise.
function stairSize(s) {
  const risers = Math.max(2, Math.ceil(s.h / RISER)), f = s.f;
  if (s.s === 'spiral') { const w = r2(Math.max(1.5, f * 2 + 0.12)); return { risers, w, d: w }; }
  if (s.s === 'straight') return { risers, w: f, d: r2((risers - 1) * TREAD) };
  const na = Math.ceil(risers / 2), nb = risers - na;
  if (s.s === 'l') return { risers, na, nb, d: r2(f + (na - 1) * TREAD), w: r2(f + (nb - 1) * TREAD) };
  return { risers, na, nb, w: r2(f * 2 + 0.1), d: r2(f + (Math.max(na, nb) - 1) * TREAD) };
}

// Fill in defaults and clamp every value; unknown words fall back to the default.
export function normalSpec(raw) {
  const K = KINDS[raw?.kind]; if (!K) return null;
  const s = { kind: raw.kind };
  for (const [k, q] of Object.entries(K.p)) {
    if (Array.isArray(q)) s[k] = q.includes(raw[k]) ? raw[k] : q[0];
    else { const v = raw[k] === '' || raw[k] == null ? NaN : Number(raw[k]); s[k] = r3(Math.min(q.hi, Math.max(q.lo, Number.isFinite(v) ? v : q.def))); if (k === 'n' || k === 'k') s[k] = Math.round(s[k]); }
  }
  s.m = MADE_MATERIALS.includes(raw.m) ? raw.m : DEFAULT_M[raw.kind] || 'oak';
  if (/^[0-9a-f]{6}$/i.test(raw.c || '')) s.c = raw.c.toLowerCase();
  if (raw.kind === 'custom') { s.q = String(raw.q || '').replace(/[^\w.,|-]/g, ''); if (!customParts(s).length) return null; }
  if (raw.kind === 'stairs') Object.assign(s, stairSize(s));
  if (s.s === 'round' && s.kind !== 'column') s.d = s.w;
  return s;
}

export function toType(spec) {
  const s = normalSpec(spec); if (!s) return null;
  const keys = [...Object.keys(KINDS[s.kind].p), 'm', 'c', 'q'];
  return 'make:' + s.kind + keys.filter(k => s[k] !== undefined).map(k => `;${k}=${s[k]}`).join('');
}

const _specs = new Map();
export function specOf(type) {
  if (!isMade(type)) return null;
  if (!_specs.has(type)) {
    const [kind, ...rest] = type.slice(5).split(';'), raw = { kind };
    for (const q of rest) { const i = q.indexOf('='); if (i > 0) raw[q.slice(0, i)] = q.slice(i + 1); }
    _specs.set(type, normalSpec(raw));
  }
  return _specs.get(type);
}

// Boxes and cylinders of a free-form piece, in metres: { t, x, y, z, w, h, d, m }.
// y is the underside of the part; the piece is centred on x and z.
export function customParts(s) {
  return String(s.q || '').split('|').slice(0, 40).map(q => q.split(',')).filter(a => a.length >= 7 && a.slice(1, 7).every(v => Number.isFinite(+v)))
    .map(a => ({ t: a[0] === 'c' ? 'c' : a[0] === 's' ? 's' : 'b', x: a[1] / 100, y: Math.max(0, a[2] / 100), z: a[3] / 100, w: Math.max(0.01, a[4] / 100), h: Math.max(0.01, a[5] / 100), d: Math.max(0.01, a[6] / 100), m: MADE_MATERIALS.includes(a[7]) ? a[7] : null }));
}

const hinge = (name, deg) => ({ name, motion: { kind: 'hinge', axis: 'y', angleDeg: deg } }), slide = (name, distance) => ({ name, motion: { kind: 'slide', axis: 'z', distance } });
function partsOf(s) {
  if (s.kind === 'cabinet') return [...Array.from({ length: s.n }, (_, i) => hinge(`door${i + 1}`, i % 2 && s.n > 1 ? 100 : i === s.n - 1 && s.n % 2 && s.n > 1 ? 100 : -100)), ...Array.from({ length: s.k }, (_, i) => slide(`drawer${i + 1}`, s.d * 0.65))];
  if (s.kind === 'desk' || s.kind === 'bed') return Array.from({ length: s.k }, (_, i) => slide(`drawer${i + 1}`, 0.32));
  return [];
}

export function madeLabel(s) {
  const K = KINDS[s.kind];
  if (s.kind === 'cabinet' && s.h > 1.6) return 'Tall cupboard';
  if (s.kind === 'bed' && s.n === 2) return 'Bunk bed';
  if (s.kind === 'stairs') return { u: 'U-shaped stairs', l: 'L-shaped stairs', straight: 'Straight stairs', spiral: 'Spiral stairs' }[s.s];
  return (s.s === 'round' && s.kind === 'table' ? 'Round table' : s.s === 'corner' ? 'Corner sofa' : K.label);
}

// The same record a catalogue item has, so callers need not care which it is.
const _info = new Map();
export function madeInfo(type) {
  if (_info.has(type)) return _info.get(type);
  const s = specOf(type); if (!s) return undefined;
  const K = KINDS[s.kind], e = { type, label: madeLabel(s), category: K.group, source: 'PlanWalk', size: [s.w, s.h, s.d], parts: partsOf(s), mount: K.mount || 'floor', noCollide: !!K.noCollide, made: s, open: !!K.open, ground: !!K.ground };
  if (K.light) e.light = K.light;
  _info.set(type, e); return e;
}
export const structural = type => KINDS[specOf(type)?.kind]?.group === 'Structure';
const PRIM = { prim_cube: [0.5, 0.5, 0.5], prim_sphere: [0.6, 0.6, 0.6], prim_cylinder: [0.5, 0.7, 0.5] };
// Look-ups that cover the catalogue, the primitives and made pieces.
export function lookups(catalog) {
  const by = new Map(catalog.items.map(i => [i.type, i]));
  const info = t => (isMade(t) ? madeInfo(t) : by.get(t) || (PRIM[t] && { type: t, size: PRIM[t], mount: 'floor', parts: [] }));
  return { info, sizeOf: t => info(t)?.size };
}
