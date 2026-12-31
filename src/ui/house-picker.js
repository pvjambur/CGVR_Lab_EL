// "Houses" button in the top bar: opens a dialog with the ready-made houses.
import { HOUSES } from '../houses.js';
import { House14 } from './icons.js';

export function mountHousePicker({ onPick }) {
  const save = document.getElementById('save-btn').closest('.popover') || document.getElementById('save-btn');
  const b = document.createElement('button'); b.className = 'btn'; b.dataset.size = 'sm'; b.dataset.variant = 'outline'; b.id = 'houses-btn'; b.innerHTML = `${House14} Houses`;
  save.before(b);
  const d = document.createElement('dialog'); d.className = 'dialog'; d.id = 'houses-dialog'; d.setAttribute('aria-labelledby', 'houses-title');
  d.innerHTML = `<div class="p-6" style="width:min(860px,92vw);max-width:none">
    <h2 id="houses-title" class="text-base font-semibold">Choose a house to start from</h2>
    <p class="text-muted-foreground mt-1 mb-4">Everything in it can be changed. Your current house can be brought back with Undo.</p>
    <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${HOUSES.map(h => `
      <button type="button" class="btn" data-variant="outline" data-house="${h.id}" style="height:auto;flex-direction:column;align-items:stretch;padding:0;overflow:hidden;gap:0;white-space:normal">
        <img src="${h.shot}" alt="" loading="lazy" style="width:100%;aspect-ratio:16/11;object-fit:cover;display:block">
        <span style="padding:10px 12px;text-align:left"><b style="display:block">${h.name}</b><span class="text-muted-foreground" style="font-weight:400;font-size:12px">${h.note}</span></span>
      </button>`).join('')}</div>
    <div class="flex justify-end mt-4"><button class="btn" data-variant="ghost" data-size="sm" data-close>Close</button></div></div>`;
  d.style.maxWidth = 'none'; d.style.width = 'fit-content';
  document.body.appendChild(d);
  b.addEventListener('click', () => d.showModal());
  d.addEventListener('click', e => { const h = e.target.closest('[data-house]'); if (h) { d.close(); onPick(h.dataset.house); } else if (e.target === d || e.target.closest('[data-close]')) d.close(); });
}
