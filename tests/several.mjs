// Checks the answers of js/higher/several.py: against textbook results, and against plain numbers.
// Run: node tests/several.mjs [surface | partial | limit2 | extrema | lagrange | double | drawing]
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree, toTex} from '../js/expression.js';
import {readTwo} from '../js/formula.js';
import {levelLines} from '../js/levels.js';
import {columns} from '../js/higher/space.js';
const here = new URL('../js/', import.meta.url).pathname, py = await loadPyodide({indexURL: `${here}vendor/engine/`});
py.unpackArchive(new Uint8Array(fs.readFileSync(`${here}vendor/engine/library.zip`)), 'zip', {extractDir: py.runPython('import site; site.getsitepackages()[0]')});
for (const name of ['calculus', 'linear', 'analysis', 'several']) py.runPython(fs.readFileSync(`${here}higher/${name}.py`, 'utf8'));
const answer = py.globals.get('answer'), part = process.argv[2], does = name => !part || part === name;
let checks = 0, slow = 0, slowest = ''; const bad = [];
const ok = (what, good) => { checks++; if (!good) bad.push(what); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const list = text => text.split(';').map(v => readTree(v));
const ask = (task, f, rest = {}) => {
  const q = {task, vars: rest.vars ?? ['x', 'y'], f: readTree(f)}; q.shown = toTex(q.f);
  for (const [k, v] of Object.entries(rest)) if (k !== 'vars') q[k] = k === 'g' ? v.split('=').map(s => readTree(s)) : k === 'at' || k === 'way' ? list(v) : k === 'order' ? v : readTree(v);
  const t = performance.now(), r = JSON.parse(answer(JSON.stringify(q))), ms = performance.now() - t; if (ms > slow) { slow = ms; slowest = f; } return r;
};
const says = (r, word) => !!r.notes?.some(n => n[0] === word), two = text => readTwo(text), line = (r, name) => r.lines?.find(l => l.name === name)?.tex;
// Slopes by plain subtraction.
const slopes = (f, x, y, h = 1e-5) => [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)];

const twice = py.runPython(`
import sympy as _s
[k for k in _s.__all__ if k in globals() and globals()[k] is not getattr(_s, k)]`).toJs();
ok(`names used twice: ${twice}`, twice.length === 0);

if (does('surface')) for (const [f, shape, round] of [['x²+y²', 'shapeBowl', 1], ['x²-y²', 'shapeSaddle'], ['x y', 'shapeSaddle'], ['√(x²+y²)', 'shapeCone', 1], ['√(4-x²-y²)', 'shapeSphere', 1], ['√(4-x²-2y²)', 'shapeEllipsoid'], ['x²', 'shapeValley'], ['√(x²+y²+1)', 'shapeHyperboloid2', 1], ['√(x²+y²-1)', 'shapeHyperboloid1', 1], ['x+2y-1', 'shapePlane'], ['e^(-x²-y²)', null, 1], ['1/(x²+y²)', null, 1], ['sin x cos y', null]]) {
  const r = ask('surface', f), names = r.notes?.map(n => n[0]) ?? []; ok(`${f} is ${shape}: ${names}`, shape ? names.includes(shape) : !names.some(n => n.startsWith('shape'))); ok(`${f} round or not`, names.includes('roundSurface') === !!round);
  for (const [x, y] of [[0.3, 0.8], [1.1, -0.7], [-0.4, 0.2]]) { const [a, b] = [two(r.plot.f)(x, y), two(f)(x, y)]; ok(`${f} is drawn as asked`, Number.isNaN(a) ? Number.isNaN(b) : near(a, b)); }
}
if (does('surface')) ok('letters in a surface', ask('surface', 'a x y').trouble === 'surfaceLetters');

