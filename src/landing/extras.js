// Everything on the page that is not the 3D scene: pointers, the assistant, noise bars,
// the QR code and the drawing sheets.
import * as THREE from 'three';
import QRCode from 'qrcode';
import { ease } from './stage.js';
import { paintPrims, paintGrid } from './paint.js';
import { applyOps } from '../core/ops.js';
import { parseCommand } from '../ai/commands.js';
import { houseNoise } from '../core/acoustics.js';
import { polyBounds } from '../core/placement.js';
import { wallFrame } from '../core/geometry.js';
import { roofSettings } from '../core/roof-settings.js';
import { planDrawing, extents } from '../export/plan-drawing.js';
import { elevation, section } from '../export/elevation-drawing.js';
import { saveBlueprint, saveDxf } from '../export/download.js';

const SCRIPT = [['change all the walls to sage green', 8.2, 8.34], ['open all the doors', 8.46, 8.55], ['lift the roof', 8.64, 8.72]];
const mm = v => Math.round(v * 1000) + ' mm';

export function mountExtras(root, stage, timeline, sample) {
  const $ = s => root.querySelector(s), ctx = { catalog: stage.catalog, sizeOf: stage.sizeOf }, edit = (l, ops) => { const r = applyOps(l, ops, ctx); return r.ok ? r.layout : l; };
  let custom = false, busy = false; const replies = SCRIPT.map(([t]) => parseCommand(t, sample)?.reply || 'Done.');

  function variants() {
    const l = stage.layout, look = (texture, color) => edit(l, [{ op: 'setTexture', target: 'exterior', texture, ...(color ? { color } : {}) }]), rooms = l.rooms.map(r => r.name);
    for (const k of ['brick', 'stone', 'metal']) stage.addVariant(k, look(k));
    const pick = re => rooms.filter(n => re.test(n)); stage.addVariant('inside', edit(look('brick'), [...pick(/living/i).map(id => ({ op: 'setTexture', target: 'roomWalls', id, texture: 'woodPanel' })), ...pick(/bath|kitchen/i).map(id => ({ op: 'setTexture', target: 'roomWalls', id, texture: 'tile' })), ...pick(/bed/i).map(id => ({ op: 'setTexture', target: 'roomWalls', id, texture: 'wallpaper' }))]));
    if (!custom) stage.addVariant('green', edit(l, parseCommand(SCRIPT[0][0], l)?.ops || []));
  }
  variants();

  const LOOKS = [[7.24, 7.36, 'plaster', 'brick'], [7.42, 7.52, 'brick', 'stone'], [7.58, 7.68, 'stone', 'metal'], [7.78, 7.92, 'metal', 'inside'], [8.02, 8.12, 'inside', 'plaster'], [8.36, 8.44, 'plaster', 'green']];
  const lis = [...root.querySelectorAll('[data-finish]')];
  function finishes(t) {
    let from = 'plaster', to = 'plaster', f = 1; for (const [a, b, x, y] of LOOKS) if (t >= a && !(custom && y === 'green')) { from = x; to = y; f = ease(a, b, t); }
    stage.wallLook(from, to, f); const now = f > 0.5 ? to : from; for (const li of lis) li.classList.toggle('on', li.dataset.finish === now);
  }

  // Assistant: the scripted lines go through the same parser as anything typed here.
  const log = $('[data-log]'), extra = []; let last = '';
  function chat(t) {
    const out = []; SCRIPT.forEach(([s, a, b], i) => { const n = Math.round(s.length * ease(a, b, t)); if (n > 0 && t < 9.4) { out.push(['me', s.slice(0, n) + (n < s.length ? '|' : '')]); if (t > b + 0.03) out.push(['it', replies[i]]); } });
    const all = [...(custom ? [] : out), ...extra], key = JSON.stringify(all); if (key === last) return; last = key;
    log.replaceChildren(...(all.length ? all : [['it', 'What should I change?']]).slice(-5).map(([who, s]) => { const p = document.createElement('p'); p.className = who; p.textContent = s; return p; }));
  }
  async function ask(text) {
    if (!text.trim() || busy) return; busy = true; custom = true; extra.push(['me', text.trim()]);
    const cmd = parseCommand(text, stage.layout);
    if (cmd?.ops.length) {
      const r = applyOps(stage.layout, cmd.ops, ctx);
      if (r.ok) { await stage.build(r.layout); variants(); timeline.refresh(); noise(); extra.push(['it', cmd.reply]); } else extra.push(['it', 'That could not be done: ' + (r.errors?.[0] || 'unknown reason')]);
    } else extra.push(['it', cmd ? 'That works in the app, where the doors, lamps and walker are live.' : 'This page knows the common requests. Open PlanWalk for anything longer.']);
    busy = false;
  }
  $('[data-ask]').addEventListener('submit', e => { e.preventDefault(); const q = e.target.elements.q; ask(q.value); q.value = ''; });
  root.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => ask(b.dataset.say)));

  // Street noise, for three states of the same windows.
  let levels; const NS = ['Windows closed, single glass', 'Windows open', 'Windows closed, laminated glass'], nEl = $('[data-noise]'), nState = $('[data-noise-state]'); let nNow = -1;
  function noise() { const l = stage.layout, site = g => ({ ...l, site: { road: 'city', side: 'south', distance: 9, trees: 'some', ...l.site, glazing: g } }), open = new Set(l.openings.filter(o => o.kind === 'window').map(o => o.id)); levels = [houseNoise(site('single')), houseNoise(site('single'), { openWindows: open }), houseNoise(site('laminated'))]; nNow = -1; }
  noise();
  const noiseIx = t => (t < 9.14 ? 0 : t < 9.46 ? 1 : 2);
  function noiseUi(t) {
    const i = noiseIx(t); if (i === nNow) return; nNow = i; nState.textContent = NS[i];
    if (!nEl.childElementCount) nEl.innerHTML = levels[0].map(() => '<div class="bar"><span></span><i><b></b></i><em class="mono"></em></div>').join('');
    levels[i].forEach((r, j) => { const d = nEl.children[j]; if (!d) return; d.children[0].textContent = r.name; d.querySelector('b').style.width = Math.max(4, ((r.level - 15) / 55) * 100) + '%'; d.lastChild.textContent = r.level + ' dB(A)'; d.classList.toggle('bad', !r.ok); });
  }

  // Pointers with a thin leader line, placed from real coordinates in the model.
  const box = $('.lp-tags'), l0 = sample, H = l0.defaults.wallHeight, e = extents(l0), mid = w => { const f = wallFrame(w); return [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2, f]; };
  const op = o => { const f = wallFrame(l0.walls.find(w => w.id === o.wall)); return [f.ax + f.ux * o.offset, (o.sill || 0) + o.height * 0.6, f.az + f.uz * o.offset]; }, ext = l0.walls.find(w => w.t > 0.2 && Math.abs(w.a[1] - w.b[1]) < 0.01 && w.a[1] > e.y1 - 0.4) || l0.walls[0], int = l0.walls.find(w => w.t < 0.2), main = l0.openings.find(o => /main/i.test(o.label || '')), win = [...l0.openings].filter(o => o.kind === 'window').sort((a, b) => b.width - a.width)[0], roof = roofSettings(l0);
  const [ex, ey] = mid(ext), [ix, iy] = mid(int);
  const TAGS = [
    [1.45, 2.02, [e.x0, 0, e.y1], () => `${mm(e.x1 - e.x0)} wide`], [1.55, 2.02, [e.x1, 0, e.y0], () => `${mm(e.y1 - e.y0)} deep`],
    [2.55, 3, [ex, H, ey], () => `Outer wall, ${mm(ext.t)}`], [2.65, 3, [ix, H, iy], () => `Inner wall, ${mm(int.t)}`],
    [3.2, 3.6, op(main), () => `Main door, ${main.width.toFixed(1)} x ${main.height.toFixed(1)} m`], [3.25, 3.6, op(win), () => `Sliding window, ${win.width.toFixed(1)} x ${win.height.toFixed(1)} m`],
    [4.6, 5.1, [(e.x0 + e.x1) / 2, H + 1.7, (e.y0 + e.y1) / 2], () => `Hip roof, ${roof.pitchDeg}° pitch`],
    ...l0.rooms.map((r, i) => { const b = polyBounds(r.poly); return [9.02, 9.98, [b.cx, 1.2, b.cy], t => `${levels[noiseIx(t)].find(q => q.id === r.id)?.level ?? ''} dB(A)`, i]; }),
  ].map(([a, b, p, text]) => { const d = document.createElement('div'); d.className = 'tag'; d.innerHTML = '<i></i><span class="mono"></span>'; box.appendChild(d); return { a, b, p: new THREE.Vector3(...p), text, d, s: d.lastChild }; });
  const v = new THREE.Vector3();
  function tags(t, view) {
    for (const q of TAGS) {
      const o = Math.min(ease(q.a, q.a + 0.06, t), 1 - ease(q.b - 0.06, q.b, t)); q.d.style.opacity = o; if (o <= 0) continue;
      v.copy(q.p).project(stage.camera); q.d.style.transform = `translate(${(((v.x + 1) / 2) * view.w).toFixed(1)}px,${(((1 - v.y) / 2) * view.h).toFixed(1)}px)`; const s = q.text(t); if (q.s.textContent !== s) q.s.textContent = s;
    }
  }

  const url = location.origin + '/ar.html?sample'; // short on purpose: a small code scans from further away QRCode.toCanvas($('[data-qr]'), url, { width: 148, margin: 1, color: { dark: '#12110f', light: '#eee8de' } }); $('[data-ar-link]').href = url;
  const sheets = { plan: () => { const x = extents(sample); return { prims: planDrawing(sample, { sizeOf: stage.sizeOf }), x0: x.x0 - 2, x1: x.x1 + 2, y0: x.y0 - 2, y1: x.y1 + 2 }; }, south: () => { const q = elevation(sample, 'south'); return { prims: q.prims, x0: -q.w / 2, x1: q.w / 2, y0: -q.h, y1: 0.7 }; }, section: () => { const q = section(sample); return { prims: q.prims, x0: -q.w / 2, x1: q.w / 2, y0: -q.h, y1: 0.7 }; } };
  const io = new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) return; io.unobserve(x.target); drawSheet(x.target); }), { rootMargin: '-10% 0px' });
  function drawSheet(c) {
    const q = sheets[c.dataset.sheet](), dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth * dpr, h = c.clientHeight * dpr, k = Math.min(w / (q.x1 - q.x0), h / (q.y1 - q.y0)) * 0.94; c.width = w; c.height = h; const g = c.getContext('2d'), t0 = performance.now();
    const frame = () => { const f = Math.min(1, (performance.now() - t0) / 1500); paintGrid(g, w, h, 18 * dpr); paintPrims(g, q.prims, k, w / 2 - ((q.x0 + q.x1) / 2) * k, h / 2 - ((q.y0 + q.y1) / 2) * k, { shown: f, pen: dpr * (c.dataset.sheet === 'plan' ? 0.9 : 0.8) }); if (f < 1) requestAnimationFrame(frame); }; frame();
  }
  document.fonts.ready.then(() => root.querySelectorAll('[data-sheet]').forEach(c => io.observe(c)));
  root.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', () => (b.dataset.save === 'pdf' ? saveBlueprint : saveDxf)(sample, ctx)));

  const after = $('.lp-after'), clockEl = $('[data-clock]'), phone = $('.lp-phone'), bar = $('.lp-bar'), scrim = $('.lp-scrim'), links = [...root.querySelectorAll('.lp-nav nav a')], ids = [1, 5, 6, 7, 8, 10];
  return { update(t, view) {
    finishes(t); chat(t); noiseUi(t); tags(t, view);
    const h = ((timeline.state.hour % 24) + 24) % 24, sun = timeline.state.sun, s = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')}  sun ${Math.round(sun.altitudeDeg)}°`; if (clockEl.textContent !== s) clockEl.textContent = s;
    const p = ease(10.12, 10.4, t); phone.style.opacity = p; phone.style.setProperty('--grow', 1.25 - 0.25 * p); scrim.style.opacity = 1;
    bar.style.transform = `scaleX(${Math.min(1, t / 11)})`; let on = -1; ids.forEach((q, i) => { if (t >= q) on = i; }); if (after.getBoundingClientRect().top < innerHeight * 0.5) on = 6; links.forEach((a, i) => a.classList.toggle('on', i === on));
  } };
}
