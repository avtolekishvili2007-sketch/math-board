// Checks the answers of js/higher/several.py: against textbook results, and against plain numbers.
// Run: node tests/several.mjs [surface | partial | limit2 | extrema | lagrange | double | drawing | whole]
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree, rootSurface, toTex, toText, withNumber} from '../js/expression.js';
import {readTwo, readThree} from '../js/formula.js';
import {curveRange, domainRange, netOf, slices, spanOf} from '../js/ranges.js';
import {levelLines} from '../js/levels.js';
import {cleanSpace, columns, reachOf, rootOf} from '../js/higher/space.js';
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
  for (const [k, v] of Object.entries(rest)) if (k !== 'vars') q[k] = k === 'g' && task === 'lagrange' ? v.split('=').map(s => readTree(s)) : k === 'at' || k === 'way' ? list(v) : k === 'order' ? v : readTree(v);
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
if (does('surface')) {
  const both = (text, vars = ['x', 'y', 'z']) => { const [f, g] = text.split('='); return ask('surface', f, {g, vars}); };
  for (const [text, shape, round] of [['x²+y²+z²=9', 'spaceSphere'], ['x²+y²+z²-2x+4z=1', 'spaceSphere'], ['x²/9+y²/4+z²=1', 'spaceEllipsoid'], ['x²+y²-z²=1', 'spaceHyperboloid1', 'roundSurface'], ['z²-x²-y²=1', 'spaceHyperboloid2', 'roundSurface'], ['x y+z²=1', 'spaceHyperboloid1'], ['z²=x²+y²', 'spaceCone', 'roundSurface'], ['x²=y²+z²', 'spaceCone', 'roundX'], ['x²+y²=4', 'spaceRoundTube', 'roundSurface'], ['x²+4z²=4', 'spaceTube'], ['x²-y²=1', 'spaceHyperbolicTube'], ['x²-y²=0', 'spacePlanes'], ['x²=4', 'spacePlanes'], ['y=x²', 'shapeValley'], ['x²+y²=2z', 'shapeBowl', 'roundSurface'], ['x²-y²=z', 'shapeSaddle'], ['x y=z', 'shapeSaddle'], ['x+2y-z=1', 'shapePlane'], ['(√(x²+y²)-4)²+z²=4', 'spaceTorus', 'roundSurface'], ['(x²+y²+z²+12)²=64(x²+y²)', 'spaceTorus', 'roundSurface'], ['(√(y²+z²)-3)²+x²=1', 'spaceTorus', 'roundX'], ['x y z=1', null], ['x⁴+y⁴+z⁴=1', null]]) {
    const r = both(text), names = r.notes?.map(n => n[0]) ?? []; ok(`${text} is ${shape}: ${names} ${r.trouble ?? ''}`, shape ? names[0] === shape : !names.some(n => /^(shape|space)/.test(n))); ok(`${text} round about ${round}: ${names}`, names.filter(n => n.startsWith('round')).join() === (round ?? ''));
  }
  ok('centre and radius', line(both('x²+y²+z²-2x+4z=1'), 'centreRadius') === 'C\\left(1;\\; 0;\\; -2\\right),\\quad r = \\sqrt{6}'); ok('sizes of a torus', line(both('(√(x²+y²)-4)²+z²=4'), 'torusSizes') === 'R = 4,\\quad r = 2'); ok('solved for z', both('x²+y²+z²=9').lines.filter(l => l.name === 'solvedForZ').length === 2);
  for (const text of ['x²+y²+z²=-1', 'x²+y²+z²=100000', '1=2']) ok(`${text} has nothing to draw`, both(text).trouble === 'nothingInSpace'); ok('another letter in an equation', both('a x=z').trouble === 'onlyThree');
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
  ok('three letters', ask('extrema', 'x²+y²+z²-2x+4y', {vars: ['x', 'y', 'z']}).lines[0].tex.includes('f = -5')); ok('no critical point', says(ask('extrema', 'x+y'), 'noCritical')); ok('a whole line', line(ask('extrema', 'x²+4x y+4y²'), 'wholeMinimum')?.includes('- 2 y')); ok('the tip of a cone', line(ask('extrema', '√(x²+y²)'), 'tipMinimum')?.includes('f = 0'));
  // Whole circles, and lines that do not go on for ever.
  for (const [f, name, want] of [['√(2²-(√(x²+y²)-4)²)', 'wholeMaximum', 'x^{2} + y^{2} = 16,\\quad f = 2'], ['(x²+y²-1)²', 'wholeMinimum', 'x^{2} + y^{2} = 1,\\quad f = 0'], ['x²', 'wholeMinimum', 'x = 0,\\; y \\in \\mathbb{R},\\quad f = 0'], ['√(1-x²)', 'wholeMaximum', 'x = 0,\\; y \\in \\mathbb{R},\\quad f = 1'], ['x²√(3-y)', 'wholeMinimum', 'x = 0,\\; y \\le 3,\\quad f = 0'], ['x²√(4-y²)', 'wholeMinimum', 'x = 0,\\; -2 \\le y \\le 2,\\quad f = 0']]) {
    const r = ask('extrema', f), got = r.lines?.filter(l => l.name === name).map(l => l.tex) ?? []; ok(`${f}: ${got} ${r.trouble ?? ''}`, got.length === 1 && got[0] === want);
    const g = two(f), [curve] = r.plot.curves, h = two(curve.f), on = levelLines(curve.f, 0, [-5, 5, -5, 5]).flat().filter(([x, y]) => !Number.isNaN(g(x, y)) && Math.abs(y) < 1.9); ok(`the curve of ${f} is flat`, on.length > 8 && on.every(p => Math.abs(h(...p)) < 1e-2) && on.filter(p => Math.hypot(...slopes(g, ...p)) < 0.02).length === on.length);
  }
}