if (does('partial')) {
  for (const [f, x, y, way] of [['x²y+y³', 1, 2, [3, 4]], ['√(x²+y²)', 3, 4], ['e^(x y) sin x', 0, 1, [1, -1]], ['x^y', 2, 3], ['ln(x²+y²)', 1, 1, [2, 0]], ['arctg(y/x)', 1, 1], ['x/y', 3, -2, [-1, 5]], ['sin(x y²)', 1, 1.5], ['(x-y)/(x+y)', 2, 1], ['x³-3x y²', -1, 2, [1, 1]], ['√(1+x²y)', 2, 2], ['cos x sin y', 1, 2], ['ln(x/y)', 4, 3]]) {
    const r = ask('partial', f, {at: `${x};${y}`, ...(way && {way: way.join(';')})}); if (!r.plot) { ok(`${f}: ${r.trouble}`, false); continue; }
    const g = two(f), s = slopes(g, x, y); ok(`value of ${f}`, near(r.plot.value, g(x, y))); ok(`checked ${f}`, r.checked === true);
    for (const [k, v] of [['dx', 0], ['dy', 1]]) { ok(`${k} of ${f} at the point`, near(two(r.plot[k])(x, y), s[v], 1e-5)); for (const [a, b] of [[1.3, 0.7], [2.2, 1.9]]) ok(`${k} of ${f} at ${a}, ${b}`, near(two(r.plot[k])(a, b), slopes(g, a, b)[v], 1e-5)); }
    const long = r.lines.find(l => l.name === 'steepest'), told = l => l.about ?? Number(l.tex.split('= ').at(-1)); if (long?.about) ok(`length of the gradient of ${f}`, near(long.about, Math.hypot(...s), 1e-4));
    if (way) { const d = r.lines.find(l => l.name === 'directional'), v = told(d), want = (s[0] * way[0] + s[1] * way[1]) / Math.hypot(...way); if (Number.isFinite(v)) ok(`${f} along ${way}: ${v} and ${want}`, near(v, want, 1e-4)); }
  }
  ok('tangent plane', line(ask('partial', 'x²y+y³', {at: '1;2'}), 'tangentPlane') === 'z = 4 x + 13 y - 20'); ok('another tangent plane', line(ask('partial', 'x²+y²', {at: '1;1'}), 'tangentPlane') === 'z = 2 x + 2 y - 2');
  ok('three letters', line(ask('partial', 'x y z', {vars: ['x', 'y', 'z'], at: '1;2;3'}), 'gradient').includes('\\left(6;\\; 3;\\; 2\\right)'));
  for (const [f, at] of [['√(x²+y²)', '0;0'], ['|x|+y²', '0;1']]) { const r = ask('partial', f, {at}); ok(`${f} has no tangent plane at ${at}`, says(r, 'notSmooth') && !line(r, 'tangentPlane')); }
  ok('no value there', ask('partial', 'x y/(x²+y²)', {at: '0;0'}).trouble === 'noValueAt'); ok('letters stay', ask('partial', 'a x²+b y²').lines[0].tex.endsWith('2 a x'));
}

if (does('limit2')) {
  for (const [f, at, want, how] of [['x y/(x²+y²)', '0;0', null], ['x²y/(x²+y²)', '0;0', '0', 'provenPolar'], ['x²y/(x⁴+y²)', '0;0', null], ['x⁴y/(x⁸+y²)', '0;0', null], ['x²+y', '1;2', '3', 'continuousTwo'], ['(x²-y²)/(x²+y²)', '0;0', null], ['1/(x²+y²)', '0;0', '\\infty'], ['x sin(1/y)', '0;0', '0'], ['x³/(x²+y²)', '0;0', '0', 'provenPolar'], ['x y²/(x²+y⁴)', '0;0', null], ['(x³+y³)/(x²+y²)', '0;0', '0', 'provenPolar'], ['x y/(x+y)', '0;0', null], ['√(x² y²)/(x²+y²)', '0;0', null], ['sin(x y)/x', '0;2', '2'], ['(x²-y²)/(x-y)', '1;1', '2'], ['x/y', '0;0', null], ['(x²+2y²)/(x²+y²)', '0;0', null], ['sin(x²+y²)/(x²+y²)', '0;0', '1']]) {
    const r = ask('limit2', f, {at}), tex = r.lines?.[0].tex ?? r.trouble; ok(`limit of ${f}: ${tex}`, want === null ? tex.endsWith('\\nexists') && says(r, 'pathsDiffer') : tex.endsWith(`= ${want}`)); if (how) ok(`${f} is ${how}: ${JSON.stringify(r.notes)}`, says(r, how));
    if (want === null) ok(`two paths for ${f}`, r.plot.paths.length === 2 && r.plot.paths[0].v !== r.plot.paths[1].v);
  }
  // A walk along each path gives the value written on it.
  for (const f of ['x y/(x²+y²)', 'x²y/(x⁴+y²)', '(x²-y²)/(x²+y²)']) { const r = ask('limit2', f, {at: '0;0'}), g = two(f); for (const {f: path, v} of r.plot.paths) { const w = two(path), t = 1e-3, spots = []; for (let i = 0; i < 40000; i++) { const y = -2 * t + 4 * t * i / 40000; if (Math.abs(w(t, y)) < 2e-4 * t) spots.push([t, y]); } if (Math.abs(w(0, t)) < 1e-12) spots.push([0, t]); ok(`${f} along ${path} = 0 goes to ${v}`, spots.length && spots.some(([x, y]) => near(g(x, y), v, 2e-2))); } }
}

