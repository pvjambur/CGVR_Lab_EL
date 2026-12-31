// Rectangular holes cut out of floors, ceilings and slabs (where stairs pass through).
const EPS = 1e-6;
const uniq = a => [...a].sort((p, q) => p - q).filter((v, i, s) => !i || v - s[i - 1] > EPS);
export const boxOf = quad => ({ x0: Math.min(...quad.map(p => p[0])), x1: Math.max(...quad.map(p => p[0])), y0: Math.min(...quad.map(p => p[1])), y1: Math.max(...quad.map(p => p[1])) });

// Rectangles covering the part of the plane where inside(x, y) holds and no hole lies.
export function cutRects(xs, ys, inside, holes) {
  const H = holes.map(boxOf), X = uniq([...xs, ...H.flatMap(h => [h.x0, h.x1])]), Y = uniq([...ys, ...H.flatMap(h => [h.y0, h.y1])]), out = [];
  for (let r = 0; r + 1 < Y.length; r++) {
    let run = null; const y = (Y[r] + Y[r + 1]) / 2;
    for (let c = 0; c + 1 < X.length; c++) {
      const x = (X[c] + X[c + 1]) / 2, ok = inside(x, y) && !H.some(h => x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1);
      if (ok && run) run.x1 = X[c + 1]; else if (ok) { run = { x0: X[c], x1: X[c + 1], y0: Y[r], y1: Y[r + 1] }; out.push(run); } else run = null;
    }
  }
  return out;
}
export const touches = (poly, quad) => { const a = boxOf(poly), b = boxOf(quad); return a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS; };
