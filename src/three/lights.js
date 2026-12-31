import * as THREE from 'three';
import { sunDirection, localTimeToDate } from '../core/geometry.js';
import { getMaterials } from './materials.js';
import { createSky, createReflections } from './sky.js';
import { floors } from '../core/storeys.js';

let _groundY = 0, _pools = '';
let _sun = null, _hemi = null, _ground = null, _scene = null, _sky = null;
const _roomLights = new Map();   // lightId -> { light, fixture, color, intensity, on }

function planBounds(layout) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const w of floors(layout).flatMap(f => f.walls)) for (const [x, y] of [w.a, w.b]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY };
}

export function createEnvironment(scene, renderer) {
  _scene = scene;
  _sky = createSky(scene);
  if (renderer) scene.environment = createReflections(renderer);
  _hemi = new THREE.HemisphereLight(0xdfeaff, 0xb8ad9c, 1.0);
  scene.add(_hemi);
  _sun = new THREE.DirectionalLight(0xfff4e0, 3.0);
  _sun.castShadow = true;
  _sun.shadow.mapSize.set(2048, 2048);
  _sun.shadow.bias = -0.0005;
  _sun.shadow.normalBias = 0.02;
  scene.add(_sun); scene.add(_sun.target);
  const geo = new THREE.PlaneGeometry(400, 400), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 400, uv.getY(i) * 400); // metres, like the floors
  _ground = new THREE.Mesh(geo, getMaterials().ground);
  _ground.rotation.x = -Math.PI / 2; _ground.position.y = -0.01; _ground.receiveShadow = true;
  scene.add(_ground);
  return { sun: _sun, hemi: _hemi, ground: _ground };
}

export function setSunTime(hhmm, layout) {
  const [hh, mm] = hhmm.split(':').map(Number);
  const loc = layout.location;
  const now = new Date();
  const date = localTimeToDate(now.getFullYear(), now.getMonth() + 1, now.getDate(), hh, mm, loc.utcOffsetMin);
  const sd = sunDirection(date, loc.lat, loc.lon, layout.northDeg || 0);
  const b = planBounds(layout);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const ext = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2 + 3 + 1.5 * (layout.storeys?.length || 0);
  const day = THREE.MathUtils.clamp(sd.altitudeDeg / 15, 0, 1);
  const sky = _sky.set(sd.dir, sd.altitudeDeg);

  _sun.target.position.set(cx, 0, cy);
  _sun.position.set(cx, 0, cy).addScaledVector(sd.dir, 25);
  _sun.intensity = 3.4 * day;
  _sun.color.setHex(0xfff4e0).lerp(sky.sunColor, sky.dusk * 0.8);
  Object.assign(_sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 0.5, far: 60 });
  _sun.shadow.camera.updateProjectionMatrix();
  // The reflection map now carries part of the ambient light, so the hemisphere is lower.
  _hemi.intensity = 0.1 + 0.85 * day + 0.75 * sky.dusk * (1 - day);
  _scene.environmentIntensity = 0.05 + 0.32 * day + 0.2 * sky.dusk * (1 - day);
  _ground.position.set(0, _groundY - 0.01, 0);
  return { altitudeDeg: sd.altitudeDeg, azimuthDeg: sd.azimuthDeg, isDay: sd.altitudeDeg > 0 };
}

// The lawn, at the foot of the house, with a cut-out for every pool (plan quads).
export function setGround(y, quads = []) {
  _groundY = y; _ground.position.y = y - 0.01; const key = JSON.stringify(quads); if (key === _pools) return; _pools = key;
  const s = new THREE.Shape([[-200, -200], [200, -200], [200, 200], [-200, 200]].map(p => new THREE.Vector2(...p)));
  for (const q of quads) s.holes.push(new THREE.Path(q.map(([x, z]) => new THREE.Vector2(x, -z))));
  _ground.geometry.dispose(); _ground.geometry = new THREE.ShapeGeometry(s); // its texture runs in metres
}

function setFixtureEmissive(fixture, color) {
  fixture.traverse(o => {
    if (o.isMesh) for (const m of [].concat(o.material)) {
      if (m.name === 'lamp') { m.emissive = new THREE.Color(color || 0x000000); m.emissiveIntensity = color ? 2 : 0; }
    }
  });
}

export function buildRoomLights(layout, group, templates, register = true) {
  const mine = new Map();
  const fixtureTpl = templates.get('ceiling_light');
  const H = layout.defaults.wallHeight;
  for (const lt of layout.lights) {
    const pl = new THREE.PointLight(new THREE.Color(lt.color), lt.on ? lt.intensity : 0, 0, 2);
    pl.position.set(lt.x, lt.h, lt.y); pl.castShadow = false;
    group.add(pl);
    let fixture = null;
    if (fixtureTpl) {
      fixture = fixtureTpl.clone(true);
      fixture.position.set(lt.x, H, lt.y);
      fixture.traverse(o => {
        if (o.isMesh) {
          o.material = [].concat(o.material).length > 1 ? o.material.map(m => m.clone()) : o.material.clone();
          o.userData.interactive = { kind: 'switch', id: lt.id };
        }
      });
      setFixtureEmissive(fixture, lt.on ? lt.color : null);
      group.add(fixture);
    }
    const rec = { light: pl, fixture, color: lt.color, intensity: lt.intensity, on: lt.on };
    mine.set(lt.id, rec); if (register) _roomLights.set(lt.id, rec);
  }
  return mine;
}
// Forget the lamps of a floor that is being thrown away, unless a rebuilt one took over the id.
export function dropRoomLights(map) { for (const [id, r] of map || []) if (_roomLights.get(id) === r) _roomLights.delete(id); }

export function setLightOn(id, on) {
  const r = _roomLights.get(id);
  if (!r) return;
  r.on = on;
  r.light.intensity = on ? r.intensity : 0;
  if (r.fixture) setFixtureEmissive(r.fixture, on ? r.color : null);
}

export function roomLights() { return _roomLights; }
