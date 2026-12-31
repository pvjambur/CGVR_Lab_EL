// Entry point for ar.html: decodes the hash, exports a GLB, drives model-viewer.
// Each size is exported at its own scale (cached). model-viewer 4.4's `scale`
// attribute is not used: changing it outside an AR session throws inside its AR
// renderer. The phone's own viewers (Scene Viewer, Quick Look) cap pinch zoom at
// about 10x of the exported size, so larger sizes are offered as their own exports.
import '@google/model-viewer';
import { loadCatalog } from '../three/assets.js';
import { loadHouse } from '../houses.js';
import { decodeLayout, decodeAgainst } from '../share/codec.js';
import { exportLayoutAR } from './export.js';
import { wireModelControls } from './controls.js';
import { createTour } from './tour.js';

const SIZES = { s: 0.02, m: 0.05, l: 0.2, life: 1 }; // 1:50, 1:20, 1:5, 1:1
const DEFAULT_SIZE = 'm';

const HELP_TABLETOP = 'Point at a table and move the phone slowly until the house appears. Drag to move it, pinch to resize, twist to rotate. Tap a label to open a door, window or cupboard, or to switch a lamp on. Walk in sends a person through the front door. To go bigger than the pinch allows, choose Room 1:5 or Life size.';
const HELP_LIFESIZE = 'Stand in an open space of about 10 by 9 m, or outdoors. The front door appears in front of you at full size: open it and walk in on foot. Tap a label to open that door or window.';

const $ = id => document.getElementById(id);

function wireStatus(mv, statusEl) {
  mv.addEventListener('ar-status', e => {
    const map = {
      'not-presenting': '', 'session-started': 'Starting AR', 'object-placed': 'Placed',
      failed: 'AR is not available on this device. You can still rotate the model above.',
    };
    statusEl.textContent = map[e.detail.status] ?? e.detail.status;
    document.body.classList.toggle('in-ar', e.detail.status === 'session-started' || e.detail.status === 'object-placed');
  });
  mv.addEventListener('ar-tracking', e => { if (e.detail.status === 'not-tracking') statusEl.textContent = 'Looking for a surface'; });
}

async function sharedHouse(id, items) {
  const base = await loadHouse(id); return location.hash.startsWith('#D=') ? decodeAgainst(base, location.hash.slice(3), items) : base;
}

async function main() {
  const mv = $('mv'), statusEl = $('ar-status-line'), helpEl = $('ar-help-text'), nameEl = $('layout-name');

  function showError(msg) {
    $('error-msg').textContent = msg;
    $('ar-error').hidden = false;
    $('ar-content').hidden = true;
  }

  const params = new URLSearchParams(location.search);
  const isDemo = params.has('demo');
  let layout = null;
  if (!isDemo) {
    const useSample = params.has('sample') || params.has('house'); // short link used by the landing page code
    if (!useSample && !location.hash.startsWith('#L=')) { showError('No layout provided. Open this page from the PlanWalk app.'); return; }
    try {
      const catalog = await loadCatalog('/models/');
      layout = useSample ? await sharedHouse(params.get('house') || '2bhk', catalog.items) : decodeLayout(location.hash.slice(3), catalog.items);
      if (!layout) throw new Error('null');
    } catch {
      showError('Invalid layout link. The URL may be corrupted.'); return;
    }
  }
  document.body.classList.toggle('embed', params.has('embed'));
  nameEl.textContent = isDemo ? 'Sample House' : (layout.name || '');

  let size = DEFAULT_SIZE, loaded = null;
  const cache = {}; // size key -> { url, hotspots }
  const isTabletop = () => size !== 'life';
  const getMeta = () => ({ scale: SIZES[loaded] || 1, ...(cache[loaded] || {}) });

  async function srcFor(key) {
    // The hosted demo has a 1:50 and a life-size file only.
    if (isDemo) return key === 'life' ? '/demo/house-full.glb' : '/demo/house-mini.glb';
    if (!cache[key]) {
      statusEl.textContent = 'Loading model...';
      const { blob, ...meta } = await exportLayoutAR(layout, { scale: SIZES[key] });
      cache[key] = { url: URL.createObjectURL(blob), ...meta };
    }
    return cache[key].url;
  }

  async function setSize(next) {
    size = next;
    document.querySelectorAll('[data-size-btn]').forEach(b => b.classList.toggle('active', b.dataset.sizeBtn === next));
    helpEl.textContent = next === 'life' ? HELP_LIFESIZE : HELP_TABLETOP;
    const key = isDemo && next !== 'life' ? 's' : next;
    mv.setAttribute('ar-scale', next === 'life' ? 'fixed' : 'auto');
    if (loaded !== key) {
      try { const src = await srcFor(key); loaded = key; mv.src = src; }
      catch (e) { showError('Could not export the model: ' + e.message); }
    }
  }

  wireStatus(mv, statusEl);
  const controls = wireModelControls(mv, isTabletop, getMeta);
  const btnTour = $('btn-tour'), rooms = $('ar-rooms');
  const mark = id => rooms.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.room === (id || '')));
  const tour = createTour(mv, $('ar-caption'), controls, { getMeta, getLayout: () => layout, onEnd: () => { btnTour.textContent = 'Guided tour'; }, onView: mark });
  btnTour.onclick = () => { if (tour.running()) { tour.leave(); btnTour.textContent = 'Guided tour'; } else { btnTour.textContent = 'Stop tour'; tour.run(); } };
  mv.addEventListener('pointerdown', () => { if (tour.running()) tour.stop(); }); // touching the model takes over
  mv.addEventListener('load', () => {
    tour.reset(); // the old room viewpoint is at the wrong scale for the new model
    rooms.replaceChildren(); const views = getMeta().views || []; $('ar-inside').hidden = btnTour.hidden = !views.length;
    const add = (id, label, on) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.room = id; b.textContent = label; b.onclick = on; rooms.appendChild(b); };
    if (views.length) { add('', 'Outside', () => tour.leave()); for (const v of views) add(v.id, v.name, () => tour.stepInside(v)); mark(null); }
  });
  mv.addEventListener('load', () => {
    statusEl.textContent = mv.canActivateAR ? '' : 'AR is not available on this device. You can still rotate the model above.';
  });
  document.querySelectorAll('[data-size-btn]').forEach(b => {
    if (isDemo && (b.dataset.sizeBtn === 'm' || b.dataset.sizeBtn === 'l')) b.hidden = true;
    b.addEventListener('click', () => setSize(b.dataset.sizeBtn));
  });
  await setSize(isDemo ? 's' : DEFAULT_SIZE);
}

main().catch(e => console.error('ar-main:', e));
