import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseCommand } from '../src/ai/commands.js';
import { applyOps, namedColor } from '../src/core/ops.js';

const l = JSON.parse(fs.readFileSync('public/samples/2bhk.json', 'utf8'));
const items = JSON.parse(fs.readFileSync('public/models/catalog.json', 'utf8')).items;
const ctx = { catalog: { items }, sizeOf: t => items.find(i => i.type === t)?.size };
const room = n => l.rooms.find(r => r.name === n).id;
const run = t => { const c = parseCommand(t, l); const r = applyOps(l, c.ops, ctx); expect(r.errors || []).toEqual([]); return r.layout; };

it('picks the particular shade', () => { expect(namedColor('sage green')).toBe(namedColor('sage')); expect(namedColor('navy blue')).toBe(namedColor('navy')); expect(namedColor('dark forest green')).not.toBe(namedColor('green')); });

describe('spoken directions', () => {
  it.each([
    ['turn left', { do: 'turn', deg: 90 }], ['Turn right.', { do: 'turn', deg: -90 }], ['please turn around', { do: 'turn', deg: 180 }],
    ['stop', { do: 'stop' }], ['go straight', { do: 'forward', m: 0 }], ['walk forward 2 metres', { do: 'forward', m: 2 }],
    ['walk through the whole house', { do: 'tour' }], ['show a person walking through the house', { do: 'person' }],
  ])('%s', (t, a) => expect(parseCommand(t, l).actions).toEqual([a]));
  it.each([['go towards the bedroom', 'Master Bedroom'], ['Go to the kitchen', 'Kitchen'], ['take me to the hall', 'Living and Dining'], ['go to bedroom 2', 'Bedroom 2'], ['walk to the bathroom', 'Common Bath'], ['go to the attached bath', 'Attached Bath']])('%s', (t, n) =>
    expect(parseCommand(t, l).actions).toEqual([{ do: 'goto', room: room(n) }]));
  it('chains two orders', () => expect(parseCommand('go to the kitchen and open the fridge', l).actions.map(a => a.do)).toEqual(['goto', 'parts']));
});

describe('live actions', () => {
  it('opens the main door only', () => expect(parseCommand('open the main door', l).actions).toEqual([{ do: 'doors', ids: ['D1'], open: true }]));
  it('switches kitchen lights off', () => expect(parseCommand('turn off the kitchen lights', l).actions).toEqual([{ do: 'lights', room: room('Kitchen'), on: false }]));
  it('sets the evening', () => expect(parseCommand('make it evening', l).actions[0].do).toBe('time'));
  it('reads a clock time', () => expect(parseCommand('set the time to 6 pm', l).actions).toEqual([{ do: 'time', hhmm: '18:00' }]));
});

