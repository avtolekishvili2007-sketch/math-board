// The part of the "Higher math" panel for functions of several variables: forms, examples and pictures.
import {readTree, lettersOf, rootSurface, toTex, toText, withNumber} from '../expression.js';
import {readTwo} from '../formula.js';
import {newAxes} from '../axes.js';
import {columns, rootOf} from './space.js';
import {heights, nice, regionEdge, regionOf, steps} from '../levels.js';
import {curveRange, domainRange, roomy, spanOf} from '../ranges.js';
import {Unclear} from './matrices.js';
import {t, el} from '../dom.js';

export const SEVERAL = ['surface', 'partial', 'limit2', 'extrema', 'lagrange', 'double'];
export const FIRST_SEVERAL = {
  surface: {f: 'x²-y²'}, partial: {f: '4-x²-y²', at: '1; 1', way: ''}, limit2: {f: 'x²y/(x²+y²)', at: '0; 0'}, extrema: {f: 'x³+y³-3xy'},
  lagrange: {f: 'x y', g: 'x²+y² = 2'}, double: {f: 'x+y', order: 'x', from: '0', to: '2', low: '0', high: '2-x'}
};
const EXAMPLES = {
  surface: ['x²+y²', '√(x²+y²)', '√(9-x²-y²)', 'x y', 'sin x cos y', 'x³-3x y²', 'e^(-x²-y²)', 'x²', '1/(x²+y²)', 'x y/(x²+y²)', '√(4-(√(x²+y²)-4)²)', '(√(x²+y²)-4)²+z² = 4', 'x²+y²+z² = 9', 'x²/9+y²/4+z² = 1', 'z² = x²+y²', 'x²+y²-z² = 1', 'z²-x²-y² = 1', 'x²+y² = 4', 'y = x²', 'x y z = 1'].map(f => ({f})),
  partial: [{f: 'x² sin y'}, {f: 'x²y+y³', at: '1; 2', way: '3; 4'}, {f: '√(x²+y²)', at: '3; 4', way: '1; 2'}, {f: 'e^(x y)', at: '1; 0'}, {f: 'x y z', at: '1; 2; 3'}, {f: '√(x²+y²)', at: '0; 0'}, {f: 'x^y'}],
  limit2: [{f: 'x y/(x²+y²)', at: '0; 0'}, {f: 'x²y/(x⁴+y²)', at: '0; 0'}, {f: 'sin(x²+y²)/(x²+y²)', at: '0; 0'}, {f: 'x³/(x²+y²)', at: '0; 0'}, {f: 'x²+3y', at: '1; 2'}],
  extrema: ['x²+y²-2x-4y', 'x²-y²', 'x⁴+y⁴-4x y', 'x y e^(-x²-y²)', 'sin x+sin y', 'x⁴+y⁴', 'x²+y²+z²-x y+z', '√(x²+y²)'].map(f => ({f})),
  lagrange: [{f: 'x+y', g: 'x²+y² = 1'}, {f: 'x²+y²', g: 'x+2y = 5'}, {f: 'x y', g: 'x²/8+y²/2 = 1'}, {f: 'x³+y³', g: 'x²+y² = 1'}, {f: 'x y z', g: 'x+y+z = 6'}, {f: 'x+2y+3z', g: 'x²+y²+z² = 14'}],
  double: [{f: 'x y', order: 'x', from: '0', to: '1', low: 'x²', high: 'x'}, {f: '1', order: 'x', from: '0', to: '1', low: 'x²', high: '√x'}, {f: 'e^(y²)', order: 'x', from: '0', to: '1', low: 'x', high: '1'}, {f: 'x+y', order: 'y', from: '0', to: '2', low: 'y/2', high: '3-y'}, {f: 'x²+y²', order: 'polar', from: '0', to: '2π', low: '0', high: '2'}, {f: '√(4-x²-y²)', order: 'polar', from: '0', to: '2π', low: '0', high: '2'}, {f: '1', order: 'polar', from: '0', to: 'π', low: '0', high: '2sin φ'}, {f: 'e^(-x²-y²)', order: 'polar', from: '0', to: '2π', low: '0', high: '∞'}]
};
// “z =” and “f(x, y) =” are only names.
export const bareTwo = text => String(text ?? '').replace(/^\s*(z|[a-z]\s*\([^()=]*\))\s*=/i, '');
const tree = (text, id) => { try { return readTree(text); } catch (e) { throw new Unclear(e.piece ? 'formulaUnknown' : 'mathInput', e.piece, id); } };
const place = (text, id) => { const s = String(text ?? '').trim().replace(/^\((.*)\)$/, '$1'); return s ? (s.includes(';') ? s.split(';') : s.split(/,\s+|\s+|,/)).map(v => v.trim()).filter(Boolean).map(v => tree(v, id)) : null; };
// x, y and perhaps z, when they are there. Otherwise the letters that were typed, such as u and v.
function variables(trees, most) {
  const found = new Set(); for (const s of trees) lettersOf(s, found); const usual = ['x', 'y', 'z'].filter(l => found.has(l)), own = [...found].sort();
  if (usual.length || found.size < 2) return found.has('z') && most > 2 ? ['x', 'y', 'z'] : ['x', 'y'];
  return own.slice(0, most);
}
// The two sides of an equation such as x² + y² + z² = 9, or null when a function was typed. “z =” alone names a function.
function sidesOf(text) {
  const whole = String(text ?? ''), bare = bareTwo(whole), own = bare !== whole && !bare.includes('='); if (!whole.includes('=')) return null;
  if (own) try { if (!lettersOf(readTree(bare)).has('z')) return null; } catch { return null; }
  const sides = whole.split('='); if (sides.length !== 2 || !sides.every(s => s.trim())) throw new Unclear('equationHelp', '', 'higher-f');
  return sides;
}
export function severalQuestion(p) {
  const {task, now} = p, sides = task === 'surface' && sidesOf(now.f); if (sides) return {question: {task, f: tree(sides[0], 'higher-f'), g: tree(sides[1], 'higher-f'), vars: ['x', 'y', 'z']}, asked: {task, f: now.f}};
  const f = tree(bareTwo(now.f), 'higher-f'), asked = {task, ...Object.fromEntries(Object.keys(FIRST_SEVERAL[task]).filter(k => now[k]).map(k => [k, now[k]]))};
  if (task === 'lagrange') {
    const sides = String(now.g ?? '').split('='); if (sides.length > 2 || !sides[0].trim() || (sides.length === 2 && !sides[1].trim())) throw new Unclear('conditionHelp', '', 'higher-g');
    const g = [tree(sides[0], 'higher-g'), tree(sides[1] ?? '0', 'higher-g')]; return {question: {task, f, g, vars: variables([f, ...g], 3)}, asked};
  }
  if (task === 'double') {
    const ends = Object.fromEntries(['from', 'to', 'low', 'high'].map(k => { if (!String(now[k] ?? '').trim()) throw new Unclear('allEnds', '', `higher-${k}`); return [k, tree(now[k], `higher-${k}`)]; }));
    return {question: {task, f, ...ends, order: now.order || 'x', vars: ['x', 'y']}, asked};
  }
  const at = ['partial', 'limit2'].includes(task) ? place(now.at, 'higher-at') : null, way = task === 'partial' && at ? place(now.way, 'higher-way') : null;
  if (task === 'limit2' && !at) throw new Unclear('pointSize', '', 'higher-at');
  // A point with three numbers says that there are three letters.
  return {question: {task, f, ...(at && {at}), ...(way && {way}), vars: at?.length === 3 && task === 'partial' ? ['x', 'y', 'z'] : variables([f], ['partial', 'extrema'].includes(task) ? 3 : 2)}, asked};
}
export const severalTex = (text, p) => { const sides = p?.task === 'surface' && sidesOf(text); return sides ? sides.map(s => toTex(readTree(s))).join('=') : toTex(readTree(bareTwo(text))); };
export const severalExamples = task => EXAMPLES[task].map(e => ({label: task === 'double' ? `${e.f},  ${e.order === 'polar' ? `φ: ${e.from} … ${e.to},  r: ${e.low} … ${e.high}` : `${e.order}: ${e.from} … ${e.to},  ${e.order === 'x' ? 'y' : 'x'}: ${e.low} … ${e.high}`}` : [e.f, e.g, e.at && `(${e.at})`].filter(Boolean).join(',  '), use: p => { p.fields[task] = {...Object.fromEntries(Object.keys(FIRST_SEVERAL[task]).map(k => [k, ''])), ...e}; }}));
export function severalForm(p, {field, press, signs}) {
  const {task, now} = p, note = word => el('p', {className: 'help', textContent: t(word)}), order = now.order || 'x';
  const ways = [['x', 'dy dx'], ['y', 'dx dy'], ['polar', 'r, φ']], [outer, inner] = order === 'polar' ? ['φ', 'r'] : order === 'y' ? ['y', 'x'] : ['x', 'y'];
  const own = {
    surface: () => [note('equationHelp')], extrema: () => [note('extremaHelp')],
    partial: () => [el('div', {className: 'row'}, field('at', 'M =', t('pointHelp')), field('way', 'v =', t('wayHelp'))), note('partialHelp')],
    limit2: () => [el('div', {className: 'row'}, field('at', '(x; y) →', t('pointHelp')))],
    lagrange: () => [el('div', {className: 'row typed'}, field('g', t('condition'), t('conditionHelp'), true))],
    double: () => [el('div', {className: 'row'}, ...ways.map(([k, label]) => press(`order-${k}`, k === 'polar' ? `${t('polarOrder')} (${label})` : label, order === k, () => { now.order = k; p.answer = null; p.keep(); p.show(); }))),
      el('div', {className: 'row ends'}, field('from', `${outer}:`, t('lower')), '…', field('to', '', t('upper'))), el('div', {className: 'row ends'}, field('low', `${inner}:`, t('innerEnds')), '…', field('high', '', t('innerEnds')))]
  }[task]();
  const typed = field('f', task === 'surface' ? 'z =' : 'f(x, y) =', t('twoInput'), true);
  // An equation has no “z =” in front of it.
  if (task === 'surface') { const name = () => { typed.firstChild.textContent = String(now.f).includes('=') ? '' : 'z ='; }; typed.addEventListener('input', name); name(); }
  return [el('div', {className: 'row typed'}, typed), el('div', {className: 'row'}, ...signs), el('div', {id: 'higherPreview'}), ...own];
}

