import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { on, emit } from '../core/bus.js';
import { update as storeUpdate, undo, redo } from '../core/store.js';
import { nextId } from '../core/schema.js';
import { settlePiece, obbFromObject, wallFrame } from '../core/geometry.js';
import { clearGap } from '../core/door-model.js';
import { buildObstacleObbs, fitTest } from '../three/colliders.js';
import { applyView, listViews } from '../three/views.js';
import { setInspector, setRail, setViewSwitcher, showDaylightPanel, showAbout, showResultCallout } from '../ui/shell.js';
import { mountSunPanel } from '../ui/sun-panel.js';
import { mountFurniturePanel, showCatalogModal } from '../ui/furniture-panel.js';
import { Footprints16, MousePointer16, Sofa16, Lightbulb16, Scan16, CircleHelp16, Roofing16 } from '../ui/icons.js';
import { setRay, pickStructure, structureObjects, boxOf, startDrag, moveDrag, dragOp } from './design-pick.js';
import { wallPanel, openingPanel, roomPanel, housePanel, elementList } from '../ui/structure-panel.js';
import { entryFor } from '../three/assets.js';

// Design constants (controls.md)
const SNAP_TRANSLATE = 0.05, SNAP_ROTATE_DEG = 15, SNAP_SCALE = 0.05;
const FIT_GREEN = new THREE.Color(0x2f7d4f), FIT_RED = new THREE.Color(0xb3261e);


const DESIGN_RAIL = [
  { id: 'select',        label: 'Select',       icon: MousePointer16, active: true },
  { id: 'add-furniture', label: 'Add furniture', icon: Sofa16 },
  { id: 'add-light',     label: 'Add light',     icon: Lightbulb16 },
  { id: 'fit-test',      label: 'Fit test  F',   icon: Scan16 },
  { id: 'person',        label: 'Walk a person through', icon: Footprints16 },
  { id: 'toggle-roof',   label: 'Toggle roof  R', icon: Roofing16 },
  { id: 'help',          label: 'Help',          icon: CircleHelp16, bottom: true },
];

