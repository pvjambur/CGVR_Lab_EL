// "Structure check" card in the House inspector and the dialog with its graphs.
import { checkStructure } from '../structure/index.js';
import { stressGraphs, dynamicGraphs, graphsCsv } from '../structure/graphs.js';
import { A } from '../structure/loads.js';
import { plot, stressPlan, band, BANDS } from '../structure/plot.js';
import { saveBlob, fileName } from '../export/download.js';

const NOTE = `Preliminary estimate, not a certified design. Assumes load-bearing brick walls, ${A.slab * 1000} mm M20 slabs on simple supports, soil at ${A.soil} kN/m2 and earthquake zone II. A structural engineer must check a real building.`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const FS = 11, W = 330, H = 208;

function svg(g) {
  const q = plot(g, W, H, FS), P = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const body = q.prims.map(p => p.t === 'text' ? `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" class="t-${p.role}" text-anchor="${{ left: 'start', middle: 'middle', right: 'end' }[p.align]}">${esc(p.s)}</text>`
    : p.t === 'rect' ? `<rect x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" width="${p.w.toFixed(1)}" height="${Math.max(0, p.h).toFixed(1)}" rx="${Math.min(p.round || 1, p.h / 2)}" class="f-${p.role}"/>`
    : p.t === 'dot' ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r}" class="f-${p.role} ring"/>`
    : p.t === 'area' ? `<path d="${P(p.pts)}Z" class="f-${p.role} area"/>` : `<path d="${P(p.pts)}" class="l-${p.role}${p.bold ? ' bold' : ''}${p.dash ? ' dash' : ''}"/>`).join('');
  return { q, html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.title)}. ${esc(g.note || '')}">${body}<g class="cursor"></g><rect x="0" y="0" width="${W}" height="${H}" fill="transparent" class="hit"/></svg>` };
}

// Crosshair on curves, one tooltip per bar on bar charts.
function hover(fig, g, q, tip) {
  const hit = fig.querySelector('.hit'), cur = fig.querySelector('.cursor');
  const show = (e, lines) => { tip.innerHTML = lines.map((s, i) => (i ? `<div>${esc(s)}</div>` : `<b>${esc(s)}</b>`)).join(''); tip.hidden = false; const box = tip.parentNode, d = box.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - d.left + 14, d.width - tip.offsetWidth - 8) + 'px'; tip.style.top = (box.scrollTop + Math.max(4, e.clientY - d.top - tip.offsetHeight - 10)) + 'px'; };
  hit.addEventListener('pointermove', e => {
    const b = hit.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H;
    if (g.kind === 'bar') { const h = q.hits.find(k => x >= k.x && x < k.x + k.w); cur.innerHTML = h ? `<rect x="${h.x}" y="${q.box.T}" width="${h.w}" height="${q.box.B - q.box.T}" class="band"/>` : ''; if (h) show(e, h.text); else tip.hidden = true; return; }
    let best = null; for (const s of g.series) for (const p of s.pts) { const d = Math.abs(q.X(p[0]) - x) + (g.dots ? 1 : 0.02) * Math.abs(q.Y(p[1]) - y); if (!best || d < best.d) best = { d, p, s }; }
    const [px, py] = [q.X(best.p[0]), q.Y(best.p[1])]; cur.innerHTML = `<path d="M${px} ${q.box.T}V${q.box.B}" class="l-axis"/><circle cx="${px}" cy="${py}" r="4" class="f-s1 ring"/>`;
    const lv = g.ticksY?.find(k => k[0] === best.p[1]); show(e, [best.s.name, `${g.xLabel}: ${best.p[0].toFixed(2)}`, lv ? lv[1] : `${best.p[1].toFixed(2)} ${g.yLabel}`]);
  });
  hit.addEventListener('pointerleave', () => { cur.innerHTML = ''; tip.hidden = true; });
}

const rows = r => r.checks.map(c => `<div class="flex items-baseline justify-between gap-3" title="${esc(c.note)}"><span class="text-[11px] text-muted-foreground">${esc(c.name)}</span><span class="text-[11px] pw-num text-right ${c.ok ? 'pw-fit-ok' : 'pw-fit-bad'}">${c.ok ? 'OK' : 'Check'} · ${esc(c.value)}</span></div>`).join('');

export function structureCard(l, { el, card, btn, hint }) {
  let r; try { r = checkStructure(l); } catch { r = null; }
  if (!r?.walls.length || !r.slabs.length) return card('Structure check', [hint('Draw walls and rooms first.')]);
  const list = el('div', 'flex flex-col gap-1'); list.innerHTML = rows(r);
  const open = btn('Show stress and vibration graphs', () => openStructure(l)); open.id = 'structure-open';
  return card('Structure check', [list, ...r.advice.map(hint), open, hint('Preliminary estimate, not a certified design.')]);
}

