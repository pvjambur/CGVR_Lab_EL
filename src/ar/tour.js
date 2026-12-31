// Camera work on the phone page: stand inside a room at eye height, and a guided tour
// that turns the house, lifts the roof and points out each room with a caption.
import { roomArea } from '../export/plan-drawing.js';
import { siteOf, TRAFFIC, houseNoise } from '../core/acoustics.js';

const wait = (ms, token) => new Promise((res, rej) => { const t = setTimeout(() => (token.stop ? rej(new Error('stopped')) : res()), ms); token.cancel = () => { clearTimeout(t); rej(new Error('stopped')); }; });

export function createTour(mv, captionEl, controls, { getMeta, getLayout, onEnd, onView }) {
  let token = null;
  const V = p => p.map(v => v.toFixed(4) + 'm').join(' ');
  const cam = (target, orbit, fov = 'auto') => { mv.cameraTarget = target; mv.cameraOrbit = orbit; mv.fieldOfView = fov; };
  const caption = (title, text = '') => { captionEl.hidden = !title; captionEl.replaceChildren(); if (!title) return; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = title; s.textContent = text; captionEl.append(b, s); };
  const area = r => roomArea(r).toFixed(1) + ' m²';

  function overview() { controls.near(null); mv.interpolationDecay = 120; cam('auto auto auto', '28deg 62deg 82%'); }
  function stop() { if (!token) return; token.stop = true; token.cancel?.(); token = null; caption(''); }

  // Stand at the room's viewpoint; dragging then looks around.
  function stepInside(view) {
    stop(); const r = 0.02 * (getMeta().scale || 1), room = getLayout()?.rooms.find(q => q.id === view.id);
    const t = [view.at[0] - Math.sin(view.yaw) * r, view.at[1], view.at[2] - Math.cos(view.yaw) * r];
    controls.near(view.at, 3.6 * (getMeta().scale || 1)); controls.setRoof(true); mv.interpolationDecay = 90; cam(V(t), `${view.yaw}rad 88deg ${r}m`, '75deg'); caption(view.name, room ? `${area(room)}. Drag to look around.` : 'Drag to look around.'); onView?.(view.id);
  }
  function leave() { stop(); caption(''); overview(); if ((getMeta().scale || 1) < 1) controls.setRoof(false); onView?.(null); }

  async function run() {
    stop(); const my = (token = { stop: false }), l = getLayout(), meta = getMeta(), s = meta.scale || 1; onView?.(null);
    const total = l ? l.rooms.reduce((a, r) => a + roomArea(r), 0) : 0;
    try {
      controls.setRoof(true); controls.setDoors(false); controls.near([1e6, 0, 0], 1); mv.interpolationDecay = 200; cam('auto auto auto', '30deg 68deg 100%');
      caption(l?.name || 'The house', l ? `${l.rooms.length} rooms, ${total.toFixed(0)} m² of floor.` : 'Turning the house round.'); await wait(1600, my);
      for (const a of [120, 210, 300, 390]) { cam('auto auto auto', `${a}deg ${a === 210 ? 74 : 66}deg 95%`); await wait(1900, my); }
      controls.setRoof(false); caption('Under the roof', 'The roof lifts so the plan is visible from above.'); cam('auto auto auto', '390deg 32deg 85%'); await wait(3200, my);
      controls.setDoors(true);
      for (const v of meta.views || []) {
        const r = l?.rooms.find(q => q.id === v.id);
        caption(v.name, r ? area(r) : ''); cam(V(v.floor), `${390 + (v.floor[0] > 0 ? 12 : -12)}deg 27deg ${(10.5 * s).toFixed(3)}m`, '40deg'); await wait(2900, my);
      }
      if (meta.walkDoor) { controls.setWalking(true); caption('A person walks in', 'They are 1.72 m tall, so doors and furniture can be judged by eye.'); cam('auto auto auto', '380deg 48deg 70%'); await wait(6500, my); }
      if (l && siteOf(l).road !== 'none') { const n = houseNoise(l).sort((a, b) => b.level - a.level)[0]; caption(TRAFFIC[siteOf(l).road].label, `About ${n.level} dB(A) in the ${n.name}, the loudest room, with windows closed.`); cam('auto auto auto', '405deg 70deg 90%'); await wait(3800, my); }
      caption('Your turn', 'Tap a label to open a door, a window or a cupboard, or to switch a lamp on.'); overview(); await wait(3600, my); caption(''); token = null;
    } catch { /* stopped by the user */ } finally { if (token === my) token = null; onEnd?.(); }
  }
  return { reset() { stop(); caption(''); overview(); mv.jumpCameraToGoal?.(); }, run, stop, stepInside, leave, overview, running: () => !!token };
}
