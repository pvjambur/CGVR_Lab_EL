// Window glass: how each tint looks and how much light and sun heat it lets in.
// vlt = visible light transmitted, shgc = share of the sun's heat that gets inside.
// Typical published ranges for 6 mm glass, rounded; a real pane has its own data sheet.
export const TINTS = {
  clear:    { label: 'Clear',            color: '#a9cbe0', opacity: 0.28, vlt: 0.88, shgc: 0.81 },
  lowE:     { label: 'Low-E (blocks heat)', color: '#b9d6cf', opacity: 0.32, vlt: 0.72, shgc: 0.40 },
  blue:     { label: 'Blue tint',        color: '#3f7fb5', opacity: 0.5,  vlt: 0.57, shgc: 0.60 },
  green:    { label: 'Green tint',       color: '#5f9a72', opacity: 0.46, vlt: 0.74, shgc: 0.58 },
  grey:     { label: 'Grey tint',        color: '#4a4f55', opacity: 0.58, vlt: 0.43, shgc: 0.56 },
  bronze:   { label: 'Bronze tint',      color: '#7b5230', opacity: 0.55, vlt: 0.52, shgc: 0.60 },
  mirror:   { label: 'Reflective',       color: '#c9d2d8', opacity: 0.78, vlt: 0.20, shgc: 0.30, metalness: 0.95, roughness: 0.04 },
  frosted:  { label: 'Frosted (privacy)', color: '#eef3f4', opacity: 0.86, vlt: 0.70, shgc: 0.72, roughness: 0.75 },
};
export const GRILLES = { none: 'No grille', bars: 'Upright bars', grid: 'Square grid' };
const WORDS = [[/\b(low ?-?e|heat|solar|sun) ?(control|block\w*|proof|reject\w*)?\b/, 'lowE'], [/\b(mirror\w*|reflect\w*|one ?-?way)\b/, 'mirror'], [/\b(frost\w*|privacy|obscure|milky|etched)\b/, 'frosted'], [/\bblue\b/, 'blue'], [/\bgreen\b/, 'green'], [/\b(gr[ea]y|smok\w*|dark|black)\b/, 'grey'], [/\b(bronze|brown|amber)\b/, 'bronze'], [/\b(clear|plain|transparent|no tint)\b/, 'clear']];
export const tintFrom = s => (s in TINTS ? s : WORDS.find(([re]) => re.test(String(s).toLowerCase()))?.[1] || null);
export const tintOf = (layout, o) => TINTS[o.tint] ? o.tint : TINTS[layout.style?.glassTint] ? layout.style.glassTint : 'clear';
