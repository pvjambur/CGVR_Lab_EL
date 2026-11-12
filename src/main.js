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
import { enter as enterDesign, exit as exitDesign, update as updateDesign, getControls, select as designSelect } from './modes/design-mode.js';
import { enter as enterWalk, exit as exitWalk, update as updateWalk, teleport as walkTeleport, pos as walkPos, simulateMove as walkMove, grab as walkGrab, drop as walkDrop, getWalkCapsule, notifyDoorOctreeDirty } from './modes/walk-mode.js';
import { enter as enterAr, exit as exitAr } from './modes/ar-mode.js';
import { mountPlanEditor, unmountPlanEditor, planCommands } from './plan/plan-editor.js';
import { installDebugApi } from './debug/debug-api.js';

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

async function buildScene(layout) {
  // Preserve door open states so a layout change (e.g. add furniture) doesn't re-close open doors.
  const savedOpenDoors = new Set();
  if (house) {
    house.doors.forEach((d, id) => { if (d.open) savedOpenDoors.add(id); });
    scene.remove(house.group); disposeHouse(house);
  }
  if (furniture) { scene.remove(furniture.group); disposeFurniture(furniture); }
  if (_decorGroup) removeDecorations(scene, _decorGroup);

  const needed = [...new Set([
    ...layout.furniture.filter(f => !f.type.startsWith('prim_')).map(f => f.type),
    'door_interior', 'door_main', 'ceiling_light',
  ])];
  const templates = await preloadTemplates(needed);

  house = buildHouse(layout, materials, templates);
  for (const id of savedOpenDoors) {
    const d = house.doors.get(id);
    if (d) { d.open = true; setDoorOpen(d, 1); }
  }
  scene.add(house.group);
  furniture = await buildFurniture(layout);
  scene.add(furniture.group);
  _decorGroup = addDecorations(scene, house.bounds);
}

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

async function enterMode(mode) {
  if (_currentMode === 'design') exitDesign();
  if (_currentMode === 'walk') exitWalk();
  if (_currentMode === 'plan') unmountPlanEditor();
  if (_currentMode === 'ar') exitAr();
  _currentMode = mode;
  setActiveTab(mode);

  if (mode !== 'design' && mode !== 'walk' && _needsRebuild) { /* rebuild deferred until a 3D mode */ }

  if (mode === 'design') {
    const wasRebuild = _needsRebuild;
    if (_needsRebuild) { await buildScene(getLayout()); _needsRebuild = false; }
    canvas.style.display = '';
    enterDesign({ camera, canvas, scene, materials, layout: getLayout, house, furniture, catalog });
    // After a plan-triggered rebuild the bounds may have changed; always show the full layout.
    if (wasRebuild) _lastView = 'iso';
    applyView(_lastView, camera, getControls(), getLayout(), { animate: false });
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
    const v = visible !== undefined ? visible : !house.roofMeshes[0]?.visible;
    setRoofVisible(house, v);
    return v;
  },
});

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
  onGlbTabletop: () => downloadGlb(0.02),
  onGlbLifeSize: () => downloadGlb(1),
});

// ── 10. layout:changed ─────────────────────────────────────────────────────────
on('layout:changed', async ({ reason }) => {
  if (reason === '' || reason === undefined) return; // initial boot store call
  if (_currentMode === 'plan') { _needsRebuild = true; return; } // the plan editor redraws itself
  // Design mode (undo/redo/load): validate, then rebuild the 3D scene.
  const v = validateLayout(getLayout(), catalog);
  if (v.errors.length) { setStatus(v.errors[0], { error: true }); return; }
  _needsRebuild = true;
  window.__app.ready = false;
  await enterMode('design');
  setTimeout(() => { window.__app.ready = true; }, 0);
});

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
