// Roof defaults, kept free of three.js so the drawing export can share them.
export const ROOF_STYLES = ['hip', 'flat', 'none'];
export const DEFAULT_ROOF = { style: 'hip', color: '#b84a1a', pitchDeg: 26 };
export const roofSettings = layout => ({ ...DEFAULT_ROOF, ...(layout.roof || {}) });
