// Inspector panels for the house itself (walls, doors, windows, rooms, roof) and the
// element list. All edits go through runOps, so they are checked and refitted.
import { TINTS, GRILLES, tintOf } from '../core/glazing.js';
import { FLOOR_TYPES } from '../core/schema.js';
import { polyBounds } from '../core/placement.js';
import { wallLength } from '../core/layout-ops.js';
import { roofSettings } from '../three/roof.js';
import { WALL_FINISHES } from '../core/finishes.js';
import { structureCard } from './structure-check.js';
import { noisePanel } from './noise-panel.js';

const FLOOR_LABEL = { wood: 'Wood boards', tileLarge: 'Large tiles', tileSmall: 'Small tiles', tileMatte: 'Matte tiles', marble: 'Marble', concrete: 'Polished concrete', terracotta: 'Terracotta tiles' };
const finishes = first => [...(first ? [['', first]] : []), ...Object.entries(WALL_FINISHES).map(([k, v]) => [k, v.label])];

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function card(title, children) {
  const c = el('div', 'card'); const h = el('header'); h.appendChild(el('h2', '', title));
  const s = el('section', 'flex flex-col gap-2'); for (const ch of children) if (ch) s.appendChild(ch);
  c.append(h, s); return c;
}
function field(label, control) { const d = el('div', 'field'); const l = el('label', 'label text-[11px]', label); d.append(l, control); return d; }
function info(label, value) { const d = el('div', 'flex justify-between gap-2'); d.append(el('span', 'text-[11px] text-muted-foreground', label), el('span', 'text-[11px] pw-num', value)); return d; }
function btn(text, onClick, variant = 'outline', size = 'sm') { const b = el('button', 'btn'); b.dataset.variant = variant; b.dataset.size = size; b.textContent = text; b.addEventListener('click', onClick); return b; }
function num(value, step, onChange) { const i = el('input', 'input pw-num'); i.type = 'number'; i.step = step; i.value = (+value).toFixed(2); i.addEventListener('change', () => onChange(parseFloat(i.value))); return i; }
function colour(value, onChange) { const i = el('input', 'input h-8 w-full p-1'); i.type = 'color'; i.value = value || '#e6dfd3'; i.addEventListener('change', () => onChange(i.value)); return i; }
function select(options, value, onChange) { const s = el('select', 'select w-full'); for (const [v, t] of options) { const o = el('option', '', t); o.value = v; o.selected = v === value; s.appendChild(o); } s.addEventListener('change', () => onChange(s.value)); return s; }
function stepRow(label, onStep, steps = [-0.5, -0.1, 0.1, 0.5]) {
  const d = el('div', 'flex items-center gap-1'); d.appendChild(el('span', 'text-[11px] text-muted-foreground w-16 shrink-0', label));
  for (const s of steps) d.appendChild(btn((s > 0 ? '+' : '') + Math.round(s * 100) + ' cm', () => onStep(s), 'outline', 'xs'));
  return d;
}
const hint = text => el('p', 'text-[11px] text-muted-foreground leading-snug', text);

export function wallPanel(l, id, run) {
  const w = l.walls.find(x => x.id === id); if (!w) return el('div');
  return card(`Wall ${w.id}`, [
    info('Length', wallLength(w).toFixed(2) + ' m'),
    info('Openings', String(l.openings.filter(o => o.wall === id).length)),
    stepRow('Move', d => run([{ op: 'moveWall', wall: id, by: d }])),
    hint('Drag the wall in the view to move it. Joined walls stretch, floors follow, doors and windows stay inside the wall.'),
    field('Thickness', select([['0.23', 'Exterior 230 mm'], ['0.115', 'Interior 115 mm']], String(w.t), v => run([{ op: 'setWallThickness', wall: id, t: +v }]))),
    field('Finish', select(finishes('Same as the room'), w.texture || '', v => run([v ? { op: 'setTexture', target: 'wall', id, texture: v } : { op: 'clearColor', target: 'wall', id }]))),
    field('Colour', colour(w.color || l.style?.wallColor, c => run([{ op: 'setColor', target: 'wall', id, color: c }]))),
    btn('Add window here', () => run([{ op: 'addOpening', kind: 'window', wall: id }])),
    btn('Add door here', () => run([{ op: 'addOpening', kind: 'door', wall: id, width: 0.9 }])),
  ]);
}

const tints = () => Object.entries(TINTS).map(([k, t]) => [k, t.label]);

