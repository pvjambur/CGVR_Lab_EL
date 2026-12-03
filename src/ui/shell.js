import { emit } from '../core/bus.js';
import {
  House14, Download14, Grid2x214, SlidersHorizontal16, Search13, Sun14,
  Sun16, Moon16, Monitor16,
} from './icons.js';
import { getAppearance, setAppearance } from './appearance.js';

let _statusMain = null, _statusPerf = null, _inspector = null, _rail = null;
let _viewSwitcher = null, _daylightPanel = null, _resultCallout = null;
let _aboutDialog = null;

// ── Appearance popover HTML ───────────────────────────────────────────────────
function _appearanceHTML() {
  const app = getAppearance();
  const themeBtn = (t, label, ico) =>
    `<button class="btn flex-1" data-size="xs" data-variant="${app.theme === t ? 'outline' : 'ghost'}" data-ap-theme="${t}" aria-label="${label}">${ico}${label}</button>`;
  const densityBtn = (d, label) =>
    `<button class="btn flex-1" data-size="xs" data-variant="${app.density === d ? 'outline' : 'ghost'}" data-ap-density="${d}">${label}</button>`;
  const accents = [
    { key: 'terracotta', color: 'oklch(0.556 0.146 38)', label: 'Terracotta' },
    { key: 'indigo',     color: 'oklch(0.520 0.170 265)', label: 'Indigo' },
    { key: 'teal',       color: 'oklch(0.520 0.110 185)', label: 'Teal' },
    { key: 'amber',      color: 'oklch(0.560 0.145 72)',  label: 'Amber' },
    { key: 'slate',      color: 'oklch(0.450 0.030 265)', label: 'Slate' },
  ];
  const swatches = accents.map(a =>
    `<button class="ap-swatch" style="background:${a.color}" data-ap-accent="${a.key}" ${app.accent === a.key ? 'data-active' : ''} aria-label="${a.label}" title="${a.label}"></button>`
  ).join('');

  return `
    <header><h2 class="text-sm font-semibold">Appearance</h2></header>
    <section class="flex flex-col gap-4 pt-2">
      <div>
        <div class="text-[11px] text-muted-foreground mb-1.5">Theme</div>
        <div class="flex gap-1">
          ${themeBtn('system', 'System', Monitor16)}
          ${themeBtn('light',  'Light',  Sun16)}
          ${themeBtn('dark',   'Dark',   Moon16)}
        </div>
      </div>
      <div>
        <div class="text-[11px] text-muted-foreground mb-1.5">Accent</div>
        <div class="flex gap-2 items-center">${swatches}</div>
      </div>
      <div>
        <div class="text-[11px] text-muted-foreground mb-1.5">Density</div>
        <div class="flex gap-1">
          ${densityBtn('comfortable', 'Comfortable')}
          ${densityBtn('compact',     'Compact')}
        </div>
      </div>
      <label class="flex items-center justify-between gap-2">
        <span class="text-[13px]">Reduce motion</span>
        <input id="ap-reduce-motion" type="checkbox" role="switch" class="input" ${getAppearance().reduceMotion ? 'checked' : ''}>
      </label>
    </section>
  `;
}