let _ctx = null, _orbit = null, _tfCtrl = null, _helper = null;
let _outline = null, _railOff = null, _viewOff = null, _lastView = 'iso';
let _selectedId = null, _panel = null;
let _altHeld = false, _dragOrigY = 0, _fitOn = false, _fitTimer = 0;
let _addLightMode = false;
let _struct = null, _structBox = null, _drag = null, _suppressClick = false;
const _fitBlockerLines = [];
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// LineSegments box wireframe from an OBB — for highlighting blocking obstacles.
function obbLineHelper(obb, color) {
  const { halfSize, center, rotation: m3 } = obb;
  const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(halfSize.x * 2, halfSize.y * 2, halfSize.z * 2));
  const mat = new THREE.LineBasicMaterial({ color, depthTest: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.matrixAutoUpdate = false;
  const e = m3.elements; // column-major Matrix3 → row-major Matrix4
  lines.matrix.set(e[0], e[3], e[6], center.x, e[1], e[4], e[7], center.y, e[2], e[5], e[8], center.z, 0, 0, 0, 1);
  return lines;
}

function clearFitOutlines() {
  while (_fitBlockerLines.length) {
    const l = _fitBlockerLines.pop();
    _ctx?.scene?.remove(l);
    l.geometry.dispose();
    l.material.dispose();
  }
}

function drawFitOutlines(blockerIds, obstacles) {
  clearFitOutlines();
  if (!_ctx?.scene) return;
  for (const bid of blockerIds) {
    for (const obs of obstacles.filter(o => o.id === bid)) {
      const lines = obbLineHelper(obs.obb, 0xb3261e);
      _ctx.scene.add(lines);
      _fitBlockerLines.push(lines);
    }
  }
}

function viewSwitcherItems(layout, activeId) {
  const rooms = listViews(layout).filter(v => !['iso', 'top', 'front'].includes(v));
  const items = [{ id: 'iso', label: 'Iso' }, { id: 'top', label: 'Top' }, { id: 'front', label: 'Front' }];
  if (rooms.length) { items.push('sep'); rooms.forEach(r => items.push({ id: r, label: r[0].toUpperCase() + r.slice(1) })); }
  return { items, activeId: activeId || 'iso' };
}

export function enter(ctx) {
  _ctx = ctx;
  const { camera, canvas, scene } = ctx;

  _orbit = new OrbitControls(camera, canvas);
  _orbit.enableDamping = true; _orbit.dampingFactor = 0.08;
  _orbit.maxPolarAngle = THREE.MathUtils.degToRad(89);
  _orbit.target.set(ctx.house.bounds.cx, 0, ctx.house.bounds.cy);
  _orbit.update();

  _tfCtrl = new TransformControls(camera, canvas);
  _tfCtrl.setTranslationSnap(SNAP_TRANSLATE);
  _tfCtrl.setRotationSnap(THREE.MathUtils.degToRad(SNAP_ROTATE_DEG));
  _tfCtrl.setScaleSnap(SNAP_SCALE);
  _helper = _tfCtrl.getHelper();
  scene.add(_helper);

  _outline = new THREE.BoxHelper(undefined, 0xffffff);
  _outline.visible = false;
  scene.add(_outline);
  _structBox = new THREE.Box3Helper(new THREE.Box3(), 0xffb020);
  _structBox.visible = false;
  scene.add(_structBox);

  _tfCtrl.addEventListener('dragging-changed', e => { _orbit.enabled = !e.value; });
  _tfCtrl.addEventListener('mouseDown', () => { if (_selectedId) _dragOrigY = _ctx.furniture.items.get(_selectedId)?.object.position.y ?? 0; });
  _tfCtrl.addEventListener('change', () => {
    const item = _selectedId ? _ctx.furniture.items.get(_selectedId) : null;
    if (!item) return;
    // Only pin Y while the user is actively dragging; never on the initial attach-fired change.
    if (!_altHeld && _tfCtrl.mode === 'translate' && _tfCtrl.dragging) item.object.position.y = _dragOrigY;
    item.object.updateMatrix();
    _outline.setFromObject(item.object);
    _panel?.update(item.object);
  });
  _tfCtrl.addEventListener('mouseUp', () => commitTransform());

  const { items, activeId } = viewSwitcherItems(ctx.layout(), _lastView);
  setViewSwitcher(items, activeId);

  _viewOff = on('view:request', id => {
    const ok = applyView(id, camera, _orbit, ctx.layout(), { animate: true });
    if (ok) { _lastView = id; setViewSwitcher(viewSwitcherItems(ctx.layout(), id).items, id); }
  });

  setRail(DESIGN_RAIL);
  _railOff = on('rail:action', id => {
    if (id === 'help') { showAbout(); return; }
    if (id === 'add-furniture') showCatalogModal(ctx.catalog, (type) => _addItem(type));
    if (id === 'add-light') { _addLightMode = true; canvas.style.cursor = 'crosshair'; }
    if (id === 'fit-test') toggleFitTest();
    if (id === 'select') { _addLightMode = false; canvas.style.cursor = ''; }
    if (id === 'toggle-roof') toggleRoof();
    if (id === 'person') ctx.onPerson?.();
  });

  canvas.addEventListener('click', _onCanvasClick);
  canvas.addEventListener('pointerdown', _onPointerDown);
  canvas.addEventListener('pointermove', _onPointerMove);
  window.addEventListener('pointerup', _onPointerUp);
  window.addEventListener('keydown', _onKeyDown);
  window.addEventListener('keyup', _onKeyUp);

  showDaylightPanel(true);
  mountSunPanel({ onTimeChange: hhmm => emit('sun:changed', hhmm) });
  showHome();
}

function toggleRoof() {
  const vis = !(_ctx.house?.roofMeshes?.[0]?.visible ?? true);
  _ctx.setRoofShown?.(vis);
  const btn = document.querySelector('[data-rail-btn="toggle-roof"]');
  if (btn) btn.setAttribute('data-variant', vis ? 'ghost' : 'outline');
}

// Run a structural edit; the scene is rebuilt in place and the selection kept.
function run(ops) { _ctx?.runOps?.(ops, 'design:edit'); }

// Inspector when nothing is selected: house-wide settings and the element list.
function showHome() {
  if (!_ctx) return;
  const l = _ctx.layout();
  const wrap = document.createElement('div');
  wrap.className = 'flex flex-col gap-3';
  wrap.appendChild(housePanel(l, run, _ctx.noiseState));
  wrap.appendChild(elementList(l, pickFromList, t => entryFor(t)?.label || t));
  setInspector(wrap);
}

function pickFromList(sel) {
  if (sel.kind === 'furniture') { select(sel.id); return; }
  if (sel.kind === 'light') { showResultCallout('Lights are switched in Walk mode or by the assistant'); return; }
  selectStructure(sel);
}

export function selectStructure(sel) {
  if (!_ctx) return null;
  if (_selectedId) deselect();
  _struct = sel;
  const objs = structureObjects(sel, _ctx.house);
  if (objs.length) { _structBox.box.copy(boxOf(objs)); _structBox.visible = true; } else _structBox.visible = false;
  const l = _ctx.layout();
  const back = document.createElement('button');
  back.className = 'btn'; back.dataset.variant = 'ghost'; back.dataset.size = 'sm';
  back.textContent = 'All elements';
  back.addEventListener('click', () => deselect());
  let panel;
  if (sel.kind === 'wall') panel = wallPanel(l, sel.id, run);
  else if (sel.kind === 'opening') panel = openingPanel(l, sel.id, run);
  else if (sel.kind === 'room') panel = roomPanel(l, sel.id, run);
  else panel = housePanel(l, run, _ctx.noiseState);
  const wrap = document.createElement('div');
  wrap.className = 'flex flex-col gap-3';
  wrap.append(back, panel);
  setInspector(wrap);
  return sel;
}

// Called by main after an in-place rebuild: keep the same selection on the new objects.
export function refresh({ house, furniture }) {
  if (!_ctx) return;
  _ctx.house = house; _ctx.furniture = furniture;
  if (_selectedId) {
    const id = _selectedId;
    if (furniture.items.has(id)) { _selectedId = null; select(id); }
    else deselect();
  } else if (_struct) {
    const l = _ctx.layout();
    const exists = _struct.kind === 'roof' || (_struct.kind === 'wall' ? l.walls : _struct.kind === 'room' ? l.rooms : l.openings).some(x => x.id === _struct.id);
    if (exists) selectStructure(_struct); else deselect();
  } else showHome();
  setViewSwitcher(viewSwitcherItems(l2(), _lastView).items, _lastView);
}
const l2 = () => _ctx.layout();

function _onPointerDown(e) {
  if (!_ctx || e.button !== 0 || !_struct || _tfCtrl?.dragging) return;
  const ray = setRay(e, _ctx.canvas, _ctx.camera);
  const hit = pickStructure(ray, _ctx.house);
  if (!hit || hit.kind !== _struct.kind || hit.id !== _struct.id) return;
  _drag = startDrag(_struct, _ctx.layout(), _ctx.house, hit.point);
  if (_drag) _orbit.enabled = false;
}

function _onPointerMove(e) {
  if (!_drag || !_ctx) return;
  moveDrag(_drag, setRay(e, _ctx.canvas, _ctx.camera));
  _structBox.box.copy(boxOf(structureObjects(_struct, _ctx.house)));
}

function _onPointerUp() {
  if (!_drag) return;
  const op = dragOp(_drag);
  _drag = null;
  if (_orbit) _orbit.enabled = true;
  if (op) { _suppressClick = true; run([op]); }
}

export function exit() {
  if (_selectedId) deselect();
  clearFitOutlines();
  _railOff?.(); _viewOff?.();
  _tfCtrl?.dispose?.(); _orbit?.dispose();
  _ctx?.canvas.removeEventListener('click', _onCanvasClick);
  _ctx?.canvas.removeEventListener('pointerdown', _onPointerDown);
  _ctx?.canvas.removeEventListener('pointermove', _onPointerMove);
  window.removeEventListener('pointerup', _onPointerUp);
  if (_structBox && _ctx?.scene) { _ctx.scene.remove(_structBox); _structBox.dispose?.(); }
  _struct = null; _drag = null;
  window.removeEventListener('keydown', _onKeyDown);
  window.removeEventListener('keyup', _onKeyUp);
  if (_outline && _ctx?.scene) _ctx.scene.remove(_outline);
  if (_helper && _ctx?.scene) _ctx.scene.remove(_helper);
  showDaylightPanel(false); setViewSwitcher([], '');
  _ctx = null; _orbit = null; _tfCtrl = null; _helper = null; _outline = null;
  _railOff = null; _viewOff = null; _selectedId = null; _panel = null; _fitOn = false;
}

function _onCanvasClick(e) {
  if (!_ctx || e.button !== 0) return;
  if (_suppressClick) { _suppressClick = false; return; }
  if (_addLightMode) { _clickAddLight(e); return; }
  const hit = _raycastFurniture(e);
  const sHit = pickStructure(setRay(e, _ctx.canvas, _ctx.camera), _ctx.house);
  if (hit && (!sHit || hit.distance <= sHit.distance + 0.01)) select(hit.item.id);
  else if (sHit) selectStructure({ kind: sHit.kind, id: sHit.id });
  else deselect();
}

function _onKeyDown(e) {
  if (!_ctx) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  _altHeld = e.altKey;
  if (e.code === 'KeyT') _tfCtrl?.setMode('translate');
  if (e.code === 'KeyR') _tfCtrl?.setMode('rotate');
  if (e.code === 'KeyS') _tfCtrl?.setMode('scale');
  if (e.code === 'KeyQ') _tfCtrl && (_tfCtrl.space = _tfCtrl.space === 'world' ? 'local' : 'world');
  if (e.code === 'KeyG') toggleSnap();
  if (e.code === 'KeyF') toggleFitTest();
  if (e.code === 'Escape') deselect();
  if (_struct && !_selectedId && (e.code === 'Delete' || e.code === 'Backspace')) {
    if (_struct.kind === 'opening') run([{ op: 'removeOpening', id: _struct.id }]);
    return;
  }
  if (e.code === 'KeyU' && _selectedId) toggleUpright();
  if (e.code === 'KeyC' && _selectedId) centreInDoorway();
  if ((e.code === 'Delete' || e.code === 'Backspace') && _selectedId) deleteSelected();
  if (e.ctrlKey && e.code === 'KeyD') { e.preventDefault(); duplicateSelected(); }
  if (e.ctrlKey && !e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); undo(); }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); redo(); }
}

