// Installs window.__app for the debug API (debug-api.md).
// ctx supplies getters so the API always reads current state.
import * as THREE from 'three';
import { castTarget, doInteract, animateDoor, animatePart, animateWindow,
         doToggle, getParts, getWindows } from '../modes/interactions.js';
import { setLightOn, roomLights } from '../three/lights.js';
import { update as storeUpdate } from '../core/store.js';
import { nextId } from '../core/schema.js';
import { wallFrame, obbFromObject, settlePiece } from '../core/geometry.js';
import { clearGap } from '../core/door-model.js';
import { buildObstacleObbs, fitTest } from '../three/colliders.js';
import { exportLayoutGLB } from '../ar/export.js';

function waitReady() {
  return new Promise(resolve => {
    if (window.__app?.ready) { resolve(); return; }
    const h = setInterval(() => { if (window.__app?.ready) { clearInterval(h); resolve(); } }, 50);
  });
}

export function installDebugApi(ctx) {
  function mkCbs() {
    return {
      getCapsule: () => ctx.getWalkCapsule?.(),
      onDoorOctreeRebuild: () => ctx.notifyDoorOctreeDirty?.(),
    };
  }

  window.__app = {
    ready: false,
    get version() { return ctx.version; },

    stats: () => ctx.getStats(),

    mode: (name) => {
      if (name !== undefined) ctx.setMode(name);
      return ctx.getMode();
    },

    view: (preset) => ctx.applyView(preset),

    layout: () => structuredClone(ctx.getLayout()),

    load: async (nameOrObject) => ctx.load(nameOrObject),

    validate: () => ctx.validate(),

    assets: () => ctx.getAssets(),

    sun: (hhmm) => ctx.setSun(hhmm),

    doors: () => ctx.getDoors(),

    plan: ctx.plan || {
      stats: () => {
        const l = ctx.getLayout();
        return { walls: l.walls.length, openings: l.openings.length, rooms: l.rooms.length };
      },
    },

    ...(ctx.walk ? { walk: ctx.walk } : {}),

    appearance: (partial) => ctx.appearance(partial),

    // ── Phase 2 ───────────────────────────────────────────────────────────────
    target: () => {
      const { house, furniture, layout } = ctx.getScene();
      return castTarget(ctx.getCamera(), house, furniture, layout);
    },

    interact: () => {
      const { house, furniture, layout } = ctx.getScene();
      return doInteract(house, furniture, layout, ctx.getWalkCapsule?.(), mkCbs());
    },

    door: (id, open) => {
      const { house, furniture } = ctx.getScene();
      return animateDoor(id, open, house, furniture, mkCbs());
    },

    lights: () => {
      const result = [];
      roomLights().forEach((r, id) => result.push({ id, on: r.on, intensity: r.intensity }));
      return result;
    },

    light: (id, on) => {
      const { layout } = ctx.getScene();
      const lt = layout.lights.find(l => l.id === id);
      if (!lt) return { ok: false };
      lt.on = on; setLightOn(id, on);
      return { id, on };
    },

    parts: (id) => {
      const { furniture } = ctx.getScene();
      return getParts(id, furniture);
    },

    part: (id, name, open) => {
      const { furniture } = ctx.getScene();
      return animatePart(id, name, open, furniture, mkCbs());
    },

    toggle: (id) => {
      const { furniture } = ctx.getScene();
      const r = doToggle(id, furniture);
      return r.did ? { on: r.state.on } : r;
    },

    windows: () => {
      const { house } = ctx.getScene();
      return getWindows(house);
    },

    window: (id, open) => {
      const { house } = ctx.getScene();
      return animateWindow(id, open, house);
    },

    // ── Design API ───────────────────────────────────────────────────────────
    add: async (type, opts = {}) => {
      let newId;
      storeUpdate(l => {
        newId = nextId(l, 'F');
        const entry = { id: newId, type, x: opts.x ?? 0, y: opts.y ?? 0, elev: opts.elev ?? 0, rot: opts.rot ?? [0, 0, 0], scale: opts.scale ?? [1, 1, 1] };
        if (type.startsWith('prim_')) entry.state = { material: opts.material || 'wood' };
        l.furniture.push(entry);
      }, 'add');
      await waitReady();
      return newId;
    },

    select: (id) => ctx.designSelect?.(id),

    transform: (id, opts = {}) => {
      const { furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item) return { ok: false, reason: 'Unknown id ' + id };
      item.object.rotation.order = 'YXZ';
      if (opts.pos) item.object.position.set(opts.pos[0], opts.pos[2] ?? 0, opts.pos[1]);
      if (opts.x !== undefined) item.object.position.x = opts.x;
      if (opts.y !== undefined) item.object.position.z = opts.y;
      if (opts.elev !== undefined) item.object.position.y = opts.elev;
      if (opts.rot) item.object.rotation.set(...opts.rot.map(THREE.MathUtils.degToRad));
      if (opts.scale) { const s = Array.isArray(opts.scale) ? opts.scale : [opts.scale, opts.scale, opts.scale]; item.object.scale.set(...s); }
      item.object.updateMatrix();
      storeUpdate(l => {
        const e = l.furniture.find(x => x.id === id);
        if (!e) return;
        const o = item.object;
        e.x = o.position.x; e.y = o.position.z; e.elev = o.position.y;
        e.rot = [THREE.MathUtils.radToDeg(o.rotation.x), THREE.MathUtils.radToDeg(o.rotation.y), THREE.MathUtils.radToDeg(o.rotation.z)];
        e.scale = [o.scale.x, o.scale.y, o.scale.z];
      }, '');
      return { ok: true };
    },

    matrix: (id) => {
      const { furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item) return null;
      item.object.updateMatrixWorld(true);
      return { elements: [...item.object.matrix.elements] };
    },

    material: (id, key) => {
      const { furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item) return null;
      item.setMaterial?.(key);
      storeUpdate(l => { const e = l.furniture.find(x => x.id === id); if (e) e.state = { ...e.state, material: key }; }, '');
      return key;
    },

    fit: (id) => {
      const { layout, house, furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item || !item.catalog?.size) return null;
      const obs = buildObstacleObbs(layout, house, furniture, id);
      return fitTest(item.object, item.catalog.size, obs);
    },

    upright: (id, bool) => {
      const { furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item) return { ok: false };
      const size = item.catalog?.size;
      item.object.rotation.order = 'YXZ';
      const wasUpright = Math.abs(item.object.rotation.x - Math.PI / 2) < 0.1;
      const setUpright = bool === undefined ? !wasUpright : !!bool;
      // Record OBB center before rotation so settlePiece re-centres at the same XZ after rotation
      let cx, cz;
      if (size) { const obb = obbFromObject(item.object, size); cx = obb.center.x; cz = obb.center.z; }
      item.object.rotation.x = setUpright ? Math.PI / 2 : 0;
      if (size) settlePiece(item.object, size, cx, cz);
      item.object.updateMatrix();
      storeUpdate(l => {
        const e = l.furniture.find(x => x.id === id);
        if (!e) return;
        const o = item.object;
        e.rot = [THREE.MathUtils.radToDeg(o.rotation.x), THREE.MathUtils.radToDeg(o.rotation.y), THREE.MathUtils.radToDeg(o.rotation.z)];
        e.elev = o.position.y;
      }, '');
      return { ok: true, upright: setUpright };
    },

    centreInDoorway: (id, doorId) => {
      const { layout, house, furniture } = ctx.getScene();
      const item = furniture.items.get(id);
      if (!item || !item.catalog?.size) return { ok: false };
      const size = item.catalog.size;

      let opening;
      if (doorId) {
        opening = layout.openings.find(o => o.id === doorId && o.kind === 'door');
      } else {
        const ic = obbFromObject(item.object, size).center;
        let bestDist = 2.0;
        for (const o of layout.openings.filter(op => op.kind === 'door')) {
          const wall = layout.walls.find(w => w.id === o.wall);
          const f = wallFrame(wall);
          const dist = Math.hypot(ic.x - (f.ax + f.ux * o.offset), ic.z - (f.az + f.uz * o.offset));
          if (dist < bestDist) { opening = o; bestDist = dist; }
        }
      }
      if (!opening) return { ok: false, reason: 'no door found' };

      const wall = layout.walls.find(w => w.id === opening.wall);
      const wallAngle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
      const gap = clearGap(wall, opening);
      item.object.rotation.order = 'YXZ';
      item.object.rotation.y = -wallAngle + Math.PI / 2;
      settlePiece(item.object, size, gap.center[0], gap.center[1]);
      item.object.updateMatrix();
      storeUpdate(l => {
        const e = l.furniture.find(x => x.id === id);
        if (!e) return;
        const o = item.object;
        e.x = o.position.x; e.y = o.position.z; e.elev = o.position.y;
        e.rot = [THREE.MathUtils.radToDeg(o.rotation.x), THREE.MathUtils.radToDeg(o.rotation.y), THREE.MathUtils.radToDeg(o.rotation.z)];
      }, '');
      return { ok: true, doorId: opening.id, center: gap.center };
    },

    // ── Phase 3 ───────────────────────────────────────────────────────────────
    exportGLB: async (scale = 0.02) => {
      const { house, furniture, layout } = ctx.getScene();
      const blob = await exportLayoutGLB(layout, { scale, house, furniture });
      return blob.size;
    },
  };
}
