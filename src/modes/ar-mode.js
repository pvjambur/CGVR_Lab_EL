// Laptop AR tab: QR, URL with Copy, localhost warning, GLB downloads, small preview.
import QRCode from 'qrcode';
import { exportLayoutGLB } from '../ar/export.js';
import { setRail, setInspector, showToast } from '../ui/shell.js';

const QR_SIZE = 420;
const URL_WARN_LEN = 2000;

let _panel = null, _previewUrl = null, _ctx = null;

// ── Entry point ──────────────────────────────────────────────────────────────
export async function enter(ctx) {
  _ctx = ctx;
  const { canvas } = ctx;
  canvas.style.display = 'none';

  setRail([]);
  setInspector(_buildInspector(ctx));

  _panel = document.createElement('div');
  _panel.id = 'ar-panel';
  _panel.style.cssText = 'position:absolute;inset:0;overflow-y:auto;background:var(--background,#f6f3ee);display:flex;flex-direction:column;gap:0;';

  const shareUrl = ctx.shareUrl();
  const urlLen   = shareUrl.length;
  const isLocalhost = ['localhost', '127.0.0.1'].includes(location.hostname);
  const tooLong  = urlLen > URL_WARN_LEN;

  // ── QR section ──────────────────────────────────────────────────────────────
  const qrSection = document.createElement('div');
  qrSection.style.cssText = 'display:flex;flex-wrap:wrap;gap:24px;padding:24px;align-items:flex-start;';

  // QR canvas container
  const qrWrap = document.createElement('div');
  qrWrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
  const qrCanvas = document.createElement('canvas');
  qrWrap.appendChild(qrCanvas);

  // URL + controls
  const urlWrap = document.createElement('div');
  urlWrap.style.cssText = 'flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px;max-width:480px;';

  const urlBox = document.createElement('div');
  urlBox.style.cssText = 'display:flex;gap:6px;align-items:flex-start;';
  const urlInput = document.createElement('input');
  urlInput.readOnly = true;
  urlInput.value = shareUrl;
  urlInput.className = 'input';
  urlInput.style.cssText = 'flex:1;font-size:11px;font-family:var(--mono,monospace);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
  urlInput.setAttribute('aria-label', 'Share URL');
  const copyBtn = document.createElement('button');
  copyBtn.className = 'btn';
  copyBtn.setAttribute('data-variant', 'outline');
  copyBtn.setAttribute('data-size', 'sm');
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(shareUrl).then(() => {
      copyBtn.textContent = 'Copied';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1800);
    }).catch(() => {
      urlInput.select(); document.execCommand('copy');
      copyBtn.textContent = 'Copied';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1800);
    });
  });
  urlBox.appendChild(urlInput);
  urlBox.appendChild(copyBtn);
  urlWrap.appendChild(urlBox);

  // Link length
  const lenEl = document.createElement('p');
  lenEl.style.cssText = 'font-size:12px;color:var(--muted-foreground,#5d6168);margin:0;';
  lenEl.textContent = `Link length: ${urlLen} characters${tooLong ? ' — exceeds 2000, QR may not scan reliably' : ''}`;
  if (tooLong) lenEl.style.color = 'var(--destructive,#b3261e)';
  urlWrap.appendChild(lenEl);

  // Too-long warning
  if (tooLong) {
    const warn = document.createElement('div');
    warn.style.cssText = 'padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;font-size:12px;color:#b91c1c;';
    warn.innerHTML = 'The URL is over 2000 characters. The QR code may be hard to scan on some phones.<br>Use <a href="?demo=1" target="_blank" style="color:var(--accent,#c25a34)">the demo model link</a> instead, or download the GLB and share it directly.';
    urlWrap.appendChild(warn);
  }

  // Localhost warning
  if (isLocalhost) {
    const locWarn = document.createElement('div');
    locWarn.style.cssText = 'padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;font-size:12px;color:#92400e;';
    locWarn.textContent = 'Your phone cannot open localhost. Push to deploy, or run npm run dev:https and open this tab via the laptop\'s LAN IP.';
    urlWrap.appendChild(locWarn);
  }

  qrSection.appendChild(qrWrap);
  qrSection.appendChild(urlWrap);
  _panel.appendChild(qrSection);

  // ── model-viewer preview ─────────────────────────────────────────────────────
  const previewSection = document.createElement('div');
  previewSection.style.cssText = 'flex:1;min-height:260px;padding:0 24px 24px;display:flex;flex-direction:column;gap:8px;';
  const previewLabel = document.createElement('p');
  previewLabel.style.cssText = 'font-size:12px;color:var(--muted-foreground,#5d6168);margin:0;';
  previewLabel.textContent = '3D preview — rotate with mouse, pinch to zoom.';
  previewSection.appendChild(previewLabel);

  const mvWrap = document.createElement('div');
  mvWrap.style.cssText = 'flex:1;min-height:240px;border-radius:8px;overflow:hidden;background:#e8ecf0;position:relative;';
  const loadingEl = document.createElement('div');
  loadingEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#5d6168;';
  loadingEl.textContent = 'Loading preview...';
  mvWrap.appendChild(loadingEl);
  previewSection.appendChild(mvWrap);
  _panel.appendChild(previewSection);

  // Mount panel
  const wrap = document.getElementById('viewport-wrap');
  wrap.appendChild(_panel);

  // ── Render QR ────────────────────────────────────────────────────────────────
  try {
    await QRCode.toCanvas(qrCanvas, shareUrl, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: QR_SIZE,
      color: { dark: '#23262b', light: '#ffffff' },
    });
  } catch (e) {
    qrCanvas.style.cssText = `width:${QR_SIZE}px;height:${QR_SIZE}px;background:#f0f0f0;display:flex;align-items:center;justify-content:center;`;
    qrCanvas.title = 'QR generation failed: ' + e.message;
  }

  // ── Lazy model-viewer + GLB export for preview ───────────────────────────────
  _loadPreview(mvWrap, loadingEl, ctx);
}

