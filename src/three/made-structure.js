// Builders for stairs, columns, beams, railings and other structural pieces.
import * as THREE from 'three';
import { TREAD } from '../core/maker.js';
import { stairHeight } from '../core/climb.js';
import { kit } from './shapes.js';

const steel = k => k.color('steel', 0x3a3d41, 0.4, 0.75), wood = k => k.color('tread', 0x9a6b43, 0.55), glass = k => k.mat('pane', () => new THREE.MeshStandardMaterial({ name: 'made-pane', color: 0xbfd9e3, roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false }));

// Handrail with posts along a list of points [x, y, z] at floor or nosing height.
function rail(k, pts, H = 0.95, gap = 0.14) {
  const s = steel(k); for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(len / gap)); k.bar(s, [a[0], a[1] + H, a[2]], [b[0], b[1] + H, b[2]], 0.022);
    for (let j = 0; j <= n; j++) { const t = j / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; k.bar(s, [x, y, z], [x, y + H, z], j === 0 || j === n ? 0.016 : 0.007, 6); }
  }
}

function balustrade(k, s, m, w, H, z = 0, x = 0, turn = false) {
  const P = (u, y) => (turn ? [x, y, z + u] : [x + u, y, z]); k.bar(steel(k), P(-w / 2, H - 0.022), P(w / 2, H - 0.022), 0.024);
  const n = s.s === 'glass' ? Math.max(1, Math.round(w / 1.1)) : Math.max(2, Math.round(w / 0.11));
  for (let i = 0; i <= n; i++) k.bar(steel(k), P(-w / 2 + (w * i) / n, 0), P(-w / 2 + (w * i) / n, H), s.s === 'glass' || !i || i === n ? 0.02 : 0.008, 8);
  if (s.s === 'glass') for (let i = 0; i < n; i++) { const g = w / n, u = -w / 2 + g * (i + 0.5); if (turn) k.box(glass(k), 0.012, H - 0.16, g - 0.07, x, 0.07, z + u); else k.box(glass(k), g - 0.07, H - 0.16, 0.012, x + u, 0.07, z); } else k.bar(steel(k), P(-w / 2, 0.09), P(w / 2, 0.09), 0.012);
}

