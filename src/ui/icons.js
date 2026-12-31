// Lucide-static icon paths, copied from lucide-static v1.72.0 (ISC).
// Each exported function returns an inline SVG string at the requested size.
// No runtime dependency on lucide-static — content is frozen here.

function svg(inner, w, h) {
  return `<svg width="${w}" height="${h}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

const P = {
  footprints:       `<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z" /><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z" /><path d="M16 17h4" /><path d="M4 13h4" />`,
  mic:              `<path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect x="9" y="2" width="6" height="13" rx="3" />`,
  house:            `<path d="M3 21V5a2 2 0 0 1 2-2h11l5 5v13"/><path d="M3 13h8"/><path d="M11 13V3"/>`,
  mousePointer2:    `<path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/>`,
  sofa:             `<path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M3 13h18v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>`,
  lightbulb:        `<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 1 4 12.7V18H8v-3.3A7 7 0 0 1 12 2z"/>`,
  scan:             `<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>`,
  eye:              `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>`,
  circleHelp:       `<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/>`,
  sun:              `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`,
  moon:             `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`,
  monitor:          `<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>`,
  download:         `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>`,
  grid2x2:          `<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>`,
  slidersHorizontal:`<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>`,
  search:           `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
  circleX:          `<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>`,
  circleCheck:      `<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>`,
  // Plan tool icons
  ruler:            `<path d="M21.3 8.7 8.7 21.3c-1 1-2.5 1-3.4 0l-2.6-2.6c-1-1-1-2.5 0-3.4L15.3 2.7c1-1 2.5-1 3.4 0l2.6 2.6c1 1 1 2.5 0 3.4Z"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/><path d="m4.5 13.5 2 2"/>`,
  wall:             `<rect x="2" y="9" width="20" height="6" rx="1"/><line x1="8" y1="9" x2="8" y2="15"/><line x1="16" y1="9" x2="16" y2="15"/>`,
  doorOpen:         `<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>`,
  appWindow:        `<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>`,
  squareDashed:     `<path d="M5 3H3v2"/><path d="M19 3h2v2"/><path d="M5 21H3v-2"/><path d="M19 21h2v-2"/><path d="M9 3h1"/><path d="M14 3h1"/><path d="M9 21h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M3 14v1"/><path d="M21 9v1"/><path d="M21 14v1"/>`,
  trash2:           `<path d="M3 6h18"/><path d="M19 6v14c0 1.1-.9 2-2 2H7c0-1.1-.9-2-2-2V6"/><path d="M8 6V4c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>`,
  moveHorizontal:   `<path d="m18 8 4 4-4 4"/><path d="m6 8-4 4 4 4"/><path d="M2 12h20"/>`,
  roofing:          `<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>`,
  treeDeciduous:    `<path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 5.07V5a3 3 0 1 1 6 0v.07a3.5 3.5 0 0 1 3.24 6.61A4 4 0 0 1 16 19z"/><path d="M12 19v3"/>`,
  users:            `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
  car:              `<path d="M19 17H5v-5l3-6h8l3 6v5z"/><path d="M5 17v2"/><path d="M19 17v2"/><circle cx="8.5" cy="17.5" r="1.5"/><circle cx="15.5" cy="17.5" r="1.5"/>`,
  roofVisible:      `<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/>`,
};

export const icon = (name, w = 16, h = 16) => svg(P[name] || '', w, h);

// Named exports for the most-used sizes to avoid repetition at call sites.
export const House14           = icon('house', 14, 14);
export const Download14        = icon('download', 14, 14);
export const Grid2x214         = icon('grid2x2', 14, 14);
export const SlidersHorizontal16 = icon('slidersHorizontal', 16, 16);
export const Search13          = icon('search', 13, 13);
export const Sun14             = icon('sun', 14, 14);
export const Sun16             = icon('sun', 16, 16);
export const Moon16            = icon('moon', 16, 16);
export const Monitor16         = icon('monitor', 16, 16);
export const MousePointer16    = icon('mousePointer2', 16, 16);
export const Sofa16            = icon('sofa', 16, 16);
export const Lightbulb16       = icon('lightbulb', 16, 16);
export const Scan16            = icon('scan', 16, 16);
export const CircleHelp16      = icon('circleHelp', 16, 16);
// Plan tool icons
export const Ruler16           = icon('ruler', 16, 16);
export const Wall16            = icon('wall', 16, 16);
export const DoorOpen16        = icon('doorOpen', 16, 16);
export const AppWindow16       = icon('appWindow', 16, 16);
export const SquareDashed16    = icon('squareDashed', 16, 16);
export const Trash216          = icon('trash2', 16, 16);
export const MoveHorizontal16  = icon('moveHorizontal', 16, 16);
export const Roofing16         = icon('roofing', 16, 16);
export const TreeDeciduous16   = icon('treeDeciduous', 16, 16);
export const Users16           = icon('users', 16, 16);
export const Car16             = icon('car', 16, 16);
export const Footprints16      = icon('footprints', 16, 16);
export const Mic14             = icon('mic', 14, 14);
