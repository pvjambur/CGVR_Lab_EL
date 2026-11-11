import { emit } from '../core/bus.js';

let _statusMain = null;
let _statusPerf = null;
let _inspector = null;
let _rail = null;

export function mountShell() {
  document.body.innerHTML = '';

  const shell = document.createElement('div');
  shell.id = 'app-shell';

  // ── Top bar ──────────────────────────────────────────────
  const topBar = document.createElement('div');
  topBar.id = 'top-bar';
  topBar.innerHTML = `
    <span class="wordmark">PlanWalk</span>
    <div id="mode-tabs">
      <button class="mode-tab" data-mode-tab="plan">Plan</button>
      <button class="mode-tab" data-mode-tab="design">Design</button>
      <button class="mode-tab" data-mode-tab="walk">Walk</button>
      <button class="mode-tab" data-mode-tab="ar">AR</button>
    </div>
    <div class="top-spacer"></div>
    <input id="layout-name" type="text" value="Sample 2BHK" title="Layout name" />
    <button id="save-btn">Save &#9662;</button>
    <button id="about-btn" title="About PlanWalk">?</button>
  `;

  // ── Work area ────────────────────────────────────────────
  const workArea = document.createElement('div');
  workArea.id = 'work-area';

  const rail = document.createElement('div');
  rail.id = 'tool-rail';

  const viewportWrap = document.createElement('div');
  viewportWrap.id = 'viewport-wrap';
  const canvas = document.createElement('canvas');
  canvas.id = 'viewport';
  viewportWrap.appendChild(canvas);

  const inspector = document.createElement('div');
  inspector.id = 'inspector';

  workArea.appendChild(rail);
  workArea.appendChild(viewportWrap);
  workArea.appendChild(inspector);

  // ── Status bar ───────────────────────────────────────────
  const statusBar = document.createElement('div');
  statusBar.id = 'status-bar';
  statusBar.innerHTML = `<span id="status-main"></span><span id="status-perf"></span>`;

  shell.appendChild(topBar);
  shell.appendChild(workArea);
  shell.appendChild(statusBar);
  document.body.appendChild(shell);

  // ── About dialog ─────────────────────────────────────────
  const dialog = document.createElement('div');
  dialog.id = 'about-dialog';
  dialog.hidden = true;
  dialog.innerHTML = `
    <div class="dialog-box">
      <h2>PlanWalk</h2>
      <p>RVCE CGVR Lab &mdash; Part B project. Turns a 2D floor plan into a walkable
         furnished 3D house with AR.</p>
      <p><strong>3D Models:</strong> Kenney Furniture Kit &mdash; CC0 1.0 Universal.<br>
         <a href="https://kenney.nl/assets/furniture-kit" target="_blank" rel="noopener">kenney.nl/assets/furniture-kit</a></p>
      <p><strong>Renderer:</strong> Three.js r183 &mdash; MIT licence.</p>
      <button class="dialog-close" id="about-close">Close</button>
    </div>
  `;
  document.body.appendChild(dialog);

  // ── Toast area ───────────────────────────────────────────
  const toastArea = document.createElement('div');
  toastArea.id = 'toast-area';
  document.body.appendChild(toastArea);

  // Cache element refs
  _statusMain = document.getElementById('status-main');
  _statusPerf = document.getElementById('status-perf');
  _inspector = inspector;
  _rail = rail;

  // Tab click → bus
  topBar.querySelectorAll('[data-mode-tab]').forEach(btn =>
    btn.addEventListener('click', () => emit('mode:request', btn.dataset.modeTab))
  );

  // About dialog
  topBar.querySelector('#about-btn').addEventListener('click', () => { dialog.hidden = false; });
  document.getElementById('about-close').addEventListener('click', () => { dialog.hidden = true; });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.hidden = true; });

  return { canvas };
}

export function setActiveTab(mode) {
  document.querySelectorAll('[data-mode-tab]').forEach(btn => {
    if (btn.dataset.modeTab === mode) btn.setAttribute('data-active', '');
    else btn.removeAttribute('data-active');
  });
}

export function setRail(items) {
  if (!_rail) return;
  _rail.innerHTML = '';
  for (const item of items) {
    if (item === 'sep') {
      const sep = document.createElement('div');
      sep.className = 'rail-sep';
      _rail.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.className = 'rail-btn';
    btn.title = item.label;
    btn.dataset.railBtn = item.id;
    btn.innerHTML = `${item.icon}`;
    if (item.active) btn.setAttribute('data-active', '');
    btn.addEventListener('click', () => emit('rail:action', item.id));
    _rail.appendChild(btn);
  }
}

export function setInspector(node) {
  if (!_inspector) return;
  _inspector.innerHTML = '';
  if (node) _inspector.appendChild(node);
}

export function setStatus(text, { error = false } = {}) {
  if (!_statusMain) return;
  _statusMain.textContent = text;
  _statusMain.className = error ? 'error' : '';
}

export function setPerf(text) {
  if (_statusPerf) _statusPerf.textContent = text;
}

export function showToast(message, duration = 2500) {
  const area = document.getElementById('toast-area');
  if (!area) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = message;
  area.appendChild(t);
  setTimeout(() => {
    t.classList.add('fade');
    setTimeout(() => t.remove(), 380);
  }, duration);
}