if (does('extrema')) {
  // kind: 1 minimum, -1 maximum, 0 saddle.
  const s2 = Math.SQRT1_2, P = Math.PI;
  for (const [f, points] of [['x²+y²', [[0, 0, 1]]], ['x³+y³-3x y', [[0, 0, 0], [1, 1, 1]]], ['x²-y²', [[0, 0, 0]]], ['x⁴+y⁴-4x y+1', [[-1, -1, 1], [0, 0, 0], [1, 1, 1]]], ['x⁴+y⁴', [[0, 0, 1]]], ['x³-3x y²', [[0, 0, 0]]], ['(y-x²)(y-3x²)', [[0, 0, 0]]], ['x³+3x y²-15x-12y', [[-2, -1, -1], [-1, -2, 0], [1, 2, 0], [2, 1, 1]]], ['x²-x⁴-y²', [[-s2, 0, -1], [0, 0, 0], [s2, 0, -1]]], ['x³+y²-3x', [[-1, 0, 0], [1, 0, 1]]], ['x ln y', [[0, 1, 0]]], ['e^(x²-y)(5-2x+y)', [[1, -2, 0]]], ['sin x+sin y', [[P / 2, P / 2, -1], [P / 2, 3 * P / 2, 0], [3 * P / 2, P / 2, 0], [3 * P / 2, 3 * P / 2, 1]]], ['x²+x y+y²+1/x+1/y', [[3 ** (-1 / 3), 3 ** (-1 / 3), 1]]], ['x y e^(-x²-y²)', [[-s2, -s2, -1], [-s2, s2, 1], [0, 0, 0], [s2, -s2, 1], [s2, s2, -1]]], ['2x²+y²-4x+6y', [[1, -3, 1]]]]) {
    const r = ask('extrema', f), got = r.plot?.points ?? []; ok(`${f}: ${JSON.stringify(got)} ${r.trouble ?? ''}`, got.length === points.length && points.every(([x, y, k]) => got.some(p => near(p.at[0], x) && near(p.at[1], y) && p.kind === k)));
    const g = two(f); for (const p of got) { ok(`value of ${f}`, near(p.value, g(...p.at))); ok(`${f} is flat there`, Math.hypot(...slopes(g, ...p.at)) < 1e-4);
      let up = 0, down = 0; for (let i = 0; i < 720; i++) for (const d of [0.05, 0.02]) { const v = g(p.at[0] + d * Math.cos(i * P / 360), p.at[1] + d * Math.sin(i * P / 360)) - p.value; if (v > 1e-13) up++; if (v < -1e-13) down++; } ok(`${f} around ${p.at}: ${up} up, ${down} down, kind ${p.kind}`, p.kind === 1 ? !down : p.kind === -1 ? !up : up && down); }
  }
  ok('three letters', ask('extrema', 'x²+y²+z²-2x+4y', {vars: ['x', 'y', 'z']}).lines[0].tex.includes('f = -5')); ok('no critical point', says(ask('extrema', 'x+y'), 'noCritical')); ok('a whole line', line(ask('extrema', 'x²+4x y+4y²'), 'wholeLine')?.includes('- 2 y')); ok('the tip of a cone', line(ask('extrema', '√(x²+y²)'), 'tipMinimum')?.includes('f = 0'));
}

