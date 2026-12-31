import * as THREE from 'three';

import { rng, finishMaps, SPEC } from './textures.js';

let _cache = null;
let _maxAniso = 8;

function canvasTex(draw, repeatM) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  draw(c.getContext('2d'), 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / repeatM, 1 / repeatM);
  t.anisotropy = Math.min(8, _maxAniso);
  return t;
}

// --- the four floor drawing functions, ported from reference-render-prototype.js ---
const drawWood = (g, n) => {
  const r = rng(7); const rows = 8;
  for (let i = 0; i < rows; i++) {
    const y = (i * n) / rows; let x = -r() * n;
    while (x < n) {
      const w = n * (0.5 + r() * 0.5); const l = 150 + r() * 30;
      g.fillStyle = `rgb(${l},${l * 0.72 | 0},${l * 0.48 | 0})`; g.fillRect(x, y, w, n / rows);
      for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(80,45,20,${0.05 + r() * 0.08})`; g.beginPath(); const yy = y + r() * n / rows; g.moveTo(x, yy); g.lineTo(x + w, yy + (r() - 0.5) * 4); g.stroke(); }
      g.fillStyle = 'rgba(60,35,15,0.55)'; g.fillRect(x, y, 2, n / rows); x += w;
    }
    g.fillStyle = 'rgba(60,35,15,0.5)'; g.fillRect(0, y, n, 2);
  }
};
const drawTileLarge = (g, n) => {
  const r = rng(3); const k = 2;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 228 + r() * 10; g.fillStyle = `rgb(${l},${l - 2},${l - 8})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); }
  g.strokeStyle = '#b9b4aa'; g.lineWidth = 4;
  for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); }
};
const drawTileSmall = (g, n) => {
  const r = rng(5); const k = 4;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 205 + r() * 15; g.fillStyle = `rgb(${l - 20},${l},${l + 10})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); }
  g.strokeStyle = '#8fa1ab'; g.lineWidth = 4;
  for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); }
};
const drawTileMatte = (g, n) => {
  const r = rng(9); const k = 3;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 175 + r() * 20; g.fillStyle = `rgb(${l},${l - 10},${l - 25})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); }
  g.strokeStyle = '#6f6656'; g.lineWidth = 3;
  for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); }
};
const drawMarble = (g, n) => {
  const r = rng(13); g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, n, n);
  for (let v = 0; v < 18; v++) {
    g.strokeStyle = `rgba(150,145,140,${0.12 + r() * 0.18})`; g.lineWidth = 1 + r() * 2; g.beginPath();
    let x = r() * n, y = 0; g.moveTo(x, y);
    while (y < n) { y += 20 + r() * 30; x += (r() - 0.5) * 80; g.lineTo(x, y); } g.stroke();
  }
};

export function getMaterials(renderer) {
  if (_cache) return _cache;
  if (renderer) _maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = {
    wood: canvasTex(drawWood, 1.6),
    tileLarge: canvasTex(drawTileLarge, 1.2),
    tileSmall: canvasTex(drawTileSmall, 1.2),
    tileMatte: canvasTex(drawTileMatte, 1.2),
  };
  _cache = {
    wallTop: new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.55 }),
    tileLarge: new THREE.MeshStandardMaterial({ map: tex.tileLarge, roughness: 0.25 }),
    tileSmall: new THREE.MeshStandardMaterial({ map: tex.tileSmall, roughness: 0.3 }),
    tileMatte: new THREE.MeshStandardMaterial({ map: tex.tileMatte, roughness: 0.7 }),
    marble: std('marble', false), concrete: std('concrete', false), terracotta: std('tile', true, 0xc0643c, 0.6),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 1 }),
    door: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 }),
    handle: new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.8, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xa9cbe0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }),
    frame: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }),
    switch: new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.4 }),
    ground: std('grass', false, 0xc4cbb0),
    asphalt: std('asphalt', false),
    _tex: tex,
  };
  return _cache;
}

// A material for a finish drawn in textures.js. Shared and cached, so never disposed.
function std(key, neutral, color = 0xffffff, rough) {
  const { map, normalMap } = finishMaps(key, neutral, _maxAniso), sp = SPEC[key];
  const m = new THREE.MeshStandardMaterial({ name: key, map, color, roughness: rough ?? sp.rough, metalness: sp.metal });
  if (normalMap) m.normalMap = normalMap;
  return m;
}

const PAINT_DEFAULT = '#e6dfd3';
const _finishes = new Map();
export function finishMaterial(key, color) {
  const id = key + '|' + (color || '');
  let m = _finishes.get(id);
  if (!m) {
    const paint = key === 'plaster' || key === 'tile' || key === 'wallpaper';
    m = std(key, !!color, color || (paint ? PAINT_DEFAULT : 0xffffff));
    _finishes.set(id, m);
  }
  return m;
}

export function roofMaterial(color, flat) {
  const m = std(flat ? 'concrete' : 'roofTile', true, new THREE.Color(color));
  m.name = 'roof';
  return m;
}

// Shared recoloured copies of a base material, one per (base, colour). Cached like the
// base materials, so they are never disposed on rebuild and many walls can share one.
const _tints = new Map();
export function tinted(base, color) {
  if (!color) return base;
  const key = base.uuid + '|' + color;
  let m = _tints.get(key);
  if (!m) {
    m = base.clone();
    // A textured floor keeps its pattern: colour multiplies the texture.
    m.color = new THREE.Color(color);
    m.userData.sharedTint = true;
    _tints.set(key, m);
  }
  return m;
}

export function primitiveMaterial(key) {
  const m = getMaterials();
  switch (key) {
    case 'wood': return new THREE.MeshStandardMaterial({ map: m._tex.wood, roughness: 0.55, metalness: 0 });
    case 'marble': return new THREE.MeshStandardMaterial({ color: 0xe8e4dc, map: canvasTex(drawMarble, 1.2), roughness: 0.15, metalness: 0 });
    case 'metal': return new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.25, metalness: 1.0 });
    case 'glass': return new THREE.MeshStandardMaterial({ color: 0xcfe3ee, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
    case 'fabric': return new THREE.MeshStandardMaterial({ color: 0x5f6f7e, roughness: 0.95, metalness: 0 });
    case 'terracotta': return new THREE.MeshStandardMaterial({ color: 0xb5653f, roughness: 0.85, metalness: 0 });
    default: return new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.6 });
  }
}

// Give one furniture material a different surface: real metal, fabric, glass and so on.
const ITEM = {
  wood: { roughness: 0.5, metalness: 0 }, metal: { roughness: 0.26, metalness: 0.95 }, fabric: { roughness: 0.96, metalness: 0 },
  leather: { roughness: 0.42, metalness: 0 }, marble: { roughness: 0.12, metalness: 0 }, gloss: { roughness: 0.08, metalness: 0 },
  matte: { roughness: 1, metalness: 0 }, glass: { roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false },
};
const ITEM_COLOR = { wood: '#8a5f3c', metal: '#b9bdc3', leather: '#5b3a26', marble: '#ece8df', glass: '#cfe3ee' };
export function applyItemFinish(mat, finish, hasColor) {
  const s = ITEM[finish]; if (!s) return;
  Object.assign(mat, s);
  if (!hasColor && ITEM_COLOR[finish]) mat.color = new THREE.Color(ITEM_COLOR[finish]);
  mat.needsUpdate = true;
}
