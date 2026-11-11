// Smoke checks per phase. Each check gets ctx = { open, ready, app, shot, nonBlank, expect, page, base, isProd }.
// Checks only use window.__app (docs/phase-0-setup/manifests/debug-api.md) and a few data-* hooks in the DOM.
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const frames = (ctx, n = 3) => ctx.app((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const idOf = (layout, type) => (layout.furniture.find((f) => f.type === type) || {}).id;

export const CHECKS = [
  // ---------------- Phase 0: the toolchain works and something renders ----------------
  { phase: 0, name: 'p0-boot-renders', run: async (c) => {
    await c.open('/'); await c.ready();
    c.expect(await c.page.$('canvas'), 'no canvas on the page');
    const s = await c.shot(); const sd = c.nonBlank(s.buf);
    c.expect(sd > 6, `canvas looks blank (luminance sd ${sd.toFixed(1)})`);
    return `sd ${sd.toFixed(1)}`;
  } },
  { phase: 0, name: 'p0-debug-api', run: async (c) => {
    await c.open('/'); await c.ready();
    const st = await c.app(() => window.__app.stats());
    c.expect(st && typeof st === 'object', '__app.stats() missing');
    return JSON.stringify(st).slice(0, 80);
  } },

  // ---------------- Phase 1: layout, models, house, views, sun, plan editor ----------------
  { phase: 1, name: 'p1-sample-valid', run: async (c) => {
    await c.open('/?layout=sample&debug=1'); await c.ready();
    const v = await c.app(() => window.__app.validate());
    c.expect(v.ok, 'validate() errors: ' + (v.errors || []).join('; '));
    const L = await c.app(() => window.__app.layout());
    const n = { walls: L.walls.length, openings: L.openings.length, rooms: L.rooms.length, lights: L.lights.length, furniture: L.furniture.length };
    c.expect(n.walls === 19 && n.openings === 14 && n.rooms === 6 && n.lights === 6 && n.furniture === 37, 'counts ' + JSON.stringify(n));
    return JSON.stringify(n);
  } },
  { phase: 1, name: 'p1-models-loaded', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const a = await c.app(() => window.__app.assets());
    c.expect(a.failed.length === 0, 'failed models: ' + a.failed.join(', '));
    c.expect(a.loaded >= 20, `only ${a.loaded} model types loaded`);
    return `${a.loaded}/${a.catalog} model types`;
  } },
  { phase: 1, name: 'p1-camera-views', run: async (c) => {
    await c.open('/?layout=sample&t=10:00'); await c.ready(60000);
    const out = [];
    for (const v of ['iso', 'top', 'front', 'living', 'master', 'kitchen']) {
      await c.app((name) => window.__app.view(name), v); await frames(c, 4);
      const s = await c.shot(v); const sd = c.nonBlank(s.buf);
      c.expect(sd > 8, `view ${v} looks blank (sd ${sd.toFixed(1)})`); out.push(v);
    }
    return out.join(', ');
  } },
  { phase: 1, name: 'p1-doors-and-budget', run: async (c) => {
    await c.open('/?layout=sample&view=iso'); await c.ready(60000); await frames(c, 4);
    const d = await c.app(() => window.__app.doors());
    c.expect(d.length === 5 && d.every((x) => x.open === false), 'doors ' + JSON.stringify(d));
    const st = await c.app(() => window.__app.stats());
    c.expect(st.calls > 0 && st.calls < 900, `draw calls ${st.calls} (budget 900 per frame including the shadow pass)`);
    return `5 doors closed, ${st.calls} draw calls, ${st.triangles} triangles`;
  } },
  { phase: 1, name: 'p1-sun-day-night', run: async (c) => {
    await c.open('/?layout=sample&view=living'); await c.ready(60000);
    const am = await c.app(() => window.__app.sun('07:00'));
    const pm = await c.app(() => window.__app.sun('20:00'));
    c.expect(am.isDay === true && pm.isDay === false, `sun ${JSON.stringify(am)} ${JSON.stringify(pm)}`);
    c.expect(am.azimuthDeg > 60 && am.azimuthDeg < 130, `7am sun should be in the east, azimuth ${am.azimuthDeg}`);
    await frames(c, 3); await c.shot('night');
    return `7:00 alt ${am.altitudeDeg.toFixed(0)} az ${am.azimuthDeg.toFixed(0)}`;
  } },
  { phase: 1, name: 'p1-plan-editor', run: async (c) => {
    await c.open('/?layout=sample&mode=plan'); await c.ready(60000);
    const s = await c.app(() => window.__app.plan.stats());
    c.expect(s.walls === 19 && s.rooms === 6 && s.openings === 14, 'plan stats ' + JSON.stringify(s));
    const shot = await c.shot(); c.expect(c.nonBlank(shot.buf) > 8, 'plan canvas blank');
    return JSON.stringify(s);
  } },

  // ---------------- Phase 2: walk, interact, edit, fit test ----------------
  { phase: 2, name: 'p2-walk-wall-blocks', run: async (c) => {
    await c.open('/?layout=sample&mode=walk'); await c.ready(60000);
    // x = 4.2 is a clear line from the dining area to the solid part of wall W11 (between the two bath doors).
    await c.app(() => window.__app.walk.teleport(4.2, 5.6, 0));
    const p = await c.app(() => window.__app.walk.move(1, 0, 3));
    c.expect(p.y > 4.28 && p.y < 4.47, `stopped at y ${p.y.toFixed(3)} (wall W11 face 4.06 + radius 0.30)`);
    return `stopped at y ${p.y.toFixed(2)}`;
  } },
  { phase: 2, name: 'p2-walk-through-door', run: async (c) => {
    await c.open('/?layout=sample&mode=walk'); await c.ready(60000);
    await c.app(() => window.__app.walk.teleport(6.41, 10.4, 0));
    const shut = await c.app(() => window.__app.walk.move(1, 0, 3));
    c.expect(shut.y > 9.2, `walked through a closed main door (y ${shut.y.toFixed(2)})`);
    await c.app(() => window.__app.door('D1', true));
    await c.app(() => window.__app.walk.teleport(6.41, 10.4, 0));
    const open = await c.app(() => window.__app.walk.move(1, 0, 4));
    c.expect(open.y < 8.2, `could not enter through the open main door (y ${open.y.toFixed(2)})`);
    await c.shot();
    return `closed: ${shut.y.toFixed(2)}, open: ${open.y.toFixed(2)}`;
  } },
  { phase: 2, name: 'p2-switch-with-E', run: async (c) => {
    await c.open('/?layout=sample&mode=walk'); await c.ready(60000);
    await c.app(() => window.__app.walk.teleport(2.7, 3.0, 180, -23));
    const t = await c.app(() => window.__app.target());
    c.expect(t && t.kind === 'switch' && t.id === 'L1', 'crosshair target ' + JSON.stringify(t));
    const before = await c.app(() => window.__app.lights().find((l) => l.id === 'L1').on);
    await c.app(() => window.__app.interact());
    const after = await c.app(() => window.__app.lights().find((l) => l.id === 'L1').on);
    c.expect(before !== after, 'E did not toggle L1');
    return `L1 ${before} -> ${after}`;
  } },
  { phase: 2, name: 'p2-moving-parts', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const L = await c.app(() => window.__app.layout());
    const done = [];
    for (const [type, part] of [['fridge', 'doorLeft'], ['wardrobe', 'doorRight'], ['stove', 'door'], ['desk', 'drawer'], ['toilet', 'cover']]) {
      const id = idOf(L, type); c.expect(id, 'no ' + type + ' in sample');
      await c.app(([i, p]) => window.__app.part(i, p, true), [id, part]);
      const st = await c.app((i) => window.__app.parts(i), id);
      c.expect(st.find((x) => x.name === part)?.open === true, `${type}.${part} did not open`);
      done.push(`${type}.${part}`);
    }
    await c.app(() => window.__app.view('kitchen')); await frames(c, 4); await c.shot('kitchen-open');
    return done.join(', ');
  } },
  { phase: 2, name: 'p2-toggles', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const L = await c.app(() => window.__app.layout());
    const out = [];
    for (const type of ['floor_lamp', 'table_lamp', 'tv', 'ceiling_fan']) {
      const id = idOf(L, type); const a = await c.app((i) => window.__app.toggle(i), id); const b = await c.app((i) => window.__app.toggle(i), id);
      c.expect(a.on !== b.on, `${type} toggle did not change state`); out.push(type);
    }
    return out.join(', ');
  } },
  { phase: 2, name: 'p2-fit-test-story', run: async (c) => {
    await c.open('/?layout=sample&mode=design'); await c.ready(60000);
    await c.app(() => window.__app.door('D2', true));
    const id = await c.app(() => window.__app.add('sofa', { x: 3.34, y: 5.6, rot: [0, 90, 0] }));
    await c.app((i) => window.__app.centreInDoorway(i, 'D2'), id);
    const flat = await c.app((i) => window.__app.fit(i), id);
    c.expect(flat.ok === false && flat.blockers.some((b) => b.includes('D2')), 'flat sofa should be blocked by D2: ' + JSON.stringify(flat));
    await c.app((i) => window.__app.upright(i), id);
    const up = await c.app((i) => window.__app.fit(i), id);
    c.expect(up.ok === true && up.clearance > 0.01, 'upright sofa should fit: ' + JSON.stringify(up));
    await c.app(() => window.__app.view('master')); await frames(c, 4); await c.shot('upright');
    return `flat blocked by ${flat.blockers.join(' ')}, upright fits with ${(up.clearance * 100).toFixed(1)} cm`;
  } },
  { phase: 2, name: 'p2-matrix-panel', run: async (c) => {
    await c.open('/?layout=sample&mode=design'); await c.ready(60000);
    const id = await c.app(() => window.__app.add('armchair', { x: 3.0, y: 7.5, rot: [0, 0, 0] }));
    await c.app((i) => window.__app.transform(i, { rot: [0, 90, 0] }), id);
    const m = await c.app((i) => window.__app.matrix(i), id);
    const e = m.elements;
    c.expect(near(e[0], 0, 1e-6) && near(e[8], 1, 1e-6) && near(e[2], -1, 1e-6) && near(e[10], 0, 1e-6), '3x3 block is not a 90 deg Y rotation: ' + e.map((v) => v.toFixed(2)).join(','));
    c.expect(near(e[12], 3.0, 1e-6) && near(e[14], 7.5, 1e-6) && e[15] === 1, 'translation column wrong');
    await c.app((i) => window.__app.select(i), id); await frames(c, 3); await c.shot('selected');
    return 'Ry(90) and T verified';
  } },
  { phase: 2, name: 'p2-primitives-materials', run: async (c) => {
    await c.open('/?layout=sample&mode=design'); await c.ready(60000);
    const out = [];
    for (const [type, mat] of [['prim_cube', 'marble'], ['prim_sphere', 'glass'], ['prim_cylinder', 'metal']]) {
      const id = await c.app((t) => window.__app.add(t, { x: 2.5, y: 8.0 }), type);
      const got = await c.app(([i, m]) => window.__app.material(i, m), [id, mat]);
      c.expect(got === mat, `${type} material ${got}`); out.push(`${type}:${mat}`);
    }
    return out.join(' ');
  } },
  { phase: 2, name: 'p2-grab-in-walk', run: async (c) => {
    await c.open('/?layout=sample&mode=walk'); await c.ready(60000);
    const L = await c.app(() => window.__app.layout());
    const id = idOf(L, 'armchair');
    const g = await c.app((i) => window.__app.walk.grab(i), id);
    c.expect(g.ok, 'grab failed ' + JSON.stringify(g));
    const d = await c.app(() => window.__app.walk.drop());
    c.expect(typeof d.ok === 'boolean', 'drop returned ' + JSON.stringify(d));
    return `grab ok, drop ${d.ok ? 'clear' : 'blocked'}`;
  } },

  // ---------------- Phase 3: share, AR page, export, persistence, demo, PWA ----------------
  { phase: 3, name: 'p3-share-and-ar-page', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const url = await c.app(() => window.__app.shareUrl());
    c.expect(url.includes('/ar.html#L=') && url.length < 2000, `share url length ${url.length}`);
    const local = c.base + url.slice(url.indexOf('/ar.html'));
    await c.page.goto(local);
    await c.page.waitForFunction(() => document.querySelector('model-viewer')?.loaded === true, null, { timeout: 90000 });
    await c.page.setViewportSize({ width: 390, height: 844 }); await c.shot('phone');
    return `url ${url.length} chars, model loaded`;
  } },
  { phase: 3, name: 'p3-ar-bad-link', run: async (c) => {
    await c.open('/ar.html#L=garbage');
    await c.page.waitForSelector('[data-error]', { timeout: 20000 });
    return 'error card shown';
  } },
  { phase: 3, name: 'p3-glb-export', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const mini = await c.app(() => window.__app.exportGLB(0.02));
    const full = await c.app(() => window.__app.exportGLB(1));
    c.expect(mini > 50_000 && mini < 5_000_000 && full < 5_000_000, `GLB bytes ${mini} / ${full}`);
    return `${(mini / 1024).toFixed(0)} KB tabletop, ${(full / 1024).toFixed(0)} KB life size`;
  } },
  { phase: 3, name: 'p3-autosave-reload', run: async (c) => {
    await c.open('/?layout=sample'); await c.ready(60000);
    const before = await c.app(() => window.__app.layout().furniture.find((f) => f.id === 'F6').x);
    await c.app((x) => window.__app.transform('F6', { x: x + 0.2 }), before);
    await c.page.waitForTimeout(1300);
    await c.open('/'); await c.ready(60000);
    const after = await c.app(() => window.__app.layout().furniture.find((f) => f.id === 'F6').x);
    c.expect(near(after, before + 0.2, 0.011), `autosave lost the move (${before} -> ${after})`);
    await c.app(() => window.__app.load('sample'));
    return 'moved item survived a reload';
  } },
  { phase: 3, name: 'p3-demo-mode', run: async (c) => {
    await c.open('/?demo=1'); await c.ready(60000);
    await c.page.waitForSelector('[data-demo-card]', { timeout: 10000 });
    for (let i = 0; i < 8; i++) { await c.page.keyboard.press('n'); await c.page.waitForTimeout(700); }
    await c.shot('last-step');
    return '8 steps advanced';
  } },
  { phase: 3, name: 'p3-pwa-manifest', run: async (c) => {
    if (!c.isProd) return 'skipped (run with --build or --url)';
    const r = await c.page.goto(c.base + '/manifest.webmanifest');
    c.expect(r.ok(), 'manifest HTTP ' + r.status());
    const m = await r.json();
    c.expect(m.name === 'PlanWalk' && m.icons.length >= 3, 'manifest content');
    return 'manifest ok';
  } },
];
