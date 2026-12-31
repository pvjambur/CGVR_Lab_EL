// Binds the assistant's live actions and the auto walker to the running app.
import { animateDoor, animatePart, animateWindow } from '../modes/interactions.js';
import { setLightOn } from '../three/lights.js';
import { lookups } from '../core/maker.js';
import { findRoom } from '../core/ops.js';
import { wallFrame } from '../core/geometry.js';
import { pointInPoly } from '../core/placement.js';
import { undo, redo } from '../core/store.js';
import { houseNoise, roomNoise, levelOutside } from '../core/acoustics.js';
import { setLevel } from '../audio/ambience.js';
import { createWalker, personBody } from '../modes/auto-walk.js';
import { outsideSpot } from '../core/nav.js';
import * as walk from '../modes/walk-mode.js';
import { setAutoBar } from '../ui/hud.js';

const near = (l, o, d) => { const f = wallFrame(l.walls.find(w => w.id === o.wall)), x = f.ax + f.ux * o.offset, y = f.az + f.uz * o.offset; return [[x - f.uz * d, y + f.ux * d], [x + f.uz * d, y - f.ux * d]]; };

// deps: scene, scene3d(), layout(), mode(), setMode(m), catalog, setRoof(v), roofShown(), setTime, setView, download, say(text, speak)
export function createAppActions(deps) {
  let person = null, personWalker = null, roofBefore = true;
  const S = deps.scene3d, L = deps.layout, info = lookups(deps.catalog).info;
  const doorCbs = { getCapsule: () => (deps.mode() === 'walk' ? walk.getWalkCapsule() : null), onDoorOctreeRebuild: () => walk.notifyDoorOctreeDirty() };
  const openNow = () => { const { house } = S(); return { openWindows: new Set([...house.windows.values()].filter(w => w.open).map(w => w.id)), openDoors: new Set([...house.doors.values()].filter(d => d.open).map(d => d.id)) }; };

  const env = {
    layout: L, itemInfo: info, climbs: () => deps.mode() === 'walk',
    isOpen: id => { const d = S().house.doors.get(id); return !d || (d.open && !d.moving); },
    openDoor: async id => { const d = S().house.doors.get(id); if (!d || d.open) return; d.moving = true; await animateDoor(id, true, S().house, S().furniture, { onDoorOctreeRebuild: doorCbs.onDoorOctreeRebuild }); d.moving = false; },
    say: (t, speak) => { setAutoBar(deps.mode() === 'walk' ? t : null); deps.say(t, speak); },
  };

  const app = {
    layout: L, findRoom, env, openNow,
    currentWalker: () => personWalker || walk.getAuto(),
    // Directions steer the visible person when there is one, else the first-person view.
    async walker() { if (personWalker) return personWalker; if (deps.mode() !== 'walk') await deps.setMode('walk'); return walk.startAuto(env); },
    async person(on) {
      const want = on ?? true; if (!want) { app.endPerson(); return; } if (personWalker) { personWalker.tour(); return; }
      if (deps.mode() !== 'design') await deps.setMode('design');
      roofBefore = deps.roofShown(); deps.setRoof(false);
      const [x, z] = outsideSpot(L()); person = personBody(deps.scene, { x, z, yaw: 0 }); personWalker = createWalker(person, env); personWalker.tour();
    },
    endPerson() { if (!personWalker) return; personWalker.end(); person.remove(); person = personWalker = null; deps.setRoof(roofBefore); },
    togglePerson() { if (personWalker) app.endPerson(); else app.person(); return !!personWalker; },
    door: (id, open) => { const h = S().house; if (h.doors.has(id)) animateDoor(id, open, h, S().furniture, doorCbs).then(r => { if (!r.did) deps.say(r.reason); }); },
    windowsOf: (l, room) => l.openings.filter(o => o.kind === 'window' && (!room || near(l, o, 0.4).some(p => pointInPoly(...p, room.poly)))).map(o => o.id),
    window: (id, open) => { if (S().house.windows.has(id)) animateWindow(id, open, S().house); },
    parts: (id, open) => { const it = S().furniture.items.get(id); for (const p of it?.catalog?.parts || []) animatePart(id, p.name, open, S().furniture, doorCbs); },
    lights: (room, on) => { for (const lt of L().lights) if (!room || lt.room === room.id) { lt.on = on; setLightOn(lt.id, on); } },
    item: (id, on) => S().furniture.items.get(id)?.setOn?.(on),
    roof: on => { roofBefore = on; deps.setRoof(on); }, time: deps.setTime, view: deps.setView, undo, redo, house: deps.house, level: deps.level, download: deps.download, structure: deps.structure,
    noise(room) {
      const rows = room ? [roomNoise(L(), room, openNow())] : houseNoise(L(), openNow()).sort((a, b) => b.level - a.level), r = rows[0]; if (!r) return '';
      return `${room ? 'The' : 'The loudest room is the'} ${r.name}${room ? ' is' : ''} at about ${r.level} dB(A)${room ? '' : ''}. The aim is ${r.target} or less${r.ok ? ', so it is quiet enough.' : '. Close the windows or use better glazing.'}`;
    },
    // Level where the listener stands, for the walk display and the synthesized sound.
    noiseAt: (() => {
      let last = 0, val = null, key = '';
      return (x, y) => {
        const now = performance.now(), l = L(), room = l.rooms.find(r => pointInPoly(x, y, r.poly)) || null, k = room?.id || 'out';
        if (now - last > 400 || k !== key) {
          const st = openNow(); last = now; key = k;
          val = room ? { ...roomNoise(l, room, st), muffled: app.windowsOf(l, room).some(id => st.openWindows.has(id)) ? 0.25 : 1 } : { level: Math.round(levelOutside(l, x, y)), ok: levelOutside(l, x, y) < 56, muffled: 0 };
          setLevel(val.level, val.muffled, 1, 0.4);
        }
        return val;
      };
    })(),
    update(dt) { personWalker?.update(dt); },
    refresh() { personWalker?.refresh(); },
  };
  return app;
}
