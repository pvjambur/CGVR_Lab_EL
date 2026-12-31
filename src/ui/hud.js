// Walk-mode HUD overlaid on the viewport: crosshair, target prompt, room label, walk card, toasts.
// Created inside #viewport-wrap so it sits over the 3D canvas and is removed on exit.

let root = null;
let els = null;

export function mountHud({ onWalkClick, onAuto, onStop } = {}) {
  const wrap = document.getElementById('viewport-wrap');
  root = document.createElement('div');
  root.id = 'walk-hud';
  root.innerHTML = `
    <div class="hud-roomlabel"><span data-room></span><span data-noise class="hud-noise"></span></div>
    <div class="hud-auto" hidden><span data-auto-text></span><button class="btn" data-size="xs" data-variant="outline" data-auto-stop>End auto walk</button></div>
    <div class="hud-center">
      <div class="hud-crosshair"></div>
      <div class="hud-prompt" hidden>
        <div class="hud-prompt-key"></div>
        <div class="hud-prompt-sub"></div>
      </div>
    </div>
    <div class="hud-info" hidden></div>
    <div class="hud-card">
      <div class="card p-6 max-w-xs text-center shadow-xl">
        <header><h2>Walk through the house</h2></header>
        <section>
          <p class="text-muted-foreground leading-relaxed mb-4">Click to walk. WASD to move, mouse to look, E to interact, G to carry, I for info, Esc to stop.</p>
          <button class="btn w-full" data-variant="primary" data-size="sm">Click to walk</button>
          <button class="btn w-full mt-2" data-variant="outline" data-size="sm" data-auto>Walk through it for me</button>
        </section>
      </div>
    </div>
    <div class="hud-toasts"></div>
  `;
  wrap.appendChild(root);

  els = {
    room:      root.querySelector('[data-room]'),
    noise:     root.querySelector('[data-noise]'),
    auto:      root.querySelector('.hud-auto'),
    prompt:    root.querySelector('.hud-prompt'),
    promptKey: root.querySelector('.hud-prompt-key'),
    promptSub: root.querySelector('.hud-prompt-sub'),
    info:      root.querySelector('.hud-info'),
    card:      root.querySelector('.hud-card'),
    toasts:    root.querySelector('.hud-toasts'),
  };

  const click = () => onWalkClick?.();
  root.querySelector('.hud-card .btn').addEventListener('click', click);
  root.querySelector('[data-auto]').addEventListener('click', () => onAuto?.());
  root.querySelector('[data-auto-stop]').addEventListener('click', () => onStop?.());
  els.card.addEventListener('click', e => { if (e.target === els.card) click(); });
  return hudApi();
}

export function unmountHud() {
  root?.remove(); root = null; els = null;
}

function hudApi() {
  return { setPrompt, setRoom, showInfo, toast, showWalkCard };
}

export function setPrompt(text, sub) {
  if (!els) return;
  if (!text) { els.prompt.hidden = true; return; }
  els.prompt.hidden = false;
  els.promptKey.textContent = text;
  els.promptSub.textContent = sub || '';
}

export function setRoom(text) {
  if (els) els.room.textContent = text;
}

// Status line of the auto walker, or null to hide it.
export function setAutoBar(text) {
  if (!els) return;
  els.auto.hidden = text === null;
  if (text !== null) els.auto.querySelector('[data-auto-text]').textContent = text;
}

export function setNoise({ level, ok }) {
  if (!els) return;
  els.noise.textContent = `${level} dB(A)`;
  els.noise.dataset.ok = ok ? 'yes' : 'no';
}

export function showInfo(html) {
  if (!els) return;
  if (!html) { els.info.hidden = true; return; }
  els.info.hidden = false;
  els.info.innerHTML = html;
  clearTimeout(els._infoTimer);
  els._infoTimer = setTimeout(() => { if (els) els.info.hidden = true; }, 4000);
}

export function toast(text) {
  if (!els) return;
  const t = document.createElement('div');
  t.className = 'hud-toast';
  t.textContent = text;
  els.toasts.appendChild(t);
  setTimeout(() => { t.classList.add('fade'); setTimeout(() => t.remove(), 350); }, 2500);
}

export function showWalkCard(show) {
  if (els) els.card.hidden = !show;
}
