---
description: Screenshot one camera preset of the sample house
argument-hint: <preset> [HH:MM]  e.g. living 19:30
---
With the chrome-devtools MCP, open `http://localhost:5173/?layout=sample&debug=1&view=$1&t=$2` (drop `&t=` if no time given). Wait for `window.__app?.ready === true`, take one 1280x800 screenshot, and describe what is visible in two lines. Flag anything that looks wrong: black or missing textures, z-fighting, walls in wrong places, floating furniture, blown-out lighting.
