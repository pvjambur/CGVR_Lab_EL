import { getLayout, setLayout, update, undo, redo } from '../core/store.js';
import { createEmptyLayout, nextId, FLOOR_TYPES } from '../core/schema.js';
import { on } from '../core/bus.js';
import { setRail, setInspector, setStatus } from '../ui/shell.js';
import { drawPlan, wallGeo } from './plan-render.js';
import { TOOLS } from './tools.js';
import {
  MousePointer16, Ruler16, Wall16, DoorOpen16, AppWindow16,
  SquareDashed16, MoveHorizontal16, Trash216, CircleHelp16,
} from '../ui/icons.js';

const r3 = v => Math.round(v * 1000) / 1000;

// ── Commands: every mutation goes through the store as one undo step ───────────
function splitWalls(l, pt) {
  for (const w of [...l.walls]) {
    const g = wallGeo(w);
    const t = (pt[0] - g.ax) * g.ux + (pt[1] - g.ay) * g.uy;      // along
    const d = Math.abs((pt[0] - g.ax) * g.nx + (pt[1] - g.ay) * g.ny); // perpendicular
    if (t > 0.02 && t < g.len - 0.02 && d < 0.02) {
      const mid = [r3(g.ax + g.ux * t), r3(g.ay + g.uy * t)];
      const id2 = nextId(l, 'W');
      const idx = l.walls.indexOf(w);
      l.walls.splice(idx, 1, { id: w.id, a: w.a, b: mid, t: w.t }, { id: id2, a: mid, b: w.b, t: w.t });
      for (const o of l.openings) if (o.wall === w.id && o.offset > t) { o.wall = id2; o.offset = r3(o.offset - t); }
      return;
    }
  }
}

export const planCommands = {
  stats: () => { const l = getLayout(); return { walls: l.walls.length, openings: l.openings.length, rooms: l.rooms.length }; },
  newEmpty() { setLayout(createEmptyLayout(), { record: true, reason: 'plan:new' }); },
  async loadSample() { const l = await (await fetch('/samples/2bhk.json')).json(); setLayout(l, { record: true, reason: 'plan:load' }); },
  addWall(a, b, t) {
    let id;
    update(l => {
      splitWalls(l, a); splitWalls(l, b);
      id = nextId(l, 'W');
      l.walls.push({ id, a: [r3(a[0]), r3(a[1])], b: [r3(b[0]), r3(b[1])], t: t ?? l.defaults.intT });
    }, 'plan:wall');
    return id;
  },
  addOpening(wallId, kind, offset, opts = {}) {
    let id;
    update(l => {
      const prefix = kind === 'door' ? 'D' : kind === 'window' ? 'N' : 'O';
      id = nextId(l, prefix);
      const o = {
        id, wall: wallId, kind, offset: r3(offset),
        width: opts.width ?? (kind === 'door' ? 1.0 : 1.2),
        height: opts.height ?? (kind === 'window' ? 1.2 : 2.1),
        sill: opts.sill ?? (kind === 'window' ? 0.9 : 0),
      };
      if (kind === 'door') { o.hinge = opts.hinge || 'start'; o.swingInto = opts.swingInto || null; o.label = opts.label || 'Door'; }
      l.openings.push(o);
    }, 'plan:opening');
    return id;
  },
  addRoom(poly, name, floor) {
    let id;
    update(l => { id = nextId(l, 'R'); l.rooms.push({ id, name: name || 'Room', poly: poly.map(p => [r3(p[0]), r3(p[1])]), floor: floor || 'wood' }); }, 'plan:room');
    return id;
  },
  deleteSel(sel) {
    update(l => {
      if (sel.kind === 'wall') { l.walls = l.walls.filter(w => w.id !== sel.id); l.openings = l.openings.filter(o => o.wall !== sel.id); }
      else if (sel.kind === 'opening') { l.openings = l.openings.filter(o => o.id !== sel.id); }
      else if (sel.kind === 'room') { l.rooms = l.rooms.filter(r => r.id !== sel.id); }
    }, 'plan:delete');
  },
  patch(sel, fields) {
    update(l => {
      const coll = sel.kind === 'wall' ? l.walls : sel.kind === 'room' ? l.rooms : l.openings;
      const it = coll.find(x => x.id === sel.id); if (it) Object.assign(it, fields);
    }, 'plan:edit');
  },
  setMeta(fields) { update(l => Object.assign(l, fields), 'plan:meta'); },
  setPlan(fields) { update(l => Object.assign(l.plan, fields), 'plan:calibrate'); },
  undo, redo,
};

