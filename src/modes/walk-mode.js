import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { update as storeUpdate } from '../core/store.js';
import { buildWorldOctree, buildDoorOctree, resolveCapsule, buildObstacleObbs, fitTest } from '../three/colliders.js';
import { settlePiece } from '../core/geometry.js';
import { createWalker } from './auto-walk.js';
import { groundAt, entrySpot } from '../core/climb.js';
import { levelOf, storeyHeight, floors, storeyName } from '../core/storeys.js';
import { setAutoBar, setNoise, mountHud, unmountHud, setRoom, setPrompt, showInfo, showWalkCard, toast } from '../ui/hud.js';
import { mountMinimap, unmountMinimap, toggleMinimap, updateMinimap } from '../ui/minimap.js';
import { castTarget, clearHighlight, doInteract, promptFor } from './interactions.js';

// Constants (controls.md — use exactly).
const EYE_HEIGHT = 1.6, R = 0.30, CAP_START_Y = 0.35, CAP_END_Y = 1.40;
const WALK_SPEED = 1.6, FAST_SPEED = 3.2, ACCEL_DAMPING = 10;
const SUBSTEPS = 5, DT_CLAMP = 0.05, PITCH_LIMIT = 85;
const CARRY_DIST = 1.4, CARRY_FIT_HZ = 15;

// Carry emissive colours (oklch-matched to design tokens).
const FIT_GREEN = new THREE.Color(0x2f7d4f);
const FIT_RED   = new THREE.Color(0xb3261e);

let ctx = null, controls = null, worldOctree = null, doorOctree = null;
let capsule = null, velocity = null;
const keys = new Set();
let offLayout = null, offKeyDown = null, offKeyUp = null, onCanvasClick = null;
let _feet = 0, _eye = 0; // height of the walker's feet, and a smoothed copy for the camera
let _animating = false;
let _lastPose = null;

// ── Carry state ──────────────────────────────────────────────────────────────
let _carry = null; // { id, item, origPos, origRot, floorY } | null
let _fitOk = null; // last fitTest result
let _fitTimer = 0;
const _carryMats = new Map(); // mat -> { emissive: Color, i: number }

const up = new THREE.Vector3(0, 1, 0);

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function enter(context) {
  ctx = context;
  const { camera, canvas, materials } = ctx;

  camera.fov = 70; camera.updateProjectionMatrix();
  materials.ceiling.colorWrite = true; materials.ceiling.depthWrite = true; // ceilings visible in Walk

  controls = new PointerLockControls(camera, canvas);
  controls.minPolarAngle = THREE.MathUtils.degToRad(90 - PITCH_LIMIT);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(90 + PITCH_LIMIT);

  capsule = new Capsule(new THREE.Vector3(0, CAP_START_Y, 0), new THREE.Vector3(0, CAP_END_Y, 0), R);
  velocity = new THREE.Vector3();

  rebuildWorld();
  doorOctree = buildDoorOctree(ctx.house, ctx.furniture);

  // Return to where the user last stood, unless an edit put that spot outside every room.
  const spawn = ctx.layout().spawn || { x: 0, y: 0, yawDeg: 0 };
  const last = _lastPose && _lastPose.level === levelOf(ctx.layout()) && ctx.layout().rooms.some(r => pointInPoly(_lastPose.x, _lastPose.y, r.poly)) ? _lastPose : null;
  if (last) teleport(last.x, last.y, last.yawDeg, last.pitchDeg);
  else if (levelOf(ctx.layout())) { const p = entrySpot(ctx.layout()) || [spawn.x, spawn.y]; teleport(p[0], p[1], 0, 0); }
  else teleport(spawn.x, spawn.y, spawn.yawDeg || 0, 0);

  mountHud({ onWalkClick: () => controls.lock(), onAuto: () => ctx.onAuto?.(), onStop: () => { endAuto(); showWalkCard(true); } });
  mountMinimap(document.getElementById('viewport-wrap'), ctx.layout().walls);
  controls.addEventListener('lock', () => showWalkCard(false));
  controls.addEventListener('unlock', () => { clearHighlight(); showWalkCard(!_auto); });
  showWalkCard(true);

  const interactNow = () => {
    if (_animating || !document.pointerLockElement) return;
    _animating = true;
    Promise.resolve(doInteract(ctx.house, ctx.furniture, ctx.layout(), capsule, {
      getCapsule: () => capsule,
      onDoorOctreeRebuild: () => { doorOctree = buildDoorOctree(ctx.house, ctx.furniture); },
    })).catch(e => console.error('interact:', e)).finally(() => { _animating = false; });
  };

  offKeyDown = (e) => {
    if (isTextTarget(e.target)) return;
    keys.add(e.code);
    if (e.code === 'KeyE') interactNow();
    if (e.code === 'KeyG') handleG();
    if (e.code === 'KeyR' && _carry) rotateCarried();
    if (e.code === 'KeyT' && _carry) tiltCarried();
    if (e.code === 'KeyI') handleI();
    if (e.code === 'Escape' && _carry) { cancelCarry(); return; }
    if (e.code === 'KeyM') toggleMinimap();
    if (e.code === 'KeyP') { if (_auto) { endAuto(); showWalkCard(!document.pointerLockElement); } else ctx.onAuto?.(); }
    if (_auto && /^(Key[WASD]|Arrow)/.test(e.code)) endAuto();
  };
  offKeyUp = (e) => keys.delete(e.code);
  // While the auto walker is on, a click hands control back to the user.
  onCanvasClick = () => { if (_auto && !document.pointerLockElement) { endAuto(); controls.lock(); } else interactNow(); };
  window.addEventListener('keydown', offKeyDown);
  window.addEventListener('keyup', offKeyUp);
  ctx.canvas.addEventListener('click', onCanvasClick);

}

