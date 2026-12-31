// Auto walker: visits rooms on its own and obeys spoken or typed directions. It drives
// either the first-person camera (Walk) or a 3D person seen from above (Design).
import { buildNav, findPath, standSpot, outsideSpot, doorsOnPath, tourOrder, clearance } from '../core/nav.js';
import { wayUp, stairDown } from '../core/climb.js';
import { storeyName, levelOf } from '../core/storeys.js';
import { alongPath, pathLength, createPerson, posePerson, STRIDE_M } from '../three/person.js';

const SPEED = 1.15, TURN = 2.6; // m/s and rad/s
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// body: { get() -> {x, z, yaw}, set(x, z, yaw, moving) }, yaw 0 faces -z and grows to the left.
// env: { layout(), itemInfo(type), openDoor(id) -> Promise, isOpen(id), say(text), onEnd() }
export function createWalker(body, env) {
  const w = { active: true, status: '', speed: 1 };
  let queue = [], job = null, nav = null, touring = false;
  const getNav = () => (nav ||= buildNav(env.layout(), env.itemInfo));
  const say = (t, speak) => { w.status = t; env.say?.(t, speak); };

  function start(goal, label, then) {
    const p = body.get(), path = findPath(getNav(), [p.x, p.z], goal);
    if (!path) { say(`I cannot reach the ${label}. Something blocks the way.`, true); return false; }
    job = { kind: 'path', path, d: 0, len: pathLength(path), doors: doorsOnPath(env.layout(), path), label, then };
    return true;
  }
  function nextStop() {
    const s = queue.shift(), up = !s && env.climbs?.() && wayUp(env.layout()); if (up && start(up.foot, 'stairs', 'climb')) { job.line = up.line; say('Going upstairs'); return; }
    if (!s) { touring = false; job = null; say('That is the whole house. Say a room name, or tour to start again.', true); env.onEnd?.(); return; }
    if (start(s.spot, s.room.name, 'look')) say(`Walking to the ${s.room.name}`);
    else nextStop();
  }

  w.goTo = room => {
    touring = false; queue = []; const p = body.get(), spot = room ? standSpot(getNav(), room, [p.x, p.z]) : outsideSpot(env.layout()), name = room ? room.name : 'garden';
    if (!spot) { say(`I cannot reach the ${name}.`, true); return; }
    if (start(spot, name, null)) say(`Walking to the ${name}`);
  };
  w.tour = () => { const p = body.get(); queue = tourOrder(getNav(), [p.x, p.z]); touring = true; nextStop(); };
  // Up or down one floor by the stairs, on request.
  w.climb = up => {
    touring = false; queue = []; const line = env.climbs?.() && (up ? wayUp(env.layout())?.line : stairDown(env.layout()));
    if (!line) { say(up ? 'There is no floor above.' : 'You are on the ground floor.', true); return; }
    if (start(line[0], 'stairs', 'climb')) { job.line = line; say(up ? 'Going upstairs' : 'Going downstairs'); }
  };
  w.turn = deg => { const go = job && job.kind !== 'look' && job.kind !== 'turn', p = body.get(); touring = false; queue = []; job = { kind: 'turn', to: p.yaw + deg * Math.PI / 180, go }; say(Math.abs(deg) > 100 ? 'Turning around' : deg > 0 ? 'Turning left' : 'Turning right'); };
  w.forward = m => { touring = false; queue = []; job = { kind: 'ahead', left: m || 6 }; say('Walking forward'); };
  w.stop = () => { touring = false; queue = []; job = null; say('Stopped'); };
  w.setSpeed = by => { w.speed = Math.max(0.5, Math.min(2.6, w.speed * by)); };
  w.refresh = () => { nav = null; if (job?.kind === 'path') { const { path, label, then } = job; start(path[path.length - 1], label, then); } };
  w.busy = () => !!job;
  w.touring = () => touring;

  // Turn towards a heading at a limited rate; returns the angle still to go.
  const steer = (yaw, to, dt) => { const e = wrap(to - yaw), s = Math.sign(e) * Math.min(Math.abs(e), TURN * dt * Math.min(1, 0.25 + Math.abs(e))); return [yaw + s, Math.abs(e)]; };

  w.update = dt => {
    dt = Math.min(dt, 0.05); const p = body.get();
    if (!job) { body.set(p.x, p.z, p.yaw, 0); return; }
    if (job.kind === 'turn') {
      const [yaw, left] = steer(p.yaw, job.to, dt); body.set(p.x, p.z, yaw, 0);
      if (left < 0.02) { if (job.go) w.forward(0); else { const t = job.done; job = null; say(t || 'Ready', !!t); } } return;
    }
    if (job.kind === 'look') {
      // Look across the room and back before moving on.
      if (!job.facing) { const [yaw, left] = steer(p.yaw, job.yaw, dt); body.set(p.x, p.z, yaw, 0); job.facing = left < 0.05; return; }
      job.t += dt; body.set(p.x, p.z, job.yaw + Math.sin(Math.min(1, job.t / 4.2) * Math.PI * 2) * 0.95, 0);
      if (job.t > 4.4) nextStop(); return;
    }
    if (job.kind === 'climb') {
      job.d += SPEED * 0.75 * w.speed * dt; const a = alongPath(job.path, Math.min(job.len, job.d)), b = alongPath(job.path, Math.min(job.len, job.d + 0.4)), h = Math.hypot(b.x - a.x, b.z - a.z) > 0.05 ? Math.atan2(-(b.x - a.x), -(b.z - a.z)) : p.yaw;
      body.set(a.x, a.z, steer(p.yaw, h, dt)[0], 1);
      if (job.d >= job.len) { nav = null; job = null; say(storeyName(levelOf(env.layout())), true); if (touring) { queue = tourOrder(getNav(), [a.x, a.z]); nextStop(); } } return;
    }
    if (job.kind === 'ahead') {
      const v = SPEED * w.speed * dt, x = p.x - Math.sin(p.yaw) * v, z = p.z - Math.cos(p.yaw) * v, l = env.layout();
      const ahead = [p.x - Math.sin(p.yaw) * 1.1, p.z - Math.cos(p.yaw) * 1.1], door = doorsOnPath(l, [[p.x, p.z], ahead])[0];
      if (door && !env.isOpen(door.id)) { if (!job.wait) { job.wait = true; env.openDoor(door.id).then(() => { if (job) job.wait = false; }); } body.set(p.x, p.z, p.yaw, 0); return; }
      const c = clearance(getNav().obs, x, z); if (c < 0.3 && c < clearance(getNav().obs, p.x, p.z)) { job = null; say('Something is in the way. Say turn left or turn right.', true); return; }
      body.set(x, z, p.yaw, 1); if ((job.left -= v) <= 0) { job = null; say('Ready'); } return;
    }
    // Path: slow for corners and for doors that are still swinging open.
    const door = job.doors.find(q => q.d > job.d - 0.2 && q.d - job.d < 1.25 && !env.isOpen(q.id));
    if (door && !door.asked) { door.asked = true; env.openDoor(door.id); }
    const look = alongPath(job.path, Math.min(job.len, job.d + 0.45)), dx = look.x - p.x, dz = look.z - p.z, want = Math.hypot(dx, dz) > 0.05 ? Math.atan2(-dx, -dz) : p.yaw;
    const [yaw, off] = steer(p.yaw, want, dt), slow = Math.max(0, 1 - off / 1.2), hold = job.doors.some(q => q.opening || (!env.isOpen(q.id) && q.d > job.d && q.d - job.d < 0.75));
    const v = hold ? 0 : SPEED * w.speed * slow * Math.min(1, (job.len - job.d) * 2 + 0.25); job.d += v * dt;
    const q = alongPath(job.path, job.d); body.set(q.x, q.z, yaw, v / SPEED);
    if (job.d >= job.len - 0.01) { const { label, then } = job; if (then === 'climb') { job = { kind: 'climb', path: job.line, d: 0, len: pathLength(job.line) }; } else if (then === 'look') { job = { kind: 'look', t: 0, yaw: getNav().openHeading(q.x, q.z), facing: false }; say(label); } else { job = { kind: 'turn', to: getNav().openHeading(q.x, q.z), done: `This is the ${label}.` }; } }
  };
  w.end = () => { w.active = false; job = null; queue = []; };
  return w;
}

// Body adaptor for the visible person.
export function personBody(scene, at) {
  const p = createPerson(); scene.add(p.object); let s = { ...at }, phase = 0, amt = 0;
  return {
    person: p, get: () => s,
    set(x, z, yaw, moving) {
      phase += (Math.hypot(x - s.x, z - s.z) / STRIDE_M) * Math.PI * 2; amt += (Math.min(1, moving) - amt) * 0.12; s = { x, z, yaw };
      p.object.position.set(x, 0, z); p.object.rotation.y = yaw + Math.PI; posePerson(p, phase, amt);
    },
    remove() { scene.remove(p.object); p.object.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); },
  };
}