function stairs(root, s, k, m) {
  const r = s.h / s.risers, W = s.w / 2, D = s.d / 2, f = s.f, top = wood(k), T = 0.035, body = 0.16;
  // One step: a solid riser block with a timber tread; dir points up the flight.
  const step = (x, z, w, d, y) => { k.box(m, w, Math.min(y - T, r + body), d, x, Math.max(0, y - T - r - body), z).box(top, w + 0.01, T, d + 0.02, x, y - T, z); };
  if (s.s === 'spiral') {
    k.rod(steel(k), 0.06, 0.06, s.h + 0.95); const n = s.risers, da = (Math.PI * 2) / n, pts = [];
    for (let i = 0; i < n; i++) { const y = (i + 1) * r, a0 = i * da, a1 = a0 + da * 1.12, sh = new THREE.Shape(); const Q = (a, q) => [Math.sin(a) * q, Math.cos(a) * q]; sh.moveTo(...Q(a0, 0.05)); sh.lineTo(...Q(a0, W)); sh.absarc(0, 0, W, Math.PI / 2 - a0, Math.PI / 2 - a1, true); sh.lineTo(...Q(a1, 0.05)); sh.closePath(); k.geo(top, new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: false, curveSegments: 4 }).rotateX(Math.PI / 2).translate(0, y, 0)); const a = a0 + da / 2; pts.push([Math.sin(a) * (W - 0.03), y, Math.cos(a) * (W - 0.03)]); }
    if (s.a === 'rail') { for (const p of pts) k.bar(steel(k), p, [p[0], p[1] + 0.95, p[2]], 0.01, 6); for (let i = 0; i + 1 < pts.length; i++) k.bar(steel(k), [pts[i][0], pts[i][1] + 0.95, pts[i][2]], [pts[i + 1][0], pts[i + 1][1] + 0.95, pts[i + 1][2]], 0.02); }
    return;
  }
  const H = (x, z) => stairHeight(s, x, z) ?? s.h;
  if (s.s === 'straight') { const n = s.risers - 1; for (let i = 0; i < n; i++) step(0, D - TREAD * (i + 0.5), f, TREAD, (i + 1) * r); if (s.a === 'rail') for (const q of [-1, 1]) rail(k, [[q * (W - 0.03), r, D - 0.05], [q * (W - 0.03), s.h - r * 0.2, -D + 0.05]]); return; }
  const back = -D + f, mid = s.na * r; k.box(m, s.s === 'l' ? f : s.w, 0.16, f, s.s === 'l' ? W - f / 2 : 0, mid - T - 0.16, -D + f / 2).box(top, s.s === 'l' ? f : s.w, T, f, s.s === 'l' ? W - f / 2 : 0, mid - T, -D + f / 2);
  const n1 = s.na - 1, start = back + n1 * TREAD; for (let i = 0; i < n1; i++) step(W - f / 2, start - TREAD * (i + 0.5), f, TREAD, (i + 1) * r);
  if (s.s === 'l') {
    for (let i = 0; i < s.nb - 1; i++) step(W - f - TREAD * (i + 0.5), -D + f / 2, TREAD, f, mid + (i + 1) * r);
    if (s.a === 'rail') rail(k, [[W - f + 0.03, r, start - 0.05], [W - f + 0.03, mid, back - 0.02], [-W + 0.05, s.h - r * 0.2, back - 0.02]]);
  } else {
    for (let i = 0; i < s.nb - 1; i++) step(-W + f / 2, back + TREAD * (i + 0.5), f, TREAD, mid + (i + 1) * r); const e2 = back + (s.nb - 1) * TREAD;
    if (e2 < D - 0.02) k.box(top, f, T, D - e2, -W + f / 2, s.h - T, (D + e2) / 2);
    if (s.a === 'rail') { rail(k, [[W - f, r, start - 0.05], [W - f, mid, back]]); rail(k, [[-W + f, mid, back], [-W + f, s.h - r * 0.2, e2 - 0.05]]); }
  }
  // Wall posts carry the landing.
  for (const [x, z] of s.s === 'l' ? [[W - 0.05, -D + 0.05], [W - 0.05, back - 0.05]] : [[W - 0.05, -D + 0.05], [-W + 0.05, -D + 0.05]]) k.box(m, 0.1, Math.max(0.01, H(W - f / 2, -D + 0.1) - 0.19), 0.1, x, 0, z);
}