if (does('whole')) {
  // The range holds the whole domain, and not much more.
  for (const [text, box] of [['√(4-(√(x²+y²)-4)²)', [-6, 6, -6, 6]], ['√(9-x²-y²)', [-3, 3, -3, 3]], ['√(100-x²-4y²)', [-10, 10, -5, 5]], ['√(0.01-x²-y²)', [-0.1, 0.1, -0.1, 0.1]], ['√(1-(x-20)²-(y-5)²)', [19, 21, 4, 6]], ['ln(4-x²-y²)', [-2, 2, -2, 2]], ['arcsin x+arcsin y', [-1, 1, -1, 1]]]) {
    const {range, closed} = domainRange(text, [0, 0], 3); ok(`${text} is shown whole: ${range}`, closed && box.every((v, k) => k % 2 ? range[k] > v && range[k] < v + (box[k] - box[k - 1]) * 0.15 : range[k] < v && range[k] > v - (box[k + 1] - box[k]) * 0.15));
  }
  for (const text of ['x²+y²', 'x y', 'e^(x y)', '1/(x²+y²)', 'x/y', 'ln(x y)', '√(sin x)']) { const {range, closed} = domainRange(text, [0, 0], 3); ok(`${text} stays as it was: ${range}`, !closed && range.join() === '-3,3,-3,3'); }
  { const {range} = domainRange('√(x²+y²-25)', [0, 0], 3); ok(`a hole does not fill the picture: ${range}`, range[1] > 6 && range[1] < 12); const half = domainRange('√x+y', [0, 0], 3).range; ok(`√x begins at zero: ${half}`, half[0] <= 0 && half[0] > -1 && half[1] >= 6 && half[2] === -3); }
  ok('a closed condition', [[-Math.sqrt(8), 0], [Math.sqrt(8), 1], [-Math.SQRT2, 2], [Math.SQRT2, 3]].every(([v, k]) => Math.abs(curveRange('x²/8+y²/2-1')[k] - v) < 0.06)); ok('an open one', curveRange('x y-1') === null && curveRange('x+2y-5') === null);
  // Surfaces given by an equation: the box, the pieces on the surface, no holes, and the right area.
  const area = net => net.reduce((all, p) => { for (let i = 1; i + 1 < p.length; i++) { const [a, b, c] = [p[0], p[i], p[i + 1]], u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); all += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return all; }, 0);
  for (const [text, box, want] of [['x²+y²+z²-9', [-3, 3, -3, 3, -3, 3], 36 * Math.PI], ['(√(x²+y²)-4)²+z²-4', [-6, 6, -6, 6, -2, 2], 32 * Math.PI ** 2], ['(√(y²+z²)-3)²+x²-1', [-1, 1, -4, 4, -4, 4], 12 * Math.PI ** 2], ['(x-5)²+y²+z²-1', [4, 6, -1, 1, -1, 1], 4 * Math.PI], ['x²/9+y²/4+z²-1', [-3, 3, -2, 2, -1, 1], 48.882], ['x²+y²+z²-900', [-30, 30, -30, 30, -30, 30], 3600 * Math.PI]]) {
    const {box: got, closed, equal} = spanOf(text), F = readThree(text), net = netOf(text, got), long = Math.max(...got) - Math.min(...got); ok(`${text} is shown whole: ${got}`, closed && equal && box.every((v, k) => k % 2 ? got[k] > v && got[k] < v + (box[k] - box[k - 1]) * 0.18 : got[k] < v && got[k] > v - (box[k + 1] - box[k]) * 0.18));
    ok(`pieces of ${text} lie on it`, net.length > 1000 && net.flat().every(p => { const h = 1e-5 * long, g = Math.hypot(...p.map((v, i) => { const q = [...p], r = [...p]; q[i] += h; r[i] -= h; return (F(...q) - F(...r)) / (2 * h); })); return Math.abs(F(...p)) / g < long * 2e-3; }));
    const sides = new Map(), name = p => p.map(v => v.toFixed(9)).join(); for (const p of net) p.forEach((a, i) => { const key = [name(a), name(p[(i + 1) % p.length])].sort().join('|'); sides.set(key, (sides.get(key) ?? 0) + 1); }); ok(`${text} has no holes`, [...sides.values()].every(n => n % 2 === 0));
    ok(`area of ${text}: ${area(net)}, not ${want}`, near(area(net), want, 0.012)); const ring = slices(net, 'z', got[4] + (got[5] - got[4]) * 0.53).flat(); ok(`${text} is cut`, ring.length > 40 && ring.every(p => Math.abs(p[2] - got[4] - (got[5] - got[4]) * 0.53) < 1e-9));
  }
  for (const text of ['x²+y²-z²-1', 'z²-x²-y²', 'x²+y²-4', 'x²-y²-z', 'y-x²', 'x y z-1', 'x+y+z-1', 'x²+y²-z²-25', 'sin x+sin y+sin z', 'x²-4']) { const s = spanOf(text), net = s && netOf(text, s.box); ok(`${text} is seen: ${s?.box}`, s && !s.closed && s.equal && net.length > 500); }
  ok('a pole is no surface', netOf('1/x', [-3, 3, -3, 3, -3, 3]).length === 0); ok('nothing far away', spanOf('x²+y²+z²+1') === null); { const {box} = spanOf('x²+y²-z²-1'), rim = netOf('x²+y²-z²-1', box).flat().filter(p => p[2] > box[5] - 0.05); ok('a hyperboloid ends in a whole circle', rim.length > 20 && rim.every(([x, y]) => x > box[0] && x < box[1] && y > box[2] && y < box[3])); }
  // The two halves of a surface with a root.
  for (const [text, from] of [['√(4-(√(x²+y²)-4)²)', 0], ['3-2√(4-x²)', 3], ['-√(1-x²-y²)', 0], ['x²+√(9-y²)', null], ['x√(9-x²-y²)/2', 0], ['(4-x²)^(1/2)', 0], ['1+√(x²+y²)', 1]]) {
    const r = rootSurface(readTree(text)), F = readThree(r.equation), f = two(text), [low, high] = [two(r.low), two(r.high)], up = rootOf(text).above; ok(`${text} begins at ${r.from}`, r.from === from);
    let seen = 0; for (let x = -5.9; x < 6; x += 0.7) for (let y = -5.9; y < 6; y += 0.7) { const z = f(x, y), [a, b] = [low(x, y), high(x, y)]; if (Number.isNaN(z)) { ok('no value on both', Number.isNaN(a) && Number.isNaN(b)); continue; } seen++; ok(`both halves of ${text}`, Math.abs(F(x, y, a)) < 1e-9 * (1 + a * a) * 100 && Math.abs(F(x, y, b)) < 1e-9 * (1 + b * b) * 100 && near(b, z)); ok('the right half is meant', up([x, y, z]) >= -1e-9); } ok('it has values', seen > 2);
  }
  for (const text of ['x²+y²', '√x+√y', 'sin x', '∛(x+y)']) ok(`${text} has one half`, rootSurface(readTree(text)) === null);
  for (const text of ['2sin(x)²-√(x y+3)/|y-1|', 'log₂(x)+x^y-3!', 'e^(-x²)·cos(2y)', '∛x-arctg y', 'root(4;x)+30°']) { const f = two(text), g = two(toText(readTree(text))); for (const [x, y] of [[0.7, 1.9], [2.3, 0.4]]) ok(`${text} written again`, near(f(x, y), g(x, y), 1e-12)); }
  { const f = two(toText(withNumber(readTree('x²+y z-z²'), 'z', -1.5))); ok('a number in place of z', near(f(2, 3), 4 - 4.5 - 2.25)); }
  // What comes from a file.
  const o = {type: 'space', kind: 'equation', equation: 'x²+y²+z²-9', box: [-4, 4, -4, 4, -4, 4], equal: true, levels: [0, 1], walls: [{axis: 'z', at: 1, color: '#ff0000'}], names: ['x', 'y', 'z'], x: 1, y: 2, scale: 100, yaw: 5, pitch: 6}, kept = cleanSpace(o, v => v); ok('kept from a file', kept?.equation === o.equation && kept.equal === true && kept.levels.length === 2 && kept.walls.length === 1 && !('text' in kept) && reachOf(o) > 0);
  for (const bad of [{equation: 'x²+('}, {equation: 'x+a'}, {equation: 5}, {equation: 'x'.repeat(401)}, {text: 'q('}, {box: [1, 0, 0, 1, 0, 1]}]) ok(`${JSON.stringify(bad).slice(0, 40)} is refused`, cleanSpace({...o, ...bad}, v => v) === null); ok('stretched is kept', cleanSpace({...o, kind: 'surface', text: 'x y', equal: false}, v => v)?.equal === false);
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
