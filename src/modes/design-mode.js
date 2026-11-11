import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { on, emit } from '../core/bus.js';
import { applyView, listViews } from '../three/views.js';
import { setRail, setInspector } from '../ui/shell.js';
import { mountSunPanel } from '../ui/sun-panel.js';

let _ctx = null;
let _controls = null;
let _railOff = null;
let _sunContainer = null;

function isoIcon() {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M8 2 L14 5.5 L14 10.5 L8 14 L2 10.5 L2 5.5 Z"/>
    <path d="M8 2 L8 8 M2 5.5 L8 8 L14 5.5"/>
  </svg>`;
}

function topIcon() {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
    <rect x="3" y="3" width="10" height="10" rx="1"/>
    <line x1="8" y1="1" x2="8" y2="3"/>
    <line x1="8" y1="13" x2="8" y2="15"/>
    <line x1="1" y1="8" x2="3" y2="8"/>
    <line x1="13" y1="8" x2="15" y2="8"/>
  </svg>`;
}

function frontIcon() {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
    <rect x="2" y="6" width="12" height="8" rx="1"/>
    <path d="M2 6 L8 2 L14 6"/>
  </svg>`;
}

function roomIcon() {
  return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
    <rect x="3" y="3" width="10" height="10" rx="1"/>
    <circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none"/>
  </svg>`;
}

function buildRailItems(layout) {
  const views = listViews(layout);
  const rooms = views.filter(v => !['iso', 'top', 'front'].includes(v));
  const items = [
    { id: 'iso',   label: 'Iso',   icon: isoIcon() },
    { id: 'top',   label: 'Top',   icon: topIcon() },
    { id: 'front', label: 'Front', icon: frontIcon() },
  ];
  if (rooms.length) {
    items.push('sep');
    for (const r of rooms) {
      const label = r.charAt(0).toUpperCase() + r.slice(1);
      items.push({ id: r, label, icon: roomIcon() });
    }
  }
  return items;
}

export function enter(ctx) {
  _ctx = ctx;

  _controls = new OrbitControls(ctx.camera, ctx.canvas);
  _controls.enableDamping = true;
  _controls.dampingFactor = 0.08;
  _controls.maxPolarAngle = THREE.MathUtils.degToRad(89);
  _controls.target.set(ctx.house.bounds.cx, 0, ctx.house.bounds.cy);
  _controls.update();

  setRail(buildRailItems(ctx.layout()));

  // Rail button → view preset (animated)
  _railOff = on('rail:action', id => {
    applyView(id, ctx.camera, _controls, ctx.layout(), { animate: true });
  });

  // Sun panel in inspector when nothing is selected
  _sunContainer = document.createElement('div');
  mountSunPanel(_sunContainer, {
    onTimeChange: hhmm => emit('sun:changed', hhmm),
  });
  setInspector(_sunContainer);
}

export function exit() {
  if (_railOff) { _railOff(); _railOff = null; }
  if (_controls) { _controls.dispose(); _controls = null; }
  _sunContainer = null;
  _ctx = null;
}

export function getControls() { return _controls; }

export function update(dt) {
  if (!_ctx || !_controls) return;
  _controls.update();
  const H = _ctx.layout().defaults.wallHeight;
  const ghost = _ctx.camera.position.y > H;
  _ctx.materials.ceiling.colorWrite = !ghost;
  _ctx.materials.ceiling.depthWrite = !ghost;
}
