// The user's own settings and themes. Kept in this browser.
const KEY = 'mathboard-settings-1';

// 'ink' is a special colour: black on light paper, white on dark paper.
export const BUILT_IN = [
  {id: 'themeNotebook', colors: ['ink', '#1d4ed8', '#d62839', '#15803d', '#d97706'], paper: {bg: '#ffffff', style: 'squares', gap: 40, color: '#c7dbef'}, frame: '#ffffff', accent: '#1d4ed8'},
  {id: 'themeBlackboard', colors: ['ink', '#ffd84d', '#ff9eb0', '#93d0ff', '#b4eda0'], paper: {bg: '#1f4d3a', style: 'blank', gap: 40, color: '#3d6e59'}, frame: '#5a3820', accent: '#ffd84d'},
  {id: 'themeNight', colors: ['ink', '#7fb0ff', '#ff8a8a', '#7be0a5', '#ffc46b'], paper: {bg: '#12151d', style: 'dots', gap: 40, color: '#4a5468'}, frame: '#1d222e', accent: '#7fb0ff'},
  {id: 'themeLined', colors: ['ink', '#1d4ed8', '#c81e4a', '#0f766e', '#7c3aed'], paper: {bg: '#fbfdff', style: 'lines', gap: 50, color: '#a9c7e8'}, frame: '#1f3a5f', accent: '#ffb3c1'}
];
export const TOOLS = ['pen', 'shape', 'line', 'mark', 'text', 'marker', 'select', 'eraser', 'pointer'];
export const KEY_ACTIONS = [...TOOLS, 'solid', 'higher', 'axes', 'ruler', 'protractor', 'compass', 'hide', 'fit', 'addPage', 'prevPage', 'nextPage'];

// The language chosen on the front page is used until something is set here.
function siteLang() { try { return localStorage.getItem('board-site-lang') === 'ka' ? 'ka' : 'en'; } catch { return 'en'; } }
const defaults = () => ({
  lang: siteLang(), pressure: true, side: 'left', widths: [3, 6, 11], order: [...TOOLS], custom: '#9333ea', ownThemes: [], ease: 1, hold: true,
  folders: [], higher: false, autoLetters: false, autoLengths: false, follow: true, eraserKind: 'part', eraserSize: 1, pointerColour: '#ef4444', pointerSeconds: 2,
  keys: {pen: 'KeyP', shape: 'KeyS', line: 'KeyL', mark: 'KeyA', text: 'KeyT', marker: 'KeyM', select: 'KeyV', solid: 'KeyD', higher: 'KeyG', axes: 'KeyX', ruler: 'KeyR', protractor: 'KeyO', compass: 'KeyC', eraser: 'KeyE', pointer: 'KeyW', hide: 'KeyH', fit: 'KeyF', addPage: 'KeyN', prevPage: 'PageUp', nextPage: 'PageDown'},
  ...pick(BUILT_IN[0])
});
function pick(theme) {
  const {colors, paper, frame, accent} = structuredClone(theme);
  return {colors, paper, frame, accent};
}
// Settings and themes saved by an older version get the tools and keys added since.
function complete(all) {
  const order = all.order.filter(t => TOOLS.includes(t)), keys = {...all.keys};
  TOOLS.forEach((t, i) => { if (!order.includes(t)) order.splice(i, 0, t); });
  for (const [action, key] of Object.entries(defaults().keys)) if (!keys[action]) {
    const free = [key, ...'QWRTYUIOADGJKLZXCVB'].map(k => k.length > 1 ? k : `Key${k}`);
    keys[action] = free.find(k => !Object.values(keys).includes(k));
  }
  return {...all, order, keys};
}
function load() {
  const base = defaults();
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (!old) return base;
    return complete({...base, ...old});
  } catch { return base; }
}
export const settings = load();
// Another tab of the board may have changed something since this one was opened.
export function refresh() { try { if (localStorage.getItem(KEY)) Object.assign(settings, load()); } catch { /* the old ones stay */ } }
// What was chosen here stays; whatever still is as on the first day is taken from the older settings.
export function joined(mine, old) {
  const base = defaults(), have = new Set((mine.ownThemes ?? []).map(x => x.id)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), out = {...mine}, LOOK = ['colors', 'paper', 'frame', 'accent'];
  // The parts of a theme stay together.
  if (LOOK.every(k => !(k in mine) || same(mine[k], base[k]))) for (const k of LOOK) if (k in old) out[k] = old[k];
  for (const k of Object.keys(old)) if (!LOOK.includes(k) && k !== 'ownThemes' && (!(k in mine) || same(mine[k], base[k]))) out[k] = old[k];
  return {...out, ownThemes: [...(mine.ownThemes ?? []), ...(old.ownThemes ?? []).filter(x => !have.has(x.id))]};
}
export const isTheme = theme => ['colors', 'paper', 'frame', 'accent'].every(k => JSON.stringify(theme[k]) === JSON.stringify(settings[k]));
export function save(change = {}) {
  Object.assign(settings, change);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* the app still works, it just forgets */ }
}
export function applyTheme(theme) {
  const next = pick(theme);
  for (const key of ['widths', 'order', 'keys', 'pressure', 'side']) if (key in theme) next[key] = structuredClone(theme[key]);
  save(complete({...settings, ...next}));
}
export function saveOwnTheme(name, paper) {
  const {colors, frame, accent, widths, order, keys, pressure, side} = settings;
  const theme = structuredClone({id: `own-${Date.now()}`, name, colors, paper, frame, accent, widths, order, keys, pressure, side});
  save({ownThemes: [...settings.ownThemes, theme]});
}
export function deleteOwnTheme(id) { save({ownThemes: settings.ownThemes.filter(t => t.id !== id)}); }
export function resetSettings() { save({...defaults(), lang: settings.lang, ownThemes: settings.ownThemes, folders: settings.folders}); }
