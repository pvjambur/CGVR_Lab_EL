// Inspector panel for a selected furniture item or light fixture.
import * as THREE from 'three';
import { update as storeUpdate } from '../core/store.js';
import { PRIMITIVE_MATERIALS } from '../core/schema.js';
import { settlePiece, obbFromObject } from '../core/geometry.js';
import { animatePart, doToggle } from '../modes/interactions.js';
import { mountMatrixPanel } from './matrix-panel.js';
import { applyItemColor } from '../three/furniture.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function card(title, children) {
  const c = el('div', 'card');
  const h = el('header'); h.appendChild(el('h2', '', title));
  const s = el('section', 'flex flex-col gap-2');
  for (const ch of children) if (ch) s.appendChild(ch);
  c.appendChild(h); c.appendChild(s);
  return c;
}

function row2(label, value) {
  const d = el('div', 'flex justify-between items-baseline gap-2');
  d.appendChild(el('span', 'text-[11px] text-muted-foreground', label));
  d.appendChild(el('span', 'text-[11px] pw-num', String(value)));
  return d;
}

function numInput(val, onChange) {
  const inp = el('input');
  inp.type = 'number'; inp.step = '0.01'; inp.className = 'input pw-num text-[11px]';
  inp.value = typeof val === 'number' ? val.toFixed(3) : val;
  inp.addEventListener('change', () => onChange(+inp.value));
  return inp;
}

function labelledInput(label, val, onChange) {
  const d = el('div', 'flex flex-col gap-0.5');
  d.appendChild(el('label', 'text-[10px] text-muted-foreground', label));
  d.appendChild(numInput(val, onChange));
  return d;
}

function btn(text, variant, onClick) {
  const b = el('button', 'btn w-full'); b.setAttribute('data-variant', variant || 'outline'); b.setAttribute('data-size', 'sm');
  b.textContent = text; b.addEventListener('click', onClick);
  return b;
}

