// The part of the "Higher math" panel for differential equations: reading them, examples and pictures.
import {readTree, lettersOf, toTex} from '../expression.js';
import {readTwo} from '../formula.js';
import {newAxes} from '../axes.js';
import {nice} from '../levels.js';
import {frame, isWave, value} from './frame.js';
import {Unclear} from './matrices.js';
import {t, el} from '../dom.js';

export const ODES = ['ode', 'odesystem'];
export const FIRST_ODES = {ode: {f: "y' = x y", at: ''}, odesystem: {f: 'x+y', g: '4x+y', at: ''}};
export const ODE_SIGNS = ['′', '²', '^', '√(', '/', 'e^(', 'dx', 'dy', '='];
export const EXAMPLES_ODES = {
  ode: [["y' = x y", 'y(0) = 2'], ["y' = y(1-y)", 'y(0) = 1/2'], ["y'+y = x", 'y(0) = 1'], ["x y'-2y = x³ e^x"], ["y' = (x²+y²)/(x y)", 'y(1) = 2'], ["y'+y/x = x y²"], ['(3x²+6x y²)dx+(6x²y+4y³)dy = 0'], ["y' = (x+y)²"], ["y' = x²+y²"],
    ["y''-3y'+2y = 0"], ["y''+y = 0", "y(0) = 1; y'(0) = 0"], ["y''+2y'+5y = 0"], ["y''+y = sin x"], ["y''+y = 1/cos x"], ["x²y''-2y = x²"], ["y'''-y' = x"], ["x''+0,2x'+x = 0", "x(0) = 2; x'(0) = 0"], ["y''+sin y = 0"]].map(([f, at = '']) => ({f, at})),
  odesystem: [['y', '-x'], ['x+y', '4x+y', 'x(0) = 1; y(0) = 0'], ['-x', '-2y'], ['x-y', 'x+y'], ['y', '-x-0,5y'], ['x(1-y)', 'y(x-1)'], ['y', '-sin x'], ['y', 'x-x³'], ['x(3-x-2y)', 'y(2-x-y)'], ['-y+x(1-x²-y²)', 'x+y(1-x²-y²)']].map(([f, g, at = '']) => ({f, g, at}))
};