// ── Mount ─────────────────────────────────────────────────────────────────────
export function mountShell() {
  document.body.className = 'bg-background text-foreground font-sans text-[13px] antialiased overflow-hidden';
  document.body.innerHTML = '';

  const shell = document.createElement('div');
  shell.id = 'app-shell';
  shell.className = 'flex h-screen w-screen flex-col';

  shell.innerHTML = `
    <header class="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-sidebar px-3">
      <div class="flex items-center gap-2 pr-2 shrink-0">
        <div class="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground shrink-0">
          ${House14}
        </div>
        <span class="font-semibold tracking-tight">PlanWalk</span>
      </div>

      <div class="tabs shrink-0">
        <nav role="tablist" aria-orientation="horizontal">
          <button type="button" role="tab" aria-selected="false" data-mode-tab="plan">Plan</button>
          <button type="button" role="tab" aria-selected="false" data-mode-tab="design">Design</button>
          <button type="button" role="tab" aria-selected="false" data-mode-tab="walk">Walk</button>
          <button type="button" role="tab" aria-selected="false" data-mode-tab="ar">AR</button>
        </nav>
      </div>

      <div class="ml-auto flex items-center gap-2">
        <span id="layout-name" class="text-muted-foreground hidden lg:inline">Sample 2BHK</span>
        <button class="btn" data-size="sm" data-variant="outline" id="save-btn" aria-label="Save layout">
          ${Download14} Save
        </button>
        <button class="btn" data-size="sm" data-variant="primary" id="ar-btn" aria-label="Share in AR">
          ${Grid2x214} Share in AR
        </button>
        <div class="popover relative">
          <button class="btn" data-size="icon" data-variant="ghost" aria-label="Appearance" aria-expanded="false">
            ${SlidersHorizontal16}
          </button>
          <div data-popover class="card absolute right-0 top-full mt-1 w-72 shadow-lg z-50 p-4 max-h-[calc(100vh-3.5rem)] overflow-y-auto" aria-hidden="true">
            ${_appearanceHTML()}
          </div>
        </div>
      </div>
    </header>

    <div class="flex min-h-0 flex-1">
      <aside id="tool-rail" class="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-sidebar py-2"></aside>

      <main id="viewport-wrap" class="relative min-w-0 flex-1 overflow-hidden">
        <canvas id="viewport" class="block w-full h-full"></canvas>

        <div id="view-switcher" class="pw-glass absolute left-3 top-3 items-center gap-1 rounded-lg p-1 shadow-sm" style="display:none"></div>

        <div id="daylight-panel" class="pw-glass absolute bottom-3 left-3 w-72 rounded-lg p-3 shadow-sm" style="display:none">
          <div class="mb-2 flex items-center justify-between">
            <span class="flex items-center gap-1.5 font-medium">
              ${Sun14} Daylight
            </span>
            <span id="sun-readout" class="pw-num text-muted-foreground text-[11px]">10:00</span>
          </div>
          <input id="sun-slider" type="range" min="360" max="1200" step="15" value="600" class="input w-full" aria-label="Time of day">
          <div class="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>06:00</span><span>13:00</span><span>20:00</span>
          </div>
        </div>

        <div id="result-callout" class="pw-glass absolute right-3 top-3 w-64 rounded-lg p-3 shadow-sm" style="display:none"></div>

        <button id="ai-pill" type="button" class="pw-glass absolute bottom-3 right-3 z-30 flex items-center gap-2 rounded-full px-3 py-1.5 text-muted-foreground shadow-sm text-[12px] cursor-pointer" aria-label="Open the assistant">
          ${Search13} Ask or scan a drawing <kbd class="kbd">Ctrl</kbd><kbd class="kbd">K</kbd>
        </button>
      </main>

      <aside id="inspector" class="flex w-[300px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-sidebar p-3"></aside>
    </div>

    <footer class="flex h-7 shrink-0 items-center gap-3 border-t border-border bg-sidebar px-3 text-[11px] text-muted-foreground">
      <span id="status-main"></span>
      <span class="ml-auto pw-num" id="status-perf"></span>
    </footer>
  `;

  document.body.appendChild(shell);

  // Native dialog for About
  _aboutDialog = document.createElement('dialog');
  _aboutDialog.id = 'about-dialog';
  _aboutDialog.className = 'dialog';
  _aboutDialog.innerHTML = `
    <div class="p-6 max-w-sm">
      <h2 class="text-base font-semibold mb-3">PlanWalk</h2>
      <p class="text-muted-foreground leading-relaxed mb-2">RVCE CGVR Lab &mdash; Part B project. Turns a 2D floor plan into a walkable furnished 3D house with AR.</p>
      <p class="text-muted-foreground leading-relaxed mb-0">
        <strong class="text-foreground">3D Models:</strong> Kenney Furniture Kit &mdash; CC0 1.0 Universal.<br>
        <strong class="text-foreground">Renderer:</strong> Three.js r183 &mdash; MIT licence.
      </p>
      <div class="flex justify-end mt-4">
        <button class="btn" data-variant="outline" data-size="sm" id="about-close">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(_aboutDialog);

  // Basecoat toaster (id="toaster" is required by toast.js selector)
  const toaster = document.createElement('div');
  toaster.id = 'toaster';
  toaster.className = 'toaster';
  toaster.setAttribute('data-align', 'center');
  document.body.appendChild(toaster);

  // Cache refs
  _statusMain   = document.getElementById('status-main');
  _statusPerf   = document.getElementById('status-perf');
  _inspector    = document.getElementById('inspector');
  _rail         = document.getElementById('tool-rail');
  _viewSwitcher = document.getElementById('view-switcher');
  _daylightPanel = document.getElementById('daylight-panel');
  _resultCallout = document.getElementById('result-callout');

  // Tab clicks → bus
  document.querySelectorAll('[data-mode-tab]').forEach(btn =>
    btn.addEventListener('click', () => emit('mode:request', btn.dataset.modeTab))
  );

  // About dialog
  document.getElementById('about-close').addEventListener('click', () => _aboutDialog.close());
  _aboutDialog.addEventListener('click', e => { if (e.target === _aboutDialog) _aboutDialog.close(); });

  // Appearance popover wiring
  _wireAppearance();

  return { canvas: document.getElementById('viewport') };
}

// ── Appearance popover wiring ─────────────────────────────────────────────────
function _wireAppearance() {
  const popoverContent = document.querySelector('[data-popover]');
  if (!popoverContent) return;

  popoverContent.addEventListener('click', e => {
    const themeBtn = e.target.closest('[data-ap-theme]');
    const accentBtn = e.target.closest('[data-ap-accent]');
    const densityBtn = e.target.closest('[data-ap-density]');
    const motionSwitch = e.target.closest('#ap-reduce-motion');

    if (themeBtn) {
      setAppearance({ theme: themeBtn.dataset.apTheme });
      _refreshAppearancePopover();
    }
    if (accentBtn) {
      setAppearance({ accent: accentBtn.dataset.apAccent });
      _refreshAppearancePopover();
    }
    if (densityBtn) {
      setAppearance({ density: densityBtn.dataset.apDensity });
      _refreshAppearancePopover();
    }
    if (motionSwitch) {
      setAppearance({ reduceMotion: motionSwitch.checked });
    }
  });
}

function _refreshAppearancePopover() {
  const popoverContent = document.querySelector('[data-popover]');
  if (!popoverContent) return;
  const wasHidden = popoverContent.getAttribute('aria-hidden');
  popoverContent.innerHTML = _appearanceHTML();
  _wireAppearance();
  popoverContent.setAttribute('aria-hidden', wasHidden);
}

// ── Tab state ─────────────────────────────────────────────────────────────────
export function setActiveTab(mode) {
  document.querySelectorAll('[data-mode-tab]').forEach(btn => {
    const active = btn.dataset.modeTab === mode;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

// ── Rail ──────────────────────────────────────────────────────────────────────
export function setRail(items) {
  if (!_rail) return;
  _rail.innerHTML = '';
  for (const item of items) {
    if (item === 'sep') {
      const sep = document.createElement('div');
      sep.className = 'my-1 h-px w-7 bg-border';
      _rail.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.setAttribute('data-size', 'icon');
    btn.setAttribute('data-variant', item.active ? 'outline' : 'ghost');
    btn.setAttribute('data-tooltip', item.tooltip || item.label);
    btn.setAttribute('data-side', 'right');
    btn.setAttribute('aria-label', item.label);
    btn.dataset.railBtn = item.id;
    btn.innerHTML = item.icon;
    btn.addEventListener('click', () => emit('rail:action', item.id));
    if (item.bottom) {
      const wrap = document.createElement('div');
      wrap.className = 'mt-auto';
      wrap.appendChild(btn);
      _rail.appendChild(wrap);
    } else {
      _rail.appendChild(btn);
    }
  }
}

// ── Floating view switcher ────────────────────────────────────────────────────
export function setViewSwitcher(items, activeId) {
  if (!_viewSwitcher) return;
  if (!items?.length) { _viewSwitcher.style.display = 'none'; return; }
  _viewSwitcher.innerHTML = '';
  _viewSwitcher.style.display = 'flex';
  for (const item of items) {
    if (item === 'sep') {
      const sep = document.createElement('span');
      sep.className = 'mx-1 h-5 w-px bg-border';
      _viewSwitcher.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.setAttribute('data-size', 'xs');
    btn.setAttribute('data-variant', item.id === activeId ? 'primary' : 'ghost');
    btn.dataset.viewBtn = item.id;
    btn.textContent = item.label;
    btn.addEventListener('click', () => emit('view:request', item.id));
    _viewSwitcher.appendChild(btn);
  }
}

// ── Floating daylight panel ───────────────────────────────────────────────────
export function showDaylightPanel(visible) {
  if (_daylightPanel) _daylightPanel.style.display = visible ? 'block' : 'none';
}

// ── Result callout ────────────────────────────────────────────────────────────
export function showResultCallout(html) {
  if (!_resultCallout) return;
  if (!html) { _resultCallout.style.display = 'none'; return; }
  _resultCallout.innerHTML = html;
  _resultCallout.style.display = 'block';
}

// ── Inspector ─────────────────────────────────────────────────────────────────
export function setInspector(node) {
  if (!_inspector) return;
  _inspector.innerHTML = '';
  if (node) _inspector.appendChild(node);
}

// ── Status bar ────────────────────────────────────────────────────────────────
export function setStatus(text, { error = false } = {}) {
  if (!_statusMain) return;
  _statusMain.textContent = text;
  _statusMain.className = error ? 'text-destructive' : '';
}

export function setPerf(text) {
  if (_statusPerf) _statusPerf.textContent = text;
}

// ── Toast (Basecoat toaster API) ──────────────────────────────────────────────
export function showToast(message, duration = 2500) {
  const toasterEl = document.getElementById('toaster');
  if (toasterEl?.toast) {
    toasterEl.toast({ title: message, duration, category: 'info' });
  } else {
    // Pre-init fallback: inject a raw toast element
    if (!toasterEl) return;
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.innerHTML = `<div class="toast-content"><section><h2>${message}</h2></section></div>`;
    toasterEl.appendChild(t);
    setTimeout(() => t.remove(), duration + 400);
  }
}

// ── About dialog ──────────────────────────────────────────────────────────────
export function showAbout() {
  _aboutDialog?.showModal();
}