export function openingPanel(l, id, run) {
  const o = l.openings.find(x => x.id === id); if (!o) return el('div');
  const w = l.walls.find(x => x.id === o.wall);
  const title = (o.kind === 'door' ? 'Door ' : o.kind === 'window' ? 'Window ' : 'Opening ') + o.id;
  return card(title, [
    o.label ? info('Label', o.label) : null,
    info('Wall', `${w.id}, ${wallLength(w).toFixed(2)} m`),
    stepRow('Slide', d => run([{ op: 'moveOpening', id, by: d }])),
    hint('Drag it in the view to slide it along the wall.'),
    field('Position from wall start (m)', num(o.offset, 0.05, v => run([{ op: 'moveOpening', id, offset: v }]))),
    field('Width (m)', num(o.width, 0.05, v => run([{ op: 'resizeOpening', id, width: v }]))),
    o.kind !== 'opening' ? field('Height (m)', num(o.height, 0.05, v => run([{ op: 'resizeOpening', id, height: v }]))) : null,
    o.kind === 'window' ? field('Sill (m)', num(o.sill, 0.05, v => run([{ op: 'resizeOpening', id, sill: v }]))) : null,
    o.kind !== 'opening' ? field(o.kind === 'door' ? 'Door colour' : 'Frame colour', colour(o.color || (o.kind === 'door' ? l.style?.doorColor || '#8a5a33' : l.style?.frameColor || '#f2f2f2'), c => run([{ op: 'setColor', target: o.kind, id, color: c }]))) : null,
    o.kind === 'window' ? field('Glass', select(tints(), tintOf(l, o), v => run([{ op: 'setTint', id, tint: v }]))) : null,
    o.kind === 'window' ? field('Grille', select(Object.entries(GRILLES), o.grille || 'none', v => run([{ op: 'setWindow', id, grille: v }]))) : null,
    o.kind === 'window' ? field('Sunshade', select([['', 'None'], ['1', 'Projecting shade']], o.shade ? '1' : '', v => run([{ op: 'setWindow', id, shade: !!v }]))) : null,
    btn('Delete', () => run([{ op: 'removeOpening', id }]), 'destructive'),
  ]);
}

export function roomPanel(l, id, run) {
  const r = l.rooms.find(x => x.id === id); if (!r) return el('div');
  const b = polyBounds(r.poly);
  const nm = el('input', 'input'); nm.value = r.name; nm.addEventListener('change', () => run([{ op: 'renameRoom', room: id, name: nm.value }]));
  const sides = ['north', 'south', 'east', 'west'].map(s => stepRow(s[0].toUpperCase() + s.slice(1), d => run([{ op: 'resizeRoom', room: id, side: s, by: d }]), [-0.5, -0.1, 0.1, 0.5]));
  return card(`Room ${r.id}`, [
    field('Name', nm),
    info('Size', `${(b.x1 - b.x0).toFixed(2)} x ${(b.y1 - b.y0).toFixed(2)} m`),
    field('Floor', select(FLOOR_TYPES.map(f => [f, FLOOR_LABEL[f] || f]), r.floor, v => run([{ op: 'setFloor', room: id, floor: v }]))),
    field('Floor tint', colour(r.floorColor || '#ffffff', c => run([{ op: 'setColor', target: 'floor', id, color: c }]))),
    field('Wall finish', select(finishes(r.wallTexture ? '' : 'Same as the house'), r.wallTexture || '', v => v && run([{ op: 'setTexture', target: 'roomWalls', id, texture: v }]))),
    field('Wall colour', colour(r.wallColor || l.style?.wallColor, c => run([{ op: 'setColor', target: 'roomWalls', id, color: c }]))),
    el('div', 'text-[11px] font-medium mt-1', 'Grow or shrink each side'),
    ...sides,
    btn('Furnish room', () => run([{ op: 'furnishRoom', room: id }])),
    btn('Remove furniture', () => run([{ op: 'clearRoom', room: id }]), 'ghost'),
  ]);
}

