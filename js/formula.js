// Reads a formula such as y = 2sin(x) + √(x+1) and turns it into something that can be calculated.
// The reading itself is done in expression.js.
//
// readFormula(text) gives {f, vertical, low, high, holes} or throws a FormulaError.
//   f(x): the value, NaN where there is none. vertical: the c of a line x = c.
//   low, high: limits typed after the formula, {at, open}. holes: functions that are divided by.
// readGraph(text) also takes equations and inequalities with x and y, such as x² + y² = 9 or y > x + 1.
// readTwo(text) gives a function of x and y, for surfaces and level lines, readThree(text) one of x, y and z.
import {FormulaError, readTree} from './expression.js';
export {FormulaError};
const cot = x => Math.cos(x) / Math.sin(x), whole = v => Math.abs(v - Math.round(v)) < 1e-12;
const factorial = x => { if (!whole(x) || x < -0.5 || x > 170) return NaN; let v = 1; for (let i = 2; i <= Math.round(x); i++) v *= i; return v; };
const FUNCTIONS = {
  factorial,  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot, sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, acot: x => Math.PI / 2 - Math.atan(x), sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, coth: x => 1 / Math.tanh(x),
  sqrt: Math.sqrt, cbrt: Math.cbrt, ln: x => x > 0 ? Math.log(x) : NaN, lg: x => x > 0 ? Math.log10(x) : NaN, exp: Math.exp, abs: Math.abs, sign: Math.sign, floor: Math.floor
};
// Each piece becomes a function of x. A number that never changes also carries its value in .fixed.
const fixed = v => Object.assign(() => v, {fixed: v});
const join = (make, ...parts) => { const f = make(...parts); return parts.every(p => p.fixed !== undefined) ? fixed(f(0)) : f; };
// A power with a broken exponent needs a base that is not negative, as in school; ∛x takes any x.
const power = (f, g) => (x, y, z) => { const u = f(x, y, z), v = g(x, y, z); return u < 0 && !whole(v) ? NaN : u === 0 && v <= 0 ? NaN : Math.pow(u, whole(v) ? Math.round(v) : v); };
const root = (g, h) => (x, y, z) => { const k = h(x, y, z), u = g(x, y, z); return k > 0 && whole(k) ? Math.round(k) % 2 === 1 && u < 0 ? -Math.pow(-u, 1 / k) : Math.pow(u, 1 / k) : NaN; };
const log = (g, h) => (x, y, z) => { const u = g(x, y, z), v = h(x, y, z); return u > 0 && u !== 1 && v > 0 ? Math.log(v) / Math.log(u) : NaN; };
const PARTS = {
  '+': (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z), '-': (f, g) => (x, y, z) => f(x, y, z) - g(x, y, z), '*': (f, g) => (x, y, z) => f(x, y, z) * g(x, y, z), '^': power, root, log,
  '/': (f, g) => (x, y, z) => { const v = g(x, y, z); return v === 0 ? NaN : f(x, y, z) / v; }, neg: f => (x, y, z) => -f(x, y, z), deg: f => (x, y, z) => f(x, y, z) * Math.PI / 180
};
function calculate(tree, holes) {
  const [k, a, b] = tree;
  if (k === 'n') return fixed(Number(a));
  if (k === 'v') return a === 'y' ? (x, y) => y : a === 'z' ? (x, y, z) => z : x => x;
  if (k === 'c') return fixed({pi: Math.PI, e: Math.E, oo: NaN}[a]);
  if (k === 'f') { const f = FUNCTIONS[a]; return join(g => (x, y, z) => f(g(x, y, z)), calculate(b, holes)); }
  const parts = tree.slice(1).map(p => calculate(p, holes));
  if (k === '/' && parts[1].fixed === undefined) holes.push(parts[1]);
  return join(PARTS[k], ...parts);
}
function parse(raw) { const holes = []; return {f: calculate(readTree(raw, 'x'), holes), holes}; }
const constant = raw => { const {f} = parse(raw); if (f.fixed === undefined || !Number.isFinite(f.fixed)) throw new FormulaError(raw.trim()); return f.fixed; };
// "0 ≤ x < 3", "x > 1" or "x ∈ [0; 3)"
function limits(raw) {
  const text = raw.trim().replace(/^\{|\}$/g, '').replaceAll('<=', '≤').replaceAll('>=', '≥').replace(/^(x|х)\s*(∈|in\b)\s*/i, '∈'), piece = text.match(/^∈\s*([[(])(.+)[;,](.+)([\])])$/);
  if (piece) return {low: /[-−]\s*∞/.test(piece[2]) ? null : {at: constant(piece[2]), open: piece[1] === '('}, high: /∞/.test(piece[3]) ? null : {at: constant(piece[3]), open: piece[4] === ')'}};
  const parts = text.split(/([<>≤≥])/), out = {low: null, high: null}, middle = parts.findIndex((p, i) => i % 2 === 0 && /^\s*[xх]\s*$/i.test(p));
  if (middle < 0 || ![3, 5].includes(parts.length) || (parts.length === 5 && middle !== 2)) throw new FormulaError(raw.trim());
  for (const side of [-1, 1]) { const sign = parts[middle + side]; if (!sign) continue; const less = '<≤'.includes(sign) === side > 0; out[less ? 'high' : 'low'] = {at: constant(parts[middle + 2 * side]), open: '<>'.includes(sign)}; }
  if (out.low && out.high && out.low.at > out.high.at) throw new FormulaError(raw.trim());
  return out;
}
const pairs = new Map();
export function readTwo(raw) {
  if (!pairs.has(raw)) { if (pairs.size > 200) pairs.clear(); const f = calculate(readTree(raw, 'xy'), []); pairs.set(raw, (x, y) => { const v = f(x, y); return Number.isFinite(v) ? v : NaN; }); }
  return pairs.get(raw);
}
const threes = new Map();
export function readThree(raw) {
  if (!threes.has(raw)) { if (threes.size > 60) threes.clear(); threes.set(raw, calculate(readTree(raw, 'xyz'), [])); }
  return threes.get(raw);
}
const known = new Map();
export function readFormula(raw) {
  if (!known.has(raw)) { if (known.size > 300) known.clear(); let made; try { made = read(raw); } catch (e) { made = e instanceof FormulaError ? e : new FormulaError(''); } known.set(raw, made); }
  const made = known.get(raw); if (made instanceof Error) throw made; return made;
}
function read(raw) {
  if (raw.length > 400) throw new FormulaError('');
  let text = raw.trim(), end = {low: null, high: null};
  // Limits stand last, after a comma, a semicolon or in curly brackets.
  for (let i = text.length - 1; i > 0; i--) if (',;{'.includes(text[i]) && /^[^,;{]*[<>≤≥]|^\s*[xх]\s*(∈|in\b)/i.test(text.slice(i + 1))) { end = limits(text.slice(i + 1).replace(/\}\s*$/, '')); text = text.slice(0, i); break; }
  const line = text.match(/^\s*[xх]\s*=(.+)$/i); if (line) return {vertical: constant(line[1]), holes: []};
  text = text.replace(/^\s*(y|у|[a-z]\s*\(\s*[xх]\s*\))\s*=/i, '');
  if (!text.trim()) throw new FormulaError('');
  const {f, holes} = parse(text), {low, high} = end, value = x => { const v = f(x); return Number.isFinite(v) ? v : NaN; };
  return {f: low || high ? x => (low && (x < low.at || (low.open && x === low.at))) || (high && (x > high.at || (high.open && x === high.at))) ? NaN : value(x) : value, free: value, low, high, holes};
}
/* ---------- equations and inequalities ---------- */
const SIGNS = /([<>≤≥=])/, compact = raw => raw.replaceAll('<=', '≤').replaceAll('>=', '≥').replaceAll('=<', '≤').replaceAll('=>', '≥');
// The parts between commas and semicolons. 0,5 is a number, and log(2; x) stays whole.
export function partsOf(raw) {
  const out = ['']; let deep = 0;
  [...compact(raw).trim().replace(/^\{|\}$/g, '')].forEach((c, i, all) => {
    if (c === '(') deep++; else if (c === ')') deep--;
    if (!deep && (c === ';' || c === '{' || c === '\n' || (c === ',' && !(/\d/.test(all[i - 1] ?? '') && /\d/.test(all[i + 1] ?? ''))))) out.push(''); else out[out.length - 1] += c;
  });
  return out.map(s => s.trim()).filter(Boolean);
}
// Every condition reads F(x, y) = 0, < 0 or ≤ 0: {F, sign, open}.
function conditions(part) {
  const bits = part.split(SIGNS), out = [], signs = bits.filter((_, i) => i % 2);
  if (!signs.length || (signs.includes('=') && signs.length > 1) || (signs.some(s => '<≤'.includes(s)) && signs.some(s => '>≥'.includes(s)))) throw new FormulaError(signs.length ? part : '');
  const trees = bits.filter((_, i) => i % 2 === 0).map(b => { if (!b.trim()) throw new FormulaError(''); return readTree(b, 'xy'); });
  signs.forEach((s, i) => {
    let [a, b] = '>≥'.includes(s) ? [trees[i + 1], trees[i]] : [trees[i], trees[i + 1]];
    // (x − y)² = 0 is the line x − y = 0, which is easier to see.
    while (s === '=' && b[0] === 'n' && Number(b[1]) === 0 && ((a[0] === '^' && a[2][0] === 'n' && Number(a[2][1]) % 2 === 0 && Number(a[2][1]) > 0) || (a[0] === 'f' && a[1] === 'abs'))) a = a[0] === '^' ? a[1] : a[2];
    const f = calculate(['-', a, b], []), F = (x, y) => { const v = f(x, y); return Number.isFinite(v) ? v : NaN; };
    // 2 = 3 says nothing about x and y, and x = x is true everywhere.
    if (f.fixed !== undefined || [[0.37, 1.91], [2.13, -0.57], [-1.79, 0.83], [3.31, 2.77], [0.11, 0.23]].every(([x, y]) => Math.abs(F(x, y)) < 1e-12)) throw new FormulaError(part);
    out.push({F, sign: s === '=' ? '=' : '<', open: '<>'.includes(s)});
  });
  return out;
}
const related = new Map();
// Gives what readFormula gives, or {all: [conditions]}. Then f and vertical are missing.
export function readGraph(raw) {
  let first; try { return readFormula(raw); } catch (e) { first = e; }
  if (!related.has(raw)) {
    if (related.size > 300) related.clear(); let made;
    try {
      const all = raw.length > 400 ? [] : partsOf(raw).flatMap(conditions); if (!all.length || all.length > 12 || all.filter(c => c.sign === '=').length > 1) throw new FormulaError('');
      made = {all, equation: all.find(c => c.sign === '='), holes: []};
    } catch (e) { made = e instanceof FormulaError && /^[yу=<>≤≥]/i.test(first.piece) ? e : first; }
    related.set(raw, made);
  }
  const made = related.get(raw); if (made instanceof Error) throw made; return made;
}
// "y = x²; y = 2x" is a system: every equation becomes a graph of its own.
export function systemOf(raw) {
  const parts = partsOf(raw), good = s => { try { return !!readGraph(s); } catch { return false; } };
  return parts.length > 1 && parts.length <= 6 && parts.every(p => /=/.test(p) && !/[<>≤≥]/.test(p) && good(p)) ? parts : null;
}
// The formula as it is written in a book: x² for x^2, √ for sqrt.
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', DOWN = '₀₁₂₃₄₅₆₇₈₉';
const RAISED = {...Object.fromEntries([...'0123456789'].map((d, i) => [d, UP[i]])), '-': '⁻', '−': '⁻', '+': '⁺', x: 'ˣ', n: 'ⁿ', '(': '⁽', ')': '⁾'};
export function pretty(raw) {
  let s = raw.trim().replace(/\*\*/g, '^').replace(/\bsqrt|sqrt/g, '√').replace(/cbrt/g, '∛').replace(/pi/g, 'π').replaceAll('<=', '≤').replaceAll('>=', '≥').replace(/log_?(\d+)(?=\s*[(x])/g, (_, d) => `log${[...d].map(c => DOWN[c]).join('')}`);
  s = s.replace(/\^\(([-−+x\dn]+)\)|\^([-−]?(?:\d+|x|n))(?![\d(]|[.,]\d)/g, (all, a, b) => [...(a ?? b)].map(c => RAISED[c]).join(''));
  s = s.replace(/\*/g, '·').replace(/-/g, '−').replace(/\s*=\s*/g, ' = ').replace(/([\dxyπ)|²³])\s*([+−])\s*(?=[\dxπ(√∛|a-z])/g, '$1 $2 ').replace(/\s*([≤≥<>])\s*/g, ' $1 ');
  return /[=<>≤≥]/.test(partsOf(s)[0] ?? '') ? s : `y = ${s}`;
}
