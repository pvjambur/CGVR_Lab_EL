// PlanWalk smoke test runner. Drives the real app in your installed Google Chrome through Playwright.
// Usage:
//   node tests/smoke/run-smoke.mjs --phase 1            dev server started for you on :5174
//   node tests/smoke/run-smoke.mjs --phase 3 --build    builds, then tests the production preview
//   node tests/smoke/run-smoke.mjs --phase 3 --url https://planwalk-xxxx.vercel.app
//   add --headed to watch it, --only <check-name> to run one check
// Runs every check of phases 0..N (earlier phases act as regression tests).
// Writes screenshots and summary.json to smoke-results/phase-N/. Exit code 1 if any check fails.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { CHECKS } from './checks.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const phase = Number(opt('phase', 0));
const only = opt('only', null);
const outDir = path.resolve('smoke-results', 'phase-' + phase);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const IGNORE = [/favicon/i, /Failed to load resource: the server responded with a status of 404/i, /GPU stall due to ReadPixels/i, /Automatic fallback to software WebGL/i, /WebGL.*performance/i];

async function startServer() {
  if (opt('url', null)) return { base: String(opt('url')).replace(/\/$/, ''), close: async () => {} };
  const vite = await import('vite');
  if (opt('build', false)) {
    await vite.build({ logLevel: 'warn' });
    const server = await vite.preview({ preview: { port: 4174, strictPort: true }, logLevel: 'warn' });
    return { base: 'http://localhost:4174', close: () => new Promise((r) => server.httpServer.close(r)) };
  }
  const server = await vite.createServer({ server: { port: 5174, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  return { base: 'http://localhost:5174', close: () => server.close() };
}

async function launch() {
  const headless = !opt('headed', false);
  const flags = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try { return await chromium.launch({ channel: 'chrome', headless, args: flags }); }
  catch (e) {
    if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH, headless, args: flags });
    throw new Error('Could not start Google Chrome. Install Chrome stable, or set CHROME_PATH to its executable.\n' + e.message);
  }
}

// Helpers handed to every check.
function makeCtx(page, base, name) {
  return {
    base, page, isProd: Boolean(opt('build', false) || opt('url', null)),
    open: async (p) => { await page.goto(base + p, { waitUntil: 'load' }); },
    ready: async (timeout = 30000) => { await page.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout }); },
    app: (fn, ...a) => page.evaluate(fn, ...a),
    shot: async (label) => { const file = path.join(outDir, `${name}${label ? '-' + label : ''}.png`); const buf = await page.screenshot({ path: file }); return { file, buf }; },
    nonBlank: (buf) => { // luminance standard deviation of a screenshot: a blank or single-colour canvas scores near 0
      const png = PNG.sync.read(buf); let n = 0, s = 0, s2 = 0;
      for (let i = 0; i < png.data.length; i += 4 * 97) { const l = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]; n++; s += l; s2 += l * l; }
      return Math.sqrt(s2 / n - (s / n) ** 2);
    },
    expect: (cond, msg) => { if (!cond) throw new Error(msg); },
  };
}

const server = await startServer();
const browser = await launch();
const results = [];
const list = CHECKS.filter((c) => c.phase <= phase && (!only || c.name === only));
console.log(`PlanWalk smoke: phase ${phase}, ${list.length} checks, ${server.base}\n`);
for (const check of list) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (m) => {
    const where = (m.location() && m.location().url) || '';
    if ((m.type() === 'error' || m.type() === 'warning') && !IGNORE.some((r) => r.test(m.text()) || r.test(where))) errors.push(`${m.type()}: ${m.text().slice(0, 200)}`);
  });
  // Failed requests (a missing model or texture) are errors too; the favicon is not.
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/i.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url().replace(server.base, '')}`); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 200)));
  const t0 = Date.now();
  let ok = true, detail = '';
  try {
    detail = (await check.run(makeCtx(page, server.base, check.name))) || '';
    if (!check.allowConsole && errors.length) { ok = false; detail = 'console: ' + errors.slice(0, 3).join(' | '); }
  } catch (e) {
    ok = false; detail = e.message.split('\n')[0];
    try { await page.screenshot({ path: path.join(outDir, check.name + '-FAILED.png') }); } catch {}
  }
  const ms = Date.now() - t0;
  results.push({ phase: check.phase, name: check.name, ok, ms, detail, consoleErrors: errors });
  console.log(`${ok ? 'PASS' : 'FAIL'}  p${check.phase}  ${check.name.padEnd(28)} ${String(ms).padStart(6)} ms  ${detail}`);
  await page.close();
}
await browser.close();
await server.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ phase, when: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed. Screenshots and summary.json in ${outDir}`);
console.log(failed.length ? `SMOKE: RED (${failed.map((f) => f.name).join(', ')})` : 'SMOKE: GREEN');
process.exit(failed.length ? 1 : 0);
