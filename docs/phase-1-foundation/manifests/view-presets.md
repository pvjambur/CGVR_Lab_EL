# Camera presets (Design mode)

Let `b` be the bounding box of all wall endpoints in plan coords, centre `c = (cx, cy)`, size `(sx, sy)`, `k = max(sx, sy) / 10` (k = 1 for the sample).

| Preset | Camera position (world) | Target (world) | Notes |
|---|---|---|---|
| iso | (cx - 9k, 13k, cy + 12.5k) | (cx, 0, cy) | default view, ceilings ghosted |
| top | (cx, 16k + 4, cy + 0.01) | (cx, 0, cy) | the 0.01 offset keeps OrbitControls' default up and shows north at the top, unmirrored |
| front | (cx, 2.2, cy + sy / 2 + 9k) | (cx, 1.4, cy) | south elevation |
| room:`<id>` | (maxX - 0.4, 1.6, maxY - 0.4) of that room's bbox | (minX + 0.3 w, 1.0, minY + 0.3 h) | corner view across the room, ceilings visible |

Named aliases resolve to `room:<id>` by case-insensitive match on room name: `living` (contains "living"), `master` (contains "master"), `bedroom2` (contains "bedroom 2"), `kitchen`, `bath` (first room containing "bath"). The smoke test uses `iso`, `top`, `front`, `living`, `master`, `kitchen`.

Animate preset changes over 600 ms (ease in-out) on both camera position and OrbitControls target. `__app.view(name)` applies instantly (no animation) so screenshots are deterministic.

For the sample, `room:R5` (living) gives eye (7.1, 1.6, 8.6) looking at (2.25, 1.0, 5.5), and `room:R1` (master) gives eye (3.6, 1.6, 3.6) looking at (1.2, 1.0, 1.2). These match the reference renders closely.
