// Draws the measured drawing primitives (the ones behind the DXF and the PDF) on a 2D canvas.
const INK = '#f1f6ff', SOFT = '#9ebfe6';
const TINT = { FURNITURE: SOFT, FIXTURES: '#c7def7', ELECTRICAL: '#fadb8c', DIMENSIONS: '#b8d6f5', WINDOWS: '#b3ebff' };
export const BLUE = '#0e3366';

export function paintPrims(ctx, prims, k, ox, oy, { shown = 1, pen = 1 } = {}) {
  const P = p => [ox + p[0] * k, oy + p[1] * k], n = shown >= 1 ? prims.length : Math.floor(prims.length * shown);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const p = prims[i], c = TINT[p.layer] || INK; ctx.strokeStyle = ctx.fillStyle = c;
    if (p.t === 'text') {
      ctx.save(); ctx.translate(...P(p.p)); ctx.rotate((-(p.rot || 0) * Math.PI) / 180); ctx.textAlign = p.align === 'middle' ? 'center' : p.align || 'left';
      ctx.font = `${p.bold ? 500 : 400} ${Math.max(7 * pen, p.h * k * 1.25)}px "IBM Plex Mono"`; ctx.fillText(p.s, 0, 0); ctx.restore(); continue;
    }
    ctx.lineWidth = pen * [0.9, 0.9, 1.5, 2.6][p.weight || 1]; ctx.setLineDash(p.dash ? [5 * pen, 4 * pen] : []);
    ctx.beginPath();
    if (p.t === 'line') { ctx.moveTo(...P(p.a)); ctx.lineTo(...P(p.b)); }
    else if (p.t === 'arc') ctx.arc(...P(p.c), p.r * k, (p.a0 * Math.PI) / 180, (p.a1 * Math.PI) / 180);
    else { p.pts.forEach((q, j) => ctx[j ? 'lineTo' : 'moveTo'](...P(q))); if (p.closed || p.t === 'fill') ctx.closePath(); }
    if (p.t === 'fill') { ctx.fillStyle = '#5480b8'; ctx.fill(); } else ctx.stroke();
  }
  ctx.setLineDash([]);
}

export function paintGrid(ctx, w, h, step) {
  ctx.fillStyle = BLUE; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = 'rgba(150,190,240,0.13)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); } for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); } ctx.stroke();
}
