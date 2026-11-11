// Optional minimap: 180×180 canvas bottom-right of #viewport-wrap.
// Renders plan walls at a fixed scale, player dot and 60° view cone. M key toggles.
const SIZE = 180, PAD = 10;

let _canvas = null, _ctx2d = null, _visible = false;
let _walls = [];
let _x0 = 0, _x1 = 10, _y0 = 0, _y1 = 10, _scale = 1;

export function mountMinimap(container, walls) {
  _walls = walls || [];
  _x0 = Infinity; _x1 = -Infinity; _y0 = Infinity; _y1 = -Infinity;
  for (const w of _walls) {
    _x0 = Math.min(_x0, w.a[0], w.b[0]); _x1 = Math.max(_x1, w.a[0], w.b[0]);
    _y0 = Math.min(_y0, w.a[1], w.b[1]); _y1 = Math.max(_y1, w.a[1], w.b[1]);
  }
  if (!isFinite(_x0)) { _x0 = 0; _x1 = 10; _y0 = 0; _y1 = 10; }
  _scale = (SIZE - PAD * 2) / Math.max(_x1 - _x0, _y1 - _y0, 0.1);

  _canvas = document.createElement('canvas');
  _canvas.width = SIZE; _canvas.height = SIZE;
  Object.assign(_canvas.style, {
    position: 'absolute', bottom: '12px', right: '12px',
    width: SIZE + 'px', height: SIZE + 'px',
    display: 'none', borderRadius: '8px',
    pointerEvents: 'none', zIndex: '20',
  });
  container.appendChild(_canvas);
  _ctx2d = _canvas.getContext('2d');
  return { update: updateMinimap, toggle: toggleMinimap, unmount: unmountMinimap };
}

export function unmountMinimap() {
  _canvas?.remove();
  _canvas = null; _ctx2d = null; _visible = false;
}

export function toggleMinimap() {
  _visible = !_visible;
  if (_canvas) _canvas.style.display = _visible ? 'block' : 'none';
}

function toCanvasX(px) { return PAD + (px - _x0) * _scale; }
function toCanvasY(py) { return PAD + (py - _y0) * _scale; }

export function updateMinimap(pos, yawDeg) {
  if (!_visible || !_ctx2d) return;
  const ctx = _ctx2d;

  // Background
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = 'rgba(10,10,16,0.75)';
  _roundRect(ctx, 0, 0, SIZE, SIZE, 8);
  ctx.fill();

  // Walls
  ctx.strokeStyle = 'rgba(220,220,240,0.80)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const w of _walls) {
    ctx.moveTo(toCanvasX(w.a[0]), toCanvasY(w.a[1]));
    ctx.lineTo(toCanvasX(w.b[0]), toCanvasY(w.b[1]));
  }
  ctx.stroke();

  if (!pos) return;
  const cx = toCanvasX(pos.x), cy = toCanvasY(pos.y);
  const yaw = (yawDeg * Math.PI) / 180;
  // Camera yaw=0 faces world -z which is plan y decreasing (up in plan canvas).
  // Canvas y increases downward, plan y increases downward → forward on canvas: (sin(yaw), -cos(yaw)).
  const fwdA = Math.atan2(-Math.cos(yaw), Math.sin(yaw));

  // 60° view cone
  const CONE_LEN = 28;
  const half = Math.PI / 6; // 30°
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, CONE_LEN, fwdA - half, fwdA + half);
  ctx.closePath();
  ctx.fillStyle = 'rgba(250,200,80,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,200,80,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Player dot
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
