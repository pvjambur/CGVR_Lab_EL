// Ready-made houses that ship with the app.
import { atLevel } from './core/storeys.js';
import { encodeAgainst } from './share/codec.js';

export const HOUSES = [
  { id: '2bhk', name: 'Two-bedroom flat', note: '1 floor, 6 rooms, 90 sq m', file: '/samples/2bhk.json', shot: '/samples/2bhk.jpg' },
  { id: 'duplex', name: 'Two-storey flat', note: '2 floors, stairs inside, balcony', file: '/samples/duplex.json', shot: '/samples/duplex.jpg' },
  { id: 'villa', name: 'Villa with a pool', note: '2 floors, pool, terrace', file: '/samples/villa.json', shot: '/samples/villa.jpg' },
];
const cache = new Map();
export async function loadHouse(id) {
  const h = HOUSES.find(x => x.id === id) || HOUSES[0];
  if (!cache.has(h.id)) cache.set(h.id, await (await fetch(h.file)).json());
  return structuredClone(cache.get(h.id));
}
const plain = l => { const { level, ...rest } = l; return JSON.stringify(rest); };
// Links to a ready-made house carry its name plus only what was changed, so the QR code
// stays small enough to scan. Returns null for any other house.
export function houseLink(layout, origin, items) {
  const h = HOUSES.find(q => q.id !== '2bhk' && cache.get(q.id)?.name === layout.name); if (!h) return null;
  const now = atLevel(layout, 0), base = cache.get(h.id), url = `${origin}/ar.html?house=${h.id}`;
  return plain(now) === plain(base) ? url : `${url}#D=${encodeAgainst(base, now, items)}`;
}
// Fetch the original of a saved house, so that its links can be short.
export async function warmHouse(name) { const h = HOUSES.find(q => q.name === name); if (h) await loadHouse(h.id); }
