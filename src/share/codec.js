// Compact layout codec: encodes a layout to a URL-safe string and back.
// Format spec: docs/phase-3-ar-ship/manifests/share-codec.md
import LZString from 'lz-string';
import { PRIMITIVE_TYPES, PRIMITIVE_MATERIALS } from '../core/schema.js';

const FLOOR = ['wood', 'tileSmall', 'tileLarge', 'tileMatte'];
const KIND  = ['door', 'window', 'opening'];
const MAT   = PRIMITIVE_MATERIALS; // ['wood','marble','metal','glass','fabric','terracotta']

function r2(n) { return Math.round(n * 100) / 100; }
function r0(n) { return Math.round(n); }

// catalogItems: catalog.items array (determines typeIndex order).
export function encodeLayout(layout, catalogItems) {
  const allTypes = [...catalogItems.map(i => i.type), ...PRIMITIVE_TYPES];
  const typeIdx  = new Map(allTypes.map((t, i) => [t, i]));
  const wallIdx  = new Map(layout.walls.map((w, i) => [w.id, i]));
  const roomIdx  = new Map(layout.rooms.map((r, i) => [r.id, i]));

  const w = layout.walls.map(w =>
    [r2(w.a[0]), r2(w.a[1]), r2(w.b[0]), r2(w.b[1]), r2(w.t)]
  );

  const o = layout.openings.map(op => [
    wallIdx.get(op.wall) ?? 0,
    KIND.indexOf(op.kind),
    r2(op.offset),
    r2(op.width),
    r2(op.height),
    r2(op.sill ?? 0),
    op.hinge === 'end' ? 1 : 0,
    op.swingInto ? (roomIdx.get(op.swingInto) ?? -1) : -1,
  ]);

  const r = layout.rooms.map(room => {
    const fi = FLOOR.indexOf(room.floor ?? 'wood');
    return [room.name ?? '', fi < 0 ? 0 : fi, ...room.poly.flatMap(p => [r2(p[0]), r2(p[1])])];
  });

  const l = layout.lights.map(lt => {
    const swWall = lt.switch ? (wallIdx.get(lt.switch.wall) ?? -1) : -1;
    const swOff  = lt.switch ? r2(lt.switch.offset) : 0;
    return [
      roomIdx.get(lt.room) ?? -1,
      r2(lt.x), r2(lt.y), r2(lt.h),
      r2(lt.intensity),
      (lt.color ?? '#ffffff').replace('#', ''),
      lt.on ? 1 : 0,
      swWall, swOff,
    ];
  });

  const f = layout.furniture.map(fi => {
    const tIdx = typeIdx.get(fi.type) ?? 0;
    const [rx, ry, rz] = fi.rot ?? [0, 0, 0];
    const hasScale = fi.scale && (fi.scale[0] !== 1 || fi.scale[1] !== 1 || fi.scale[2] !== 1);
    const matKey   = fi.state?.material;
    const hasMat   = !!(matKey && MAT.includes(matKey));
    const flag = (hasScale ? 1 : 0) | (hasMat ? 2 : 0);
    const row = [tIdx, r2(fi.x), r2(fi.y), r2(fi.elev ?? 0), r0(rx), r0(ry), r0(rz), flag];
    if (hasScale) row.push(r2(fi.scale[0]), r2(fi.scale[1]), r2(fi.scale[2]));
    if (hasMat)   row.push(MAT.indexOf(matKey));
    return row;
  });

  const compact = {
    v: 1,
    nm: (layout.name ?? '').slice(0, 40),
    n: r0(layout.northDeg ?? 0),
    g: [r2(layout.location?.lat ?? 0), r2(layout.location?.lon ?? 0), layout.location?.utcOffsetMin ?? 0],
    d: [r2(layout.defaults?.wallHeight ?? 3)],
    s: [r2(layout.spawn?.x ?? 0), r2(layout.spawn?.y ?? 0), r0(layout.spawn?.yawDeg ?? 0)],
    w, o, r, l, f,
  };
  const x = encodeExtras(layout);
  if (x) compact.x = x;

  return LZString.compressToEncodedURIComponent(JSON.stringify(compact));
}

