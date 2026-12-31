// Speech in and out through the browser's Web Speech API. In Chrome the recording is
// turned into text by Google's speech service, so it needs a connection and is off until asked for.
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const voiceSupported = () => !!SR;

export function createVoice({ onText, onInterim, onState }) {
  let rec = null, want = false, speaking = false;
  const state = (s, msg) => onState?.(s, msg);
  function listen() {
    if (!want || speaking) return;
    rec = new SR(); rec.lang = 'en-IN'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = e => { let live = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) { if (t) onText(t); } else live += t + ' '; } onInterim?.(live.trim()); };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { want = false; state('off', 'The microphone is blocked. Allow it in the address bar, then try again.'); }
      else if (e.error === 'audio-capture') { want = false; state('off', 'No microphone was found.'); }
      else if (e.error === 'network') { want = false; state('off', 'Speech recognition needs an internet connection.'); }
    };
    // Chrome ends a session after some silence; start again while voice is on.
    rec.onend = () => { rec = null; if (want && !speaking) setTimeout(listen, 250); };
    try { rec.start(); state('on'); } catch { /* already starting */ }
  }
  const api = {
    get on() { return want; },
    start() { if (!SR) { state('off', 'This browser has no speech recognition. Use Chrome or Edge, or type instead.'); return; } want = true; listen(); },
    stop() { want = false; rec?.abort(); rec = null; window.speechSynthesis?.cancel(); speaking = false; state('off'); },
    toggle() { if (want) api.stop(); else api.start(); },
    // Listening pauses while the reply is read out, so the app does not hear itself.
    say(text) {
      if (!want || !text || !window.speechSynthesis) return;
      speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-IN'; u.rate = 1.05; speaking = true; rec?.abort();
      const done = () => { if (!speaking) return; speaking = false; if (want) listen(); }; u.onend = done; u.onerror = done; setTimeout(done, 1500 + text.length * 90); speechSynthesis.speak(u);
    },
  };
  return api;
}