export const planStats = planCommands.stats;

// ── Editor instance ────────────────────────────────────────────────────────
let E = null;

export function mountPlanEditor(container, { onChange, catalog } = {}) {
  const canvas = document.createElement('canvas');
  canvas.id = 'plan-canvas';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair;touch-action:none';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  for (const t of Object.values(TOOLS)) { if ('pts' in t) t.pts = []; t.drag = null; } // clear any stale tool state

  E = {
    canvas, ctx, container, onChange,
    view: { scale: 50, offsetX: 0, offsetY: 0 },
    tool: TOOLS.select, toolName: 'select',
    selection: null, hover: null, overlay: {}, previewLayout: null,
    image: null, imageOpacity: 0.6,
    catalog: catalog?.items ?? null,
    settings: { wallKind: 'int', doorW: 1.0, winW: 1.2, openW: 1.2, roomName: 'Room', roomFloor: 'wood', calib: null },
    pan: null, drawReq: false,
  };

  // Scale canvas to device pixels but keep view in CSS px.
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = container.clientWidth, h = container.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    requestDraw();
  };
  E.resizeObs = new ResizeObserver(resize); E.resizeObs.observe(container);

  loadImage();
  fit();
  buildRail();
  refreshInspector();
  wireEvents();

  E.layoutOff = on('layout:changed', ({ reason }) => {
    if (reason === 'undo' || reason === 'redo') { E.selection = null; E.overlay = {}; }
    if (reason === 'plan:load' || reason === 'plan:new') { E.selection = null; loadImage(); fit(); }
    refreshInspector(); requestDraw(); onChange?.();
  });

  resize();
  updateStatus();
  return E;
}

export function unmountPlanEditor() {
  if (!E) return;
  E.resizeObs.disconnect();
  E.layoutOff?.();
  E.railOff?.();
  if (E.keyHandler) window.removeEventListener('keydown', E.keyHandler);
  if (E.keyUp) window.removeEventListener('keyup', E.keyUp);
  E.canvas.remove();
  E = null;
}

export { planStats as stats };

// ── drawing ──────────────────────────────────────────────────────────────────
function requestDraw() {
  if (!E || E.drawReq) return;
  E.drawReq = true;
  requestAnimationFrame(() => { if (!E) return; E.drawReq = false; render(); });
}
function render() {
  const layout = E.previewLayout || getLayout();
  const overlays = {
    image: E.image, imageOpacity: E.imageOpacity,
    hover: E.hover, selection: E.selection,
    draft: E.overlay.draft, ghost: E.overlay.ghost, measure: E.overlay.measure,
    catalog: E.catalog,
  };
  drawPlan(E.ctx, layout, E.view, overlays);
}

// ── view transform ─────────────────────────────────────────────────────────
function s2w(sx, sy) { return [(sx - E.view.offsetX) / E.view.scale, (sy - E.view.offsetY) / E.view.scale]; }
function w2s(x, y) { return [x * E.view.scale + E.view.offsetX, y * E.view.scale + E.view.offsetY]; }

function fit() {
  const l = getLayout();
  let bb;
  if (l.walls.length) {
    const xs = l.walls.flatMap(w => [w.a[0], w.b[0]]), ys = l.walls.flatMap(w => [w.a[1], w.b[1]]);
    bb = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  } else if (E.image) {
    const ppm = l.plan.pxPerM || 50, [ox, oy] = l.plan.originPx || [0, 0];
    bb = { minX: -ox / ppm, minY: -oy / ppm, maxX: (E.image.width - ox) / ppm, maxY: (E.image.height - oy) / ppm };
  } else { bb = { minX: -1, minY: -1, maxX: 11, maxY: 10 }; }
  const w = E.container.clientWidth || 800, h = E.container.clientHeight || 600;
  const pad = 40;
  const sx = (w - 2 * pad) / Math.max(bb.maxX - bb.minX, 0.5);
  const sy = (h - 2 * pad) / Math.max(bb.maxY - bb.minY, 0.5);
  E.view.scale = Math.max(0.5, Math.min(400, Math.min(sx, sy)));
  E.view.offsetX = (w - (bb.minX + bb.maxX) * E.view.scale) / 2;
  E.view.offsetY = (h - (bb.minY + bb.maxY) * E.view.scale) / 2;
  requestDraw();
}