if (does('lagrange')) {
  // The largest and smallest value are also searched for by walking along the condition.
  const t = i => i * Math.PI / 5000, walk = (f, path) => { const v = Array.from({length: 10000}, (_, i) => f(...path(t(i)))); return [Math.min(...v), Math.max(...v)]; };
  for (const [f, g, path, count] of [['x+y', 'x²+y²=1', a => [Math.cos(a), Math.sin(a)], 2], ['x²+2y²', 'x²+y²=1', a => [Math.cos(a), Math.sin(a)], 4], ['x³+y³', 'x²+y²=1', a => [Math.cos(a), Math.sin(a)], 6], ['x²y', 'x²+2y²=6', a => [Math.sqrt(6) * Math.cos(a), Math.sqrt(3) * Math.sin(a)], 6], ['x y', 'x²/8+y²/2=1', a => [Math.sqrt(8) * Math.cos(a), Math.sqrt(2) * Math.sin(a)], 4], ['x y', 'x²+y²=2', a => [Math.SQRT2 * Math.cos(a), Math.SQRT2 * Math.sin(a)], 4], ['3x+4y', 'x²+y²=25', a => [5 * Math.cos(a), 5 * Math.sin(a)], 2], ['x²+y²', '(x-1)²+y²=4', a => [1 + 2 * Math.cos(a), 2 * Math.sin(a)], 2]]) {
    const r = ask('lagrange', f, {g}), got = r.plot?.points ?? []; if (!got.length) { ok(`${f} on ${g}: ${r.trouble}`, false); continue; }
    const h = two(f), c = two(r.plot.g), [low, high] = walk(h, path), v = got.map(p => p.value); ok(`${f} on ${g}: ${v}`, near(Math.min(...v), low, 1e-5) && near(Math.max(...v), high, 1e-5) && got.length === count);
    for (const p of got) { ok('the point obeys the condition', Math.abs(c(...p.at)) < 1e-9); const [a, b] = [slopes(h, ...p.at), slopes(c, ...p.at)]; ok(`${f}: both gradients lie on one line`, Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-4); }
    ok('named largest and smallest', r.lines.some(l => l.name === 'largestOn') && r.lines.some(l => l.name === 'smallestOn') && says(r, 'closedCondition'));
  }
  for (const [f, g, name, value] of [['x y', 'x+y=10', 'conditionMaximum', '25'], ['x²+y²', 'x y=1', 'conditionMinimum', '2'], ['x', 'y²=x³', 'conditionMinimum', '0'], ['e^(x y)', 'x³+y³=16', 'conditionMaximum', 'e^{4}']]) { const r = ask('lagrange', f, {g}); ok(`${f} on ${g}: ${line(r, name)}`, line(r, name)?.endsWith(`f = ${value}`) && says(r, 'openCondition')); }
  const xyz = ['x', 'y', 'z'], three = ask('lagrange', 'x+2y+3z', {vars: xyz, g: 'x²+y²+z²=14'}); ok('three letters', line(three, 'largestOn').endsWith('f = 14') && line(three, 'smallestOn').endsWith('f = -14')); ok('distance to a plane', line(ask('lagrange', 'x²+y²+z²', {vars: xyz, g: 'x+y+z=3'}), 'conditionMinimum').endsWith('f = 3')); ok('the same everywhere', ask('lagrange', 'x²+y²', {g: 'x²+y²=4'}).trouble === 'constantOn');
}

