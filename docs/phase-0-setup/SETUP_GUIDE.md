# Phase 0 setup guide (for you, not for Claude Code)

About 45 minutes. Do every step in order. Commands are given for bash (macOS, Linux, Git Bash) and PowerShell (Windows) where they differ.

Ground rule for the whole project: Claude Code writes code and runs tests. You commit, push and deploy. Claude Code is blocked from git writes and deploy commands by `.claude/settings.json`, and every prompt ends with a HANDOVER block that gives you the commit command to run.

## 1. Install the base tools

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 LTS | `node -v` |
| Git | any recent | `git --version` |
| Google Chrome | current stable | used by the Chrome DevTools MCP and the smoke tests |
| GitHub account | | for your repository |
| Claude Code | latest | `claude --version` |

Claude Code, native installer:
```bash
curl -fsSL https://claude.ai/install.sh | bash
```
```powershell
irm https://claude.ai/install.ps1 | iex
```
Fallback: `npm install -g @anthropic-ai/claude-code`.

Set your git identity once (your name appears on every commit):
```bash
git config --global user.name "Pranav Jambur"
git config --global user.email "you@example.com"
```

## 2. Create the project and drop in the docs
```bash
mkdir planwalk && cd planwalk
git init -b main
# copy this whole docs/ folder into planwalk/docs/
```

## 3. Create the GitHub repository (you only)
On github.com: New repository, name `planwalk`, private or public, no README. Then:
```bash
git remote add origin https://github.com/<your-username>/planwalk.git
```
(With the GitHub CLI instead: `gh repo create planwalk --private --source . --remote origin`.)

## 4. Copy the rules files into place (before starting Claude Code)
```bash
cp docs/phase-0-setup/manifests/CLAUDE.md ./CLAUDE.md
mkdir -p .claude/commands
cp docs/phase-0-setup/manifests/claude-settings.json .claude/settings.json
cp docs/phase-0-setup/manifests/commands/*.md .claude/commands/
```
```powershell
Copy-Item docs/phase-0-setup/manifests/CLAUDE.md ./CLAUDE.md
New-Item -ItemType Directory -Force .claude/commands | Out-Null
Copy-Item docs/phase-0-setup/manifests/claude-settings.json .claude/settings.json
Copy-Item docs/phase-0-setup/manifests/commands/*.md .claude/commands/
```
This gives Claude Code its project context (`CLAUDE.md`), its permissions, and three commands: `/verify`, `/shot <view> [time]`, `/smoke <phase>`.

## 5. Install the MCP servers and plugin
In a normal terminal:
```bash
# REQUIRED: lets Claude Code open Chrome, screenshot, read console errors, run JS in the page
claude mcp add chrome-devtools --scope user npx chrome-devtools-mcp@latest

# RECOMMENDED: up-to-date docs for the pinned library versions
claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp
```
Inside Claude Code (run `claude` in the project folder):
```text
/plugin install frontend-design@claude-plugins-official
/reload-plugins
/mcp        -> chrome-devtools and context7 connected
/plugin     -> frontend-design enabled
```
If you prefer the Chrome DevTools plugin with skills: `/plugin marketplace add ChromeDevTools/chrome-devtools-mcp` then `/plugin install chrome-devtools-mcp@chrome-devtools-plugins`. Use the MCP command or the plugin, not both.

## 6. Run the preflight
```bash
node docs/phase-0-setup/manifests/preflight.mjs
```
It checks Node, npm, git and your identity, the repo and remote, Chrome, Claude Code, both MCP servers, network access (npm, GitHub, kenney.nl for the furniture models) and that the rules files are in place. Every failure prints the exact fix. Continue only on `PREFLIGHT: GREEN` (warnings are fine; a kenney.nl warning just means the bundled models will be used).

## 7. First commit and push (you)
```bash
git add -A
git commit -m "docs and Claude Code rules"
git push -u origin main
```

## 8. Connect Vercel to the repo (you, 3 minutes, can wait until Phase 3)
1. vercel.com, sign in with GitHub, Add New, Project, import `planwalk`.
2. Framework: Vite (auto). Build `npm run build`, output `dist`. Deploy.
3. From now on every `git push` to `main` deploys automatically. Note the production URL (for example `https://planwalk-xxxx.vercel.app`).
Claude Code never deploys; your push does.

## 9. Models
Each prompt starts with a `Model:` line. Switch before pasting:
```text
/model opus      -> Opus 5.5: geometry, collisions, interactions, AR export, debugging from screenshots
/model sonnet    -> Sonnet 5.5: scaffolding, UI wiring, config, persistence, checks
```
For prompts marked `Plan first: yes`, press Shift+Tab until plan mode is on, paste, read the plan, accept.

## 10. Devices for Phase 3
- Android phone: install or update "Google Play Services for AR" from the Play Store. If it says unsupported, borrow another phone.
- iPhone (optional): Safari AR Quick Look works out of the box.
- Keep your phone hotspot ready for demo day.

## 11. The loop for every prompt
1. `/clear`, switch model, paste the prompt from the phase's `prompt_library.md`.
2. Watch the Chrome window Claude Code opens. If something looks wrong, say exactly what you see.
3. When it prints HANDOVER with all checks passing, run the suggested `git add -A && git commit -m "..."` yourself, then `git push`.
4. If a prompt went badly: `git diff` to see the changes, `git restore .` to discard them (your call, not Claude's), and rerun the prompt.
5. At the end of each phase run that phase's `SMOKE_TEST.md` (automated plus a few manual checks) before moving on.
