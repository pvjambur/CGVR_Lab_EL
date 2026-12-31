import './landing.css';
import { pageHtml } from './content.js';
import { createStage } from './stage.js';
import { createTimeline } from './timeline.js';
import { mountExtras } from './extras.js';
import { getStats, startLoop } from '../three/renderer.js';
import { loadSaved, saveNow } from '../share/persist.js';

const sample = await (await fetch('/samples/2bhk.json')).json();
const root = document.createElement('div'); root.className = 'lp dark'; root.innerHTML = pageHtml(sample); document.body.appendChild(root); document.documentElement.classList.add('lp-html');
document.title = 'PlanWalk: draw the plan, walk the house';
const $ = s => root.querySelector(s), chapters = [...root.querySelectorAll('.ch')], canvas = $('#lp-canvas'), after = $('.lp-after');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion === 'reduce';
const small = () => innerWidth < 900;

const app = (window.__app = { ready: false, stats: getStats, layout: () => loadSaved() || sample, load: async () => { saveNow(sample); } });
const stage = await createStage(canvas, sample, { small: small() });
const timeline = createTimeline(stage), extras = mountExtras(root, stage, timeline, sample);

const view = { w: 1, h: 1, shift: 0, lift: 0, zoom: 1, fov: 34, portrait: false };
function resize() {
  const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight, s = small(); stage.renderer.setSize(w, h, false); stage.camera.aspect = w / h;
  Object.assign(view, { w, h, shift: s ? 0 : 0.18, lift: s ? 0.19 : 0, portrait: w < h, zoom: Math.max(1, (s ? 1.12 : 1.55) / (w / h)) });
}
new ResizeObserver(resize).observe(canvas.parentElement); resize();

// Scroll position as chapter + fraction; a chapter begins when its text reaches mid screen.
function scrollT() {
  const y = scrollY, mid = innerHeight * 0.55; let t = 0;
  for (const [i, c] of chapters.entries()) { const top = c.offsetTop - (i ? mid : 0), next = chapters[i + 1] ? chapters[i + 1].offsetTop - mid : c.offsetTop + c.offsetHeight - innerHeight * 0.6; if (y >= top) t = i + Math.min(1, (y - top) / (next - top)); }
  return Math.min(t, chapters.length - 0.001);
}
let shown = scrollT(), clock = 0;
app.at = t => { shown = t; }; app.t = () => shown; app.stage = stage;
startLoop(dt => {
  if (after.getBoundingClientRect().top < 0 || document.hidden) return; // the stage is fully covered
  const goal = scrollT(); shown = still || Math.abs(goal - shown) > 1.6 ? goal : shown + (goal - shown) * (1 - Math.exp(-dt * 6)); clock += still ? 0 : dt;
  timeline.apply(shown, clock, view, still); extras.update(shown, view); if (!still) stage.tick(dt);
  stage.renderer.render(stage.scene, stage.camera);
  if (!app.ready) { app.ready = true; root.classList.add('is-ready'); }
});
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