function _onKeyUp(e) { _altHeld = e.altKey; }

export function getControls() { return _orbit; }

export function update(dt) {
  if (!_ctx || !_orbit) return;
  _orbit.update();
  _tfCtrl?.update?.();
  const H = _ctx.layout().defaults.wallHeight;
  _ctx.materials.ceiling.colorWrite = _ctx.camera.position.y <= H;
  _ctx.materials.ceiling.depthWrite = _ctx.camera.position.y <= H;
  if (_fitOn && _selectedId) {
    _fitTimer -= dt;
    if (_fitTimer <= 0) { _fitTimer = 1 / 15; _runFitTest(); }
  }
  if (_selectedId) _outline.setFromObject(_ctx.furniture.items.get(_selectedId)?.object ?? new THREE.Object3D());
}

export function select(id) {
  if (!_ctx) return null;
  const item = _ctx.furniture.items.get(id);
  if (!item) return null;
  if (_selectedId && _selectedId !== id) deselect();
  if (_struct) { _struct = null; _structBox.visible = false; }
  _selectedId = id;
  _dragOrigY = item.object.position.y; // capture real Y before attach fires a change event

  const hasParts = !!(item.catalog?.parts?.length);
  _tfCtrl.attach(item.object);
  if (hasParts) _tfCtrl.setMode('translate'); // scale is uniform-only for items with parts; default translate
  _outline.setFromObject(item.object);
  _outline.visible = true;

  _panel = mountFurniturePanel(document.getElementById('inspector'), {
    item, furniture: _ctx.furniture, layout: _ctx.layout(),
    onCommit: () => commitTransform(),
    onDelete: () => deleteSelected(),
    onDuplicate: () => duplicateSelected(),
    onCentreInDoorway: () => centreInDoorway(),
  });
  return { id, type: item.type, label: item.catalog?.label };
}

