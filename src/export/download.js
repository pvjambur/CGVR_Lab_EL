// Saves drawings and models from the current layout as files.
import * as THREE from 'three';
import { layoutToDxf, facesToDxf } from './dxf.js';
import { blueprintPdf } from './blueprint.js';

export const fileName = (l, suffix) => (l.name || 'house').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') + suffix;
export function saveBlob(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const saveBlueprint = (l, ctx) => saveBlob(new Blob([Uint8Array.from(blueprintPdf(l, ctx), c => c.charCodeAt(0))], { type: 'application/pdf' }), fileName(l, '-blueprint.pdf'));
export const saveDxf = (l, ctx) => saveBlob(new Blob([layoutToDxf(l, ctx)], { type: 'application/dxf' }), fileName(l, '-plan.dxf'));

// World-space triangles of everything solid, tagged with a CAD layer.
export function collectFaces(house, furniture) {
  const out = [], v = new THREE.Vector3();
  const layerOf = o => {
    for (let p = o; p; p = p.parent) { const k = p.userData.interactive?.kind || p.userData.kind; if (k === 'wall') return 'WALLS_3D'; if (k === 'roof') return 'ROOF_3D'; if (k === 'floor') return 'FLOORS_3D'; if (k === 'door') return 'DOORS_3D'; if (k === 'window') return 'WINDOWS_3D'; if (k === 'ceiling' || k === 'switch') return null; }
    return null;
  };
  const walk = (root, fixed) => { root.updateMatrixWorld(true); root.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const layer = fixed || layerOf(o) || 'DOORS_3D'; if (o.userData.kind === 'ceiling') return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) out.push({ layer, p: [0, 1, 2].map(k => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld).toArray()) });
  }); };
  walk(house.group); walk(furniture.group, 'FURNITURE_3D');
  return out;
}
export const saveDxf3d = (l, house, furniture) => saveBlob(new Blob([facesToDxf(collectFaces(house, furniture))], { type: 'application/dxf' }), fileName(l, '-3d.dxf'));
