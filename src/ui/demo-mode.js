// Demo step card for ?demo=1. N advances, P goes back.
// Setup actions use window.__app so this module is decoupled from main.js.

const STEPS = [
  {
    title: '2D plan to 3D house',
    setup() { window.__app.mode('design'); window.__app.sun('10:00'); window.__app.view('iso'); },
  },
  {
    title: 'Draw walls, doors and windows',
    setup() { window.__app.mode('plan'); },
  },
  {
    title: '3D generation from the plan',
    setup() { window.__app.mode('design'); window.__app.view('iso'); window.__app.sun('10:00'); },
  },
  {
    title: 'First-person walkthrough',
    setup() { window.__app.mode('walk'); window.__app.sun('10:00'); },
  },
  {
    title: 'Matrix transforms and PBR materials',
    setup() { window.__app.mode('design'); window.__app.view('iso'); },
  },
  {
    title: 'Fit test: sofa through doorway',
    setup() { window.__app.mode('design'); window.__app.view('master'); },
  },
  {
    title: 'Daylight simulation',
    setup() { window.__app.mode('design'); window.__app.view('living'); window.__app.sun('08:00'); },
  },
  {
    title: 'AR placement on the phone',
    setup() { window.__app.mode('ar'); },
  },
  {
    title: 'Future work',
    setup() { window.__app.mode('design'); window.__app.view('iso'); window.__app.sun('12:00'); },
  },
];

export function mountDemoMode() {
  let step = 0;

  const card = document.createElement('div');
  card.setAttribute('data-demo-card', '');
  card.style.cssText = [
    'position:fixed', 'bottom:24px', 'left:24px', 'z-index:999',
    'background:rgba(18,21,27,0.92)', 'color:#fff',
    'border-radius:8px', 'padding:10px 14px',
    'font-size:12px', 'font-family:var(--font,system-ui,sans-serif)',
    'pointer-events:none', 'min-width:200px',
  ].join(';');

  function render() {
    card.innerHTML =
      `<div style="font-weight:600;margin-bottom:4px;">Step ${step + 1} / ${STEPS.length}</div>` +
      `<div style="color:rgba(255,255,255,0.75);">${STEPS[step].title}</div>` +
      `<div style="color:rgba(255,255,255,0.4);margin-top:6px;font-size:11px;">N next P prev</div>`;
  }

  function go(delta) {
    step = Math.max(0, Math.min(STEPS.length - 1, step + delta));
    render();
    STEPS[step].setup();
  }

  document.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); go(1); }
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); go(-1); }
  });

  document.body.appendChild(card);
  render();
  STEPS[0].setup();
}
