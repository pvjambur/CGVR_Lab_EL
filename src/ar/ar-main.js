// Entry point for ar.html: decodes the hash, exports a GLB, drives model-viewer.
// Each size is exported at its own scale (cached). model-viewer 4.4's `scale`
// attribute is not used: changing it outside an AR session throws inside its AR
// renderer. In AR the house can still be pinched to any size (ar-scale="auto").
import '@google/model-viewer';
import { loadCatalog } from '../three/assets.js';
import { decodeLayout } from '../share/codec.js';
import { exportLayoutGLB } from './export.js';

const SIZES = { s: 0.02, m: 0.05, l: 0.1, life: 1 }; // 1:50, 1:20, 1:10, 1:1
const DEFAULT_SIZE = 'm';

const HELP_TABLETOP = 'Point at a table and move the phone slowly until the house appears. Drag to move it, pinch to resize, twist to rotate. Use the buttons to open doors and lift the roof.';
const HELP_LIFESIZE = 'Stand in an open space. The front door appears in front of you.';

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

// Live controls through model-viewer's scene graph API: no reload, so they also work in AR.
function wireModelControls(mv, isTabletop) {
  let doorsOpen = false, roofOn = true;
  const btnDoors = $('btn-doors'), btnRoof = $('btn-roof');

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
  function setDoors(open) {
    if (!mv.availableAnimations?.includes('Open')) { btnDoors.hidden = true; return; }
    doorsOpen = open;
    mv.animationName = open ? 'Open' : 'Close';
    mv.play({ repetitions: 1 });
    btnDoors.textContent = open ? 'Close doors' : 'Open doors';
  }
  btnDoors.onclick = () => setDoors(!doorsOpen);
  btnRoof.onclick = () => setRoof(!roofOn);
  mv.addEventListener('load', () => {
    btnDoors.hidden = !mv.availableAnimations?.includes('Open');
    btnRoof.hidden = !(mv.model?.materials || []).some(m => m.name.startsWith('roof'));
    // Tabletop starts as a dollhouse: roof lifted, doors swinging open.
    setRoof(!isTabletop());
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
  const urls = {};
  const isTabletop = () => size !== 'life';

  async function srcFor(key) {
    // The hosted demo has a 1:50 and a life-size file only.
    if (isDemo) return key === 'life' ? '/demo/house-full.glb' : '/demo/house-mini.glb';
    if (!urls[key]) {
      statusEl.textContent = 'Loading model...';
      const blob = await exportLayoutGLB(layout, { scale: SIZES[key] });
      urls[key] = URL.createObjectURL(blob);
    }
    return urls[key];
  }

  async function setSize(next) {
    size = next;
    document.querySelectorAll('[data-size-btn]').forEach(b => b.classList.toggle('active', b.dataset.sizeBtn === next));
    helpEl.textContent = next === 'life' ? HELP_LIFESIZE : HELP_TABLETOP;
    const key = isDemo && next !== 'life' ? 's' : next;
    mv.setAttribute('ar-scale', next === 'life' ? 'fixed' : 'auto');
    if (loaded !== key) {
      loaded = key;
      try { mv.src = await srcFor(key); }
      catch (e) { showError('Could not export the model: ' + e.message); }
    }
  }

  wireStatus(mv, statusEl);
  wireModelControls(mv, isTabletop);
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
