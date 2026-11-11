# Layout schema v1

One JSON object describes a whole house. The sample is `docs/phase-1-foundation/manifests/sample/2bhk.json` (copied to `public/samples/2bhk.json`). The 3D scene is a pure function of it plus the model catalog.

```jsonc
{
  "version": 1,
  "name": "Sample 2BHK, Bengaluru (about 1000 sq ft)",
  "units": "m",
  "northDeg": 0,
  "location": { "label": "Bengaluru", "lat": 12.9716, "lon": 77.5946, "utcOffsetMin": 330 },
  "defaults": { "wallHeight": 3.0, "extT": 0.23, "intT": 0.115, "doorHeight": 2.1 },
  "plan": { "image": "/samples/2bhk-plan.png", "pxPerM": 80, "originPx": [80, 80] },
  "spawn": { "x": 6.4, "y": 10.4, "yawDeg": 0 },
  "walls":    [ { "id": "W1", "a": [0, 0], "b": [4, 0], "t": 0.23 } ],
  "openings": [ { "id": "D1", "wall": "W7", "kind": "door", "offset": 1.1, "width": 1.2, "height": 2.1, "sill": 0,
                  "hinge": "end", "swingInto": "R5", "label": "Main door" } ],
  "rooms":    [ { "id": "R1", "name": "Master Bedroom", "poly": [[0,0],[4,0],[4,4],[0,4]], "floor": "wood" } ],
  "lights":   [ { "id": "L1", "room": "R1", "x": 2.0, "y": 3.2, "h": 2.55, "intensity": 20, "color": "#ffd6a0",
                  "on": true, "switch": { "wall": "W10", "offset": 2.7 } } ],
  "furniture":[ { "id": "F5", "type": "sofa", "x": 1.4, "y": 6.9, "elev": 0, "rot": [0, 180, 0], "scale": [1, 1, 1] },
                { "id": "F38", "type": "prim_sphere", "x": 2.5, "y": 8.0, "elev": 0, "rot": [0, 0, 0], "scale": [1, 1, 1], "material": "marble" } ]
}
```

## Field rules
| Field | Rule |
|---|---|
| `walls[].a`, `b` | Centreline endpoints in plan metres. Length at least 0.3 m. |
| `walls[].t` | Thickness, 0.08 to 0.4. |
| `openings[].kind` | `door`, `window` or `opening`. |
| `openings[].offset` | Distance from wall start `a` to the opening centre, along the wall. |
| `openings[].width`, `height`, `sill` | Metres. Doors and openings: sill 0. Windows default sill 0.9, height 1.2. Doors at least 0.7 wide (the player is 0.6 wide and the door model's jambs and leaf take about 0.14). |
| openings on one wall | Must not overlap and must stay 0.05 m clear of both wall ends. |
| `openings[].hinge` | Doors only: `start` or `end`. |
| `openings[].swingInto` | Doors only: room id the leaf swings into. |
| `rooms[].poly` | Polygon on centrelines, any winding, area over 0.5 square metres. |
| `rooms[].floor` | `wood`, `tileLarge`, `tileSmall` or `tileMatte`. |
| `lights[]` | Ceiling light: `ceiling_light` model at the ceiling at (x, y), PointLight at height `h`. Optional `switch` on a wall at `offset`. |
| `furniture[].type` | A `type` from `public/models/catalog.json`, or `prim_cube`, `prim_sphere`, `prim_cylinder`. |
| `furniture[].x`, `y`, `elev` | Footprint bottom centre in plan metres; `elev` is height above floor. Ceiling items use `elev` = wall height and hang from it. |
| `furniture[].rot` | Degrees `[rx, ry, rz]`, Euler order `YXZ`. |
| `furniture[].scale` | `[sx, sy, sz]`, 0.25 to 3. Items with moving parts only scale uniformly. |
| `furniture[].material` | Primitives only: `wood`, `marble`, `metal`, `glass`, `fabric`, `terracotta`. |
| `furniture[].state` | Optional runtime state saved with the layout: `{ on?, parts?: { name: true } }`. |

## validateLayout(layout, catalog) contract
Returns `{ ok, errors[], warnings[] }`. Errors block building the 3D scene and show in the status bar. Check: version 1, unique ids, references resolve (`opening.wall`, `opening.swingInto`, `light.room`, `light.switch.wall`, furniture `type` in catalog or primitives), opening fit rules, numeric ranges, room areas, primitive materials. Warnings: furniture outside every room, light outside its room.
