// Turns a description into a made-to-size piece: "a round walnut table 1.2 m wide for six",
// "white bookshelf 2 m tall with 6 shelves". Returns { spec, type, text } or null.
import { KINDS, MADE_MATERIALS, normalSpec, toType, madeLabel } from './maker.js';
import { namedColor } from './colors.js';

const WHAT = [
  ['pool', /\b(swimming pool|pool)\b(?! table)/],
  ['stairs', /\b(stair\w*|staircase)\b/], ['fireplace', /\bfire ?place\b/], ['pergola', /\bpergola\b/], ['balcony', /\bbalcon\w+\b/], ['railing', /\b(railing|balustrade|hand ?rail)\b/],
  ['halfwall', /\b(half|low|partition|dwarf) wall\b/], ['arch', /\barch(way)?\b/], ['platform', /\b(platform|plinth|stage|dais)\b/], ['beam', /\bbeam\b/], ['column', /\b(column|pillar|post)s?\b/],
  ['screen', /\b(folding screen|room divider|divider|screen)\b/], ['mirror', /\bmirror\b/], ['shelf', /\b(book ?(shelf|case|rack)|shel(f|ves|ving)( unit)?|(shoe|display|spice|storage) rack)\b/],
  ['bed', /\b(bunk|bed|cot|crib|daybed)s?\b/], ['desk', /\b(desk|work ?station|study table|computer table|writing table)\b/], ['counter', /\b(kitchen island|island|bar counter|breakfast bar|counter)\b/],
  ['cabinet', /\b(cabinet|cupboard|wardrobe|almirah|closet|sideboard|dresser|chest of drawers|pantry|crockery unit|credenza)\b/], ['sofa', /\b(sofa|couch|settee|sectional|loveseat)\b/],
  ['bench', /\b(bench|window seat)\b/], ['stool', /\b(stool|pouf|ottoman|foot ?rest)\b/], ['chair', /\b(chair|armchair|rocker)\b/], ['lamp', /\b(lamp|floor light|standing light)\b/],
  ['planter', /\b(planter|plant (pot|box|stand)|flower (pot|box)|tree in a pot)\b/], ['carpet', /\b(carpet|rug|mat)\b/], ['table', /\b(table|teapoy|console)\b/],
];
const NUM = { a: 1, one: 1, single: 1, two: 2, double: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const UNIT = u => (/^c/.test(u) ? 0.01 : /^(mm|milli)/.test(u) ? 0.001 : /^(f|')/.test(u) ? 0.3048 : /^(in|")/.test(u) ? 0.0254 : 1);
const U = '(?:cms?|centimet\\w+|mm|millimet\\w+|m|met\\w+|ft|feet|foot|inch(?:es)?|in|")', N = '(\\d+(?:\\.\\d+)?)';
const MAT_WORDS = { oak: /\boak\b/, pine: /\bpine\b/, teak: /\bteak\b/, walnut: /\bwalnut\b/, mahogany: /\b(mahogany|rosewood|sheesham)\b/, bamboo: /\bbamboo\b/, metal: /\b(metal|steel|iron|chrome|aluminium|brass)\b/, glass: /\bglass\b/, marble: /\b(marble|granite|quartz)\b/, leather: /\bleather\b/, fabric: /\b(fabric|cloth|velvet|linen|cotton|upholstered)\b/, concrete: /\b(concrete|cement)\b/, brick: /\bbrick\b/, stone: /\bstone\b/, rattan: /\b(rattan|cane|wicker|jute)\b/ };

const count = (s, word) => { const m = new RegExp(`\\b(\\d+|${Object.keys(NUM).join('|')})[ -](?:\\w+ )?${word}\\b`).exec(s); return m ? NUM[m[1]] ?? +m[1] : null; };

function sizes(s) {
  const out = {}, put = (k, v) => { if (out[k] == null) out[k] = v; };
  const by = new RegExp(`${N} ?(${U})? ?(?:x|by|\\*) ?${N} ?(${U})?(?: ?(?:x|by|\\*) ?${N} ?(${U})?)?`).exec(s);
  if (by) { const u = by[6] || by[4] || by[2] || 'm', big = [by[1], by[3], by[5]].filter(Boolean).some(v => +v > 12), k = q => UNIT(q || (by[2] || by[4] || by[6] ? u : big ? 'cm' : 'm')); put('w', by[1] * k(by[2])); put('d', by[3] * k(by[4])); if (by[5]) put('h', by[5] * k(by[6])); }
  const dims = { w: 'wide|width|long|length|across|diameter|in diameter|span', d: 'deep|depth', h: 'tall|high|height|rise' };
  for (const [k, words] of Object.entries(dims)) {
    const a = new RegExp(`${N} ?(${U}) ?(?:in )?(?:${words})\\b`).exec(s) || new RegExp(`\\b(?:${words})(?: of| is)? ${N} ?(${U})`).exec(s);
    if (a) out[k] = a[1] * UNIT(a[2]);
  }
  if (out.w == null) { const a = new RegExp(`${N} ?(${U})(?! ?(?:tall|high|deep|height|depth))\\b`).exec(s); if (a && !by) put('w', a[1] * UNIT(a[2])); }
  return out;
}

export function describe(text) {
  const s = ' ' + String(text).toLowerCase().replace(/[,;!?]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const kind = WHAT.find(([, re]) => re.test(s))?.[0]; if (!kind) return null;
  const raw = { kind, ...sizes(s) }, K = KINDS[kind].p, people = count(s, '(?:people|persons?|seats?|seaters?|chairs)') || (() => { const m = /\bfor (\d+|two|three|four|five|six|seven|eight|nine|ten)\b/.exec(s); return m ? NUM[m[1]] ?? +m[1] : null; })();
  if (/\bround|circular|circle\b/.test(s)) raw.s = 'round'; else if (/\boval\b/.test(s)) raw.s = 'oval'; else if (/\b(square|rectang\w+)\b/.test(s)) raw.s = 'rect';
  if (kind === 'table') {
    if (/\b(coffee|centre|center|low|teapoy)\b/.test(s)) { raw.h ??= 0.42; raw.w ??= 1; raw.d ??= 0.6; }
    if (/\bconsole\b/.test(s)) { raw.d ??= 0.4; raw.h ??= 0.8; raw.w ??= 1.2; } if (/\b(side|bedside|end)\b/.test(s)) { raw.w ??= 0.5; raw.d ??= 0.45; raw.h ??= 0.55; }
    if (people) { raw.w ??= raw.s === 'round' ? 0.5 + people * 0.14 : Math.max(1, Math.ceil((people - (people > 4 ? 2 : 0)) / 2) * 0.62 + 0.25); raw.d ??= 0.9; }
    raw.b = /\bpedestal|single leg|central leg\b/.test(s) || (raw.s === 'round' && !/\blegs?\b/.test(s)) ? 'pedestal' : /\btrestle\b/.test(s) ? 'trestle' : /\bpanel|slab\b/.test(s) ? 'panel' : 'legs'; if (/\bsquare\b/.test(s) && raw.w) raw.d ??= raw.w;
  }
  if (kind === 'sofa') { raw.n = people || (/\bloveseat\b/.test(s) ? 2 : raw.w ? Math.round(raw.w / 0.7) : 3); raw.w ??= 0.3 + raw.n * 0.62; if (/\b(corner|l ?-?shaped?|sectional)\b/.test(s)) raw.s = 'corner'; }
  if (kind === 'bed') { if (/\bbunk\b/.test(s)) { raw.n = 2; raw.h ??= 1.75; raw.w ??= 1; } raw.w ??= /\bking\b/.test(s) ? 1.9 : /\bqueen\b/.test(s) ? 1.55 : /\b(single|twin|cot|crib|kids?|child\w*|day ?bed)\b/.test(s) ? 0.95 : 1.6; raw.k = count(s, 'drawers?') || (/\b(storage|drawers)\b/.test(s) ? 2 : 0); }
  if (kind === 'shelf') { raw.n = count(s, '(?:shel(?:f|ves)|tiers?|levels?|rows?|racks?)') ?? (raw.h ? Math.max(1, Math.round(raw.h / 0.36)) : 5); raw.k = count(s, '(?:columns?|sections?|bays?|compartments?)') ?? (raw.w > 1.4 ? Math.round(raw.w / 0.8) : 1); if (/\b(empty|open|shoe|bare)\b/.test(s)) raw.b = 'empty'; }
  if (kind === 'cabinet') {
    const tall = /\b(wardrobe|almirah|closet|tall|pantry|cupboard)\b/.test(s), chest = /\b(dresser|chest)\b/.test(s); if (tall) { raw.h ??= 2.1; raw.d ??= 0.6; }
    raw.k = count(s, 'drawers?') ?? (chest ? 4 : /\bdrawers\b/.test(s) ? 2 : 0); raw.n = count(s, 'doors?') ?? (chest || (raw.k && !/\bdoors?\b/.test(s) && !tall) ? 0 : Math.max(1, Math.round((raw.w || 1) / 0.5))); raw.w ??= Math.max(1, raw.n * 0.5);
  }
  if (kind === 'desk') raw.k = count(s, 'drawers?') ?? (/\b(no|without) drawers?\b/.test(s) ? 0 : 3);
  if (kind === 'chair' && /\b(arm ?chair|arms)\b/.test(s)) { raw.a = 'arms'; raw.w ??= 0.62; }
  if (kind === 'bench' && /\b(back|backrest)\b/.test(s)) { raw.a = 'back'; raw.h ??= 0.9; }
  if (kind === 'stool' && /\b(pouf|ottoman|foot|low)\b/.test(s)) raw.h ??= 0.42;
  if (kind === 'counter') raw.n = count(s, 'doors?') ?? 3;
  if (kind === 'lamp' && /\b(table|desk|bedside)\b/.test(s)) { raw.h ??= 0.5; raw.w ??= 0.28; }
  if (kind === 'stairs') { raw.s = /\bspiral|helical\b/.test(s) ? 'spiral' : /\bstraight\b/.test(s) ? 'straight' : /\bl ?-?shaped?|quarter\b/.test(s) ? 'l' : 'u'; raw.f = raw.w; delete raw.w; if (/\b(no|without) (rail\w*|balustrade)\b/.test(s)) raw.a = 'none'; }
  if ((kind === 'railing' || kind === 'balcony') && /\bglass\b/.test(s)) raw.s = 'glass';
  if (kind === 'column' && raw.w) raw.d ??= raw.w;
  if (kind === 'screen') raw.n = count(s, 'panels?') ?? undefined;
  raw.m = Object.keys(MAT_WORDS).find(k => MAT_WORDS[k].test(s) && !(k === 'glass' && raw.s === 'glass')) || (/\bwood(en)?|timber\b/.test(s) ? 'oak' : null);
  // Colours: the words left once materials and sizes are taken away.
  const cw = s.replace(/\b(\d\S*|walnut|teak|oak|bamboo|wood\w*|bronze|sand)\b/g, ' ').match(/\b(?:(?:light|pale|dark|deep|soft|bright|very light) )?(?:white|ivory|cream|beige|gr[ea]y|charcoal|black|silver|gold|copper|red|maroon|burgundy|rust|orange|peach|yellow|mustard|terracotta|green|sage|olive|mint|emerald|teal|turquoise|blue|navy|indigo|purple|lavender|pink|brown|tan)\b/)?.[0];
  if (cw === 'white' && !raw.m) raw.m = MADE_MATERIALS.includes('white') && K ? 'white' : null; else if (cw === 'black' && !raw.m) raw.m = 'black'; else if (cw) { raw.c = namedColor(cw)?.slice(1); if (!raw.m && !['sofa', 'carpet', 'chair', 'stool', 'lamp'].includes(kind)) raw.m = 'white'; else if (!raw.m) raw.m = 'fabric'; }
  const spec = normalSpec(raw), type = spec && toType(spec);
  return type ? { spec, type, text: sentence(spec) } : null;
}

const cm = v => `${Math.round(v * 100)} cm`;
export function sentence(s) {
  const size = s.kind === 'stairs' ? `${s.risers} steps, ${Math.round((s.h / s.risers) * 1000)} mm each, ${cm(s.f)} wide flight` : `${cm(s.w)} wide, ${cm(s.d)} deep, ${cm(s.h)} high`;
  const bits = { shelf: `${s.n} shelves`, cabinet: [s.n && `${s.n} door${s.n > 1 ? 's' : ''}`, s.k && `${s.k} drawer${s.k > 1 ? 's' : ''}`].filter(Boolean).join(', '), sofa: `${s.n} seats`, desk: s.k ? `${s.k} drawers` : '' }[s.kind];
  return [madeLabel(s), s.kind === 'custom' ? 'to your description' : `in ${s.m}`, size, bits].filter(Boolean).join(', ');
}
