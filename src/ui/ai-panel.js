// Floating assistant: type an instruction, or scan a photo of a drawing.
// Every change it makes is one undo step (Ctrl Z).
import { getLayout, setLayout, undo } from '../core/store.js';
import { askAssistant } from '../ai/assistant.js';
import { scanDrawing, loadImageFile } from '../ai/scan.js';
import { getKey, setKey, hasKey } from '../ai/groq.js';
import { showToast } from './shell.js';
import { parseCommand } from '../ai/commands.js';
import { runActions } from '../ai/actions.js';
import { createVoice, voiceSupported } from './voice.js';
import { Mic14 } from './icons.js';

let _voice = null;
const _waiting = []; // spoken requests can arrive faster than they are carried out
let _el = null, _log = null, _input = null, _busy = false, _abort = null;
const _history = [];

const EXAMPLES = [
  'Paint all walls sage green',
  'Make the kitchen 1 m wider to the east',
  'Add a window on the south wall of Bedroom 2',
  'Make the outside walls brick',
  'Walk through the whole house',
  'Go to the kitchen and open the fridge',
  'How noisy is the master bedroom',
  'Build a 3 bedroom house with 2 baths',
];

function msg(role, text, { undoable = false } = {}) {
  const row = document.createElement('div');
  row.className = role === 'user' ? 'self-end max-w-[85%] rounded-lg bg-primary px-3 py-2 text-primary-foreground' : 'max-w-[92%] rounded-lg border border-border bg-background px-3 py-2';
  row.textContent = text;
  if (undoable) {
    const b = document.createElement('button');
    b.className = 'btn ml-2'; b.dataset.size = 'xs'; b.dataset.variant = 'outline';
    b.textContent = 'Undo';
    b.addEventListener('click', () => { undo(); b.disabled = true; b.textContent = 'Undone'; });
    row.appendChild(b);
  }
  _log.appendChild(row);
  _log.scrollTop = _log.scrollHeight;
  return row;
}

function setBusy(on, label = 'Working') {
  _busy = on;
  _el.querySelector('[data-ai-send]').disabled = on;
  _el.querySelector('[data-ai-scan]').disabled = on;
  _el.querySelector('[data-ai-stop]').hidden = !on;
  _el.querySelector('[data-ai-status]').textContent = on ? label + '...' : '';
}

async function send(ctx, text) {
  if (!text.trim()) return;
  const quick = parseCommand(text, getLayout());
  // Spoken orders such as "stop" must work even while a longer request is running.
  if (_busy) { if (quick?.actions.length && !quick.ops.length) await runActions(quick.actions, ctx.app); else _waiting.push(text); return; }
  if (!quick && !hasKey()) { toggleSettings(true); msg('assistant', 'Add a Groq API key below to use the assistant.'); return; }
  msg('user', text);
  _el.querySelector('[data-ai-examples]').hidden = true; // leaves the room to the conversation
  _input.value = '';
  setBusy(true, 'Thinking');
  _abort = new AbortController();
  try {
    const { reply, ops, actions = [], result } = await askAssistant(text, { layout: getLayout(), catalog: ctx.catalog, sizeOf: ctx.sizeOf, history: _history, signal: _abort.signal });
    _history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
    let extra = '';
    if (result.ok && actions.length) extra = await runActions(actions, ctx.app);
    if (!result.ok) msg('assistant', (reply ? reply + ' ' : '') + 'Not applied: ' + result.errors[0]);
    else if (result.layout) {
      // A whole new house is framed like a loaded file; small edits keep the camera.
      setLayout(result.layout, { record: true, reason: ops.some(o => o.op === 'newLayout') ? 'plan:load' : 'ai' });
      msg('assistant', [reply || 'Done.', extra].filter(Boolean).join(' '), { undoable: true });
    } else msg('assistant', [reply, extra].filter(Boolean).join(' ') || 'Nothing to change.');
    _voice?.say(result.ok ? [reply, extra].filter(Boolean).join(' ') : 'That could not be done.');
  } catch (e) {
    msg('assistant', e.name === 'AbortError' ? 'Stopped.' : 'Error: ' + e.message);
  } finally { setBusy(false); _abort = null; }
    if (_waiting.length) send(ctx, _waiting.shift());
}

