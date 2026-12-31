// Requests about floors, stairs, made-to-size furniture, window glass and ready-made houses.
import { describe } from '../core/describe.js';
import { TINTS, tintFrom } from '../core/glazing.js';
import { floors, storeyName } from '../core/storeys.js';

const act = (reply, ...actions) => ({ reply, ops: [], actions }), edit = (reply, ...ops) => ({ reply, ops, actions: [] });
const LEVEL = [[/\b(ground|down|bottom|lowest)\b/, 0], [/\b(first|1st|upper)\b/, 1], [/\b(second|2nd|top)\b/, 2]];

export function floorCommand(l, s, { roomIn, typeIn }) {
  const many = floors(l).length > 1;
  if (/^(open|load|show|start with|switch to|use)\b.*\b(villa|pool house|two ?-?store?y|2 ?-?store?y|duplex|two ?-?bed\w*|2 ?-?bhk|sample)\b/.test(s) && !/\b(room|door|window|roof)\b/.test(s)) { const id = /villa|pool/.test(s) ? 'villa' : /store?y|duplex/.test(s) ? 'duplex' : '2bhk'; return act({ villa: 'Here is the villa with a pool.', duplex: 'Here is the two-storey flat.', '2bhk': 'Here is the two-bedroom flat.' }[id], { do: 'house', id }); }
  if (/^(go|walk|climb|take me|move|come|head)?( back)?( up| down)?( the)? ?(upstairs|downstairs|up the stairs|down the stairs|stairs)$/.test(s)) { const up = !/down/.test(s); return act(up ? 'Going upstairs.' : 'Going downstairs.', { do: 'climb', up }); }
  if (/\b(add|build|make|create|put|want|need)\b.*\b(another|second|first|upper|new|extra|one more|a|top) (floor|store?y|level)\b(?! (tile|lamp))/.test(s)) return edit('Added a floor with stairs up to it.', { op: 'addStorey' });
  if (/\b(remove|delete)\b.*\b(top|upper|first|second|last) (floor|store?y|level)\b/.test(s)) return edit('Removed the top floor.', { op: 'removeStorey' });
  if (many && /^(show|go to|view|see|switch to|edit)?( me)?( the)? ?\w+ (floor|store?y|level)( only)?$/.test(s)) { const k = LEVEL.find(([re]) => re.test(s))?.[1], n = Math.min(k ?? -1, floors(l).length - 1); if (n >= 0) return act(`Showing the ${storeyName(n).toLowerCase()}.`, { do: 'level', level: n }); }
  if (/\b(show|see|view)\b.*\b(whole|full|entire|complete) house\b/.test(s)) return act('Showing the whole house.', { do: 'roof', on: true });
  if (/\b(windows?|glass|glazing)\b/.test(s) && /\b(tint\w*|frost\w*|reflective|mirror\w*|low ?-?e|privacy|smoked|clear glass|heat)\b/.test(s) && !/\bframes?\b/.test(s)) { const t = tintFrom(s), r = roomIn(l, s); if (t) return edit(`${r ? 'The ' + r.name + ' windows' : 'All windows'} now have ${TINTS[t].label.toLowerCase()} glass.`, { op: 'setTint', tint: t, room: r?.id }); }
  if (/\b(add|fit|put|install|remove)\b.*\b(grilles?|grills?|window bars|sun ?shades?|chajjas?|awnings?)\b/.test(s)) { const on = !/\bremove\b/.test(s), g = /gril/.test(s) || /bars/.test(s); return edit(`${on ? 'Added' : 'Removed'} ${g ? 'window grilles' : 'sunshades'}.`, { op: 'setWindow', ...(g ? { grille: on ? (/square|grid/.test(s) ? 'grid' : 'bars') : 'none' } : { shade: on }) }); }
  // Described furniture: used when the words go beyond what a catalogue item can offer.
  const m = /^(?:add|make|build|create|put|place|design|give me|i need|need)(?: me)? (?!the |my |it |all )(.+)$/.exec(s); // "make the sofa leather" changes a piece instead
  if (m && !/\b(window|door|opening|wall colour|roof|trees?|road|room|floor|light)\b(?! (divider|shelf|lamp|table))/.test(m[1].replace(/\b(in|into|to|inside) (the |my )?[\w ]*room( \d+)?$/, ''))) {
    const d = describe(m[1]); if (!d) return null; const plain = typeIn(m[1]), special = /\d|\b(round|oval|square|shaped?|custom|oak|teak|walnut|pine|bamboo|mahogany|marble|glass|metal|rattan|leather|with|spiral|bunk|corner|tall|low|wide)\b/.test(m[1]);
    if (plain && !special) return null;
    const at = /\b(?:in|into|to|inside) (?:the |my )?(.+)$/.exec(m[1]), r = at && roomIn(l, at[1]); return edit(`Made it: ${d.text[0].toLowerCase()}${d.text.slice(1)}.`, { op: 'makeFurniture', type: d.type, room: r?.id });
  }
  return null;
}
