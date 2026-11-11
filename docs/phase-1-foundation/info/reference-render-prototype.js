// Render prototype used only to tune the numbers in render-settings.md. Not the app.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildDoorModel, setDoorOpen } from './core/door-model.js';
import {
  wallPieces, pieceToBox, boxWithWorldUVs, floorGeometry, ceilingGeometry,
  polygonCentroid, doorHinge, sunDirection, localTimeToDate, wallFrame,
} from './core/geometry.js';

const params = new URLSearchParams(location.search);
const L = await (await fetch('/samples/2bhk.json')).json();
const H = L.defaults.wallHeight;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1280, 800);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(params.get('exp') || 1.0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1280 / 800, 0.05, 200);

// ---- procedural textures (deterministic) ----
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(draw, repeatM) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  draw(c.getContext('2d'), 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / repeatM, 1 / repeatM); t.anisotropy = 8;
  return t;
}
const tex = {
  wood: canvasTex((g, n) => { const r = rng(7); const rows = 8; for (let i = 0; i < rows; i++) { const y = (i * n) / rows; let x = -r() * n; while (x < n) { const w = n * (0.5 + r() * 0.5); const l = 150 + r() * 30; g.fillStyle = `rgb(${l},${l * 0.72 | 0},${l * 0.48 | 0})`; g.fillRect(x, y, w, n / rows); for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(80,45,20,${0.05 + r() * 0.08})`; g.beginPath(); const yy = y + r() * n / rows; g.moveTo(x, yy); g.lineTo(x + w, yy + (r() - 0.5) * 4); g.stroke(); } g.fillStyle = 'rgba(60,35,15,0.55)'; g.fillRect(x, y, 2, n / rows); x += w; } g.fillStyle = 'rgba(60,35,15,0.5)'; g.fillRect(0, y, n, 2); } }, 1.6),
  tileLarge: canvasTex((g, n) => { const r = rng(3); const k = 2; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 228 + r() * 10; g.fillStyle = `rgb(${l},${l - 2},${l - 8})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); } g.strokeStyle = '#b9b4aa'; g.lineWidth = 4; for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); } }, 1.2),
  tileSmall: canvasTex((g, n) => { const r = rng(5); const k = 4; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 205 + r() * 15; g.fillStyle = `rgb(${l - 20},${l},${l + 10})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); } g.strokeStyle = '#8fa1ab'; g.lineWidth = 4; for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); } }, 1.2),
  tileMatte: canvasTex((g, n) => { const r = rng(9); const k = 3; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const l = 175 + r() * 20; g.fillStyle = `rgb(${l},${l - 10},${l - 25})`; g.fillRect(i * n / k, j * n / k, n / k, n / k); } g.strokeStyle = '#6f6656'; g.lineWidth = 3; for (let i = 0; i <= k; i++) { g.beginPath(); g.moveTo(i * n / k, 0); g.lineTo(i * n / k, n); g.stroke(); g.beginPath(); g.moveTo(0, i * n / k); g.lineTo(n, i * n / k); g.stroke(); } }, 1.2),
  paint: canvasTex((g, n) => { const r = rng(11); g.fillStyle = '#ece6dc'; g.fillRect(0, 0, n, n); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.035})`; g.fillRect(r() * n, r() * n, 2, 2); } }, 2),
};
const mat = {
  wall: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.95 }),
  wallTop: new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.55 }),
  tileLarge: new THREE.MeshStandardMaterial({ map: tex.tileLarge, roughness: 0.25 }),
  tileSmall: new THREE.MeshStandardMaterial({ map: tex.tileSmall, roughness: 0.3 }),
  tileMatte: new THREE.MeshStandardMaterial({ map: tex.tileMatte, roughness: 0.7 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 1 }),
  door: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa9cbe0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }),
  frame: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 }),
  ground: new THREE.MeshStandardMaterial({ color: 0x8d9a78, roughness: 1 }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1dc, emissiveIntensity: 3 }),
  furn: new THREE.MeshStandardMaterial({ color: 0x5b6b7a, roughness: 0.8 }),
};

const house = new THREE.Group(); scene.add(house);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat.ground);
ground.rotation.x = -Math.PI / 2; ground.position.set(5, -0.01, 4.5); ground.receiveShadow = true; scene.add(ground);

