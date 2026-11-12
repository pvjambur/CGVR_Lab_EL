// Pure 2D drawing of a layout onto a canvas context. No state, no store access.
// view = { scale (px/m), offsetX, offsetY }; screen = world * scale + offset (y grows down, like the plan image).

const FLOOR_TINT = { wood: '#efe0c8', tileLarge: '#f3f1ea', tileSmall: '#d8e6f1', tileMatte: '#e6e5de' };
const COL = {
  wall: '#2b2b30', door: '#9c5a2c', window: '#5b86c9', opening: '#9a948b',
  accent: '#c25a34', name: '#23262b', dim: '#5d6168',
};

const tx = (v, x) => x * v.scale + v.offsetX;
const ty = (v, y) => y * v.scale + v.offsetY;

export function wallGeo(w) {
  const [ax, ay] = w.a, [bx, by] = w.b;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1e-6;
  const ux = dx / len, uy = dy / len;
  return { ax, ay, bx, by, ux, uy, nx: -uy, ny: ux, len };
}

export function centroid(poly) {
  let x = 0, y = 0;
  for (const [px, py] of poly) { x += px; y += py; }
  return [x / poly.length, y / poly.length];
}

export function bbox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

// Intervals [u0,u1] along a wall that stay solid once the openings are cut out.
export function solidSegments(len, ops) {
  let segs = [[0, len]];
  for (const o of ops) {
    const g0 = o.offset - o.width / 2, g1 = o.offset + o.width / 2;
    const next = [];
    for (const [s, e] of segs) {
      if (g1 <= s || g0 >= e) { next.push([s, e]); continue; }
      if (g0 > s) next.push([s, g0]);
      if (g1 < e) next.push([g1, e]);
    }
    segs = next;
  }
  return segs;
}

function drawGrid(ctx, v, W, H) {
  const wx0 = (0 - v.offsetX) / v.scale, wx1 = (W - v.offsetX) / v.scale;
  const wy0 = (0 - v.offsetY) / v.scale, wy1 = (H - v.offsetY) / v.scale;
  ctx.lineWidth = 1;
  for (let x = Math.ceil(wx0 / 0.5) * 0.5; x <= wx1; x += 0.5) {
    const major = Math.abs(x - Math.round(x)) < 1e-6;
    ctx.strokeStyle = major ? 'rgba(90,80,70,0.16)' : 'rgba(90,80,70,0.07)';
    ctx.beginPath(); ctx.moveTo(tx(v, x), 0); ctx.lineTo(tx(v, x), H); ctx.stroke();
  }
  for (let y = Math.ceil(wy0 / 0.5) * 0.5; y <= wy1; y += 0.5) {
    const major = Math.abs(y - Math.round(y)) < 1e-6;
    ctx.strokeStyle = major ? 'rgba(90,80,70,0.16)' : 'rgba(90,80,70,0.07)';
    ctx.beginPath(); ctx.moveTo(0, ty(v, y)); ctx.lineTo(W, ty(v, y)); ctx.stroke();
  }
}

