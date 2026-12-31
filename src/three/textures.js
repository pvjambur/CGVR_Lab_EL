// Procedural surface textures: a colour map and a matching normal map per finish.
// Everything is drawn from seeded noise, so the project ships no image files and
// every run looks the same. Each texture covers `repeat` metres of real wall.
import * as THREE from 'three';

export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = 512;

// Tileable value noise on an n x n lattice, summed over octaves. Range about 0..1.
function noise(seed, cells, octaves = 4) {
  const out = new Float32Array(N * N);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, r = rng(seed + o * 101), g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const r0 = (y0 % n) * n, r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const a = x0 % n, b = (x0 + 1) % n;
        const p = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * sx, q = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * sx;
        out[y * N + x] += (p + (q - p) * sy) * amp;
      }
    }
    sum += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

const mix = (a, b, t) => a + (b - a) * t;
const grey = c => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return [l, l, l]; };

// Rows of blocks with mortar joints. Returns per-pixel { id, edge } where edge is 0 in
// the joint and rises to 1 inside the block.
function blocks(rows, cols, jointPx, offsetOf) {
  const id = new Int32Array(N * N), edge = new Float32Array(N * N), rh = N / rows;
  for (let y = 0; y < N; y++) {
    const r = Math.min(rows - 1, Math.floor(y / rh)), dy = Math.min(y - r * rh, (r + 1) * rh - y);
    const cw = N / cols, off = offsetOf(r) * cw;
    for (let x = 0; x < N; x++) {
      const fx = ((x + off) % N + N) % N, c = Math.floor(fx / cw), dx = Math.min(fx - c * cw, (c + 1) * cw - fx);
      id[y * N + x] = r * 64 + c;
      edge[y * N + x] = Math.max(0, Math.min(1, (Math.min(dx, dy) - jointPx) / 2.5));
    }
  }
  return { id, edge };
}

