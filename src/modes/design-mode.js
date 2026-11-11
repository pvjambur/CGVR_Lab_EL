import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { on, emit } from '../core/bus.js';
import { applyView, listViews } from '../three/views.js';
import { setRail, setInspector, setViewSwitcher, showDaylightPanel, showAbout } from '../ui/shell.js';
import { mountSunPanel } from '../ui/sun-panel.js';
import { emptyState } from '../ui/inspector.js';
import { MousePointer16, Sofa16, Lightbulb16, Scan16, CircleHelp16 } from '../ui/icons.js';

let _ctx = null;
let _controls = null;
let _railOff = null;
let _viewOff = null;
let _lastView = 'iso';

// Tool rail items for Design mode (tools implemented in later tasks).
const DESIGN_RAIL = [
  { id: 'select',        label: 'Select',        icon: MousePointer16, active: true  },
  { id: 'add-furniture', label: 'Add furniture',  icon: Sofa16                        },
  { id: 'add-light',     label: 'Add light',      icon: Lightbulb16                   },
  { id: 'fit-test',      label: 'Fit test  F',    icon: Scan16                        },
  { id: 'help',          label: 'Help',           icon: CircleHelp16, bottom: true    },
];

function viewSwitcherItems(layout, activeId) {
  const views = listViews(layout);
  const rooms = views.filter(v => !['iso', 'top', 'front'].includes(v));
  const items = [
    { id: 'iso',   label: 'Iso'   },
    { id: 'top',   label: 'Top'   },
    { id: 'front', label: 'Front' },
  ];
  if (rooms.length) {
    items.push('sep');
    for (const r of rooms) items.push({ id: r, label: r.charAt(0).toUpperCase() + r.slice(1) });
  }
  return { items, activeId: activeId || 'iso' };
}

export function enter(ctx) {
  _ctx = ctx;

  _controls = new OrbitControls(ctx.camera, ctx.canvas);
  _controls.enableDamping = true;
  _controls.dampingFactor = 0.08;
  _controls.maxPolarAngle = THREE.MathUtils.degToRad(89);
  _controls.target.set(ctx.house.bounds.cx, 0, ctx.house.bounds.cy);
  _controls.update();

  // Floating view switcher
  const { items, activeId } = viewSwitcherItems(ctx.layout(), _lastView);
  setViewSwitcher(items, activeId);

  _viewOff = on('view:request', id => {
    const ok = applyView(id, ctx.camera, _controls, ctx.layout(), { animate: true });
    if (ok) {
      _lastView = id;
      const { items: newItems } = viewSwitcherItems(ctx.layout(), id);
      setViewSwitcher(newItems, id);
    }
  });

  // Tool rail
  setRail(DESIGN_RAIL);

  _railOff = on('rail:action', id => {
    if (id === 'help') { showAbout(); return; }
    // Other tool actions implemented in later tasks
  });

  // Daylight floating panel
  showDaylightPanel(true);
  mountSunPanel({ onTimeChange: hhmm => emit('sun:changed', hhmm) });

  // Inspector: nothing selected yet
  setInspector(emptyState('Nothing selected'));
}

export function exit() {
  if (_railOff)  { _railOff(); _railOff = null; }
  if (_viewOff)  { _viewOff(); _viewOff = null; }
  if (_controls) { _controls.dispose(); _controls = null; }
  showDaylightPanel(false);
  setViewSwitcher([], '');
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
