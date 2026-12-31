// Street and garden sound made with Web Audio, no recordings. The traffic level follows
// the room estimate, and closed windows also take away the high frequencies.
let ctx = null, gain, low, birds, timer = 0, on = false;

function noiseBuffer(ac) {
  const b = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate), d = b.getChannelData(0); let v = 0;
  for (let i = 0; i < d.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.2; }
  const n = 4000; for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] * t + d[d.length - n + i] * (1 - t); } // hide the loop point
  return b;
}
function build() {
  ctx = new AudioContext(); const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true;
  low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 900; gain = ctx.createGain(); gain.gain.value = 0;
  // Slow swells, like cars coming and going.
  const swell = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(); swell.gain.value = 0.75; lfo.frequency.value = 0.13; depth.gain.value = 0.25; lfo.connect(depth).connect(swell.gain); lfo.start();
  src.connect(low).connect(swell).connect(gain).connect(ctx.destination); src.start();
  birds = ctx.createGain(); birds.gain.value = 0; birds.connect(ctx.destination);
}
function chirp() {
  const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), f = 2600 + Math.random() * 1800;
  for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.13; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.35, s + 0.05); o.frequency.exponentialRampToValueAtTime(f * 0.9, s + 0.1); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.06, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.11); o.connect(g).connect(birds); o.start(s); o.stop(s + 0.12); }
}
export const isSoundOn = () => on;
export function setSound(want) { on = want; if (on && !ctx) build(); if (ctx) { if (on) ctx.resume(); else ctx.suspend(); } return on; }
// level in dB(A) at the listener; muffled 0 (outside, open window) .. 1 (closed double glazing).
export function setLevel(level, muffled, birdsHeard, dt) {
  if (!on || !ctx) return; const t = ctx.currentTime;
  gain.gain.setTargetAtTime(Math.min(0.9, 0.5 * Math.pow(10, (level - 68) / 26)), t, 0.25); low.frequency.setTargetAtTime(1800 * Math.pow(0.17, muffled), t, 0.25); birds.gain.setTargetAtTime(birdsHeard * (1 - 0.75 * muffled), t, 0.3);
  if ((timer -= dt) < 0) { timer = 1.2 + Math.random() * 3.5; if (birdsHeard > 0.05) chirp(); }
}