// Each finish fills rgb (0..255) and a height field (0..1).
const DRAW = {
  plaster({ rgb, h }) {
    const a = noise(11, 24, 4), b = noise(12, 4, 3);
    for (let i = 0; i < N * N; i++) { const v = 236 + (a[i] - 0.5) * 12 + (b[i] - 0.5) * 5; rgb(i, v, v, v); h[i] = a[i]; }
  },
  brick({ rgb, h, neutral }) {
    const { id, edge } = blocks(16, 5, 2.4, r => (r % 2) * 0.5), a = noise(21, 32, 3), r = rng(22);
    const tones = Array.from({ length: 1100 }, () => r());
    for (let i = 0; i < N * N; i++) {
      const t = tones[id[i]], n = (a[i] - 0.5) * 46;
      let c = [mix(136, 188, t) + n, mix(66, 98, t) + n * 0.8, mix(48, 72, t * t) + n * 0.7];
      let m = [186 + n * 0.5, 178 + n * 0.5, 166 + n * 0.5];
      if (neutral) { const g = 214 + (t - 0.5) * 30 + n * 0.6; c = [g, g, g]; m = [196, 196, 196]; }
      const e = edge[i];
      rgb(i, mix(m[0], c[0], e), mix(m[1], c[1], e), mix(m[2], c[2], e)); h[i] = e * 0.8 + a[i] * 0.25;
    }
  },
  stone({ rgb, h, neutral }) {
    const rr = rng(31), offs = Array.from({ length: 8 }, () => rr());
    const { id, edge } = blocks(8, 4, 2.2, r => offs[r]), a = noise(32, 16, 5), r = rng(33);
    const tones = Array.from({ length: 600 }, () => [r(), r()]);
    for (let i = 0; i < N * N; i++) {
      const [t, w] = tones[id[i]], n = (a[i] - 0.5) * 70;
      let c = [mix(128, 182, t) + n + w * 10, mix(120, 170, t) + n + w * 2, mix(108, 152, t) + n - w * 8];
      if (neutral) c = grey(c).map(v => v + 45);
      const e = edge[i], m = neutral ? 170 : 96;
      rgb(i, mix(m, c[0], e), mix(m, c[1], e), mix(m * 0.96, c[2], e)); h[i] = e * 0.6 + a[i] * 0.55;
    }
  },
  concrete({ rgb, h, neutral }) {
    const a = noise(41, 6, 6), b = noise(42, 64, 2), base = neutral ? 205 : 166;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const joint = Math.min(y % 256, 256 - (y % 256), x % 256, 256 - (x % 256)) < 1.6;
      // Formwork tie holes near the panel corners, as on real shuttered concrete.
      const hx = (x % 256) - 64 - (x % 256 > 128 ? 128 : 0), hy = (y % 256) - 64 - (y % 256 > 128 ? 128 : 0), hole = Math.hypot(hx, hy) < 4.5;
      const v = base + (a[i] - 0.5) * 60 + (b[i] - 0.5) * 14 - (joint ? 34 : 0) - (hole ? 62 : 0);
      rgb(i, v, v, v - (neutral ? 0 : 5)); h[i] = 0.7 + (b[i] - 0.5) * 0.12 - (joint ? 0.35 : 0) - (hole ? 0.6 : 0);
    }
  },
  woodPanel({ rgb, h, neutral }) {
    const a = noise(51, 8, 5), r = rng(52), tones = Array.from({ length: 8 }, () => r()), pw = N / 8;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, p = Math.floor(x / pw), dx = Math.min(x - p * pw, (p + 1) * pw - x), t = tones[p];
      const grain = a[(y * N + ((x * 3 + p * 97) % N)) % (N * N)];
      const ring = 0.5 + 0.5 * Math.sin((x - p * pw) * 0.34 + a[i] * 4 + p * 2.1);
      const n = (grain - 0.5) * 44 + (ring - 0.5) * 16, groove = Math.min(1, dx / 3);
      let c = [mix(132, 172, t) + n, mix(84, 116, t) + n * 0.8, mix(50, 72, t) + n * 0.6];
      if (neutral) { const g = 212 + n * 0.6; c = [g, g, g]; }
      rgb(i, c[0] * mix(0.35, 1, groove), c[1] * mix(0.35, 1, groove), c[2] * mix(0.35, 1, groove)); h[i] = groove * 0.8 + ring * 0.08;
    }
  },
  tile({ rgb, h }) {
    const { id, edge } = blocks(8, 4, 2, r => (r % 2) * 0.5), r = rng(61), tones = Array.from({ length: 600 }, () => r());
    for (let i = 0; i < N * N; i++) { const v = mix(188, 236 + tones[id[i]] * 12, edge[i]); rgb(i, v, v, v); h[i] = edge[i]; }
  },
  marble({ rgb, h, neutral }) {
    const a = noise(71, 3, 6), b = noise(72, 5, 5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const v1 = Math.abs(Math.sin(((x + y) / N) * Math.PI * 2 + a[i] * 11)), v2 = Math.abs(Math.sin(((x - y) / N) * Math.PI * 4 + b[i] * 14));
      const vein = Math.pow(1 - v1, 9) * 96 + Math.pow(1 - v2, 14) * 46, v = 238 - vein + (b[i] - 0.5) * 16;
      rgb(i, v, v - (neutral ? 0 : 1), v - (neutral ? 0 : 5)); h[i] = 0.5;
    }
  },
  metal({ rgb, h }) {
    const r = rng(81), col = Float32Array.from({ length: N }, () => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, seam = Math.min(x % 256, 256 - (x % 256)), s = Math.min(1, seam / 3);
      // Brushed grain runs vertically: neighbouring columns differ, rows barely do.
      const v = (198 + (col[x] - 0.5) * 34 + (col[(x + (y >> 5)) % N] - 0.5) * 10) * mix(0.45, 1, s);
      rgb(i, v, v + 1, v + 4); h[i] = s * 0.8 + col[x] * 0.05;
    }
  },
  wallpaper({ rgb, h }) {
    const a = noise(91, 48, 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, k = N / 4;
      const row = Math.floor(y / (k / 2)), cx = ((x + (row % 2) * (k / 2)) % k) - k / 2, cy = (y % (k / 2)) - k / 2;
      const d = Math.hypot(cx, cy), ring = Math.abs((d % 16) - 8) < 1.6 && d < k / 2;
      const v = 232 + (a[i] - 0.5) * 10 - (ring ? 34 : 0); rgb(i, v, v, v); h[i] = 0.5 + (ring ? 0.12 : 0);
    }
  },
  roofTile({ rgb, h }) {
    const a = noise(101, 24, 3), r = rng(102), tones = Array.from({ length: 200 }, () => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, rw = N / 6, rh = N / 6, row = Math.floor(y / rh), fx = (x + (row % 2) * rw / 2) % N, c = Math.floor(fx / rw);
      const lx = fx / rw - c, ly = y / rh - row, barrel = Math.sin(lx * Math.PI), lap = Math.min(1, ly * 7);
      const v = (158 + tones[row * 6 + c] * 60 + (a[i] - 0.5) * 34) * mix(0.62, 1, barrel) * mix(0.5, 1, lap) + 14;
      rgb(i, v, v, v); h[i] = barrel * 0.7 + (1 - ly) * 0.3 * lap;
    }
  },
  grass({ rgb, h }) {
    const a = noise(111, 48, 3), b = noise(112, 5, 4);
    for (let i = 0; i < N * N; i++) {
      const t = a[i] * 0.6 + b[i] * 0.55;
      rgb(i, mix(74, 138, t), mix(86, 140, t), mix(52, 92, t)); h[i] = a[i];
    }
  },
  asphalt({ rgb, h }) {
    const a = noise(121, 128, 2), b = noise(122, 4, 4);
    for (let i = 0; i < N * N; i++) { const v = 66 + (a[i] - 0.5) * 44 + (b[i] - 0.5) * 18; rgb(i, v, v, v + 2); h[i] = a[i]; }
  },
};

