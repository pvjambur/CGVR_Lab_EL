// Natural-language edits: the model only proposes operations; src/core/ops.js applies
// and checks them. If a step fails, the error goes back to the model once to fix.
import { chatJSON, TEXT_MODEL } from './groq.js';
import { applyOps } from '../core/ops.js';
import { parseCommand } from './commands.js';
import { ACTIONS_DOC, cleanActions } from './actions.js';
import { siteOf } from '../core/acoustics.js';
import { polyBounds, pointInPoly } from '../core/placement.js';

const r2 = v => Math.round(v * 100) / 100;

const OPS_DOC = `ops, applied in order (S = north|south|east|west, ROOM = room id or name, COLOR = #rrggbb or a plain colour name):
setColor {target:wall|allWalls|roomWalls|exterior|interior|floor|door|window|allDoors|allWindows|roof|furniture, id?, color:COLOR}
setTexture {target:allWalls|exterior|interior|roomWalls|wall, id?, texture:plaster|brick|stone|concrete|woodPanel|tile|marble|metal|wallpaper, color?} (material of a wall; use setColor when only a colour is asked for)
setFinish {id:furniture, finish:wood|metal|fabric|leather|marble|glass|gloss|matte, color?}
setSite {road?:none|quiet|city|highway, side?:S, distance?, trees?:none|some|dense, glazing?:single|double|laminated} (street noise)
setFloor {room, floor:wood|tileLarge|tileSmall|tileMatte|marble|concrete|terracotta}
renameRoom {room,name}; rename {name} (the house)
resizeRoom {room, side:S, by:metres, positive grows outwards}; moveWall {wall, by}; setWallThickness {wall,t}; setWallHeight {height}
addOpening {kind:door|window|opening, room, side:S, width, height, sill} (or wall and offset)
moveOpening {id, by:metres along the wall} or {id, offset}; resizeOpening {id,width?,height?,sill?}; removeOpening {id}
addFurniture {type, room, centre:bool} (placed against a free wall; centre for tables and rugs)
moveFurniture {id,room} or {id,by:[dx,dy],rotDeg?}; removeFurniture {id}; furnishRoom {room}; clearRoom {room}
setRoof {style:hip|flat|none, color?, pitchDeg?}; addLight {room}; setLight {id,on?,color?,intensity?}
addStorey {}; removeStorey {}; addStairs {shape:u|l|straight|spiral, room}; setTint {tint:clear|lowE|blue|green|grey|bronze|mirror|frosted, room?|id?}
makeFurniture {describe:"round oak table 1.2 m wide", room} for any piece described by size, shape or material, and for column, beam, railing, arch, platform, balcony, pergola, pool, fireplace
newLayout {name, rooms:[{name,x,y,w,h}], doors:[{between:[A,B]}, {between:[A,"outside"]}], furnish:true} only for a different house. Rectangles in metres that tile without gaps; omit doors to connect rooms automatically.`;

const SYSTEM = `You edit a house plan for PlanWalk, a 3D walkthrough app. Metres. x grows east, y grows south, north is the smallest y.
Reply with JSON only: {"reply":"one or two plain sentences on what you changed","ops":[{"op":"...",...}],"actions":[{"do":"...",...}]}.
A question is answered in "reply" with no ops. If something cannot be done, say why in "reply".
Use ids exactly as given. Never invent furniture types. The text may come from speech, so allow for misheard words.
Rules:
1. Do what was asked and nothing else. Never touch anything the user did not name.
2. "TV" or "television" is type tv, not tv_unit.
3. "bedroom" alone is the Master Bedroom, "hall" the living room, "bathroom" alone the Common Bath.
4. Left and right of a window or door are as seen from inside its room. offset grows from wall point a to b.
5. "it" and "that" are the thing changed in the previous turn.
6. "wider" or "longer" is resizeRoom, on an outside wall when no side is given.
7. If two readings are equally likely, take the smaller change and say which in "reply".
Examples:
I would like the outside to feel rustic -> {"reply":"The outside walls are now stone.","ops":[{"op":"setTexture","target":"exterior","texture":"stone"}],"actions":[]}
walk to where the food is cooked and open the fridge -> {"reply":"Going to the Kitchen.","ops":[],"actions":[{"do":"goto","room":"R6"},{"do":"parts","ids":["F27"],"open":true}]}
${OPS_DOC}
${ACTIONS_DOC}`;

