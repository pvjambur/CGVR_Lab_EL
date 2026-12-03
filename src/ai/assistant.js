// Natural-language edits: the model only proposes operations; src/core/ops.js applies
// and checks them. If a step fails, the error goes back to the model once to fix.
import { chatJSON, TEXT_MODEL } from './groq.js';
import { applyOps } from '../core/ops.js';
import { polyBounds, pointInPoly } from '../core/placement.js';

const r2 = v => Math.round(v * 100) / 100;

const OPS_DOC = `Operations (JSON objects in "ops", applied in order):
- {"op":"setColor","target":"wall|allWalls|roomWalls|floor|door|window|allDoors|allWindows|roof|furniture","id":"<id or room name, when the target needs one>","color":"#rrggbb or a plain colour name"}
- {"op":"setFloor","room":"<room>","floor":"wood|tileLarge|tileSmall|tileMatte"}
- {"op":"renameRoom","room":"<room>","name":"..."}
- {"op":"resizeRoom","room":"<room>","side":"north|south|east|west","by":<metres, positive grows the room outwards, negative shrinks it>}
- {"op":"moveWall","wall":"W3","by":<metres along the wall normal>}
- {"op":"setWallThickness","wall":"W3","t":0.23}
- {"op":"setWallHeight","height":3.2}
- {"op":"addOpening","kind":"door|window|opening","room":"<room>","side":"north|south|east|west","width":1.2,"height":1.2,"sill":0.9}  (or give "wall" and "offset" instead of room and side)
- {"op":"moveOpening","id":"N2","by":<metres along the wall>} or {"op":"moveOpening","id":"N2","offset":<metres from wall start>}
- {"op":"resizeOpening","id":"D3","width":1.0,"height":2.1,"sill":0}
- {"op":"removeOpening","id":"N4"}
- {"op":"addFurniture","type":"<catalog type>","room":"<room>","centre":false}  (placed automatically against a free wall; centre true for tables and rugs)
- {"op":"moveFurniture","id":"F5","room":"<room>"} or {"op":"moveFurniture","id":"F5","by":[dx,dy],"rotDeg":90}
- {"op":"removeFurniture","id":"F7"}
- {"op":"furnishRoom","room":"<room>"} / {"op":"clearRoom","room":"<room>"}
- {"op":"setRoof","style":"hip|flat|none","color":"#rrggbb","pitchDeg":26}
- {"op":"addLight","room":"<room>"} / {"op":"setLight","id":"L2","on":true,"color":"#ffd6a0","intensity":20}
- {"op":"rename","name":"..."}
- {"op":"newLayout","name":"...","rooms":[{"name":"Living","x":0,"y":0,"w":5,"h":4}],"doors":[{"between":["Living","Kitchen"]},{"between":["Living","outside"]}],"furnish":true}
  Use newLayout only when the user asks for a different house. Rooms are axis-aligned rectangles in metres that tile without gaps; neighbours share edges exactly. Omit "doors" to connect rooms automatically.`;

const SYSTEM = `You edit a house floor plan for PlanWalk, a 3D walkthrough app. Units are metres.
Plan coordinates: x grows east (right), y grows south (down). North is the side with the smallest y.
Reply with JSON only: {"reply":"one or two plain sentences on what you changed","ops":[...]}.
If the request is a question, answer it in "reply" with "ops":[]. If it cannot be done, say why in "reply" with "ops":[].
Use ids exactly as given in the layout. Never invent furniture types outside the catalog.
${OPS_DOC}`;

// Compact description of the current layout for the prompt.
export function summarize(l, catalog) {
  const roomOf = (x, y) => l.rooms.find(r => pointInPoly(x, y, r.poly))?.name || 'outside';
  const sides = w => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2, nx = -(w.b[1] - w.a[1]) / len, ny = (w.b[0] - w.a[0]) / len;
    return [roomOf(mx + nx * 0.2, my + ny * 0.2), roomOf(mx - nx * 0.2, my - ny * 0.2)];
  };
  // Compact rows keep the prompt small (free Groq keys allow about 8000 tokens a minute).
  return {
    name: l.name, wallHeight: l.defaults.wallHeight, roof: l.roof || { style: 'hip' }, style: l.style || {},
    rooms: 'id,name,x0,y0,x1,y1,floor', roomRows: l.rooms.map(r => { const b = polyBounds(r.poly); return [r.id, r.name, r2(b.x0), r2(b.y0), r2(b.x1), r2(b.y1), r.floor]; }),
    walls: 'id,ax,ay,bx,by,thickness,sideA,sideB', wallRows: l.walls.map(w => [w.id, ...w.a.map(r2), ...w.b.map(r2), w.t, ...sides(w)]),
    openings: 'id,kind,wall,offset,width,height,sill', openingRows: l.openings.map(o => [o.id, o.kind, o.wall, r2(o.offset), o.width, o.height, o.sill]),
    furniture: 'id,type,room,x,y,rotDeg', furnitureRows: l.furniture.map(f => [f.id, f.type, roomOf(f.x, f.y), r2(f.x), r2(f.y), Math.round(f.rot?.[1] || 0)]),
    lights: l.lights.map(lt => `${lt.id} ${l.rooms.find(r => r.id === lt.room)?.name || ''} ${lt.on ? 'on' : 'off'}`).join('; '),
    catalogTypes: catalog.items.filter(i => !i.type.startsWith('door_')).map(i => i.type).concat(['prim_cube', 'prim_sphere', 'prim_cylinder']).join(','),
  };
}

// history: [{ role: 'user'|'assistant', content }]. Returns { reply, ops, result }.
export async function askAssistant(text, { layout, catalog, sizeOf, history = [], signal }) {
  const ctx = { catalog, sizeOf };
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'system', content: 'Current layout: ' + JSON.stringify(summarize(layout, catalog)) },
    ...history.slice(-4),
    { role: 'user', content: text },
  ];
  let out = await chatJSON({ model: TEXT_MODEL, messages, signal });
  let ops = Array.isArray(out.ops) ? out.ops : [];
  let result = ops.length ? applyOps(layout, ops, ctx) : { ok: true, layout: null };
  if (!result.ok) {
    messages.push({ role: 'assistant', content: JSON.stringify(out) });
    messages.push({ role: 'user', content: 'Those operations failed: ' + result.errors.join('; ') + '. Fix them and reply with corrected JSON.' });
    out = await chatJSON({ model: TEXT_MODEL, messages, signal });
    ops = Array.isArray(out.ops) ? out.ops : [];
    result = ops.length ? applyOps(layout, ops, ctx) : { ok: true, layout: null };
  }
  return { reply: String(out.reply || ''), ops, result };
}