// Called by main after an in-place rebuild, with the new scene objects.
export function refresh({ house, furniture }) {
  if (!ctx) return;
  ctx.house = house; ctx.furniture = furniture;
  rebuildWorld();
  doorOctree = buildDoorOctree(ctx.house, ctx.furniture);
  _auto?.refresh();
  unmountMinimap();
  mountMinimap(document.getElementById('viewport-wrap'), ctx.layout().walls);
}

export function exit() {
  endAuto();
  if (_carry) endCarryCleanup(true);
  if (capsule && ctx) _lastPose = pos();
  if (ctx?.canvas) ctx.canvas.removeEventListener('click', onCanvasClick);
  if (controls) { controls.unlock?.(); controls.disconnect?.(); controls.dispose?.(); controls = null; }
  window.removeEventListener('keydown', offKeyDown);
  window.removeEventListener('keyup', offKeyUp);
  offLayout?.(); offLayout = null;
  keys.clear(); clearHighlight();
  unmountHud();
  unmountMinimap();
  ctx = null; worldOctree = null; doorOctree = null; capsule = null; velocity = null;
  _animating = false;
}

function rebuildWorld() { worldOctree = buildWorldOctree(ctx.house, ctx.furniture); }

function isTextTarget(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA'); }

// forward (camera look projected on the floor) and right (forward x up).
function basis(camera) {
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
  forward.normalize();
  const right = forward.clone().cross(up); // (-fz, 0, fx)
  return { forward, right };
}

// One physics step shared by the live loop and the deterministic debug move().
function stepPhysics(dt, f, r, fast) {
  const d = Math.min(dt, DT_CLAMP);
  const { forward, right } = basis(ctx.camera);
  const target = new THREE.Vector3().addScaledVector(forward, f).addScaledVector(right, r);
  if (target.lengthSq() > 0) target.normalize().multiplyScalar(fast ? FAST_SPEED : WALK_SPEED);
  const k = Math.min(1, ACCEL_DAMPING * d);
  velocity.x += (target.x - velocity.x) * k;
  velocity.z += (target.z - velocity.z) * k;
  velocity.y = 0;

  const h = d / SUBSTEPS;
  const octrees = [worldOctree, doorOctree];
  for (let i = 0; i < SUBSTEPS; i++) {
    const x = capsule.end.x, z = capsule.end.z;
    capsule.translate(velocity.clone().multiplyScalar(h));
    resolveCapsule(capsule, octrees);
    // Follow the ground up and down stairs; where there is none, slide along the edge.
    const l = ctx.layout(), nx = capsule.end.x, nz = capsule.end.z; let g = groundAt(l, nx, nz, _feet), at = [nx, nz];
    if (g === null) for (const p of [[nx, z], [x, nz], [x, z]]) { g = groundAt(l, ...p, _feet); at = p; if (g !== null) break; }
    placeBody(at[0], at[1], g ?? _feet);
  }
  settleHeight(d);
}

function placeBody(x, z, feet) { _feet = feet; capsule.start.set(x, feet + CAP_START_Y, z); capsule.end.set(x, feet + CAP_END_Y, z); }

// Ease the eyes after the feet and hand over to the next floor at the head of the stairs.
function settleHeight(dt) {
  _eye += (_feet - _eye) * Math.min(1, 12 * dt);
  const l = ctx.layout(), S = storeyHeight(l), k = levelOf(l), up = _feet > S - 0.03 && floors(l).some(f => f.level === k + 1), down = k > 0 && _feet < -0.25;
  if (up || down) {
    if (_carry) { cancelCarry(); toast('Put back: furniture cannot be carried over the stairs'); }
    const s = up ? -S : S; _eye += s; placeBody(capsule.end.x, capsule.end.z, _feet + s); ctx.switchLevel?.(k + (up ? 1 : -1));
  }
  ctx.camera.position.set(capsule.end.x, _eye + EYE_HEIGHT, capsule.end.z);
}

export function update(dt) {
  if (!ctx) return;
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (_auto) _auto.update(dt); else stepPhysics(dt, f, r, fast);
  updateRoomLabel();
  { const p = pos(); updateMinimap(p, p.yawDeg); }
  if (_carry) {
    updateCarry(dt);
  } else if (document.pointerLockElement) {
    const target = castTarget(ctx.camera, ctx.house, ctx.furniture, ctx.layout());
    const p = promptFor(target, ctx.house, ctx.furniture, ctx.layout());
    setPrompt(p?.action, p?.sub);
  }
}

function updateRoomLabel() {
  const l = ctx.layout();
  const x = capsule.end.x, y = capsule.end.z;
  let room = 'Outside';
  for (const rm of l.rooms) if (pointInPoly(x, y, rm.poly)) { room = rm.name; break; }
  setRoom(`${room}${floors(l).length > 1 ? ' . ' + storeyName(levelOf(l)) : ''} . ${ctx.getTime()}`);
  const db = ctx.noiseAt?.(x, y); if (db) setNoise(db);
}

// ── Carry system ──────────────────────────────────────────────────────────────

function handleG() {
  if (!document.pointerLockElement) return;
  if (_carry) { drop(); return; }
  const target = castTarget(ctx.camera, ctx.house, ctx.furniture, ctx.layout());
  if (target?.kind === 'furniture') grab(target.id);
}

function handleI() {
  if (!document.pointerLockElement && !_carry) return;
  const target = _carry
    ? { id: _carry.id }
    : castTarget(ctx.camera, ctx.house, ctx.furniture, ctx.layout());
  if (!target) return;
  const item = ctx.furniture.items.get(target.id);
  if (!item) return;
  const c = item.catalog;
  if (!c) return;
  const [w, h, d] = c.size;
  const partsStr = c.parts?.length ? `<br>Parts: ${c.parts.map(p => p.name).join(', ')}` : '';
  showInfo(`<b>${c.label}</b> · ${c.type}<br>${w}×${h}×${d} m${partsStr}<br>Model: Kenney Furniture Kit (CC0)`);
}

export function grab(id) {
  if (!ctx) return { ok: false, reason: 'Not in walk mode' };
  const item = ctx.furniture.items.get(id);
  if (!item) return { ok: false, reason: 'Unknown item ' + id };
  const c = item.catalog;
  if (!c || c.mount !== 'floor' || c.noCollide) return { ok: false, reason: 'Cannot carry this item' };
  if (_carry) cancelCarry();

  item.object.updateMatrixWorld(true);
  const camYaw = new THREE.Euler().setFromQuaternion(ctx.camera.quaternion, 'YXZ').y;
  _carry = {
    id, item,
    origPos: item.object.position.clone(),
    origRot: item.object.rotation.clone(),
    floorY: item.object.position.y,
    yawOffset: item.object.rotation.y - camYaw, // maintain relative rotation as camera turns
    rx: item.object.rotation.x,
  };
  item.isCarried = true;

  item.object.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      m.userData._savedTransparent = m.transparent;
      m.userData._savedOpacity = m.opacity;
      m.transparent = true; m.opacity = 0.85;
    }
  });

  rebuildWorld(); // exclude carried item from world octree
  _fitTimer = 0; _fitOk = null;
  return { ok: true };
}