async function scan(ctx, file) {
  if (_busy || !file) return;
  if (!hasKey()) { toggleSettings(true); msg('assistant', 'Add a Groq API key below to scan drawings.'); return; }
  msg('user', 'Scan drawing: ' + file.name);
  setBusy(true, 'Reading the drawing');
  _abort = new AbortController();
  try {
    const img = await loadImageFile(file);
    const furnish = _el.querySelector('[data-ai-furnish]').checked;
    const { layout, rooms } = await scanDrawing(img, { catalog: ctx.catalog, sizeOf: ctx.sizeOf, furnish, signal: _abort.signal });
    setLayout(layout, { record: true, reason: 'plan:load' });
    msg('assistant', `Built ${rooms} rooms, ${layout.walls.length} walls and ${layout.openings.length} doors and windows from the drawing. Check it in the Plan tab, where the photo sits underneath. Ask me to fix any room, for example "make the kitchen 3 m wide".`, { undoable: true });
  } catch (e) {
    msg('assistant', e.name === 'AbortError' ? 'Stopped.' : 'Could not scan: ' + e.message);
  } finally { setBusy(false); _abort = null; }
}

function toggleSettings(force) {
  const box = _el.querySelector('[data-ai-settings]');
  box.hidden = force !== undefined ? !force : !box.hidden;
  if (!box.hidden) _el.querySelector('[data-ai-key]').value = getKey() ? '••••••••' + getKey().slice(-4) : '';
}

export function toggleAssistant(force) {
  if (!_el) return;
  const show = force !== undefined ? force : _el.hidden;
  _el.hidden = !show;
  if (show) setTimeout(() => _input.focus(), 0);
}

