// Street and noise card in the House inspector: road, glazing, trees and the level per room.
import { TRAFFIC, GLAZING, siteOf, houseNoise, recommendGlazing } from '../core/acoustics.js';
import { isSoundOn, setSound } from '../audio/ambience.js';

export function noisePanel(l, run, { el, card, field, select, num, btn, hint }, state) {
  const s = siteOf(l), rows = houseNoise(l, state?.()), opt = o => Object.entries(o).map(([k, v]) => [k, v.label]);
  const list = el('div', 'flex flex-col gap-1');
  for (const r of rows) {
    const d = el('div', 'flex items-center justify-between gap-2'), v = el('span', 'text-[11px] pw-num ' + (r.ok ? 'pw-fit-ok' : 'pw-fit-bad'), `${r.level} dB(A)`);
    v.title = `Aim: ${r.target} dB(A) or less`; d.append(el('span', 'text-[11px] text-muted-foreground', r.name), v); list.appendChild(d);
  }
  const need = recommendGlazing(l), bad = rows.filter(r => !r.ok).length;
  const advice = !bad ? 'Every room is within its aim with the windows as they are now.' : need && need !== s.glazing ? `${bad} room${bad > 1 ? 's are' : ' is'} too loud. ${GLAZING[need].label} brings every room within its aim with windows closed.` : need ? 'Close the windows to bring the rooms within their aim.' : 'Glazing alone is not enough here. Move the house back from the road as well.';
  const sound = btn(isSoundOn() ? 'Sound off' : 'Listen', () => { setSound(!isSoundOn()); sound.textContent = isSoundOn() ? 'Sound off' : 'Listen'; });
  return card('Street and noise', [
    field('Road', select(opt(TRAFFIC), s.road, v => run([{ op: 'setSite', road: v }]))),
    s.road !== 'none' ? field('Road side', select(['north', 'south', 'east', 'west'].map(v => [v, v[0].toUpperCase() + v.slice(1)]), s.side, v => run([{ op: 'setSite', side: v }]))) : null,
    s.road !== 'none' ? field('Distance from house to road centre (m)', num(s.distance, 1, v => run([{ op: 'setSite', distance: v }]))) : null,
    field('Window glass', select(opt(GLAZING), s.glazing, v => run([{ op: 'setSite', glazing: v }]))),
    field('Trees by the road', select([['none', 'None'], ['some', 'A few'], ['dense', 'Dense belt']], s.trees, v => run([{ op: 'setSite', trees: v }]))),
    list, hint(advice), hint('Estimate from distance, wall, door and glass. Bedrooms aim for 30 dB(A), other rooms 35.'), sound,
  ]);
}
