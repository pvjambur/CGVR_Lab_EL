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
import { loadCatalog, preloadTemplates, assetStatus } from './three/assets.js';
import { createEnvironment, setSunTime } from './three/lights.js';
import { buildHouse, disposeHouse, setRoofVisible } from './three/house-builder.js';
import { addDecorations, removeDecorations } from './three/decorations.js';
import { setDoorOpen } from './core/door-model.js';
import { initPersistence, loadSaved, downloadJson, openJsonFile } from './share/persist.js';
import { shareUrl } from './share/codec.js';
import { mountSaveMenu } from './ui/save-menu.js';
import { mountDemoMode } from './ui/demo-mode.js';
import { exportLayoutGLB } from './ar/export.js';
import { buildFurniture, tickFurniture, disposeFurniture } from './three/furniture.js';
import { applyView, listViews } from './three/views.js';
import { enter as enterDesign, exit as exitDesign, update as updateDesign, getControls, select as designSelect, refresh as refreshDesign } from './modes/design-mode.js';
import { enter as enterWalk, exit as exitWalk, update as updateWalk, teleport as walkTeleport, pos as walkPos, simulateMove as walkMove, grab as walkGrab, drop as walkDrop, getWalkCapsule, notifyDoorOctreeDirty, refresh as refreshWalk } from './modes/walk-mode.js';
import { enter as enterAr, exit as exitAr } from './modes/ar-mode.js';
import { mountPlanEditor, unmountPlanEditor, planCommands } from './plan/plan-editor.js';
import { installDebugApi } from './debug/debug-api.js';
import { mountAssistant } from './ui/ai-panel.js';
import { applyOps } from './core/ops.js';
import { PRIM_CATALOG } from './three/furniture.js';

// ── 1. Parse params ──────────────────────────────────────────────────────────
const startMode = params.mode || 'design';
let _lastView = params.view || 'iso';
const startTime = params.t || '10:00';
const debugMode = params.debug;

// ── 2. Mount shell ───────────────────────────────────────────────────────────
const { canvas } = mountShell();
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
createEnvironment(scene);

// ── 5. Load catalog ──────────────────────────────────────────────────────────
const catalog = await loadCatalog('/models/');

