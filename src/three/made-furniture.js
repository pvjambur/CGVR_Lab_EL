// Builders for made-to-size furniture. Each one fills a group standing on y = 0, centred
// on its footprint, front facing +z. Doors and drawers are named nodes the app can move.
import * as THREE from 'three';
import { kit, madeMaterial } from './shapes.js';
import { customParts } from '../core/maker.js';
import { canopyGeometry } from './decorations.js';

const knob = k => k.color('knob', 0xb9bdc3, 0.3, 0.85), frame = k => k.color('frame', 0x2c2e31, 0.45, 0.6);
const PAGES = [0x8f3b32, 0x2f5d73, 0xc79a45, 0x4d6b4a, 0xe3dccb, 0x3a3f55, 0xa8683f];

function top(k, m, s, y, t = 0.035) {
  if (s.s === 'round' || s.s === 'oval') { const g = new THREE.CylinderGeometry(0.5, 0.5, t, 56).scale(s.w, 1, s.d).translate(0, y + t / 2, 0); k.geo(m, g); }
  else k.box(m, s.w, t, s.d, 0, y, 0);
}

// A leaf or drawer front in its own node, so it can swing or slide.
function moving(root, name, x, y, z, fill) { const n = new THREE.Group(); n.name = name; n.position.set(x, y, z); const k = kit(); fill(k); k.build(n); root.add(n); }

function drawers(root, m, n, x, y0, w, h, z, depth, s, first = 0) {
  for (let i = 0; i < n; i++) {
    const hh = h / n; moving(root, `drawer${first + i + 1}`, x, y0 + hh * (n - 1 - i), z, k => { const mat = k.mat('m', () => madeMaterial(m, s.c)); k.box(mat, w - 0.008, hh - 0.008, 0.02, 0, 0.004, 0); k.box(mat, w - 0.05, hh * 0.6, 0.012, 0, 0.02, -depth + 0.02).box(mat, 0.012, hh * 0.6, depth - 0.03, -w / 2 + 0.03, 0.02, -depth / 2).box(mat, 0.012, hh * 0.6, depth - 0.03, w / 2 - 0.03, 0.02, -depth / 2).box(mat, w - 0.05, 0.01, depth - 0.03, 0, 0.02, -depth / 2); k.box(knob(k), Math.min(0.14, w * 0.4), 0.014, 0.02, 0, hh / 2, 0.018); });
  }
}