// ── snapping ───────────────────────────────────────────────────────────────
function snap(sx, sy, { shift = false, lockFrom = null } = {}) {
  const l = getLayout();
  let [wx, wy] = s2w(sx, sy);
  if (shift && lockFrom) { if (Math.abs(wx - lockFrom[0]) > Math.abs(wy - lockFrom[1])) wy = lockFrom[1]; else wx = lockFrom[0]; }
  const tolW = 12 / E.view.scale;
  // 1. endpoints
  let best = null, bestD = tolW;
  for (const w of l.walls) for (const p of [w.a, w.b]) {
    const d = Math.hypot(p[0] - wx, p[1] - wy);
    if (d < bestD) { bestD = d; best = { x: p[0], y: p[1], kind: 'endpoint' }; }
  }
  if (best) return best;
  // 2. on a wall (T-junction)
  let onW = null, onD = tolW;
  for (const w of l.walls) {
    const g = wallGeo(w);
    const t = (wx - g.ax) * g.ux + (wy - g.ay) * g.uy;
    const d = Math.abs((wx - g.ax) * g.nx + (wy - g.ay) * g.ny);
    if (t > 0.05 && t < g.len - 0.05 && d < onD) { onD = d; onW = { x: g.ax + g.ux * t, y: g.ay + g.uy * t, kind: 'wall', wallId: w.id, u: t }; }
  }
  if (onW) return { x: r3(onW.x), y: r3(onW.y), kind: 'wall', wallId: onW.wallId, u: onW.u };
  // 3. grid 0.05
  return { x: Math.round(wx / 0.05) * 0.05, y: Math.round(wy / 0.05) * 0.05, kind: 'grid' };
}

// ── hit testing ──────────────────────────────────────────────────────────────
function projectOffset(w, wx, wy) { const g = wallGeo(w); return (wx - g.ax) * g.ux + (wy - g.ay) * g.uy; }
function wallUnderCursor(sx, sy) {
  const [wx, wy] = s2w(sx, sy); const l = getLayout();
  let best = null, bestD = 24 / E.view.scale;
  for (const w of l.walls) {
    const g = wallGeo(w);
    const t = Math.max(0, Math.min(g.len, (wx - g.ax) * g.ux + (wy - g.ay) * g.uy));
    const d = Math.abs((wx - g.ax) * g.nx + (wy - g.ay) * g.ny);
    if (t > 0 && t < g.len && d < bestD) { bestD = d; best = { wall: w, offset: t }; }
  }
  return best;
}
function hitTest(sx, sy) {
  const [wx, wy] = s2w(sx, sy); const l = getLayout();
  // openings first
  let best = null, bestD = 18 / E.view.scale;
  for (const o of l.openings) {
    const w = l.walls.find(x => x.id === o.wall); if (!w) continue;
    const g = wallGeo(w);
    const cx = g.ax + g.ux * o.offset, cy = g.ay + g.uy * o.offset;
    const d = Math.hypot(cx - wx, cy - wy);
    if (d < bestD) { bestD = d; best = { kind: 'opening', id: o.id }; }
  }
  if (best) return best;
  // walls
  let wBest = null, wD = Infinity;
  for (const w of l.walls) {
    const g = wallGeo(w);
    const t = (wx - g.ax) * g.ux + (wy - g.ay) * g.uy;
    if (t < -0.02 || t > g.len + 0.02) continue;
    const d = Math.abs((wx - g.ax) * g.nx + (wy - g.ay) * g.ny);
    if (d < w.t / 2 + 4 / E.view.scale && d < wD) { wD = d; wBest = { kind: 'wall', id: w.id }; }
  }
  if (wBest) return wBest;
  // rooms
  for (const r of l.rooms) if (pointInPoly(wx, wy, r.poly)) return { kind: 'room', id: r.id };
  return null;
}
function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ── editor API handed to the tools ────────────────────────────────────────────
function ed() {
  return {
    cmd: planCommands, settings: E.settings,
    layout: getLayout, clone: () => structuredClone(getLayout()),
    s2w, w2s, snap, hitTest, wallUnderCursor, projectOffset,
    select: (s) => { E.selection = s; }, selection: () => E.selection,
    setToolOverlay: (o) => { E.overlay = o || {}; }, redraw: requestDraw,
    preview: (l) => { E.previewLayout = l; }, commitPreview: (reason) => { if (E.previewLayout) { setLayout(E.previewLayout, { record: true, reason }); E.previewLayout = null; } },
    updateHover: (sx, sy) => { const h = hitTest(sx, sy); const changed = JSON.stringify(h) !== JSON.stringify(E.hover); E.hover = h; if (changed) requestDraw(); },
    refreshInspector, status: setStatus, setTool,
  };
}

