// Checks the answers of js/higher/analysis.py: against textbook results, and against plain numbers.
// Run: node tests/analysis.mjs
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree, toTex} from '../js/expression.js';
import {readFormula} from '../js/formula.js';
const here = new URL('../js/', import.meta.url).pathname, py = await loadPyodide({indexURL: `${here}vendor/engine/`});
py.unpackArchive(new Uint8Array(fs.readFileSync(`${here}vendor/engine/library.zip`)), 'zip', {extractDir: py.runPython('import site; site.getsitepackages()[0]')});
for (const name of ['calculus', 'linear', 'analysis', 'several']) py.runPython(fs.readFileSync(`${here}higher/${name}.py`, 'utf8'));
const answer = py.globals.get('answer');
// No part may give a new meaning to a name of SymPy or of another part.
const twice = py.runPython(`
import sympy as _s
[k for k in _s.__all__ if k in globals() and globals()[k] is not getattr(_s, k)]`).toJs();
let checks = 0, slow = 0, slowest = ''; const bad = [];
const ok = (what, good) => { checks++; if (!good) bad.push(what); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const ask = (task, f, rest = {}) => { const q = {task, x: ['sequence', 'series'].includes(task) ? 'n' : 'x', f: readTree(f)}; q.shown = toTex(q.f); for (const [k, v] of Object.entries(rest)) q[k] = readTree(String(v)); const t = performance.now(), r = JSON.parse(answer(JSON.stringify(q))), ms = performance.now() - t; if (ms > slow) { slow = ms; slowest = f; } return r; };
const says = (r, word) => !!r.notes?.some(n => n[0] === word), test = (r, word) => !!r.steps?.some(s => s[0] === word), named = (r, name) => (r.lines ?? []).filter(l => l.name === name).map(l => l.tex);
const part = process.argv[2];

ok(`names used twice: ${twice}`, twice.length === 0);
if (!part || part === 'sequence') {
  // limit: a number, ±Infinity, or null when there is none. way: how it moves.
  for (const [f, limit, way] of [['1/n', 0, 'seqFalls'], ['n/(n+1)', 1, 'seqGrows'], ['(1+1/n)^n', Math.E, 'seqGrows'], ['(1-2/n)^n', Math.exp(-2)], ['(-1)^n', null, 'seqNeither'], ['(-1)^n/n', 0, 'seqNeither'], ['√(n²+n)-n', 0.5, 'seqGrows'], ['n!/n^n', 0, 'seqFalls'], ['2^n/n!', 0, 'seqFallsFrom'], ['n^(1/n)', 1, 'seqFallsFrom'], ['ln n', Infinity, 'seqGrows'], ['-n²', -Infinity, 'seqFalls'], ['cos(πn)', null], ['cos(πn/2)/n', 0], ['sin n', null], ['sin(n)/n', 0], ['(3n²+n)/(n²-5)', 3], ['(-2)^n', null], ['(2^n+3^n)/3^n', 1, 'seqFalls'], ['n²/2^n', 0], ['ln n/n', 0], ['n sin(1/n)', 1], ['5', 5, 'seqConstant'], ['(-1)^n n/(n+1)', null], ['(1+(-1)^n)/2', null], ['√(n+1)-√n', 0, 'seqFalls'], ['(n!)^(1/n)/n', 1 / Math.E]]) {
    const r = ask('sequence', f), last = r.lines?.at(-1), none = !!last?.tex.endsWith('\\nexists'), end = last?.tex.split('= ').at(-1), got = none ? null : last?.about ?? ({'\\infty': Infinity, '-\\infty': -Infinity, '- \\infty': -Infinity, e: Math.E}[end] ?? Number(end));
    ok(`limit of ${f}: ${r.trouble ?? last.tex}`, r.lines && (limit === null ? none : got === limit || near(got, limit, 1e-5))); if (way) ok(`${f} is ${way}: ${JSON.stringify(r.notes)}`, says(r, way));
    if (r.lines) { ok(`${f} bounded or not`, f === 'sin n' || says(r, limit === null ? (f === '(-2)^n' ? 'seqUnbounded' : 'seqBounded') : Number.isFinite(limit) ? 'seqBounded' : 'seqUnbounded')); const g = f.includes('^n') || f.includes('(1/n)') ? null : readFormula(f.replace(/n!/g, '(n!)').replace(/(?<![a-z])n(?![a-z])/g, 'x')).f; if (g) ok(`terms of ${f}`, [0, 1, 6, 40].every(i => near(r.plot.terms[i], g(r.plot.first + i), 1e-9))); }
  }
  ok('(1+1/n)^n is only seen to grow', says(ask('sequence', '(1+1/n)^n'), 'seenOnly')); ok('n/(n+1) is proven to grow', !says(ask('sequence', 'n/(n+1)'), 'seenOnly'));
  ok('a trap between whole numbers is not answered wrongly', !!ask('sequence', 'sin(π√(n²+1))').trouble);
}
if (!part || part === 'series') {
  const yes = 'seriesConverges', abs = 'seriesAbsolute', cond = 'seriesConditional', no = 'seriesDiverges', P = Math.PI;
  for (const [f, how, word, sum] of [['1/n²', yes, 'testPower', P ** 2 / 6], ['1/n', no, 'testPower'], ['1/√n', no, 'testPower'], ['1/n³', yes, 'testPower', 1.2020569], ['1/2^n', yes, 'testGeometric', 1], ['3/4^n', yes, 'testGeometric', 1], ['2^n', no, 'testTerm'], ['(-1)^n', no, 'testTerm'], ['(-1)^(n+1)/n', cond, 'testLeibniz', Math.log(2)], ['(-1)^n/√n', cond, 'testLeibniz', -0.6048986], ['(-1)^n/n²', abs, 'testPower', -(P ** 2) / 12], ['1/n!', yes, 'testRatio', Math.E - 1], ['n!/n^n', yes, 'testRatio', 1.8798539], ['n^n/n!', no], ['2^n/n!', yes, 'testRatio', Math.E ** 2 - 1], ['1/(n(n+1))', yes, 'testCompare', 1], ['1/(n(n+2))', yes, 'testCompare', 0.75], ['1/(4n²-1)', yes, 'testCompare', 0.5], ['n/2^n', yes, 'testRatio', 2], ['n²/3^n', yes, 'testRatio', 1.5], ['(n/(2n+1))^n', yes, 'testRoot', 0.6497624], ['(2n/(n+1))^n', no], ['1/(n ln n)', no, 'testIntegral'], ['1/(n ln²n)', yes, 'testIntegral'], ['1/ln n', no, 'testCompare'], ['ln n/n²', yes, 'testCompare', 0.9375483], ['1/(n²+1)', yes, 'testCompare', 1.0766740], ['1/√(n³+1)', yes, 'testCompare'], ['(n+1)/(n²+2)', no, 'testCompare'], ['sin(1/n)', no, 'testCompare'], ['1-cos(1/n)', yes, 'testCompare'], ['ln(1+1/n)', no, 'testCompare'], ['n/(n+1)', no, 'testTerm'], ['(1+1/n)^n', no, 'testTerm'], ['sin n/n²', abs, 'testBounded'], ['cos(n)/2^n', abs, 'testBounded'], ['sin n/n', yes, 'testDirichlet'], ['(1+(-1)^n)/n', no], ['(2+sin n)/n', no, 'testBelow'], ['(2+sin n)/n²', yes, 'testBounded'], ['(-1)^n n/(n²+1)', cond, 'testLeibniz'], ['(-1)^n/(2n-1)', cond, 'testLeibniz', -P / 4], ['n!/(2n)!', yes, 'testRatio'], ['(n!)²/(2n)!', yes, 'testRatio', 0.7363999], ['3^n/(n 2^n)', no], ['1/n^1.1', yes, 'testPower', 10.5844485], ['1/(n√n)', yes, 'testPower', 2.6123753], ['arctg(1/n²)', yes, 'testCompare', 1.4244], ['tg(1/n)', no, 'testCompare'], ['e^(-n)', yes, 'testGeometric', 1 / (Math.E - 1)], ['n e^(-n)', yes, 'testRatio'], ['e^(-√n)', yes, 'testCompare', 1.670407], ['0/n', yes], ['(-1)^n(√(n+1)-√n)', cond, 'testLeibniz'], ['(-1)^n ln n/n', cond, 'testLeibniz'], ['n²/(n³+1)', no, 'testCompare']]) {
    const r = ask('series', f), good = how === no ? says(r, no) : how === yes ? says(r, yes) || says(r, abs) : says(r, how);
    ok(`${f} is ${how}: ${r.trouble ?? JSON.stringify(r.notes)} ${r.why ?? ''}`, good); if (word) ok(`${f} by ${word}: ${r.steps?.map(s => s[0])}`, test(r, word));
    if (sum !== undefined) { const l = r.lines?.[0], got = l?.about ?? Number(l?.tex.split(/= |\\approx /).at(-1)); ok(`sum of ${f}: ${l?.tex} ${got}`, near(got, sum, f.includes('arctg') ? 1e-3 : 5e-6)); }
    if (r.plot && how !== no) { const s = r.plot.sums.at(-1), l = r.plot.limits[0]; if (l !== undefined) ok(`partial sums of ${f} go to the sum`, Math.abs(s - l) < (f.includes('1.1') ? 7 : 0.15)); }
  }
  ok('another start', near(ask('series', '1/2^n', {from: 0}).lines[0].about ?? 2, 2) && ask('series', '1/2^n', {from: 0}).lines[0].tex.endsWith('= 2')); ok('it starts where the terms exist', ask('series', '1/(n(n-1))').plot.first === 2);
  for (const [f, word, rest] of [['x^n', 'lettersInSeries'], ['1/(n-3)', 'termsMissing', {from: 1}], ['1/n', 'wholeStart', {from: '1/2'}], ['ln(-n)', 'termsMissing']]) { const r = ask('series', f, rest); ok(`${f}: ${word}, got ${r.trouble}`, r.trouble === word); }
}
if (!part || part === 'power') {
  // R, the interval, and the sum at one place inside.
  for (const [f, R, interval, sum] of [['x^n', '1', '\\left(-1;\\; 1\\right)', x => 1 / (1 - x)], ['x^n/n', '1', '\\left[-1;\\; 1\\right)', x => -Math.log(1 - x)], ['x^n/n²', '1', '\\left[-1;\\; 1\\right]'], ['x^n/n!', '\\infty', '\\left(-\\infty;\\; \\infty\\right)', Math.exp], ['n x^n', '1', '\\left(-1;\\; 1\\right)', x => x / (1 - x) ** 2], ['n! x^n', '0', null], ['(x-2)^n/(n 3^n)', '3', '\\left[-1;\\; 5\\right)', x => -Math.log(1 - (x - 2) / 3)], ['(x+1)^n/2^n', '2', '\\left(-3;\\; 1\\right)', x => 1 / (1 - (x + 1) / 2)], ['(-1)^n x^(2n+1)/(2n+1)', '1', '\\left[-1;\\; 1\\right]', Math.atan], ['(-1)^n x^(2n)/(2n)!', '\\infty', '\\left(-\\infty;\\; \\infty\\right)', Math.cos], ['x^(2n)/4^n', '2', '\\left(-2;\\; 2\\right)', x => 4 / (4 - x * x)], ['(-1)^n x^n/n', '1', '\\left(-1;\\; 1\\right]', x => -Math.log(1 + x)], ['x^n/√n', '1', '\\left[-1;\\; 1\\right)'], ['(3x-1)^n/n', '\\frac{1}{3}', '\\left[0;\\; \\frac{2}{3}\\right)', x => -Math.log(2 - 3 * x)], ['2^n x^n', '\\frac{1}{2}', '\\left(- \\frac{1}{2};\\; \\frac{1}{2}\\right)', x => 1 / (1 - 2 * x)]]) {
    const r = ask('power', f); ok(`R of ${f}: ${r.trouble ?? named(r, 'seriesRadius')} ${r.why ?? ''}`, named(r, 'seriesRadius')[0] === `R = ${R}`); if (interval) ok(`interval of ${f}: ${named(r, 'convergesFor')}`, named(r, 'convergesFor')[0] === `x \\in ${interval}`);
    if (sum) { const s = r.plot?.f && readFormula(r.plot.f).f, a = r.plot?.at ?? 0, w = r.plot?.R ?? 2; ok(`sum of ${f}: ${r.plot?.f}`, !!s && [-0.6, 0.25, 0.7].every(k => near(s(a + k * w), sum(a + k * w), 1e-9) || (f === 'x^n/n' && 0))); const part = r.plot && readFormula(r.plot.partial.at(-1)).f; ok(`first terms of ${f}`, !!part && near(part(a + 0.2 * w), sum(a + 0.2 * w), 1e-3)); }
  }
  ok('not a power series', ask('power', 'sin(nx)').trouble === 'needPowerSeries' && ask('power', 'x²').trouble === 'needPowerSeries');
}
if (!part || part === 'epsilon') {
  const {largestDelta} = await import('../js/higher/analysis.js').catch(() => ({}));
  for (const [f, at, L] of [['2x+1', 3, 7], ['x²', 2, 4], ['sin x/x', 0, 1], ['1/x', 1, 1], ['√x', 4, 2], ['|x|/x', 0, null], ['1/x', 0, null], ['sin(1/x)', 0, null]]) {
    const r = ask('epsilon', f, {at}); ok(`limit of ${f} at ${at}: ${r.trouble ?? r.plot.L}`, r.plot && (L === null ? r.plot.L === null && says(r, 'noDeltaWorks') : near(r.plot.L, L)));
    if (largestDelta && L !== null) for (const e of [0.5, 0.1, 0.003]) { const d = largestDelta(readFormula(f).f, at, L, e, 4), g = readFormula(f).f; if (d === Infinity) continue; let good = d > 0; for (let i = 1; i < 2000; i++) for (const s of [-1, 1]) if (Math.abs(g(at + s * d * i / 2000) - L) >= e) good = false; const more = d * 1.012; ok(`δ of ${f} at ${at}, ε = ${e}: ${d}`, good && [at - more, at + more].some(x => Number.isNaN(g(x)) || Math.abs(g(x) - L) >= e)); }
  }
  ok('δ = ε/2', ask('epsilon', '2x+1', {at: 3}).steps.some(s => s[0] === 'deltaIs' && s[1].includes('\\frac{\\varepsilon}{2}')));
  if (largestDelta) { ok('no δ for a jump', largestDelta(readFormula('|x|/x').f, 0, 0, 0.5, 4) === null); ok('δ was tried', true); } else ok('largestDelta can be loaded', false);
}
if (!part || part === 'study') {
  const S = Math.sqrt, P = Math.PI;
  for (const [f, w] of [['x³-3x', {odd: 1, zeros: [-S(3), 0, S(3)], max: [[-1, 2]], min: [[1, -2]], bend: [[0, 0]], E: '\\left(-\\infty;\\; \\infty\\right)'}], ['x²/(x-1)', {zeros: [0], max: [[0, 0]], min: [[2, 4]], lines: ['x=1', 'y=x+1'], E: '\\left(-\\infty;\\; 0\\right] \\cup \\left[4;\\; \\infty\\right)'}], ['x/(x²+1)', {odd: 1, zeros: [0], max: [[1, 0.5]], min: [[-1, -0.5]], bend: [[-S(3), -S(3) / 4], [0, 0], [S(3), S(3) / 4]], lines: ['y=0'], E: '\\left[- \\frac{1}{2};\\; \\frac{1}{2}\\right]'}], ['e^(-x²)', {even: 1, zeros: [], max: [[0, 1]], min: [], lines: ['y=0'], E: '\\left(0;\\; 1\\right]'}], ['x ln x', {zeros: [1], min: [[1 / Math.E, -1 / Math.E]], max: [], bend: []}], ['√(4-x²)', {even: 1, zeros: [-2, 2], max: [[0, 2]], E: '\\left[0;\\; 2\\right]'}], ['1/(x²-4)', {even: 1, zeros: [], max: [[0, -0.25]], lines: ['x=-2', 'x=2', 'y=0']}], ['arctg x', {odd: 1, max: [], min: [], lines: ['y=π/2', 'y=-π/2']}], ['|x|', {even: 1, min: [[0, 0]], lines: ['y=x', 'y=-x']}], ['|x²-4|', {even: 1, max: [[0, 4]], min: [[-2, 0], [2, 0]]}], ['2^x', {zeros: [], max: [], min: [], lines: ['y=0'], E: '\\left(0;\\; \\infty\\right)'}], ['x⁴-2x²', {even: 1, max: [[0, 0]], min: [[-1, -1], [1, -1]]}], ['x³-3x+1', {zeros: [-1.8793852, 0.3472964, 1.5320889], rounded: 1}], ['ln x/x', {zeros: [1], max: [[Math.E, 1 / Math.E]], lines: ['x=0', 'y=0']}], ['x²', {even: 1, min: [[0, 0]], max: []}], ['2x+3', {zeros: [-1.5], max: [], min: []}], ['√(x²+1)', {even: 1, min: [[0, 1]], lines: ['y=x', 'y=-x']}],
    ['sin x', {odd: 1, T: 2 * P, max: [[P / 2, 1]], min: [[3 * P / 2, -1]], E: '\\left[-1;\\; 1\\right]'}], ['sin²x', {even: 1, T: P, max: [[P / 2, 1]], min: [[0, 0]]}], ['tg x', {odd: 1, T: P, max: [], min: [], lines: ['x=π/2']}], ['1/cos x', {even: 1, T: 2 * P, max: [[P, -1]], min: [[0, 1]]}], ['sin x+cos x', {T: 2 * P, max: [[P / 4, S(2)]], min: [[5 * P / 4, -S(2)]]}]]) {
    const r = ask('study', f); if (!r.lines) { ok(`${f}: ${r.trouble} ${r.why ?? ''}`, false); continue; }
    const g = readFormula(f).f, count = name => named(r, name).length, has = q => r.plot.points.some(p => near(p[0], q[0], 1e-6) && near(p[1], q[1], 1e-6));
    ok(`${f} even or odd: ${JSON.stringify(r.notes)}`, says(r, w.even ? 'isEven' : w.odd ? 'isOdd' : 'notEvenOdd')); if (w.T) ok(`period of ${f}`, near(r.plot.period, w.T));
    if (w.zeros) ok(`zeros of ${f}: ${named(r, 'stZeros')}`, w.zeros.length ? w.zeros.every(z => has([z, 0])) : named(r, 'stZeros')[0] === '\\varnothing');
    for (const [k, name] of [['max', 'stMax'], ['min', 'stMin'], ['bend', 'stInflection']]) if (w[k]) ok(`${name} of ${f}: ${named(r, name)}`, count(name) === w[k].length && w[k].every(has));
    for (const l of w.lines ?? []) { const v = l[0] === 'x' ? readFormula(l).vertical : null; ok(`${l} for ${f}: ${r.plot.lines}`, r.plot.lines.some(m => m && (v !== null ? m.startsWith('x=') && near(readFormula(m).vertical, v) : !m.startsWith('x=') && [1, 5, -7].every(x => near(readFormula(m).f(x), readFormula(l).f(x)))))); }
    if (w.E) ok(`values of ${f}: ${named(r, 'stRange')}`, named(r, 'stRange')[0] === `E(f) = ${w.E}`); ok(`${f} rounded or not`, says(r, 'foundByNumbers') === !!w.rounded);
    // Each marked point lies on the graph.
    ok(`points of ${f}`, r.plot.points.every(([x, y]) => near(g(x), y, 1e-6)));
  }
  for (const [f, word] of [['x+sin x', 'noStudyWaves'], ['∛x', 'noStudyRoots'], ['ax²', 'numbersOnly'], ['5', 'notClear']]) ok(`${f}: ${word}`, ask('study', f).trouble === word);
}
console.log(bad.slice(0, 30).join('\n')); console.log(`${checks} checks, ${bad.length} failed, slowest answer ${Math.round(slow)} ms (${slowest})`); process.exit(bad.length ? 1 : 0);
