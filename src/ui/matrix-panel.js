// Live matrix panel per matrix-panel-notes.md: 4x4 display, T/R/S decomposition,
// worked point, explicit T*Ry*Rx*S apply form, 1.2 s animate.
import * as THREE from 'three';
import { settlePiece } from '../core/geometry.js';

const FMT4 = v => v.toFixed(2).padStart(7);

function e(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}

function numInput(val, step = 0.01) {
  const inp = document.createElement('input');
  inp.type = 'number'; inp.step = step; inp.value = val.toFixed(3);
  inp.className = 'input pw-num text-[11px]';
  return inp;
}

// Build the 4x4 table once; update() patches the text nodes.
function buildMatrixTable() {
  const tbl = document.createElement('table');
  tbl.className = 'w-full border-collapse text-[10px] pw-num leading-5 select-text';
  const cells = [];
  for (let r = 0; r < 4; r++) {
    const tr = document.createElement('tr');
    cells[r] = [];
    for (let c = 0; c < 4; c++) {
      const td = document.createElement('td');
      td.className = 'px-0.5 text-right tabular-nums ' + (
        r === 3 ? 'text-muted-foreground' :
        c === 3 ? 'text-[var(--primary)]' : 'text-foreground'
      );
      td.textContent = ' 0.00';
      cells[r][c] = td;
      tr.appendChild(td);
    }
    tbl.appendChild(tr);
  }

  function update(m) {
    // m.elements is column-major; row r, col c → elements[c*4+r]
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      cells[r][c].textContent = FMT4(m.elements[c * 4 + r]);
    }
  }
  return { node: tbl, update };
}