// ── events ───────────────────────────────────────────────────────────────────
function wireEvents() {
  const c = E.canvas;
  const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const makeP = (e, dbl = false) => { const [sx, sy] = pos(e); const [wx, wy] = s2w(sx, sy); return { sx, sy, wx, wy, button: e.button, shift: e.shiftKey, dbl }; };

  c.addEventListener('pointerdown', (e) => {
    c.setPointerCapture(e.pointerId);
    if (e.button === 1 || (e.button === 0 && E.spaceDown)) { E.pan = { x: e.clientX, y: e.clientY, ox: E.view.offsetX, oy: E.view.offsetY }; return; }
    if (e.button !== 0) { E.tool.cancel?.(ed()); return; }
    E.tool.down?.(ed(), makeP(e));
    updateStatus();
  });
  c.addEventListener('pointermove', (e) => {
    if (E.pan) { E.view.offsetX = E.pan.ox + (e.clientX - E.pan.x); E.view.offsetY = E.pan.oy + (e.clientY - E.pan.y); requestDraw(); return; }
    E.tool.move?.(ed(), makeP(e));
  });
  c.addEventListener('pointerup', (e) => { if (E.pan) { E.pan = null; return; } E.tool.up?.(ed(), makeP(e)); updateStatus(); });
  c.addEventListener('dblclick', (e) => E.tool.down?.(ed(), makeP(e, true)));
  c.addEventListener('contextmenu', (e) => { e.preventDefault(); E.tool.cancel?.(ed()); });
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [sx, sy] = pos(e); const [wx, wy] = s2w(sx, sy);
    const f = Math.exp(-e.deltaY * 0.0015);
    E.view.scale = Math.max(0.5, Math.min(400, E.view.scale * f));
    E.view.offsetX = sx - wx * E.view.scale; E.view.offsetY = sy - wy * E.view.scale;
    requestDraw();
  }, { passive: false });

  E.keyHandler = (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (e.key === ' ') { E.spaceDown = true; return; }
    if (e.key === 'f' || e.key === 'F') { fit(); return; }
    const byKey = { v: 'select', c: 'calibrate', w: 'wall', d: 'door', n: 'window', o: 'opening', r: 'room' };
    const k = e.key.toLowerCase();
    if (byKey[k]) { setTool(byKey[k]); return; }
    E.tool.key?.(ed(), e);
    requestDraw(); updateStatus();
  };
  E.keyUp = (e) => { if (e.key === ' ') E.spaceDown = false; };
  window.addEventListener('keydown', E.keyHandler);
  window.addEventListener('keyup', E.keyUp);
}

function setTool(name) {
  if (!TOOLS[name]) return;
  E.tool.cancel?.(ed());
  E.tool = TOOLS[name]; E.toolName = name;
  E.overlay = {}; E.hover = null;
  buildRail(); updateStatus(); requestDraw();
}

// ── rail ─────────────────────────────────────────────────────────────────────
const PLAN_ICONS = {
  select:    MousePointer16,
  calibrate: Ruler16,
  wall:      Wall16,
  door:      DoorOpen16,
  window:    AppWindow16,
  opening:   MoveHorizontal16,
  room:      SquareDashed16,
  delete:    Trash216,
};
const PLAN_LABELS = {
  select: 'Select  V', calibrate: 'Calibrate  C', wall: 'Wall  W',
  door: 'Door  D', window: 'Window  N', opening: 'Opening  O',
  room: 'Room  R', delete: 'Delete  Del',
};
function buildRail() {
  const order = ['select', 'calibrate', 'wall', 'door', 'window', 'opening', 'room', 'sep', 'delete'];
  setRail(order.map(id => id === 'sep' ? 'sep' : ({
    id, label: PLAN_LABELS[id] || id, icon: PLAN_ICONS[id] || '', active: id === E.toolName,
  })));
  E.railOff?.();
  E.railOff = on('rail:action', id => setTool(id));
}

