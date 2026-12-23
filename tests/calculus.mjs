// Checks the exact answers of js/higher/calculus.py with plain numbers, worked out here in another way.
// Run: node tests/calculus.mjs
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree, toTex} from '../js/expression.js';
import {readFormula} from '../js/formula.js';
const here = new URL('../js/', import.meta.url).pathname, py = await loadPyodide({indexURL: `${here}vendor/engine/`});
py.unpackArchive(new Uint8Array(fs.readFileSync(`${here}vendor/engine/library.zip`)), 'zip', {extractDir: py.runPython('import site; site.getsitepackages()[0]')});
// All parts together, as in the app: a name used twice would break an older part.
for (const name of ['calculus', 'linear', 'analysis', 'several']) py.runPython(fs.readFileSync(`${here}higher/${name}.py`, 'utf8'));
const answer = py.globals.get('answer');
let checks = 0, slow = 0; const bad = [];
const ok = (what, good) => { checks++; if (!good) bad.push(what); };
const ask = q => { const o = {x: 'x', ...q}; for (const k of ['f', 'at', 'from', 'to']) if (o[k]) o[k] = readTree(o[k]); const t = performance.now(), r = JSON.parse(answer(JSON.stringify(o))); slow = Math.max(slow, performance.now() - t); if (r.why) bad.push(`${q.task} ${q.f}: ${r.why}`); return r; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const PLACES = [-3.3, -1.7, -0.9, -0.35, 0.2, 0.45, 0.8, 1.3, 2.1, 3.4];
const slopeOf = (f, x) => { const h = 1e-3, d = k => (f(x + k) - f(x - k)) / (2 * k); return (4 * d(h / 2) - d(h)) / 3; };
// Whether g is the slope of f wherever both exist.
function isSlope(f, g) { let n = 0; for (const x of PLACES) { const a = slopeOf(f, x), b = g(x); if (Number.isNaN(a) || Number.isNaN(b) || Math.abs(b) > 1e4) continue; if (!near(a, b, 1e-4)) return false; n++; } return n > 0; }
const value = t => readFormula(t).f;

const FUNCTIONS = ['x²', 'x³-6x²+9x+1', '1/x', '1/x²', '√x', '(x+1)/(x-1)', 'x/(x²+1)', '1/(x²+x+1)', 'e^x', 'x e^x', 'x² e^(-x)', 'ln x', 'x² ln x', 'ln(x²+1)', 'sin x', 'cos 3x', 'x sin x', 'sin²x', 'sin x cos x', 'tg x', 'ctg x', '1/cos²x', 'e^x cos x', 'arctg x', 'arcsin x', 'x arctg x', '√(4-x²)', 'x√(x+1)', '1/√(1-x²)', '1/√(x²+1)', '2^x', 'sinh x', 'cosh 2x', '|x|', '|x-1|', '|2x+3|', '(2x+1)^5', '1/(2x+3)', '1/(x²-1)', '1/(x³-x)', '(x³+1)/(x²+1)', 'e^(2x+1)', 'cos³x', 'x cos²x', '1/(e^x+1)', 'x/√(x+2)', 'ln²x', 'sin(ln x)', '√x ln x', 'x³e^(x²)', '1/(x²+4x+5)', '1/(x²+9)', 'lg x', 'x^2.5', '0,5x+3/4', '√x+1/√x', '1/(1+√x)'];
for (const text of FUNCTIONS) {
  const d = ask({task: 'derivative', f: text}), f = value(text);
  ok(`derivative of ${text}: ${d.trouble ?? d.lines[0].tex}`, !d.trouble && d.checked && d.plot.d && isSlope(f, value(d.plot.d)));
  ok(`steps of the derivative of ${text}`, d.steps?.length || !/[a-z]/.test(text));
  ok(`f of ${text} is written so that it can be drawn`, d.plot?.f && PLACES.every(x => { const a = f(x), b = value(d.plot.f)(x); return Number.isNaN(a) || near(a, b, 1e-9); }));
  const F = ask({task: 'integral', f: text});
  ok(`integral of ${text}: ${F.trouble ?? F.lines[0].tex}`, !F.trouble && F.checked && F.plot.F && isSlope(value(F.plot.F), f));
  // A definite integral next to a plain sum of many thin strips.
  const [a, b] = ['arcsin x', '1/√(1-x²)'].includes(text) ? [0.1, 0.9] : ['1/(x²-1)', '1/(x³-x)', '(x+1)/(x-1)'].includes(text) ? [1.5, 3] : ['tg x', '1/cos²x'].includes(text) ? [0.1, 1.2] : [0.5, 1.75], N = 4000, h = (b - a) / N;
  let sum = f(a) + f(b); for (let i = 1; i < N; i++) sum += f(a + i * h) * (i % 2 ? 4 : 2);
  const I = ask({task: 'integral', f: text, from: String(a), to: String(b)}), exact = I.lines?.[0].about ?? Number(I.lines?.[0].tex.match(/= (-?[\d.]+)$/)?.[1] ?? NaN);
  ok(`integral of ${text} from ${a} to ${b}: ${I.trouble ?? I.lines[0].tex} ${exact} ${sum * h / 3}`, !I.trouble && near(I.plot.value, sum * h / 3, 1e-6) && (Number.isNaN(exact) || near(exact, sum * h / 3, 1e-5)));
}
// Limits with known answers: value, or null when there is no limit.
const inf = Infinity;
for (const [f, to, want, side] of [['sin x/x', '0', 1], ['(1+1/x)^x', '∞', Math.E], ['(1-cos x)/x²', '0', 0.5], ['tg 3x/x', '0', 3], ['(e^x-1)/x', '0', 1], ['ln(1+x)/x', '0', 1], ['(x²-1)/(x-1)', '1', 2], ['(√(x+4)-2)/x', '0', 0.25], ['(3x²+1)/(2x²-x)', '∞', 1.5], ['x/e^x', '∞', 0], ['ln x/x', '∞', 0], ['1/x', '0', null], ['1/x', '0', inf, 'right'], ['1/x', '0', -inf, 'left'], ['|x-2|/(x-2)', '2', null], ['1/(x-1)²', '1', inf], ['sin x', '∞', null], ['cos(1/x)', '0', null], ['x²sin(1/x)', '0', 0], ['(∛x-1)/(x-1)', '1', 1 / 3], ['(∛x+1)/(x+1)', '-1', 1 / 3], ['arctg x', '∞', Math.PI / 2], ['√(x²+x)-x', '∞', 0.5], ['(sin x-x)/x³', '0', -1 / 6], ['x ln x', '0', 0], ['(1+2x)^(1/x)', '0', Math.E ** 2], ['e^(1/x)', '0', null], ['(2^x-1)/x', '0', Math.log(2)], ['floor(x)', '2', null], ['x^2+1', '3', 10], ['(x^3-8)/(x-2)', '2', 12], ['(x-sin x)/(x-tg x)', '0', -0.5], ['√(x²+1)/x', '-∞', -1], ['ln(1+e^x)/x', '∞', 1]]) {
  const r = ask({task: 'limit', f, to, side}), last = r.lines?.at(-1), none = !!last?.tex.endsWith('\\nexists'), got = none ? null : last?.about ?? ({'\\infty': inf, '- \\infty': -inf, '-\\infty': -inf}[last?.tex.split('= ').at(-1)] ?? (last?.tex.endsWith('= e') ? Math.E : Number(last?.tex.split('= ').at(-1))));
  ok(`limit of ${f} at ${to} ${side ?? ''}: ${r.trouble ?? last.tex}`, want === null ? none : got === want || near(got, want, 1e-5));
}
// Integrals with no value, or none in the whole range.
for (const [f, from, to, note] of [['1/x', '-1', '1', 'diverges'], ['1/x', '1', '∞', 'diverges'], ['1/x²', '-1', '1', 'diverges'], ['tg x', '0', 'π', 'diverges'], ['cos x', '0', '∞', 'diverges'], ['1/x²', '1', '∞', 'improper'], ['1/√x', '0', '1', 'improper'], ['ln x', '0', '1', 'improper'], ['1/(1+x²)', '-∞', '∞', 'improper'], ['x e^(-x)', '0', '∞', 'improper']]) {
  const r = ask({task: 'integral', f, from, to}); ok(`${f} from ${from} to ${to}: ${note} ${r.trouble ?? ''}`, r.notes?.some(n => n[0] === note));
}
ok('√x from −1 to 1 is refused', ask({task: 'integral', f: '√x', from: '-1', to: '1'}).trouble === 'notDefinedInside');
ok('√(tg x) has no answer here', ask({task: 'integral', f: '√(tg x)'}).trouble === 'noIntegral');
// Taylor: near the place the sum is as good as it should be.
for (const [f, at, n] of [['sin x', '0', 7], ['e^x', '0', 5], ['e^x', '1', 4], ['ln(1+x)', '0', 6], ['ln x', '2', 4], ['√(1+x)', '0', 4], ['1/(1-x)', '0', 6], ['tg x', '0', 7], ['cos x', 'π/3', 5], ['arctg x', '0', 7], ['e^(sin x)', '0', 5], ['x³-2x', '2', 5], ['1/x', '-1', 4], ['cosh x', '0', 6]]) {
  const r = ask({task: 'taylor', f, at, order: n}), c = r.plot?.at, g = value(f);
  ok(`Taylor of ${f} at ${at}: ${r.trouble ?? r.lines[0].tex}`, r.plot?.sums.length === n + 1 && [0.05, -0.05].every(h => r.plot.sums.every((s, k) => Math.abs(value(s)(c + h) - g(c + h)) < 40 * Math.abs(h) ** (k + 1) + 1e-10)));
}
for (const f of ['1/x', '√x', 'ln x', '|x|']) ok(`${f} has no Taylor sum at 0`, ask({task: 'taylor', f, at: '0', order: 3}).trouble === 'noTaylor');
for (const [f, a, b, axis, v] of [['√x', '0', '4', 'x', 8 * Math.PI], ['x²', '0', '2', 'y', 8 * Math.PI], ['√(4-x²)', '-2', '2', 'x', 32 / 3 * Math.PI], ['3', '0', '5', 'x', 45 * Math.PI], ['3-x', '0', '3', 'y', 9 * Math.PI]]) { const r = ask({task: 'volume', f, from: a, to: b, axis}); ok(`volume ${f} ${axis}: ${r.trouble ?? r.lines[0].tex}`, near(r.lines[0].about, v, 1e-5)); }
// Letters, tangents, and things that are not right.
ok('partial derivative', ask({task: 'derivative', f: 'x²y+y³', x: 'y'}).lines[0].tex.endsWith('x^{2} + 3 y^{2}'));
ok('tangent', ask({task: 'derivative', f: 'x²', at: '3'}).plot.tangent === '6*x - 9');
ok('integral with a letter', ask({task: 'integral', f: 'e^(-ax)', from: '0', to: '∞'}).lines[0].tex.endsWith('\\frac{1}{a}'));
for (const f of ['1/0', 'x/(x-x)']) { const r = ask({task: 'derivative', f}); ok(`${f} is refused`, !!r.trouble); }
for (const [text, tex] of [['x²e^x', 'x^{2} e^{x}'], ['√(x+1)/2', '\\frac{\\sqrt{x+1}}{2}'], ['sin²x', '\\sin^{2} x'], ['log_2(x)', '\\log_{2} x'], ['|x-1|', '\\left|x-1\\right|']]) ok(`${text} is shown as ${toTex(readTree(text))}`, toTex(readTree(text)) === tex);
console.log(bad.length ? `${bad.length} of ${checks} failed:\n${bad.join('\n')}` : `all ${checks} checks passed`, `slowest ${Math.round(slow)} ms`);
process.exit(bad.length ? 1 : 0);