export function deselect() {
  _tfCtrl?.detach();
  if (_outline) _outline.visible = false;
  _selectedId = null; _panel = null;
  _struct = null; if (_structBox) _structBox.visible = false;
  if (_ctx) showHome();
  showResultCallout(null);
  clearFitOutlines();
}

function commitTransform() {
  if (!_selectedId || !_ctx) return;
  const item = _ctx.furniture.items.get(_selectedId);
  if (!item) return;
  const o = item.object;
  storeUpdate(l => {
    const e = l.furniture.find(x => x.id === _selectedId);
    if (!e) return;
    e.x = o.position.x; e.y = o.position.z; e.elev = o.position.y;
    e.rot = [THREE.MathUtils.radToDeg(o.rotation.x), THREE.MathUtils.radToDeg(o.rotation.y), THREE.MathUtils.radToDeg(o.rotation.z)];
    e.scale = [o.scale.x, o.scale.y, o.scale.z];
  }, '');
}

function toggleSnap() {
  if (!_tfCtrl) return;
  const on2 = _tfCtrl.translationSnap === null;
  _tfCtrl.setTranslationSnap(on2 ? SNAP_TRANSLATE : null);
  _tfCtrl.setRotationSnap(on2 ? THREE.MathUtils.degToRad(SNAP_ROTATE_DEG) : null);
  _tfCtrl.setScaleSnap(on2 ? SNAP_SCALE : null);
}

