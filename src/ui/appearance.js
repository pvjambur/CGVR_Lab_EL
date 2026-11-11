// Manages theme, accent, density and reduceMotion. Persists to localStorage.
// Also called by the inline <head> script in index.html to apply before first paint.

const KEY = 'planwalk:appearance:v1';
const DEFAULTS = { theme: 'system', accent: 'terracotta', density: 'comfortable', reduceMotion: false };

export function loadAppearance() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}

export function applyAppearance(settings) {
  const html = document.documentElement;
  const { theme, accent, density, reduceMotion } = settings;

  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  html.classList.toggle('dark', isDark);
  html.dataset.theme = isDark ? 'dark' : 'light';
  html.dataset.accent = accent || 'terracotta';
  html.dataset.density = density || 'comfortable';
  html.dataset.reduceMotion = reduceMotion ? 'reduce' : 'no-preference';
}

function saveAppearance(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}

let _current = loadAppearance();

// Watch system theme changes and re-apply when theme is 'system'.
if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (_current.theme === 'system') applyAppearance(_current);
  });
}

export function getAppearance() { return { ..._current }; }

export function setAppearance(partial) {
  _current = { ..._current, ...partial };
  saveAppearance(_current);
  applyAppearance(_current);
  return { ..._current };
}
