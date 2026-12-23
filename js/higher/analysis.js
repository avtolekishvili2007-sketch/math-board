// The pictures of the analysis part of the "Higher math" panel: sequences, series, power series,
// ε and δ, and the study of a function.
import {newAxes} from '../axes.js';
import {localText} from '../expression.js';
import {frame, isWave, value} from './frame.js';
import {el, t} from '../dom.js';

export const ANALYSIS = ['sequence', 'series', 'power', 'epsilon', 'study'];
export const FIRST_ANALYSIS = {sequence: {f: '(1+1/n)^n'}, series: {f: '1/n²', from: ''}, power: {f: 'x^n/n', from: ''}, epsilon: {f: 'x²', at: '1'}, study: {f: 'x³-3x'}};
export const EXAMPLES_ANALYSIS = {
  sequence: ['(-1)^n/n', 'n/(n+1)', '√(n²+n)-n', 'n!/n^n', 'n^(1/n)', '(-1)^n', 'cos(πn/3)', '2^n/n!'].map(f => ({f})),
  series: ['1/n', '1/2^n', '1/(n(n+1))', '(-1)^(n+1)/n', '1/n!', 'n²/3^n', '1/(n ln n)', '(n/(2n+1))^n', 'sin n/n²', '(n+1)/(n²+2)'].map(f => ({f})),
  power: ['x^n', 'x^n/n!', 'n x^n', '(x-2)^n/(n 3^n)', '(-1)^n x^(2n+1)/(2n+1)', '(-1)^n x^(2n)/(2n)!', 'n! x^n'].map(f => ({f})),
  epsilon: [{f: '2x+1', at: '1'}, {f: 'sin x/x', at: '0'}, {f: '√x', at: '4'}, {f: '|x|/x', at: '0'}, {f: 'sin(1/x)', at: '0'}, {f: 'x sin(1/x)', at: '0'}],
  study: ['x²/(x-1)', 'x/(x²+1)', 'x⁴-2x²', 'x e^x', 'ln x/x', 'e^(-x²)', '√(4-x²)', 'sin x+cos x', 'tg x', '|x²-4|'].map(f => ({f}))
};
const near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−'), clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
const DOWN = '₀₁₂₃₄₅₆₇₈₉', low = n => [...String(n)].map(c => DOWN[c] ?? '₋').join('');

// Axes for n across and values up.
function counting(first, last, heights) {
  const sx = Math.max(1, nice((last - Math.min(0, first)) / 14)), sorted = heights.filter(v => v !== null).sort((a, b) => a - b), cut = sorted.length > 12 ? Math.floor(sorted.length * 0.04) : 0;
  let [a, b] = [Math.min(0, sorted[cut] ?? 0), Math.max(0, sorted.at(-1 - cut) ?? 1)]; if (b - a < 1e-9) b = a + 1;
  const sy = nice((b - a) / 8), over = (b - a) * 0.06;
  return {...newAxes, points: [], graphs: [], names: false, x0: Math.min(0, first), x1: Math.ceil(last / sx + 0.2) * sx, y0: a < 0 ? Math.floor((a - over) / sy) * sy : -sy, y1: b > 0 ? Math.ceil((b + over) / sy) * sy : sy, sx, sy, gap: 40, xName: 'n', yName: ''};
}
// The largest δ so that f stays within ε of L nearer to a than δ. null when there is none, Infinity when all fits.
export function largestDelta(f, a, L, e, far) {
  const bad = d => [a - d, a + d].some(x => Math.abs(f(x) - L) >= e), N = 6000, at = i => far * 10 ** (-7 * (1 - i / N));
  for (let i = 0; i <= N; i++) {
    if (!bad(at(i))) continue;
    if (!i) return null;
    let [p, q] = [at(i - 1), at(i)]; for (let k = 0; k < 40; k++) { const m = (p + q) / 2; if (bad(m)) q = m; else p = m; }
    // Rounded down, so that it is still true as written.
    const step = 10 ** (Math.floor(Math.log10(p)) - 2); return Number((Math.floor(p / step + 1e-9) * step).toPrecision(3));
  }
  return Infinity;
}