export function housePanel(l, run, noiseState) {
  const roof = roofSettings(l), st = l.style || {};
  const box = el('div', 'flex flex-col gap-3');
  box.append(card('House', [
    field('Outside walls', select(finishes(), st.extTexture || st.wallTexture || 'plaster', v => run([{ op: 'setTexture', target: 'exterior', texture: v }]))),
    field('Outside colour', colour(st.extColor || st.wallColor || '#e6dfd3', c => run([{ op: 'setColor', target: 'exterior', color: c }]))),
    field('Inside walls', select(finishes(), st.wallTexture || 'plaster', v => run([{ op: 'setTexture', target: 'interior', texture: v }]))),
    field('Wall colour', colour(l.style?.wallColor || '#e6dfd3', c => run([{ op: 'setColor', target: 'allWalls', color: c }]))),
    field('Door colour', colour(l.style?.doorColor || '#8a5a33', c => run([{ op: 'setColor', target: 'allDoors', color: c }]))),
    field('Window frame colour', colour(l.style?.frameColor || '#f2f2f2', c => run([{ op: 'setColor', target: 'allWindows', color: c }]))),
    field('Glass in all windows', select(tints(), l.style?.glassTint || 'clear', v => run([{ op: 'setTint', tint: v }]))),
    field('Wall height (m)', num(l.defaults.wallHeight, 0.1, v => run([{ op: 'setWallHeight', height: v }]))),
    field('Roof', select([['hip', 'Hip roof'], ['flat', 'Flat with parapet'], ['none', 'No roof']], roof.style, v => run([{ op: 'setRoof', style: v }]))),
    field('Roof colour', colour(roof.color, c => run([{ op: 'setRoof', color: c }]))),
    roof.style === 'hip' ? field('Roof pitch (deg)', num(roof.pitchDeg, 1, v => run([{ op: 'setRoof', pitchDeg: v }]))) : null,
  ]), noisePanel(l, run, { el, card, field, select, num, btn, hint }, noiseState), structureCard(l, { el, card, btn, hint }));
  return box;
}

// Every element of the layout, grouped, each one clickable to select it.
export function elementList(l, onPick, labelOf) {
  const wrap = el('div', 'card');
  const h = el('header'); h.appendChild(el('h2', '', 'Elements')); wrap.appendChild(h);
  const sec = el('section', 'flex flex-col gap-1');
  const group = (title, items) => {
    if (!items.length) return;
    const d = el('details', 'group'); if (title === 'Rooms') d.open = true;
    const s = el('summary', 'cursor-pointer text-[12px] font-medium py-1', `${title} (${items.length})`); d.appendChild(s);
    const list = el('div', 'flex flex-col');
    for (const it of items) {
      const b = el('button', 'btn justify-start w-full'); b.dataset.variant = 'ghost'; b.dataset.size = 'xs';
      if (it.color) { const sw = el('span', 'inline-block size-3 rounded-sm border border-border mr-1 shrink-0'); sw.style.background = it.color; b.appendChild(sw); }
      b.appendChild(el('span', 'truncate', it.text));
      b.addEventListener('click', () => onPick(it.sel));
      list.appendChild(b);
    }
    d.appendChild(list); sec.appendChild(d);
  };
  group('Rooms', l.rooms.map(r => { const b = polyBounds(r.poly); return { text: `${r.name} . ${(b.x1 - b.x0).toFixed(1)} x ${(b.y1 - b.y0).toFixed(1)} m`, sel: { kind: 'room', id: r.id }, color: r.floorColor }; }));
  group('Doors', l.openings.filter(o => o.kind === 'door').map(o => ({ text: `${o.id} . ${o.label || 'Door'} . ${o.width} m`, sel: { kind: 'opening', id: o.id }, color: o.color })));
  group('Windows', l.openings.filter(o => o.kind === 'window').map(o => ({ text: `${o.id} . on ${o.wall} . ${o.width} m`, sel: { kind: 'opening', id: o.id }, color: o.color })));
  group('Openings', l.openings.filter(o => o.kind === 'opening').map(o => ({ text: `${o.id} . on ${o.wall} . ${o.width} m`, sel: { kind: 'opening', id: o.id } })));
  group('Walls', l.walls.map(w => ({ text: `${w.id} . ${wallLength(w).toFixed(2)} m . ${w.t >= 0.2 ? 'exterior' : 'interior'}`, sel: { kind: 'wall', id: w.id }, color: w.color })));
  group('Furniture', l.furniture.map(f => ({ text: `${f.id} . ${labelOf(f.type)}`, sel: { kind: 'furniture', id: f.id }, color: f.color })));
  group('Lights', l.lights.map(lt => ({ text: `${lt.id} . ${l.rooms.find(r => r.id === lt.room)?.name || 'Room'} . ${lt.on ? 'on' : 'off'}`, sel: { kind: 'light', id: lt.id }, color: lt.color })));
  wrap.appendChild(sec);
  return wrap;
}
