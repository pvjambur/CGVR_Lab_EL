// The house on the landing page: the app's own builders, plus handles to pull it apart.
import * as THREE from 'three';
import { createRenderer } from '../three/renderer.js';
import { getMaterials, finishMaterial } from '../three/materials.js';
import { loadCatalog, preloadTemplates } from '../three/assets.js';
import { createEnvironment, setSunTime, roomLights, setLightOn } from '../three/lights.js';
import { buildHouse, disposeHouse } from '../three/house-builder.js';
import { buildFurniture, disposeFurniture, tickFurniture } from '../three/furniture.js';
import { buildWallMesh } from '../three/walls.js';
import { addGarden, addPerson } from '../ar/extras.js';
import { setDoorOpen } from '../core/door-model.js';
import { planDrawing, extents } from '../export/plan-drawing.js';
import { paintPrims, paintGrid } from './paint.js';

const VOID = new THREE.Color(0x12110f), WARM = new THREE.Color(0xffc68a), clamp = THREE.MathUtils.clamp;
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export async function createStage(canvas, layout, { small }) {
  const renderer = createRenderer(canvas); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.05, 220), mats = getMaterials(renderer);
  const env = createEnvironment(scene, renderer), sky = scene.children.find(o => o.userData.kind === 'sky').material.uniforms; env.ground.visible = false;
  const catalog = await loadCatalog('/models/'), byType = new Map(catalog.items.map(i => [i.type, i])), itemInfo = t => byType.get(t), sizeOf = t => byType.get(t)?.size;
  const e = extents(layout), C = { x: (e.x0 + e.x1) / 2, z: (e.y0 + e.y1) / 2, w: e.x1 - e.x0, d: e.y1 - e.y0, H: layout.defaults.wallHeight };

  // Turntable: brushed dark metal with an engraved ring of ticks, and a concrete footing.
  const metal = new THREE.MeshStandardMaterial({ color: 0x35312c, metalness: 1, roughness: 0.34 }), brass = new THREE.MeshStandardMaterial({ color: 0xb98a5c, metalness: 1, roughness: 0.3 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(18, 18.25, 0.5, 128), metal); disc.position.set(C.x, -0.62, C.z); disc.receiveShadow = true; scene.add(disc);
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.02, 1), brass, 120), m4 = new THREE.Matrix4();
  for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2, len = i % 10 ? 0.35 : 0.9; m4.makeRotationY(a).setPosition(C.x + Math.sin(a) * (17.4 - len / 2), -0.365, C.z + Math.cos(a) * (17.4 - len / 2)).scale(new THREE.Vector3(1, 1, len)); ticks.setMatrixAt(i, m4); }
  scene.add(ticks);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(C.w + 0.7, 0.33, C.d + 0.7), finishMaterial('concrete', null)); slab.position.set(C.x, -0.171, C.z); slab.receiveShadow = slab.castShadow = true; scene.add(slab);

  // The drawing the house grows out of.
  const pad = 1.9, k = small ? 80 : 118, cv = document.createElement('canvas'); cv.width = Math.round((C.w + pad * 2) * k); cv.height = Math.round((C.d + pad * 2) * k);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(C.w + pad * 2, C.d + pad * 2), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.9, transparent: true }));
  paper.rotation.x = -Math.PI / 2; paper.position.set(C.x, 0.035, C.z); scene.add(paper);
  let prims = [], drawn = -1;
  function drawPaper(f) { const q = Math.round(f * 90) / 90; if (q === drawn) return; drawn = q; const c = cv.getContext('2d'); paintGrid(c, cv.width, cv.height, k / 2); paintPrims(c, prims, k, (pad - e.x0) * k, (pad - e.y0) * k, { shown: q, pen: k / 62 }); tex.needsUpdate = true; }

  // Garden plate and person are the ones the phone gets, with the same clips.
  const garden = new THREE.Group(), people = new THREE.Group(); scene.add(garden, people); let mixG, mixP, walkDoor;
  const S = { renderer, scene, camera, catalog, itemInfo, sizeOf, C, e, house: null, furniture: null, layout: null, variants: new Map(), parts: null };

  function dressing(l) {
    for (const g of [garden, people]) g.clear();
    const clip = addGarden(garden, l, S.house.bounds); mixG = new THREE.AnimationMixer(garden); mixG.clipAction(clip).play();
    const p = addPerson(people, l, itemInfo); mixP = new THREE.AnimationMixer(people); if (p.clip) mixP.clipAction(p.clip).play(); walkDoor = p.door;
    for (const g of [garden, people]) g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  }
  S.build = async l => {
    const tpl = await preloadTemplates([...new Set([...l.furniture.map(f => f.type).filter(t => !/^(prim_|make:)/.test(t)), 'door_interior', 'door_main', 'ceiling_light'])]);
    const furn = await buildFurniture(l);
    if (S.house) { for (const v of S.variants.values()) v.forEach(m => { scene.remove(m); m.geometry.dispose(); }); S.variants.clear(); scene.remove(S.house.group, S.furniture.group); disposeHouse(S.house); disposeFurniture(S.furniture); }
    S.house = buildHouse(l, mats, tpl); S.furniture = furn; S.layout = l; scene.add(S.house.group, furn.group); dressing(l);
    prims = planDrawing(l, { sizeOf }); drawn = -1;
    const byX = (a, b) => a.u - b.u, H = S.house, U = o => (o.position.x - e.x0) / C.w * 0.55 + (o.position.z - e.y0) / C.d * 0.45;
    const loose = [...H.lights.values()].map(r => r.fixture).filter(Boolean), high = [...furn.items.values()].filter(i => i.catalog?.mount === 'ceiling' || i.object.position.y > 2.1).map(i => i.object);
    S.parts = {
      walls: H.wallMeshes.map((m, i) => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return { m, i, u: ((b.min.x + b.max.x) / 2 + m.position.x - e.x0) / C.w }; }).sort(byX),
      drop: [...[...H.windows.values()].map(w => w.object), ...[...H.doors.values()].map(d => d.object)].map(o => ({ o, y: o.position.y, s: o.scale.clone(), u: U(o) })).sort(byX),
      furn: [...furn.items.values()].map(i => i.object).filter(o => !high.includes(o)).map(o => ({ o, y: o.position.y, s: o.scale.clone(), u: U(o) + o.position.y * 0.05 })).sort(byX),
      top: [...H.roofMeshes, ...H.ceilings, ...loose, ...high].map(o => ({ o, y: o.position.y })), plates: [...H.switches.values()], floors: H.group.children.filter(o => o.userData.kind === 'floor'),
    };
  };
  // Another wall treatment for the same house, swapped in wall by wall while scrolling.
  S.addVariant = (name, l) => { S.variants.set(name, l.walls.map(w => { const m = buildWallMesh(l, w); m.visible = false; m.castShadow = m.receiveShadow = true; scene.add(m); return m; })); };
  S.wallLook = (from, to, f) => {
    const n = S.parts.walls.length;
    S.parts.walls.forEach(({ m, i }, j) => { const key = f * (n + 1) > j + 0.5 ? to : from; let any = false; for (const [name, set] of S.variants) { set[i].visible = name === key; any ||= name === key; } m.visible = !any && m.scale.y > 0.01; });
  };

  // build: 0 bare drawing .. 1 finished house; each stage uses its own share.
  S.setBuild = ({ draw, walls, fit, furn, roof }) => {
    const p = S.parts, step = (list, f, i) => ease(0, 1, clamp(f * (1 + 2.2) - (i / list.length) * 2.2, 0, 1));
    drawPaper(draw); paper.material.opacity = 1 - ease(0.55, 1, walls); paper.visible = paper.material.opacity > 0.01;
    p.walls.forEach((w, i) => { const q = step(p.walls, walls, i); w.m.scale.y = Math.max(q, 0.001); w.m.visible = q > 0.004; });
    for (const f of p.floors) f.visible = walls > 0.3; for (const s of p.plates) s.visible = fit > 0.9;
    for (const [list, f, h] of [[p.drop, fit, 2.6], [p.furn, furn, 3.6]]) list.forEach((d, i) => { const q = step(list, f, i); d.o.visible = q > 0.01; d.o.position.y = d.y + (1 - q) * h; d.o.scale.copy(d.s).multiplyScalar(Math.min(1, 0.2 + q * 1.4)); });
    for (const t of p.top) { t.o.visible = roof > 0.01; t.o.position.y = t.y + (1 - roof) * 13; }
  };
  S.setTime = (hour, lamps, voidness) => {
    const h = ((hour % 24) + 24) % 24, hh = Math.floor(h), mm = Math.min(59, Math.floor((h - hh) * 60)), pad2 = n => String(n).padStart(2, '0');
    const sun = setSunTime(`${pad2(hh)}:${pad2(mm)}`, S.layout);
    // Around the turntable the sky is the dark of the page; only faint colour comes through.
    const v = voidness; for (const c of ['top', 'horizon', 'ground']) sky[c].value.lerp(VOID, v * (c === 'horizon' ? 0.93 : 1)); sky.sunCol.value.multiplyScalar(1 - v * 0.96); sky.day.value *= 1 - v; sky.dusk.value *= 1 - v; scene.fog.color.copy(sky.horizon.value);
    env.sun.color.lerp(WARM, 0.45 * v);
    env.hemi.intensity = Math.max(env.hemi.intensity, 0.34); scene.environmentIntensity = Math.max(scene.environmentIntensity, 0.12);
    for (const [id, r] of roomLights()) { const on = lamps > 0.02; if (r.on !== on) setLightOn(id, on); r.light.intensity = r.intensity * lamps * 1.15; }
    return sun;
  };
  S.setDoors = f => { for (const [id, d] of S.house.doors) setDoorOpen(d, f(id)); };
  S.setWindows = f => { for (const w of S.house.windows.values()) { const u = w.inner.userData; u.baseX ??= w.inner.position.x; w.inner.position.x = u.baseX + (w.width / 2) * f; } };
  S.setGarden = f => { garden.visible = f > 0.01; garden.position.y = -4.2 * (1 - f); };
  S.setPerson = on => { people.visible = on; };
  S.walkDoor = () => walkDoor;
  S.tick = dt => { if (garden.visible) mixG.update(dt); if (people.visible) mixP.update(dt); tickFurniture(S.furniture.items, dt); };
  await S.build(layout);
  return S;
}