export const STRUCTURE_BUILDERS = {
  stairs,
  column(root, s, k, m) { const c = 0.05; if (s.s === 'round') k.rod(m, s.w / 2, s.w / 2, s.h, 0, 0, 0, 40).rod(m, s.w / 2 + c, s.w / 2 + c, 0.09, 0, 0, 0, 40).rod(m, s.w / 2 + 0.01, s.w / 2 + c, 0.09, 0, s.h - 0.09, 0, 40); else k.box(m, s.w, s.h, s.d).box(m, s.w + c, 0.09, s.d + c); },
  beam(root, s, k, m) { k.box(m, s.w, s.h, s.d, 0, -s.h, 0); }, // hangs from the ceiling
  railing(root, s, k, m) { balustrade(k, s, m, s.w - 0.04, s.h); },
  halfwall(root, s, k, m) { k.box(m, s.w, s.h - 0.04, s.d).box(wood(k), s.w + 0.03, 0.04, s.d + 0.04, 0, s.h - 0.04); },
  arch(root, s, k, m) {
    const p = 0.24, open = s.w - p * 2, r = open / 2, spring = Math.max(0.4, s.h - 0.2 - r), sh = new THREE.Shape(); sh.moveTo(-s.w / 2, 0); sh.lineTo(-s.w / 2, s.h); sh.lineTo(s.w / 2, s.h); sh.lineTo(s.w / 2, 0); sh.lineTo(open / 2, 0); sh.lineTo(open / 2, spring);
    const rise = Math.min(r, s.h - 0.2 - spring); for (let i = 1; i <= 24; i++) { const a = (i / 24) * Math.PI; sh.lineTo(Math.cos(a) * r, spring + Math.sin(a) * rise); } sh.lineTo(-open / 2, 0); sh.closePath(); k.geo(m, new THREE.ExtrudeGeometry(sh, { depth: s.d, bevelEnabled: false }).translate(0, 0, -s.d / 2));
  },
  platform(root, s, k, m) { k.box(m, s.w, s.h - 0.03, s.d).box(wood(k), s.w + 0.02, 0.03, s.d + 0.02, 0, s.h - 0.03); },
  // The slab lies just under the floor level; its rail runs round the three open sides.
  balcony(root, s, k, m) { k.box(m, s.w, 0.15, s.d, 0, -0.162, 0); balustrade(k, s, m, s.w - 0.08, s.h, s.d / 2 - 0.04); for (const q of [-1, 1]) balustrade(k, s, m, s.d - 0.08, s.h, 0, q * (s.w / 2 - 0.04), true); },
  // A tiled basin sunk below the lawn, a paved edge and still water.
  pool(root, s, k, m) {
    const e = 0.45, W = s.w - e * 2, D = s.d - e * 2, deep = 1.3, y = 0.03; for (const a of [-1, 1]) k.box(m, s.w, y + 0.03, e, 0, 0, a * (s.d - e) / 2).box(m, e, y + 0.03, D, a * (s.w - e) / 2, 0, 0);
    const node = new THREE.Group(); node.name = 'basin'; const q = kit(), tile = q.color('pooltile', 0x5fb3c4, 0.35); q.box(tile, W + 0.2, 0.1, D + 0.2, 0, -deep - 0.1, 0); for (const a of [-1, 1]) q.box(tile, W + 0.2, deep, 0.1, 0, -deep, a * (D / 2 + 0.05)).box(tile, 0.1, deep, D, a * (W / 2 + 0.05), -deep, 0); q.build(node); root.add(node);
    k.box(k.mat('water', () => new THREE.MeshStandardMaterial({ name: 'water', color: 0x2f9fc0, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.62, depthWrite: false })), W, 0.01, D, 0, -0.14, 0);
    for (const a of [-1, 1]) k.bar(steel(k), [a * 0.25, -0.5, D / 2 - 0.03], [a * 0.25, 0.75, D / 2 - 0.03], 0.02).bar(steel(k), [a * 0.25, 0.75, D / 2 - 0.03], [a * 0.25, 0.05, D / 2 + 0.3], 0.02);
  },
  pergola(root, s, k, m) { for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(m, 0.12, s.h - 0.28, 0.12, a * (s.w / 2 - 0.12), 0, b * (s.d / 2 - 0.12)); for (const b of [-1, 1]) k.box(m, s.w, 0.16, 0.06, 0, s.h - 0.28, b * (s.d / 2 - 0.12)); const n = Math.round(s.w / 0.34); for (let i = 0; i <= n; i++) k.box(m, 0.05, 0.12, s.d, -s.w / 2 + 0.04 + ((s.w - 0.08) * i) / n, s.h - 0.12, 0); },
  fireplace(root, s, k, m) {
    const p = s.w * 0.22, oh = s.h * 0.58, soot = k.color('soot', 0x17120f, 1), glow = k.mat('ember', () => new THREE.MeshStandardMaterial({ name: 'made-ember', color: 0x331005, emissive: 0xff6a1e, emissiveIntensity: 1.4 }));
    for (const a of [-1, 1]) k.box(m, p, s.h - 0.06, s.d, a * (s.w / 2 - p / 2), 0, 0); k.box(m, s.w - p * 2, s.h - 0.06 - oh, s.d, 0, oh, 0).box(soot, s.w - p * 2, oh, 0.05, 0, 0, -s.d / 2 + 0.03).box(soot, s.w - p * 2, 0.04, s.d, 0, 0, 0).box(wood(k), s.w + 0.12, 0.06, s.d + 0.06, 0, s.h - 0.06, 0);
    for (let i = 0; i < 3; i++) k.bar(k.color('log', 0x4a2f1c, 0.95), [-s.w * 0.17, 0.09 + (i === 2 ? 0.09 : 0), -0.02 + (i - 1) * 0.08], [s.w * 0.17, 0.09 + (i === 2 ? 0.09 : 0), 0.02 + (1 - i) * 0.06], 0.045); k.box(glow, s.w * 0.3, 0.02, s.d * 0.35, 0, 0.045, 0);
  },
};
