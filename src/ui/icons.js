// Lucide-static icon paths, copied from lucide-static v1.72.0 (ISC).
// Each exported function returns an inline SVG string at the requested size.
// No runtime dependency on lucide-static — content is frozen here.

function svg(inner, w, h) {
  return `<svg width="${w}" height="${h}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

const P = {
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
