import 'basecoat-css/all';
import * as THREE from 'three';
import pkg from '../package.json';
import { params } from './core/url.js';
import { createEmptyLayout, validateLayout } from './core/schema.js';
import { getLayout, setLayout } from './core/store.js';
import { on } from './core/bus.js';
import { mountShell, setActiveTab, setStatus, setPerf, showToast } from './ui/shell.js';
import { syncSunPanel } from './ui/sun-panel.js';
import { getAppearance, setAppearance, applyAppearance } from './ui/appearance.js';
import { createRenderer, attachResize, startLoop, getStats } from './three/renderer.js';
import { getMaterials } from './three/materials.js';
import { loadCatalog, assetStatus } from './three/assets.js';
import { createEnvironment, setSunTime, setGround } from './three/lights.js';
import { planBounds } from './three/house-builder.js';
import { createStack } from './three/storeys.js';
import { floors, levelOf, storeyHeight, atLevel, quadOf } from './core/storeys.js';
import { specOf, lookups } from './core/maker.js';
import { HOUSES, loadHouse, houseLink, warmHouse } from './houses.js';
import { mountHousePicker } from './ui/house-picker.js';
import { mountFloorBar } from './ui/floor-bar.js';
import { addDecorations, removeDecorations } from './three/decorations.js';
import { initPersistence, loadSaved, downloadJson, openJsonFile } from './share/persist.js';
import { shareUrl } from './share/codec.js';
import { mountSaveMenu } from './ui/save-menu.js';
import { openStructure } from './ui/structure-check.js';
import { mountDemoMode } from './ui/demo-mode.js';
import { exportLayoutGLB } from './ar/export.js';
import { applyView, listViews } from './three/views.js';
import { enter as enterDesign, exit as exitDesign, update as updateDesign, getControls, select as designSelect, refresh as refreshDesign } from './modes/design-mode.js';
import { enter as enterWalk, exit as exitWalk, update as updateWalk, teleport as walkTeleport, pos as walkPos, simulateMove as walkMove, face as walkFace, grab as walkGrab, drop as walkDrop, getWalkCapsule, notifyDoorOctreeDirty, refresh as refreshWalk } from './modes/walk-mode.js';
import { enter as enterAr, exit as exitAr } from './modes/ar-mode.js';
import { mountPlanEditor, unmountPlanEditor, planCommands } from './plan/plan-editor.js';
import { installDebugApi } from './debug/debug-api.js';
import { mountAssistant } from './ui/ai-panel.js';
import { applyOps } from './core/ops.js';
import { createAppActions } from './ai/app-actions.js';
import { saveBlueprint, saveDxf, saveDxf3d } from './export/download.js';

// ── 1. Parse params ──────────────────────────────────────────────────────────
const startMode = params.mode || 'design';
let _lastView = params.view || 'iso';
const startTime = params.t || '10:00';
const debugMode = params.debug;

// ── 2. Mount shell ───────────────────────────────────────────────────────────
const { canvas } = mountShell();
// Basecoat wires menus on DOMContentLoaded, which has already passed because this module is
// loaded on demand behind the landing page. Both calls do nothing when it did run.
window.basecoat.initAll(); window.basecoat.start();
// Re-apply appearance after shell mounts so data-* attributes stay in sync.
applyAppearance(getAppearance());
const viewportWrap = document.getElementById('viewport-wrap');

