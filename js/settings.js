// The user's own settings and themes. Kept in this browser.
const KEY = 'mathboard-settings-1';

// 'ink' is a special colour: black on light paper, white on dark paper.
export const BUILT_IN = [
  {id: 'themeNotebook', colors: ['ink', '#1d4ed8', '#d62839', '#15803d', '#d97706'], paper: {bg: '#ffffff', style: 'squares', gap: 40, color: '#c7dbef'}, frame: '#ffffff', accent: '#1d4ed8'},
  {id: 'themeBlackboard', colors: ['ink', '#ffd84d', '#ff9eb0', '#93d0ff', '#b4eda0'], paper: {bg: '#1f4d3a', style: 'blank', gap: 40, color: '#3d6e59'}, frame: '#5a3820', accent: '#ffd84d'},
  {id: 'themeNight', colors: ['ink', '#7fb0ff', '#ff8a8a', '#7be0a5', '#ffc46b'], paper: {bg: '#12151d', style: 'dots', gap: 40, color: '#4a5468'}, frame: '#1d222e', accent: '#7fb0ff'},
  {id: 'themeLined', colors: ['ink', '#1d4ed8', '#c81e4a', '#0f766e', '#7c3aed'], paper: {bg: '#fbfdff', style: 'lines', gap: 50, color: '#a9c7e8'}, frame: '#1f3a5f', accent: '#ffb3c1'}
];
export const TOOLS = ['pen', 'marker', 'eraser'];
export const KEY_ACTIONS = ['pen', 'marker', 'eraser', 'hide', 'fit', 'addPage', 'prevPage', 'nextPage'];

const defaults = () => ({
  lang: 'en', pressure: true, side: 'left', widths: [3, 6, 11], order: [...TOOLS], custom: '#9333ea', ownThemes: [],
  keys: {pen: 'KeyP', marker: 'KeyM', eraser: 'KeyE', hide: 'KeyH', fit: 'KeyF', addPage: 'KeyN', prevPage: 'PageUp', nextPage: 'PageDown'},
  ...pick(BUILT_IN[0])
});
function pick(theme) {
  const {colors, paper, frame, accent} = structuredClone(theme);
  return {colors, paper, frame, accent};
}
function load() {
  const base = defaults();
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (!old) return base;
    const all = {...base, ...old, keys: {...base.keys, ...old.keys}};
    // Tools added in later versions join the end of a saved order.
    all.order = [...all.order.filter(t => TOOLS.includes(t)), ...TOOLS.filter(t => !all.order.includes(t))];
    return all;
  } catch { return base; }
}
export const settings = load();
export function save(change = {}) {
  Object.assign(settings, change);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* the app still works, it just forgets */ }
}
export function applyTheme(theme) {
  const next = pick(theme);
  for (const key of ['widths', 'order', 'keys', 'pressure', 'side']) if (key in theme) next[key] = structuredClone(theme[key]);
  save(next);
}
export function saveOwnTheme(name, paper) {
  const {colors, frame, accent, widths, order, keys, pressure, side} = settings;
  const theme = structuredClone({id: `own-${Date.now()}`, name, colors, paper, frame, accent, widths, order, keys, pressure, side});
  save({ownThemes: [...settings.ownThemes, theme]});
}
export function deleteOwnTheme(id) { save({ownThemes: settings.ownThemes.filter(t => t.id !== id)}); }
export function resetSettings() { save({...defaults(), lang: settings.lang, ownThemes: settings.ownThemes}); }
