import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { on } from '../core/bus.js';
import { buildWorldOctree, buildDoorOctree, resolveCapsule } from '../three/colliders.js';
import { mountHud, unmountHud, setRoom, setPrompt, showWalkCard, toast } from '../ui/hud.js';
import { castTarget, clearHighlight, doInteract, promptFor } from './interactions.js';

// Constants (controls.md — use exactly).
const EYE_HEIGHT = 1.6, R = 0.30, CAP_START_Y = 0.35, CAP_END_Y = 1.40;
const WALK_SPEED = 1.6, FAST_SPEED = 3.2, ACCEL_DAMPING = 10;
const SUBSTEPS = 5, DT_CLAMP = 0.05, PITCH_LIMIT = 85;

let ctx = null, controls = null, worldOctree = null, doorOctree = null;
let capsule = null, velocity = null;
const keys = new Set();
let offLayout = null, offKeyDown = null, offKeyUp = null, onCanvasClick = null;
let _animating = false;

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

  const spawn = ctx.layout().spawn || { x: 0, y: 0, yawDeg: 0 };
  teleport(spawn.x, spawn.y, spawn.yawDeg || 0, 0);

  mountHud({ onWalkClick: () => controls.lock() });
  controls.addEventListener('lock', () => showWalkCard(false));
  controls.addEventListener('unlock', () => { clearHighlight(); showWalkCard(true); });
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
  };
  offKeyUp = (e) => keys.delete(e.code);
  onCanvasClick = () => interactNow();
  window.addEventListener('keydown', offKeyDown);
  window.addEventListener('keyup', offKeyUp);
  ctx.canvas.addEventListener('click', onCanvasClick);

  // worldOctree rebuilds on layout:changed only.
  offLayout = on('layout:changed', () => { if (ctx) { rebuildWorld(); doorOctree = buildDoorOctree(ctx.house, ctx.furniture); } });
}

export function exit() {
  if (ctx?.canvas) ctx.canvas.removeEventListener('click', onCanvasClick);
  if (controls) { controls.unlock?.(); controls.disconnect?.(); controls.dispose?.(); controls = null; }
  window.removeEventListener('keydown', offKeyDown);
  window.removeEventListener('keyup', offKeyUp);
  offLayout?.(); offLayout = null;
  keys.clear(); clearHighlight();
  unmountHud();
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
    capsule.translate(velocity.clone().multiplyScalar(h));
    resolveCapsule(capsule, octrees);
  }
  ctx.camera.position.set(capsule.end.x, EYE_HEIGHT, capsule.end.z);
}

export function update(dt) {
  if (!ctx) return;
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
  stepPhysics(dt, f, r, fast);
  updateRoomLabel();
  if (document.pointerLockElement) {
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
  setRoom(`${room} . ${ctx.getTime()}`);
}

// ── Debug API ──────────────────────────────────────────────────────────────
export function teleport(x, y, yawDeg = 0, pitchDeg = 0) {
  capsule.start.set(x, CAP_START_Y, y);
  capsule.end.set(x, CAP_END_Y, y);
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
    x: capsule.end.x, y: capsule.end.z,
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

export function getWalkCapsule() { return capsule; }
export function notifyDoorOctreeDirty() {
  if (ctx) doorOctree = buildDoorOctree(ctx.house, ctx.furniture);
}

export { toast };
