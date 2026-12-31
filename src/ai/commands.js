// Plain-word commands understood without the language model: instant, free, and the same
// answer every time. Returns { reply, ops, actions } or null when the words are not clear
// enough, in which case the request goes to the model.
import { findRoom, namedColor } from '../core/ops.js';
import { finishKey, WALL_FINISHES, ITEM_FINISHES } from '../core/finishes.js';
import { pointInPoly } from '../core/placement.js';
import { floorCommand } from './commands-floors.js';
import { structureCommand } from './commands-structure.js';

const FILLER = /\b(please|kindly|can you|could you|would you|will you|i want you to|i want to|i want|i would like to|let us|let's|lets|hey|ok|okay|planwalk|now|just|for me|a bit|slowly)\b/g;
export const normalise = t => String(t).toLowerCase().replace(/[,!?;"]|[.:](?!\d)/g, ' ').replace(/['’]s\b/g, '').replace(FILLER, ' ').replace(/\bcolou?r(ed)?\b/g, 'colour').replace(/\s+/g, ' ').trim();

const ROOM_WORDS = [
  [/\b(living|hall|lounge|drawing room|sitting|dining)\b/, /living|hall|lounge|drawing|dining/i], [/\bkitchen\b/, /kitchen/i],
  [/\b(attached|ensuite|master bath\w*)\b/, /attached|master bath/i], [/\b(bath\w*|toilet|washroom|wc)\b/, /common|bath|toilet|wc/i],
  [/\b(master|main bed\w*|parents?)\b/, /master/i], [/\b(second bed\w*|bed ?room (2|two)|kids?|children|guest)\b/, /2|kid|child|guest/i], [/\bbed ?rooms?\b/, /bed/i],
  [/\b(study|office)\b/, /study|office/i],
];
// The room a phrase talks about, or null.
export function roomIn(l, s) {
  const exact = l.rooms.filter(r => s.includes(r.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  if (exact) return exact;
  const id = /\br\d+\b/.exec(s); if (id) return findRoom(l, id[0]);
  for (const [say, name] of ROOM_WORDS) if (say.test(s)) { const hit = l.rooms.filter(q => name.test(q.name)), r = hit.find(q => /common|master/i.test(q.name)) || hit[0]; if (r) return r; }
  return null;
}

// Catalog type named in a phrase; the longest wording wins ("coffee table" before "table").
const typeIn = s => Object.entries(ITEM_WORDS).map(([t, re]) => [t, re.exec(s)?.[0].length || 0]).sort((a, b) => b[1] - a[1]).find(q => q[1])?.[0] || null;
const ITEM_WORDS = {
  tv: /\b(tv|television|telly)\b/, tv_unit: /\b(tv (unit|stand|cabinet))\b/, sofa: /\b(sofa|couch|settee)\b/, armchair: /\barm ?chair\b/, coffee_table: /\bcoffee table\b/, rug: /\b(rug|carpet)\b/,
  dining_table: /\bdining table\b/, dining_chair: /\bdining chairs?\b/, bed_double: /\b(double bed|master bed)\b/, bed_single: /\bsingle bed\b/, wardrobe: /\b(wardrobe|cupboard|closet|almirah)\b/, side_table: /\b(side|bedside) table\b/,
  desk_chair: /\b(desk|office|study) chair\b/, desk: /\b(desk|study table)\b/, fridge: /\b(fridge|refrigerator)\b/, kitchen_cabinet: /\b(kitchen )?cabinets?\b/, kitchen_sink: /\bkitchen sink\b/, stove: /\b(stove|cooker|hob|oven)\b/, washer: /\b(washer|washing machine)\b/,
  toilet: /\b(toilet seat|commode)\b/, bathroom_sink: /\b(wash ?basin|bathroom sink)\b/, floor_lamp: /\bfloor lamp\b/, table_lamp: /\b(table|bedside) lamp\b/, ceiling_fan: /\b(ceiling )?fans?\b/, plant: /\bplants?\b/,
};
export function itemsIn(l, s) {
  const type = /\btv (unit|stand|cabinet)\b/.test(s) ? 'tv_unit' : Object.keys(ITEM_WORDS).find(t => ITEM_WORDS[t].test(s));
  if (!type) return null;
  const all = l.furniture.filter(f => f.type === type), room = roomIn(l, s.replace(ITEM_WORDS[type], ' '));
  return { type, list: room ? all.filter(f => pointInPoly(f.x, f.y, room.poly)) : all, room };
}

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5 };
const nice = t => t.replace(/_/g, ' ').replace(/^tv\b/, 'TV');
const act = (reply, ...actions) => ({ reply, ops: [], actions });
const edit = (reply, ...ops) => ({ reply, ops, actions: [] });

function motion(l, s) {
  if (/^(stop|halt|wait|pause|stand still|freeze|stop (walking|moving|there|it))$/.test(s)) return act('Stopped.', { do: 'stop' });
  if (/\b(auto ?walk\w*|tour|walk (me )?(through|around)( the)?( whole| entire)?( house| home)?$|show me around|walk by yourself|explore the house|walk (the )?(whole|entire) house)\b/.test(s) && !roomIn(l, s))
    return /\b(person|man|woman|someone|from above)\b/.test(s) ? act('A person is walking through the house.', { do: 'person' }) : act('Walking through every room. Say stop, turn left, or a room name at any time.', { do: 'tour' });
  if (/\b(show|add|put|make) (a |the )?(3d )?(person|man|woman|someone)\b/.test(s)) return act('A person is walking through the house.', { do: 'person' });
  let m = /^(?:turn|look|go|face|rotate|take a)( a little| slightly)? ?(?:to )?(?:the |your )?(left|right|around|back)( a little| slightly)?$/.exec(s);
  if (m) return act(/around|back/.test(m[2]) ? 'Turning around.' : `Turning ${m[2]}.`, { do: 'turn', deg: (m[2] === 'left' ? 90 : m[2] === 'right' ? -90 : 180) * (m[1] || m[3] ? 1 / 3 : 1) });
  m = /^(?:go|walk|move|keep going|keep walking|continue|step)?(?: straight)?(?: ahead| forwards?| straight| on)?(?: (?:by )?(\d+(?:\.\d+)?|one|two|three|four|five|six) ?(?:m|met(?:re|er)s?|steps?))?$/.exec(s);
  if (m && s && /go|walk|move|keep|continue|step|straight|ahead|forward/.test(s)) return act('Walking forward.', { do: 'forward', m: m[1] ? NUM[m[1]] ?? +m[1] : 0 });
  if (/^(go|walk|move|step) back(wards?)?$/.test(s)) return act('Turning around.', { do: 'turn', deg: 180 }, { do: 'forward', m: 1.5 });
  if (/^(faster|speed up|walk faster)$/.test(s)) return act('Faster.', { do: 'speed', by: 1.5 });
  if (/^(slower|slow down|walk slower)$/.test(s)) return act('Slower.', { do: 'speed', by: 1 / 1.5 });
  if (/^(go|walk|move|take me|head|proceed|come|enter|show me|navigate|visit)\b/.test(s) && !/\bwall|colour|roof|door|window/.test(s)) {
    if (/\b(outside|out of the house|outdoors|garden)\b/.test(s)) return act('Going outside.', { do: 'goto', room: null });
    const r = roomIn(l, s); if (r) return act(`Going to the ${r.name}.`, { do: 'goto', room: r.id });
    if (/^(go|walk|come|take me|enter) (in|inside|into)( the)?( house| home)?$/.test(s)) return act('Going inside.', { do: 'goto', room: l.rooms.find(r2 => /living|hall/i.test(r2.name))?.id || l.rooms[0]?.id });
  }
  return null;
}

function live(l, s) {
  let m = /\b(open|close|shut)\b/.exec(s);
  if (m && !/\b(add|make|new)\b/.test(s)) {
    const open = m[1] === 'open', word = open ? 'Opened' : 'Closed', it = itemsIn(l, s);
    if (it && it.type !== 'plant') { if (it.list.length) return act(`${word} the ${nice(it.type)}.`, { do: 'parts', ids: it.list.map(f => f.id), open }); return null; }
    if (/\bdoors?\b/.test(s)) {
      if (/\b(main|front|entrance)\b/.test(s)) { const d = l.openings.find(o => o.kind === 'door' && /main|front/i.test(o.label || '')); if (d) return act(`${word} the main door.`, { do: 'doors', ids: [d.id], open }); }
      const r = roomIn(l, s), ds = l.openings.filter(o => o.kind === 'door' && (!r || o.swingInto === r.id));
      if (ds.length) return act(r ? `${word} the ${r.name} door.` : `${word} all doors.`, { do: 'doors', ids: ds.map(d => d.id), open });
    }
    if (/\bwindows?\b/.test(s)) { const r = roomIn(l, s); return act(`${word} the ${r ? r.name + ' ' : ''}windows.`, { do: 'windows', room: r?.id || null, open }); }
  }
  m = /\b(turn|switch|put) (on|off)\b|\b(on|off)$/.exec(s);
  if (m && /\b(lights?|lamps?|fans?|tv|television)\b/.test(s)) {
    const on = (m[2] || m[3]) === 'on', w = on ? 'on' : 'off', r = roomIn(l, s);
    if (/\blights?\b/.test(s)) return act(`Lights ${w}${r ? ' in the ' + r.name : ''}.`, { do: 'lights', room: r?.id || null, on });
    const it = itemsIn(l, s); if (it?.list.length) return act(`${nice(it.type)[0].toUpperCase() + nice(it.type).slice(1)} ${w}.`, { do: 'items', ids: it.list.map(f => f.id), on });
  }
  if (/\broof\b/.test(s) && /\b(hide|lift|take off|take the roof off|without)\b/.test(s)) return act('Roof lifted.', { do: 'roof', on: false });
  if (/\broof\b/.test(s) && /\b(show|put back|put the roof back|put on|put the roof on)\b/.test(s)) return act('Roof back on.', { do: 'roof', on: true });
  const T = { sunrise: '06:30', dawn: '06:30', morning: '08:30', noon: '12:30', afternoon: '15:00', evening: '17:45', sunset: '18:05', dusk: '18:15', night: '19:45' };
  m = /^(?:make it|set (?:it |the time )?to|show(?: it| me)?(?: the house)?(?: in| at)?|change to|switch to|it is)?(?: the)? ?(?:early )?(sunrise|dawn|morning|noon|afternoon|evening|sunset|dusk|night)(?: ?time)?$/.exec(s);
  if (m) return act(`Showing the ${m[1]} light.`, { do: 'time', hhmm: T[m[1]] });
  m = /\b(?:time|sun|clock)\b.*?(\d{1,2})(?:[ :.](\d{2}))? ?(am|pm|a m|p m)?/.exec(s);
  if (m && !/colour|wide|metre/.test(s)) { let h = +m[1]; if (/^p/.test(m[3] || '') && h < 12) h += 12; h = Math.max(6, Math.min(20, h)); return act(`Time set to ${h}:${m[2] || '00'}.`, { do: 'time', hhmm: `${String(h).padStart(2, '0')}:${m[2] || '00'}` }); }
  if (/^(undo|undo that|go back to before|revert|take that back)$/.test(s)) return act('Undone.', { do: 'undo' });
  if (/^redo( that)?$/.test(s)) return act('Done again.', { do: 'redo' });
  if (/\b(top|iso|front)\b.* ?view\b|^(top|iso|front)$/.test(s)) { const v = /top|iso|front/.exec(s)[0]; return act(`${v[0].toUpperCase() + v.slice(1)} view.`, { do: 'view', view: v }); }
  if (/\b(download|export|save|give me|create|make)\b.*\b(blueprint|drawings?|dxf|cad)\b/.test(s)) return act(/dxf|cad/.test(s) ? 'Saving the CAD drawing.' : 'Saving the blueprint.', { do: 'download', what: /dxf|cad/.test(s) ? 'dxf' : 'blueprint' });
  if (/\b(stress(es)?|structur(e|al)|bending moment|shear force|deflection|earthquake|seismic|vibrations?|dynamics)\b/.test(s) && /\b(how|what|which|is|are|check|show|tell|open|see|will|graphs?|report)\b/.test(s)) return act('Opening the stress and vibration graphs.', { do: 'structure' });
  if (/\b(noise|noisy|loud|quiet(est)?|sound level|decibels?)\b/.test(s) && /\b(how|what|which|is|check|show|tell)\b/.test(s)) return act('', { do: 'noise', room: roomIn(l, s)?.id || null });
  return null;
}

// "Paint the kitchen walls light green", "make the outside brick", "change it to green".
function finish(l, s) {
  if (!/\b(paint|colour|make|change|turn|set|give|use|put|want|cover|do)\b/.test(s) || /\b(wider|longer|bigger|smaller|taller|shorter|larger|metres?|meters?|cm|add|new|another)\b/.test(s)) return null;
  const all = /\b(everything|whole house|entire house|all (the )?walls|every wall|house|home|it|walls)\b/.test(s), r = roomIn(l, s), it = itemsIn(l, s);
  const tail = (/\b(?:in|to|into|with|as)\s+(?:a |an )?([a-z ]+)$/.exec(s)?.[1] || s).replace(/\b(walls?|finish|texture|paint|colour|material|look)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const words = tail.split(' '); let tex = null, col = null;
  for (let n = 3; n >= 1 && !tex; n--) for (let i = 0; i + n <= words.length; i++) { const k = finishKey(words.slice(i, i + n).join(' ')); if (k) { tex = k; break; } }
  const cm = words.filter(w => !/^(brick|stone|tile|tiles|marble|metal|wallpaper|wood|wooden|concrete|the|a|house|walls?)$/.test(w)).join(' ');
  for (const w of [cm, cm.split(' ').slice(-3).join(' '), cm.split(' ').slice(-2).join(' '), cm.split(' ').slice(-1)[0]]) if (w && (col = namedColor(w))) { col = w; break; }
  if (!tex && !col && !it) return null;
  if (col) { const m = /((?:very light|light|pale|soft|pastel|dark|deep|bright) )?([a-z]+ )?[a-z]+$/.exec(col); if (m && namedColor(m[0])) col = m[0]; }
  if (it) {
    const f = ITEM_FINISHES.find(k => new RegExp(`\\b${k}(en|lic)?\\b`).test(tail)), n = nice(it.type);
    if (!it.list.length) return null;
    if (f) return edit(`The ${n} is now ${f}.`, ...it.list.map(q => ({ op: 'setFinish', id: q.id, finish: f, ...(col ? { color: col } : {}) })));
    return col ? edit(`The ${n} is now ${col}.`, ...it.list.map(q => ({ op: 'setColor', target: 'furniture', id: q.id, color: col }))) : null;
  }
  const label = [col, tex && WALL_FINISHES[tex].label.toLowerCase()].filter(Boolean).join(' ');
  if (/\broof\b/.test(s)) return col ? edit(`The roof is now ${col}.`, { op: 'setRoof', color: col }) : null;
  if (/\bdoors?\b/.test(s)) return col ? edit(`All doors are now ${col}.`, { op: 'setColor', target: 'allDoors', color: col }) : null;
  if (/\bwindows?|frames?\b/.test(s)) return col ? edit(`Window frames are now ${col}.`, { op: 'setColor', target: 'allWindows', color: col }) : null;
  if (/\b(floor|flooring)\b/.test(s)) {
    const f = /marble/.test(tail) ? 'marble' : /concrete|cement/.test(tail) ? 'concrete' : /terracotta/.test(tail) ? 'terracotta' : /wood|timber/.test(tail) ? 'wood' : /tile/.test(tail) ? 'tileLarge' : null;
    const rooms = r ? [r] : l.rooms; if (!f && !col) return null;
    return edit(`${r ? 'The ' + r.name + ' floor' : 'All floors'} changed to ${f ? f.replace('tileLarge', 'tile') : col}.`, ...rooms.map(q => (f ? { op: 'setFloor', room: q.id, floor: f } : { op: 'setColor', target: 'floor', id: q.id, color: col })));
  }
  let target, id, where;
  if (/\b(outside|exterior|outer|facade|external)\b/.test(s)) { target = 'exterior'; where = 'The outside walls are'; }
  else if (/\b(inside|interior|inner|internal)\b/.test(s) && !r) { target = 'interior'; where = 'All inside walls are'; }
  else if (r) { target = 'roomWalls'; id = r.id; where = `The ${r.name} walls are`; }
  else if (all) { target = 'allWalls'; where = 'All walls are'; }
  else return null;
  return edit(`${where} now ${label}.`, tex ? { op: 'setTexture', target, id, texture: tex, ...(col ? { color: col } : {}) } : { op: 'setColor', target, id, color: col });
}

function edits(l, s) {
  const it = /\b(remove|delete|get rid of|take away|throw out)\b/.test(s) && itemsIn(l, s);
  if (it && it.list.length && (it.list.length === 1 || it.room || /\ball\b/.test(s))) return edit(`Removed the ${nice(it.type)}${it.list.length > 1 ? 's' : ''}.`, ...it.list.map(f => ({ op: 'removeFurniture', id: f.id })));
  if (/\broof\b/.test(s)) {
    if (/\bflat\b/.test(s)) return edit('The roof is now flat with a parapet.', { op: 'setRoof', style: 'flat' });
    if (/\b(hip|sloped|sloping|pitched|tiled)\b/.test(s)) return edit('The roof is now a hip roof.', { op: 'setRoof', style: 'hip' });
    if (/\b(remove|delete|no)\b/.test(s)) return edit('The roof is removed.', { op: 'setRoof', style: 'none' });
  }
  const g = /\b(double|laminated|acoustic|sound ?proof|single)\b.*\b(glaz\w*|glass|windows?)\b/.exec(s);
  if (g) { const k = /double/.test(g[1]) ? 'double' : /single/.test(g[1]) ? 'single' : 'laminated'; return edit(`Windows now have ${k === 'laminated' ? 'laminated acoustic' : k} glazing.`, { op: 'setSite', glazing: k }); }
  const rd = /\b(no road|quiet (?:lane|road|street)|busy (?:road|street)|city street|highway|motorway)\b/.exec(s);
  if (rd) { const k = /no road/.test(rd[1]) ? 'none' : /quiet/.test(rd[1]) ? 'quiet' : /high|motor/.test(rd[1]) ? 'highway' : 'city'; return edit(k === 'none' ? 'The road is removed.' : 'The road is updated.', { op: 'setSite', road: k }); }
  if (/\b(plant|add|more|grow)\b.*\btrees?\b/.test(s)) return edit('Added a dense belt of trees by the road.', { op: 'setSite', trees: 'dense' });
  if (/\b(remove|no|cut)\b.*\btrees\b/.test(s)) return edit('Removed the trees by the road.', { op: 'setSite', trees: 'none' });
  return null;
}

const built = (l, s) => { const r = structureCommand(l, s, { roomIn, typeIn }); return r && { actions: [], ...r }; };
const storeyed = (l, s) => floorCommand(l, s, { roomIn, typeIn });
const one = (l, s) => storeyed(l, s) || motion(l, s) || built(l, s) || live(l, s) || edits(l, s) || finish(l, s);

export function parseCommand(text, l) {
  const s = normalise(text).replace(/^(and|then|so) /, '');
  if (!s) return null;
  const whole = /\b(and|then)\b/.test(s) ? null : one(l, s);
  if (whole) return whole;
  const parts = s.split(/\s+(?:and then|then|and)\s+/); if (parts.length < 2) return null;
  const got = parts.map(p => one(l, p)); if (got.some(g => !g)) return null;
  return { reply: got.map(g => g.reply).filter(Boolean).join(' '), ops: got.flatMap(g => g.ops), actions: got.flatMap(g => g.actions) };
}