function drawRoom(ctx, v, r) {
  ctx.beginPath();
  r.poly.forEach(([x, y], i) => { const X = tx(v, x), Y = ty(v, y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
  ctx.closePath();
  ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = FLOOR_TINT[r.floor] || '#eeeae2'; ctx.fill(); ctx.restore();
  if (v.scale < 14) return;
  const c = centroid(r.poly), bb = bbox(r.poly);
  const cx = tx(v, c[0]), cy = ty(v, c[1]);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COL.name; ctx.font = '600 13px system-ui';
  ctx.fillText(r.name.toUpperCase(), cx, cy - 8);
  ctx.fillStyle = COL.dim; ctx.font = '11px system-ui';
  ctx.fillText(`${bb.w.toFixed(1)} x ${bb.h.toFixed(1)} m`, cx, cy + 9);
}

function drawWall(ctx, v, w, ops) {
  const g = wallGeo(w), t = w.t;
  ctx.fillStyle = COL.wall;
  for (const [u0, u1] of solidSegments(g.len, ops)) {
    ctx.beginPath();
    [[u0, -t / 2], [u1, -t / 2], [u1, t / 2], [u0, t / 2]].forEach(([u, nf], i) => {
      const wx = g.ax + g.ux * u + g.nx * nf, wy = g.ay + g.uy * u + g.ny * nf;
      const X = tx(v, wx), Y = ty(v, wy); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    });
    ctx.closePath(); ctx.fill();
  }
}

function drawDoor(ctx, v, w, o, layout) {
  const g = wallGeo(w);
  const hingeU = o.hinge === 'start' ? o.offset - o.width / 2 : o.offset + o.width / 2;
  const Hx = g.ax + g.ux * hingeU, Hy = g.ay + g.uy * hingeU;
  const room = layout.rooms.find(r => r.id === o.swingInto);
  let side = 1;
  if (room) { const c = centroid(room.poly); side = Math.sign((c[0] - Hx) * g.nx + (c[1] - Hy) * g.ny) || 1; }
  const od = { x: g.nx * side, y: g.ny * side };
  const sgn = o.hinge === 'start' ? 1 : -1;
  const cd = { x: g.ux * sgn, y: g.uy * sgn };
  const r = o.width;
  ctx.strokeStyle = COL.door;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(tx(v, Hx), ty(v, Hy)); ctx.lineTo(tx(v, Hx + od.x * r), ty(v, Hy + od.y * r)); ctx.stroke();
  let a0 = Math.atan2(cd.y, cd.x), a1 = Math.atan2(od.y, od.x), d = a1 - a0;
  while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  ctx.lineWidth = 1; ctx.beginPath();
  for (let k = 0; k <= 18; k++) {
    const a = a0 + d * k / 18;
    const X = tx(v, Hx + Math.cos(a) * r), Y = ty(v, Hy + Math.sin(a) * r);
    k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
  }
  ctx.stroke();
}

function drawWindow(ctx, v, w, o) {
  const g = wallGeo(w), g0 = o.offset - o.width / 2, g1 = o.offset + o.width / 2;
  ctx.strokeStyle = COL.window; ctx.lineWidth = 1.5;
  for (const nf of [-0.33, 0, 0.33]) {
    const off = nf * w.t;
    const ax = g.ax + g.ux * g0 + g.nx * off, ay = g.ay + g.uy * g0 + g.ny * off;
    const bx = g.ax + g.ux * g1 + g.nx * off, by = g.ay + g.uy * g1 + g.ny * off;
    ctx.beginPath(); ctx.moveTo(tx(v, ax), ty(v, ay)); ctx.lineTo(tx(v, bx), ty(v, by)); ctx.stroke();
  }
}

function drawPlainOpening(ctx, v, w, o) {
  const g = wallGeo(w), g0 = o.offset - o.width / 2, g1 = o.offset + o.width / 2;
  ctx.strokeStyle = COL.opening; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tx(v, g.ax + g.ux * g0), ty(v, g.ay + g.uy * g0));
  ctx.lineTo(tx(v, g.ax + g.ux * g1), ty(v, g.ay + g.uy * g1));
  ctx.stroke();
}

function drawOpening(ctx, v, w, o, layout) {
  if (o.kind === 'door') drawDoor(ctx, v, w, o, layout);
  else if (o.kind === 'window') drawWindow(ctx, v, w, o);
  else drawPlainOpening(ctx, v, w, o);
}

function strokePoly(ctx, v, poly, close) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => { const X = tx(v, x), Y = ty(v, y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
  if (close) ctx.closePath();
  ctx.stroke();
}

function handle(ctx, X, Y) {
  ctx.fillStyle = '#fff'; ctx.strokeStyle = COL.accent; ctx.lineWidth = 1.5;
  ctx.fillRect(X - 4, Y - 4, 8, 8); ctx.strokeRect(X - 4, Y - 4, 8, 8);
}

function entityOutline(ctx, v, layout, sel, withHandles) {
  ctx.strokeStyle = COL.accent; ctx.lineWidth = 2;
  if (sel.kind === 'wall') {
    const w = layout.walls.find(x => x.id === sel.id); if (!w) return;
    strokePoly(ctx, v, [w.a, w.b], false);
    if (withHandles) { handle(ctx, tx(v, w.a[0]), ty(v, w.a[1])); handle(ctx, tx(v, w.b[0]), ty(v, w.b[1])); }
  } else if (sel.kind === 'room') {
    const r = layout.rooms.find(x => x.id === sel.id); if (!r) return;
    strokePoly(ctx, v, r.poly, true);
    if (withHandles) for (const [x, y] of r.poly) handle(ctx, tx(v, x), ty(v, y));
  } else if (sel.kind === 'opening') {
    const o = layout.openings.find(x => x.id === sel.id); if (!o) return;
    const w = layout.walls.find(x => x.id === o.wall); if (!w) return;
    const g = wallGeo(w);
    const cx = tx(v, g.ax + g.ux * o.offset), cy = ty(v, g.ay + g.uy * o.offset);
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 2 * Math.PI); ctx.stroke();
    if (withHandles) handle(ctx, cx, cy);
  }
}

function drawDraft(ctx, v, draft) {
  ctx.strokeStyle = COL.accent; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  const pts = [...draft.pts];
  if (draft.cursor) pts.push(draft.cursor);
  strokePoly(ctx, v, pts, draft.closed);
  ctx.setLineDash([]);
  for (const [x, y] of draft.pts) handle(ctx, tx(v, x), ty(v, y));
  if (draft.pts.length && draft.cursor && draft.showLen) {
    const a = draft.pts[draft.pts.length - 1], b = draft.cursor;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    ctx.fillStyle = COL.accent; ctx.font = '600 12px ui-monospace, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`${len.toFixed(2)} m`, tx(v, b[0]) + 8, ty(v, b[1]) - 8);
  }
}

function drawGhost(ctx, v, ghost) {
  const w = ghost.w, g = wallGeo(w);
  const g0 = ghost.offset - ghost.width / 2, g1 = ghost.offset + ghost.width / 2;
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = COL.accent;
  ctx.beginPath();
  [[g0, -w.t / 2], [g1, -w.t / 2], [g1, w.t / 2], [g0, w.t / 2]].forEach(([u, nf], i) => {
    const wx = g.ax + g.ux * u + g.nx * nf, wy = g.ay + g.uy * u + g.ny * nf;
    const X = tx(v, wx), Y = ty(v, wy); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
  });
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawMeasure(ctx, v, m) {
  ctx.strokeStyle = COL.accent; ctx.lineWidth = 2;
  strokePoly(ctx, v, [m.a, m.b], false);
  for (const p of [m.a, m.b]) handle(ctx, tx(v, p[0]), ty(v, p[1]));
  if (m.label) {
    const mx = (m.a[0] + m.b[0]) / 2, my = (m.a[1] + m.b[1]) / 2;
    ctx.fillStyle = COL.accent; ctx.font = '600 12px ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(m.label, tx(v, mx), ty(v, my) - 6);
  }
}

function drawFurniture(ctx, v, layout, catalog) {
  if (!layout.furniture?.length) return;
  const byType = catalog ? new Map(catalog.map(i => [i.type, i])) : new Map();
  ctx.save();
  for (const f of layout.furniture) {
    const cat = byType.get(f.type);
    const [w, , d] = cat ? cat.size : [0.8, 0.8, 0.8];
    const yaw = (f.rot?.[1] ?? 0) * (Math.PI / 180);
    const sx = tx(v, f.x), sy = ty(v, f.y);
    const pw = w * v.scale, pd = d * v.scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(yaw);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#a07840';
    ctx.strokeStyle = '#7a5a28';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(-pw / 2, -pd / 2, pw, pd);
    ctx.fill(); ctx.stroke();
    ctx.restore();
    // label at sufficient zoom
    if (v.scale >= 30 && cat) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#23262b';
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cat.label?.split(' ')[0] ?? f.type, sx, sy);
    }
  }
  ctx.restore();
}

export function drawPlan(ctx, layout, view, overlays = {}) {
  const canvas = ctx.canvas, W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#faf8f4'; ctx.fillRect(0, 0, W, H);

  if (overlays.image && layout.plan?.image) {
    const img = overlays.image, ppm = layout.plan.pxPerM || 50;
    const [ox, oy] = layout.plan.originPx || [0, 0];
    const s = view.scale / ppm;
    ctx.save(); ctx.globalAlpha = overlays.imageOpacity ?? 0.6;
    ctx.drawImage(img, tx(view, -ox / ppm), ty(view, -oy / ppm), img.width * s, img.height * s);
    ctx.restore();
  }

  if (view.scale >= 20 && overlays.showGrid !== false) drawGrid(ctx, view, W, H);

  for (const r of layout.rooms) drawRoom(ctx, view, r);

  const opsByWall = new Map();
  for (const o of layout.openings) { if (!opsByWall.has(o.wall)) opsByWall.set(o.wall, []); opsByWall.get(o.wall).push(o); }
  for (const w of layout.walls) drawWall(ctx, view, w, opsByWall.get(w.id) || []);
  for (const w of layout.walls) for (const o of (opsByWall.get(w.id) || [])) drawOpening(ctx, view, w, o, layout);

  if (overlays.catalog) drawFurniture(ctx, view, layout, overlays.catalog);

  if (overlays.hover) entityOutline(ctx, view, layout, overlays.hover, false);
  if (overlays.selection) entityOutline(ctx, view, layout, overlays.selection, true);
  if (overlays.draft) drawDraft(ctx, view, overlays.draft);
  if (overlays.ghost) drawGhost(ctx, view, overlays.ghost);
  if (overlays.measure) drawMeasure(ctx, view, overlays.measure);
}
