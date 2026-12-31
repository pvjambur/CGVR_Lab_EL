// All floors of the house in the scene. Each floor is built once and kept until its own
// data changes; choosing another floor only moves the stack, so the switch is instant.
import * as THREE from 'three';
import { buildHouse, disposeHouse, setRoofVisible } from './house-builder.js';
import { buildFurniture, disposeFurniture, tickFurniture } from './furniture.js';
import { preloadTemplates } from './assets.js';
import { setDoorOpen } from '../core/door-model.js';
import { isMade } from '../core/maker.js';
import { floors, floorView, levelOf, storeyHeight } from '../core/storeys.js';

export const modelTypes = layout => [...new Set([...floors(layout).flatMap(f => f.furniture).map(f => f.type).filter(t => !t.startsWith('prim_') && !isMade(t)), 'door_interior', 'door_main', 'ceiling_light'])];

// Hide meshes by layer, not by visible: lamps inside must stay in the scene, or every
// material would have to be compiled again.
const show = (group, on) => group.traverse(o => { if (o.isMesh) o.layers.set(on ? 0 : 1); });

export function createStack(scene, materials) {
  const recs = new Map(); let shown = true, level = 0;
  const S = {
    get active() { return recs.get(level); },
    keyOf(layout, k) { const { furniture, plan, name, spawn, ...rest } = floorView(layout, k); return { house: JSON.stringify(rest), furn: JSON.stringify(furniture) }; },
    async build(layout, force) {
      const all = floors(layout), templates = await preloadTemplates(modelTypes(layout)); let changed = false;
      for (const f of all) {
        const key = S.keyOf(layout, f.level); let r = recs.get(f.level); const view = floorView(layout, f.level);
        const doH = force || !r || r.key.house !== key.house, doF = force || !r || r.key.furn !== key.furn; if (!doH && !doF) continue;
        changed = true; const nextF = doF ? await buildFurniture(view) : null; r ||= { house: null, furniture: null }; recs.set(f.level, r);
        if (doH) {
          const open = r.house ? [...r.house.doors.values()].filter(d => d.open).map(d => d.id) : [];
          if (r.house) { scene.remove(r.house.group); disposeHouse(r.house); }
          r.house = buildHouse(view, materials, templates); scene.add(r.house.group);
          for (const id of open) { const d = r.house.doors.get(id); if (d) { d.open = true; setDoorOpen(d, 1); } }
        }
        if (nextF) {
          // Keep lamp, TV and fan states that were toggled live but never stored.
          if (r.furniture) { for (const [id, rec] of r.furniture.items) { const n = nextF.items.get(id); if (n && rec.on !== n.on && n.type === rec.type) n.setOn?.(rec.on); } scene.remove(r.furniture.group); disposeFurniture(r.furniture); }
          r.furniture = nextF; scene.add(nextF.group);
        }
        r.key = key;
      }
      for (const [k, r] of recs) if (!all.some(f => f.level === k)) { scene.remove(r.house.group, r.furniture.group); disposeHouse(r.house); disposeFurniture(r.furniture); recs.delete(k); changed = true; }
      if (level !== levelOf(layout)) changed = true;
      S.arrange(layout); return changed;
    },
    // True when every floor on screen already matches the layout.
    fresh(layout) { return floors(layout).every(f => { const r = recs.get(f.level), k = S.keyOf(layout, f.level); return r && r.key.house === k.house && r.key.furn === k.furn; }); },
    arrange(layout) {
      level = levelOf(layout); const h = storeyHeight(layout);
      for (const [k, r] of recs) { const y = (k - level) * h; for (const g of [r.house.group, r.furniture.group]) { g.position.y = y; g.updateMatrixWorld(true); } }
      S.roof(shown);
    },
    // Taking the roof off also lifts away the floors above the active one.
    roof(on) {
      shown = on;
      for (const [k, r] of recs) { const vis = k <= level || on; show(r.house.group, vis); show(r.furniture.group, vis); setRoofVisible(r.house, k < level || on); }
    },
    tick(dt) { for (const r of recs.values()) tickFurniture(r.furniture.items, dt); },
  };
  return S;
}
