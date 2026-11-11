// Form-builder helpers for the inspector panel (Phase 2).
// Returns DOM nodes using Basecoat card/field markup.

export function field(label, type, value, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const lbl = document.createElement('label');
  lbl.className = 'label text-[11px]';
  lbl.textContent = label;
  const inp = document.createElement('input');
  inp.type = type || 'text';
  inp.className = 'input pw-num';
  inp.value = value ?? '';
  if (onChange) inp.addEventListener('change', () => onChange(inp.value));
  wrap.appendChild(lbl);
  wrap.appendChild(inp);
  return wrap;
}

export function section(title, children) {
  const card = document.createElement('div');
  card.className = 'card';
  const header = document.createElement('header');
  const h2 = document.createElement('h2');
  h2.textContent = title;
  header.appendChild(h2);
  const sec = document.createElement('section');
  for (const child of children) sec.appendChild(child);
  card.appendChild(header);
  card.appendChild(sec);
  return card;
}

// Empty state shown when nothing is selected.
export function emptyState(message = 'Nothing selected') {
  const div = document.createElement('div');
  div.className = 'empty';
  const p = document.createElement('p');
  p.textContent = message;
  div.appendChild(p);
  return div;
}
