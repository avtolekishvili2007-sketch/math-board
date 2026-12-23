// The part of the "Higher math" panel for functions of several variables: forms, examples and pictures.
import {readTree, lettersOf, toTex} from '../expression.js';
import {readTwo} from '../formula.js';
import {newAxes} from '../axes.js';
import {columns} from './space.js';
import {regionEdge, regionOf} from '../levels.js';
import {Unclear} from './matrices.js';
import {t, el} from '../dom.js';

export const SEVERAL = ['surface', 'partial', 'limit2', 'extrema', 'lagrange', 'double'];
export const FIRST_SEVERAL = {
  surface: {f: 'x²-y²'}, partial: {f: '4-x²-y²', at: '1; 1', way: ''}, limit2: {f: 'x²y/(x²+y²)', at: '0; 0'}, extrema: {f: 'x³+y³-3xy'},
  lagrange: {f: 'x y', g: 'x²+y² = 2'}, double: {f: 'x+y', order: 'x', from: '0', to: '2', low: '0', high: '2-x'}
};
const EXAMPLES = {
  surface: ['x²+y²', '√(x²+y²)', '√(9-x²-y²)', 'x y', 'sin x cos y', 'x³-3x y²', 'e^(-x²-y²)', 'x²', '1/(x²+y²)', 'x y/(x²+y²)'].map(f => ({f})),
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
export function severalQuestion(p) {
  const {task, now} = p, f = tree(bareTwo(now.f), 'higher-f'), asked = {task, ...Object.fromEntries(Object.keys(FIRST_SEVERAL[task]).filter(k => now[k]).map(k => [k, now[k]]))};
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
export const severalTex = text => toTex(readTree(bareTwo(text)));
export const severalExamples = task => EXAMPLES[task].map(e => ({label: task === 'double' ? `${e.f},  ${e.order === 'polar' ? `φ: ${e.from} … ${e.to},  r: ${e.low} … ${e.high}` : `${e.order}: ${e.from} … ${e.to},  ${e.order === 'x' ? 'y' : 'x'}: ${e.low} … ${e.high}`}` : [e.f, e.g, e.at && `(${e.at})`].filter(Boolean).join(',  '), use: p => { p.fields[task] = {...Object.fromEntries(Object.keys(FIRST_SEVERAL[task]).map(k => [k, ''])), ...e}; }}));
export function severalForm(p, {field, press, signs}) {
  const {task, now} = p, note = word => el('p', {className: 'help', textContent: t(word)}), order = now.order || 'x';
  const ways = [['x', 'dy dx'], ['y', 'dx dy'], ['polar', 'r, φ']], [outer, inner] = order === 'polar' ? ['φ', 'r'] : order === 'y' ? ['y', 'x'] : ['x', 'y'];
  const own = {
    surface: () => [], extrema: () => [note('extremaHelp')],
    partial: () => [el('div', {className: 'row'}, field('at', 'M =', t('pointHelp')), field('way', 'v =', t('wayHelp'))), note('partialHelp')],
    limit2: () => [el('div', {className: 'row'}, field('at', '(x; y) →', t('pointHelp')))],
    lagrange: () => [el('div', {className: 'row typed'}, field('g', t('condition'), t('conditionHelp'), true))],
    double: () => [el('div', {className: 'row'}, ...ways.map(([k, label]) => press(`order-${k}`, k === 'polar' ? `${t('polarOrder')} (${label})` : label, order === k, () => { now.order = k; p.answer = null; p.keep(); p.show(); }))),
      el('div', {className: 'row ends'}, field('from', `${outer}:`, t('lower')), '…', field('to', '', t('upper'))), el('div', {className: 'row ends'}, field('low', `${inner}:`, t('innerEnds')), '…', field('high', '', t('innerEnds')))]
  }[task]();
  return [el('div', {className: 'row typed'}, field('f', ['surface'].includes(task) ? 'z =' : 'f(x, y) =', t('twoInput'), true)), el('div', {className: 'row'}, ...signs), el('div', {id: 'higherPreview'}), ...own];
}

/* ---------- pictures ---------- */
const near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−'), nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
const tidy = v => Number(v.toPrecision(12)), number = v => tidy(v).toFixed(12).replace(/\.?0+$/, '');
const WAVE = /sin|cos|tan|cot/;
// How high the picture has to be, so that poles do not flatten everything else.
function heights(f, [x0, x1, y0, y1], also) {
  const all = []; for (let i = 0; i <= 44; i++) for (let j = 0; j <= 44; j++) { const v = f(x0 + (x1 - x0) * (i + 0.013) / 44.03, y0 + (y1 - y0) * (j + 0.017) / 44.03); if (!Number.isNaN(v)) all.push(v); }
  all.sort((a, b) => a - b); if (!all.length) return [-1, 1];
  const at = k => all[Math.floor((all.length - 1) * k)], [p, q] = [at(0.05), at(0.95)]; let [low, high] = [all[0], all.at(-1)]; const room = Math.max(q - p, 1e-9);
  if (high - q > 2.2 * room) high = q + room * 0.6; if (p - low > 2.2 * room) low = p - room * 0.6;
  low = Math.min(low, ...also); high = Math.max(high, ...also);
  // Zero belongs to the picture when it is close.
  if (low > 0 && low < (high - low) * 0.6) low = 0; if (high < 0 && -high < (high - low) * 0.6) high = 0;
  if (high - low < 1e-9 * Math.max(1, Math.abs(high))) { low = Math.min(0, low - 1); high = Math.max(0, high + 1); }
  return [low, high];
}
const steps = ([low, high], most = 12) => { const s = nice((high - low) / most), out = []; for (let k = Math.ceil(low / s + 1e-6); k * s < high - 1e-9; k++) out.push(tidy(k * s)); return out; };
// Flat axes with equal steps around a middle.
function flatAxes([cx, cy], half, names) {
  const s = nice(half / 5), low = (c, h) => Math.floor((c - h) / s + 1e-9) * s, high = (c, h) => Math.ceil((c + h) / s - 1e-9) * s;
  return {...newAxes, points: [], graphs: [], names: false, sx: s, sy: s, x0: tidy(low(cx, half)), x1: tidy(high(cx, half)), y0: tidy(low(cy, half)), y1: tidy(high(cy, half)), gap: 40, xName: names[0], yName: names[1]};
}
export function severalPicture(p) {
  const {plot} = p.answer, c = p.colours(), {task} = p.asked, says = el('p', {id: 'higherSays'}), say = text => { says.textContent = text; }; p.look = {};
  if (!plot?.f) return;
  if (p.viewOf !== 'space') { p.view = {yaw: -32, pitch: 24}; p.viewOf = 'space'; }
  const f = readTwo(plot.f), names = [...plot.names, 'z'], points = plot.points ?? [], s = {flat: task === 'lagrange', half: 0, c: null, show: 'sheet', n: 6, bars: false, t: 0.5, ...(plot.at && {x: plot.at[0], y: plot.at[1]})};
  const look = {draw: true}, row = (...all) => el('div', {className: 'row'}, ...all), turnIt = () => s.flat ? [] : [el('p', {textContent: t('turnIt')})];
  const mode = () => { if (s.flat) { delete look.solid; look.axes = flat; } else { delete look.axes; look.solid = solid; } };
  const views = () => row(p.choice('see-solid', t('seeSurface'), !s.flat, () => { s.flat = false; mode(); }), p.choice('see-flat', t(task === 'double' ? 'seeRegion' : 'seeLevels'), s.flat, () => { s.flat = true; mode(); }));
  let solid, flat, more = () => [];
  if (task === 'double') {
    const {order, from, to, low, high} = plot, region = {order, from, to, low, high}, {ends} = regionOf(region), edge = regionEdge(region), xs = edge.map(q => q[0]), ys = edge.map(q => q[1]);
    const range = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], half = Math.max(range[1] - range[0], range[3] - range[2]) / 2 * 1.15 || 1, mid = [(range[0] + range[1]) / 2, (range[2] + range[3]) / 2];
    const inside = []; for (let i = 0; i <= 30; i++) { const u = from + (to - from) * i / 30, [a, b] = ends(u); for (let j = 0; j <= 30; j++) { const v = f(...regionOf(region).place(u, a + (b - a) * j / 30)); if (!Number.isNaN(v)) inside.push(v); } }
    let z = [Math.min(0, ...inside), Math.max(0, ...inside)]; if (z[1] - z[0] < 1e-9) z = [0, 1]; const box = [mid[0] - half, mid[0] + half, mid[1] - half, mid[1] + half, z[0], z[1] + (z[1] - z[0]) * 0.05];
    solid = () => {
      const r = {...region, color: c(1), ...(s.bars && {bars: s.n})};
      say(s.bars ? `n = ${s.n} · ${s.n}    ${t('sumIs')}: ${near(columns(r, plot.f).reduce((all, [, h, area]) => all + h * area, 0), 6)}    ${t('exactIs')}: ${near(plot.value, 6)}` : `${t('volumeIs')}: ${near(plot.value, 6)}`);
      return {type: 'space', kind: 'surface', box, text: plot.f, region: r, names, ...p.view, size: 3, color: c(0)};
    };
    const letters = order === 'polar' ? ['φ', 'r'] : order === 'y' ? ['y', 'x'] : ['x', 'y'];
    flat = () => { const u = from + (to - from) * s.t, [a, b] = ends(u); say(`${letters[0]} = ${near(u)}    ${letters[1]}: ${near(a)} … ${near(b)}`); return {...flatAxes(mid, half, names), region: {...region, color: c(1), strip: tidy(u)}}; };
    more = () => s.flat ? [p.slider('see-t', letters[0], 0, 1, 'any', s.t, v => { s.t = v; })] : [row(p.choice('see-body', t('seeBody'), !s.bars, () => { s.bars = false; }), p.choice('see-bars', t('seeColumns'), s.bars, () => { s.bars = true; })), ...(s.bars ? [p.slider('see-n', t('howMany'), 1, 20, 1, s.n, v => { s.n = v; })] : [])];
  } else {
    // The middle and the size of the picture.
    const seen = points.map(q => q.at), wave = WAVE.test(plot.f), mid = seen.length ? [0, 1].map(i => (Math.min(...seen.map(q => q[i])) + Math.max(...seen.map(q => q[i]))) / 2) : plot.at && Math.hypot(...plot.at) > 2.5 ? plot.at : [0, 0];
    const wide = Math.max(0, ...seen.flatMap(q => [Math.abs(q[0] - mid[0]), Math.abs(q[1] - mid[1])])); s.half = seen.length ? Math.max(wide * 1.5, wide + (task === 'lagrange' ? 1 : 1.4), task === 'lagrange' ? 2 : 1.6) : wave ? 5 : 3;
    if (/e\^\(-/.test(plot.f)) s.half = Math.max(2.2, wide * 2);
    const first = s.half, range = () => [mid[0] - s.half, mid[0] + s.half, mid[1] - s.half, mid[1] + s.half];
    const tall = () => heights(f, range(), [...points.map(q => q.value), ...(plot.value !== undefined && plot.value !== null ? [plot.value] : [])]), kind = k => k === 1 ? c(2) : k === -1 ? c(1) : c(3), named = (q, i) => points.length > 1 ? `M${[...String(i + 1)].map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}` : 'M';
    const lines = z => ({text: plot.f, at: steps(z), color: c(0), thin: true}), whole = () => ({type: 'space', kind: 'surface', box: [...range(), ...tall()].map(tidy), text: plot.f, names, ...p.view, size: 3, color: c(0)});
    const minus = v => v < 0 ? `+${number(-v)}` : `-${number(v)}`;
    const far = () => p.slider('see-far', t('seeFar'), -1.6, 1.6, 'any', Math.log2(s.half / first), v => { s.half = Number((first * 2 ** v).toPrecision(3)); });
    if (task === 'surface') {
      const z = tall(); s.c = steps(z, 6)[0] ?? tidy((z[0] + z[1]) / 2);
      solid = () => { const o = whole(); say(`C = ${near(s.c)}`); return {...o, levels: steps(tall()), curves: [{text: `(${plot.f})${minus(s.c)}`, color: c(1)}], walls: [{axis: 'z', at: s.c, color: c(1)}]}; };
      flat = () => { say(`C = ${near(s.c)}`); return {...flatAxes(mid, s.half, names), levels: [lines(tall()), {text: plot.f, at: [s.c], color: c(1)}]}; };
      more = () => [p.slider('see-c', t('levelC'), z[0], z[1], 'any', s.c, v => { const r = nice((z[1] - z[0]) / 40); s.c = tidy(Math.round(v / r) * r); }), far()];
    } else if (task === 'partial') {
      const dx = plot.dx && readTwo(plot.dx), dy = plot.dy && readTwo(plot.dy); if (s.x === undefined) { s.x = 1; s.y = 1; }
      const tell = (u, v, z) => say(`${names[0]}₀ = ${near(s.x)}    ${names[1]}₀ = ${near(s.y)}    ${Number.isNaN(z) ? '' : `f = ${near(z)}`}\n∂f/∂${names[0]} = ${Number.isNaN(u) ? '—' : near(u)}    ∂f/∂${names[1]} = ${Number.isNaN(v) ? '—' : near(v)}    |∇f| = ${Number.isNaN(u + v) ? '—' : near(Math.hypot(u, v))}`);
      const values = () => { const z = f(s.x, s.y), rough = plot.at && plot.way === undefined && s.x === plot.at[0] && s.y === plot.at[1], u = rough || !dx ? NaN : dx(s.x, s.y), v = rough || !dy ? NaN : dy(s.x, s.y); tell(u, v, z); return [u, v, z]; };
      solid = () => {
        const o = whole(), [u, v, z] = values(), good = !Number.isNaN(u + v + z), long = s.half * 0.6; if (Number.isNaN(z)) return o;
        const at = [s.x, s.y, z].map(tidy), through = (a, b, k) => ({a: [s.x - a * long, s.y - b * long, z - k * long].map(tidy), b: [s.x + a * long, s.y + b * long, z + k * long].map(tidy), color: c(2)});
        return {...o, points: [{at, name: 'M', color: c(1)}], ...(good && s.show === 'sheet' && {sheet: {at, slopes: [tidy(u), tidy(v)], color: c(1)}}),
          ...(s.show === 'x' && {walls: [{axis: 'y', at: at[1], color: c(1)}], curves: [{text: `y${minus(s.y)}`, color: c(1)}], ...(!Number.isNaN(u) && {lines: [through(1, 0, u)]})}),
          ...(s.show === 'y' && {walls: [{axis: 'x', at: at[0], color: c(1)}], curves: [{text: `x${minus(s.x)}`, color: c(1)}], ...(!Number.isNaN(v) && {lines: [through(0, 1, v)]})})};
      };
      flat = () => {
        const [u, v, z] = values(), base = flatAxes(mid, s.half, names); if (Number.isNaN(z)) return {...base, levels: [lines(tall())]};
        // The arrow keeps its direction. Its length only tells more from less.
        const size = Math.hypot(u, v), k = size > 1e-12 ? s.half * 0.75 * size / (size + s.half) / size : 0, end = [s.x + u * k, s.y + v * k].map(tidy);
        return {...base, levels: [lines(tall()), {text: plot.f, at: [tidy(z)], color: c(1)}], points: [{name: 'M', x: s.x, y: s.y, color: c(1)}].filter(q => q.x >= base.x0 && q.x <= base.x1 && q.y >= base.y0 && q.y <= base.y1), ...(k && !Number.isNaN(k) && {arrows: [{name: '∇f', x: end[0], y: end[1], from: [s.x, s.y], color: c(2)}]})};
      };
      const move = (key, i) => p.slider(`see-${key}`, `${names[i]}₀`, mid[i] - first, mid[i] + first, 'any', s[key], v => { const r = nice(first / 30); s[key] = tidy(Math.round(v / r) * r); });
      more = () => [...(s.flat ? [] : [row(p.choice('show-sheet', t('tangentPlane'), s.show === 'sheet', () => { s.show = 'sheet'; }), p.choice('show-x', `∂f/∂${names[0]}`, s.show === 'x', () => { s.show = 'x'; }), p.choice('show-y', `∂f/∂${names[1]}`, s.show === 'y', () => { s.show = 'y'; }))]), move('x', 0), move('y', 1), far()];
    } else if (task === 'limit2') {
      s.half = Math.min(s.half, 1.5); const paths = plot.paths ?? [], away = plot.at, around = () => [away[0] - s.half, away[0] + s.half, away[1] - s.half, away[1] + s.half];
      const box = () => [...around(), ...heights(f, around(), [...paths.map(q => q.v), plot.value].filter(v => typeof v === 'number'))].map(tidy);
      solid = () => { say(''); return {type: 'space', kind: 'surface', box: box(), text: plot.f, names, ...p.view, size: 3, color: c(0), curves: paths.map((q, i) => ({text: q.f, color: c(i + 1)})), points: [...paths.filter(q => q.v !== null).map((q, i) => ({at: [...away, q.v], name: near(q.v), color: c(i + 1)})), ...(typeof plot.value === 'number' ? [{at: [...away, plot.value], name: near(plot.value), color: c(1)}] : [])]}; };
      flat = () => { say(''); const z = heights(f, around(), []); return {...flatAxes(away, s.half, names), levels: [lines(z), ...paths.map((q, i) => ({text: q.f, at: [0], color: c(i + 1)}))]}; };
      more = () => [p.slider('see-far', t('seeFar'), -3, 1, 'any', Math.log2(s.half / 1.5), v => { s.half = Number((1.5 * 2 ** v).toPrecision(3)); })];
    } else if (task === 'extrema') {
      solid = () => { say(''); return {...whole(), levels: steps(tall()), points: points.map((q, i) => ({at: [...q.at, q.value].map(tidy), name: named(q, i), color: kind(q.kind)}))}; };
      flat = () => { say(''); const base = flatAxes(mid, s.half, names); return {...base, levels: [lines(tall()), ...points.filter(q => q.kind === 0).slice(0, 6).map(q => ({text: plot.f, at: [tidy(q.value)], color: c(3)}))], points: points.map((q, i) => ({name: named(q, i), x: q.at[0], y: q.at[1], color: kind(q.kind)})).filter(q => q.x >= base.x0 && q.x <= base.x1 && q.y >= base.y0 && q.y <= base.y1)}; };
      more = () => [el('p', {textContent: t('pointColours')}), far()];
    } else {
      const values = points.map(q => q.value), top = Math.max(...values), low = Math.min(...values), gap = Math.max(top - low, Math.abs(top) * 0.8, 1), z = [low - gap * 0.6, top + gap * 0.6]; s.c = tidy(top);
      solid = () => { say(''); return {...whole(), curves: [{text: plot.g, color: c(1)}], points: points.map((q, i) => ({at: [...q.at, q.value].map(tidy), name: named(q, i), color: kind(q.kind)}))}; };
      flat = () => {
        const base = flatAxes(mid, s.half, names), own = values.some(v => Math.abs(v - s.c) < 1e-9 * Math.max(1, Math.abs(v))); say(`f = ${near(s.c)}${own ? `    ${t('levelsTouch')}` : ''}`);
        return {...base, levels: [lines(tall()), {text: plot.f, at: [s.c], color: c(2)}, {text: plot.g, at: [0], color: c(1)}], points: points.map((q, i) => ({name: named(q, i), x: q.at[0], y: q.at[1], color: kind(q.kind)})).filter(q => q.x >= base.x0 && q.x <= base.x1 && q.y >= base.y0 && q.y <= base.y1)};
      };
      more = () => [...(s.flat ? [p.slider('see-c', t('levelC'), z[0], z[1], 'any', s.c, v => { const own = values.find(w => Math.abs(w - v) < (z[1] - z[0]) * 0.02), r = nice((z[1] - z[0]) / 60); s.c = tidy(own ?? Math.round(v / r) * r); })] : []), far()];
    }
  }
  look.controls = () => [says, views(), ...more(), ...turnIt()]; mode(); p.look = look;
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