let dlg = null;
export function openStructure(l) {
  const r = checkStructure(l); if (!r.walls.length || !r.slabs.length) return false;
  if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'dialog'; dlg.id = 'structure-dialog'; dlg.setAttribute('aria-labelledby', 'structure-title'); dlg.style.maxWidth = 'none'; dlg.style.width = 'fit-content'; document.body.appendChild(dlg); dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); }); }
  const pick = { slab: r.worst.slab.id, lintel: r.worst.lintel?.id }, opt = (list, v, f) => list.map(q => `<option value="${esc(q.id)}"${q.id === v ? ' selected' : ''}>${esc(f(q))}</option>`).join('');
  const many = r.loads.floors.length > 1;
  dlg.innerHTML = `<div class="pw-struct p-5" style="display:block">
    <div class="flex items-start justify-between gap-4"><div><h2 id="structure-title" class="text-base font-semibold">Stress and vibration</h2><p class="text-muted-foreground text-[12px] mt-1">${esc(NOTE)}</p></div><button class="btn shrink-0" data-variant="ghost" data-size="sm" data-close>Close</button></div>
    <div class="pw-struct-top mt-4"><div class="flex flex-col gap-1">${rows(r)}${r.advice.map(a => `<p class="text-[11px] text-muted-foreground mt-1">${esc(a)}</p>`).join('')}</div><div class="plans"></div></div>
    <div class="flex flex-wrap items-end gap-3 mt-4"><div class="field"><label class="label text-[11px]" for="st-slab">Slab to draw</label><select class="select" id="st-slab">${opt(r.slabs, pick.slab, s => `${s.name}${many ? ', ' + s.floor.toLowerCase() : ''}, ${s.span.toFixed(1)} m`)}</select></div>
      ${pick.lintel ? `<div class="field"><label class="label text-[11px]" for="st-lintel">Lintel to draw</label><select class="select" id="st-lintel">${opt(r.lintels, pick.lintel, t => t.name)}</select></div>` : ''}<button class="btn" data-variant="outline" data-size="sm" id="st-csv">Save numbers (CSV)</button></div>
    <h3 class="text-[13px] font-semibold mt-5 mb-2">Stress and bending</h3><div class="grid-s"></div><h3 class="text-[13px] font-semibold mt-5 mb-2">Dynamics</h3><div class="grid-d"></div><div class="tip" hidden></div></div>`;
  const tip = dlg.querySelector('.tip'), fill = (box, list) => { box.innerHTML = ''; for (const g of list) { const f = document.createElement('figure'), s = svg(g); f.dataset.graph = g.id; f.innerHTML = `<figcaption><b>${esc(g.title)}</b><span>${esc(g.note || '')}</span></figcaption>${s.html}`; box.appendChild(f); hover(f, g, s.q, tip); } };
  const stress = () => fill(dlg.querySelector('.grid-s'), stressGraphs(r, pick));
  stress(); fill(dlg.querySelector('.grid-d'), dynamicGraphs(r));
  dlg.querySelector('.plans').innerHTML = r.loads.floors.map(f => `<figure><figcaption><b>Wall stress, ${esc(f.name.toLowerCase())}</b></figcaption><svg viewBox="0 0 210 170" role="img" aria-label="Walls shaded by the share of their strength in use">${stressPlan(f, 210, 170, 6).map(w => `<line x1="${w.a[0]}" y1="${w.a[1]}" x2="${w.b[0]}" y2="${w.b[1]}" stroke-width="${w.width}" class="b${band(w.use)}"><title>${esc(w.tip)}</title></line>`).join('')}</svg></figure>`).join('') + `<div class="key">${BANDS.map((b, i) => `<span><i class="k${i}"></i>${b[1]}</span>`).join('')}</div>`;
  dlg.querySelector('#st-slab').addEventListener('change', e => { pick.slab = e.target.value; stress(); }); dlg.querySelector('#st-lintel')?.addEventListener('change', e => { pick.lintel = e.target.value; stress(); });
  dlg.querySelector('#st-csv').addEventListener('click', () => saveBlob(new Blob([graphsCsv([...stressGraphs(r, pick), ...dynamicGraphs(r)])], { type: 'text/csv' }), fileName(l, '-structure.csv')));
  if (!dlg.open) dlg.showModal(); return true;
}