export function analysisPicture(p) {
  const {plot} = p.answer, {asked} = p, c = p.colours(), says = el('p', {id: 'higherSays'}), say = text => { says.textContent = text; }, lang = p.hooks.lang(); p.look = {};
  if (!plot) return;
  const look = {draw: true, controls: () => [says]}, graph = (text, color, dash) => ({text: localText(text, lang), color, ...(dash && {dash: true})}), flat = v => String(Number(v.toPrecision(9)).toFixed(12)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  const many = s => p.slider('see-count', t('howMany'), 0, 100, 'any', Math.log(s.n / 5) / Math.log(40) * 100, v => { s.n = Math.round(5 * 40 ** (v / 100)); });
  if (plot.terms) {
    const {first, terms, sums} = plot, all = sums ?? terms, index = i => first + i, L = plot.converges ? plot.limits[0] : undefined;
    // An index and a letter that count from another number than 1 are shown as they are.
    if (all.filter(v => v !== null).length < 5) return;
    const s = {n: 30, e: 0.5, own: false}, list = (values, color, keep = () => true) => ({color, list: values.slice(0, s.n).map((v, i) => [index(i), v]).filter(q => q[1] !== null && keep(q[1]))});
    if (sums) {
      look.axes = () => {
        const base = counting(first, index(s.n - 1), [...sums.slice(0, s.n), ...(L === undefined ? [] : [L]), ...(s.own ? terms.slice(0, s.n) : [])]), last = sums[s.n - 1];
        say(`S${low(index(s.n - 1))} = ${last === null ? '…' : near(last, 7)}${L === undefined ? '' : `    S = ${near(L, 7)}`}`);
        return {...base, graphs: L === undefined ? [] : [graph(flat(L), c(1), true)], dots: [...(s.own ? [list(terms, c(2))] : []), list(sums, c(0))]};
      };
      look.controls = () => [says, many(s), el('div', {className: 'row'}, p.choice('see-terms', t('seeTerms'), s.own, () => { s.own = !s.own; }))];
    } else if (L !== undefined) {
      const spread = Math.max(...terms.filter(v => v !== null).map(v => Math.abs(v - L))) || 1; s.e = Number((spread / 3).toPrecision(2));
      look.axes = () => {
        const base = counting(first, index(s.n - 1), [...terms.slice(0, s.n), L]), inside = v => Math.abs(v - L) < s.e; let last = terms.length - 1; while (last >= 0 && (terms[last] === null || inside(terms[last]))) last--;
        say(`ε = ${near(s.e, 3)}    ${last === terms.length - 1 ? `N > ${index(last)}` : `N = ${last < 0 ? first - 1 : index(last)}`}`);
        return {...base, graphs: [graph(flat(L), c(1), true)], bands: [{x0: null, x1: null, y0: L - s.e, y1: L + s.e, color: c(1)}], dots: [list(terms, c(3), v => !inside(v)), list(terms, c(0), inside)].filter(d => d.list.length)};
      };
      look.controls = () => [says, p.slider('see-e', 'ε', 0, 100, 'any', 100 + Math.log10(s.e / spread) / 3 * 100, v => { s.e = Number((spread * 10 ** (3 * (v - 100) / 100)).toPrecision(2)); }), many(s)];
    } else {
      look.axes = () => { say(''); return {...counting(first, index(s.n - 1), [...terms.slice(0, s.n), ...plot.limits]), graphs: plot.limits.slice(0, 8).map(v => graph(flat(v), c(1), true)), dots: [list(terms, c(0))]}; };
      look.controls = () => [says, many(s)];
    }
  } else if (plot.partial) {
    if (plot.x !== 'x') return;
    const {at, R} = plot, wide = R ? R * 1.6 : 5, s = {n: 4}, base = frame([plot.f ?? plot.partial.at(-1)], at - wide, at + wide, [0]);
    look.axes = () => { say(`n = ${plot.first + s.n}`); return {...base, graphs: [...(plot.f ? [graph(plot.f, c(0))] : []), graph(plot.partial[s.n], c(1))], names: s.n < 5, ...(R && {bands: [{x0: at - R, x1: at + R, y0: null, y1: null, color: c(2)}]})}; };
    look.controls = () => [says, p.slider('see-n', t('termCount'), 0, plot.partial.length - 1, 1, s.n, v => { s.n = v; })];
  } else if (asked.task === 'epsilon') {
    if (!plot.f || asked.x !== 'x') return;
    const f = value(plot.f), a = plot.at, wide = Math.max(2, Math.min(5, Math.abs(a) || 3)), sides = plot.sides.filter(v => v !== null), start = plot.L ?? (sides.length ? sides[0] : 0), base = frame([plot.f], a - wide, a + wide, [0, start]), tall = base.y1 - base.y0, s = {e: Number((tall / 8).toPrecision(1)), L: start};
    look.axes = () => {
      const d = largestDelta(f, a, s.L, s.e, wide * 2), shown = d === null ? 0 : Math.min(d, wide * 2);
      say(`ε = ${near(s.e, 3)}    ${plot.L === null ? `L = ${near(s.L, 3)}    ` : ''}${d === null ? t('noDelta') : d === Infinity ? `δ ≥ ${near(wide * 2, 3)}` : `δ = ${near(d, 3)}`}`);
      const L = plot.L; return {...base, graphs: [graph(plot.f, c(0))], bands: [{x0: null, x1: null, y0: s.L - s.e, y1: s.L + s.e, color: c(1)}, ...(shown ? [{x0: a - shown, x1: a + shown, y0: null, y1: null, color: c(2)}] : [])], points: L !== null && L >= base.y0 && L <= base.y1 ? [{name: '', x: a, y: L, color: c(1)}] : []};
    };
    look.controls = () => [says, p.slider('see-e', 'ε', 0, 100, 'any', 100 + Math.log10(s.e / (tall / 3)) / 2.5 * 100, v => { s.e = Number((tall / 3 * 10 ** (2.5 * (v - 100) / 100)).toPrecision(2)); }), ...(plot.L === null ? [p.slider('see-L', 'L', base.y0, base.y1, 'any', s.L, v => { s.L = Number(v.toPrecision(3)); })] : [])];
  } else if (asked.task === 'study') {
    if (!plot.f || asked.x !== 'x') return;
    const uprights = plot.lines.filter(s => s?.startsWith('x=')), xs = [...plot.points.map(q => q[0]), ...uprights.map(s => value(`${s.slice(2)}+0*x`)(0))], T = plot.period;
    let [lo, hi] = [Math.min(0, ...xs), Math.max(0, ...xs)]; const pad = Math.max(2.5, (hi - lo) * 0.4); [lo, hi] = T ? T < 4 ? [-1.5 * T, 1.5 * T] : [-T, T] : [lo - pad, hi + pad];
    const g = value(plot.f), found = plot.points.filter((q, i, all) => all.findIndex(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-9) === i), base = frame([plot.f], lo, hi, [0, ...(isWave(plot.f) && uprights.length ? [] : found.map(q => q[1]))]);
    const more = T ? found.flatMap(([x, y]) => [-2, -1, 0, 1].map(k => [x + k * T, y])) : found;
    look.axes = () => ({...base, names: true, graphs: [graph(plot.f, c(0)), ...plot.lines.filter(Boolean).filter(s => { const v = s.startsWith('x=') && value(`${s.slice(2)}+0*x`)(0); return v === false || (v >= base.x0 && v <= base.x1); }).map(s => graph(s, c(3), true))], points: more.filter(([x, y]) => x >= base.x0 && x <= base.x1 && y >= base.y0 && y <= base.y1 && !Number.isNaN(g(x))).slice(0, 40).map(([x, y]) => ({name: '', x, y, color: c(1)}))});
    look.controls = () => [];
  } else return;
  p.look = look;
}
