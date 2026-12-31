// Wires the top-bar Save button into a dropdown menu.
// Options: Download JSON, Open JSON, Download GLB (tabletop/life size), Reset to sample.
import { downloadJson, openJsonFile } from '../share/persist.js';

export function mountSaveMenu({ getLayout, onLoad, onReset, onGlbTabletop, onGlbLifeSize, onBlueprint, onDxf, onDxf3d, onStructure }) {
  const btn = document.getElementById('save-btn');
  if (!btn) return;

  // Replace button with a popover wrapper
  const wrap = document.createElement('div');
  wrap.className = 'popover relative';
  btn.parentNode.insertBefore(wrap, btn);
  wrap.appendChild(btn);
  btn.setAttribute('aria-expanded', 'false');

  const menu = document.createElement('div');
  menu.setAttribute('data-popover', '');
  menu.className = 'card absolute right-0 top-full mt-1 w-60 shadow-lg z-50 py-1';
  menu.setAttribute('aria-hidden', 'true');
  menu.innerHTML = `
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-download">Download JSON</button>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-open">Open JSON</button>
    <div class="my-1 border-t border-border"></div>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-blueprint">Blueprint sheets (PDF)</button>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-dxf">CAD drawings (DXF)</button>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-dxf3d">CAD 3D model (DXF)</button>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-structure">Stress and vibration graphs</button>
    <div class="my-1 border-t border-border"></div>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-glb-tabletop">Download GLB (tabletop)</button>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-glb-lifesize">Download GLB (life size)</button>
    <div class="my-1 border-t border-border"></div>
    <button class="btn w-full justify-start" data-variant="ghost" data-size="sm" id="save-reset">Reset to sample</button>
  `;
  wrap.appendChild(menu);
  // Focus leaves the menu before it is hidden, and both flags change together so that the
  // next click on Save opens it again.
  const close = () => { btn.focus(); btn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); };

  // Hidden file input for Open JSON
  const fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.accept = '.json,application/json';
  fileInput.style.display = 'none';
  document.body.appendChild(fileInput);

  document.getElementById('save-download').addEventListener('click', () => {
    downloadJson(getLayout());
    close();
  });

  document.getElementById('save-open').addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
    close();
  });

  fileInput.addEventListener('change', async () => {
    if (!fileInput.files[0]) return;
    try {
      const layout = await openJsonFile(fileInput.files[0]);
      onLoad(layout);
    } catch (e) {
      console.warn('PlanWalk: could not open JSON file', e.message);
    }
  });

  for (const [id, fn] of [['save-blueprint', onBlueprint], ['save-dxf', onDxf], ['save-dxf3d', onDxf3d], ['save-structure', onStructure]]) document.getElementById(id).addEventListener('click', () => { close(); fn?.(); });

  document.getElementById('save-glb-tabletop').addEventListener('click', () => {
    onGlbTabletop?.();
    close();
  });

  document.getElementById('save-glb-lifesize').addEventListener('click', () => {
    onGlbLifeSize?.();
    close();
  });

  document.getElementById('save-reset').addEventListener('click', () => {
    onReset();
    close();
  });
}
