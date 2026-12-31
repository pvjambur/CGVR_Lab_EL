// Page text and markup. Figures come from the layout itself, never typed in by hand.
import { roomArea } from '../export/plan-drawing.js';

const APP = '/?app';
const ch = (i, id, vh, side, body) => `<section class="ch" id="${id}" data-ch="${i}" style="height:${vh}vh"><div class="ch-in"><div class="ch-copy ${side}">${body}</div></div></section>`;
const head = (label, title, text) => `<p class="label">${label}</p><h2 class="display">${title}</h2><p>${text}</p>`;

export const FINISH_LIST = [['plaster', 'Plaster'], ['brick', 'Exposed brick'], ['stone', 'Stone'], ['metal', 'Metal sheet'], ['inside', 'Inside: wood, tile, wallpaper']];

export function pageHtml(l) {
  const area = l.rooms.reduce((s, r) => s + roomArea(r), 0), win = l.openings.filter(o => o.kind === 'window').length, doors = l.openings.filter(o => o.kind === 'door').length;
  return `
<header class="lp-nav"><a class="lp-brand display" href="#top"><img src="/icons/icon-192.png" alt="" width="26" height="26">PlanWalk</a>
  <nav aria-label="Page sections"><a href="#plan"><i>01</i> Build</a><a href="#light"><i>02</i> Light</a><a href="#inside"><i>03</i> Inside</a><a href="#finish"><i>04</i> Materials</a><a href="#ask"><i>05</i> Assistant</a><a href="#ar"><i>06</i> AR</a><a href="#drawings"><i>07</i> Drawings</a></nav>
  <a class="btn" data-size="sm" href="${APP}">Open PlanWalk</a><b class="lp-bar" aria-hidden="true"></b></header>
<div class="lp-stage" aria-hidden="true"><canvas id="lp-canvas"></canvas><div class="lp-scrim"></div><div class="lp-phone"><span class="lp-phone-top">PlanWalk, table scale 1:20</span><span class="lp-phone-chips"><u>Close doors</u><u>Put roof on</u><u class="on">Walk in</u><u>Guided tour</u></span></div><div class="lp-tags"></div></div>
<main>
${ch(0, 'top', 230, 'hero', `<h1 class="display">Draw the plan. <em>Walk the house.</em></h1>
  <p class="lede">PlanWalk turns a floor plan into a furnished 3D house in the browser. Walk through it, change its walls, hear the road outside, then stand it on a table with your phone.</p>
  <div class="row"><a class="btn" href="${APP}">Open PlanWalk</a><a class="btn" data-variant="outline" href="#plan">See it being built</a></div>
  <dl class="figs"><div><dt>Floor area</dt><dd class="display">${area.toFixed(0)} <span>m²</span></dd></div><div><dt>Rooms</dt><dd class="display">${l.rooms.length}</dd></div><div><dt>Doors, windows</dt><dd class="display">${doors + win}</dd></div><div><dt>Furniture</dt><dd class="display">${l.furniture.length}</dd></div></dl>`)}
${ch(1, 'plan', 190, '', head('Step 1, the drawing', 'It starts as lines', 'Draw walls in the plan editor, or photograph a paper drawing and let the scanner trace it. Everything is stored in metres, so every later step can be measured.'))}
${ch(2, 'walls', 170, '', head('Step 2, the shell', 'Each line becomes a wall', `A line has two ends and a thickness. PlanWalk extrudes it to ${l.defaults.wallHeight.toFixed(1)} m and cuts the openings out of it, so a door is a real hole and not a picture of one.`))}
${ch(3, 'fit', 190, '', head('Step 3, fitting out', 'Doors, windows, furniture', `${doors} hinged doors, ${win} sliding windows and ${l.furniture.length} pieces of furniture drop into place. Any of them can be picked up and moved. If a sofa will not fit through a doorway, the fit test says by how many centimetres.`))}
${ch(4, 'roof', 150, '', head('Step 4, the roof', 'The roof fits itself', 'The roof is worked out from the outline of the house, so a wider kitchen gets a wider roof. Choose hip or flat, change the pitch, or lift it off to look inside.'))}
${ch(5, 'light', 210, '', head('Daylight', 'One day in ten seconds', `The sun is placed from latitude, longitude and date. This is ${l.location.label}: watch the shadows swing round, then the lamps come on.`) + '<p class="clock mono" data-clock>10:00</p>')}
${ch(6, 'inside', 330, '', head('Walk through', 'Go in by the front door', 'Use W A S D and the mouse, or let the automatic walker take you round. Tell it “turn left” or “go to the bedroom” and it finds its own way, opening doors as it reaches them.'))}
${ch(7, 'finish', 250, '', head('Materials', 'Change what it is made of', 'Not only the colour. Each wall takes a surface with its own relief, joints and shine, and each side of a wall can be different.') + `<ul class="finishes">${FINISH_LIST.map(([k, n]) => `<li data-finish="${k}">${n}</li>`).join('')}</ul>`)}
${ch(8, 'ask', 290, 'wide', head('Assistant', 'Say what you want', 'Type it or say it aloud. Try your own below: this house listens too.') + `
  <div class="chat"><div class="chat-log" data-log></div><form data-ask><input class="input" name="q" autocomplete="off" maxlength="200" aria-label="Ask for a change" placeholder="Make the outside walls brick"><button class="btn" data-size="sm" type="submit">Send</button></form>
  <div class="chips">${['Paint the walls sky blue', 'Make the outside walls stone', 'Remove the TV', 'Make the sofa leather'].map(s => `<button type="button" class="btn" data-variant="outline" data-size="sm" data-say="${s}">${s}</button>`).join('')}</div></div>`)}
${ch(9, 'street', 230, '', head('The street', 'Hear the road before you build', 'Put a road beside the house and PlanWalk estimates how loud each room gets, with the windows shut, open, or fitted with better glass. Trees, traffic and birds come with it.') + '<div class="noise"><p class="label" data-noise-state></p><div data-noise></div></div>')}
${ch(10, 'ar', 260, '', head('Augmented reality', 'Then put it on the table', 'Scan the code with a phone. The house opens on any flat surface, from table size up to life size. Tap a label to open a door, switch a lamp on, or send a person in to judge the scale.') + '<div class="qr"><canvas data-qr width="148" height="148"></canvas><p>Opens this house on your phone.<br><a data-ar-link>Open the phone page here</a></p></div>')}
</main>
<div class="lp-after">
<section class="sec" id="drawings"><div class="wrap"><div class="sec-head"><h2 class="display">Take the drawings away</h2><p>The model is measured, so it can be drawn. The blueprint is a set of five A3 sheets, with the plan, elevations, section, wall and slab stresses, and earthquake response. The CAD file keeps walls, doors, windows, furniture and dimensions on separate layers in millimetres, ready to edit.</p></div>
  <div class="sheets"><figure><canvas data-sheet="plan"></canvas><figcaption>Floor plan with dimensions</figcaption></figure><figure><canvas data-sheet="south"></canvas><figcaption>South elevation</figcaption></figure><figure><canvas data-sheet="section"></canvas><figcaption>Section A–A</figcaption></figure></div>
  <div class="row"><button class="btn" data-save="pdf">Download blueprint (PDF)</button><button class="btn" data-variant="outline" data-save="dxf">Download CAD drawing (DXF)</button></div></div></section>
<section class="sec" id="how"><div class="wrap"><div class="sec-head"><h2 class="display">How it works</h2><p>One small file describes the house. Every view reads that file, so a change made in one place shows up in all of them.</p></div>
  <ol class="steps"><li><h3>Describe</h3><p>Walls, openings, rooms, lights and furniture as plain numbers, in metres.</p></li><li><h3>Build</h3><p>Walls, floors and roof are generated. Furniture and doors are models scaled to their real size.</p></li><li><h3>Move</h3><p>A capsule the size of a person collides with the walls, so you cannot walk through them.</p></li><li><h3>Test</h3><p>Turned boxes are checked against each other to see whether furniture clears a doorway.</p></li><li><h3>Share</h3><p>The whole house packs into a link. The phone unpacks it and builds the same model.</p></li></ol>
  <table class="data"><thead><tr><th>Course topic</th><th>Where to see it</th></tr></thead><tbody>${[
    ['Transformations and matrices', 'Select any piece in Design; the panel shows its live 4 x 4 matrix'], ['Viewing and projection', 'Plan, orbit and first-person cameras on the same scene'],
    ['Lighting and shading', 'Sun, sky and point lights on physically based materials'], ['Shadow mapping', 'Move the daylight slider and watch the edge of the shadow'],
    ['Texture mapping', 'Brick, stone and tile, sized in metres so they never stretch'], ['Hierarchical modelling', 'Doors, drawers and the walking person, each jointed to its parent'],
    ['Collision detection', 'Walk into a wall, or carry a sofa to a narrow door'], ['Augmented reality', 'The phone page, on a table or at full size']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table></div></section>
<section class="sec" id="controls"><div class="wrap split"><div><h2 class="display">Controls</h2><div class="keys">${[['W A S D', 'Walk, Shift to go faster'], ['Mouse', 'Look around'], ['E', 'Open a door, fridge, drawer; switch a light'], ['G', 'Pick furniture up and put it down'], ['P', 'Start the automatic walk'], ['Ctrl K', 'Ask the assistant'], ['Esc', 'Release the mouse']].map(([k, d]) => `<div><kbd class="kbd">${k}</kbd><span>${d}</span></div>`).join('')}</div></div>
  <div class="end"><h2 class="display">Go on in. <em>The door is open.</em></h2><p>It runs in Chrome on a laptop. Nothing to install and no account.</p><div class="row"><a class="btn" href="${APP}">Open PlanWalk</a><a class="btn" data-variant="outline" href="/?demo=1">Take the guided demo</a></div></div></div></section>
<footer class="wrap lp-foot mono"><span>RV College of Engineering, Computer Graphics and Virtual Reality lab</span><span>Furniture: Kenney Furniture Kit, CC0. Type: Fraunces, IBM Plex, OFL.</span></footer>
</div>`;
}
