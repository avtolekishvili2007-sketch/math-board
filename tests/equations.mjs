// Checks js/higher/equations.py, js/higher/equations.js and js/flows.js: every solution is put back into the
// equation that was typed, with derivatives made by plain subtraction, and the drawn curves are compared with it.
// Run: node tests/equations.mjs [reading | first | second | systems | pictures]
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree} from '../js/expression.js';
import {readTwo} from '../js/formula.js';
import {cleanFlow, familyOf, pathOf} from '../js/flows.js';
import {EXAMPLES_ODES, odeQuestion, odeTex} from '../js/higher/equations.js';
const here = new URL('../js/', import.meta.url).pathname, py = await loadPyodide({indexURL: `${here}vendor/engine/`});
py.unpackArchive(new Uint8Array(fs.readFileSync(`${here}vendor/engine/library.zip`)), 'zip', {extractDir: py.runPython('import site; site.getsitepackages()[0]')});
for (const name of ['calculus', 'linear', 'analysis', 'several', 'equations']) py.runPython(fs.readFileSync(`${here}higher/${name}.py`, 'utf8'));
const answer = py.globals.get('answer'), part = process.argv[2], does = name => !part || part === name;
let checks = 0, slow = 0, slowest = ''; const bad = [];
const ok = (what, good) => { checks++; if (!good) bad.push(what); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const read = (f, at = '', g) => odeQuestion({task: g === undefined ? 'ode' : 'odesystem', now: {f, at, g}}).question;
const ask = (...all) => { const q = read(...all), start = performance.now(), r = JSON.parse(answer(JSON.stringify(q))), ms = performance.now() - start; if (ms > slow) { slow = ms; slowest = all[0]; } return r; };
const twice = py.runPython(`
import sympy as _s
[k for k in _s.__all__ if k in globals() and globals()[k] is not getattr(_s, k)]`).toJs();
ok(`names used twice: ${twice}`, twice.length === 0);

/* ---------- numbers from trees and from TeX ---------- */
const FN = {sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: x => 1 / Math.tan(x), asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, ln: Math.log, exp: Math.exp, abs: Math.abs, sign: Math.sign};
const run = ([k, a, b], v) => k === 'n' ? Number(a) : k === 'v' ? v[a] ?? NaN : k === 'c' ? {pi: Math.PI, e: Math.E, oo: Infinity}[a] : k === 'f' ? FN[a](run(b, v)) : k === 'neg' ? -run(a, v) : k === 'root' ? (n => { const u = run(a, v); return u < 0 && n % 2 ? -((-u) ** (1 / n)) : u ** (1 / n); })(run(b, v)) : {'+': (p, q) => p + q, '-': (p, q) => p - q, '*': (p, q) => p * q, '/': (p, q) => p / q, '^': (p, q) => p ** q}[k](run(a, v), run(b, v));
const GREEK = {alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', omega: 'ω', varphi: 'φ'};
function plain(tex) {
  let s = tex, i = 0; const group = () => { while (s[i] === ' ') i++; if (s[i] !== '{') { const c = s[i++]; return c === '\\' ? one(s.slice(i - 1).match(/^\\[a-z]+/)[0]) : c; } let deep = 1, from = ++i; while (deep) { if (s[i] === '{') deep++; if (s[i] === '}') deep--; i++; } const inner = s.slice(from, i - 1); const [os, oi] = [s, i]; const v = plain(inner); [s, i] = [os, oi]; return v; };
  const one = word => { i += word.length - 1; const n = word.slice(1); return n === 'pi' ? 'π' : GREEK[n] ?? n; }; let out = '';
  while (i < s.length) {
    const rest = s.slice(i), word = rest.match(/^\\([a-z]+)/)?.[1]; if (!word) { const c = s[i++]; if (c === '^') out += `^(${group()})`; else if (c === '_') out += `_${group()}`; else if (c === '\\') { i++; out += ' '; } else out += c === '{' || c === '}' ? { '{': '(', '}': ')' }[c] : c; continue; }
    i += word.length + 1;
    if (word === 'left' || word === 'right') { const c = s[i++]; out += c === '|' ? (word === 'left' ? 'abs(' : ')') : c; }
    else if (word === 'frac') out += `((${group()})/(${group()}))`;
    else if (word === 'sqrt') { let n = null; if (s[i] === '[') { n = s.slice(i + 1, s.indexOf(']', i)); i = s.indexOf(']', i) + 1; } const v = group(); out += n ? `root(${n};${v})` : `sqrt(${v})`; }
    else if (word === 'cdot') out += '*'; else if (word === 'pi') out += 'π'; else if (GREEK[word]) out += GREEK[word]; else if (word === 'operatorname') out += group(); else if (word === 'quad') out += ' ';
    else {
      let up = ''; if (s[i] === '^') { i++; up = `^(${group()})`; } while (s[i] === ' ') i++;
      if (s[i] === '{') { out += `(${word}(${group()}))${up}`; continue; }
      if (s.startsWith('\\left', i)) { let deep = 0, from = i; do { if (s.startsWith('\\left', i)) { deep++; i += 5; } else if (s.startsWith('\\right', i)) { deep--; i += 7; } else i++; } while (deep); const inner = s.slice(from, i), [os, oi] = [s, i]; const v = plain(inner); [s, i] = [os, oi]; out += `(${word}(${v}))${up}`; continue; }
      // sin 2 x, cos x, tan \frac{x}{2}
      const m = s.slice(i).match(/^(?:\d+ )?(?:[a-zA-Z](?:_\{\d\})?|\\pi|\\frac)/)?.[0] ?? s.slice(i).match(/^\d+/)[0]; let v;
      if (m.endsWith('\\frac')) { i += m.length; v = `${m.slice(0, -5)}((${group()})/(${group()}))`; } else { i += m.length; const [os, oi] = [s, i]; v = plain(m); [s, i] = [os, oi]; } out += `(${word}(${v}))${up}`;
    }
  }
  return out;
}
const formulas = new Map(), formula = tex => { if (!formulas.has(tex)) formulas.set(tex, readTree(plain(tex).replace(/C/g, 'c').replace(/(?<=[a-zπ\d)]) +(?=[a-zπ\d(])/g, ' * '))); return formulas.get(tex); };
ok('TeX is read', near(run(formula('\\frac{x \\sin 2 x}{8} + \\sqrt{C - x^{2}} \\ln\\left|x\\right| e^{- 2 x}'), {x: 1.3, c: 9}), 1.3 * Math.sin(2.6) / 8 + Math.sqrt(9 - 1.69) * Math.log(1.3) * Math.exp(-2.6)));
// y, y′, y″ … of a function, by subtraction.
const slopes = (f, x, n, h = 0.004) => { const at = Array.from({length: 9}, (_, i) => f(x + (i - 4) * h)), W = [[0, 0, 0, 0, 1, 0, 0, 0, 0], [1 / 280, -4 / 105, 1 / 5, -4 / 5, 0, 4 / 5, -1 / 5, 4 / 105, -1 / 280], [-1 / 560, 8 / 315, -1 / 5, 8 / 5, -205 / 72, 8 / 5, -1 / 5, 8 / 315, -1 / 560], [-7 / 240, 3 / 10, -169 / 120, 61 / 30, 0, -61 / 30, 169 / 120, -3 / 10, 7 / 240], [7 / 240, -2 / 5, 169 / 60, -122 / 15, 91 / 8, -122 / 15, 169 / 60, -2 / 5, 7 / 240]]; return W.slice(0, n + 1).map((w, k) => w.reduce((sum, c, i) => sum + (c ? c * at[i] : 0), 0) / h ** k); };
const left = (q, x, ys, more = {}) => { const v = {[q.x]: x, [q.fn]: ys[0], ...more}; ys.slice(1).forEach((s, k) => { v[`${q.fn}_${k + 1}`] = s; }); const [a, b] = q.eq.map(e => run(e, v)); return [a - b, Math.max(1, Math.abs(a), Math.abs(b), ...ys.map(Math.abs))]; };
const orderOf = q => Math.max(...[...JSON.stringify(q.eq).matchAll(/_(\d)"/g)].map(m => Number(m[1])));
const PLACES = [-2.3, -1.17, -0.61, 0.37, 0.83, 1.46, 2.21, 3.4];
// Puts y = … back into the equation, at many places and with several constants.
function holds(q, tex, more = {}, least = 4) {
  const n = orderOf(q), e = formula(tex); let good = 0, wrong = 0;
  for (const c of [0.7, 1.9, -1.3, 6]) for (const x of PLACES) { const f = u => run(e, {[q.x]: u, c, c_1: c, c_2: 1.1 - c / 2, c_3: 0.4 * c, c_4: -0.6, ...more}), ys = slopes(f, x, n); if (ys.some(v => !Number.isFinite(v))) continue;
    // Close to a place where the function jumps to infinity, subtraction says nothing.
    if (slopes(f, x, n, 0.002).some((v, i) => !near(v, ys[i], n > 2 ? 1e-2 : 1e-4))) continue; const [d, big] = left(q, x, ys, more); if (!Number.isFinite(d)) continue; if (Math.abs(d) < (n > 2 ? 1e-3 : 1e-5) * big * big) good++; else wrong++; }
  return good >= least && !wrong ? true : `${good} good, ${wrong} wrong`;
}
const line = (r, name) => r.lines?.filter(l => l.name === name).map(l => l.tex) ?? [], says = (r, word) => !!r.notes?.some(n => n[0] === word), after = tex => tex.slice(tex.indexOf('=') + 1).trim();

/* ---------- reading ---------- */
if (does('reading')) {
  const same = (a, b) => ok(`${a} is read like ${b}`, JSON.stringify(read(a)) === JSON.stringify(read(b)));
  same('y′ = x y', "y' = x y"); same('dy/dx = x y', "y' = xy"); same('y″+y = 0', "y''+y=0"); same('d²y/dx²+y = 0', "y''+y"); same('d^2y/dx^2 + y = 0', "y''+y = 0"); same("y'(x) = y(x)", "y' = y"); same('y⁽³⁾ = x', "y''' = x"); same('у′ = х', "y' = x");
  ok('dx and dy', JSON.stringify(read('x dx + y dy = 0').eq[0]) === JSON.stringify(readTree('x(1)+y(y_1)'))); ok('time', read('dx/dt = -x').x === 't' && read('dx/dt = -x').fn === 'x'); ok('x without t', read("x''+x = 0").x === 't'); ok('y with t', read("y' = t y").x === 't');
  const q = read("y''=y", "y(0)=1,5, y'(π/2)=-1/2"); ok('conditions', q.starts.length === 2 && q.starts[1].k === 1 && q.starts[0].value[1] === '1.5');
  const word = (...all) => { try { read(...all); return ''; } catch (e) { return e.word; } };
  for (const [all, w] of [[['y = 2x'], 'odeNoPrime'], [["x'+y' = 0"], 'odeTwoNames'], [["y'=1=2"], 'odeOneSign'], [["y'=y", '1; 2'], 'startsHelp'], [["y'=y", 'z(0)=1'], 'startsHelp'], [["y'=y", '', 'x'], 'odeSides'], [["y' = @"], 'formulaUnknown'], [['x', "x'(0)=1", 'y'], 'startsHelp']]) ok(`${all} gives ${w}: ${word(...all)}`, word(...all) === w);
  ok('printed with primes', odeTex("y''+x y'^2 = 0", {task: 'ode', now: {at: ''}}) === "y''+x y'^{2}=0"); ok('printed with dx', odeTex('dy/y = dx/x', {task: 'ode', now: {at: ''}}) === '\\frac{dy}{y}=\\frac{dx}{x}');
}

/* ---------- first order ---------- */
const FIRST = {
  odeDirect: ["y'=2x", "y'=x e^x", "y'=1/(1+x²)"],
  odeSeparable: ["y'=x y", "y'=y²", "y'=x/y", "y'=e^(x+y)", "y'=y(1-y)", "y'=1+y²", "x y'=y", "(1+x²)y'=x y", "y'+2x y=x", "x dx+y dy=0", "y'=y ln y", "y'=y³", "y'=√y", "y'=y²sin x", "x y' = y²", "y'=(1+y²)/(1+x²)", "y' = x²y²"],
  odeLinear: ["y'+y=x", "x y'+y=x²", "y'-y tg x=cos x", "y'+y=sin x", "x y'-2y=x³ e^x", "y'=(x+y)/x", "(2x y+3)dx+(x²-1)dy=0", "y'=x²+y", "y'+3y=e^(2x)", "x y'+2y=cos x", "y'+y cos x=cos x sin x"],
  odeHomogeneous: ["y'=(x²+y²)/(x y)", "y'=(x+y)/(x-y)", "x y'=y+√(x²+y²)", "y'=(x²+x y+y²)/x²", "x y'=y ln(y/x)", "2x y y'=x²+y²", "(x+2y)dx-x dy=0"],
  odeIsBernoulli: ["y'+y/x=x y²", "y'-y=x y²", "(y²-x)dx+2y dy=0", "y'+x y=x y³", "x y'+y=y²ln x"],
  odeExact: ['(3x²+6x y²)dx+(6x²y+4y³)dy=0', '(2x+y)dx+(x+2y)dy=0', '(e^y+2x)dx+(x e^y-2y)dy=0', '(y cos x+2x e^y)dx+(sin x+x²e^y-1)dy=0'],
  odeAlmostExact: ['(3x y+y²)dx+(x²+x y)dy=0'],
  odeOfLine: ["y'=(x+y)²", "y'=cos(x+y)", "y'=1/(x+y)", "y'=√(4x+2y-1)"],
  odeTurned: ["y'=y/(x+y³)", "y'=1/(x+y²)"]
};
if (does('first')) for (const [kind, all] of Object.entries(FIRST)) for (const f of all) {
  const q = read(f), r = ask(f); if (r.trouble) { ok(`${f}: ${r.trouble}`, false); continue; }
  ok(`${f} was solved another way: ${r.notes.map(n => n[0])}`, says(r, kind) || (kind !== 'odeSeparable' && kind !== 'odeDirect' && r.notes.some(n => FIRST[n[0]]))); ok(`${f} checked`, r.checked === true); ok(`${f} has steps`, r.steps.length > 0);
  // The drawn directions belong to the equation that was typed.
  const dx = readTwo(r.plot.dx), dy = readTwo(r.plot.dy); let seen = 0; for (const x of [0.31, 1.27, 2.4, -0.7]) for (const y of [0.43, 1.61, 2.9, -1.2]) { const s = dy(x, y) / dx(x, y); if (!Number.isFinite(s) || Math.abs(s) > 1e6) continue; const [d, big] = left(q, x, [y, s]); if (Number.isFinite(d)) { seen++; ok(`directions of ${f} at ${x}; ${y}: ${d}`, Math.abs(d) < 1e-8 * big * big); } } ok(`directions of ${f} exist`, seen >= 4);
  for (const name of ['odeGeneral', 'odeAlso']) for (const tex of line(r, name)) {
    const own = tex.match(/^y =( \\pm)?/); if (name === 'odeAlso' && /^x =/.test(tex)) continue;
    if (own) for (const sign of own[1] ? ['', '-'] : ['']) { const body = after(tex).replace(/^\\pm /, ''), v = holds(q, sign ? `-\\left(${body}\\right)` : body, {}, name === 'odeAlso' ? 1 : 4); ok(`${f}: ${tex} ${v}`, v === true || (says(r, 'odeXPositive') && /^\d{2} good/.test(v))); }
    else {
      // F(x, y) = G(x, y) with C on one side: C stays the same along the directions.
      const [a, b] = tex.split('=').map(formula), F = (x, y) => { const g = c => run(a, {x, y, c}) - run(b, {x, y, c}), g0 = g(0), g1 = g(1); return -g0 / (g1 - g0); }; let good = 0, wrong = 0;
      for (const x of [0.31, 1.27, 2.4]) for (const y of [0.43, 1.61, 2.9]) { const h = 1e-5, u = dx(x, y), v = dy(x, y), s = Math.hypot(u, v), k = [F(x + u / s * h, y + v / s * h) - F(x - u / s * h, y - v / s * h), F(x - v / s * h, y + u / s * h) - F(x + v / s * h, y - u / s * h)]; if (!k.every(Number.isFinite)) continue; if (Math.abs(k[0]) < 1e-4 * Math.abs(k[1]) + 1e-9) good++; else wrong++; } ok(`${f}: ${tex} ${good} good, ${wrong} wrong`, good >= 3 && !wrong);
    }
  }
}
if (does('first')) {
  // Solutions with a condition, against the drawn curve.
  for (const [f, x0, y0] of [["y'=x y", 0, 2], ["y'=y²", 0, 1], ["y'=x/y", 0, 2], ["y'+y=x", 0, 1], ["y'=y(1-y)", 0, 0.5], ["y'=(x²+y²)/(x y)", 1, 2], ["y'-y=x y²", 0, 1], ["y'=x²+y", 0, 1], ["y'=-x/y", 0, 1], ["x y'+y=x²", 1, 2], ["y'=1+y²", 0, 0], ["y'+y=sin x", 0, -1], ["y'=e^(x+y)", 0, 0], ["y'=(x+y)²", 0, 0], ["x y'-2y=x³ e^x", 1, 0], ["y'=x-y", 2, -1]]) {
    const r = ask(f, `y(${x0})=${y0}`), [tex] = line(r, 'odeParticular'), q = read(f); if (!tex) { ok(`${f} with a condition: ${r.trouble}`, false); continue; }
    const g = x => run(formula(after(tex)), {x}); ok(`${f}: ${tex} starts at ${y0}, not ${g(x0)}`, near(g(x0), y0)); const v = holds(q, after(tex), {}, 2); ok(`${f}: ${tex} ${v}`, v === true);
    const p = pathOf(r.plot, r.plot.starts[0], [-6, 6, -5, 5]); let good = 0; for (const [x, y] of p.pts.filter(([x], i) => i % 9 === 0 && Math.abs(x) <= 6)) { const w = g(x), s = Math.abs(slopes(g, x, 1, 1e-4)[1]); if (Number.isFinite(w + s) && s < 20 && Math.sign(w) === Math.sign(y)) { if (Math.abs(w - y) < 2e-3 * (1 + s)) good++; else { ok(`the curve of ${f} at ${x} is ${y}, not ${w}`, false); break; } } } ok(`the curve of ${f}: ${good}`, good > 8);
  }
  ok('two solutions', says(ask("y'=3y^(2/3)", 'y(0)=0'), 'odeNotUnique')); ok('no solution', says(ask("y'=y/x", 'y(0)=1'), 'odeStartFails')); ok('no formula', says(ask("y'=x²+y²"), 'odeNoFormula') && says(ask("y'=sin(x y)"), 'odeNoFormula'));
  for (const [f, more] of [["y'+a y=b", {a: 1.3, b: 0.7}], ["y'=k y", {k: 0.6}], ["y'=k(m-y)", {k: 0.8, m: 3}]]) { const r = ask(f), v = holds(read(f), after(line(r, 'odeGeneral')[0]), more); ok(`${f}: ${v}`, v === true); }
  const r = ask("y'=k y", 'y(0)=m'); ok(`letters in a condition: ${line(r, 'odeParticular')}`, line(r, 'odeParticular')[0] === 'y = m e^{k x}');
  ok('nothing about y', ask("y'=y", 'y(x)=1').trouble === 'odeStartNumbers'); ok('too high', ask("y'=y", "y'(0)=1").trouble === 'odeStartOrder');
}

/* ---------- second order and higher ---------- */
if (does('second')) {
  for (const f of ["y''+y=0", "y''-3y'+2y=0", "y''+2y'+y=0", "y''+2y'+5y=0", "y''-3y'+2y=e^x", "y''+y=sin x", "y''+y=x²+e^(-x)", "y''-y=x e^x", "y''+4y=cos²x", "y''+y=1/cos x", "y''-2y'+y=e^x/x", "y''=x+sin x", "y'''-y'=x", "y'''-3y''+3y'-y=e^x", "y''''-y=0", "y''''+4y=0", "x²y''+x y'-y=0", "x²y''-2y=x²", "x²y''+x y'+y=0", "x²y''-3x y'+4y=0", "x y''+y'=x", "y''=y'^2", "y''=y'^2+1", "y y''=y'^2", "x y''=y'", "y''+y'=1", "y''+4y=x sin 2x", "y''-4y'+13y=e^(2x)cos 3x", "y''-y=1/(1+e^x)", "y''+y=tg x", "2y''+3y'-2y=5", "y''+0,2y'+y=0"]) {
    const r = ask(f); if (r.trouble) { ok(`${f}: ${r.trouble}`, false); continue; } const [tex] = line(r, 'odeGeneral'), v = tex ? holds(read(f), after(tex)) : 'no general solution'; ok(`${f}: ${tex} ${v}`, v === true); ok(`${f} checked`, r.checked === true);
    if (r.plot?.basis) { const n = r.plot.basis.length; ok(`${f} has ${orderOf(read(f))} constants`, n === orderOf(read(f))); const c = [0.7, -1.2, 0.5, 0.9]; for (const x of [0.6, 1.1]) { const drawn = r.plot.basis.reduce((sum, b, i) => sum + c[i] * run(readTree(b), {x}), run(readTree(r.plot.part), {x})); ok(`${f} is drawn as written`, near(drawn, run(formula(after(tex)), {x, c_1: c[0], c_2: c[1], c_3: c[2], c_4: c[3]}), 1e-9)); } }
  }
  for (const [f, at] of [["y''+y=0", "y(0)=1; y'(0)=0"], ["y''+2y'+y=0", "y(0)=1; y'(0)=0"], ["y''-y=x", "y(0)=0; y'(0)=2"], ["y''+4y=sin 2x", "y(0)=1; y'(0)=-1"], ["y''+y=0", 'y(0)=1; y(π/2)=3'], ["x²y''-2y=0", "y(1)=2; y'(1)=1"], ["y'''-y'=0", "y(0)=1; y'(0)=2; y''(0)=3"]]) {
    const q = read(f, at), r = ask(f, at), [tex] = line(r, 'odeParticular'); if (!tex) { ok(`${f}, ${at}: ${r.trouble}`, false); continue; } const v = holds(q, after(tex)); ok(`${f}, ${at}: ${tex} ${v}`, v === true);
    for (const s of q.starts) { const x = run(s.at, {}), y = slopes(u => run(formula(after(tex)), {x: u}), x, 3)[s.k]; ok(`${f}: condition ${s.k} gives ${y}`, near(y, run(s.value, {}), 1e-5)); }
  }
  ok('free', says(ask("y''+y=0", 'y(0)=0; y(π)=0'), 'odeManyFit')); ok('none', says(ask("y''+y=0", 'y(0)=0; y(π)=1'), 'odeNoneFits')); ok('resonance', says(ask("y''+9y=cos 3x"), 'odeResonance') && !says(ask("y''+9y=cos 2x"), 'odeResonance'));
  for (const [f, w] of [["y''+4y=0", 'swingFree'], ["y''+y'+y=0", 'swingUnder'], ["y''+2y'+y=0", 'swingCritical'], ["y''+3y'+y=0", 'swingOver']]) ok(`${f} is ${w}`, says(ask(f), w));
  for (const [f, more] of [["y''+ω²y=0", {ω: 1.7}], ["y''+k y=cos x", {k: 2.3}], ["y''+2a y'+b y=0", {a: 2, b: 1.5}]]) { const v = holds(read(f), after(line(ask(f), 'odeGeneral')[0]), more); ok(`${f}: ${v}`, v === true); }
  const r = ask("y''=-sin y"); ok('pendulum', says(r, 'odeAsSystem') && r.plot.flow && r.lines.some(l => l.name === 'restSaddle'));
}

/* ---------- systems ---------- */
if (does('systems')) {
  for (const [f, g, kind, at] of [['y', '-x', 'restCentre'], ['x+y', '4x+y', 'restSaddle', 'x(0)=1; y(0)=0'], ['-x', '-2y', 'restNodeStable', 'x(0)=1; y(0)=2'], ['x-y', 'x+y', 'restSpiralUnstable'], ['-x+y', '-x-3y', 'restBentStable', 'x(0)=1; y(0)=1'], ['2x', '2y', 'restStarUnstable'], ['x+y+1', 'x-y+3', 'restSaddle'], ['3x-2y', '2x-2y', 'restSaddle'], ['y', '-x-0,5y', 'restSpiralStable'], ['4x+y', '-x+2y', 'restBentUnstable'], ['-3x', '-3y', 'restStarStable'], ['2x+y', 'x+2y', 'restNodeUnstable', 'x(0)=0; y(0)=2'], ['x', '0', 'restLine']]) {
    const r = ask(f, at, g), q = read(f, at, g); if (r.trouble) { ok(`${f}; ${g}: ${r.trouble}`, false); continue; } ok(`${f}; ${g} is ${r.notes.map(n => n[0])}`, says(r, kind));
    for (const [from, name] of [[0, 'odeGeneral'], ...(at ? [[2, 'odeParticular']] : [])]) {
      const pair = r.lines.slice(from, from + 2).map(l => formula(after(l.tex))); ok(`${f}; ${g} ${name}`, r.lines[from]?.name === name && pair.length === 2); let good = 0;
      for (const c of [0.7, -1.4]) for (const s of [-0.8, 0.3, 1.1]) { const v = pair.map(e => slopes(u => run(e, {t: u, c_1: c, c_2: 1 - c}), s, 1)), at = {x: v[0][0], y: v[1][0]}; if (q.sides.every((side, i) => near(run(side, at), v[i][1], 1e-5))) good++; } ok(`${f}; ${g} ${name}: ${good} of 6`, good === 6);
      if (name === 'odeParticular') for (const s of q.starts) ok(`${f}; ${g} starts right`, near(run(pair[s.k], {t: 0}), run(s.value, {})));
    }
  }
  // Points of rest: the real parts of the eigenvalues, counted here.
  for (const [f, g, points] of [['x(1-y)', 'y(x-1)', [[0, 0, 'restSaddle'], [1, 1, 'restCentreMaybe']]], ['y', 'x-x³', [[-1, 0, 'restCentreMaybe'], [0, 0, 'restSaddle'], [1, 0, 'restCentreMaybe']]], ['x(3-x-2y)', 'y(2-x-y)', [[0, 0, 'restNodeUnstable'], [0, 2, 'restNodeStable'], [1, 1, 'restSaddle'], [3, 0, 'restNodeStable']]], ['-y+x(1-x²-y²)', 'x+y(1-x²-y²)', [[0, 0, 'restSpiralUnstable']]], ['y', '-x+y-y³', [[0, 0, 'restSpiralUnstable']]], ['x²-y', 'y-1', [[-1, 1, null], [1, 1, null]]]]) {
    const r = ask(f, '', g); ok(`${f}; ${g} has ${r.plot?.points.length} points`, r.plot?.points.length === points.length);
    r.plot?.points.forEach(({at, kind}, i) => { const [x, y, want] = points[i] ?? []; ok(`${f}; ${g}: ${at} ${kind}`, near(at[0], x) && near(at[1], y) && (!want || want === kind)); const F = readTwo(r.plot.dx), G = readTwo(r.plot.dy), h = 1e-5, a = (F(x + h, y) - F(x - h, y)) / 2 / h, b = (F(x, y + h) - F(x, y - h)) / 2 / h, c = (G(x + h, y) - G(x - h, y)) / 2 / h, d = (G(x, y + h) - G(x, y - h)) / 2 / h, det = a * d - b * c, tr = a + d; ok(`${kind} at ${at}`, /Saddle/.test(kind) ? det < 0 : /Unstable/.test(kind) ? det > 0 && tr > 0 : /Stable/.test(kind) ? det > 0 && tr < 0 : Math.abs(tr) < 1e-6); });
  }
  ok('no rest', says(ask('x²+1', '', 'y'), 'odeNoRest')); ok('waves', says(ask('y', '', '-sin x'), 'odeWaves')); ok('time', ask('x+t', '', 'y').trouble === 'odeTime'); ok('letters', ask('a x²', '', 'y').trouble === 'odeLetters');
  const r = ask('a x', '', 'b y'); ok('letters in a linear system', !r.trouble && says(r, 'lettersPositive'));
}

/* ---------- pictures ---------- */
if (does('pictures')) {
  const R = [-6, 6, -5, 5], ring = pathOf({dx: 'y', dy: '-x', arrows: true}, [2, 0], R); ok('a circle closes', ring.closed); ok('a circle is round', ring.pts.every(([x, y]) => near(Math.hypot(x, y), 2, 1e-6)));
  ok('the way of time', (([a, b]) => b[1] < a[1])(ring.pts)); const start = pathOf({dx: '1', dy: 'y'}, [0, 1], R); ok('the start is on the curve', near(start.pts[start.start][0], 0) && near(start.pts[start.start][1], 1)); ok('both ways', start.pts[0][0] < -6 && start.pts.at(-1)[1] > 5);
  ok('nothing where nothing is', pathOf({dx: '1', dy: '√y'}, [0, -2], R).pts.length === 1); ok('rest', pathOf({dx: 'y', dy: '-x'}, [0, 0], R).pts.length === 1);
  const many = familyOf({dx: '1', dy: 'x*y', family: 8}, R); ok('eight curves', many.length === 8); ok('kept', familyOf({dx: '1', dy: 'x*y', family: 8}, R) === many);
  const flow = {dx: '1', dy: 'x*y', arrows: true, field: true, family: 8, color: 'ink', starts: [{x: 0, y: 1, color: 'ink'}, {x: 1, y: 1, color: 'ink', dash: true, plain: true}]}; ok('comes back from a file', JSON.stringify(Object.entries(cleanFlow(flow, c => c)).sort()) === JSON.stringify(Object.entries(flow).sort()));
  ok('nonsense is left out', cleanFlow({dx: 'alert(1)', dy: '1'}, c => c) === null && cleanFlow({...flow, family: 1e9, starts: [{x: NaN, y: 1}, {x: 1, y: Infinity}]}, c => c).starts.length === 0 && cleanFlow({...flow, family: 1e9}, c => c).family === 20);
  // Every example gives an answer.
  for (const e of [...EXAMPLES_ODES.ode, ...EXAMPLES_ODES.odesystem]) { const r = ask(e.f, e.at, e.g); ok(`example ${e.f}: ${r.trouble}`, !r.trouble && !!r.plot); }
}
console.log(`${checks} checks, ${bad.length} wrong. Slowest: ${slowest}, ${Math.round(slow)} ms`); for (const b of bad.slice(0, 60)) console.log('  ', b); process.exitCode = bad.length ? 1 : 0;