if (does('double')) {
  // The middle of each of 700 · 700 small pieces.
  const sum = ({f, order, from, to, low, high}, n = 700) => { const g = two(f), a = two(low), b = two(high); let all = 0; for (let i = 0; i < n; i++) { const u = from + (to - from) * (i + 0.5) / n, p = a(u, 0), q = b(u, 0), h = (q - p) / n; for (let j = 0; j < n; j++) { const v = p + h * (j + 0.5); all += h * (order === 'polar' ? g(v * Math.cos(u), v * Math.sin(u)) * v : order === 'y' ? g(v, u) : g(u, v)); } } return all * (to - from) / n; };
  for (const [f, q, want, parts] of [['x y', {from: '0', to: '1', low: '0', high: 'x'}, 1 / 8, 1], ['e^(y²)', {from: '0', to: '1', low: 'x', high: '1'}, (Math.E - 1) / 2, 1], ['1', {from: '0', to: '1', low: 'x²', high: '√x'}, 1 / 3, 1], ['x+y', {from: '0', to: '2', low: '0', high: '2-x'}, 8 / 3, 1], ['x', {order: 'y', from: '0', to: '1', low: 'y', high: '2-y'}, 1, 2], ['sin y/y', {from: '0', to: 'π', low: 'x', high: 'π'}, 2, 1], ['x²y', {from: '-1', to: '1', low: 'x²', high: '1'}, 4 / 21, 1], ['1', {from: '-1', to: '1', low: '-√(1-x²)', high: '√(1-x²)'}, Math.PI, 1], ['sin(x²+y²)', {from: '0', to: '1', low: '0', high: '1'}, 0.5612903984, 1], ['x cos y', {from: '0', to: '1', low: '0', high: 'x²'}, (1 - Math.cos(1)) / 2, 1], ['x', {from: '0', to: 'π/2', low: '0', high: 'sin x'}, 1, 1], ['x+y', {order: 'y', from: '0', to: '2', low: 'y/2', high: '3-y'}, 6], ['x²+y²', {order: 'polar', from: '0', to: '2π', low: '0', high: '2'}, 8 * Math.PI], ['√(4-x²-y²)', {order: 'polar', from: '0', to: '2π', low: '0', high: '2'}, 16 * Math.PI / 3], ['1', {order: 'polar', from: '0', to: 'π', low: '0', high: '2sin φ'}, Math.PI], ['x', {order: 'polar', from: '0', to: 'π/2', low: '1', high: '2'}, 7 / 3]]) {
    const r = ask('double', f, {order: 'x', ...q}); if (!r.plot) { ok(`${f}: ${r.trouble}`, false); continue; }
    ok(`∬ ${f}: ${r.plot.value}`, near(r.plot.value, want, 1e-9)); ok(`∬ ${f} by adding: ${sum(r.plot)}`, near(sum(r.plot), want, 2e-3)); if (parts) ok(`other order of ${f}: ${line(r, 'otherOrderIs')}`, line(r, 'otherOrderIs')?.split('\\int').length === 1 + 2 * parts);
    // So do the columns of the picture.
    const got = columns({...r.plot, bars: 40}, r.plot.f).reduce((all, [, h, area]) => all + h * area, 0); ok(`columns of ${f}: ${got}`, near(got, want, 0.02));
  }
  ok('the integral over the whole plane', ask('double', 'e^(-x²-y²)', {order: 'polar', from: '0', to: '2π', low: '0', high: '∞'}).lines.at(-1).tex.endsWith('= \\pi')); ok('letters', ask('double', 'x y', {order: 'x', from: '0', to: 'a', low: '0', high: 'b'}).lines[0].tex.endsWith('\\frac{a^{2} b^{2}}{4}')); ok('ends that change places', says(ask('double', '1', {order: 'x', from: '0', to: '3', low: 'x', high: '3x-x²'}), 'endsCross'));
}

if (does('drawing')) {
  // Each drawn level line lies where the function has that value.
  for (const [text, values] of [['x²-y²', [-4, -1, 0, 1, 4]], ['x²+y²', [1, 4]], ['x y', [-2, 0, 2]], ['sin x cos y', [0.5]], ['√(4-x²-y²)', [1]]]) {
    const f = two(text); for (const v of values) { const points = levelLines(text, v, [-3, 3, -3, 3]).flat(); ok(`level ${v} of ${text} is drawn`, points.length > 10); ok(`level ${v} of ${text} is in its place`, points.every(([x, y]) => Math.abs(f(x, y) - v) < 0.03)); }
  }
  const all = levelLines('x²+y²', 4, [-3, 3, -3, 3]).flat().map(([x, y]) => Math.atan2(y, x)).sort((a, b) => a - b); ok('a circle has no gaps', all.every((a, i) => !i || a - all[i - 1] < 0.1));
}
console.log(bad.slice(0, 30).join('\n')); console.log(`${checks} checks, ${bad.length} failed, slowest answer ${Math.round(slow)} ms (${slowest})`); process.exit(bad.length ? 1 : 0);