/* ---------- pictures ---------- */
const near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−');
const tidy = v => Number(v.toPrecision(12)), number = v => tidy(v).toFixed(12).replace(/\.?0+$/, '');
const WAVE = /sin|cos|tan|cot/;
// Flat axes for a range [x0, x1, y0, y1]. The steps are equal, unless one side is much longer.
function flatAxes([x0, x1, y0, y1], names) {
  const w = x1 - x0, h = y1 - y0, far = Math.max(w, h) > 4 * Math.min(w, h), sx = nice((far ? w : Math.max(w, h)) / 10), sy = far ? nice(h / 10) : sx, low = (v, s) => tidy(Math.floor(v / s + 1e-9) * s), high = (v, s) => tidy(Math.ceil(v / s - 1e-9) * s);
  return {...newAxes, points: [], graphs: [], names: false, sx, sy, x0: low(x0, sx), x1: high(x1, sx), y0: low(y0, sy), y1: high(y1, sy), gap: 40, xName: names[0], yName: names[1]};
}
// A number typed for the end of an axis, such as 7, -2.5 or 2π.
const endOf = text => { try { const s = readTree(String(text)); if (lettersOf(s).size) return NaN; const v = readTwo(toText(s))(0, 0); return Math.abs(v) <= 1e6 ? tidy(v) : NaN; } catch { return NaN; } };
// The rows that set how far each axis goes. axes: {ends(i), set(i, [a, b]), whole(), equal(), setEqual(on)}.
function axesPart(p, names, axes, flat) {
  const inputs = [], again = () => p.show(), write = () => inputs.forEach(([low, high], i) => { const [a, b] = axes.ends(i); for (const [q, v] of [[low, a], [high, b]]) if (document.activeElement !== q) q.value = near(v).replace('−', '-'); });
  const rows = (flat ? [0, 1] : [0, 1, 2]).map(i => {
    const make = side => { const q = el('input', {type: 'text', id: `axis-${i}-${side}`, autocomplete: 'off', spellcheck: false}); q.setAttribute('aria-label', `${names[i]} ${t(side === 'low' ? 'lower' : 'upper')}`); q.onchange = () => take(); q.onkeydown = e => { if (e.key === 'Enter') take(); else if (e.key === 'Escape') q.blur(); }; return q; };
    const low = make('low'), high = make('high'); inputs.push([low, high]);
    const take = () => { const old = axes.ends(i), [a, b] = [low, high].map((q, k) => q.value === near(old[k]).replace('−', '-') ? old[k] : endOf(q.value)), good = b - a > 1e-6; for (const q of [low, high]) q.classList.toggle('bad', !good); if (!good) { note.hidden = false; return; } if (a === old[0] && b === old[1]) { note.hidden = true; return; } axes.set(i, [a, b]); again(); };
    const stretch = (id, text, by, word) => { const b = el('button', {id, className: 'icon', textContent: text, onclick: () => {
      // An end at zero stays there, the other ends move.
      const [a, c] = axes.ends(i), s = nice((c - a) / 40), room = (c - a) * (by - 1), one = a === 0 || c === 0, even = v => tidy(Math.sign(v) * Math.round(Math.abs(v) / s) * s), move = v => v === 0 ? 0 : even(v + Math.sign(v - (a + c) / 2) * room / (one ? 1 : 2)), next = [move(a), move(c)];
      if (next[1] - next[0] > 1e-6 && next[1] - next[0] < 2e6) { axes.set(i, next); again(); } }}); b.title = `${t(word)}: ${names[i]}`; b.setAttribute('aria-label', b.title); return b; };
    return el('div', {className: 'axis'}, el('i', {textContent: names[i]}), low, '…', high, stretch(`axis-${i}-less`, '−', 0.8, 'axisShorter'), stretch(`axis-${i}-more`, '+', 1.25, 'axisLonger'));
  });
  const note = el('p', {className: 'warn', textContent: t('axisEnds'), hidden: true}); write();
  return {box: el('div', {id: 'seeAxes'}, el('strong', {textContent: t('seeAxes')}), ...rows, note, el('div', {className: 'row'}, el('button', {id: 'see-whole', textContent: t('seeWhole'), onclick: () => { axes.whole(); again(); }}), ...(flat ? [] : [p.choice('see-equal', t('equalScale'), axes.equal(), () => axes.setEqual(!axes.equal()))]))), write};
}
const levelText = v => v < 0 ? `+${number(-v)}` : `-${number(v)}`;
export function severalPicture(p) {
  const {plot} = p.answer, c = p.colours(), {task} = p.asked, says = el('p', {id: 'higherSays'}), say = text => { says.textContent = text; }; p.look = {};
  if (!plot?.f && !plot?.equation) return;
  if (p.viewOf !== 'space') { p.view = {yaw: -32, pitch: 24}; p.viewOf = 'space'; }
  if (plot.equation) { equationPicture(p, c, says, say); return; }
  const f = readTwo(plot.f), names = [...plot.names, 'z'], points = plot.points ?? [], s = {flat: task === 'lagrange', range: null, z: null, equal: null, both: false, c: null, show: 'sheet', n: 6, bars: false, t: 0.5, ...(plot.at && {x: plot.at[0], y: plot.at[1]})};
  const look = {draw: true}, row = (...all) => el('div', {className: 'row'}, ...all), turnIt = () => s.flat ? [] : [el('p', {textContent: t('turnIt')})];
  const mode = () => { if (s.flat) { delete look.solid; look.axes = flat; } else { delete look.axes; look.solid = solid; } };
  let solid, flat, more = () => [], also = [], first = null, closed = false, axes = null;
  // How high the picture goes, when the ends are not typed.
  const own = () => { let z = heights(f, s.range, [...also, ...rim()]); if (s.both) { const w = heights(other.f, s.range, []); const top = !closed && root.from !== null ? evenRim(z)[1] : null; z = top !== null && top > root.from ? [2 * root.from - top, top] : roomy(Math.min(z[0], w[0]), Math.max(z[1], w[1])); } else {
    // A little room keeps the highest and lowest places from being cut.
    const [low, high] = closed ? z : evenRim(z), room = v => v === 0 || low !== z[0] || high !== z[1] ? 0 : (high - low) * 0.02; z = [low - room(low), high + room(high)];
  } return z; };
  // A bowl is shown up to one height, so that its rim is a whole level line and not four corners.
  const evenRim = ([low, high]) => {
    const [x0, x1, y0, y1] = s.range, edge = Array.from({length: 48}, (_, i) => i / 48).flatMap(k => [f(x0 + (x1 - x0) * k, y0), f(x0 + (x1 - x0) * k, y1), f(x0, y0 + (y1 - y0) * k), f(x1, y0 + (y1 - y0) * k)]); if (edge.some(Number.isNaN)) return [low, high];
    const [p, q] = [Math.min(...edge), Math.max(...edge)], long = high - low; return q > p + long * 0.05 && p > low + long * 0.35 && also.every(v => v < p - long * 0.05) ? [low, Math.min(high, p)] : q > p + long * 0.05 && q < high - long * 0.35 && also.every(v => v > q + long * 0.05) ? [Math.max(low, q), high] : [low, high];
  };
  let tall = () => s.z ?? own();
  const start = (range, isClosed = false) => { first = {range, closed: isClosed}; s.range = range; closed = isClosed; s.base = range; s.far = 0; };
  // A closed surface keeps its true shape. Any other one may be stretched upwards.
  const equal = () => { if (s.equal !== null) return s.equal; const [x0, x1, y0, y1] = s.range, z = tall(), k = (z[1] - z[0]) / Math.max(x1 - x0, y1 - y0) * 2; return closed && k > 0.12 && k < 4 ? true : undefined; };
  const isEqual = () => { const e = equal(); if (e !== undefined) return e; const [x0, x1, y0, y1] = s.range, z = tall(), k = (z[1] - z[0]) / Math.max(x1 - x0, y1 - y0) * 2; return k > 0.7 && k < 2.4; };
  const box = () => ({box: [...s.range, ...tall()].map(tidy), ...(equal() !== undefined && {equal: equal()})});
  const ends = {ends: i => i < 2 ? s.range.slice(2 * i, 2 * i + 2) : tall().map(v => Number(v.toPrecision(4))), set: (i, [a, b]) => { if (i === 2) s.z = [a, b]; else { s.range = s.range.map((v, k) => k === 2 * i ? a : k === 2 * i + 1 ? b : v); s.base = s.range; s.far = 0; } }, whole: () => { start(first.range, first.closed); s.z = null; s.equal = null; }, equal: isEqual, setEqual: v => { s.equal = v; }};
  // The other half of a surface that ends in a root: z = a − c√b beside z = a + c√b. Both lie on (z − a)² = c²b.
  const root = task !== 'double' && task !== 'limit2' && rootSurface(readTree(plot.f, 'xy')), other = root && [root.equation, root.low, root.high].every(v => v.length <= 400) && {equation: root.equation, f: (x, y) => Math.min(readTwo(root.low)(x, y), readTwo(root.high)(x, y))};
  // Where the root becomes zero, the surface ends at one height, and that belongs to the picture.
  const rim = () => root && root.from !== null && [0, 1, 2, 3, 4, 5, 6, 7, 8].some(i => [0, 1, 2, 3, 4, 5, 6, 7, 8].some(j => Number.isNaN(f(s.range[0] + (s.range[1] - s.range[0]) * i / 8, s.range[2] + (s.range[3] - s.range[2]) * j / 8)))) ? [root.from] : [];
  const views = () => row(p.choice('see-solid', t('seeSurface'), !s.flat, () => { s.flat = false; mode(); }), p.choice('see-flat', t(task === 'double' ? 'seeRegion' : 'seeLevels'), s.flat, () => { s.flat = true; mode(); }), ...(other && !s.flat ? [p.choice('see-both', t('bothHalves'), s.both, () => { s.both = !s.both; s.z = null; })] : []));
  if (task === 'double') {
    const {order, from, to, low, high} = plot, region = {order, from, to, low, high}, {ends: inner} = regionOf(region), edge = regionEdge(region), xs = edge.map(q => q[0]), ys = edge.map(q => q[1]);
    const range = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], half = Math.max(range[1] - range[0], range[3] - range[2]) / 2 * 1.15 || 1, mid = [(range[0] + range[1]) / 2, (range[2] + range[3]) / 2];
    const inside = []; for (let i = 0; i <= 30; i++) { const u = from + (to - from) * i / 30, [a, b] = inner(u); for (let j = 0; j <= 30; j++) { const v = f(...regionOf(region).place(u, a + (b - a) * j / 30)); if (!Number.isNaN(v)) inside.push(v); } }
    let z = [Math.min(0, ...inside), Math.max(0, ...inside)]; if (z[1] - z[0] < 1e-9) z = [0, 1]; z = [z[0], z[1] + (z[1] - z[0]) * 0.05]; tall = () => s.z ?? z; start([mid[0] - half, mid[0] + half, mid[1] - half, mid[1] + half].map(tidy));
    solid = () => {
      const r = {...region, color: c(1), ...(s.bars && {bars: s.n})};
      say(s.bars ? `n = ${s.n} · ${s.n}    ${t('sumIs')}: ${near(columns(r, plot.f).reduce((all, [, h, area]) => all + h * area, 0), 6)}    ${t('exactIs')}: ${near(plot.value, 6)}` : `${t('volumeIs')}: ${near(plot.value, 6)}`);
      return {type: 'space', kind: 'surface', ...box(), text: plot.f, region: r, names, ...p.view, size: 3, color: c(0)};
    };
    const letters = order === 'polar' ? ['φ', 'r'] : order === 'y' ? ['y', 'x'] : ['x', 'y'];
    flat = () => { const u = from + (to - from) * s.t, [a, b] = inner(u); say(`${letters[0]} = ${near(u)}    ${letters[1]}: ${near(a)} … ${near(b)}`); return {...flatAxes(s.range, names), region: {...region, color: c(1), strip: tidy(u)}}; };
    more = () => s.flat ? [p.slider('see-t', letters[0], 0, 1, 'any', s.t, v => { s.t = v; })] : [row(p.choice('see-body', t('seeBody'), !s.bars, () => { s.bars = false; }), p.choice('see-bars', t('seeColumns'), s.bars, () => { s.bars = true; })), ...(s.bars ? [p.slider('see-n', t('howMany'), 1, 20, 1, s.n, v => { s.n = v; })] : [])];
  } else {
    // The middle and the size of the picture.
    const seen = points.map(q => q.at), wave = WAVE.test(plot.f), mid = seen.length ? [0, 1].map(i => (Math.min(...seen.map(q => q[i])) + Math.max(...seen.map(q => q[i]))) / 2) : plot.at && Math.hypot(...plot.at) > 2.5 ? plot.at : [0, 0];
    const wide = Math.max(0, ...seen.flatMap(q => [Math.abs(q[0] - mid[0]), Math.abs(q[1] - mid[1])])); let half = seen.length ? Math.max(wide * 1.5, wide + (task === 'lagrange' ? 1 : 1.4), task === 'lagrange' ? 2 : 1.6) : wave ? 5 : 3;
    if (/e\^\(-/.test(plot.f)) half = Math.max(2.2, wide * 2);
    also = [...points.map(q => q.value), ...(plot.value !== undefined && plot.value !== null ? [plot.value] : [])];
    if (task === 'limit2') { half = Math.min(half, 1.5); start([plot.at[0] - half, plot.at[0] + half, plot.at[1] - half, plot.at[1] + half].map(tidy)); also = [...(plot.paths ?? []).map(q => q.v), plot.value].filter(v => typeof v === 'number'); }
    else {
      const {range, closed: whole} = domainRange(plot.f, mid, half, [...seen, ...(plot.at ? [plot.at] : [])]);
      // A closed curve that matters, such as the condition, is seen as a whole too.
      const bends = [...(plot.g ? [plot.g] : []), ...(plot.curves ?? []).map(q => q.f)].map(curveRange).filter(Boolean).map(b => [...roomy(b[0], b[1]), ...roomy(b[2], b[3])]);
      start([0, 1, 2, 3].map(k => tidy((k % 2 ? Math.max : Math.min)(range[k], ...bends.map(b => b[k])))), whole);
    }
    const kind = k => k === 1 ? c(2) : k === -1 ? c(1) : c(3), named = (q, i) => points.length > 1 ? `M${[...String(i + 1)].map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}` : 'M', visible = base => q => q.x >= base.x0 && q.x <= base.x1 && q.y >= base.y0 && q.y <= base.y1;
    const lines = z => ({text: plot.f, at: steps(z), color: c(0), thin: true});
    // more: what lies on the surface. A wall marks its line on a whole surface by itself.
    const whole = more => { const o = {type: 'space', kind: s.both ? 'equation' : 'surface', ...box(), text: plot.f, ...(s.both && {equation: other.equation}), names, ...p.view, size: 3, color: c(0), ...more}; if (o.walls && (s.both || rootOf(plot.f))) delete o.curves; return o; };
    const far = (low = -1.6, high = 1.6) => p.slider('see-far', t('seeFar'), low, high, 'any', s.far, v => { s.far = v; const [x0, x1, y0, y1] = s.base, k = 2 ** v, about = (a, b) => { const m = (a + b) / 2, h = Number(((b - a) / 2 * k).toPrecision(3)); return [tidy(m - h), tidy(m + h)]; }; s.range = [...about(x0, x1), ...about(y0, y1)]; axes?.write(); });
    const wideNow = () => Math.max(s.range[1] - s.range[0], s.range[3] - s.range[2]) / 2;
    if (task === 'surface') {
      const z = tall(); s.c = steps(z, 6)[0] ?? tidy((z[0] + z[1]) / 2);
      solid = () => { say(`C = ${near(s.c)}`); return whole({levels: steps(tall()), curves: [{text: `(${plot.f})${levelText(s.c)}`, color: c(1)}], walls: [{axis: 'z', at: s.c, color: c(1)}]}); };
      flat = () => { say(`C = ${near(s.c)}`); return {...flatAxes(s.range, names), levels: [lines(tall()), {text: plot.f, at: [s.c], color: c(1)}]}; };
      more = () => { const z = tall(), r = nice((z[1] - z[0]) / 50); return [p.slider('see-c', t('levelC'), z[0], z[1], 'any', s.c, v => { s.c = tidy(Math.round(v / r) * r); }), far()]; };
    } else if (task === 'partial') {
      const dx = plot.dx && readTwo(plot.dx), dy = plot.dy && readTwo(plot.dy); if (s.x === undefined) [s.x, s.y] = [1, 0.5, 0].map(k => [0, 2].map(i => Math.min(k, tidy(s.range[i] + (s.range[i + 1] - s.range[i]) * 0.75)))).find(q => !Number.isNaN(f(...q))) ?? [1, 1];
      const tell = (u, v, z) => say(`${names[0]}₀ = ${near(s.x)}    ${names[1]}₀ = ${near(s.y)}    ${Number.isNaN(z) ? '' : `f = ${near(z)}`}\n∂f/∂${names[0]} = ${Number.isNaN(u) ? '—' : near(u)}    ∂f/∂${names[1]} = ${Number.isNaN(v) ? '—' : near(v)}    |∇f| = ${Number.isNaN(u + v) ? '—' : near(Math.hypot(u, v))}`);
      const values = () => { const z = f(s.x, s.y), rough = plot.at && plot.way === undefined && s.x === plot.at[0] && s.y === plot.at[1], u = rough || !dx ? NaN : dx(s.x, s.y), v = rough || !dy ? NaN : dy(s.x, s.y); tell(u, v, z); return [u, v, z]; };
      solid = () => {
        const [u, v, z] = values(), good = !Number.isNaN(u + v + z), long = wideNow() * 0.6; if (Number.isNaN(z)) return whole();
        const at = [s.x, s.y, z].map(tidy), through = (a, b, k) => ({a: [s.x - a * long, s.y - b * long, z - k * long].map(tidy), b: [s.x + a * long, s.y + b * long, z + k * long].map(tidy), color: c(2)});
        return whole({points: [{at, name: 'M', color: c(1)}], ...(good && s.show === 'sheet' && {sheet: {at, slopes: [tidy(u), tidy(v)], color: c(1)}}),
          ...(s.show === 'x' && {walls: [{axis: 'y', at: at[1], color: c(1)}], curves: [{text: `y${levelText(s.y)}`, color: c(1)}], ...(!Number.isNaN(u) && {lines: [through(1, 0, u)]})}),
          ...(s.show === 'y' && {walls: [{axis: 'x', at: at[0], color: c(1)}], curves: [{text: `x${levelText(s.x)}`, color: c(1)}], ...(!Number.isNaN(v) && {lines: [through(0, 1, v)]})})});
      };
      flat = () => {
        const [u, v, z] = values(), base = flatAxes(s.range, names); if (Number.isNaN(z)) return {...base, levels: [lines(tall())]};
        // The arrow keeps its direction. Its length only tells more from less.
        const size = Math.hypot(u, v), h = wideNow(), k = size > 1e-12 ? h * 0.75 * size / (size + h) / size : 0, end = [s.x + u * k, s.y + v * k].map(tidy);
        return {...base, levels: [lines(tall()), {text: plot.f, at: [tidy(z)], color: c(1)}], points: [{name: 'M', x: s.x, y: s.y, color: c(1)}].filter(visible(base)), ...(k && !Number.isNaN(k) && {arrows: [{name: '∇f', x: end[0], y: end[1], from: [s.x, s.y], color: c(2)}]})};
      };
      const move = (key, i) => { const [a, b] = s.range.slice(2 * i, 2 * i + 2), r = nice((b - a) / 60); return p.slider(`see-${key}`, `${names[i]}₀`, a, b, 'any', s[key], v => { s[key] = tidy(Math.round(v / r) * r); }); };
      more = () => [...(s.flat ? [] : [row(p.choice('show-sheet', t('tangentPlane'), s.show === 'sheet', () => { s.show = 'sheet'; }), p.choice('show-x', `∂f/∂${names[0]}`, s.show === 'x', () => { s.show = 'x'; }), p.choice('show-y', `∂f/∂${names[1]}`, s.show === 'y', () => { s.show = 'y'; }))]), move('x', 0), move('y', 1), far()];
    } else if (task === 'limit2') {
      const paths = plot.paths ?? [], away = plot.at;
      solid = () => { say(''); return whole({curves: paths.map((q, i) => ({text: q.f, color: c(i + 1)})), points: [...paths.filter(q => q.v !== null).map((q, i) => ({at: [...away, q.v], name: near(q.v), color: c(i + 1)})), ...(typeof plot.value === 'number' ? [{at: [...away, plot.value], name: near(plot.value), color: c(1)}] : [])]}); };
      flat = () => { say(''); return {...flatAxes(s.range, names), levels: [lines(s.z ?? heights(f, s.range, [])), ...paths.map((q, i) => ({text: q.f, at: [0], color: c(i + 1)}))]}; };
      more = () => [far(-3, 1)];
    } else if (task === 'extrema') {
      const bends = (plot.curves ?? []).map(q => ({text: q.f, color: kind(q.kind ?? 0)}));
      solid = () => { say(''); return whole({levels: steps(tall()), ...(bends.length && {curves: bends}), ...(points.length && {points: points.map((q, i) => ({at: [...q.at, q.value].map(tidy), name: named(q, i), color: kind(q.kind)}))})}); };
      flat = () => { say(''); const base = flatAxes(s.range, names); return {...base, levels: [lines(tall()), ...bends.slice(0, 5).map(q => ({text: q.text, at: [0], color: q.color})), ...points.filter(q => q.kind === 0).slice(0, 4).map(q => ({text: plot.f, at: [tidy(q.value)], color: c(3)}))], points: points.map((q, i) => ({name: named(q, i), x: q.at[0], y: q.at[1], color: kind(q.kind)})).filter(visible(base))}; };
      more = () => [p.legend([[c(2), 'legendMinimum'], [c(1), 'legendMaximum'], [c(3), 'legendNeither']]), far()];
    } else {
      const values = points.map(q => q.value), top = Math.max(...values), low = Math.min(...values), gap = Math.max(top - low, Math.abs(top) * 0.8, 1), z = [low - gap * 0.6, top + gap * 0.6]; s.c = tidy(top);
      solid = () => { say(''); return whole({curves: [{text: plot.g, color: c(1)}], points: points.map((q, i) => ({at: [...q.at, q.value].map(tidy), name: named(q, i), color: kind(q.kind)}))}); };
      flat = () => {
        const base = flatAxes(s.range, names), mine = values.some(v => Math.abs(v - s.c) < 1e-9 * Math.max(1, Math.abs(v))); say(`f = ${near(s.c)}${mine ? `    ${t('levelsTouch')}` : ''}`);
        return {...base, levels: [lines(tall()), {text: plot.f, at: [s.c], color: c(2)}, {text: plot.g, at: [0], color: c(1)}], points: points.map((q, i) => ({name: named(q, i), x: q.at[0], y: q.at[1], color: kind(q.kind)})).filter(visible(base))};
      };
      more = () => [...(s.flat ? [p.slider('see-c', t('levelC'), z[0], z[1], 'any', s.c, v => { const mine = values.find(w => Math.abs(w - v) < (z[1] - z[0]) * 0.02), r = nice((z[1] - z[0]) / 60); s.c = tidy(mine ?? Math.round(v / r) * r); })] : []), far()];
    }
  }
  look.controls = () => { axes = axesPart(p, names, ends, s.flat); return [says, views(), ...more(), axes.box, ...turnIt()]; }; mode(); p.look = look;
}
// A surface given by an equation in x, y and z.
function equationPicture(p, c, says, say) {
  const sides = sidesOf(p.asked.f), text = `(${sides[0]})-(${sides[1]})`, trees = sides.map(v => readTree(v, 'xyz')), names = ['x', 'y', 'z'], span = spanOf(text) ?? {box: [-3, 3, -3, 3, -3, 3], equal: true}, row = (...all) => el('div', {className: 'row'}, ...all);
  if (text.length > 400) return;
  const s = {box: span.box, base: span.box, far: 0, equal: span.equal, flat: false}, look = {draw: true}, z = () => s.box.slice(4), at = v => toText(['-', ...trees.map(q => withNumber(q, 'z', v))]); let axes = null;
  s.c = [0, ...steps(z(), 6)].find(v => v > z()[0] && v < z()[1]) ?? tidy((z()[0] + z()[1]) / 2);
  const solid = () => { say(`z = C = ${near(s.c)}`); return {type: 'space', kind: 'equation', equation: text, box: s.box, equal: s.equal, levels: steps(z()), walls: [{axis: 'z', at: s.c, color: c(1)}], names, ...p.view, size: 3, color: c(0)}; };
  // Each level line is where the surface has one height.
  const flat = () => { say(`z = C = ${near(s.c)}`); return {...flatAxes(s.box.slice(0, 4), names), levels: [...steps(z(), 8).slice(0, 9).map(v => ({text: at(v), at: [0], label: v, color: c(0), thin: true})), {text: at(s.c), at: [0], color: c(1)}].filter(l => l.text.length <= 400)}; };
  const mode = () => { if (s.flat) { delete look.solid; look.axes = flat; } else { delete look.axes; look.solid = solid; } };
  const ends = {ends: i => s.box.slice(2 * i, 2 * i + 2), set: (i, q) => { s.box = s.box.map((v, k) => k >> 1 === i ? q[k % 2] : v); s.base = s.box; s.far = 0; }, whole: () => { s.box = s.base = span.box; s.far = 0; s.equal = span.equal; }, equal: () => s.equal, setEqual: v => { s.equal = v; }};
  look.controls = () => {
    axes = axesPart(p, names, ends, s.flat); const [a, b] = z(), r = nice((b - a) / 50);
    return [says, row(p.choice('see-solid', t('seeSurface'), !s.flat, () => { s.flat = false; mode(); }), p.choice('see-flat', t('seeLevels'), s.flat, () => { s.flat = true; mode(); })), p.slider('see-c', t('levelC'), a, b, 'any', s.c, v => { s.c = tidy(Math.round(v / r) * r); }),
      p.slider('see-far', t('seeFar'), -1.6, 1.6, 'any', s.far, v => { s.far = v; s.box = s.base.map((w, k) => { const m = (s.base[k & 6] + s.base[(k & 6) + 1]) / 2; return tidy(m + Number(((w - m) * 2 ** v).toPrecision(3))); }); axes.write(); }), axes.box, ...(s.flat ? [] : [el('p', {textContent: t('turnIt')})])];
  };
  mode(); p.look = look;
}