describe('edits without the model', () => {
  it('paints one room light green and leaves the others', () => {
    const r = run('Paint the kitchen walls light green'); expect(r.rooms.find(q => q.name === 'Kitchen').wallColor).toBe(namedColor('light green')); expect(r.rooms.filter(q => q.wallColor)).toHaveLength(1); expect(r.style?.wallColor).toBeUndefined();
  });
  it('removes the TV and keeps its unit', () => { const r = run('Remove the television'); expect(r.furniture.some(f => f.type === 'tv')).toBe(false); expect(r.furniture.some(f => f.type === 'tv_unit')).toBe(true); expect(r.furniture).toHaveLength(l.furniture.length - 1); });
  it('removing the TV unit takes the TV with it', () => expect(run('remove the tv unit').furniture.some(f => f.type === 'tv')).toBe(false));
  it('change to green recolours the walls', () => expect(run('change it to green').style.wallColor).toBe(namedColor('green')));
  it('outside brick only touches the outside', () => { const r = run('make the outside walls brick'); expect(r.style.extTexture).toBe('brick'); expect(r.style.wallTexture).toBeUndefined(); });
  it('room texture', () => expect(run('make the living room walls wooden').rooms.find(q => /Living/.test(q.name)).wallTexture).toBe('woodPanel'));
  it('sofa leather', () => expect(run('make the sofa leather').furniture.find(f => f.type === 'sofa').finish).toBe('leather'));
  it('glazing and road', () => { expect(run('use double glazing').site.glazing).toBe('double'); expect(run('put a highway outside').site.road).toBe('highway'); });
  it.each(['make the kitchen a little bigger', 'add a window on the south wall of bedroom 2', 'build a 3 bedroom house', 'what is the area of the kitchen', 'hello'])('leaves "%s" to the model', t => expect(parseCommand(t, l)).toBeNull());
  it('structural requests with a number', () => {
    const w = q => { const x = q.rooms.find(r => r.name === 'Kitchen').poly.map(p => p[0]); return Math.max(...x) - Math.min(...x); };
    expect(w(run('Make the kitchen 1 m wider to the east')) - w(l)).toBeCloseTo(1, 2); expect(run('raise the ceiling to 3.3 metres').defaults.wallHeight).toBe(3.3); expect(run('make the main door 1.4 m wide').openings[0].width).toBe(1.4);
    expect(run('use a flat roof').roof.style).toBe('flat'); expect(run('make the living room floor marble').rooms[4].floor).toBe('marble'); expect(run('rename bedroom 2 to study').rooms[3].name).toBe('Study');
  });
  it('adds the named piece to the named room', () => { const r = run('put a desk in the master bedroom'); expect(r.furniture.filter(f => f.type === 'desk')).toHaveLength(l.furniture.filter(f => f.type === 'desk').length + 1); });
  it('keeps clock times', () => expect(parseCommand('set the time to 18:30', l).actions).toEqual([{ do: 'time', hhmm: '18:30' }]));
  it('moves a window left as seen from inside, on every side of the house', () => {
    const at = q => q.openings.find(o => o.id === 'N1').offset, w = l.walls.find(q => q.id === l.openings.find(o => o.id === 'N1').wall), east = Math.sign(w.b[0] - w.a[0]);
    expect((at(run('move the master bedroom window 50 cm to the left')) - at(l)) * east).toBeCloseTo(-0.5, 3); // N1 is on the north wall, so left is west
    expect((at(run('move the master bedroom window 0.3 m to the right')) - at(l)) * east).toBeCloseTo(0.3, 3);
  });
  it('fixes noise with glazing, and only reports when asked a question', () => { expect(['double', 'laminated']).toContain(run('it is too loud in here because of the traffic, fix the windows').site.glazing); expect(parseCommand('how noisy is the kitchen', l).actions[0].do).toBe('noise'); });
});

describe('floors, made furniture and glass', () => {
  const duplex = JSON.parse(fs.readFileSync('public/samples/duplex.json', 'utf8'));
  const first = (t, l = duplex) => { const c = parseCommand(t, l); return c && (c.ops[0] || c.actions[0]); };
  it.each([
    ['add another floor', { op: 'addStorey' }], ['build a second floor please', { op: 'addStorey' }], ['remove the top floor', { op: 'removeStorey' }],
    ['go upstairs', { do: 'climb', up: true }], ['go downstairs', { do: 'climb', up: false }], ['show the first floor', { do: 'level', level: 1 }], ['show me the ground floor', { do: 'level', level: 0 }],
    ['open the villa', { do: 'house', id: 'villa' }], ['load the two storey flat', { do: 'house', id: 'duplex' }],
    ['make the windows blue tinted', { op: 'setTint', tint: 'blue' }], ['frosted glass for the bath windows', { op: 'setTint', tint: 'frosted' }],
    ['add window grilles', { op: 'setWindow', grille: 'bars' }], ['add a spiral staircase', { op: 'makeFurniture' }], ['make a round walnut table 1.2 m wide in the living room', { op: 'makeFurniture' }],
  ])('%s', (t, want) => expect(first(t)).toMatchObject(want));
  it('leaves catalogue furniture and floor finishes alone', () => { expect(first('add a sofa to the living room')).toMatchObject({ op: 'addFurniture', type: 'sofa' }); expect(first('make the kitchen floor marble')).toMatchObject({ op: 'setFloor' }); });
});