async function _loadPreview(mvWrap, loadingEl, ctx) {
  try {
    // Lazy-import model-viewer (heavy — only when AR tab is active)
    await import('@google/model-viewer');

    const blob = await exportLayoutGLB(ctx.getLayout(), {
      scale: 0.05,
      house: ctx.house,
      furniture: ctx.furniture,
    });
    if (_previewUrl) URL.revokeObjectURL(_previewUrl);
    _previewUrl = URL.createObjectURL(blob);

    const mv = document.createElement('model-viewer');
    mv.setAttribute('src', _previewUrl);
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('touch-action', 'none');
    mv.setAttribute('environment-image', 'neutral');
    mv.setAttribute('exposure', '1');
    mv.setAttribute('shadow-intensity', '0.6');
    mv.setAttribute('min-field-of-view', '1deg');
    mv.setAttribute('max-field-of-view', '90deg');
    mv.setAttribute('interaction-prompt', 'none');
    mv.setAttribute('alt', 'PlanWalk house model preview');
    mv.style.cssText = 'width:100%;height:100%;display:block;--poster-color:#e8ecf0;';
    // Doors and cupboards swing open once the preview loads, like on the phone.
    mv.addEventListener('load', () => { if (mv.availableAnimations?.includes('Open')) { mv.animationName = 'Open'; mv.play({ repetitions: 1 }); } });

    loadingEl.remove();
    mvWrap.appendChild(mv);
  } catch (e) {
    loadingEl.textContent = 'Preview unavailable: ' + e.message;
  }
}

// ── Inspector panel (download buttons) ───────────────────────────────────────
function _buildInspector(ctx) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:4px 0;';

  const title = document.createElement('div');
  title.style.cssText = 'font-size:13px;font-weight:600;padding-bottom:4px;border-bottom:1px solid var(--border);margin-bottom:2px;';
  title.textContent = 'AR & Export';
  wrap.appendChild(title);

  async function downloadGlb(scale) {
    const label = scale < 1 ? 'tabletop' : 'life-size';
    showToast(`Exporting GLB (${label})…`);
    try {
      const blob = await exportLayoutGLB(ctx.getLayout(), { scale, house: ctx.house, furniture: ctx.furniture });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (ctx.getLayout().name || 'layout') + `-${label}.glb`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast('Export failed: ' + e.message);
    }
  }

  const btnT = document.createElement('button');
  btnT.className = 'btn w-full justify-start';
  btnT.setAttribute('data-variant', 'outline');
  btnT.setAttribute('data-size', 'sm');
  btnT.textContent = 'Download GLB (tabletop 1:20)';
  btnT.addEventListener('click', () => downloadGlb(0.05));
  wrap.appendChild(btnT);

  const btnL = document.createElement('button');
  btnL.className = 'btn w-full justify-start';
  btnL.setAttribute('data-variant', 'outline');
  btnL.setAttribute('data-size', 'sm');
  btnL.textContent = 'Download GLB (life size)';
  btnL.addEventListener('click', () => downloadGlb(1));
  wrap.appendChild(btnL);

  const hint = document.createElement('p');
  hint.style.cssText = 'font-size:11px;color:var(--muted-foreground,#5d6168);margin:4px 0 0;line-height:1.5;';
  hint.textContent = 'GLB files can be opened in AR Quick Look (iOS) or Scene Viewer (Android) directly from Files.';
  wrap.appendChild(hint);

  return wrap;
}

// ── Exit ─────────────────────────────────────────────────────────────────────
export function exit() {
  if (_panel) { _panel.remove(); _panel = null; }
  if (_previewUrl) { URL.revokeObjectURL(_previewUrl); _previewUrl = null; }
  if (_ctx?.canvas) _ctx.canvas.style.display = '';
  setRail([]);
  setInspector(null);
  _ctx = null;
}
