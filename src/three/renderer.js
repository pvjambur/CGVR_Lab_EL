import * as THREE from 'three';

let _renderer = null;
let _running = false;
let _update = null;
let _last = 0;
let _fps = 0;

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // NOT PCFSoftShadowMap (deprecated in r183)
  _renderer = renderer;
  return renderer;
}

// Keep the drawing buffer matched to the viewport element.
export function attachResize(element, camera) {
  const apply = () => {
    const w = element.clientWidth || window.innerWidth;
    const h = element.clientHeight || window.innerHeight;
    _renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  apply();
  new ResizeObserver(apply).observe(element);
  return apply;
}

export function startLoop(update) {
  _update = update;
  if (_running) return;
  _running = true;
  _last = performance.now();
  _renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - _last) / 1000, 0.1);
    _last = now;
    if (dt > 0) _fps = 1 / dt;
    _update?.(dt);
  });
}

export function getStats() {
  const info = _renderer.info;
  return {
    fps: Math.round(_fps),
    calls: info.render.calls,
    triangles: info.render.triangles,
    geometries: info.memory.geometries,
    textures: info.memory.textures,
  };
}
