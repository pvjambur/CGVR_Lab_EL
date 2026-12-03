// Entry point for ar.html: decodes the hash, exports a GLB, drives model-viewer.
// Each size is exported at its own scale (cached). model-viewer 4.4's `scale`
// attribute is not used: changing it outside an AR session throws inside its AR
// renderer. The phone's own viewers (Scene Viewer, Quick Look) cap pinch zoom at
// about 10x of the exported size, so larger sizes are offered as their own exports.
import '@google/model-viewer';
import { loadCatalog } from '../three/assets.js';
import { decodeLayout } from '../share/codec.js';
import { exportLayoutAR } from './export.js';

const SIZES = { s: 0.02, m: 0.05, l: 0.2, life: 1 }; // 1:50, 1:20, 1:5, 1:1
const DEFAULT_SIZE = 'm';

const HELP_TABLETOP = 'Point at a table and move the phone slowly until the house appears. Drag to move it, pinch to resize, twist to rotate. Tap a door or a cupboard label to open it. To go bigger than the pinch allows, choose Room 1:5 or Life size.';
const HELP_LIFESIZE = 'Stand in an open space. The front door appears in front of you. Tap a label to open that door or cupboard.';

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

// Live controls through model-viewer's scene graph and animation API: no reload, so
// they also work inside a WebXR AR session (hotspots and slotted buttons stay on screen).
function wireModelControls(mv, isTabletop, getHotspots) {
  let roofOn = true, labelsOn = true;
  const open = new Map(); // owner id -> open?
  const btnDoors = $('btn-doors'), btnRoof = $('btn-roof'), btnTags = $('btn-tags');
  const perObject = () => mv.availableAnimations?.some(n => n.startsWith('Open:'));

  function setRoof(on) {
    roofOn = on;
    for (const m of mv.model?.materials || []) {
      if (!m.name.startsWith('roof')) continue;
      m.setAlphaMode(on ? 'OPAQUE' : 'MASK');
      m.setAlphaCutoff?.(0.5);
      const c = m.pbrMetallicRoughness.baseColorFactor;
      m.pbrMetallicRoughness.setBaseColorFactor([c[0], c[1], c[2], on ? 1 : 0]);
    }
    btnRoof.textContent = on ? 'Lift roof' : 'Put roof on';
  }

  // One door or piece: swap its Open/Close clip. Clips hold their last frame.
  function setOne(id, want) {
    if (!!open.get(id) === want) return;
    mv.detachAnimation((want ? 'Close:' : 'Open:') + id, { fade: false });
    mv.appendAnimation((want ? 'Open:' : 'Close:') + id, { repetitions: 1, fade: false });
    open.set(id, want);
    const b = mv.querySelector(`[slot="hotspot-${CSS.escape(id)}"]`);
    if (b) b.classList.toggle('is-open', want);
  }

  function doorsOpen() { return getHotspots().filter(h => h.door).some(h => open.get(h.id)); }
  function setDoors(want) {
    if (perObject()) {
      for (const h of getHotspots()) if (h.door) setOne(h.id, want);
    } else {
      // Older files (the hosted demo) only have the whole-house clips.
      mv.animationName = want ? 'Open' : 'Close';
      mv.play({ repetitions: 1 });
      open.set('*', want);
    }
    btnDoors.textContent = want ? 'Close doors' : 'Open doors';
  }

  function renderHotspots() {
    mv.querySelectorAll('[slot^="hotspot-"]').forEach(n => n.remove());
    open.clear();
    if (!perObject()) return;
    for (const h of getHotspots()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hotspot' + (h.door ? ' is-door' : '');
      b.slot = 'hotspot-' + h.id;
      b.dataset.position = h.position.map(v => v.toFixed(4)).join(' ');
      b.dataset.normal = '0 1 0';
      b.textContent = h.label;
      b.title = 'Open or close ' + h.label.toLowerCase();
      b.addEventListener('click', e => {
        e.stopPropagation();
        setOne(h.id, !open.get(h.id));
        if (h.door) btnDoors.textContent = doorsOpen() ? 'Close doors' : 'Open doors';
      });
      mv.appendChild(b);
    }
    mv.classList.toggle('hide-tags', !labelsOn);
  }

  btnDoors.onclick = () => setDoors(!(perObject() ? doorsOpen() : open.get('*')));
  btnRoof.onclick = () => setRoof(!roofOn);
  // Dots when the whole house is in view, labels once the camera is close.
  const updateFar = () => {
    const r = mv.getCameraOrbit?.().radius, d = mv.getDimensions?.();
    if (!r || !d) return;
    mv.classList.toggle('far', r > 1.3 * Math.max(d.x, d.z));
  };
  mv.addEventListener('camera-change', updateFar);
  btnTags.onclick = () => {
    labelsOn = !labelsOn;
    mv.classList.toggle('hide-tags', !labelsOn);
    btnTags.textContent = labelsOn ? 'Hide labels' : 'Show labels';
  };
  mv.addEventListener('load', () => {
    const anims = mv.availableAnimations || [];
    btnDoors.hidden = !anims.includes('Open');
    btnRoof.hidden = !(mv.model?.materials || []).some(m => m.name.startsWith('roof'));
    renderHotspots();
    updateFar();
    btnTags.hidden = !perObject();
    // Tabletop starts as a dollhouse: roof lifted, doors swinging open.
    setRoof(!isTabletop());
    btnDoors.textContent = 'Open doors';
    if (isTabletop()) setDoors(true);
  });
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
    if (!location.hash.startsWith('#L=')) { showError('No layout provided. Open this page from the PlanWalk app.'); return; }
    try {
      const catalog = await loadCatalog('/models/');
      layout = decodeLayout(location.hash.slice(3), catalog.items);
      if (!layout) throw new Error('null');
    } catch {
      showError('Invalid layout link. The URL may be corrupted.'); return;
    }
  }
  nameEl.textContent = isDemo ? 'Sample House' : (layout.name || '');

  let size = DEFAULT_SIZE, loaded = null;
  const cache = {}; // size key -> { url, hotspots }
  const isTabletop = () => size !== 'life';
  const getHotspots = () => cache[loaded]?.hotspots || [];

  async function srcFor(key) {
    // The hosted demo has a 1:50 and a life-size file only.
    if (isDemo) return key === 'life' ? '/demo/house-full.glb' : '/demo/house-mini.glb';
    if (!cache[key]) {
      statusEl.textContent = 'Loading model...';
      const { blob, hotspots } = await exportLayoutAR(layout, { scale: SIZES[key] });
      cache[key] = { url: URL.createObjectURL(blob), hotspots };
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
  wireModelControls(mv, isTabletop, getHotspots);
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
