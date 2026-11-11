import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let _catalog = null;
let _byType = new Map();
let _loader = null;
let _base = '/models/';
const _templates = new Map();   // type -> Promise<Object3D>
const _loaded = new Set();
const _failed = new Set();

// Works in the browser (fetch) and in Node/phone (pass a loader and a fetch-free catalog).
export async function loadCatalog(base = '/models/', { loader, catalog } = {}) {
  _base = base;
  _loader = loader || new GLTFLoader();
  _catalog = catalog || await (await fetch(base + 'catalog.json')).json();
  _byType = new Map(_catalog.items.map(i => [i.type, i]));
  _templates.clear(); _loaded.clear(); _failed.clear();
  return _catalog;
}

export function entryFor(type) { return _byType.get(type); }
export function getCatalog() { return _catalog; }

function fallbackBox(entry) {
  const [w, h, d] = entry ? entry.size : [0.5, 0.5, 0.5];
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = entry && entry.mount === 'ceiling' ? -h / 2 : h / 2; // origin at footprint
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group(); group.add(mesh);
  return group;
}

export function getTemplate(type) {
  if (!_templates.has(type)) {
    const entry = _byType.get(type);
    const p = _loader.loadAsync(_base + (entry ? entry.file : type + '.glb')).then(g => {
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      _loaded.add(type);
      return g.scene;
    }).catch(() => {
      _failed.add(type);
      console.warn('PlanWalk: failed to load model "' + type + '", using a grey box');
      return fallbackBox(entry);
    });
    _templates.set(type, p);
  }
  return _templates.get(type);
}

// Preload the given types in parallel; resolves to a Map type -> template scene.
export async function preloadTemplates(types) {
  const uniq = [...new Set(types)];
  const scenes = await Promise.all(uniq.map(t => getTemplate(t)));
  return new Map(uniq.map((t, i) => [t, scenes[i]]));
}

// A fresh clone with per-item material clones (so highlights and toggles never leak between items).
export async function instantiate(entry) {
  const tpl = await getTemplate(entry.type);
  const object = tpl.clone(true);
  object.traverse(o => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
  });
  object.rotation.order = 'YXZ';
  const cat = _byType.get(entry.type);
  object.userData = { id: entry.id, type: entry.type, size: cat ? cat.size : [0.5, 0.5, 0.5], catalog: cat };
  return object;
}

export function assetStatus() {
  return { catalog: _catalog, loaded: [..._loaded], failed: [..._failed] };
}