function toggleFitTest() {
  _fitOn = !_fitOn;
  if (!_fitOn) {
    showResultCallout(null);
    clearFitOutlines();
    _panel?.setFitResult(null, true);
  } else if (_selectedId) {
    _runFitTest();
  }
}

function _runFitTest() {
  if (!_selectedId || !_ctx) return;
  const item = _ctx.furniture.items.get(_selectedId);
  if (!item || !item.catalog?.size) return;
  const obs = buildObstacleObbs(_ctx.layout(), _ctx.house, _ctx.furniture, _selectedId);
  const result = fitTest(item.object, item.catalog.size, obs);
  const color = result.ok ? FIT_GREEN : FIT_RED;
  item.object.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.emissive.copy(color); m.emissiveIntensity = result.ok ? 0.35 : 0.6; } });
  if (result.ok) drawFitOutlines([], obs);
  else drawFitOutlines(result.blockers, obs);
  const msg = result.ok
    ? (result.clearance >= 0.10 ? 'Fits' : `Fits, ${(result.clearance * 100).toFixed(0)} cm to spare`)
    : 'Blocked by ' + result.blockers.join(', ');
  showResultCallout(msg);
  _panel?.setFitResult(msg, result.ok);
}

function toggleUpright() {
  const item = _ctx?.furniture.items.get(_selectedId);
  if (!item) return;
  const wasUpright = Math.abs(item.object.rotation.x - Math.PI / 2) < 0.1;
  item.object.rotation.x = wasUpright ? 0 : Math.PI / 2;
  if (item.catalog?.size) settlePiece(item.object, item.catalog.size);
  item.object.updateMatrix();
  commitTransform();
}

