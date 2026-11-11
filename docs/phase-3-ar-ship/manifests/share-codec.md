# Share codec (layout to URL and back)

Measured on the furnished sample (37 items): lz-string encoded 1284 characters, full URL about 1330 characters, which makes a version-26 QR code (121 modules). That scans reliably off a laptop screen when drawn at least 420 px wide with error correction L.

## Encode

1. Round every number to 2 decimals (centimetres). Angles to whole degrees.
2. Build the compact object below. Arrays only, no ids, no labels, no plan image.
3. `LZString.compressToEncodedURIComponent(JSON.stringify(compact))`.
4. URL: `${location.origin}/ar.html#L=${encoded}`. Use the hash, not a query string, so the data never hits a server log.

```text
{
  v: 1,
  nm: layout.name (max 40 chars),
  n: northDeg,
  g: [lat, lon, utcOffsetMin],
  d: [wallHeight],
  s: [spawn.x, spawn.y, spawn.yawDeg],
  w: [[ax, ay, bx, by, t], ...],                                  // wall index = position in this array
  o: [[wallIndex, kind, offset, width, height, sill, hingeEnd, swingRoomIndex], ...]
       // kind: 0 door, 1 window, 2 opening ; hingeEnd: 1 for 'end' else 0 ; swingRoomIndex -1 if none
  r: [[name, floor, x1, y1, x2, y2, ...], ...]                     // floor: 0 wood, 1 tileSmall, 2 tileLarge, 3 tileMatte
  l: [[roomIndex, x, y, h, intensity, 'rrggbb', on, switchWallIndex, switchOffset], ...]   // switchWallIndex -1 if none
  f: [[typeIndex, x, y, elev, rx, ry, rz, flag, ...], ...]  // flag 0: nothing follows; +1: sx, sy, sz follow; +2: materialIndex follows (after the scale if both)
}
```

`typeIndex`: position in `public/models/catalog.json` items, followed by `prim_cube`, `prim_sphere`, `prim_cylinder`. `materialIndex`: wood, marble, metal, glass, fabric, terracotta. Part states and on/off states are not encoded (the phone shows a clean house).

## Decode

Reverse the mapping and regenerate ids in array order: walls `W1..`, rooms `R1..`, lights `L1..`, furniture `F1..`, openings numbered per kind in array order (`D1..` for doors, `N1..` for windows, `O1..` for openings). The sample's ids come back identical. Door labels become "Door D1" and so on. Then run `validateLayout`; if it fails, show the error on the phone page.

## Tests (tests/codec.test.js)

1. Round trip of the sample: decoded layout equals the original after dropping labels, plan and rounding.
2. Encoded length of the sample under 1400 characters.
3. A layout with 30 extra furniture items still encodes under 2000 characters (QR version stays scannable). Above 2000, the AR tab shows a warning and offers the demo model link and GLB download instead.
