// PlanWalk preflight: run from the project root BEFORE starting Claude Code.
//   node docs/phase-0-setup/manifests/preflight.mjs
// No dependencies. Works on Windows, macOS and Linux. Exit code 1 if anything required is missing.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rows = [];
const add = (level, name, detail, fix = '') => rows.push({ level, name, detail, fix });
const run = (cmd, args = [], timeout = 20000) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout, shell: process.platform === 'win32' });
  return { ok: r.status === 0, out: ((r.stdout || '') + (r.stderr || '')).trim() };
};
const ver = (s) => (s.match(/(\d+)\.(\d+)\.(\d+)/) || []).slice(1).map(Number);

// 1. Node
const [maj, min] = ver(process.version);
if (maj > 22 || (maj === 22 && min >= 12)) add('PASS', 'Node.js', process.version);
else if (maj === 20 && min >= 19) add('WARN', 'Node.js', process.version, 'Works, but install Node 22 LTS to match the docs.');
else add('FAIL', 'Node.js', process.version, 'Install Node 22 LTS from https://nodejs.org (Vite 8 needs 20.19+ or 22.12+).');

// 2. npm
const npm = run('npm', ['-v']);
npm.ok ? add('PASS', 'npm', npm.out) : add('FAIL', 'npm', 'not found', 'npm ships with Node; reinstall Node 22 LTS.');

// 3. git and identity (you commit, Claude Code does not)
const git = run('git', ['--version']);
if (!git.ok) add('FAIL', 'git', 'not found', 'Install Git from https://git-scm.com');
else {
  add('PASS', 'git', git.out);
  const n = run('git', ['config', 'user.name']), e = run('git', ['config', 'user.email']);
  n.out && e.out ? add('PASS', 'git identity', `${n.out} <${e.out}>`) : add('FAIL', 'git identity', 'user.name or user.email not set', 'git config --global user.name "Your Name" && git config --global user.email "you@example.com"');
  const inRepo = run('git', ['rev-parse', '--is-inside-work-tree']);
  inRepo.ok ? add('PASS', 'git repo', 'project folder is a git repository') : add('FAIL', 'git repo', 'not a git repository', 'git init (in the project root)');
  const remote = run('git', ['remote', 'get-url', 'origin']);
  remote.ok ? add('PASS', 'GitHub remote', remote.out) : add('WARN', 'GitHub remote', 'no origin remote yet', 'Create the GitHub repo and add it (SETUP_GUIDE step 3). Needed before Phase 3.');
}

// 4. Google Chrome (used by the Chrome DevTools MCP and the smoke tests)
const chromePaths = {
  win32: [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']].filter(Boolean).map((p) => path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', path.join(os.homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome')],
  linux: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
}[process.platform] || [];
const chrome = process.env.CHROME_PATH || chromePaths.find((p) => fs.existsSync(p));
chrome ? add('PASS', 'Google Chrome', chrome) : add('FAIL', 'Google Chrome', 'not found', 'Install Chrome stable from https://www.google.com/chrome (or set CHROME_PATH).');

// 5. Claude Code and MCP servers
const claude = run('claude', ['--version']);
if (!claude.ok) add('FAIL', 'Claude Code', 'claude command not found', 'Install Claude Code (SETUP_GUIDE step 1).');
else {
  add('PASS', 'Claude Code', claude.out.split('\n')[0]);
  const mcp = run('claude', ['mcp', 'list'], 60000);
  const has = (n) => new RegExp(n, 'i').test(mcp.out);
  has('chrome-devtools') ? add('PASS', 'MCP chrome-devtools', 'configured') : add('FAIL', 'MCP chrome-devtools', 'not configured', 'claude mcp add chrome-devtools --scope user npx chrome-devtools-mcp@latest');
  has('context7') ? add('PASS', 'MCP context7', 'configured') : add('WARN', 'MCP context7', 'not configured', 'claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp');
}

// 6. Network
async function reach(name, url, required) {
  try {
    const r = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(10000) });
    r.status < 500 ? add('PASS', 'network ' + name, `HTTP ${r.status}`) : add(required ? 'FAIL' : 'WARN', 'network ' + name, `HTTP ${r.status}`);
  } catch (e) {
    add(required ? 'FAIL' : 'WARN', 'network ' + name, e.cause?.code || e.message, required ? 'Check your internet or proxy settings.' : 'Asset fetch will fall back to the bundled models.');
  }
}
await reach('npm registry', 'https://registry.npmjs.org/three', true);
await reach('github.com', 'https://github.com', true);
await reach('kenney.nl (furniture models)', 'https://kenney.nl/assets/furniture-kit', false);

// 7. Project files in place
const need = [['docs/README.md', 'Copy the docs folder into the project root.'], ['CLAUDE.md', 'cp docs/phase-0-setup/manifests/CLAUDE.md ./CLAUDE.md'], ['.claude/settings.json', 'cp docs/phase-0-setup/manifests/claude-settings.json .claude/settings.json'], ['.claude/commands/verify.md', 'cp docs/phase-0-setup/manifests/commands/*.md .claude/commands/'], ['.claude/commands/smoke.md', 'cp docs/phase-0-setup/manifests/commands/*.md .claude/commands/']];
for (const [f, fix] of need) fs.existsSync(f) ? add('PASS', 'file ' + f, 'present') : add('FAIL', 'file ' + f, 'missing', fix);

// Report
const w = Math.max(...rows.map((r) => r.name.length));
for (const r of rows) {
  console.log(`${r.level.padEnd(4)}  ${r.name.padEnd(w)}  ${r.detail}`);
  if (r.level !== 'PASS' && r.fix) console.log(`${' '.repeat(6 + w)}  fix: ${r.fix}`);
}
const fails = rows.filter((r) => r.level === 'FAIL').length, warns = rows.filter((r) => r.level === 'WARN').length;
console.log(`\n${fails ? 'PREFLIGHT: RED' : 'PREFLIGHT: GREEN'} (${fails} fail, ${warns} warn)`);
process.exit(fails ? 1 : 0);