// Metres covered by one repeat, surface response, and how strongly the relief shows.
export const SPEC = {
  plaster:   { repeat: 2.0, rough: 0.94, metal: 0, relief: 0.35 },
  brick:     { repeat: 1.2, rough: 0.9, metal: 0, relief: 1.6 },
  stone:     { repeat: 2.0, rough: 0.88, metal: 0, relief: 2.0 },
  concrete:  { repeat: 2.4, rough: 0.78, metal: 0, relief: 1.0 },
  woodPanel: { repeat: 1.2, rough: 0.52, metal: 0, relief: 1.2 },
  tile:      { repeat: 0.8, rough: 0.16, metal: 0, relief: 0.9 },
  marble:    { repeat: 2.4, rough: 0.14, metal: 0, relief: 0 },
  metal:     { repeat: 1.2, rough: 0.34, metal: 0.92, relief: 0.8 },
  wallpaper: { repeat: 1.0, rough: 0.85, metal: 0, relief: 0.4 },
  roofTile:  { repeat: 1.8, rough: 0.82, metal: 0, relief: 1.8 },
  grass:     { repeat: 4.0, rough: 1, metal: 0, relief: 0.8 },
  asphalt:   { repeat: 3.0, rough: 0.95, metal: 0, relief: 0.6 },
};

function toCanvas(px) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  c.getContext('2d').putImageData(new ImageData(px, N, N), 0, 0);
  return c;
}

function normalCanvas(h, relief) {
  const px = new Uint8ClampedArray(N * N * 4), k = relief * 3;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const l = h[y * N + ((x + N - 1) % N)], r = h[y * N + ((x + 1) % N)];
    const u = h[((y + N - 1) % N) * N + x], d = h[((y + 1) % N) * N + x];
    const nx = (l - r) * k, ny = (d - u) * k, len = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    px[i] = (nx / len) * 127.5 + 127.5; px[i + 1] = (ny / len) * 127.5 + 127.5; px[i + 2] = (1 / len) * 127.5 + 127.5; px[i + 3] = 255;
  }
  return toCanvas(px);
}

function wrap(canvas, repeat, srgb, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / repeat, 1 / repeat);
  t.anisotropy = aniso;
  return t;
}

const _cache = new Map();
// neutral = true gives a pale grey version, so a paint colour multiplies cleanly.
export function finishMaps(key, neutral = false, aniso = 8) {
  const id = key + (neutral ? '|n' : '');
  if (_cache.has(id)) return _cache.get(id);
  const px = new Uint8ClampedArray(N * N * 4), h = new Float32Array(N * N), s = SPEC[key];
  const rgb = (i, r, g, b) => { px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255; };
  DRAW[key]({ rgb, h, neutral });
  const out = { map: wrap(toCanvas(px), s.repeat, true, aniso), normalMap: s.relief ? wrap(normalCanvas(h, s.relief), s.repeat, false, aniso) : null };
  _cache.set(id, out);
  return out;
}
