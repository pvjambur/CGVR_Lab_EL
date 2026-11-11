# Controls and constants (use exactly)

## Walk mode keys
| Key | Action |
|---|---|
| W / Up, S / Down, A / Left, D / Right | move |
| Shift (hold) | faster |
| Mouse | look (PointerLockControls) |
| E or left click | interact with the target |
| G | pick up / drop the targeted floor item |
| R | rotate the carried item 90 degrees |
| T | stand the carried item upright / lay flat |
| I | info card for the target |
| M | minimap on / off |
| Esc | cancel carrying, or release the pointer |

## Design mode keys
| Key | Action |
|---|---|
| T / R / S | gizmo translate / rotate / scale |
| Q | local or world space |
| G | snapping on or off |
| F | fit test on or off |
| U | stand upright or lay flat |
| C | centre in the nearest doorway |
| Ctrl+D | duplicate |
| Delete / Backspace | delete |
| Esc | deselect |
| Ctrl+Z / Ctrl+Shift+Z | undo / redo |

Key handlers ignore events whose target is an input, select or textarea.

## Walk constants
```text
EYE_HEIGHT         1.6 m
CAPSULE_RADIUS     0.30 m
CAPSULE_START_Y    0.35 m   (bottom of the capsule at 0.05 m)
CAPSULE_END_Y      1.40 m
WALK_SPEED         1.6 m/s
FAST_SPEED         3.2 m/s
ACCEL_DAMPING      10 per second  (velocity += (target - velocity) * min(1, 10 * dt))
SUBSTEPS           5 per frame, dt clamped to 0.05 s first
RESOLVE_PASSES     2 per substep per octree
INTERACT_DISTANCE  2.2 m
DOOR_ANIM_MS       450
PART_ANIM_MS       350
WINDOW_ANIM_MS     350
CARRY_DISTANCE     1.4 m in front of the eye, at the item's floor height
CARRY_FIT_HZ       15
PITCH_LIMIT        85 degrees
FAN_SPEED          4.0 rad/s
```

## Design constants
```text
SNAP_TRANSLATE        0.05 m
SNAP_ROTATE           15 degrees
SNAP_SCALE            0.05
SCALE_RANGE           0.25 to 3
FIT_THROTTLE          15 Hz while dragging
FIT_CLEARANCE_SEARCH  binary search 0 to 0.10 m, 7 iterations
DUPLICATE_OFFSET      0.3 m
```
