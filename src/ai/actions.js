// Live actions the assistant can take besides editing the layout: walking, opening things,
// lights, time of day, views and downloads. `app` is supplied by main.js.
export const ACTIONS_DOC = `actions, for anything that does not change the design:
goto {room:id, or null for outside}; tour {} walk every room; person {} a 3D person walks through; turn {deg:90 left, -90 right}; forward {m}; stop {}
doors {ids?, open}; windows {room?, open}; parts {ids, open} fridge, wardrobe, drawer, lid; lights {room?, on}; items {ids, on} TV, lamps, fans
roof {on:false lifts it}; house {id:2bhk|duplex|villa}; level {level:0 ground,1,2}; climb {up}; time {hhmm:"18:00"}; view {view:iso|top|front}; undo {}; noise {room}; download {what:blueprint|dxf}; structure {} opens the stress, bending and earthquake graphs`;

const KNOWN = new Set(['goto', 'tour', 'person', 'turn', 'forward', 'stop', 'speed', 'doors', 'windows', 'parts', 'lights', 'items', 'roof', 'time', 'view', 'undo', 'redo', 'noise', 'download', 'house', 'level', 'climb', 'structure']);
export const cleanActions = list => (Array.isArray(list) ? list.filter(a => a && KNOWN.has(a.do)) : []);

// Runs actions in order. Returns text to add to the reply, if an action produced any.
export async function runActions(list, app) {
  const said = [];
  for (const a of list) {
    const l = app.layout(), room = a.room ? app.findRoom(l, a.room) : null;
    switch (a.do) {
      case 'goto': (await app.walker()).goTo(room); break;
      case 'house': await app.house(String(a.id)); break;
      case 'level': app.level(Number(a.level)); break;
      case 'climb': (await app.walker()).climb(!!a.up); break;
      case 'tour': (await app.walker()).tour(); break;
      case 'turn': (await app.walker()).turn(Number(a.deg) || 90); break;
      case 'forward': (await app.walker()).forward(Number(a.m) || 0); break;
      case 'stop': app.currentWalker()?.stop(); break;
      case 'speed': app.currentWalker()?.setSpeed(Number(a.by) || 1); break;
      case 'person': await app.person(); break;
      case 'doors': for (const id of a.ids || l.openings.filter(o => o.kind === 'door').map(o => o.id)) app.door(id, !!a.open); break;
      case 'windows': for (const id of app.windowsOf(l, room)) app.window(id, !!a.open); break;
      case 'parts': for (const id of a.ids || []) app.parts(id, !!a.open); break;
      case 'lights': app.lights(room, !!a.on); break;
      case 'items': for (const id of a.ids || []) app.item(id, !!a.on); break;
      case 'roof': app.roof(!!a.on); break;
      case 'time': app.time(String(a.hhmm)); break;
      case 'view': await app.view(a.view); break;
      case 'undo': app.undo(); break;
      case 'redo': app.redo(); break;
      case 'download': app.download(a.what); break;
      case 'structure': app.structure(); break;
      case 'noise': said.push(app.noise(room)); break;
      default: break;
    }
  }
  return said.filter(Boolean).join(' ');
}
