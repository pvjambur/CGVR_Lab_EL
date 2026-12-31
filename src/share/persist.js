// Layout autosave (planwalk:layout:v1) and file I/O helpers.
import { on } from '../core/bus.js';
import { showToast } from '../ui/shell.js';

const STORAGE_KEY = 'planwalk:layout:v1';
const DEBOUNCE_MS = 800;
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

let _debounceTimer = null;
let _getLayout = null;

function _save(layout) {
  try {
    const toSave = structuredClone(layout);
    const imgLen = (toSave.plan?.image ?? '').length * 0.75; // base64 → bytes approx
    if (imgLen > MAX_IMAGE_BYTES) {
      toSave.plan.image = null;
      showToast('Plan image removed from autosave (> 2.5 MB). Use Download JSON to keep it.');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch (e) {
    console.warn('PlanWalk: autosave failed', e.message);
  }
}

export function initPersistence(getLayout) {
  _getLayout = getLayout;
  on('layout:changed', () => {
    clearTimeout(_debounceTimer);
    _debounceTimer = setTimeout(() => { if (_getLayout) _save(_getLayout()); }, DEBOUNCE_MS);
  });
}

export function saveNow(layout) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layout)); } catch { /* storage full or blocked */ }
}

export function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function downloadJson(layout) {
  const blob = new Blob([JSON.stringify(layout, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = (layout.name || 'layout') + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

export async function openJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      try { resolve(JSON.parse(e.target.result)); }
      catch { reject(new Error('Invalid JSON file')); }
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsText(file);
  });
}