// ── 3. Renderer, scene, camera ───────────────────────────────────────────────
const renderer = createRenderer(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
attachResize(viewportWrap, camera); // size by the wrap so hiding the canvas in Plan mode keeps it valid

// ── 4. Shared materials + environment ────────────────────────────────────────
const materials = getMaterials(renderer);
createEnvironment(scene, renderer);

// ── 5. Load catalog ──────────────────────────────────────────────────────────
const catalog = await loadCatalog('/models/');
const { sizeOf } = lookups(catalog);

// ── 6. Load initial layout ───────────────────────────────────────────────────
async function fetchLayoutSource(which) {
  if (which === 'empty') return createEmptyLayout();
  if (which === 'sample') return loadHouse('2bhk');
  if (HOUSES.some(h => h.id === which)) return loadHouse(which);
  return null; // 'saved' handled below
}

let rawLayout;
if (params.layout) {
  rawLayout = await fetchLayoutSource(params.layout);
} else {
  rawLayout = loadSaved() ?? await fetchLayoutSource('sample');
}

{
  const v = validateLayout(rawLayout, catalog);
  if (v.errors.length) console.warn('PlanWalk: layout errors', v.errors);
}
setLayout(rawLayout, { record: false });
await warmHouse(rawLayout.name);

// ── 7. Build scene ───────────────────────────────────────────────────────────
let house = null;
let furniture = null;
let _decorGroup = null;

const stack = createStack(scene, materials);
const poolQuads = l => floors(l)[0].furniture.map(f => ({ f, s: specOf(f.type) })).filter(q => q.s?.kind === 'pool').map(({ f, s }) => quadOf(f, [s.w - 0.9, 0, s.d - 0.9]));
let _decorKey = '';

// Point the app at the active floor and line the garden up with it.
function useActive(layout) {
  ({ house, furniture } = stack.active);
  const y = -levelOf(layout) * storeyHeight(layout); setGround(y, poolQuads(layout));
  if (_decorGroup) _decorGroup.position.y = y;
}

async function buildScene(layout, { force = false } = {}) {
  const changed = await stack.build(layout, force); if (!changed) return false;
  useActive(layout);
  const base = atLevel(layout, 0), key = JSON.stringify([base.walls, base.openings, base.site, poolQuads(layout)]);
  if (key !== _decorKey) {
    _decorKey = key; if (_decorGroup) removeDecorations(scene, _decorGroup);
    _decorGroup = addDecorations(scene, planBounds(base), base);
  }
  _decorGroup.position.y = -levelOf(layout) * storeyHeight(layout);
  return true;
}

let _roofShown = true, floorBar = null;
await buildScene(getLayout());

// ── 8. Modes ──────────────────────────────────────────────────────────────────
let _currentMode = null;
let _needsRebuild = false;
let _sunTime = startTime;

function applySun(hhmm) {
  const result = setSunTime(hhmm, getLayout());
  _sunTime = hhmm;
  syncSunPanel(hhmm, result);
  if (_currentMode === 'design') updateStatusBar();
  return result;
}

function updateStatusBar() {
  const l = getLayout();
  if (!l) return;
  setStatus(`${l.rooms.length} rooms . ${l.walls.length} walls . ${l.furniture.length} items . ${_sunTime}`);
}

let _designCam = null;
function restoreDesignCamera(c) {
  camera.position.copy(c.pos); camera.fov = c.fov; camera.updateProjectionMatrix();
  const ctl = getControls();
  if (ctl) { ctl.target.copy(c.target); ctl.update(); }
}

// Another floor becomes the active one. Everything is already in the scene, so the swap
// happens at once and the walker never waits on the stairs.
function switchLevel(level) {
  const next = atLevel(getLayout(), level); if (next === getLayout()) return false;
  setLayout(next, { record: false, reason: 'level' }); return true;
}
function syncLevel() {
  const l = getLayout(); if (_rebuildRunning || !stack.fresh(l)) { scheduleRebuild(); return; }
  stack.arrange(l); useActive(l); applySun(_sunTime);
  if (_currentMode === 'design') { refreshDesign({ house, furniture }); updateStatusBar(); }
  if (_currentMode === 'walk') refreshWalk({ house, furniture });
}

async function enterMode(mode) {
  if (mode === 'walk') { setRoof(true); }
  if (mode !== 'design') actions.endPerson();
  if (_currentMode === 'design') {
    const ctl = getControls();
    if (ctl) _designCam = { pos: camera.position.clone(), target: ctl.target.clone(), fov: camera.fov };
    exitDesign();
  }
  if (_currentMode === 'walk') exitWalk();
  if (_currentMode === 'plan') unmountPlanEditor();
  if (_currentMode === 'ar') exitAr();
  _currentMode = mode;
  setActiveTab(mode); setTimeout(() => floorBar?.sync());

  if (mode !== 'design' && mode !== 'walk' && _needsRebuild) { /* rebuild deferred until a 3D mode */ }

  if (mode === 'design') {
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    canvas.style.display = '';
    enterDesign({ camera, canvas, scene, materials, layout: getLayout, house, furniture, catalog,
      getScene: () => ({ house, furniture }), setRoofShown: v => setRoof(v),
      runOps: (ops, reason) => runOps(ops, reason), noiseState: () => actions.openNow(), onPerson: () => showPerson() });
    // Coming back to Design keeps the camera where the user left it.
    if (_designCam) restoreDesignCamera(_designCam);
    else applyView(_lastView, camera, getControls(), getLayout(), { animate: false });
    applySun(_sunTime);
  } else if (mode === 'walk') {
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    canvas.style.display = '';
    enterWalk({ camera, canvas, scene, materials, house, furniture, layout: getLayout, getTime: () => _sunTime,
      noiseAt: (x, y) => actions.noiseAt(x, y), onAuto: async () => (await actions.walker()).tour(), switchLevel });
  } else if (mode === 'plan') {
    canvas.style.display = 'none';
    mountPlanEditor(viewportWrap, { onChange: () => { _needsRebuild = true; }, catalog });
  } else if (mode === 'ar') {
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    enterAr({
      canvas,
      getLayout,
      house,
      furniture,
      catalog,
      shareUrl: () => houseLink(getLayout(), location.origin, catalog.items) || shareUrl(getLayout(), catalog.items, location.origin),
      save: what => saveDrawing(what),
    });
  }
}

// ── 8a. Live actions for the assistant, the voice control and the auto walker ─────
let assistant = null;
const saveCtx = { sizeOf };
function setRoof(v) { _roofShown = v; stack.roof(v); floorBar?.sync(); }
function showStructure() { if (!openStructure(getLayout())) showToast('Draw walls and rooms first'); }
function saveDrawing(what) {
  try {
    if (what === 'dxf') saveDxf(getLayout(), saveCtx);
    else if (what === 'dxf3d') saveDxf3d(getLayout(), house, furniture);
    else saveBlueprint(getLayout(), saveCtx);
    showToast(what === 'blueprint' || !what ? 'Blueprint saved' : 'CAD drawing saved');
  } catch (e) { showToast('Could not save the drawing: ' + e.message); }
}
const actions = createAppActions({
  scene, scene3d: () => ({ house, furniture }), layout: getLayout, mode: () => _currentMode, catalog,
  setMode: m => enterMode(m), setRoof, roofShown: () => _roofShown, setTime: t => applySun(t), download: saveDrawing, structure: showStructure,
  setView: async v => { if (_currentMode !== 'design') await enterMode('design'); applyView(v, camera, getControls(), getLayout(), { animate: true }); _lastView = v; },
  house: id => loadNew(id), level: k => { if (_currentMode === 'design') setRoof(false); switchLevel(k); },
  say: (t, speak) => assistant?.say(t, speak),
});
function showPerson() {
  const on = actions.togglePerson();
  showToast(on ? 'A person is walking through the house. Press the button again to stop.' : 'Person removed');
}

await enterMode(startMode);
if (startMode !== 'design') { applySun(startTime); } // keep the sun state coherent even if Design was never entered

// ── 9. Debug API ──────────────────────────────────────────────────────────────
installDebugApi({
  version: pkg.version,
  getStats,
  getMode: () => _currentMode,
  setMode: (name) => {
    if (name === _currentMode) return;
    enterMode(name);
  },
  applyView: (preset) => {
    const ok = applyView(preset, camera, getControls(), getLayout(), { animate: false });
    if (ok) _lastView = preset;
    return ok ? preset : listViews(getLayout());
  },
  getLayout,
  // Live scene references for Phase 2 interactions.
  getScene: () => ({ house, furniture, layout: getLayout() }),
  getCamera: () => camera,
  getWalkCapsule,
  notifyDoorOctreeDirty,
  load: async (nameOrObject) => {
    let layout;
    if (nameOrObject === 'sample') layout = await loadHouse('2bhk');
    else if (HOUSES.some(h => h.id === nameOrObject)) layout = await loadHouse(nameOrObject);
    else if (nameOrObject === 'empty') layout = createEmptyLayout();
    else if (nameOrObject && typeof nameOrObject === 'object') layout = nameOrObject;
    else return { ok: false, errors: [`Unknown layout name: ${nameOrObject}`] };
    const v = validateLayout(layout, catalog);
    if (v.errors.length) return { ok: false, errors: v.errors };
    setLayout(layout, { record: true, reason: 'load' });
    return { ok: true };
  },
  validate: () => validateLayout(getLayout(), catalog),
  getAssets: () => {
    const s = assetStatus();
    return { catalog: s.catalog?.items?.length ?? 0, loaded: s.loaded.length, failed: s.failed };
  },
  setSun: (hhmm) => applySun(hhmm),
  getDoors: () => house ? [...house.doors.values()].map(d => ({ id: d.id, open: d.open })) : [],
  plan: planCommands,
  walk: {
    teleport: (x, y, yawDeg = 0, pitchDeg = 0) => walkTeleport(x, y, yawDeg, pitchDeg),
    pos: () => walkPos(),
    move: async (f, r, seconds) => walkMove(f, r, seconds),
    face: yawDeg => walkFace(yawDeg),
    grab: (id) => walkGrab(id),
    drop: () => walkDrop(),
  },
  designSelect: (id) => designSelect(id),
  appearance: (partial) => {
    if (partial === undefined) return getAppearance();
    return setAppearance(partial);
  },
  toggleRoof: (visible) => {
    if (!house) return;
    const v = visible !== undefined ? visible : !_roofShown;
    setRoof(v);
    return v;
  },
});

// ── 9a. Edit engine + assistant ──────────────────────────────────────────────
const opsCtx = { catalog, sizeOf };
assistant = mountAssistant({ ...opsCtx, app: actions });
// One entry point for structural edits from the inspector panels.
function runOps(ops, reason = 'edit') {
  const r = applyOps(getLayout(), ops, opsCtx);
  if (r.ok) setLayout(r.layout, { record: true, reason });
  else showToast(r.errors[0]);
  return r;
}
window.__app.ops = (ops) => { const r = runOps(ops, 'ops'); return { ok: r.ok, errors: r.errors, results: r.results }; };
window.__app.ask = (text) => assistant.send(text);
window.__app.scan = (file) => assistant.scanFile(file);
window.__app.runOps = runOps;
window.__app.actions = actions;

// ── 9b. Persistence + Save menu ───────────────────────────────────────────────
window.__app.shareUrl = () => houseLink(getLayout(), location.origin, catalog.items) || shareUrl(getLayout(), catalog.items, location.origin);
initPersistence(getLayout);
if (params.demo) mountDemoMode();
async function downloadGlb(scale) {
  showToast('Exporting GLB...');
  try {
    const blob = await exportLayoutGLB(getLayout(), { scale, house, furniture });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = (getLayout().name || 'layout') + (scale < 1 ? '-tabletop' : '-lifesize') + '.glb';
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    showToast('GLB export failed: ' + e.message);
  }
}

const loadNew = async (id) => { setLayout(await loadHouse(id), { record: true, reason: 'load' }); setRoof(true); };
mountHousePicker({ current: () => getLayout()?.name, onPick: loadNew });
floorBar = mountFloorBar({ layout: getLayout, mode: () => _currentMode, whole: () => _roofShown,
  onWhole: () => setRoof(true), onFloor: k => { if (_currentMode === 'design') setRoof(false); switchLevel(k); }, onAdd: () => { const r = runOps([{ op: 'addStorey' }], 'storey'); if (r.ok) showToast('Floor added, with stairs from the floor below'); }, onRemove: () => runOps([{ op: 'removeStorey' }], 'storey') });

mountSaveMenu({
  getLayout,
  onLoad: async (layout) => {
    const v = validateLayout(layout, catalog);
    if (v.errors.length) { showToast('Invalid layout: ' + v.errors[0]); return; }
    setLayout(layout, { record: true, reason: 'load' });
  },
  onReset: async () => {
    setLayout(await loadHouse('2bhk'), { record: true, reason: 'load' });
  },
  onGlbTabletop: () => downloadGlb(0.05),
  onGlbLifeSize: () => downloadGlb(1),
  onBlueprint: () => saveDrawing('blueprint'),
  onDxf: () => saveDrawing('dxf'),
  onDxf3d: () => saveDrawing('dxf3d'),
  onStructure: showStructure,
});

// ── 10. layout:changed ─────────────────────────────────────────────────────────
const FRESH_REASONS = new Set(['load', 'plan:load']);
let _reframe = false;
function showLayoutName() {
  const el = document.getElementById('layout-name');
  if (el) el.textContent = getLayout()?.name || '';
}
showLayoutName();
on('layout:changed', ({ reason }) => {
  showLayoutName();
  if (reason === '' || reason === undefined) return; // live edits already shown in the scene
  // A different house may have another size and origin: frame it instead of keeping the old camera.
  if (FRESH_REASONS.has(reason)) { _reframe = true; _designCam = null; _lastView = 'iso'; }
  floorBar?.sync();
  if (reason === 'level' && _currentMode !== 'plan') { syncLevel(); return; }
  if (_currentMode === 'plan') { _needsRebuild = true; return; } // the plan editor redraws itself
  scheduleRebuild();
});

// Rebuild in place, never more than one at a time; edits that arrive while a rebuild
// runs are merged into one more pass. Mode, camera and selection are kept.
let _rebuildRunning = false, _rebuildAgain = false;
async function scheduleRebuild() {
  if (_rebuildRunning) { _rebuildAgain = true; return; }
  _rebuildRunning = true;
  window.__app.ready = false;
  try {
    do {
      _rebuildAgain = false;
      const v = validateLayout(getLayout(), catalog);
      if (v.errors.length) { setStatus(v.errors[0], { error: true }); showToast('Layout not shown: ' + v.errors[0]); break; }
      if (_currentMode === 'ar' || _currentMode === 'plan') { _needsRebuild = true; break; }
      const changed = await buildScene(getLayout());
      if (changed) {
        applySun(_sunTime); // ground and shadow area follow the new footprint
        if (_currentMode === 'design') refreshDesign({ house, furniture });
        if (_currentMode === 'design' && _reframe) { applyView('iso', camera, getControls(), getLayout(), { animate: true }); _reframe = false; }
        if (_currentMode === 'walk') refreshWalk({ house, furniture });
        actions.refresh();
      }
      if (_currentMode === 'design') updateStatusBar();
    } while (_rebuildAgain);
  } catch (e) {
    console.error('PlanWalk: rebuild failed', e);
  } finally {
    _rebuildRunning = false;
    setTimeout(() => { window.__app.ready = true; }, 0);
  }
}

// ── 11. Tab requests and sun slider ─────────────────────────────────────────────
on('mode:request', (mode) => {
  if (mode !== _currentMode) enterMode(mode);
});
on('sun:changed', (hhmm) => applySun(hhmm));

// ── 12. Render loop ─────────────────────────────────────────────────────────────
let firstFrame = true;
let frameCount = 0;

startLoop((dt) => {
  if (_currentMode === 'design') {
    updateDesign(dt);
    actions.update(dt);
    stack.tick(dt);
    _decorGroup?.userData.tick?.(dt);
    renderer.render(scene, camera);
  } else if (_currentMode === 'walk') {
    updateWalk(dt);
    stack.tick(dt);
    _decorGroup?.userData.tick?.(dt);
    renderer.render(scene, camera);
  }
  if (firstFrame) { firstFrame = false; window.__app.ready = true; }
  if (debugMode && ++frameCount % 60 === 0) {
    const s = getStats();
    setPerf(`fps ${Math.round(s.fps)} . calls ${s.calls}`);
  }
});
