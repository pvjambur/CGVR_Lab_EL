// Minimal vector PDF writer: lines, polygons, arcs and text in the built-in Courier and
// Helvetica faces. Coordinates are millimetres from the top left of the page.
const K = 72 / 25.4;
const f = v => (Math.round(v * 1000) / 1000).toString();
const esc = s => String(s).replace(/[^\x20-\x7e]/g, '-').replace(/([\\()])/g, '\\$1');
const FONTS = ['Courier', 'Courier-Bold', 'Helvetica', 'Helvetica-Bold'];
// Advance widths (1/1000 em) for the Helvetica faces; Courier is always 600.
const W = { ' ': 278, '-': 333, '.': 278, ',': 278, ':': 278, '/': 278, '(': 333, ')': 333, i: 222, j: 222, l: 222, t: 278, f: 278, r: 333, m: 833, w: 722, M: 833, W: 944, I: 278, J: 500 };
const width = (s, font, size) => [...String(s)].reduce((a, c) => a + (font < 2 ? 600 : W[c] ?? (/[A-Z]/.test(c) ? 690 : 556)), 0) / 1000 * size;

export function createPdf(wmm, hmm, title) {
  const pages = []; let c = null;
  const X = x => f(x * K), Y = y => f((hmm - y) * K);
  const api = {
    page() { c = []; pages.push(c); c.push('1 J 1 j'); return api; },
    stroke(r, g, b, w = 0.2) { c.push(`${f(r)} ${f(g)} ${f(b)} RG ${f(w * K)} w`); return api; },
    fill(r, g, b) { c.push(`${f(r)} ${f(g)} ${f(b)} rg`); return api; },
    dash(on, off) { c.push(on ? `[${f(on * K)} ${f(off * K)}] 0 d` : '[] 0 d'); return api; },
    rect(x, y, w, h, op = 'S') { c.push(`${X(x)} ${Y(y + h)} ${f(w * K)} ${f(h * K)} re ${op}`); return api; },
    path(pts, op = 'S') { c.push(pts.map((p, i) => `${X(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' ' + op); return api; },
    line(a, b) { return api.path([a, b]); },
    // Arc as Bezier pieces of at most 45 degrees; angles in degrees with y down.
    arc(cx, cy, r, a0, a1, op = 'S') {
      const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 45)), d = (a1 - a0) / n * Math.PI / 180, k = 4 / 3 * Math.tan(d / 4), out = [];
      for (let i = 0; i < n; i++) {
        const s = a0 * Math.PI / 180 + d * i, e = s + d, P = (a, t) => [cx + r * (Math.cos(a) - t * Math.sin(a)), cy + r * (Math.sin(a) + t * Math.cos(a))];
        const [p0, p1, p2, p3] = [P(s, 0), P(s, k), P(e, -k), P(e, 0)];
        if (!i) out.push(`${X(p0[0])} ${Y(p0[1])} m`); out.push(`${X(p1[0])} ${Y(p1[1])} ${X(p2[0])} ${Y(p2[1])} ${X(p3[0])} ${Y(p3[1])} c`);
      }
      c.push(out.join(' ') + ' ' + op); return api;
    },
    // size is the cap-to-baseline em in mm.
    text(s, x, y, size, { font = 0, align = 'left', rot = 0 } = {}) {
      const w = width(s, font, size), dx = align === 'middle' ? -w / 2 : align === 'right' ? -w : 0, a = rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
      c.push(`BT /F${font} ${f(size * K)} Tf ${f(co)} ${f(si)} ${f(-si)} ${f(co)} ${X(x + dx * co)} ${Y(y - dx * si)} Tm (${esc(s)}) Tj ET`); return api;
    },
    output() {
      const objs = [], add = s => objs.push(s), nP = pages.length, first = 3 + FONTS.length;
      add('<< /Type /Catalog /Pages 2 0 R >>');
      add(`<< /Type /Pages /Count ${nP} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}] >>`);
      for (const n of FONTS) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`);
      pages.forEach((p, i) => {
        const s = p.join('\n');
        add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(wmm * K)} ${f(hmm * K)}] /Resources << /Font << ${FONTS.map((_, k) => `/F${k} ${3 + k} 0 R`).join(' ')} >> >> /Contents ${first + i * 2 + 1} 0 R >>`);
        add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
      });
      add(`<< /Title (${esc(title)}) /Creator (PlanWalk) >>`);
      let out = '%PDF-1.4\n'; const at = [];
      objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const x = out.length;
      return out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${x}\n%%EOF`;
    },
  };
  return api;
}