export function drop() {
  if (!_carry) return { ok: false, reason: 'Not carrying anything' };
  runFitTest();
  if (!_fitOk?.ok) {
    toast('Blocked by ' + (_fitOk?.blockers?.[0] || 'obstacle'));
    return { ok: false, blockers: _fitOk?.blockers || [] };
  }

  const { item, id } = _carry;
  const nx = item.object.position.x, ny = item.object.position.y, nz = item.object.position.z;
  const rx = item.object.rotation.x, ry = item.object.rotation.y, rz = item.object.rotation.z;

  endCarryCleanup(false);

  storeUpdate(l => {
    const e = l.furniture.find(x => x.id === id);
    if (e) {
      e.x = nx; e.y = nz; e.elev = ny;
      e.rot = [
        THREE.MathUtils.radToDeg(rx),
        THREE.MathUtils.radToDeg(ry),
        THREE.MathUtils.radToDeg(rz),
      ];
    }
  }, '');

  return { ok: true };
}

function cancelCarry() {
  if (!_carry) return;
  endCarryCleanup(true);
  rebuildWorld();
}

function endCarryCleanup(restore) {
  const { item } = _carry;
  for (const [m, s] of _carryMats) { m.emissive.copy(s.emissive); m.emissiveIntensity = s.i; }
  _carryMats.clear();
  item.object.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      m.transparent = m.userData._savedTransparent ?? false;
      m.opacity = m.userData._savedOpacity ?? 1;
    }
  });
  if (restore) {
    item.object.position.copy(_carry.origPos);
    item.object.rotation.copy(_carry.origRot);
    item.object.updateMatrixWorld(true);
  }
  item.isCarried = false;
  _carry = null; _fitOk = null;
}

