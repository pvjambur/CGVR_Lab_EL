// Plain colour names, with "light", "dark" and similar modifiers.
export const COLORS = {
  white: '#f4f1ea', 'off white': '#efeae0', ivory: '#f3ecd9', cream: '#efe6d2', beige: '#d9c7a7', sand: '#cdb68f', tan: '#b99a6b',
  grey: '#9a9a9a', gray: '#9a9a9a', charcoal: '#3d4045', black: '#2b2b2b', silver: '#c3c7cc', gold: '#c39a3b', bronze: '#8c6239', copper: '#b06a3f',
  red: '#b03a2e', maroon: '#6f2430', burgundy: '#6a2135', rust: '#a4502a', orange: '#d9822b', peach: '#eebf9f', yellow: '#e8c547', mustard: '#c99a2e', terracotta: '#b84a1a',
  green: '#5b8c5a', sage: '#a3b18a', olive: '#74763c', mint: '#b9dcc6', emerald: '#2f7d58', forest: '#2f5a3c', teal: '#2f8f8a', turquoise: '#4fb3ac',
  blue: '#3a6ea5', navy: '#24395e', 'sky blue': '#9cc6e6', indigo: '#40437f', purple: '#7d5ba6', lavender: '#c3b4dd', pink: '#e7a3b5', brown: '#7a4e2d', wood: '#8a5f3c', walnut: '#5c3f2b',
};
const FAMILY = new Set(['green', 'blue', 'red', 'grey', 'gray', 'brown', 'yellow', 'white', 'pink', 'purple', 'orange', 'black']);
const mixHex = (h, to, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');

// "light green", "dark sage green", "pale blue": a known name with a modifier.
export function namedColor(c) {
  const s = String(c).toLowerCase().replace(/[-_]/g, ' ').replace(/\bcolou?r(ed)?\b/g, '').replace(/\s+/g, ' ').trim();
  if (COLORS[s]) return COLORS[s];
  const m = /^(very light|light|pale|soft|pastel|dark|deep|bright)\s+(.+)$/.exec(s);
  // "sage green", "navy blue": the particular shade wins over the plain family name.
  const words = (m ? m[2] : s).split(' '), hits = words.filter(k => COLORS[k]), base = COLORS[m ? m[2] : s] || COLORS[hits.find(k => !FAMILY.has(k)) || hits[0]];
  if (!base) return null;
  if (!m) return base;
  return /dark|deep/.test(m[1]) ? mixHex(base, 0, 0.4) : m[1] === 'bright' ? base : mixHex(base, 255, m[1] === 'very light' ? 0.72 : 0.5);
}
