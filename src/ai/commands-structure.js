// Structural requests that name exactly what to change and by how much. Anything vaguer
// ("a little bigger") is left to the language model.
import { wallFrame } from '../core/geometry.js';
import { pointInPoly } from '../core/placement.js';
import { recommendGlazing, siteOf } from '../core/acoustics.js';

const FLOORS = [[/\bmarble\b/, 'marble'], [/\bconcrete|cement\b/, 'concrete'], [/\bterracotta|clay\b/, 'terracotta'], [/\bsmall tiles?\b/, 'tileSmall'], [/\bmatt?e? tiles?\b/, 'tileMatte'], [/\btiles?|tiled\b/, 'tileLarge'], [/\bwood(en)?|timber|parquet\b/, 'wood']];
const FLOOR_NAME = { tileSmall: 'small tiles', tileMatte: 'matt tiles', tileLarge: 'large tiles' };
const metres = s => { const m = /(\d+(?:\.\d+)?) ?(cm|centimet\w+|mm|millimet\w+|m|met\w+)?\b/.exec(s); return m ? Number(m[1]) * (/^c/.test(m[2] || '') ? 0.01 : /^(mm|milli)/.test(m[2] || '') ? 0.001 : 1) : null; };
const title = s => s.replace(/(^|\s)\w/g, c => c.toUpperCase());

// Left and right are as seen by someone standing in the room and facing the window.
function slideWindow(l, room, n, right) {
  const seen = l.openings.filter(o => o.kind === 'window').map(o => {
    const f = wallFrame(l.walls.find(w => w.id === o.wall)), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset;
    const face = [[-f.uz, f.ux], [f.uz, -f.ux]].find(([a, b]) => pointInPoly(x - a * 0.4, y - b * 0.4, room.poly)); return face && { o, sign: Math.sign(f.ux * -face[1] + f.uz * face[0]), dir: Math.abs(face[1]) > 0.5 ? (face[1] < 0 ? 'north' : 'south') : face[0] > 0 ? 'east' : 'west' };
  }).filter(Boolean).sort((a, b) => b.o.width - a.o.width);
  if (!seen.length) return null; const w = seen[0];
  return { reply: `Moved the ${seen.length > 1 ? w.dir + ' ' : ''}window of the ${room.name} ${Math.round(n * 100)} cm to the ${right ? 'right' : 'left'}, as seen from inside.`, ops: [{ op: 'moveOpening', id: w.o.id, by: Math.round(n * w.sign * (right ? 1 : -1) * 1000) / 1000 }] };
}

export function structureCommand(l, s, { roomIn, typeIn }) {
  let m;
  if (/\b(roof)\b/.test(s) && (m = /\b(flat|hip|hipped|sloping)\b/.exec(s)) && !/colou?r|paint/.test(s)) { const style = m[1] === 'flat' ? 'flat' : 'hip'; return { reply: `The house now has a ${style} roof.`, ops: [{ op: 'setRoof', style }] }; }
  if ((m = /^(?:rename|call) (?:the )?(.+?) (?:to|as) (.+)$/.exec(s))) { const r = roomIn(l, m[1]); return r ? { reply: `${r.name} is now called ${title(m[2])}.`, ops: [{ op: 'renameRoom', room: r.id, name: title(m[2]) }] } : null; }
  const n = metres(s.replace(/\bbed ?room (\d)\b/g, 'bedroom'));
  if (n && /\b(ceiling|wall|room) (height|heights)\b|\b(raise|lower) the (ceiling|ceilings|walls)\b/.test(s) && /\bto\b/.test(s)) return { reply: `Wall height is now ${n} m.`, ops: [{ op: 'setWallHeight', height: n }] };
  if (n && /\b(main|front) door\b/.test(s) && /\bwide|width\b/.test(s)) { const d = l.openings.find(o => /main|front/i.test(o.label || '')); return d ? { reply: `The main door is now ${n} m wide.`, ops: [{ op: 'resizeOpening', id: d.id, width: n }] } : null; }
  if (/\b(fix|reduce|stop|quieter|cut|block|lower)\b/.test(s) && /\b(loud|noise|noisy|sound|quieter|traffic)\b/.test(s) && !/\btrees?\b/.test(s)) {
    const want = recommendGlazing(l), have = siteOf(l).glazing, glazing = want && want !== have ? want : have === 'single' ? 'double' : 'laminated';
    return { reply: `Fitted ${glazing} glazing to the windows${want ? '' : '. The loudest rooms may still need the windows kept shut'}.`, ops: [{ op: 'setSite', glazing }] };
  }
  const slide = n && /\b(move|shift|slide)\b/.test(s) && /\bwindow\b/.test(s) && /\b(left|right)\b/.exec(s), at = slide && roomIn(l, s);
  if (at) return slideWindow(l, at, n, slide[1] === 'right');
  const side = /\b(north|south|east|west)\b/.exec(s)?.[1], room = roomIn(l, s);
  if (n && side && room && /\b(wider|longer|bigger|larger|deeper|narrower|shorter|smaller|extend|expand|shrink)\b/.test(s) && !/\b(window|door|wall)\b/.test(s)) {
    const by = /narrower|shorter|smaller|shrink/.test(s) ? -n : n; return { reply: `The ${room.name} is ${n} m ${by > 0 ? 'larger' : 'smaller'} on the ${side} side.`, ops: [{ op: 'resizeRoom', room: room.id, side, by }] };
  }
  if (room && /\bfloor(ing)?\b/.test(s) && !/colou?r|paint/.test(s)) { const f = FLOORS.find(([re]) => re.test(s)); if (f) return { reply: `The ${room.name} floor is now ${FLOOR_NAME[f[1]] || f[1]}.`, ops: [{ op: 'setFloor', room: room.id, floor: f[1] }] }; }
  if ((m = /^(?:add|put|place|bring) (?:a|an|another|one|new) (.+?) (?:in|into|to|inside) (?:the )?(.+)$/.exec(s)) && !/\b(window|door|opening|light|between|next to|near)\b/.test(s)) {
    const type = typeIn(m[1]), r = roomIn(l, m[2]); if (type && r) return { reply: `Added a ${m[1]} to the ${r.name}.`, ops: [{ op: 'addFurniture', type, room: r.id, centre: /table|rug/.test(type) && !/side_table/.test(type) }] };
  }
  return null;
}
