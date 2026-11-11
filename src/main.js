import * as THREE from 'three';
import pkg from '../package.json';
import { params } from './core/url.js';
import { createEmptyLayout, validateLayout } from './core/schema.js';
import { getLayout, setLayout } from './core/store.js';
import { on, emit } from './core/bus.js';
import { mountShell, setActiveTab, setStatus, setPerf, showToast } from './ui/shell.js';
import { mountSunPanel, syncSunPanel } from './ui/sun-panel.js';
import { createRenderer, attachResize, startLoop, getStats } from './three/renderer.js';
import { getMaterials } from './three/materials.js';
import { loadCatalog, preloadTemplates, assetStatus } from './three/assets.js';
import { createEnvironment, setSunTime } from './three/lights.js';
import { buildHouse, disposeHouse } from './three/house-builder.js';
import { buildFurniture, tickFurniture, disposeFurniture } from './three/furniture.js';
import { applyView, listViews } from './three/views.js';
import { enter as enterDesign, exit as exitDesign, update as updateDesign, getControls } from './modes/design-mode.js';
import { installDebugApi } from './debug/debug-api.js';

// ── 1. Parse params ──────────────────────────────────────────────────────────
const startMode = params.mode || 'design';
const startView = params.view || 'iso';
const startTime = params.t || '10:00';
const debugMode = params.debug;

// ── 2. Mount shell ───────────────────────────────────────────────────────────
const { canvas } = mountShell();
setActiveTab('design'); // only design mode is functional in Phase 1

