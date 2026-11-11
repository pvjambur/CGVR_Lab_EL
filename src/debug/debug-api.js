// Installs window.__app for the Phase 1 debug API (debug-api.md).
// ctx supplies getters so the API always reads current state.

export function installDebugApi(ctx) {
  window.__app = {
    ready: false,
    get version() { return ctx.version; },

    stats: () => ctx.getStats(),

    mode: (name) => {
      if (name !== undefined) ctx.setMode(name);
      return ctx.getMode();
    },

    view: (preset) => {
      return ctx.applyView(preset);
    },

    layout: () => structuredClone(ctx.getLayout()),

    load: async (nameOrObject) => {
      return ctx.load(nameOrObject);
    },

    validate: () => ctx.validate(),

    assets: () => ctx.getAssets(),

    sun: (hhmm) => ctx.setSun(hhmm),

    doors: () => ctx.getDoors(),

    // Plan editor commands and stats (plan.stats, plan.newEmpty, plan.addWall, ...).
    plan: ctx.plan || {
      stats: () => {
        const l = ctx.getLayout();
        return { walls: l.walls.length, openings: l.openings.length, rooms: l.rooms.length };
      },
    },
  };
}