// ── 6. Load initial layout ───────────────────────────────────────────────────
async function fetchLayoutSource(which) {
  if (which === 'empty') return createEmptyLayout();
  if (which === 'sample') return (await fetch('/samples/2bhk.json')).json();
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

// ── 7. Build scene ───────────────────────────────────────────────────────────
let house = null;
let furniture = null;
let _decorGroup = null;
let _builtKeys = { house: null, furn: null };

// Split the layout into the part that shapes the house and the furniture list, so an
// edit only rebuilds what it touched (moving a chair never rebuilds walls and roof).
function layoutKeys(layout) {
  const { furniture: furn, plan, name, ...rest } = layout;
  return { house: JSON.stringify(rest), furn: JSON.stringify(furn) };
}

async function buildScene(layout, { force = false } = {}) {
  const keys = layoutKeys(layout);
  const doHouse = force || !house || keys.house !== _builtKeys.house;
  const doFurn = force || !furniture || keys.furn !== _builtKeys.furn;
  if (!doHouse && !doFurn) return false;

  const needed = [...new Set([
    ...layout.furniture.filter(f => !f.type.startsWith('prim_')).map(f => f.type),
    'door_interior', 'door_main', 'ceiling_light',
  ])];
  // Load first, swap after: the old scene stays on screen until the new one is ready.
  const templates = await preloadTemplates(needed);
  const nextFurn = doFurn ? await buildFurniture(layout) : null;

  if (doHouse) {
    const savedOpenDoors = new Set();
    if (house) {
      house.doors.forEach((d, id) => { if (d.open) savedOpenDoors.add(id); });
      scene.remove(house.group); disposeHouse(house);
    }
    house = buildHouse(layout, materials, templates);
    for (const id of savedOpenDoors) {
      const d = house.doors.get(id);
      if (d) { d.open = true; setDoorOpen(d, 1); }
    }
    scene.add(house.group);
    if (_decorGroup) removeDecorations(scene, _decorGroup);
    _decorGroup = addDecorations(scene, house.bounds, layout);
  }
  if (nextFurn) {
    // Keep lamp/TV/fan states that were toggled live but never stored.
    if (furniture) {
      for (const [id, rec] of furniture.items) {
        const n = nextFurn.items.get(id);
        if (n && rec.on !== n.on && n.type === rec.type) n.setOn?.(rec.on);
      }
      scene.remove(furniture.group); disposeFurniture(furniture);
    }
    furniture = nextFurn;
    scene.add(furniture.group);
  }
  _builtKeys = keys;
  setRoofVisible(house, _roofShown);
  return true;
}

let _roofShown = true;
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

async function enterMode(mode) {
  if (_currentMode === 'design') {
    const ctl = getControls();
    if (ctl) _designCam = { pos: camera.position.clone(), target: ctl.target.clone(), fov: camera.fov };
    exitDesign();
  }
  if (_currentMode === 'walk') exitWalk();
  if (_currentMode === 'plan') unmountPlanEditor();
  if (_currentMode === 'ar') exitAr();
  _currentMode = mode;
  setActiveTab(mode);

  if (mode !== 'design' && mode !== 'walk' && _needsRebuild) { /* rebuild deferred until a 3D mode */ }

  if (mode === 'design') {
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    canvas.style.display = '';
    enterDesign({ camera, canvas, scene, materials, layout: getLayout, house, furniture, catalog,
      getScene: () => ({ house, furniture }), setRoofShown: (v) => { _roofShown = v; setRoofVisible(house, v); },
      runOps: (ops, reason) => runOps(ops, reason) });
    // Coming back to Design keeps the camera where the user left it.
    if (_designCam) restoreDesignCamera(_designCam);
    else applyView(_lastView, camera, getControls(), getLayout(), { animate: false });
    applySun(_sunTime);
  } else if (mode === 'walk') {
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    canvas.style.display = '';
    enterWalk({ camera, canvas, scene, materials, house, furniture, layout: getLayout, getTime: () => _sunTime });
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
      shareUrl: () => shareUrl(getLayout(), catalog.items, location.origin),
    });
  }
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
    if (nameOrObject === 'sample') layout = await (await fetch('/samples/2bhk.json')).json();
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
    _roofShown = v;
    setRoofVisible(house, v);
    return v;
  },
});

// ── 9a. Edit engine + assistant ──────────────────────────────────────────────
const _sizes = new Map([...catalog.items.map(i => [i.type, i.size]), ...Object.values(PRIM_CATALOG).map(p => [p.type, p.size])]);
const opsCtx = { catalog, sizeOf: (t) => _sizes.get(t) };
const assistant = mountAssistant(opsCtx);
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

// ── 9b. Persistence + Save menu ───────────────────────────────────────────────
window.__app.shareUrl = () => shareUrl(getLayout(), catalog.items, location.origin);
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

mountSaveMenu({
  getLayout,
  onLoad: async (layout) => {
    const v = validateLayout(layout, catalog);
    if (v.errors.length) { showToast('Invalid layout: ' + v.errors[0]); return; }
    setLayout(layout, { record: true, reason: 'load' });
  },
  onReset: async () => {
    const layout = await (await fetch('/samples/2bhk.json')).json();
    setLayout(layout, { record: true, reason: 'load' });
  },
  onGlbTabletop: () => downloadGlb(0.05),
  onGlbLifeSize: () => downloadGlb(1),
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
    tickFurniture(furniture.items, dt);
    renderer.render(scene, camera);
  } else if (_currentMode === 'walk') {
    updateWalk(dt);
    tickFurniture(furniture.items, dt);
    renderer.render(scene, camera);
  }
  if (firstFrame) { firstFrame = false; window.__app.ready = true; }
  if (debugMode && ++frameCount % 60 === 0) {
    const s = getStats();
    setPerf(`fps ${Math.round(s.fps)} . calls ${s.calls}`);
  }
});