export function mountMatrixPanel(container, { getObject, size, onCommit }) {
  container.innerHTML = '';
  const wrap = e('div', 'card');
  const hdr = e('header', ''); hdr.appendChild(e('h2', '', 'Matrix'));
  const sec = e('section', 'flex flex-col gap-3');

  // 4x4 table
  const { node: matTbl, update: updateTbl } = buildMatrixTable();
  const caption = e('p', 'text-[10px] text-muted-foreground leading-tight', 'Homogeneous 4×4: rotation and scale in the 3×3 block, translation in the last column.');

  // T/R/S row
  const trsEl = e('p', 'pw-num text-[10px] text-foreground leading-5', '');

  // Worked point
  const wpEl = e('p', 'pw-num text-[10px] text-foreground leading-5', '');

  sec.appendChild(matTbl);
  sec.appendChild(caption);
  sec.appendChild(trsEl);
  sec.appendChild(wpEl);

  // ── Apply form ───────────────────────────────────────────────────────────────
  const form = e('div', 'flex flex-col gap-2');
  form.appendChild(e('div', 'text-[11px] font-medium', 'Apply M = T × Ry × Rx × S'));

  const fields = {};
  const fnames = ['tx', 'ty', 'elev', 'ry', 'rx', 's'];
  const labels = ['X', 'Y (plan)', 'Elev', 'Ry°', 'Rx°', 'Scale'];
  const defaults = () => {
    const o = getObject?.();
    return o ? [
      +o.position.x.toFixed(3), +o.position.z.toFixed(3), +o.position.y.toFixed(3),
      +THREE.MathUtils.radToDeg(o.rotation.y).toFixed(1),
      +THREE.MathUtils.radToDeg(o.rotation.x).toFixed(1),
      +o.scale.x.toFixed(3),
    ] : [0, 0, 0, 0, 0, 1];
  };

  const grid = e('div', 'grid grid-cols-3 gap-1');
  fnames.forEach((name, i) => {
    const wrap2 = e('div', 'flex flex-col gap-0.5');
    wrap2.appendChild(e('label', 'text-[10px] text-muted-foreground', labels[i]));
    fields[name] = numInput(0, name === 's' ? 0.05 : 0.01);
    wrap2.appendChild(fields[name]);
    grid.appendChild(wrap2);
  });
  form.appendChild(grid);

  const btnRow = e('div', 'flex gap-1');

  const applyBtn = document.createElement('button');
  applyBtn.className = 'btn flex-1'; applyBtn.setAttribute('data-size', 'sm'); applyBtn.setAttribute('data-variant', 'outline');
  applyBtn.textContent = 'Apply';

  const animBtn = document.createElement('button');
  animBtn.className = 'btn flex-1'; animBtn.setAttribute('data-size', 'sm'); animBtn.setAttribute('data-variant', 'ghost');
  animBtn.textContent = 'Animate to';

  btnRow.appendChild(applyBtn); btnRow.appendChild(animBtn);
  form.appendChild(btnRow);
  sec.appendChild(e('hr', 'border-border'));
  sec.appendChild(form);

  wrap.appendChild(hdr); wrap.appendChild(sec);
  container.appendChild(wrap);

  function readForm() {
    return {
      tx: +fields.tx.value, ty: +fields.ty.value, elev: +fields.elev.value,
      ry: +fields.ry.value, rx: +fields.rx.value, s: +fields.s.value,
    };
  }

  function applyForm(o) {
    const { tx, ty, elev, ry, rx, s } = readForm();
    const T  = new THREE.Matrix4().makeTranslation(tx, elev, ty);
    const Ry = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(ry));
    const Rx = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(rx));
    const S  = new THREE.Matrix4().makeScale(s, s, s);
    const M  = new THREE.Matrix4().multiplyMatrices(T, Ry).multiply(Rx).multiply(S);
    M.decompose(o.position, o.quaternion, o.scale);
    o.rotation.setFromQuaternion(o.quaternion, 'YXZ');
    o.rotation.order = 'YXZ';
    if (size) settlePiece(o, size);
    o.updateMatrix();
  }

  applyBtn.addEventListener('click', () => {
    const o = getObject?.(); if (!o) return;
    applyForm(o);
    onCommit?.(() => {});
  });

  animBtn.addEventListener('click', () => {
    const o = getObject?.(); if (!o) return;
    const f = readForm();
    const startPos = o.position.clone(), startQuat = o.quaternion.clone(), startScale = o.scale.clone();
    const tmpObj = new THREE.Object3D();
    applyForm(tmpObj);
    const endPos = tmpObj.position.clone(), endQuat = tmpObj.quaternion.clone(), endScale = tmpObj.scale.clone();
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / 1200);
      o.position.lerpVectors(startPos, endPos, t);
      o.quaternion.slerpQuaternions(startQuat, endQuat, t);
      o.scale.lerpVectors(startScale, endScale, t);
      o.rotation.setFromQuaternion(o.quaternion, 'YXZ'); o.rotation.order = 'YXZ';
      o.updateMatrix();
      update(o);
      if (t < 1) requestAnimationFrame(tick);
      else onCommit?.(() => {});
    };
    requestAnimationFrame(tick);
  });

  function update(object) {
    if (!object) return;
    object.updateMatrix();
    updateTbl(object.matrix);

    const p = object.position, r = object.rotation, s2 = object.scale;
    trsEl.textContent =
      `T = (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})  ` +
      `R = (${THREE.MathUtils.radToDeg(r.x).toFixed(1)}, ${THREE.MathUtils.radToDeg(r.y).toFixed(1)}, ${THREE.MathUtils.radToDeg(r.z).toFixed(1)})°  ` +
      `S = (${s2.x.toFixed(2)}, ${s2.y.toFixed(2)}, ${s2.z.toFixed(2)})`;

    if (size) {
      const [w, , d] = size;
      const lp = new THREE.Vector4(w / 2, 0, d / 2, 1).applyMatrix4(object.matrix);
      wpEl.textContent = `p=[${(w/2).toFixed(2)}, 0, ${(d/2).toFixed(2)}, 1]  M×p=[${lp.x.toFixed(2)}, ${lp.y.toFixed(2)}, ${lp.z.toFixed(2)}, 1]`;
    }

    // Sync form to live object
    const defs = defaults();
    fnames.forEach((n, i) => { fields[n].value = defs[i]; });
  }

  // Initial render
  const initObj = getObject?.();
  if (initObj) update(initObj);

  return { update };
}