export function mountFurniturePanel(container, { item, furniture, layout, onCommit, onDelete, onDuplicate, onCentreInDoorway }) {
  container.innerHTML = '';
  const o = item.object;
  const c = item.catalog || {};
  const [w, h, d] = c.size || [0, 0, 0];
  const isPrim = item.type?.startsWith('prim_');
  const hasToggle = c.light || c.screen || c.spin;

  // Info
  container.appendChild(card('Info', [
    row2('Label', c.label || item.type),
    row2('Type', item.type),
    row2('Size', `${w} × ${h} × ${d} m`),
    el('p', 'text-[10px] text-muted-foreground leading-tight', 'Kenney Furniture Kit (CC0)'),
  ]));

  // Transform
  const fX   = labelledInput('X',    o.position.x,                           v => { o.position.x = v; o.updateMatrix(); });
  const fY   = labelledInput('Y',    o.position.z,                           v => { o.position.z = v; o.updateMatrix(); });
  const fEl  = labelledInput('Elev', o.position.y,                           v => { o.position.y = v; o.updateMatrix(); });
  const fRX  = labelledInput('Rx°',  THREE.MathUtils.radToDeg(o.rotation.x), v => { o.rotation.x = THREE.MathUtils.degToRad(v); o.updateMatrix(); });
  const fRY  = labelledInput('Ry°',  THREE.MathUtils.radToDeg(o.rotation.y), v => { o.rotation.y = THREE.MathUtils.degToRad(v); o.updateMatrix(); });
  const fRZ  = labelledInput('Rz°',  THREE.MathUtils.radToDeg(o.rotation.z), v => { o.rotation.z = THREE.MathUtils.degToRad(v); o.updateMatrix(); });
  const fS   = labelledInput('Scale', o.scale.x,                             v => { o.scale.set(v, v, v); o.updateMatrix(); });

  const g3 = (a, b, cc) => { const d = el('div', 'grid grid-cols-3 gap-1'); d.appendChild(a); d.appendChild(b); d.appendChild(cc); return d; };
  container.appendChild(card('Transform', [g3(fX, fY, fEl), g3(fRX, fRY, fRZ), fS]));

  // Matrix panel
  const matWrap = el('div');
  container.appendChild(matWrap);
  const matrixPanel = mountMatrixPanel(matWrap, {
    getObject: () => item.object,
    size: c.size,
    onCommit: () => onCommit?.(),
  });

  // Parts
  if (c.parts?.length) {
    const partBtns = c.parts.map(p => {
      const b = el('button', 'btn w-full');
      b.setAttribute('data-variant', 'outline'); b.setAttribute('data-size', 'sm');
      b.textContent = (item.partStates?.[p.name] ? 'Close ' : 'Open ') + p.name;
      b.addEventListener('click', async () => {
        const isOpen = !!(item.partStates?.[p.name]);
        await animatePart(item.id, p.name, !isOpen, furniture, {});
        b.textContent = (!isOpen ? 'Close ' : 'Open ') + p.name;
      });
      return b;
    });
    container.appendChild(card('Parts', partBtns));
  }

  // Toggle (lamp/TV/fan)
  if (hasToggle) {
    const kind = c.light ? 'Light' : c.screen ? 'Screen' : 'Fan';
    const tBtn = el('button', 'btn w-full');
    tBtn.setAttribute('data-variant', 'outline'); tBtn.setAttribute('data-size', 'sm');
    tBtn.textContent = (item.on ? 'Turn off' : 'Turn on') + ' ' + kind;
    tBtn.addEventListener('click', () => {
      doToggle(item.id, furniture);
      tBtn.textContent = (item.on ? 'Turn off' : 'Turn on') + ' ' + kind;
    });
    container.appendChild(card('Controls', [tBtn]));
  }

  // Material picker (primitives only)
  if (isPrim) {
    const swatches = el('div', 'grid grid-cols-3 gap-1');
    for (const key of PRIMITIVE_MATERIALS) {
      const b = el('button', 'btn'); b.setAttribute('data-size', 'xs');
      b.setAttribute('data-variant', item.materialKey === key ? 'outline' : 'ghost');
      b.textContent = key;
      b.addEventListener('click', () => {
        item.setMaterial?.(key);
        storeUpdate(l => { const e = l.furniture.find(x => x.id === item.id); if (e) e.state = { ...e.state, material: key }; }, '');
        swatches.querySelectorAll('button').forEach(sb => sb.setAttribute('data-variant', sb.textContent === key ? 'outline' : 'ghost'));
      });
      swatches.appendChild(b);
    }
    container.appendChild(card('Material', [swatches]));
  }

  // Colour: shown live while picking, stored once the picker closes.
  {
    const entry = layout.furniture.find(x => x.id === item.id);
    const pick = el('input'); pick.type = 'color'; pick.className = 'input h-8 w-full p-1';
    pick.value = entry?.color || '#9a9a9a';
    pick.setAttribute('aria-label', 'Item colour');
    pick.addEventListener('input', () => applyItemColor(item.object, pick.value));
    pick.addEventListener('change', () => storeUpdate(l => { const e = l.furniture.find(x => x.id === item.id); if (e) e.color = pick.value; }, ''));
    const reset = btn('Original colour', 'ghost', () => storeUpdate(l => { const e = l.furniture.find(x => x.id === item.id); if (e) delete e.color; }, 'colour'));
    container.appendChild(card('Colour', [pick, entry?.color ? reset : null]));
  }

  // Fit result (shown only when fit test is active)
  const fitResultEl = el('div', 'hidden text-[11px] px-2 py-1 rounded');
  container.appendChild(fitResultEl);

  // Actions
  container.appendChild(card('Actions', [
    btn('Centre in doorway', 'outline', () => onCentreInDoorway?.()),
    btn('Stand upright', 'outline', () => {
      o.rotation.order = 'YXZ';
      let cx, cz;
      if (c.size) { const obb = obbFromObject(o, c.size); cx = obb.center.x; cz = obb.center.z; }
      o.rotation.x = Math.PI / 2;
      if (c.size) settlePiece(o, c.size, cx, cz);
      o.updateMatrix(); update(o); onCommit?.();
    }),
    btn('Lay flat', 'outline', () => {
      o.rotation.order = 'YXZ';
      let cx, cz;
      if (c.size) { const obb = obbFromObject(o, c.size); cx = obb.center.x; cz = obb.center.z; }
      o.rotation.x = 0;
      if (c.size) settlePiece(o, c.size, cx, cz);
      o.updateMatrix(); update(o); onCommit?.();
    }),
    btn('Duplicate', 'outline', () => onDuplicate?.()),
    btn('Delete', 'destructive', () => onDelete?.()),
  ]));

  return {
    update(object) {
      fX.querySelector('input').value  = object.position.x.toFixed(3);
      fY.querySelector('input').value  = object.position.z.toFixed(3);
      fEl.querySelector('input').value = object.position.y.toFixed(3);
      fRX.querySelector('input').value = THREE.MathUtils.radToDeg(object.rotation.x).toFixed(1);
      fRY.querySelector('input').value = THREE.MathUtils.radToDeg(object.rotation.y).toFixed(1);
      fRZ.querySelector('input').value = THREE.MathUtils.radToDeg(object.rotation.z).toFixed(1);
      fS.querySelector('input').value  = object.scale.x.toFixed(3);
      matrixPanel.update(object);
    },
    setFitResult(msg, ok) {
      if (!msg) { fitResultEl.className = 'hidden'; return; }
      fitResultEl.className = 'text-[11px] px-2 py-1 rounded ' + (ok ? 'text-green-700 bg-green-50 dark:text-green-300 dark:bg-green-950' : 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950');
      fitResultEl.textContent = msg;
    },
  };
}

// Catalog modal ───────────────────────────────────────────────────────────────
const PRIM_LIST = [
  { type: 'prim_cube', label: 'Cube', size: [0.5, 0.5, 0.5], category: 'Primitives' },
  { type: 'prim_sphere', label: 'Sphere', size: [0.6, 0.6, 0.6], category: 'Primitives' },
  { type: 'prim_cylinder', label: 'Cylinder', size: [0.5, 0.7, 0.5], category: 'Primitives' },
];

export function showCatalogModal(catalog, onSelect) {
  const dlg = el('dialog', 'dialog');
  // Constrain the dialog itself; scrolling happens on the inner body div.
  dlg.style.cssText = 'width:640px;max-width:96vw;max-height:88vh;padding:0;display:flex;flex-direction:column;overflow:hidden;';

  // Sticky header
  const hdr = el('div', 'flex items-center justify-between');
  hdr.style.cssText = 'padding:1rem 1.25rem 0.75rem;border-bottom:1px solid var(--border);flex-shrink:0;';
  hdr.appendChild(el('h2', 'text-base font-semibold', 'Add furniture'));
  const closeBtn = el('button', 'btn'); closeBtn.setAttribute('data-variant', 'ghost'); closeBtn.setAttribute('data-size', 'icon'); closeBtn.innerHTML = '✕';
  closeBtn.addEventListener('click', () => { dlg.close(); dlg.remove(); });
  hdr.appendChild(closeBtn);
  dlg.appendChild(hdr);

  // Scrollable body
  const body = el('div', '');
  body.style.cssText = 'overflow-y:auto;flex:1;padding:0.75rem 1.25rem 1.25rem;';

  const allItems = [...(catalog?.items || []), ...PRIM_LIST];
  const byCategory = {};
  for (const item of allItems) {
    if (item.native) continue;
    const cat = item.category || 'Other';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(item);
  }

  for (const [cat, items] of Object.entries(byCategory)) {
    body.appendChild(el('h3', 'text-[11px] font-semibold uppercase tracking-widest text-muted-foreground mb-2 mt-4', cat));
    const grid = el('div', 'grid gap-2');
    grid.style.cssText = 'grid-template-columns:repeat(3,1fr);';
    for (const item of items) {
      const [w, h, d] = item.size || [0, 0, 0];
      const tileBtn = el('button', 'card p-2 text-left hover:bg-accent transition-colors cursor-pointer border border-border');
      tileBtn.appendChild(el('div', 'text-[12px] font-medium', item.label));
      tileBtn.appendChild(el('div', 'text-[10px] text-muted-foreground', `${w}×${h}×${d} m`));
      tileBtn.addEventListener('click', () => { onSelect(item.type); dlg.close(); dlg.remove(); });
      grid.appendChild(tileBtn);
    }
    body.appendChild(grid);
  }

  dlg.appendChild(body);
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.addEventListener('click', e => { if (e.target === dlg) { dlg.close(); dlg.remove(); } });
}