export function centreInDoorway(doorId) {
  if (!_selectedId || !_ctx) return { ok: false };
  const item = _ctx.furniture.items.get(_selectedId);
  const size = item?.catalog?.size;
  if (!item || !size) return { ok: false };
  const layout = _ctx.layout();

  // Find target opening: explicit id, or nearest door within 2 m of the item's OBB centre.
  let opening;
  if (doorId) {
    opening = layout.openings.find(o => o.id === doorId && o.kind === 'door');
  } else {
    const ic = obbFromObject(item.object, size).center;
    let bestDist = 2.0;
    for (const o of layout.openings.filter(op => op.kind === 'door')) {
      const wall = layout.walls.find(w => w.id === o.wall);
      const f = wallFrame(wall);
      const dist = Math.hypot(ic.x - (f.ax + f.ux * o.offset), ic.z - (f.az + f.uz * o.offset));
      if (dist < bestDist) { opening = o; bestDist = dist; }
    }
  }
  if (!opening) { showResultCallout('No door within 2 m'); return { ok: false }; }

  const wall = layout.walls.find(w => w.id === opening.wall);
  const wallAngle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
  const gap = clearGap(wall, opening);
  item.object.rotation.order = 'YXZ';
  item.object.rotation.y = -wallAngle + Math.PI / 2;
  settlePiece(item.object, size, gap.center[0], gap.center[1]);
  item.object.updateMatrix();
  if (_outline) _outline.setFromObject(item.object);
  _panel?.update(item.object);
  commitTransform();
  return { ok: true, doorId: opening.id };
}

function deleteSelected() {
  if (!_selectedId) return;
  const id = _selectedId;
  deselect();
  storeUpdate(l => { l.furniture = l.furniture.filter(x => x.id !== id); }, 'delete');
}

function duplicateSelected() {
  if (!_selectedId) return;
  storeUpdate(l => {
    const src = l.furniture.find(x => x.id === _selectedId);
    if (!src) return;
    const clone = { ...structuredClone(src), id: nextId(l, 'F') };
    clone.x += 0.3; clone.y += 0.3;
    l.furniture.push(clone);
  }, 'duplicate');
}

function _addItem(type) {
  if (!_ctx) return;
  const { cx, cy } = _ctx.house.bounds;
  storeUpdate(l => {
    const id = nextId(l, 'F');
    const entry = { id, type, x: cx, y: cy, elev: 0, rot: [0, 0, 0], scale: [1, 1, 1] };
    if (type.startsWith('prim_')) entry.state = { material: 'wood' };
    l.furniture.push(entry);
  }, 'add');
}

function _clickAddLight(e) {
  if (!_ctx) return;
  const r = new THREE.Raycaster();
  const rect = _ctx.canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  r.setFromCamera(ndc, _ctx.camera);
  const pt = new THREE.Vector3();
  r.ray.intersectPlane(_floorPlane, pt);
  storeUpdate(l => {
    const id = nextId(l, 'L');
    const H = l.defaults.wallHeight;
    l.lights.push({ id, x: pt.x, y: pt.z, height: H, on: true, intensity: 15, color: '#ffd6a0', room: '' });
  }, 'add-light');
  _addLightMode = false; _ctx.canvas.style.cursor = '';
}

function _raycastFurniture(e) {
  if (!_ctx) return null;
  const r = new THREE.Raycaster();
  const rect = _ctx.canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  r.setFromCamera(ndc, _ctx.camera);
  const meshes = [];
  _ctx.furniture.items.forEach(item => item.object.traverse(o => { if (o.isMesh) meshes.push(o); }));
  const hits = r.intersectObjects(meshes, false);
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o && !o.userData.id) o = o.parent;
  if (!o?.userData.id) return null;
  const item = _ctx.furniture.items.get(o.userData.id);
  return item ? { item, distance: hits[0].distance } : null;
}
