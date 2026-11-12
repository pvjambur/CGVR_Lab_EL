// Entry point for ar.html: decodes the hash, exports a GLB, drives model-viewer.
import '@google/model-viewer';
import { loadCatalog } from '../three/assets.js';
import { decodeLayout } from '../share/codec.js';
import { exportLayoutGLB } from './export.js';

const HELP_TABLETOP = 'Point at a table and move the phone slowly until the house appears. Drag to move it, pinch to resize, twist to rotate.';
const HELP_LIFESIZE  = 'Stand in an open space. The front door appears in front of you.';

async function main() {
  const mv        = document.getElementById('mv');
  const statusEl  = document.getElementById('ar-status-line');
  const helpEl    = document.getElementById('ar-help-text');
  const nameEl    = document.getElementById('layout-name');
  const errorEl   = document.getElementById('ar-error');
  const contentEl = document.getElementById('ar-content');

  function showError(msg) {
    document.getElementById('error-msg').textContent = msg;
    errorEl.hidden = false;
    contentEl.hidden = true;
  }

  // Parse source: ?demo=1 or #L=<encoded>.
  const params = new URLSearchParams(location.search);
  const isDemo = params.has('demo');
  let layout;

  if (isDemo) {
    // Demo mode: use hosted GLBs directly so Scene Viewer (Android) can open them.
    // Skip the export pipeline entirely.
    nameEl.textContent = 'Sample House';
    let currentScale = 0.02;

    function setScaleDemo(scale) {
      if (scale === currentScale) return;
      currentScale = scale;
      document.getElementById('btn-tabletop').classList.toggle('active', scale === 0.02);
      document.getElementById('btn-lifesize').classList.toggle('active', scale === 1);
      helpEl.textContent = scale === 1 ? HELP_LIFESIZE : HELP_TABLETOP;
      mv.setAttribute('ar-scale', scale === 1 ? 'fixed' : 'auto');
      mv.src = scale === 1 ? '/demo/house-full.glb' : '/demo/house-mini.glb';
      statusEl.textContent = '';
    }
    document.getElementById('btn-tabletop').addEventListener('click', () => setScaleDemo(0.02));
    document.getElementById('btn-lifesize').addEventListener('click', () => setScaleDemo(1));

    mv.addEventListener('ar-status', e => {
      const map = { 'not-presenting': '', 'session-started': 'Starting AR', 'object-placed': 'Placed', 'failed': 'AR is not available on this device. You can still rotate the model above.' };
      statusEl.textContent = map[e.detail.status] ?? e.detail.status;
    });
    mv.addEventListener('load', () => {
      if (!mv.canActivateAR) statusEl.textContent = 'AR is not available on this device. You can still rotate the model above.';
    });

    mv.setAttribute('ar-scale', 'auto');
    mv.src = '/demo/house-mini.glb';
    statusEl.textContent = '';
    return;
  } else if (location.hash.startsWith('#L=')) {
    try {
      const catalog = await loadCatalog('/models/');
      layout = decodeLayout(location.hash.slice(3), catalog.items);
      if (!layout) throw new Error('null');
    } catch {
      showError('Invalid layout link. The URL may be corrupted.'); return;
    }
  } else {
    showError('No layout provided. Open this page from the PlanWalk app.'); return;
  }

  nameEl.textContent = layout.name || '';

  let currentUrl = null;
  let currentScale = 0.02;

  async function loadModel(scale) {
    statusEl.textContent = 'Loading model...';
    try {
      const blob = await exportLayoutGLB(layout, { scale });
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      currentUrl = URL.createObjectURL(blob);
      mv.setAttribute('ar-scale', scale === 1 ? 'fixed' : 'auto');
      mv.src = currentUrl;
    } catch (e) {
      showError('Could not export the model: ' + e.message);
    }
  }

  // ar-status event → status line.
  mv.addEventListener('ar-status', e => {
    const map = {
      'not-presenting': '',
      'session-started': 'Starting AR',
      'object-placed':   'Placed',
      'failed': 'AR is not available on this device. You can still rotate the model above.',
    };
    statusEl.textContent = map[e.detail.status] ?? e.detail.status;
  });

  mv.addEventListener('load', () => {
    statusEl.textContent = mv.canActivateAR
      ? ''
      : 'AR is not available on this device. You can still rotate the model above.';
  });

  // Scale toggle.
  function setScale(scale) {
    if (scale === currentScale) return;
    currentScale = scale;
    document.getElementById('btn-tabletop').classList.toggle('active', scale === 0.02);
    document.getElementById('btn-lifesize').classList.toggle('active', scale === 1);
    helpEl.textContent = scale === 1 ? HELP_LIFESIZE : HELP_TABLETOP;
    loadModel(scale);
  }
  document.getElementById('btn-tabletop').addEventListener('click', () => setScale(0.02));
  document.getElementById('btn-lifesize').addEventListener('click', () => setScale(1));

  await loadModel(currentScale);
}

main().catch(e => console.error('ar-main:', e));