function updateStatus() {
  const l = getLayout();
  setStatus(`Plan . ${E.toolName} . ${l.walls.length} walls . ${l.openings.length} openings . ${l.rooms.length} rooms`);
}

// ── inspector ────────────────────────────────────────────────────────────────
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

function refreshInspector() {
  if (!E) return;
  const sel = E.selection, l = getLayout();
  const wrap = document.createElement('div');
  if (!sel) wrap.appendChild(noneInspector(l));
  else if (sel.kind === 'wall') wrap.appendChild(wallInspector(l, sel));
  else if (sel.kind === 'opening') wrap.appendChild(openingInspector(l, sel));
  else if (sel.kind === 'room') wrap.appendChild(roomInspector(l, sel));
  setInspector(wrap);
}

function row(label, control) {
  const d = document.createElement('div');
  d.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-bottom:10px';
  const lb = document.createElement('label'); lb.textContent = label; lb.style.cssText = 'font-size:12px;color:var(--ink-2)';
  d.appendChild(lb); d.appendChild(control); return d;
}
function btn(text, fn, primary) {
  const b = document.createElement('button');
  b.textContent = text;
  b.style.cssText = `height:32px;border-radius:6px;border:1px solid var(--line);cursor:pointer;font-family:var(--font);font-size:13px;margin-top:4px;width:100%;${primary ? 'background:var(--accent);color:#fff;border-color:var(--accent)' : 'background:var(--paper-2);color:var(--ink)'}`;
  b.addEventListener('click', fn); return b;
}
function selectBox(options, value, fn) {
  const s = document.createElement('select');
  for (const [val, text] of options) { const o = document.createElement('option'); o.value = val; o.textContent = text; if (val === value) o.selected = true; s.appendChild(o); }
  s.addEventListener('change', () => fn(s.value)); return s;
}
function numInput(value, fn, step = 0.05) {
  const i = document.createElement('input'); i.type = 'number'; i.step = step; i.value = value;
  i.addEventListener('change', () => fn(parseFloat(i.value))); i.style.width = '100%'; return i;
}

function noneInspector(l) {
  const box = document.createElement('div');
  box.appendChild(el('<div class="inspector-section-title">Layout</div>'));
  const name = document.createElement('input'); name.type = 'text'; name.value = l.name; name.style.width = '100%';
  name.addEventListener('change', () => planCommands.setMeta({ name: name.value }));
  box.appendChild(row('Name', name));

  const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg';
  file.addEventListener('change', () => file.files[0] && uploadImage(file.files[0]));
  box.appendChild(row('Plan image', file));

  const op = document.createElement('input'); op.type = 'range'; op.min = 0; op.max = 1; op.step = 0.05; op.value = E.imageOpacity; op.style.width = '100%';
  op.addEventListener('input', () => { E.imageOpacity = parseFloat(op.value); requestDraw(); });
  box.appendChild(row('Image opacity', op));

  box.appendChild(el(`<div style="font-size:12px;color:var(--ink-2);margin-bottom:10px">Calibration: ${(l.plan.pxPerM || 0).toFixed(0)} px per m</div>`));

  const north = numInput(l.northDeg || 0, v => planCommands.setMeta({ northDeg: ((v % 360) + 360) % 360 }), 1);
  box.appendChild(row('North (deg)', north));

  if (E.toolName === 'calibrate' && E.settings.calib) box.appendChild(calibrateControls(l));

  box.appendChild(btn('Load sample layout', async () => { await planCommands.loadSample(); }));
  box.appendChild(btn('New empty layout', () => planCommands.newEmpty()));
  return box;
}

function calibrateControls(l) {
  const d = document.createElement('div');
  d.style.cssText = 'margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:6px';
  d.appendChild(el('<div style="font-size:12px;color:var(--ink-2);margin-bottom:6px">Real distance of the measured line</div>'));
  const inp = numInput(10, () => {}, 0.1);
  d.appendChild(row('Metres', inp));
  d.appendChild(btn('Set scale', () => {
    const { a, b } = E.settings.calib;
    const pxSep = Math.hypot(b[0] - a[0], b[1] - a[1]) * (l.plan.pxPerM || 50);
    const metres = parseFloat(inp.value);
    if (metres > 0.01) { planCommands.setPlan({ pxPerM: pxSep / metres }); E.settings.calib = null; E.overlay = {}; requestDraw(); }
  }, true));
  return d;
}

