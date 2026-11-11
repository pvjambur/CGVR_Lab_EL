// Controls the floating #daylight-panel created by shell.js.
// mountSunPanel() attaches the slider event listener once;
// syncSunPanel() updates the readout and slider position.

let _slider = null;
let _readout = null;
let _onTimeChange = null;

function minutesToHHMM(mins) {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function azimuthToCompass(az) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
}

// Called by design-mode.enter(). Attaches the slider listener once.
export function mountSunPanel({ onTimeChange } = {}) {
  _onTimeChange = onTimeChange;
  if (_slider) return; // already mounted
  _slider = document.getElementById('sun-slider');
  _readout = document.getElementById('sun-readout');
  if (_slider) {
    _slider.addEventListener('input', () => {
      const hhmm = minutesToHHMM(parseInt(_slider.value, 10));
      _onTimeChange?.(hhmm);
    });
  }
}

// Called by main.js applySun() to keep the panel in sync.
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
        `${hhmm} · ${sunResult.altitudeDeg.toFixed(0)}° ${azimuthToCompass(sunResult.azimuthDeg)}`;
    }
  }
}