export function decodeLayout(str, catalogItems) {
  const compact = JSON.parse(LZString.decompressFromEncodedURIComponent(str));
  if (!compact || compact.v !== 1) throw new Error('Unsupported codec version');

  const allTypes = [...catalogItems.map(i => i.type), ...PRIMITIVE_TYPES];

  const walls = compact.w.map((row, i) => ({
    id: 'W' + (i + 1), a: [row[0], row[1]], b: [row[2], row[3]], t: row[4],
  }));

  const rooms = compact.r.map((row, i) => {
    const pts = [];
    for (let j = 2; j < row.length; j += 2) pts.push([row[j], row[j + 1]]);
    return { id: 'R' + (i + 1), name: row[0], floor: FLOOR[row[1]] ?? 'wood', poly: pts };
  });

  const counts = { door: 0, window: 0, opening: 0 };
  const prefix = { door: 'D', window: 'N', opening: 'O' };
  const openings = compact.o.map(row => {
    const kind = KIND[row[1]] ?? 'door';
    counts[kind]++;
    const op = {
      id: prefix[kind] + counts[kind],
      wall: walls[row[0]]?.id ?? 'W1',
      kind,
      offset: row[2], width: row[3], height: row[4], sill: row[5],
    };
    if (kind === 'door') {
      op.hinge = row[6] === 1 ? 'end' : 'start';
      if (row[7] >= 0) op.swingInto = rooms[row[7]]?.id;
      op.label = 'Door ' + op.id;
    }
    return op;
  });

  const lights = compact.l.map((row, i) => {
    const lt = {
      id: 'L' + (i + 1),
      room: rooms[row[0]]?.id ?? 'R1',
      x: row[1], y: row[2], h: row[3],
      intensity: row[4],
      color: '#' + row[5],
      on: row[6] === 1,
    };
    if (row[7] >= 0) lt.switch = { wall: walls[row[7]]?.id ?? 'W1', offset: row[8] };
    return lt;
  });

  const furniture = compact.f.map((row, i) => {
    const fi = {
      id: 'F' + (i + 1),
      type: allTypes[row[0]] ?? 'prim_cube',
      x: row[1], y: row[2], elev: row[3],
      rot: [row[4], row[5], row[6]],
    };
    const flag = row[7];
    let idx = 8;
    if (flag & 1) { fi.scale = [row[idx], row[idx + 1], row[idx + 2]]; idx += 3; }
    if (flag & 2) { fi.state = { material: MAT[row[idx]] ?? 'wood' }; }
    return fi;
  });

  const out = {
    version: 1,
    name: compact.nm,
    units: 'm',
    northDeg: compact.n,
    location: { label: '', lat: compact.g[0], lon: compact.g[1], utcOffsetMin: compact.g[2] },
    defaults: { wallHeight: compact.d[0], extT: 0.23, intT: 0.115, doorHeight: 2.1 },
    plan: { image: null, pxPerM: 80, originPx: [0, 0] },
    spawn: { x: compact.s[0], y: compact.s[1], yawDeg: compact.s[2] },
    walls, openings, rooms, lights, furniture,
  };
  if (compact.x) decodeExtras(out, compact.x);
  return out;
}

// Optional appearance block (colours, roof). Indexed by position like the rest of the
// format; older links simply have no "x" and decode exactly as before.
function encodeExtras(layout) {
  const pick = (arr, key) => {
    const m = {};
    arr.forEach((it, i) => { if (it[key]) m[i] = it[key].replace('#', ''); });
    return Object.keys(m).length ? m : undefined;
  };
  const st = layout.style && Object.keys(layout.style).length ? layout.style : undefined;
  const x = {
    st, rf: layout.roof && Object.keys(layout.roof).length ? layout.roof : undefined,
    wc: pick(layout.walls, 'color'), rc: pick(layout.rooms, 'floorColor'),
    oc: pick(layout.openings, 'color'), fc: pick(layout.furniture, 'color'),
  };
  for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
  return Object.keys(x).length ? x : null;
}

function decodeExtras(l, x) {
  const put = (arr, map, key) => { for (const [i, c] of Object.entries(map || {})) if (arr[i]) arr[i][key] = '#' + c; };
  if (x.st) l.style = x.st;
  if (x.rf) l.roof = x.rf;
  put(l.walls, x.wc, 'color'); put(l.rooms, x.rc, 'floorColor');
  put(l.openings, x.oc, 'color'); put(l.furniture, x.fc, 'color');
}

export function shareUrl(layout, catalogItems, origin) {
  return `${origin ?? (typeof location !== 'undefined' ? location.origin : '')}/ar.html#L=${encodeLayout(layout, catalogItems)}`;
}
