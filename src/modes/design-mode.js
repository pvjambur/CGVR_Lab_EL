import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { on, emit } from '../core/bus.js';
import { update as storeUpdate, undo, redo } from '../core/store.js';
import { nextId } from '../core/schema.js';
import { settlePiece, obbFromObject } from '../core/geometry.js';
import { buildObstacleObbs, fitTest } from '../three/colliders.js';
import { applyView, listViews } from '../three/views.js';
import { setInspector, setRail, setViewSwitcher, showDaylightPanel, showAbout, showResultCallout } from '../ui/shell.js';
import { mountSunPanel } from '../ui/sun-panel.js';
import { emptyState } from '../ui/inspector.js';
import { mountFurniturePanel, showCatalogModal } from '../ui/furniture-panel.js';
import { MousePointer16, Sofa16, Lightbulb16, Scan16, CircleHelp16 } from '../ui/icons.js';

// Design constants (controls.md)
const SNAP_TRANSLATE = 0.05, SNAP_ROTATE_DEG = 15, SNAP_SCALE = 0.05;
const FIT_GREEN = new THREE.Color(0x2f7d4f), FIT_RED = new THREE.Color(0xb3261e);

const DESIGN_RAIL = [
  { id: 'select',        label: 'Select',       icon: MousePointer16, active: true },
  { id: 'add-furniture', label: 'Add furniture', icon: Sofa16 },
  { id: 'add-light',     label: 'Add light',     icon: Lightbulb16 },
  { id: 'fit-test',      label: 'Fit test  F',   icon: Scan16 },
  { id: 'help',          label: 'Help',          icon: CircleHelp16, bottom: true },
];

let _ctx = null, _orbit = null, _tfCtrl = null, _helper = null;
let _outline = null, _railOff = null, _viewOff = null, _lastView = 'iso';
let _selectedId = null, _panel = null;
let _altHeld = false, _dragOrigY = 0, _fitOn = false, _fitTimer = 0;
let _addLightMode = false;
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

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

  _tfCtrl.addEventListener('dragging-changed', e => { _orbit.enabled = !e.value; });
  _tfCtrl.addEventListener('mouseDown', () => { if (_selectedId) _dragOrigY = _ctx.furniture.items.get(_selectedId)?.object.position.y ?? 0; });
  _tfCtrl.addEventListener('change', () => {
    const item = _selectedId ? _ctx.furniture.items.get(_selectedId) : null;
    if (!item) return;
    if (!_altHeld && _tfCtrl.mode === 'translate') item.object.position.y = _dragOrigY;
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
  });

  canvas.addEventListener('click', _onCanvasClick);
  window.addEventListener('keydown', _onKeyDown);
  window.addEventListener('keyup', _onKeyUp);

  showDaylightPanel(true);
  mountSunPanel({ onTimeChange: hhmm => emit('sun:changed', hhmm) });
  setInspector(emptyState('Nothing selected'));
}

export function exit() {
  if (_selectedId) deselect();
  _railOff?.(); _viewOff?.();
  _tfCtrl?.dispose?.(); _orbit?.dispose();
  _ctx?.canvas.removeEventListener('click', _onCanvasClick);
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
  if (_addLightMode) { _clickAddLight(e); return; }
  const item = _raycastFurniture(e);
  if (item) select(item.id); else deselect();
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
  if (e.code === 'KeyU' && _selectedId) toggleUpright();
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
  _selectedId = id;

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
  });
  return { id, type: item.type, label: item.catalog?.label };
}

export function deselect() {
  _tfCtrl?.detach();
  if (_outline) _outline.visible = false;
  _selectedId = null; _panel = null;
  if (_ctx) setInspector(emptyState('Nothing selected'));
  showResultCallout(null);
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
  if (!_fitOn) showResultCallout(null);
  else if (_selectedId) _runFitTest();
}

function _runFitTest() {
  if (!_selectedId || !_ctx) return;
  const item = _ctx.furniture.items.get(_selectedId);
  if (!item || !item.catalog?.size) return;
  const obs = buildObstacleObbs(_ctx.layout(), _ctx.house, _ctx.furniture, _selectedId);
  const result = fitTest(item.object, item.catalog.size, obs);
  const color = result.ok ? FIT_GREEN : FIT_RED;
  item.object.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.emissive.copy(color); m.emissiveIntensity = result.ok ? 0.35 : 0.6; } });
  const msg = result.ok
    ? (result.clearance >= 0.10 ? 'Fits' : `Fits, ${(result.clearance * 100).toFixed(0)} cm to spare`)
    : 'Blocked by ' + result.blockers.join(', ');
  showResultCallout(msg);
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
  return _ctx.furniture.items.get(o.userData.id) || null;
}