// Compact description of the current layout for the prompt.
export function summarize(l, catalog, text = '') {
  const roomOf = (x, y) => l.rooms.find(r => pointInPoly(x, y, r.poly))?.name || 'outside', roomId = f => l.rooms.find(r => pointInPoly(f.x, f.y, r.poly))?.id || 'out';
  const sides = w => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2, nx = -(w.b[1] - w.a[1]) / len, ny = (w.b[0] - w.a[0]) / len;
    return [roomOf(mx + nx * 0.2, my + ny * 0.2), roomOf(mx - nx * 0.2, my - ny * 0.2)];
  };
  // Rows of plain text, and coordinates only where the request needs them: free Groq keys
  // allow 8000 tokens a minute, so every row costs waiting time.
  const t = text.toLowerCase(), all = !text, place = all || /move|shift|rotate|turn|closer|next to|beside|between|away|cm|metre|meter|\bm\b|swap|corner/.test(t);
  const walls = all || /wall|wide|long|big|small|large|extend|shrink|narrow|door|window|opening|move|thick|cm|metre|meter|\bm\b/.test(t), items = all || !/\b(build|design|create) (a|an|me|us)\b.*(house|flat|home|villa)/.test(t);
  const rows = list => list.map(r => r.join(' ')).join('\n'), adds = all || /add|put|place|bring|want|need|get|give|furnish|replace|swap|another|more|new|cosy|cozy|feel/.test(t);
  return [
    `${l.name}. Wall height ${l.defaults.wallHeight}. Roof ${JSON.stringify(l.roof || { style: 'hip' })}. Style ${JSON.stringify(l.style || {})}. Street ${JSON.stringify(siteOf(l))}`,
    'ROOMS id "name" x0 y0 x1 y1 floor\n' + rows(l.rooms.map(r => { const b = polyBounds(r.poly); return [r.id, `"${r.name}"`, r2(b.x0), r2(b.y0), r2(b.x1), r2(b.y1), r.floor]; })),
    walls && 'WALLS id ax ay bx by thickness between\n' + rows(l.walls.map(w => [w.id, ...w.a.map(r2), ...w.b.map(r2), w.t, sides(w).map(n => l.rooms.find(r => r.name === n)?.id || 'out').join('/')])),
    'OPENINGS id kind wall offset width height sill\n' + rows(l.openings.map(o => [o.id, o.kind, o.wall, r2(o.offset), o.width, o.height, o.sill, ...(o.label ? [`"${o.label}"`] : [])])),
    items && (place ? 'FURNITURE id type room x y rotDeg\n' + rows(l.furniture.map(f => [f.id, f.type, roomId(f), r2(f.x), r2(f.y), Math.round(f.rot?.[1] || 0)])) : 'FURNITURE by room\n' + rows([...l.rooms, { id: 'out' }].map(r => [r.id + ':', l.furniture.filter(f => roomId(f) === r.id).map(f => f.id + ' ' + f.type).join(', ')]))),
    items && 'LIGHTS ' + l.lights.map(lt => `${lt.id} ${lt.room} ${lt.on ? 'on' : 'off'}`).join(', '),
    adds && 'FURNITURE TYPES ' + catalog.items.filter(i => !i.type.startsWith('door_')).map(i => i.type).concat(['prim_cube', 'prim_sphere', 'prim_cylinder']).join(' '),
  ].filter(Boolean).join('\n');
}

// history: [{ role: 'user'|'assistant', content }]. Returns { reply, ops, result }.
export async function askAssistant(text, { layout, catalog, sizeOf, history = [], signal }) {
  const ctx = { catalog, sizeOf };
  // Common phrases are handled here: no waiting, no quota, same answer every time.
  const known = parseCommand(text, layout);
  if (known) {
    const result = known.ops.length ? applyOps(layout, known.ops, ctx) : { ok: true, layout: null };
    if (result.ok) return { ...known, result, local: true };
  }
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'system', content: 'Current layout:\n' + summarize(layout, catalog, text) },
    ...history.slice(-4).map(h => ({ ...h, content: String(h.content).slice(0, 300) })),
    { role: 'user', content: text },
  ];
  // The reply allowance counts against the same minute budget, so only a new house gets a long one.
  const maxTokens = /house|flat|home|villa|layout|furnish/i.test(text) ? 2000 : 800;
  let out = await chatJSON({ model: TEXT_MODEL, messages, signal, maxTokens });
  let ops = Array.isArray(out.ops) ? out.ops : [];
  let result = ops.length ? applyOps(layout, ops, ctx) : { ok: true, layout: null };
  // A reply that claims a change but carries no operation would leave the user misled.
  const empty = !ops.length && !cleanActions(out.actions).length && !/^(what|which|how|why|is|are|does|do|where|who|when)\b|\?/i.test(text.trim()) && /\b(created|added|removed|moved|changed|built|made|painted|set|now)\b/i.test(out.reply || '');
  if (empty) result = { ok: false, errors: ['the reply claims a change but "ops" is empty'] };
  if (!result.ok) {
    messages.push({ role: 'assistant', content: JSON.stringify(out) });
    messages.push({ role: 'user', content: 'Those operations failed: ' + result.errors.join('; ') + '. Fix them and reply with corrected JSON.' });
    out = await chatJSON({ model: TEXT_MODEL, messages, signal, maxTokens });
    ops = Array.isArray(out.ops) ? out.ops : [];
    result = ops.length ? applyOps(layout, ops, ctx) : empty ? { ok: false, errors: ['the model did not return a change; try again in a minute'] } : { ok: true, layout: null };
  }
  return { reply: String(out.reply || ''), ops, actions: cleanActions(out.actions), result };
}