export function mountAssistant(ctx) {
  const host = document.getElementById('viewport-wrap');
  const pill = document.getElementById('ai-pill');
  _el = document.createElement('div');
  _el.id = 'ai-panel';
  _el.hidden = true;
  _el.className = 'card absolute bottom-14 right-3 z-40 flex max-h-[calc(100%-4.5rem)] w-[380px] max-w-[calc(100%-1.5rem)] flex-col gap-0 p-0 shadow-lg';
  _el.innerHTML = `
    <header class="flex items-center gap-2 border-b border-border px-3 py-2">
      <h2 class="font-medium">Assistant</h2>
      <span data-ai-status class="text-[11px] text-muted-foreground"></span>
      <div class="ml-auto flex gap-1">
        <button class="btn" data-size="xs" data-variant="ghost" data-ai-gear aria-label="Assistant settings">Settings</button>
        <button class="btn" data-size="xs" data-variant="ghost" data-ai-close aria-label="Close assistant">Close</button>
      </div>
    </header>
    <div data-ai-settings hidden class="flex flex-col gap-2 border-b border-border px-3 py-2">
      <label class="label text-[11px]" for="ai-key">Groq API key (stored in this browser only)</label>
      <div class="flex gap-2"><input id="ai-key" data-ai-key class="input flex-1" type="password" autocomplete="off" placeholder="gsk_...">
      <button class="btn" data-size="sm" data-variant="outline" data-ai-savekey>Save</button></div>
    </div>
    <div data-ai-log class="flex min-h-[84px] flex-1 flex-col gap-2 overflow-y-auto px-3 py-3 text-[12.5px]"></div>
    <div class="flex max-h-[30vh] flex-wrap gap-1 overflow-y-auto px-3 pb-2 [&[hidden]]:hidden" data-ai-examples></div>
    <div class="flex flex-col gap-2 border-t border-border px-3 py-2">
      <textarea data-ai-input class="textarea min-h-[56px] text-[13px]" placeholder="Tell me what to change, for example: move the bedroom window 50 cm to the left"></textarea>
      <div class="flex items-center gap-2">
        <label class="btn" data-size="sm" data-variant="outline" data-ai-scan tabindex="0">Scan drawing
          <input type="file" accept="image/*" capture="environment" class="hidden" data-ai-file></label>
        <label class="flex items-center gap-1 text-[11px] text-muted-foreground"><input type="checkbox" class="input" data-ai-furnish checked> Furnish</label>
        <button class="btn" data-size="sm" data-variant="outline" data-ai-voice aria-pressed="false">${Mic14} <span>Talk</span></button>
        <button class="btn ml-auto" data-size="sm" data-variant="ghost" data-ai-stop hidden>Stop</button>
        <button class="btn" data-size="sm" data-variant="primary" data-ai-send>Send</button>
      </div>
    </div>`;
  host.appendChild(_el);
  _log = _el.querySelector('[data-ai-log]');
  _input = _el.querySelector('[data-ai-input]');
  msg('assistant', 'Describe a change in plain words, or scan a photo of a floor plan drawing to build a new house from it.');

  const ex = _el.querySelector('[data-ai-examples]');
  for (const t of EXAMPLES) {
    const b = document.createElement('button');
    b.className = 'btn'; b.dataset.size = 'xs'; b.dataset.variant = 'outline'; b.textContent = t;
    b.addEventListener('click', () => { _input.value = t; _input.focus(); });
    ex.appendChild(b);
  }
  _el.querySelector('[data-ai-send]').addEventListener('click', () => send(ctx, _input.value));
  _el.querySelector('[data-ai-stop]').addEventListener('click', () => _abort?.abort());
  _el.querySelector('[data-ai-close]').addEventListener('click', () => toggleAssistant(false));
  _el.querySelector('[data-ai-gear]').addEventListener('click', () => toggleSettings());
  _el.querySelector('[data-ai-savekey]').addEventListener('click', () => {
    const v = _el.querySelector('[data-ai-key]').value;
    if (v.startsWith('••')) { toggleSettings(false); return; }
    setKey(v); toggleSettings(false); showToast(v ? 'API key saved in this browser' : 'API key removed');
  });
  _el.querySelector('[data-ai-file]').addEventListener('change', e => { scan(ctx, e.target.files[0]); e.target.value = ''; });
  _input.addEventListener('keydown', e => {
    e.stopPropagation(); // typing must not trigger Design or Plan shortcuts
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ctx, _input.value); }
    if (e.key === 'Escape') toggleAssistant(false);
  });
  const vb = _el.querySelector('[data-ai-voice]'), status = _el.querySelector('[data-ai-status]');
  if (voiceSupported()) vb.title = 'Speak instead of typing. Your browser turns speech into text with its own online service.';
  _voice = createVoice({
    onText: t => { status.textContent = 'Listening'; send(ctx, t); },
    onInterim: t => { if (!_busy) status.textContent = t ? t.slice(-46) : 'Listening'; },
    onState: (s, note) => {
      const on = s === 'on'; vb.setAttribute('aria-pressed', on); vb.dataset.variant = on ? 'primary' : 'outline'; vb.querySelector('span').textContent = on ? 'Listening' : 'Talk';
      if (!on) status.textContent = ''; if (note) msg('assistant', note);
    },
  });
  vb.addEventListener('click', () => _voice.toggle());
  pill?.addEventListener('click', () => toggleAssistant());
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); toggleAssistant(); }
  });
  return { say: (t, speak) => { if (speak) { if (!_el.hidden) msg('assistant', t); _voice.say(t); } }, voice: _voice, send: (t) => send(ctx, t), scanFile: (f) => scan(ctx, f), toggle: toggleAssistant };
}
