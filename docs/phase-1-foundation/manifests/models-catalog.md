# Models catalog (public/models/catalog.json)

`catalog.json` is produced by `tools/assets/build-models.mjs` and is the single source for furniture types, labels, sizes, moving parts and toggles. The verified copy is `docs/phase-1-foundation/manifests/models/catalog.json`. Never hand-edit it; change `asset-manifest.json` and rebuild.

## Entry format
```jsonc
{
  "type": "fridge",                 // layout furniture type
  "label": "Fridge (double door)",  // UI name
  "category": "Kitchen",            // Living, Dining, Bedroom, Kitchen, Bathroom, Lighting, Decor, Structure
  "file": "fridge.glb",
  "source": "kitchenFridgeLarge",   // original Kenney file
  "size": [0.8, 1.8, 0.7],          // W x H x D metres, = collider and fit-test box
  "scale": [1.5385, 1.9565, 1.7261], // scale baked from the Kenney original (for the report)
  "bytes": 22240,
  "parts": [ {"name": "doorLeft", "pivot": [-0.359, 0.959, 0.275], "size": [0.297, 1.578, 0.144], "motion": {"kind": "hinge", "axis": "y", "angleDeg": -100}}, ... ],
  "mount": "floor",                 // or "ceiling" (origin at the top centre; place with elev = wall height)
  "light": null,                    // lamps: { "y": fraction of height, "intensity", "color" }
  "spin": false,                    // ceiling fan
  "screen": false,                  // TV
  "noCollide": false,               // rug
  "native": false                   // doors: scaled per opening at runtime by door-model.js
}
```

## Types (28) and what they do

| Type | Label | Size W x H x D (m) | Category | Interaction |
|---|---|---|---|---|
| sofa | Sofa (3 seat) | 2.10 x 0.82 x 0.95 | Living | grab, fit test |
| armchair | Armchair | 0.90 x 0.85 x 0.80 | Living | grab |
| coffee_table | Coffee table | 1.00 x 0.42 x 0.60 | Living | grab |
| tv_unit | TV unit | 1.80 x 0.50 x 0.45 | Living | doorLeft, doorRight |
| tv | Television | 1.25 x 0.83 x 0.23 | Living | toggle screen glow |
| rug | Rug | 2.00 x 0.01 x 1.40 | Living | no collision |
| dining_table | Dining table | 1.50 x 0.75 x 0.90 | Dining | grab |
| dining_chair | Dining chair | 0.45 x 0.90 x 0.45 | Dining | grab |
| bed_double | Double bed | 1.60 x 0.75 x 2.05 | Bedroom | grab |
| bed_single | Single bed | 0.95 x 0.75 x 2.00 | Bedroom | grab |
| wardrobe | Wardrobe | 1.20 x 2.10 x 0.60 | Bedroom | doorLeft, doorRight |
| side_table | Bedside table | 0.50 x 0.55 x 0.40 | Bedroom | drawerLeft, drawerRight |
| desk | Study desk | 1.20 x 0.75 x 0.60 | Bedroom | drawer |
| desk_chair | Desk chair | 0.60 x 1.05 x 0.60 | Bedroom | chair swivel |
| fridge | Fridge (double door) | 0.80 x 1.80 x 0.70 | Kitchen | doorLeft, doorRight |
| kitchen_cabinet | Kitchen cabinet | 0.60 x 0.85 x 0.60 | Kitchen | door |
| kitchen_sink | Kitchen sink | 0.60 x 0.93 x 0.60 | Kitchen | door |
| stove | Stove with oven | 0.60 x 0.85 x 0.60 | Kitchen | oven door drops (hinge x) |
| washer | Washing machine | 0.60 x 0.85 x 0.60 | Kitchen | washerDoor |
| toilet | Toilet | 0.40 x 0.78 x 0.65 | Bathroom | cover lifts (hinge x) |
| bathroom_sink | Wash basin | 0.50 x 0.85 x 0.45 | Bathroom | grab |
| floor_lamp | Floor lamp | 0.28 x 1.60 x 0.33 | Lighting | toggle light (8 cd) |
| table_lamp | Table lamp | 0.24 x 0.50 x 0.28 | Lighting | toggle light (4 cd) |
| ceiling_light | Ceiling light | 0.21 x 0.40 x 0.21 | Lighting | fixture for layout lights (switch) |
| ceiling_fan | Ceiling fan | 1.20 x 0.35 x 1.39 | Lighting | toggle spin |
| plant | Potted plant | 0.36 x 1.10 x 0.41 | Decor | grab |
| door_interior | Interior door | native 0.486 x 1.01 x 0.113 | Structure | house doors (scaled per opening) |
| door_main | Main door | native 0.486 x 1.01 x 0.113 | Structure | house main door |

## Primitives (generated, for lab experiment 1)
| Type | Geometry | Size | Default material |
|---|---|---|---|
| prim_cube | BoxGeometry(0.5, 0.5, 0.5) | 0.5 x 0.5 x 0.5 | wood |
| prim_sphere | SphereGeometry(0.3, 48, 24) | 0.6 x 0.6 x 0.6 | marble |
| prim_cylinder | CylinderGeometry(0.25, 0.25, 0.7, 48) | 0.5 x 0.7 x 0.5 | metal |

Primitive materials (MeshStandardMaterial):
| Key | color | roughness | metalness | extra |
|---|---|---|---|---|
| wood | map: procedural planks (from materials.js) | 0.55 | 0 | |
| marble | #e8e4dc with a procedural vein CanvasTexture | 0.15 | 0 | |
| metal | #b8bcc2 | 0.25 | 1.0 | |
| glass | #cfe3ee | 0.05 | 0 | transparent, opacity 0.35, depthWrite false |
| fabric | #5f6f7e | 0.95 | 0 | |
| terracotta | #b5653f | 0.85 | 0 | |