/* ---------- reading ---------- */
// Every way to write a prime.
const primes = text => String(text ?? '').replace(/⁗/g, "''''").replace(/[‴]/g, "'''").replace(/[″"”“]/g, "''").replace(/[′’‘ʹ´`]/g, "'").replace(/⁽([¹²³⁴])⁾/g, (_, n) => "'".repeat('¹²³⁴'.indexOf(n) + 1)).replace(/[−–]/g, '-').replace(/х/g, 'x').replace(/у/g, 'y');
const RATE = /d\s*([a-z])\s*\/\s*d\s*([a-z])(?![a-z])/g, RATE2 = /d\s*(?:²|\^\s*2)\s*([a-z])\s*\/\s*d\s*([a-z])\s*(?:²|\^\s*2)/g, PRIMED = /([a-zα-ω])\s*('+)/g, SMALL = /d\s*([a-z])(?![a-z]*\s*\()/g;
const tree = (text, id) => { try { return readTree(text); } catch (e) { throw new Unclear(e.piece ? 'formulaUnknown' : 'mathInput', e.piece, id); } };
// y′, dy/dx, dx and dy become letters of their own. shown keeps them as they were written, for printing.
function readEquation(raw) {
  const text = primes(raw).toLowerCase(), fail = (word, piece = '') => { throw new Unclear(word, piece, 'higher-f'); };
  const pairs = [...text.matchAll(RATE2), ...text.matchAll(RATE)].map(m => [m[1], m[2]]), without = text.replace(RATE2, '1').replace(RATE, '1'), primed = [...text.matchAll(PRIMED)].map(m => m[1]), small = [...new Set([...without.matchAll(SMALL)].map(m => m[1]))];
  let fn = primed[0] ?? pairs[0]?.[0] ?? (small.length === 2 ? small.find(l => l === 'y') ?? small.find(l => l !== 't') : undefined); if (!fn) fail('odeNoPrime');
  let x = pairs[0]?.[1] ?? small.find(l => l !== fn);
  if ([...primed, ...pairs.map(p => p[0])].some(l => l !== fn)) fail('odeTwoNames');
  const free = () => { let found = []; try { found = text.replace(PRIMED, '1').split('=').flatMap(s => [...lettersOf(readTree(s))]); } catch { /* it is refused below */ } return ['x', 't'].find(l => l !== fn && found.includes(l)) ?? (fn === 'x' ? 't' : 'x'); };
  x ??= free(); if (x === fn || pairs.some(p => p[1] !== x) || small.some(l => l !== x && l !== fn)) fail('odeTwoNames');
  // y(x) is only the name of the function.
  const named = text.replace(new RegExp(`${fn}\\s*('*)\\s*\\(\\s*${x}\\s*\\)`, 'g'), `${fn}$1`), sides = named.split('='); if (sides.length > 2 || sides.some(s => !s.trim())) fail('odeOneSign');
  const turn = (s, rate, dx, dy) => s.replace(RATE2, `(${rate(2)})`).replace(RATE, `(${rate(1)})`).replace(SMALL, (_, l) => l === x ? `(${dx})` : `(${dy})`).replace(PRIMED, (_, l, p) => { if (p.length > 4) fail('odeRoots'); return `(${l}_${p.length})`; });
  const math = sides.map(s => tree(turn(s, k => `${fn}_${k}`, '1', `${fn}_1`), 'higher-f')), shown = sides.map(s => tree(turn(s, k => `d_${10 + k}`, 'd_21', 'd_22'), 'higher-f'));
  if (math.length < 2) { math.push(['n', '0']); shown.push(['n', '0']); }
  const print = s => toTex(s).replaceAll('d_{11}', `\\frac{d${fn}}{d${x}}`).replaceAll('d_{12}', `\\frac{d^{2}${fn}}{d${x}^{2}}`).replaceAll('d_{21}', `\\,d${x}`).replaceAll('d_{22}', `\\,d${fn}`).replace(new RegExp(`(\\\\[a-z]+|${fn})_\\{([1-4])\\}`, 'g'), (_, l, k) => `${l}${"'".repeat(Number(k))}`);
  return {fn, x, math, tex: shown.map(s => print(s).replace(/(^|[{(])\\,d/g, '$1d')).join('=')};
}
// "y(0) = 1; y'(0) = 0"
function readStarts(raw, names) {
  const text = primes(raw).trim(); if (!text) return [];
  const ONE = "[a-zA-Z]\\s*'*\\s*\\([^=]*\\)\\s*=", fail = () => { throw new Unclear('startsHelp', '', 'higher-at'); };
  return text.split(new RegExp(`(?:[;,\\s]+)(?=${ONE})|;`)).map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^([a-zA-Z])\s*('*)\s*\((.*)\)\s*=\s*([^=]+)$/), fn = m?.[1].toLowerCase(); if (!m || !names.includes(fn)) fail();
    return {fn, primes: m[2].length, at: tree(m[3], 'higher-at'), value: tree(m[4].replace(/[,;]$/, ''), 'higher-at')};
  });
}
const startsTex = all => all.map(s => `${s.fn}${"'".repeat(s.primes)}(${toTex(s.at)})=${toTex(s.value)}`).join(',\\; ');
// One side of a system, with or without "x' =" before it.
const sideOf = (raw, name, id) => {
  const text = primes(raw).toLowerCase(), m = text.match(/^\s*(?:([a-z])\s*'|d\s*([a-z])\s*\/\s*d\s*t)\s*=(.*)$/); if (m && (m[1] ?? m[2]) !== name) throw new Unclear('odeSides', '', id);
  if (/['=]/.test(m ? m[3] : text)) throw new Unclear('odeSides', '', id); return tree(m ? m[3] : text, id);
};
export function odeQuestion({task, now}) {
  const asked = {task, ...Object.fromEntries(Object.keys(FIRST_ODES[task]).filter(k => String(now[k] ?? '').trim()).map(k => [k, now[k]]))};
  if (task === 'ode') { const {fn, x, math} = readEquation(now.f); return {question: {task, fn, x, eq: math, starts: readStarts(now.at, [fn]).map(s => ({k: s.primes, at: s.at, value: s.value}))}, asked}; }
  const names = ['x', 'y'], sides = [sideOf(now.f, 'x', 'higher-f'), sideOf(now.g, 'y', 'higher-g')];
  const starts = readStarts(now.at, names).map(s => { if (s.primes) throw new Unclear('startsHelp', '', 'higher-at'); return {k: names.indexOf(s.fn), at: s.at, value: s.value}; });
  return {question: {task, names, x: 't', sides, starts}, asked};
}
export function odeTex(text, {task, now}) {
  if (task === 'ode') { const e = readEquation(text); let starts = []; try { starts = readStarts(now.at, [e.fn]); } catch { /* half typed */ } return `${e.tex}${starts.length ? `,\\quad ${startsTex(starts)}` : ''}`; }
  return `\\begin{cases} x' = ${toTex(sideOf(now.f, 'x', 'higher-f'))} \\\\ y' = ${toTex(sideOf(now.g, 'y', 'higher-g'))} \\end{cases}`;
}
export const odeExamples = task => EXAMPLES_ODES[task].map(e => ({label: `${task === 'ode' ? e.f : `x' = ${e.f},  y' = ${e.g}`}${e.at ? `,  ${e.at}` : ''}`.replaceAll("'", '′'), use: p => { p.fields[task] = {...e}; }}));
export function odeForm({task}, {field, signs}) {
  const row = (...all) => el('div', {className: 'row typed'}, ...all), help = word => el('p', {className: 'help', textContent: t(word)});
  return [...(task === 'ode' ? [row(field('f', '', t('odeInput'), true))] : [row(field('f', 'x′ =', t('odeSides'), true)), row(field('g', 'y′ =', t('odeSides'), true))]), el('div', {className: 'row'}, ...signs), el('div', {id: 'higherPreview'}), row(field('at', t('odeStarts'), t('startsHelp'), true)), help(task === 'ode' ? 'odeInput' : 'odeSystemHelp')];
}

/* ---------- pictures ---------- */
const near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−'), tidy = v => Number(v.toPrecision(12)) || 0, low = n => '₀₁₂₃₄₅₆₇₈₉'[n], typed = v => tidy(v).toFixed(12).replace(/\.?0+$/, '');
export function odePicture(p) {
  const {plot} = p.answer; p.look = {}; if (!plot) return; if (plot.basis) solutions(p, plot); else directions(p, plot);
}
// The solutions of a linear equation of higher order, with a slider for each of its constants.
function solutions(p, {basis, part, names, values, marks}) {
  const c = p.colours(), says = el('p', {id: 'higherSays'}), all = [...basis, part], known = all.every(b => { try { readTree(b, 'x'); return true; } catch { return false; } }); if (!known) return;
  const s = {c: (values ?? basis.map(() => 1)).slice(), many: false}, first = s.c.slice(), right = Number.isNaN(basis.concat(part).reduce((sum, b) => sum + value(b)(-1), 0)), wave = all.some(isWave), after = names[0] === 't' || right;
  const text = cs => { const parts = cs.map((k, i) => { const b = basis[i], v = Number(k.toFixed(6)); return !v ? '' : b === '1' ? typed(v) : v === 1 ? b : v === -1 ? `-${/[+]|\s-/.test(b) ? `(${b})` : b}` : `${typed(v)}*(${b})`; }).concat(part === '0' ? '' : part).filter(Boolean); return parts.reduce((sum, b) => !sum ? b : b.startsWith('-') ? `${sum} - ${b.slice(1)}` : `${sum} + ${b}`, '') || '0'; };
  const xs = marks.map(m => m[0]), long = wave ? 4 * Math.PI : 10, size = x => Math.max(...basis.map(b => Math.abs(value(b)(x)) || 0)), fades = Math.log(size(-6) / size(6)),
    // Of swings that fade or grow, mostly the side is shown where they stay small.
    lo = after ? 0 : Math.min(wave && fades > 2 ? -Math.PI / 2 : wave && fades < -2 ? Math.PI / 2 - long : -long / 2, ...xs.map(x => x - 1)), base = {...frame([text(s.c), text(basis.map(() => 1))], lo, Math.max(lo + long, ...xs.map(x => x + 1)), [0, ...marks.map(m => m[1])]), names: false, xName: names[0], yName: names[1]};
  const graph = (cs, color, dash) => ({id: `c${color}`, text: text(cs), color, ...(dash && {dash: true})}), most = i => Math.max(4, Math.abs(first[i]) * 2);
  p.look = {draw: true, axes: () => {
    says.textContent = s.c.map((v, i) => `C${low(i + 1)} = ${near(v)}`).join('    ');
    return {...base, graphs: [...(s.many ? [-2, -1, 1, 2].map(k => graph(s.c.map((v, i) => i ? v : v + k), c(0), true)) : []), graph(s.c, c(1))], points: marks.map(([x, y], i) => ({id: `m${i}`, name: '', x, y, color: c(2)}))};
  }, controls: () => [says, ...s.c.map((v, i) => p.slider(`see-c${i + 1}`, `C${low(i + 1)}`, -most(i), most(i), 'any', v, w => { const r = nice(most(i) / 40); s.c[i] = tidy(Math.round(w / r) * r); })),
    el('div', {className: 'row'}, p.choice('see-many', t('odeFamily'), s.many, () => { s.many = !s.many; }), ...(values ? [el('button', {id: 'see-first', textContent: t('odeFirst'), onclick: () => { s.c = first.slice(); p.show(); }})] : []))]};
}
// How the flow leaves or enters beside a point where it rests: the directions of the straight ways of a saddle.
function straightWays(plot, [x, y]) {
  const f = readTwo(plot.dx), g = readTwo(plot.dy), h = 1e-5, a = (f(x + h, y) - f(x - h, y)) / (2 * h), b = (f(x, y + h) - f(x, y - h)) / (2 * h), c = (g(x + h, y) - g(x - h, y)) / (2 * h), d = (g(x, y + h) - g(x, y - h)) / (2 * h), half = (a + d) / 2, root = Math.sqrt(Math.max(0, half * half - a * d + b * c));
  return [half + root, half - root].map(k => { const v = Math.hypot(b, k - a) > Math.hypot(k - d, c) ? [b, k - a] : [k - d, c], s = Math.hypot(...v); return [v[0] / s, v[1] / s]; }).filter(v => v.every(Number.isFinite));
}
// The field of directions, the curves that follow it, and the points of rest of a system.
function directions(p, plot) {
  const c = p.colours(), {names, flow} = plot, points = plot.points ?? [], says = el('p', {id: 'higherSays'}), kind = k => /Unstable/.test(k) ? c(1) : /Stable/.test(k) ? c(2) : /Saddle/.test(k) ? c(3) : c(4);
  const saddles = points.filter(q => q.kind === 'restSaddle'), given = plot.starts.map(([x, y]) => ({x, y, color: c(1)})), s = {field: true, many: !given.length, ways: saddles.length > 0 || !!plot.lines?.length, starts: given.slice(), last: null};
  // Everything that matters is seen at first.
  const seen = [...points.map(q => q.at), ...plot.starts], mid = i => seen.length ? (Math.min(...seen.map(q => q[i])) + Math.max(...seen.map(q => q[i]))) / 2 : 0, around = i => seen.every(q => Math.abs(q[i]) < 4) ? 0 : mid(i), [mx, my] = [around(0), around(1)], reach = (i, m) => Math.max(0, ...seen.map(q => Math.abs(q[i] - m)));
  const small = flow && points.length && !plot.linear && Math.max(reach(0, mx), reach(1, my)) < 1.7, step = small ? 0.5 : nice(Math.max(1, reach(0, mx) / 7.4, reach(1, my) / 4)), wide = Math.max(6, Math.ceil(reach(0, mx) / step + 0.6)), at = m => Math.round(m / step) * step;
  const base = {...newAxes, names: false, grid: false, x0: tidy(at(mx) - wide * step), x1: tidy(at(mx) + wide * step), y0: tidy(at(my) - 5 * step), y1: tidy(at(my) + 5 * step), sx: step, sy: step, xName: names[0], yName: names[1]};
  const way = (q, v, k) => ({x: q.at[0] + v[0] * k, y: q.at[1] + v[1] * k, color: c(3), plain: true, dash: true}), solve = p.asked.task === 'ode' ? !flow && !p.answer.notes.some(n => n[0] === 'odeNoFormula') : !!plot.linear;
  const ways = () => plot.linear ? points.flatMap(q => (plot.lines ?? []).flatMap(v => { const l = Math.hypot(...v); return [1, -1].map(k => way(q, v, k * step / l)); })) : saddles.flatMap(q => straightWays(plot, q.at).flatMap(v => [1, -1].map(k => way(q, v, k * step * 0.004))));
  const free = () => s.starts.filter(q => !given.includes(q)), told = q => flow ? `(${near(q.x)}; ${near(q.y)})` : `${names[1]}(${near(q.x)}) = ${near(q.y)}`;
  const keep = q => { s.last = q; says.textContent = q ? told(q) : ''; };
  // A tap goes to a crossing of the grid when one is near.
  const round = (v, o) => { const g = Math.round(v / o.sx) * o.sx; return tidy(Math.abs(v - g) < o.sx * 0.16 ? g : Math.round(v / o.sx * 20) * o.sx / 20); };
  p.look = {draw: true,
    axes: () => ({...base, points: points.map((q, i) => ({id: `m${i}`, name: points.length > 1 ? `M${[...String(i + 1)].map(low).join('')}` : 'M', x: q.at[0], y: q.at[1], color: kind(q.kind)})), flow: {dx: plot.dx, dy: plot.dy, ...(flow && {arrows: true}), ...(s.field && {field: true}), ...(s.many && {family: flow ? 14 : 8}), color: c(0), starts: [...(s.ways ? ways() : []), ...s.starts]}}),
    tap: ([x, y], o) => { const q = {x: round(x, o), y: round(y, o), color: c(1)}; if (s.starts.length > 30) s.starts.splice(given.length, 1); s.starts.push(q); keep(q); p.show(); },
    // Holding a point moves its curve.
    grab: ([x, y], o, far) => { const q = [...free()].reverse().find(a => Math.hypot(a.x - x, a.y - y) / o.sx * o.gap < far); if (!q) return null; let mine = q; return ([u, v]) => { const next = {...mine, x: round(u, o), y: round(v, o)}; s.starts = s.starts.map(a => a === mine ? next : a); mine = next; keep(next); p.drawSoon(); return () => p.show(); }; },
    controls: () => [says, el('div', {className: 'row'}, p.choice('see-field', t('odeField'), s.field, () => { s.field = !s.field; }), p.choice('see-many', t('odeFamily'), s.many, () => { s.many = !s.many; }), ...(saddles.length || plot.lines?.length ? [p.choice('see-ways', t(plot.linear ? 'odeStraight' : 'odeBorders'), s.ways, () => { s.ways = !s.ways; })] : []), ...(free().length ? [el('button', {id: 'see-clear', textContent: t('odeClear'), onclick: () => { s.starts = given.slice(); keep(null); p.show(); }})] : [])),
      ...(solve && s.last && s.starts.includes(s.last) ? [el('button', {id: 'see-solve', textContent: `${t('odeSolveWith')} ${flow ? `${names[0]}(0) = ${near(s.last.x)}; ${names[1]}(0) = ${near(s.last.y)}` : told(s.last)}`, onclick: () => { const {x, y} = s.last; p.now.at = flow ? `${names[0]}(0) = ${typed(x)}; ${names[1]}(0) = ${typed(y)}` : `${names[1]}(${typed(x)}) = ${typed(y)}`; p.calculate(); }})] : []),
      el('p', {textContent: t(flow ? 'odeTapFlow' : 'odeTap')}), ...(points.length ? [p.legend([['restNodeStable', 'legendStable'], ['restNodeUnstable', 'legendUnstable'], ['restSaddle', 'legendSaddle'], ['restCentre', 'legendCentre']].filter(([k]) => points.some(q => kind(q.kind) === kind(k))).map(([k, word]) => [kind(k), word]))] : [])]};
}
