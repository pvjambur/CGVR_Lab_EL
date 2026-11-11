# Glossary

Use these words in code, UI copy and commit messages.

## Building and plan terms
| Term | Meaning in PlanWalk |
|---|---|
| 2BHK | Indian flat type: 2 Bedrooms, a Hall (living room) and a Kitchen. The sample is a 2BHK of about 1000 sq ft. |
| Centreline | The line through the middle of a wall's thickness. Wall endpoints `a`, `b` are on it. |
| Exterior / interior wall | 230 mm (9 inch brick) and 115 mm (4.5 inch brick) thick. |
| Opening | A gap in a wall: `door`, `window` or `opening` (doorless gap like the kitchen arch). |
| Offset | Distance along the wall from `a` to the centre of an opening. |
| Sill | Wall part below a window. `sill` is also the window's bottom height (0.9 m typical). |
| Lintel | Wall part above a door or window. |
| Jamb | Vertical side of a door frame. Jambs and the open leaf make the clear gap narrower than the opening. |
| Leaf | The moving panel of a door. |
| Hinge side | `start` or `end`: the opening edge nearer wall point `a` or `b` that carries the hinges. |
| Swing into | The room a door opens into. |
| Clear gap | Usable width of an open doorway between the far jamb and the open leaf. A 1.0 m door has about 0.864 m. |
| Room polygon | Room outline on wall centrelines, used for floors, ceilings, labels and "which room am I in". |

## Graphics and VR terms
| Term | Meaning |
|---|---|
| Homogeneous coordinates | Adding w = 1 to points so translation becomes a 4x4 matrix multiply. |
| T, R, S | Translation, rotation and scale matrices. Furniture uses M = T x Ry x Rx x S (Euler order YXZ). |
| Pivot | The point a part rotates about. For model parts it is the part node's origin (the hinge). |
| Scene graph / hierarchy | Parent-child transforms. A door leaf is a child of its frame; a fridge door is a child of the fridge. |
| PBR | Physically based rendering. All materials are MeshStandardMaterial (roughness, metalness). |
| Shadow map | Depth image from the sun used to decide what is in shadow. |
| Tone mapping | Mapping HDR light to screen colours (ACES Filmic here). |
| Capsule | The walking player's collision shape: a cylinder with hemispherical ends, radius 0.30 m. |
| Octree | Space partition of triangles used for fast capsule collision while walking. |
| AABB / OBB | Axis-aligned / oriented bounding box. The fit test uses OBBs (they rotate with the object). |
| SAT | Separating axis theorem: two OBBs do not touch if some axis separates them. |
| Raycast | Shooting a ray from the camera centre to find what the crosshair is on. |
| glTF / GLB | Standard 3D file format (GLB is the single-file binary form). Models and AR exports use it. |
| USDZ | Apple's AR format; model-viewer generates it on the fly for iPhone Quick Look. |
| WebXR | Browser API for AR/VR sessions. Android Chrome uses it for AR. |
| model-viewer | Google web component that shows a GLB and launches AR on phones. |
| PWA | Progressive web app: installable from the browser, works offline after first load. |

## Project terms
| Term | Meaning |
|---|---|
| Layout | The JSON describing one house (schema v1). The single source of truth. |
| Catalog | `public/models/catalog.json`: every furniture and door model with size, parts and motions. |
| Part | A named moving node inside a model (doorLeft, drawer, cover...). |
| Motion | How a part moves: `hinge` (axis, angle), `slide` (axis, distance), `swivel`, or `static`. |
| Fit test | The furniture-versus-room collision check with red/green feedback. |
| Smoke test | `npm run smoke:pN`: automated end-of-phase check in real Chrome. |
| `window.__app` | Debug API that tests and the chrome-devtools MCP use to drive and inspect the app. |
