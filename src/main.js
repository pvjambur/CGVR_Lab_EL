import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  wallPieces, pieceToBox, boxWithWorldUVs,
  floorGeometry, ceilingGeometry, polygonCentroid,
} from './core/geometry.js';
import { buildDoorModel, setDoorOpen } from './core/door-model.js';

const L = await (await fetch('/samples/2bhk.json')).json();
const H = L.defaults.wallHeight;

const canvas = document.getElementById('viewport');
const W = window.innerWidth, HH = window.innerHeight;
canvas.width = W; canvas.height = HH;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(W, HH);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd6ea);

const camera = new THREE.PerspectiveCamera(50, W / HH, 0.05, 200);
camera.position.set(-4, 13, 17);
camera.lookAt(5, 0, 4.5);

// Ground
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x8d9a78, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(5, -0.01, 4.5);
ground.receiveShadow = true;
scene.add(ground);

// Walls
const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.95 });
const wallTopMat = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 1 });
const house = new THREE.Group();
scene.add(house);

for (const w of L.walls) {
  const openings = L.openings.filter(o => o.wall === w.id);
  for (const p of wallPieces(w, openings, H)) {
    const b = pieceToBox(w, p);
    const mesh = new THREE.Mesh(
      boxWithWorldUVs(...b.size, 1),
      [wallMat, wallMat, wallTopMat, wallMat, wallMat, wallMat],
    );
    mesh.position.set(...b.center);
    mesh.rotation.y = b.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
  }
}

// Floors and ceilings
const floorMat = new THREE.MeshStandardMaterial({ color: 0xd4c8a8, roughness: 0.8 });
const ceilMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 1 });
const rooms = Object.fromEntries(L.rooms.map(r => [r.id, r]));

for (const r of L.rooms) {
  const floor = new THREE.Mesh(floorGeometry(r.poly), floorMat);
  floor.receiveShadow = true;
  house.add(floor);
  const cm = ceilMat.clone();
  cm.colorWrite = false;
  cm.depthWrite = false;
  const ceil = new THREE.Mesh(ceilingGeometry(r.poly, H), cm);
  ceil.castShadow = true;
  house.add(ceil);
}

// Lights
const hemi = new THREE.HemisphereLight(0xdfeaff, 0xb8ad9c, 1.6);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4e0, 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 60 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
sun.target.position.set(5, 0, 4.5);
scene.add(sun.target);
sun.position.set(5 + 10, 20, 4.5 - 15);
scene.add(sun);

// Door and furniture models
const loader = new GLTFLoader();
const loadGlb = async (type) => (await loader.loadAsync(`/models/${type}.glb`)).scene;

const doorIntTpl = await loadGlb('door_interior');
const doorMainTpl = await loadGlb('door_main');

for (const o of L.openings) {
  const w = L.walls.find(x => x.id === o.wall);
  if (o.kind === 'door') {
    const tpl = o.id === 'D1' ? doorMainTpl : doorIntTpl;
    const d = buildDoorModel(tpl, w, o, polygonCentroid(rooms[o.swingInto].poly));
    setDoorOpen(d, o.id === 'D1' ? 0.75 : 1);
    d.object.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    house.add(d.object);
  }
}

const catalog = await (await fetch('/models/catalog.json')).json();
const tplCache = {};
for (const f of L.furniture) {
  if (!tplCache[f.type]) tplCache[f.type] = await loadGlb(f.type);
  const obj = tplCache[f.type].clone(true);
  obj.rotation.order = 'YXZ';
  obj.rotation.set(...f.rot.map(THREE.MathUtils.degToRad));
  obj.position.set(f.x, f.elev, f.y);
  if (f.scale) obj.scale.set(...f.scale);
  obj.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  scene.add(obj);
}

const ceilLightTpl = await loadGlb('ceiling_light');
for (const l of L.lights) {
  const fx = ceilLightTpl.clone(true);
  fx.position.set(l.x, H, l.y);
  scene.add(fx);
  const pl = new THREE.PointLight(l.color, l.intensity, 0, 2);
  pl.position.set(l.x, l.h, l.y);
  scene.add(pl);
}

renderer.render(scene, camera);

window.__app = {
  ready: true,
  stats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  }),
};
