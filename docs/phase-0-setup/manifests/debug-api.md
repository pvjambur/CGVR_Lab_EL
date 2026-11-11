# Debug API, URL parameters and DOM hooks

The smoke tests (`tests/smoke/checks.mjs`) and the chrome-devtools MCP rely on these exact names. Add each function in the phase that builds its feature; leave unbuilt ones absent (not stubbed).

## URL parameters (parsed once by `src/core/url.js`)
| Param | Values | Effect |
|---|---|---|
| `layout` | `sample`, `saved`, `empty` | Which layout loads. Default `saved` if localStorage has one, else `sample`. |
| `mode` | `plan`, `design`, `walk`, `ar` | Starting tab. Default `design`. |
| `view` | preset name | Camera preset after load (Design camera). |
| `t` | `HH:MM` | Sun time. Default `10:00`. |
| `debug` | `1` | fps and draw calls in the status bar. |
| `demo` | `1` | Demo mode (Phase 3). |

## window.__app (synchronous unless marked async; returns JSON-safe values)

| Function | Phase | Returns / does |
|---|---|---|
| `ready` | 0 | `true` after the first frame of the loaded layout with all its models |
| `version` | 1 | package version |
| `stats()` | 0 | `{ fps, calls, triangles, geometries, textures }` (calls include the shadow pass) |
| `mode(name?)` | 1 | get or set mode |
| `view(preset)` | 1 | apply instantly; returns preset names if unknown |
| `layout()` | 1 | deep copy of the layout |
| `load(nameOrObject)` async | 1 | `'sample'`, `'empty'` or a layout object |
| `validate()` | 1 | validateLayout result |
| `assets()` | 1 | `{ catalog, loaded, failed: [types] }` (types needed by the layout) |
| `sun(hhmm)` | 1 | `{ altitudeDeg, azimuthDeg, isDay }` |
| `doors()` | 1 | `[{ id, open }]` |
| `plan.stats()` | 1 | `{ walls, openings, rooms }` as seen by the plan editor |
| `walk.teleport(x, y, yawDeg, pitchDeg = 0)` | 2 | place the player (plan coords) |
| `walk.pos()` | 2 | `{ x, y, yawDeg, pitchDeg }` |
| `walk.move(forward, right, seconds)` async | 2 | simulate held keys (-1..1) at a fixed 60 Hz; resolves to final pos |
| `walk.grab(id)` | 2 | pick up a floor item in front of the player: `{ ok, reason? }` |
| `walk.drop()` | 2 | `{ ok, blockers }`; on red it refuses and keeps carrying |
| `target()` | 2 | `{ kind, id, part?, label, distance }` or null |
| `interact()` | 2 | same as E: `{ did, kind, id, part?, state }` |
| `door(id, open)` async | 2 | resolves after the animation and collider rebuild |
| `lights()` / `light(id, on)` | 2 | `[{ id, on, intensity }]` / set |
| `parts(id)` / `part(id, name, open)` async | 2 | `[{ name, motion, open }]` / animate a part |
| `toggle(id)` | 2 | lamps, TV, fans: `{ on }` |
| `windows()` / `window(id, open)` async | 2 | sliding windows |
| `add(type, { x, y, elev?, rot?, scale?, material? })` | 2 | new furniture id |
| `select(id or null)` | 2 | |
| `transform(id, { x, y, elev, rot, scale })` | 2 | partial update, one undo step |
| `matrix(id)` | 2 | `{ elements: number[16] column-major, T, Rdeg, S }` |
| `material(id, key)` | 2 | primitives: set and return the material key |
| `fit(id)` | 2 | `{ ok, blockers: [ids], clearance }` |
| `upright(id)` | 2 | tilt 90 degrees about local x, keep centre, rest on floor |
| `centreInDoorway(id, doorId)` | 2 | yaw so the long axis crosses the wall, centre in the door's clear gap |
| `shareUrl()` | 3 | AR link encoded in the QR |
| `exportGLB(scale)` async | 3 | byte length (no download) |

## DOM hooks
| Selector | Where |
|---|---|
| `canvas#viewport` | main 3D canvas |
| `[data-error]` | error card on `ar.html` |
| `[data-demo-card]` | demo step card |
| `[data-mode-tab="plan|design|walk|ar"]` | top bar tabs |
