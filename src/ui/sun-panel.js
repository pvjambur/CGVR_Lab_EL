let _slider = null;
let _readout = null;

function minutesToHHMM(mins) {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function azimuthToCompass(az) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
}

// Called by main.js to sync the slider position and readout after any sun change.
export function syncSunPanel(hhmm, sunResult) {
  if (_slider) {
    const [h, m] = hhmm.split(':').map(Number);
    _slider.value = h * 60 + m;
  }
  if (_readout) {
    if (!sunResult || !sunResult.isDay) {
      _readout.textContent = 'Night';
    } else {
      _readout.textContent =
        `Sun ${sunResult.altitudeDeg.toFixed(0)}°, ${azimuthToCompass(sunResult.azimuthDeg)}`;
    }
  }
}

// Mount into container div; calls onTimeChange(hhmm) when slider moves.
export function mountSunPanel(container, { onTimeChange } = {}) {
  container.innerHTML = `
    <div class="inspector-section-title">Sun</div>
    <div class="sun-panel-readout"></div>
    <input type="range" class="sun-slider" min="360" max="1200" step="15" value="600" />
    <div class="sun-labels">
      <span>06:00</span>
      <span>13:00</span>
      <span>20:00</span>
    </div>
  `;

  _slider = container.querySelector('.sun-slider');
  _readout = container.querySelector('.sun-panel-readout');

  _slider.addEventListener('input', () => {
    const hhmm = minutesToHHMM(parseInt(_slider.value, 10));
    if (onTimeChange) onTimeChange(hhmm);
  });
}