/* ---------- planes and vectors in space, for linear algebra ---------- */
export function spacePicture(p) {
  const {plot} = p.answer, c = p.colours(), says = el('p', {id: 'higherSays'});
  if (p.viewOf !== 'space') { p.view = {yaw: -32, pitch: 24}; p.viewOf = 'space'; }
  const cube = pts => { const mid = [0, 1, 2].map(i => (Math.min(...pts.map(q => q[i])) + Math.max(...pts.map(q => q[i]))) / 2), half = Math.max(...pts.flatMap(q => q.map((v, i) => Math.abs(v - mid[i]))), 1e-6) * 1.12; return mid.flatMap(m => [m - half, m + half]).map(tidy); };
  const base = {type: 'space', kind: 'flat', size: 3, color: c(0), names: (plot.names ?? ['x', 'y', 'z']).map(n => n.replace('_', ''))}; let made;
  if (plot.planes) {
    const point = plot.point, reach = point ? Math.max(2.5, ...point.map(v => Math.abs(v) * 0.8)) : Math.max(2.5, ...plot.planes.map(n => Math.abs(n[3]) / Math.hypot(n[0], n[1], n[2]) * 1.4));
    const middle = point ?? [0, 0, 0]; made = {box: cube([middle.map(v => v - reach), middle.map(v => v + reach), [0, 0, 0]]), planes: plot.planes.map((n, i) => ({n, color: c(i)})), ...(point && {points: [{at: point, name: 'A', color: c(plot.planes.length)}]})};
    says.textContent = point ? base.names.map((n, i) => `${n} = ${near(point[i], 6)}`).join('    ') : '';
  } else {
    const [a, b] = plot.arrows, add = b && a.map((v, i) => v + b[i]), n = b && [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = n && Math.hypot(...n) > 1e-9;
    made = {box: cube([[0, 0, 0], a, ...(b ? [b, add] : []), ...(long ? [n] : [])]), arrows: [{to: a, name: 'a', color: c(0)}, ...(b ? [{to: b, name: 'b', color: c(1)}] : []), ...(long ? [{to: n, name: 'a × b', color: c(2)}] : [])], ...(long && {sheets: [{p: [[0, 0, 0], a, add, b], color: c(3)}]})};
  }
  p.look = {draw: true, solid: () => ({...base, ...made, ...p.view}), controls: () => [says, el('p', {textContent: t('turnIt')})]};
}