function wallInspector(l, sel) {
  const w = l.walls.find(x => x.id === sel.id); if (!w) return document.createElement('div');
  const box = document.createElement('div');
  box.appendChild(el(`<div class="inspector-section-title">Wall ${w.id}</div>`));
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  box.appendChild(el(`<div style="font-size:12px;color:var(--ink-2);margin-bottom:10px">Length ${len.toFixed(2)} m</div>`));
  box.appendChild(row('Thickness', selectBox([['0.23', 'Exterior 230 mm'], ['0.115', 'Interior 115 mm']], String(w.t), v => planCommands.patch(sel, { t: parseFloat(v) }))));
  box.appendChild(btn('Delete wall', () => { planCommands.deleteSel(sel); E.selection = null; refreshInspector(); }));
  return box;
}

function openingInspector(l, sel) {
  const o = l.openings.find(x => x.id === sel.id); if (!o) return document.createElement('div');
  const box = document.createElement('div');
  box.appendChild(el(`<div class="inspector-section-title">${o.kind[0].toUpperCase() + o.kind.slice(1)} ${o.id}</div>`));
  box.appendChild(row('Width', numInput(o.width, v => planCommands.patch(sel, { width: v }))));
  if (o.kind !== 'opening') box.appendChild(row('Height', numInput(o.height, v => planCommands.patch(sel, { height: v }))));
  if (o.kind === 'window') box.appendChild(row('Sill', numInput(o.sill, v => planCommands.patch(sel, { sill: v }))));
  if (o.kind === 'door') {
    box.appendChild(row('Hinge', selectBox([['start', 'Start'], ['end', 'End']], o.hinge, v => planCommands.patch(sel, { hinge: v }))));
    box.appendChild(row('Swing into', selectBox(l.rooms.map(r => [r.id, r.name]), o.swingInto, v => planCommands.patch(sel, { swingInto: v }))));
    const lab = document.createElement('input'); lab.type = 'text'; lab.value = o.label || ''; lab.style.width = '100%';
    lab.addEventListener('change', () => planCommands.patch(sel, { label: lab.value }));
    box.appendChild(row('Label', lab));
  }
  box.appendChild(btn('Delete', () => { planCommands.deleteSel(sel); E.selection = null; refreshInspector(); }));
  return box;
}

function roomInspector(l, sel) {
  const r = l.rooms.find(x => x.id === sel.id); if (!r) return document.createElement('div');
  const box = document.createElement('div');
  box.appendChild(el(`<div class="inspector-section-title">Room ${r.id}</div>`));
  const name = document.createElement('input'); name.type = 'text'; name.value = r.name; name.style.width = '100%';
  name.addEventListener('change', () => planCommands.patch(sel, { name: name.value }));
  box.appendChild(row('Name', name));
  box.appendChild(row('Floor', selectBox(FLOOR_TYPES.map(f => [f, f]), r.floor, v => planCommands.patch(sel, { floor: v }))));
  let area = 0; for (let i = 0; i < r.poly.length; i++) { const [x0, y0] = r.poly[i], [x1, y1] = r.poly[(i + 1) % r.poly.length]; area += x0 * y1 - x1 * y0; }
  box.appendChild(el(`<div style="font-size:12px;color:var(--ink-2);margin-bottom:10px">Area ${Math.abs(area / 2).toFixed(1)} m²</div>`));
  box.appendChild(btn('Delete room', () => { planCommands.deleteSel(sel); E.selection = null; refreshInspector(); }));
  return box;
}

// ── plan image ───────────────────────────────────────────────────────────────
function loadImage() {
  const src = getLayout().plan?.image;
  if (!src) { E.image = null; return; }
  const img = new Image();
  img.onload = () => { E.image = img; requestDraw(); };
  img.src = src;
}

function uploadImage(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const long = Math.max(img.width, img.height);
      const s = Math.min(1, 1600 / long);
      const cv = document.createElement('canvas'); cv.width = img.width * s; cv.height = img.height * s;
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const dataUrl = cv.toDataURL('image/jpeg', 0.85);
      planCommands.setPlan({ image: dataUrl, pxPerM: 50, originPx: [0, 0] });
      loadImage();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
