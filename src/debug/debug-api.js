// Installs window.__app for the debug API (debug-api.md).
// ctx supplies getters so the API always reads current state.
import { getTarget, doInteract, animateDoor, animatePart, animateWindow,
         doToggle, getParts, getWindows } from '../modes/interactions.js';
import { setLightOn, roomLights } from '../three/lights.js';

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
    target: () => getTarget(),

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
      return doToggle(id, furniture);
    },

    windows: () => {
      const { house } = ctx.getScene();
      return getWindows(house);
    },

    window: (id, open) => {
      const { house } = ctx.getScene();
      return animateWindow(id, open, house);
    },
  };
}
