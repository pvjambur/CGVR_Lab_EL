# Product brief

## One line
PlanWalk turns a builder's 2D floor plan into a furnished house you can walk through, interact with and check, on a laptop and on a phone in AR.

## Who it is for and why
A family buying a flat in Bengaluru gets a brochure floor plan and nothing else. From that plan they cannot judge how big a bedroom feels, which rooms get morning light, or whether their 2.1 m sofa will get through a 1.0 m bedroom door. Existing tools (Planner 5D, Houzz) convert plans into 3D viewers. PlanWalk is a checker: it answers practical questions with physics and simulation, and lets you touch everything in the house.

## Course context
RVCE CGVR Lab, Part B open-ended project. Rubric: design and development 20, presentation of the working model 20, viva 10. Part B experiments that must be visibly covered:
1. Virtual objects (cube, sphere, cylinder) with materials for a realistic look.
2. Movement through translation, rotation and scaling via transformation matrices.
3. Collision detection between objects with a reaction (bounce, stop, colour change).
Plus the case study: a VR or 360-degree experience built with VR tools.

## How each requirement shows up in the app

| Requirement | Where in PlanWalk |
|---|---|
| Exp 1: primitives + materials | Primitives catalog group: cube, sphere, cylinder with six PBR materials (wood, marble, metal, glass, fabric, terracotta), switchable live. Floors use procedural wood and tile. All furniture uses PBR materials. |
| Exp 2: transformation matrices | Design mode gizmo plus the live 4x4 matrix panel, a worked point transform, and an "Apply matrix" form that builds T x Ry x Rx x S explicitly, with "Animate" to interpolate between poses. Every hinge and drawer is a transform on a child node. |
| Exp 3: collision + reaction | Walk mode: walls, closed doors and furniture stop you (capsule vs octree). Fit test and carrying furniture: red glow and refusal to drop on collision, green when clear (OBB vs OBB). |
| Unit V: hierarchies, kinematics, behaviour | Door leaves, fridge and wardrobe doors, oven door, drawers and lids are child nodes animated about their hinges; fans spin; lamps and TV toggle; switches drive room lights. |
| Unit IV: viewing, projections, visible surface | Orbit perspective, top view, first person; depth buffer; ceilings hidden from above but still casting shadows. |
| Unit II: input devices, events | Keyboard, mouse, pointer lock, touch on phone, AR hit testing on phone. |
| Case study: VR / 360 | First-person walkthrough on the laptop; AR tabletop and life-size modes on the phone. |

## Demo story (about 5 minutes)
1. Problem: brochure plan only; cannot judge space, light or fit.
2. Plan tab: calibrate on the 10 m line, trace two walls, place a door, then load the full traced layout.
3. Design tab: the furnished house appears (real beds, kitchen, fans, doors). Orbit.
4. Walk tab: walk in through the main door with WASD. Open the bedroom door with E, switch the light on, open the wardrobe and the fridge, turn on the fan.
5. Design tab: select the sofa, move and rotate it while the matrix panel updates; apply a matrix by hand; animate. Add a marble sphere and change it to glass.
6. Fit test: a sofa at the master bedroom door glows red ("Blocked by door D2 leaf and jamb"). Stand it upright: green, "Fits, 2 cm to spare".
7. Sun slider 8 am to 5 pm; then 7:30 pm with lights on.
8. AR: scan the QR with the phone, place the furnished house on the desk, then life size.

## Scope
Must work for the demo: everything above on Chrome desktop and one Android phone with ARCore.
Stretch: iPhone AR check, minimap, info card polish.
Out of scope (future work in the viva): automatic plan recognition from any image, multiple floors, evacuation simulation, haptics, cost estimation, multi-user editing.
