// On-screen controls for the AR model. Everything goes through model-viewer's scene
// graph and animation API without a reload, so it also works inside a WebXR session.
const $ = id => document.getElementById(id);

export function wireModelControls(mv, isTabletop, getMeta) {
  let roofOn = true, labelsOn = true, walking = false, gardenOn = true;
  const open = new Map(), lit = new Map();
  const btn = { doors: $('btn-doors'), roof: $('btn-roof'), tags: $('btn-tags'), person: $('btn-person'), garden: $('btn-garden') };
  const has = n => mv.availableAnimations?.includes(n);
  const perObject = () => mv.availableAnimations?.some(n => n.startsWith('Open:'));
  const spots = () => getMeta().hotspots || [];

  // Hidden parts become fully cut out rather than removed, which every viewer supports.
  function setShown(prefix, on) {
    for (const m of mv.model?.materials || []) {
      if (!m.name.startsWith(prefix)) continue;
      m.setAlphaMode(on ? 'OPAQUE' : 'MASK'); if (!on) m.setAlphaCutoff?.(0.5);
      const c = m.pbrMetallicRoughness.baseColorFactor; m.pbrMetallicRoughness.setBaseColorFactor([c[0], c[1], c[2], on ? 1 : 0]);
    }
  }
  function setRoof(on) { roofOn = on; setShown('roof', on); btn.roof.textContent = on ? 'Lift roof' : 'Put roof on'; }
  function setGarden(on) { gardenOn = on; setShown('site', on); btn.garden.textContent = on ? 'Hide garden' : 'Show garden'; }

  function setLit(h, on) {
    lit.set(h.id, on); const m = mv.model?.materials.find(q => q.name === 'glow:' + h.id); if (!m) return;
    m.setEmissiveFactor(on ? h.glow : [0, 0, 0]); m.setEmissiveStrength?.(on ? 2 : 1);
    mv.querySelector(`[slot="hotspot-${CSS.escape(h.id)}"]`)?.classList.toggle('is-open', on);
  }
  // One door or piece: swap its Open/Close clip. Clips hold their last frame.
  function setOne(id, want) {
    if (!!open.get(id) === want) return;
    mv.detachAnimation((want ? 'Close:' : 'Open:') + id, { fade: false });
    mv.appendAnimation((want ? 'Open:' : 'Close:') + id, { repetitions: 1, fade: false });
    open.set(id, want);
    mv.querySelector(`[slot="hotspot-${CSS.escape(id)}"]`)?.classList.toggle('is-open', want);
    if (!want && walking && id === getMeta().walkDoor) setWalking(false); // nobody walks through a closed door
  }
  const doorsOpen = () => (perObject() ? spots().filter(h => h.door).some(h => open.get(h.id)) : !!open.get('*'));
  function setDoors(want) {
    if (perObject()) for (const h of spots()) { if (h.door) setOne(h.id, want); }
    else { mv.animationName = want ? 'Open' : 'Close'; mv.play({ repetitions: 1 }); open.set('*', want); } // older hosted files
    btn.doors.textContent = want ? 'Close doors' : 'Open doors';
  }
  function setWalking(on) {
    if (!has('Walk') || walking === on) return; walking = on;
    if (on) { if (getMeta().walkDoor) setOne(getMeta().walkDoor, true); btn.doors.textContent = 'Close doors'; mv.appendAnimation('Walk', { fade: false }); } else mv.detachAnimation('Walk', { fade: false });
    btn.person.textContent = on ? 'Stop person' : 'Walk in';
  }

  function renderHotspots() {
    mv.querySelectorAll('[slot^="hotspot-"]').forEach(n => n.remove()); open.clear(); lit.clear(); walking = false;
    if (!perObject()) return;
    const make = (id, cls, label, pos, title, onTap) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hotspot ' + cls; b.slot = 'hotspot-' + id;
      b.dataset.position = pos.map(v => v.toFixed(4)).join(' '); b.dataset.normal = '0 1 0'; b.textContent = label; b.title = title;
      b.addEventListener('click', e => { e.stopPropagation(); onTap(); }); mv.appendChild(b); return b;
    };
    for (const h of spots()) {
      if (h.glow) { lit.set(h.id, h.on); make(h.id, 'is-glow' + (h.on ? ' is-open' : ''), h.label, h.position, `Switch the ${h.label === 'TV' ? 'TV' : 'lamp'} on or off`, () => setLit(h, !lit.get(h.id))); }
      else make(h.id, h.door ? 'is-door' : '', h.label, h.position, 'Open or close ' + h.label.toLowerCase(), () => { setOne(h.id, !open.get(h.id)); if (h.door) btn.doors.textContent = doorsOpen() ? 'Close doors' : 'Open doors'; });
    }
    mv.classList.toggle('hide-tags', !labelsOn);
  }

  btn.doors.onclick = () => setDoors(!doorsOpen());
  btn.roof.onclick = () => setRoof(!roofOn);
  btn.person.onclick = () => setWalking(!walking);
  btn.garden.onclick = () => setGarden(!gardenOn);
  btn.tags.onclick = () => { labelsOn = !labelsOn; mv.classList.toggle('hide-tags', !labelsOn); btn.tags.textContent = labelsOn ? 'Hide labels' : 'Show labels'; };
  // Dots when the whole house is in view, labels once the camera is close.
  const updateFar = () => { const r = mv.getCameraOrbit?.().radius, d = mv.getDimensions?.(); if (r && d) mv.classList.toggle('far', r > 0.95 * Math.max(d.x, d.z)); };
  mv.addEventListener('camera-change', updateFar);

  mv.addEventListener('load', () => {
    const mats = mv.model?.materials || [];
    btn.doors.hidden = !has('Open'); btn.roof.hidden = !mats.some(m => m.name.startsWith('roof')); btn.tags.hidden = !perObject();
    btn.person.hidden = !has('Walk'); btn.garden.hidden = !mats.some(m => m.name.startsWith('site')); btn.person.textContent = 'Walk in'; gardenOn = true; btn.garden.textContent = 'Hide garden';
    renderHotspots(); updateFar();
    // Tabletop starts as a dollhouse: roof lifted, doors swinging open, street moving.
    setRoof(!isTabletop()); btn.doors.textContent = 'Open doors';
    if (has('Street')) mv.appendAnimation('Street', { fade: false });
    if (isTabletop()) setDoors(true);
  });
  // Inside a room only its own labels stay; elsewhere they would show through the walls.
  function near(at, r) { for (const h of spots()) mv.querySelector(`[slot="hotspot-${CSS.escape(h.id)}"]`)?.classList.toggle('away', !!at && Math.hypot(h.position[0] - at[0], h.position[2] - at[2]) > r); }
  return { near, setRoof, setDoors, setWalking, setOne };
}