const BUILD = {
  table(root, s, k, m) {
    top(k, m, s, s.h - 0.035); const H = s.h - 0.035, x = s.w / 2 - 0.07, z = s.d / 2 - 0.07, round = s.s !== 'rect', leg = s.m === 'glass' || s.m === 'marble' ? frame(k) : m;
    if (s.b === 'pedestal') { k.rod(leg, 0.045, 0.05, H, 0, 0, 0).rod(leg, Math.min(s.w, s.d) * 0.28, 0.06, 0.05); return; }
    if (s.b === 'panel') { for (const q of [-1, 1]) k.box(leg, 0.04, H, s.d * 0.86, q * x, 0, 0); k.box(leg, x * 2, 0.12, 0.03, 0, H - 0.2, 0); return; }
    if (s.b === 'trestle') { for (const q of [-1, 1]) { k.bar(leg, [q * x * 0.8, 0, z], [q * x * 0.8, H, -z * 0.2], 0.025).bar(leg, [q * x * 0.8, 0, -z], [q * x * 0.8, H, z * 0.2], 0.025); } k.bar(leg, [-x * 0.8, H * 0.45, 0], [x * 0.8, H * 0.45, 0], 0.02); return; }
    const f = round ? 0.68 : 1; for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(leg, 0.055, H, 0.055, a * x * f, 0, b * z * f);
    if (!round) { for (const b of [-1, 1]) k.box(leg, x * 2, 0.07, 0.022, 0, H - 0.07, b * z); for (const a of [-1, 1]) k.box(leg, 0.022, 0.07, z * 2, a * x, H - 0.07, 0); }
  },
  desk(root, s, k, m) {
    k.box(m, s.w, 0.03, s.d, 0, s.h - 0.03, 0); const H = s.h - 0.03, cw = Math.min(0.42, s.w * 0.35), x = s.w / 2;
    k.box(m, 0.03, H, s.d - 0.06, -x + 0.04, 0, 0).box(m, s.w - 0.1, 0.3, 0.018, 0, H - 0.3, -s.d / 2 + 0.05);
    if (!s.k) { k.box(m, 0.03, H, s.d - 0.06, x - 0.04, 0, 0); return; }
    k.box(m, 0.02, H - 0.08, s.d - 0.08, x - 0.03, 0.08, 0).box(m, 0.02, H - 0.08, s.d - 0.08, x - cw - 0.01, 0.08, 0).box(m, cw, 0.02, s.d - 0.08, x - cw / 2 - 0.02, 0.08, 0); k.box(frame(k), cw - 0.04, 0.08, s.d - 0.14, x - cw / 2 - 0.02, 0, 0);
    drawers(root, s.m, s.k, x - cw / 2 - 0.02, 0.1, cw - 0.03, H - 0.1, s.d / 2 - 0.03, s.d - 0.16, s);
  },
  chair(root, s, k, m) {
    const seat = Math.min(0.46, s.h * 0.5), x = s.w / 2 - 0.03, z = s.d / 2 - 0.03, soft = ['fabric', 'leather'].includes(s.m), leg = soft ? frame(k) : m;
    for (const a of [-1, 1]) { k.box(leg, 0.035, seat, 0.035, a * x, 0, z).box(leg, 0.035, s.h - 0.02, 0.035, a * x, 0, -z); if (s.a === 'arms') k.box(leg, 0.035, 0.2, 0.035, a * x, seat, z).box(leg, 0.05, 0.03, s.d - 0.04, a * x, seat + 0.2, 0); }
    if (soft) k.soft(m, s.w - 0.02, 0.09, s.d - 0.02, 0, seat - 0.02, 0, 0.035).soft(m, s.w - 0.08, s.h - seat - 0.16, 0.07, 0, seat + 0.13, -z, 0.03);
    else { k.box(m, s.w, 0.03, s.d, 0, seat, 0); for (let i = 0; i < 3; i++) k.box(m, s.w - 0.08, 0.055, 0.018, 0, seat + 0.14 + i * (s.h - seat - 0.2) / 2.4, -z); }
  },
  stool(root, s, k, m) {
    const soft = ['fabric', 'leather'].includes(s.m), r = Math.min(s.w, s.d) / 2; if (soft && s.h < 0.5) { if (s.s === 'round') k.rod(m, r * 0.96, r, s.h, 0, 0, 0, 40); else k.soft(m, s.w, s.h, s.d, 0, 0, 0, 0.05); return; }
    if (s.s === 'round') k.rod(m, r, r * 0.97, 0.05, 0, s.h - 0.05, 0, 40); else k.box(m, s.w, 0.05, s.d, 0, s.h - 0.05, 0);
    const leg = soft || s.m === 'marble' ? frame(k) : m, q = r * 0.62, b = r * 0.86; for (const a of [-1, 1]) for (const c of [-1, 1]) k.bar(leg, [a * b, 0, c * b], [a * q, s.h - 0.05, c * q], 0.016);
    const y = s.h * 0.35, e = b - (b - q) * 0.35; for (const a of [-1, 1]) k.bar(leg, [-e, y, a * e], [e, y, a * e], 0.01).bar(leg, [a * e, y, -e], [a * e, y, e], 0.01);
  },
  bench(root, s, k, m) {
    const y = s.a === 'back' ? Math.min(0.45, s.h * 0.5) : s.h, soft = ['fabric', 'leather'].includes(s.m), leg = soft || s.m === 'marble' ? frame(k) : m; if (soft) k.soft(m, s.w, 0.1, s.d, 0, y - 0.1, 0, 0.04); else k.box(m, s.w, 0.045, s.d, 0, y - 0.045, 0);
    for (const a of [-1, 1]) k.box(leg, 0.05, y - 0.045, s.d * 0.8, a * (s.w / 2 - 0.14), 0, 0); if (s.a === 'back') { for (const a of [-1, 1]) k.box(leg, 0.04, s.h - y, 0.03, a * (s.w / 2 - 0.14), y, -s.d / 2 + 0.03); for (let i = 0; i < 2; i++) k.box(m, s.w, 0.1, 0.025, 0, s.h - 0.12 - i * 0.16, -s.d / 2 + 0.05); }
  },
  sofa(root, s, k, m) {
    const arm = Math.min(0.17, s.w * 0.12), seat = 0.42, deep = s.d, ws = s.w - arm * 2, each = ws / s.n, leg = frame(k), full = s.s === 'corner' ? Math.min(s.d * 0.52, 0.48) : 0; // the corner's long seat takes the front half
    k.soft(m, s.w, 0.26, deep - full, 0, 0.09, -full / 2, 0.04).soft(m, s.w, s.h - 0.12, 0.2, 0, 0.12, -s.d / 2 + 0.11, 0.07); for (const a of [-1, 1]) if (a < 0 || !full) k.soft(m, arm, 0.52, deep - full, a * (s.w / 2 - arm / 2), 0.1, -full / 2, 0.05);
    for (let i = 0; i < s.n; i++) { const x = -ws / 2 + each * (i + 0.5); k.soft(m, each - 0.012, 0.16, deep - full - 0.24, x, seat - 0.12, 0.09 - full / 2, 0.055).soft(m, each - 0.02, 0.36, 0.15, x, seat + 0.03, -s.d / 2 + 0.25, 0.06); }
    if (full) k.soft(m, each + arm, 0.26, deep, s.w / 2 - (each + arm) / 2, 0.09, 0, 0.04).soft(m, each + arm - 0.03, 0.16, deep - 0.26, s.w / 2 - (each + arm) / 2, seat - 0.12, 0.1, 0.055);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.rod(leg, 0.018, 0.022, 0.1, a * (s.w / 2 - 0.09), 0, b * (s.d / 2 - 0.09) - (b > 0 && a < 0 ? full : 0), 10);
  },
  bed(root, s, k, m) {
    const sheet = k.color('sheet', 0xf3f0ea, 0.95), cover = k.color('cover', s.c ? new THREE.Color('#' + s.c) : 0x7d93a6, 0.95), wood = k.mat('wood', () => madeMaterial(s.m === 'fabric' || s.m === 'leather' ? 'oak' : s.m)), levels = s.n === 2 ? [0.2, Math.max(1.15, s.h - 0.5)] : [0.2];
    for (const y of levels) { k.box(wood, s.w, 0.14, s.d, 0, y, 0).soft(sheet, s.w - 0.05, 0.2, s.d - 0.1, 0, y + 0.13, 0.01, 0.06).soft(cover, s.w - 0.01, 0.1, s.d * 0.62, 0, y + 0.265, s.d * 0.17, 0.045); const n = s.w > 1.3 ? 2 : 1, pw = Math.min(0.62, s.w / n - 0.14); for (let i = 0; i < n; i++) k.soft(sheet, pw, 0.13, 0.36, (i - (n - 1) / 2) * (s.w / n), y + 0.31, -s.d / 2 + 0.29, 0.06); }
    if (s.n === 2) { for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(wood, 0.06, s.h, 0.06, a * (s.w / 2 - 0.03), 0, b * (s.d / 2 - 0.03)); for (const y of [s.h - 0.06, s.h - 0.22]) for (const a of [-1, 1]) k.box(wood, 0.025, 0.05, s.d - (a > 0 ? 0.6 : 0), a * (s.w / 2 - 0.02), y, a > 0 ? -0.3 : 0); for (let i = 1; i < 6; i++) k.box(wood, 0.04, 0.03, 0.4, s.w / 2 + 0.005, i * s.h / 7, s.d / 2 - 0.28); }
    else { k.box(wood, s.w, s.h, 0.06, 0, 0, -s.d / 2 + 0.03); for (const a of [-1, 1]) k.box(wood, 0.06, 0.22, 0.06, a * (s.w / 2 - 0.05), 0, s.d / 2 - 0.05); }
    if (s.k) { k.box(wood, s.w - 0.06, 0.16, s.d - 0.4, 0, 0.04, -0.12); for (let i = 0; i < s.k; i++) { const w = (s.w - 0.1) / s.k; moving(root, `drawer${i + 1}`, -s.w / 2 + 0.05 + w * (i + 0.5), 0.03, s.d / 2 - 0.02, q => { const mt = q.mat('m', () => madeMaterial(s.m)); q.box(mt, w - 0.02, 0.16, 0.02).box(mt, w - 0.06, 0.1, 0.3, 0, 0.01, -0.16).box(knob(q), 0.12, 0.014, 0.02, 0, 0.08, 0.016); }); } }
  },
  shelf(root, s, k, m) {
    const t = 0.022, x = s.w / 2 - t / 2, seg = s.w / s.k, gap = (s.h - t) / s.n; for (let i = 0; i <= s.k; i++) k.box(m, t, s.h, s.d, -x + (i / s.k) * x * 2, 0, 0); for (let i = 0; i <= s.n; i++) k.box(m, s.w - t, t, s.d - 0.01, 0, Math.min(s.h - t, i * gap), 0); k.box(m, s.w - t, s.h, 0.008, 0, 0, -s.d / 2 + 0.006);
    if (s.b !== 'books') return; let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < s.n; i++) for (let c = 0; c < s.k; c++) { let bx = -s.w / 2 + seg * c + 0.035; const end = bx + (seg - 0.07) * (0.35 + rnd() * 0.6), H = gap - t; if (H < 0.14) continue; while (bx < end) { const w = 0.018 + rnd() * 0.028, h = Math.min(H - 0.02, 0.17 + rnd() * 0.1), q = Math.floor(rnd() * PAGES.length); k.box(k.color('book' + q, PAGES[q], 0.8), w - 0.002, h, Math.min(0.19, s.d - 0.06), bx + w / 2, i * gap + t, 0.01); bx += w; } }
  },
  cabinet(root, s, k, m) {
    const t = 0.02, base = 0.07, D = s.d - 0.022, z = -0.011, H = s.h - base; for (const a of [-1, 1]) k.box(m, t, H, D, a * (s.w / 2 - t / 2), base, z); k.box(m, s.w, t, D, 0, base, z).box(m, s.w, t, D, 0, s.h - t, z).box(m, s.w, H, 0.01, 0, base, -s.d / 2 + 0.006).box(frame(k), s.w - 0.06, base, D - 0.06, 0, 0, z);
    const dh = s.k ? Math.min(s.n ? H * 0.42 : H, s.k * (s.n ? 0.2 : 9)) : 0, doorH = H - dh, topY = base + doorH; if (dh) { k.box(m, s.w - t, t, D - 0.02, 0, topY - t / 2, z); drawers(root, s.m, s.k, 0, topY, s.w, dh, s.d / 2 - 0.011, D - 0.06, s); }
    if (!s.n) return; for (let i = 1; i <= Math.max(1, Math.floor(doorH / 0.45)); i++) k.box(m, s.w - t * 2, 0.018, D - 0.04, 0, base + (doorH * i) / (Math.max(1, Math.floor(doorH / 0.45)) + 1), z); if (doorH > 1.6) k.bar(knob(k), [-s.w / 2 + t, topY - 0.22, 0], [s.w / 2 - t, topY - 0.22, 0], 0.014);
    const w = s.w / s.n;
    for (let i = 0; i < s.n; i++) { const right = (i % 2 && s.n > 1) || (i === s.n - 1 && s.n % 2 && s.n > 1), px = -s.w / 2 + w * (right ? i + 1 : i), dir = right ? -1 : 1; moving(root, `door${i + 1}`, px, base, s.d / 2 - 0.011, q => { const mt = q.mat('m', () => madeMaterial(s.m, s.c)); q.box(mt, w - 0.006, doorH - 0.006, 0.02, dir * w / 2, 0.003, 0).box(knob(q), 0.014, Math.min(0.3, doorH * 0.3), 0.022, dir * (w - 0.045), doorH * 0.5 - 0.1, 0.018); }); }
  },
  counter(root, s, k, m) {
    const slab = k.mat('slab', () => madeMaterial('marble')); k.box(slab, s.w, 0.04, s.d, 0, s.h - 0.04, 0).box(m, s.w - 0.3, s.h - 0.12, s.d - 0.12, 0, 0.08, 0).box(frame(k), s.w - 0.36, 0.08, s.d - 0.2, 0, 0, 0);
    const n = Math.max(1, s.n), w = (s.w - 0.3) / n; for (let i = 0; i < s.n; i++) k.box(m, w - 0.012, s.h - 0.2, 0.018, -(s.w - 0.3) / 2 + w * (i + 0.5), 0.12, s.d / 2 - 0.052).box(knob(k), 0.012, 0.18, 0.02, -(s.w - 0.3) / 2 + w * (i + 0.86), s.h * 0.5, s.d / 2 - 0.035);
  },
  mirror(root, s, k, m) {
    const g = k.mat('mirror', () => new THREE.MeshStandardMaterial({ name: 'made-mirror', color: 0xeef3f6, roughness: 0.02, metalness: 1 })), tilt = -0.1, H = s.h - 0.06;
    if (s.s === 'round') { const r = Math.min(s.w, H) / 2; for (const [mt, q, z] of [[m, r, 0], [g, r - 0.03, 0.012]]) k.geo(mt, new THREE.CylinderGeometry(q, q, 0.02, 56).rotateX(Math.PI / 2 + tilt).translate(0, s.h - r, z)); k.bar(m, [0, 0, 0.02], [0, s.h - r * 2, 0.02], 0.02).rod(m, 0.16, 0.16, 0.025); return; }
    k.box(m, s.w, H, 0.028, 0, 0.05, 0, 0, tilt).box(g, s.w - 0.08, H - 0.08, 0.01, 0, 0.09, 0.016, 0, tilt); for (const a of [-1, 1]) k.bar(m, [a * (s.w / 2 - 0.06), 0, -s.d / 2 + 0.02], [a * (s.w / 2 - 0.06), s.h * 0.7, -0.04], 0.012);
  },
  screen(root, s, k, m) { const w = s.w / s.n, a = Math.asin(Math.min(0.95, (s.d - 0.05) / Math.max(w, s.d))), cloth = k.color('cloth', 0xe9dfc9, 0.95), real = w / Math.cos(a); for (let i = 0; i < s.n; i++) { const x = -s.w / 2 + w * (i + 0.5), r = i % 2 ? a : -a, c = Math.cos(r), sn = Math.sin(r); k.box(cloth, real - 0.05, s.h - 0.2, 0.008, x, 0.12, 0, r); for (const q of [-1, 1]) k.box(m, 0.032, s.h, 0.026, x + q * c * (real / 2 - 0.018), 0, -q * sn * (real / 2 - 0.018), r); for (const y of [0.09, s.h * 0.5, s.h - 0.08]) k.box(m, real - 0.04, 0.032, 0.02, x, y, 0, r); } },
  lamp(root, s, k, m) { const r = s.w / 2, sh = Math.min(0.3, s.h * 0.35), shade = k.mat('lamp', () => new THREE.MeshStandardMaterial({ name: 'lamp', color: 0xf6ead2, roughness: 0.9 })); k.rod(m, r * 0.7, r * 0.66, 0.025).rod(m, 0.012, 0.012, s.h - sh, 0, 0.02).rod(shade, r, r * 0.72, sh, 0, s.h - sh, 0, 40); },
  planter(root, s, k, m) {
    const ph = Math.min(s.h * 0.42, 0.55), leaf = k.color('leaf', 0x4e7440, 0.9), soil = k.color('soil', 0x3d2d20, 1); if (s.s === 'round') k.rod(m, s.w * 0.38, s.w * 0.48, ph, 0, 0, 0, 36).rod(soil, s.w * 0.44, s.w * 0.44, 0.01, 0, ph - 0.004, 0, 36); else k.box(m, s.w, ph, s.d).box(soil, s.w - 0.05, 0.01, s.d - 0.05, 0, ph - 0.004);
    const n = Math.max(1, Math.round(s.w / Math.max(0.4, s.d))), H = s.h - ph; for (let i = 0; i < n; i++) { const q = Math.min(s.d * 0.62, H * 0.5) / 1.35, x = (i - (n - 1) / 2) * (s.w / n); k.geo(leaf, canopyGeometry(5 + i, 2).translate(0, -2.6, 0).scale(q, H / 2.3, q).translate(x, ph + H * 0.55, 0)); k.rod(soil, 0.014, 0.01, H * 0.5, x, ph - 0.02, 0, 7); }
  },
  carpet(root, s, k, m) { if (s.s === 'round') k.rod(m, s.w / 2, s.w / 2, s.h, 0, 0, 0, 64); else { k.box(m, s.w, s.h, s.d); k.box(k.color('trim', 0xe6dcc6, 0.95), s.w - 0.24, 0.002, s.d - 0.24, 0, s.h - 0.0005).box(m, s.w - 0.32, 0.002, s.d - 0.32, 0, s.h + 0.0008); } },
  custom(root, s, k, m) { for (const p of customParts(s)) { const mt = p.m && p.m !== s.m ? k.mat('x' + p.m, () => madeMaterial(p.m)) : m; if (p.t === 'c') k.geo(mt, new THREE.CylinderGeometry(0.5, 0.5, 1, 32).scale(p.w, p.h, p.d).translate(p.x, p.y + p.h / 2, p.z)); else if (p.t === 's') k.soft(mt, p.w, p.h, p.d, p.x, p.y, p.z, 0.05); else k.box(mt, p.w, p.h, p.d, p.x, p.y, p.z); } },
};

export const FURNITURE_BUILDERS = BUILD;
