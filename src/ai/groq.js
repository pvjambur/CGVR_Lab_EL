// Minimal Groq chat client (OpenAI-compatible endpoint), browser fetch only.
// The key comes from the in-app setting (localStorage) or VITE_GROQ_API_KEY in
// .env.local for local development. Never commit a key.
const URL = 'https://api.groq.com/openai/v1/chat/completions';
const KEY_STORE = 'planwalk:groq-key';

export const TEXT_MODEL = 'openai/gpt-oss-120b';
export const VISION_MODEL = 'qwen/qwen3.8-27b';

export function getKey() {
  try { const k = localStorage.getItem(KEY_STORE); if (k) return k; } catch { /* private mode */ }
  return import.meta.env?.GROQ_API_KEY || import.meta.env?.VITE_GROQ_API_KEY || '';
}
export function setKey(k) {
  try { if (k) localStorage.setItem(KEY_STORE, k.trim()); else localStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
}
export const hasKey = () => !!getKey();

// Strip ``` fences and stray text around a JSON object.
export function parseJsonLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(text.slice(a, b + 1));
  throw new Error('The model did not return JSON');
}

// Free Groq keys have a small tokens-per-minute budget, so on a rate limit we try the
// next model in the list, and as a last resort wait the time Groq asks for once.
const FALLBACK = { 'openai/gpt-oss-120b': ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'] };

async function post(model, messages, temperature, maxTokens, signal, key) {
  const body = { model, messages, temperature, max_completion_tokens: maxTokens, response_format: { type: 'json_object' } };
  if (model.startsWith('openai/gpt-oss')) body.reasoning_effort = 'low';
  return fetch(URL, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
}

export async function chatJSON({ model = TEXT_MODEL, messages, temperature = 0.2, signal, maxTokens = 1500 }) {
  const key = getKey();
  if (!key) throw new Error('Add a Groq API key in the assistant settings first');
  const models = [model, ...(FALLBACK[model] || [])];
  let res, waited = false;
  for (let i = 0; i < models.length; i++) {
    res = await post(models[i], messages, temperature, maxTokens, signal, key);
    if (res.status !== 429) break;
    if (i === models.length - 1 && !waited) {
      const txt = await res.clone().text();
      const sec = Math.min(20, parseFloat(/try again in ([\d.]+)s/.exec(txt)?.[1] || '8'));
      await new Promise(r => setTimeout(r, sec * 1000));
      waited = true; i = -1; // one more round after the wait
    }
  }
  if (!res.ok) {
    let msg = res.status + ' ' + res.statusText;
    try { msg = (await res.json()).error?.message || msg; } catch { /* keep status */ }
    if (res.status === 401) msg = 'The Groq API key was rejected. Check it in the assistant settings.';
    if (res.status === 429) msg = 'Groq rate limit reached. Wait a minute and try again.';
    throw new Error(msg);
  }
  const data = await res.json();
  return parseJsonLoose(data.choices?.[0]?.message?.content || '');
}
