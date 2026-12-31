// Surface finishes: which material each side of a wall shows. Pure data and rules,
// shared by the 3D builder, the edit engine, the assistant and the drawing export.
import { wallFrame } from './geometry.js';

// natural: the finish has its own colour, so choosing it drops an earlier paint colour.
export const WALL_FINISHES = {
  plaster:   { label: 'Plaster', natural: false },
  brick:     { label: 'Exposed brick', natural: true },
  stone:     { label: 'Stone cladding', natural: true },
  concrete:  { label: 'Fair-faced concrete', natural: true },
  woodPanel: { label: 'Wood panelling', natural: true },
  tile:      { label: 'Glazed tile', natural: false },
  marble:    { label: 'Marble', natural: true },
  metal:     { label: 'Brushed metal', natural: true },
  wallpaper: { label: 'Wallpaper', natural: false },
};
export const FINISH_KEYS = Object.keys(WALL_FINISHES);

export const ITEM_FINISHES = ['wood', 'metal', 'fabric', 'leather', 'marble', 'glass', 'gloss', 'matte'];

const ALIAS = {
  bricks: 'brick', 'exposed brick': 'brick', stones: 'stone', 'stone cladding': 'stone', rock: 'stone', cement: 'concrete',
  wood: 'woodPanel', wooden: 'woodPanel', 'wood panel': 'woodPanel', 'wood panels': 'woodPanel', 'wood panelling': 'woodPanel', 'wood paneling': 'woodPanel', panelling: 'woodPanel', paneling: 'woodPanel', timber: 'woodPanel',
  tiles: 'tile', tiled: 'tile', metallic: 'metal', steel: 'metal', aluminium: 'metal', aluminum: 'metal', 'brushed metal': 'metal',
  paint: 'plaster', painted: 'plaster', plain: 'plaster', stucco: 'plaster', 'wall paper': 'wallpaper', granite: 'marble',
};

export function finishKey(name) {
  const s = String(name || '').trim();
  if (FINISH_KEYS.includes(s)) return s;
  const low = s.toLowerCase();
  return FINISH_KEYS.find(k => k.toLowerCase() === low) || ALIAS[low] || null;
}

// The finish of one face of a wall. room = null means the face looks outside.
export function faceFinish(layout, wall, room) {
  const st = layout.style || {};
  const base = room
    ? { texture: room.wallTexture || st.wallTexture, color: room.wallColor || st.wallColor }
    : { texture: st.extTexture || st.wallTexture, color: st.extColor || st.wallColor };
  // An override on the wall itself wins on both faces; a new texture brings its own colour.
  if (wall.texture) return { texture: wall.texture, color: wall.color || null };
  return { texture: base.texture || 'plaster', color: wall.color || base.color || null };
}

function inPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Which room each stretch of a wall face looks into. side = +1 is the wall's left normal
// (-uz, ux), side = -1 the other. Returns [{ u0, u1, room }] covering 0..len in order.
export function faceSpans(layout, wall, side) {
  const f = wallFrame(wall);
  const nx = -f.uz * side, nz = f.ux * side;
  const cuts = new Set([0, f.len]);
  for (const r of layout.rooms) for (const [x, y] of r.poly) {
    const u = (x - f.ax) * f.ux + (y - f.az) * f.uz;
    const off = Math.abs((x - f.ax) * nx + (y - f.az) * nz);
    if (off < 0.3 && u > 0.05 && u < f.len - 0.05) cuts.add(Math.round(u * 1000) / 1000);
  }
  const us = [...cuts].sort((a, b) => a - b), out = [];
  const d = wall.t / 2 + 0.06;
  for (let i = 0; i + 1 < us.length; i++) {
    const m = (us[i] + us[i + 1]) / 2;
    const px = f.ax + f.ux * m + nx * d, py = f.az + f.uz * m + nz * d;
    const room = layout.rooms.find(r => inPoly(px, py, r.poly)) || null;
    const last = out[out.length - 1];
    if (last && last.room === room) last.u1 = us[i + 1]; else out.push({ u0: us[i], u1: us[i + 1], room });
  }
  return out;
}