function setCarryEmissive(color, intensity) {
  if (!_carry) return;
  _carry.item.object.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!_carryMats.has(m)) _carryMats.set(m, { emissive: m.emissive.clone(), i: m.emissiveIntensity });
      m.emissive.copy(color); m.emissiveIntensity = intensity;
    }
  });
}

function runFitTest() {
  if (!_carry || !ctx) return;
  const { item, id } = _carry;
  const obstacles = buildObstacleObbs(ctx.layout(), ctx.house, ctx.furniture, id);
  _fitOk = fitTest(item.object, item.catalog.size, obstacles);
  if (_fitOk.ok) {
    setCarryEmissive(FIT_GREEN, 0.35);
    setPrompt('G  Drop', '');
  } else {
    setCarryEmissive(FIT_RED, 0.6);
    setPrompt('G  Drop', 'Blocked by ' + _fitOk.blockers[0]);
  }
}

function rotateCarried() {
  if (!_carry) return;
  _carry.yawOffset += Math.PI / 2;
  applyCarryPose();
  settlePiece(_carry.item.object, _carry.item.catalog.size);
  _carry.floorY = _carry.item.object.position.y;
}

function tiltCarried() {
  if (!_carry) return;
  _carry.rx = Math.abs(_carry.rx - Math.PI / 2) < 0.1 ? 0 : Math.PI / 2;
  applyCarryPose();
  settlePiece(_carry.item.object, _carry.item.catalog.size);
  _carry.floorY = _carry.item.object.position.y;
}