for (const w of L.walls) {
  for (const p of wallPieces(w, L.openings.filter(o => o.wall === w.id), H)) {
    const b = pieceToBox(w, p);
    const m = new THREE.Mesh(boxWithWorldUVs(...b.size, 1), [mat.wall, mat.wall, mat.wallTop, mat.wall, mat.wall, mat.wall]);
    m.position.set(...b.center); m.rotation.y = b.rotY; m.castShadow = m.receiveShadow = true; house.add(m);
  }
}
const ceilings = [];
for (const r of L.rooms) {
  const f = new THREE.Mesh(floorGeometry(r.poly), mat[r.floor]); f.receiveShadow = true; house.add(f);
  const c = new THREE.Mesh(ceilingGeometry(r.poly, H), mat.ceiling.clone()); c.castShadow = true; c.receiveShadow = true; house.add(c); ceilings.push(c);
}
const rooms = Object.fromEntries(L.rooms.map(r => [r.id, r]));
const loader = new GLTFLoader();
const load = async (t) => (await loader.loadAsync('/models/' + t + '.glb')).scene;
const doorInt = await load('door_interior'), doorMain = await load('door_main');
const catalog = await (await fetch('/models/catalog.json')).json();
const CAT = Object.fromEntries(catalog.items.map(i => [i.type, i]));
for (const o of L.openings) {
  const w = L.walls.find(x => x.id === o.wall);
  if (o.kind === 'door') {
    const tpl = o.id === 'D1' ? doorMain : doorInt;
    const d = buildDoorModel(tpl, w, o, polygonCentroid(rooms[o.swingInto].poly));
    setDoorOpen(d, params.get('doors') === 'closed' ? 0 : (o.id === 'D1' ? 0.75 : 1));
    d.object.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    house.add(d.object);
  } else if (o.kind === 'window') {
    const f = wallFrame(w); const g = new THREE.Mesh(new THREE.BoxGeometry(o.width, o.height, 0.01), mat.glass);
    g.position.set(f.ax + f.ux * o.offset, o.sill + o.height / 2, f.az + f.uz * o.offset); g.rotation.y = f.rotY; house.add(g);
  }
}
for (const l of L.lights) {
  const on = params.get('lights') !== 'off'; const k = 1;
  const p = new THREE.PointLight(l.color, on ? l.intensity * k : 0, 0, 2); p.position.set(l.x, l.h, l.y); scene.add(p);
  
}
const tplCache = {};
for (const f of L.furniture) {
  tplCache[f.type] ||= await load(f.type);
  const o = tplCache[f.type].clone(true);
  o.rotation.order = 'YXZ'; o.rotation.set(...f.rot.map(THREE.MathUtils.degToRad)); o.position.set(f.x, f.elev, f.y);
  o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  scene.add(o);
  const c = CAT[f.type];
  if (c.light) { const pl = new THREE.PointLight(c.light.color, params.get('lights') === 'off' ? 0 : c.light.intensity, 0, 2); pl.position.set(f.x, f.elev + c.light.y * c.size[1], f.y); scene.add(pl); }
}
const fixture = await load('ceiling_light');
for (const l of L.lights) { const fx = fixture.clone(true); fx.position.set(l.x, H, l.y); scene.add(fx); }
const hemi = new THREE.HemisphereLight(0xdfeaff, 0xb8ad9c, 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, Number(params.get('sun') || 3.0));
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 60 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target); sun.target.position.set(5, 0, 4.5);
const [hh, mm] = (params.get('t') || '09:30').split(':').map(Number);
const sd = sunDirection(localTimeToDate(2026, 11, 12, hh, mm, 330), L.location.lat, L.location.lon, L.northDeg);
sun.position.copy(sun.target.position).addScaledVector(sd.dir, 25);
const day = THREE.MathUtils.clamp(sd.altitudeDeg / 15, 0, 1);
sun.intensity *= day; hemi.intensity = 0.08 + 1.7 * day;
scene.background = new THREE.Color(0x0b1020).lerp(new THREE.Color(0xbfd6ea), day);

const view = params.get('view') || 'iso';
if (view === 'iso') { for (const c of ceilings) { c.material.colorWrite = false; c.material.depthWrite = false; } camera.position.set(-4, 13, 17); camera.lookAt(5, 0, 4.5); }
if (view === 'living') { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(6.9, 1.6, 7.6); camera.lookAt(2.0, 1.1, 4.6); }
if (view === 'kitchen') { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(7.9, 1.6, 8.6); camera.lookAt(9.6, 0.9, 5.2); }
if (view === 'bed2') { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(6.6, 1.6, 3.6); camera.lookAt(9.2, 0.7, 1.0); }
if (view === 'master') { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(3.4, 1.6, 3.6); camera.lookAt(1.0, 0.8, 1.2); }
renderer.render(scene, camera);
window.__app = { ready: true, stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) };
window.__done = true;