// ── 3. Renderer, scene, camera ───────────────────────────────────────────────
const renderer = createRenderer(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
attachResize(canvas, camera);

// ── 4. Shared materials + environment ────────────────────────────────────────
const materials = getMaterials(renderer);
createEnvironment(scene);

// ── 5. Load catalog ──────────────────────────────────────────────────────────
const catalog = await loadCatalog('/models/');

// ── 6. Load initial layout ───────────────────────────────────────────────────
async function fetchLayoutSource(which) {
  if (which === 'empty') return createEmptyLayout();
  if (which === 'saved') {
    const saved = localStorage.getItem('planwalk:layout');
    if (saved) try { return JSON.parse(saved); } catch {}
    return fetchLayoutSource('sample');
  }
  return (await fetch('/samples/2bhk.json')).json();
}

const layoutSource = params.layout || (localStorage.getItem('planwalk:layout') ? 'saved' : 'sample');
const rawLayout = await fetchLayoutSource(layoutSource);

// ── 7. Validate and store (before the layout:changed listener is registered) ─
{
  const v = validateLayout(rawLayout, catalog);
  if (v.errors.length) console.warn('PlanWalk: layout errors', v.errors);
}
setLayout(rawLayout, { record: false });

// ── 8. Build scene ───────────────────────────────────────────────────────────
let house = null;
let furniture = null;

async function buildScene(layout) {
  if (house)     { scene.remove(house.group);     disposeHouse(house); }
  if (furniture) { scene.remove(furniture.group); disposeFurniture(furniture); }

  const needed = [...new Set([
    ...layout.furniture.map(f => f.type),
    'door_interior', 'door_main', 'ceiling_light',
  ])];
  const templates = await preloadTemplates(needed);

  house = buildHouse(layout, materials, templates);
  scene.add(house.group);

  furniture = await buildFurniture(layout);
  scene.add(furniture.group);
}

await buildScene(getLayout());

// ── 9. Enter design mode ─────────────────────────────────────────────────────
let _currentMode = 'design';

function enterMode(mode) {
  _currentMode = mode;
  setActiveTab(mode);

  if (mode === 'design') {
    enterDesign({ camera, canvas, materials, layout: getLayout, house });
  }
}

enterMode('design');

// ── 10. Apply start view and time ─────────────────────────────────────────────
let _sunTime = startTime;

function applySun(hhmm) {
  const result = setSunTime(hhmm, getLayout());
  _sunTime = hhmm;
  syncSunPanel(hhmm, result);
  updateStatusBar();
  return result;
}

function updateStatusBar() {
  const l = getLayout();
  if (!l) return;
  setStatus(`${l.rooms.length} rooms . ${l.walls.length} walls . ${l.furniture.length} items . ${_sunTime}`);
}

// Give design-mode a moment to create controls before applying view
applySun(startTime);
applyView(startView, camera, getControls(), getLayout(), { animate: false });
// Initial sun-panel readout (slider and readout both synced)
syncSunPanel(startTime, setSunTime(startTime, getLayout()));
updateStatusBar();

// ── 11. Debug API ─────────────────────────────────────────────────────────────
installDebugApi({
  version: pkg.version,
  getStats,
  getMode: () => _currentMode,
  setMode: (name) => {
    if (name === _currentMode) return;
    if (name === 'walk') { showToast('Walk mode coming in Phase 2'); return; }
    if (name === 'ar')   { showToast('AR mode coming in Phase 3'); return; }
    if (name === 'plan') { showToast('Plan mode coming in Phase 2'); return; }
    enterMode(name);
  },
  applyView: (preset) => {
    const ok = applyView(preset, camera, getControls(), getLayout(), { animate: false });
    return ok ? preset : listViews(getLayout());
  },
  getLayout,
  load: async (nameOrObject) => {
    let layout;
    if (nameOrObject === 'sample') {
      layout = await (await fetch('/samples/2bhk.json')).json();
    } else if (nameOrObject === 'empty') {
      layout = createEmptyLayout();
    } else if (nameOrObject && typeof nameOrObject === 'object') {
      layout = nameOrObject;
    } else {
      return { ok: false, errors: [`Unknown layout name: ${nameOrObject}`] };
    }
    const v = validateLayout(layout, catalog);
    if (v.errors.length) return { ok: false, errors: v.errors };
    setLayout(layout, { record: true, reason: 'load' });
    return { ok: true };
  },
  validate: () => validateLayout(getLayout(), catalog),
  getAssets: () => {
    const s = assetStatus();
    return { catalog: s.catalog, loaded: s.loaded, failed: s.failed };
  },
  setSun: (hhmm) => applySun(hhmm),
  getDoors: () => house ? [...house.doors.values()].map(d => ({ id: d.id, open: d.open })) : [],
});

// ── 12. layout:changed → rebuild ─────────────────────────────────────────────
on('layout:changed', async ({ reason }) => {
  if (reason === '' || reason === undefined) return; // boot-time call
  const layout = getLayout();
  const v = validateLayout(layout, catalog);
  if (v.errors.length) {
    setStatus(v.errors[0], { error: true });
    return; // keep old scene
  }
  exitDesign();
  await buildScene(layout);
  enterMode('design');
  applyView('iso', camera, getControls(), layout, { animate: false });
  applySun(_sunTime);
  window.__app.ready = false;
  setTimeout(() => { window.__app.ready = true; }, 0);
});

// ── 13. Mode tab requests (non-design tabs) ───────────────────────────────────
on('mode:request', (mode) => {
  if (mode === 'walk') { showToast('Walk mode coming in Phase 2'); return; }
  if (mode === 'ar')   { showToast('AR mode coming in Phase 3'); return; }
  if (mode === 'plan') { showToast('Plan mode coming in Phase 2'); return; }
  if (mode !== _currentMode) enterMode(mode);
});

// ── 14. Sun slider ────────────────────────────────────────────────────────────
on('sun:changed', (hhmm) => { applySun(hhmm); });

// ── 15. Render loop ───────────────────────────────────────────────────────────
let firstFrame = true;
let frameCount = 0;

startLoop((dt) => {
  updateDesign(dt);
  tickFurniture(furniture.items, dt);
  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    window.__app.ready = true;
  }

  if (debugMode && ++frameCount % 60 === 0) {
    const s = getStats();
    setPerf(`fps ${Math.round(s.fps)} . calls ${s.calls}`);
  }
});
