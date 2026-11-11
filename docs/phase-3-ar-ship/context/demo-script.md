# Demo script (5 minutes) and fallbacks

Open the deployed app with `?demo=1`. The step card bottom left shows the current step; press N to advance (it sets up the tab, camera and time for you).

| # | Time | You do | You say (short) |
|---|---|---|---|
| 1 | 0:00 | Title view, iso | "Buying a flat, you get a 2D brochure plan. You can't tell how big a room feels, which rooms get light, or whether your sofa will fit through the bedroom door. PlanWalk answers those." |
| 2 | 0:25 | Plan tab: calibrate on the 10 m line, draw two walls, drop a door, then Load sample | "The plan is calibrated in metres. Walls, doors and windows are data. Everything 3D is generated from this." |
| 3 | 1:05 | Design tab, orbit | "Walls are split around openings; the furniture and doors are real 3D models from an open CC0 library, scaled to real sizes by our pipeline; the sun is computed for Bengaluru's latitude." |
| 4 | 1:30 | Walk tab: E opens the main door, walk in; E on the bedroom door, the switch, the wardrobe and the fan; kitchen: fridge and oven; G to carry the armchair into a wall (red, refused) | "First-person walkthrough. The player is a capsule against an octree. Every door, drawer and lid is a child node rotating about its hinge. Carried furniture is collision-checked before you can put it down." |
| 5 | 2:30 | Design: select sofa, drag, rotate, Apply matrix, Animate; add a sphere, switch marble to glass to metal | "Every move is a 4x4 homogeneous matrix: translation in the last column, rotation and scale in the 3x3 block. Here I build T times R times S by hand. The primitives show PBR materials: roughness and metalness." |
| 6 | 3:15 | Fit test: press C to centre the sofa in the bedroom doorway: red, "Blocked by D2 leaf, D2 jamb". U to stand it upright: green, "Fits, 2 cm to spare" | "Oriented bounding boxes against every wall, jamb and door leaf. A 1 m door only leaves 86 cm once the door is open. The sofa fits only on its back, with 2 cm to spare." |
| 7 | 3:50 | Sun slider 8 am to 5 pm, then 7:30 pm and lights on | "Morning light in the master bedroom, evening light from the west window. At night the room lights take over." |
| 8 | 4:20 | AR tab, scan QR with phone, place on desk, switch to life size | "The phone rebuilds the same house from the link and places it on the table in AR." |
| 9 | 4:50 | Back to laptop | "Future work: automatic plan recognition, multiple floors, evacuation simulation." |

## Fallbacks
- Wi-Fi blocks Vercel: switch the laptop and phone to your hotspot.
- Phone AR fails: open `ar.html?demo=1` (hosted model). If that fails too, play the recorded AR clip.
- Pointer lock is blocked by the browser: click the canvas once more, or use the Design room presets to show the interior.
- Anything else: the full screen recording made at the end of Phase 3.

## Before you present
1. Charge the phone. Open the AR page once on the phone so the camera permission is already granted.
2. Clear localStorage on the demo laptop or press Reset to sample, so the layout is clean.
3. Zoom the browser to 100 percent, close other tabs, plug in the charger (GPU performance).
