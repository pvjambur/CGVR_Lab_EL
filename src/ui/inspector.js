// Form-builder helpers for the inspector panel (Phase 2).
// Returns DOM nodes; not wired to any state machine yet.

export function field(label, type, value, onChange) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-bottom:10px';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  lbl.style.cssText = 'font-size:12px;color:var(--ink-2)';
  const inp = document.createElement('input');
  inp.type = type || 'text';
  inp.value = value ?? '';
  if (onChange) inp.addEventListener('change', () => onChange(inp.value));
  wrap.appendChild(lbl);
  wrap.appendChild(inp);
  return wrap;
}

export function section(title, children) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'margin-bottom:16px';
  const h = document.createElement('div');
  h.className = 'inspector-section-title';
  h.textContent = title;
  wrap.appendChild(h);
  for (const child of children) wrap.appendChild(child);
  return wrap;
}