function applyCarryPose() {
  const { item } = _carry;
  const camYaw = new THREE.Euler().setFromQuaternion(ctx.camera.quaternion, 'YXZ').y;
  item.object.rotation.y = camYaw + _carry.yawOffset;
  item.object.rotation.x = _carry.rx;
  item.object.updateMatrixWorld(true);
}

function updateCarry(dt) {
  const { item } = _carry;
  const { forward } = basis(ctx.camera);
  item.object.position.set(
    capsule.end.x + forward.x * CARRY_DIST,
    _carry.floorY,
    capsule.end.z + forward.z * CARRY_DIST,
  );
  applyCarryPose();

  _fitTimer -= dt;
  if (_fitTimer <= 0) {
    _fitTimer = 1 / CARRY_FIT_HZ;
    runFitTest();
  }
}

// ── Auto walker ───────────────────────────────────────────────────────────
let _auto = null;
export const getAuto = () => _auto;
export function startAuto(env) {
  if (!ctx) return null;
  if (_auto) return _auto;
  if (_carry) cancelCarry();
  const body = {
    get: () => { const e = new THREE.Euler().setFromQuaternion(ctx.camera.quaternion, 'YXZ'); return { x: capsule.end.x, z: capsule.end.z, yaw: e.y, pitch: e.x }; },
    set: (x, z, yaw) => {
      const e = new THREE.Euler().setFromQuaternion(ctx.camera.quaternion, 'YXZ');
      placeBody(x, z, groundAt(ctx.layout(), x, z, _feet) ?? _feet); velocity.set(0, 0, 0); settleHeight(1 / 60);
      ctx.camera.quaternion.setFromEuler(e.set(e.x * 0.94 - 0.004, yaw, 0, 'YXZ')); // look slightly down, level out slowly
    },
  };
  _auto = createWalker(body, env);
  showWalkCard(false); setAutoBar('Auto walk');
  return _auto;
}
export function endAuto() { if (!_auto) return; _auto.end(); _auto = null; setAutoBar(null); }

// ── Debug API ──────────────────────────────────────────────────────────────
export function teleport(x, y, yawDeg = 0, pitchDeg = 0) {
  _eye = 0; placeBody(x, y, 0);
  velocity.set(0, 0, 0);
  ctx.camera.position.set(x, EYE_HEIGHT, y);
  const pitch = THREE.MathUtils.clamp(pitchDeg, -PITCH_LIMIT, PITCH_LIMIT);
  ctx.camera.quaternion.setFromEuler(
    new THREE.Euler(THREE.MathUtils.degToRad(pitch), THREE.MathUtils.degToRad(yawDeg), 0, 'YXZ'));
  updateRoomLabel();
  return pos();
}

export function pos() {
  const e = new THREE.Euler().setFromQuaternion(ctx.camera.quaternion, 'YXZ');
  return {
    x: capsule.end.x, y: capsule.end.z, feet: _feet, level: levelOf(ctx.layout()),
    yawDeg: THREE.MathUtils.radToDeg(e.y), pitchDeg: THREE.MathUtils.radToDeg(e.x),
  };
}

// Simulate held keys at a fixed 60 Hz (same velocity code as the live loop).
export function simulateMove(f, r, seconds) {
  const ticks = Math.round(seconds * 60);
  for (let i = 0; i < ticks; i++) stepPhysics(1 / 60, f, r, false);
  updateRoomLabel();
  return pos();
}

// Turn on the spot without moving (used by the automatic walk-through test).
export function face(yawDeg) { ctx.camera.quaternion.setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(yawDeg), 0, 'YXZ')); }

export function getWalkCapsule() { return capsule; }
export function notifyDoorOctreeDirty() {
  if (ctx) doorOctree = buildDoorOctree(ctx.house, ctx.furniture);
}

export { toast };
