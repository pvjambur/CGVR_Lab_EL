import { moveJoint, moveWall, moveOpening } from '../core/layout-ops.js';
// One state machine per tool. Each gets (ed, p) where p = { sx, sy, wx, wy, button, shift, dbl }.
// ed is the plan-editor API (snap, hitTest, cmd, select, setToolOverlay, redraw, settings, ...).

function roomAt(layout, x, y) {
  for (const r of layout.rooms) if (pointInPoly(x, y, r.poly)) return r.id;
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

// ── Select ────────────────────────────────────────────────────────────────
export const selectTool = {
  name: 'select', key: 'v',
  down(ed, p) {
    const hit = ed.hitTest(p.sx, p.sy);
    ed.select(hit);
    ed.refreshInspector();
    this.drag = null;
    if (!hit) { ed.redraw(); return; }
    const L = ed.layout();
    if (hit.kind === 'wall') {
      const w = L.walls.find(x => x.id === hit.id);
      const da = Math.hypot(...ed.w2s(w.a[0], w.a[1]).map((c, i) => c - [p.sx, p.sy][i]));
      const db = Math.hypot(...ed.w2s(w.b[0], w.b[1]).map((c, i) => c - [p.sx, p.sy][i]));
      if (Math.min(da, db) < 12) this.drag = { kind: 'endpoint', pt: (da < db ? w.a : w.b).slice(), orig: ed.clone() };
      else this.drag = { kind: 'wall', id: w.id, start: [p.wx, p.wy], orig: ed.clone(), moved: false };
    } else if (hit.kind === 'opening') {
      this.drag = { kind: 'opening', id: hit.id, orig: ed.clone() };
    } else if (hit.kind === 'room') {
      const r = L.rooms.find(x => x.id === hit.id);
      for (let i = 0; i < r.poly.length; i++) {
        const [vx, vy] = ed.w2s(r.poly[i][0], r.poly[i][1]);
        if (Math.hypot(vx - p.sx, vy - p.sy) < 12) { this.drag = { kind: 'vertex', id: hit.id, vi: i, orig: ed.clone() }; break; }
      }
    }
    ed.redraw();
  },
  move(ed, p) {
    if (!this.drag) { ed.updateHover(p.sx, p.sy); return; }
    // Every move starts again from the layout as it was at pointer-down, so the
    // drag is exact and never accumulates rounding from earlier frames.
    const d = this.drag, L = structuredClone(d.orig);
    if (d.kind === 'endpoint') {
      const s = ed.snap(p.sx, p.sy, { shift: p.shift });
      moveJoint(L, d.pt, [s.x, s.y]);
    } else if (d.kind === 'wall') {
      const w = L.walls.find(x => x.id === d.id);
      const g = wallNormal(w);
      let dist = (p.wx - d.start[0]) * g.nx + (p.wy - d.start[1]) * g.ny;
      dist = Math.round(dist / 0.05) * 0.05;              // 5 cm steps, like the grid
      if (Math.abs(dist) < 0.05 && !d.moved) return;      // a click selects, it does not move
      d.moved = true;
      moveWall(L, d.id, dist);
    } else if (d.kind === 'opening') {
      const o = L.openings.find(x => x.id === d.id);
      const w = L.walls.find(x => x.id === o.wall);
      moveOpening(L, d.id, ed.projectOffset(w, p.wx, p.wy));
    } else if (d.kind === 'vertex') {
      const s = ed.snap(p.sx, p.sy, { shift: false });
      const r = L.rooms.find(x => x.id === d.id);
      r.poly[d.vi] = [s.x, s.y];
    }
    ed.preview(L); ed.redraw();
  },
  up(ed) {
    if (this.drag) { ed.commitPreview('plan:drag'); this.drag = null; }
  },
  key(ed, e) {
    if (e.key === 'Delete' || e.key === 'Backspace') { const s = ed.selection(); if (s) { ed.cmd.deleteSel(s); ed.select(null); ed.refreshInspector(); } }
  },
  cancel(ed) { this.drag = null; ed.preview(null); ed.redraw(); },
};

// ── Wall ──────────────────────────────────────────────────────────────────
export const wallTool = {
  name: 'wall', key: 'w',
  pts: [],
  down(ed, p) {
    const anchor = this.pts[this.pts.length - 1];
    const s = ed.snap(p.sx, p.sy, { shift: p.shift, lockFrom: anchor });
    if (anchor && near([s.x, s.y], anchor)) return; // ignore zero-length
    this.pts.push([s.x, s.y]);
    if (this.pts.length >= 2) {
      const a = this.pts[this.pts.length - 2], b = this.pts[this.pts.length - 1];
      ed.cmd.addWall(a, b, ed.settings.wallKind === 'ext' ? ed.layout().defaults.extT : ed.layout().defaults.intT);
    }
    ed.setToolOverlay({ draft: { pts: this.pts, cursor: null, showLen: true } });
    ed.redraw();
  },
  move(ed, p) {
    const anchor = this.pts[this.pts.length - 1];
    const s = ed.snap(p.sx, p.sy, { shift: p.shift, lockFrom: anchor });
    ed.setToolOverlay({ draft: { pts: this.pts, cursor: [s.x, s.y], showLen: this.pts.length > 0 } });
    ed.redraw();
  },
  up() {},
  key(ed, e) { if (e.key === 'Escape') this.cancel(ed); },
  cancel(ed) { this.pts = []; ed.setToolOverlay({}); ed.redraw(); },
};

// ── Opening tools (door / window / plain) ───────────────────────────────────
function makeOpeningTool(name, key, kind, widthKey) {
  return {
    name, key, kind,
    move(ed, p) {
      const near = ed.wallUnderCursor(p.sx, p.sy);
      if (!near) { ed.setToolOverlay({}); ed.redraw(); return; }
      const width = ed.settings[widthKey];
      ed.setToolOverlay({ ghost: { w: near.wall, offset: clampNew(near.offset, near.wall, width), width, kind } });
      ed.redraw();
    },
    down(ed, p) {
      const near = ed.wallUnderCursor(p.sx, p.sy);
      if (!near) return;
      const width = ed.settings[widthKey];
      const offset = clampNew(near.offset, near.wall, width);
      const opts = { width };
      if (kind === 'door') {
        const g = wallNormal(near.wall);
        const cx = near.wall.a[0] + g.ux * offset, cy = near.wall.a[1] + g.uy * offset;
        const side = Math.sign((p.wx - cx) * g.nx + (p.wy - cy) * g.ny) || 1;
        opts.swingInto = roomAt(ed.layout(), cx + g.nx * side * 0.1, cy + g.ny * side * 0.1);
        opts.hinge = 'start';
        opts.label = 'Door';
      }
      const id = ed.cmd.addOpening(near.wall.id, kind, offset, opts);
      ed.select({ kind: 'opening', id }); ed.refreshInspector();
      ed.setToolOverlay({}); ed.redraw();
    },
    up() {}, key() {}, cancel(ed) { ed.setToolOverlay({}); ed.redraw(); },
  };
}
export const doorTool = makeOpeningTool('door', 'd', 'door', 'doorW');
export const windowTool = makeOpeningTool('window', 'n', 'window', 'winW');
export const openingTool = makeOpeningTool('opening', 'o', 'opening', 'openW');

// ── Room ────────────────────────────────────────────────────────────────────
export const roomTool = {
  name: 'room', key: 'r',
  pts: [],
  down(ed, p) {
    if (p.dbl && this.pts.length >= 3) return this.close(ed);
    const s = ed.snap(p.sx, p.sy, { shift: false });
    if (this.pts.length >= 3 && near([s.x, s.y], this.pts[0])) return this.close(ed);
    this.pts.push([s.x, s.y]);
    ed.setToolOverlay({ draft: { pts: this.pts, cursor: null, closed: false } });
    ed.redraw();
  },
  move(ed, p) {
    const s = ed.snap(p.sx, p.sy, { shift: false });
    ed.setToolOverlay({ draft: { pts: this.pts, cursor: [s.x, s.y], closed: false } });
    ed.redraw();
  },
  close(ed) {
    if (this.pts.length >= 3) {
      const id = ed.cmd.addRoom(this.pts, ed.settings.roomName, ed.settings.roomFloor);
      ed.select({ kind: 'room', id }); ed.refreshInspector();
    }
    this.cancel(ed);
  },
  up() {}, key(ed, e) { if (e.key === 'Escape') this.cancel(ed); },
  cancel(ed) { this.pts = []; ed.setToolOverlay({}); ed.redraw(); },
};

// ── Calibrate ────────────────────────────────────────────────────────────────
export const calibrateTool = {
  name: 'calibrate', key: 'c',
  pts: [],
  down(ed, p) {
    const w = [p.wx, p.wy];
    if (this.pts.length >= 2) this.pts = [];
    this.pts.push(w);
    if (this.pts.length === 2) {
      ed.settings.calib = { a: this.pts[0], b: this.pts[1] };
      ed.setToolOverlay({ measure: { a: this.pts[0], b: this.pts[1], label: 'enter metres' } });
      ed.refreshInspector();
    } else {
      ed.setToolOverlay({ measure: { a: w, b: w } });
    }
    ed.redraw();
  },
  move(ed, p) {
    if (this.pts.length === 1) { ed.setToolOverlay({ measure: { a: this.pts[0], b: [p.wx, p.wy] } }); ed.redraw(); }
  },
  up() {}, key() {}, cancel(ed) { this.pts = []; ed.settings.calib = null; ed.setToolOverlay({}); ed.redraw(); },
};

export const deleteTool = {
  name: 'delete', key: 'Delete',
  down(ed, p) { const hit = ed.hitTest(p.sx, p.sy); if (hit) { ed.cmd.deleteSel(hit); ed.select(null); ed.refreshInspector(); ed.redraw(); } },
  move(ed, p) { ed.updateHover(p.sx, p.sy); }, up() {}, key() {}, cancel() {},
};

export const TOOLS = {
  select: selectTool, calibrate: calibrateTool, wall: wallTool,
  door: doorTool, window: windowTool, opening: openingTool, room: roomTool, delete: deleteTool,
};

// ── shared helpers ────────────────────────────────────────────────────────────
function near(a, b) { return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4; }
function wallNormal(w) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy) || 1e-6;
  return { ux: dx / len, uy: dy / len, nx: -dy / len, ny: dx / len, len };
}
function wallLen(w) { return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); }
function clampNew(offset, w, width) {
  const len = wallLen(w);
  return Math.max(0.05 + width / 2, Math.min(len - 0.05 - width / 2, offset));
}
