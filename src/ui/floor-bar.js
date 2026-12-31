// Floor switch over the viewport: the whole house, one floor at a time, add or remove a floor.
import { floors, levelOf, storeyName, MAX_STOREYS } from '../core/storeys.js';

export function mountFloorBar({ layout, mode, whole, onWhole, onFloor, onAdd, onRemove }) {
  const bar = document.createElement('div'); bar.id = 'floor-bar'; bar.className = 'pw-glass absolute flex items-center gap-1 rounded-lg p-1 shadow-sm'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Floors');
  bar.style.cssText = 'left:12px;top:56px;z-index:20'; document.getElementById('viewport-wrap').appendChild(bar);
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'whole') onWhole(); else if (a === 'add') onAdd(); else if (a === 'remove') onRemove(); else onFloor(Number(a)); sync(); });
  function sync() {
    const m = mode(), l = layout(); bar.style.display = m === 'design' || m === 'plan' ? '' : 'none'; if (!l) return;
    const all = floors(l), at = levelOf(l), btn = (a, t, on, tip = '') => `<button class="btn" data-size="xs" data-variant="${on ? 'primary' : 'ghost'}" data-a="${a}" aria-pressed="${!!on}" title="${tip}">${t}</button>`, w = m === 'design' && whole();
    bar.innerHTML = (all.length > 1 ? (m === 'design' ? btn('whole', 'Whole house', w) : '') + all.map(f => btn(f.level, storeyName(f.level), f.level === at && !w)).join('') : '')
      + (all.length < MAX_STOREYS ? btn('add', 'Add a floor', false, 'Copies the walls upstairs and adds a staircase') : '') + (all.length > 1 ? btn('remove', 'Remove top floor', false) : '');
  }
  sync(); return { sync };
}
