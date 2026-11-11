const search = typeof window !== 'undefined' ? window.location.search : '';
const p = new URLSearchParams(search);

export const params = {
  layout: p.get('layout'),   // 'sample' | 'saved' | 'empty' | null
  mode:   p.get('mode'),     // 'plan' | 'design' | 'walk' | 'ar' | null
  view:   p.get('view'),     // preset name | null
  t:      p.get('t'),        // 'HH:MM' | null
  debug:  p.has('debug'),
  demo:   p.has('demo'),
};
