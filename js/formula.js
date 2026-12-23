// Reads a formula such as y = 2sin(x) + √(x+1) and turns it into something that can be calculated.
// The text is taken apart piece by piece here and never run as code.
//
// readFormula(text) gives {f, vertical, low, high, holes} or throws a FormulaError.
//   f(x): the value, NaN where there is none. vertical: the c of a line x = c.
//   low, high: limits typed after the formula, {at, open}. holes: functions that are divided by.
export class FormulaError extends Error { constructor(piece) { super('formula'); this.piece = piece; } }
const cot = x => Math.cos(x) / Math.sin(x), whole = v => Math.abs(v - Math.round(v)) < 1e-12;
const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, tg: Math.tan, cot, ctg: cot, cotg: cot, sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cosec: x => 1 / Math.sin(x),
  arcsin: Math.asin, asin: Math.asin, arccos: Math.acos, acos: Math.acos, arctan: Math.atan, arctg: Math.atan, atan: Math.atan, arccot: x => Math.PI / 2 - Math.atan(x), arcctg: x => Math.PI / 2 - Math.atan(x), acot: x => Math.PI / 2 - Math.atan(x),
  sinh: Math.sinh, sh: Math.sinh, cosh: Math.cosh, ch: Math.cosh, tanh: Math.tanh, th: Math.tanh, coth: x => 1 / Math.tanh(x), cth: x => 1 / Math.tanh(x),
  sqrt: Math.sqrt, cbrt: Math.cbrt, ln: x => x > 0 ? Math.log(x) : NaN, lg: x => x > 0 ? Math.log10(x) : NaN, log: x => x > 0 ? Math.log10(x) : NaN, exp: Math.exp,
  abs: Math.abs, sign: Math.sign, sgn: Math.sign, floor: Math.floor, int: Math.floor
};
// What sin⁻¹ and the like mean.
const INVERSE = {sin: 'arcsin', cos: 'arccos', tan: 'arctan', tg: 'arctg', cot: 'arccot', ctg: 'arcctg'};
const WORDS = [...Object.keys(FUNCTIONS), 'root', 'pi', 'x', 'e'].sort((a, b) => b.length - a.length);
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', DOWN = '₀₁₂₃₄₅₆₇₈₉', UPS = {'⁻': '-', '⁺': '+', 'ˣ': 'x', 'ⁿ': 'n', '⁽': '(', '⁾': ')'};
const LIKE = {'−': '-', '–': '-', '—': '-', '·': '*', '×': '*', '∙': '*', '⋅': '*', '÷': '/', ':': '/', '[': '(', ']': ')', 'х': 'x', 'Х': 'x', 'π': 'pi', '√': 'sqrt', '∛': 'cbrt', '½': '(1/2)', '¼': '(1/4)', '¾': '(3/4)', '⅓': '(1/3)', '⅔': '(2/3)'};

function tokens(raw) {
  let text = '', up = false;
  // Raised signs become ^( … ), so x² is read like x^(2).
  for (const c of raw) {
    const n = UP.indexOf(c), high = n >= 0 ? String(n) : UPS[c];
    if (high !== undefined && !up) { text += '^('; up = true; } else if (high === undefined && up) { text += ')'; up = false; }
    text += high ?? (DOWN.includes(c) ? `_${DOWN.indexOf(c)}` : LIKE[c] ?? c.toLowerCase());
  }
  if (up) text += ')';
  text = text.replace(/_(\d)_(?=\d)/g, '_$1').replace(/\*\*/g, '^');
  const out = [];
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i), number = rest.match(/^(\d+([.,]\d+)?|\.\d+)/), word = WORDS.find(w => rest.startsWith(w));
    if (/^\s/.test(rest)) { i++; continue; }
    if (number) { out.push({n: Number(number[0].replace(',', '.'))}); i += number[0].length; continue; }
    if (word) { out.push({word}); i += word.length; continue; }
    if ('+-*/^()|_;,°'.includes(rest[0])) { out.push({sign: rest[0]}); i++; continue; }
    throw new FormulaError(rest.match(/^\p{L}+/u)?.[0] ?? rest[0]);
  }
  return out;
}
// Each piece becomes a function of x. A number that never changes also carries its value in .fixed.
const fixed = v => Object.assign(() => v, {fixed: v});
const join = (make, ...parts) => { const f = make(...parts); return parts.every(p => p.fixed !== undefined) ? fixed(f(0)) : f; };
// A power with a broken exponent needs a base that is not negative, as in school; ∛x takes any x.
const power = (a, b) => join((f, g) => x => { const u = f(x), v = g(x); return u < 0 && !whole(v) ? NaN : u === 0 && v <= 0 ? NaN : Math.pow(u, whole(v) ? Math.round(v) : v); }, a, b);
function parse(raw) {
  const list = tokens(raw), holes = []; let i = 0, bars = 0;
  const is = s => list[i]?.sign === s, take = s => is(s) && ++i, fail = () => { const k = list[i]; throw new FormulaError(k ? String(k.sign ?? k.word ?? k.n) : ''); }, need = s => { if (!take(s)) fail(); };
  const opens = () => { const k = list[i]; return k && (k.n !== undefined || k.word || k.sign === '(' || (k.sign === '|' && !bars)); };
  function sum() {
    let left = product();
    while (is('+') || is('-')) { const minus = list[i++].sign === '-', right = product(); left = join((f, g) => minus ? x => f(x) - g(x) : x => f(x) + g(x), left, right); }
    return left;
  }
  function product() {
    let left = signed();
    for (;;) {
      if (take('*')) { const right = signed(); left = join((f, g) => x => f(x) * g(x), left, right); }
      else if (take('/')) left = over(left, signed());
      else if (opens()) { const right = raised(); left = join((f, g) => x => f(x) * g(x), left, right); }
      else return left;
    }
  }
  const over = (a, b) => { if (b.fixed === undefined) holes.push(b); return join((f, g) => x => { const v = g(x); return v === 0 ? NaN : f(x) / v; }, a, b); };
  function signed() { if (take('-')) return join(f => x => -f(x), signed()); if (take('+')) return signed(); return raised(); }
  function raised() { const base = single(); return take('^') ? power(base, signed()) : base; }
  function inside(close) { const old = bars; bars = close === '|' ? 1 : 0; const v = sum(); bars = old; need(close); return v; }
  function single() {
    let v; const k = list[i];
    if (!k) fail();
    if (k.n !== undefined) { i++; v = fixed(k.n); }
    else if (take('(')) v = inside(')');
    else if (take('|')) { const f = inside('|'); v = join(g => x => Math.abs(g(x)), f); }
    else if (k.word === 'x') { i++; v = x => x; }
    else if (k.word === 'pi' || k.word === 'e') { i++; v = fixed(k.word === 'e' ? Math.E : Math.PI); }
    else if (k.word) { i++; v = named(k.word); }
    else fail();
    while (take('°')) v = join(f => x => f(x) * Math.PI / 180, v);
    return v;
  }
  function named(word) {
    let f = FUNCTIONS[word], to = null;
    if (word === 'root') { need('('); const old = bars; bars = 0; const n = sum(); if (!take(';')) need(','); const v = sum(); bars = old; need(')'); return join((g, h) => x => { const k = h(x), u = g(x); return k > 0 && whole(k) ? k % 2 === 1 && u < 0 ? -Math.pow(-u, 1 / k) : Math.pow(u, 1 / k) : NaN; }, v, n); }
    // log₂ x, log_2(x) and log(2; x)
    if (word === 'log' && take('_')) return logBase(single(), argument());
    if (take('^')) { to = signed(); if (to.fixed === -1 && INVERSE[word]) { f = FUNCTIONS[INVERSE[word]]; to = null; } }
    if (word === 'log' && is('(')) { i++; const old = bars; bars = 0; const a = sum(); if (take(';') || take(',')) { const b = sum(); bars = old; need(')'); const v = logBase(a, b); return to ? power(v, to) : v; } bars = old; need(')'); const v = join(g => x => f(g(x)), a); return to ? power(v, to) : v; }
    // A root covers only what stands right after it; sin 2x takes the whole product.
    const v = join(g => x => f(g(x)), word === 'sqrt' || word === 'cbrt' ? raised() : argument());
    return to ? power(v, to) : v;
  }
  const logBase = (a, b) => join((g, h) => x => { const u = g(x), v = h(x); return u > 0 && u !== 1 && v > 0 ? Math.log(v) / Math.log(u) : NaN; }, a, b);
  function argument() {
    if (is('(')) return single();
    if (take('-')) return join(f => x => -f(x), argument());
    let v = raised();
    while (opens() && !(list[i].word && !['x', 'pi', 'e'].includes(list[i].word)) && !is('(')) { const right = raised(); v = join((f, g) => x => f(x) * g(x), v, right); }
    return v;
  }
  const f = sum(); if (i < list.length) fail();
  return {f, holes};
}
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
const known = new Map();
export function readFormula(raw) {
  if (!known.has(raw)) { if (known.size > 300) known.clear(); let made; try { made = read(raw); } catch (e) { made = e instanceof FormulaError ? e : new FormulaError(''); } known.set(raw, made); }
  const made = known.get(raw); if (made instanceof Error) throw made; return made;
}
function read(raw) {
  if (raw.length > 200) throw new FormulaError('');
  let text = raw.trim(), end = {low: null, high: null};
  // Limits stand last, after a comma, a semicolon or in curly brackets.
  for (let i = text.length - 1; i > 0; i--) if (',;{'.includes(text[i]) && /^[^,;{]*[<>≤≥]|^\s*[xх]\s*(∈|in\b)/i.test(text.slice(i + 1))) { end = limits(text.slice(i + 1).replace(/\}\s*$/, '')); text = text.slice(0, i); break; }
  const line = text.match(/^\s*[xх]\s*=(.+)$/i); if (line) return {vertical: constant(line[1]), holes: []};
  text = text.replace(/^\s*(y|у|[a-z]\s*\(\s*[xх]\s*\))\s*=/i, '');
  if (!text.trim()) throw new FormulaError('');
  const {f, holes} = parse(text), {low, high} = end, value = x => { const v = f(x); return Number.isFinite(v) ? v : NaN; };
  return {f: low || high ? x => (low && (x < low.at || (low.open && x === low.at))) || (high && (x > high.at || (high.open && x === high.at))) ? NaN : value(x) : value, free: value, low, high, holes};
}
// The formula as it is written in a book: x² for x^2, √ for sqrt.
const RAISED = {...Object.fromEntries([...'0123456789'].map((d, i) => [d, UP[i]])), '-': '⁻', '−': '⁻', '+': '⁺', x: 'ˣ', n: 'ⁿ', '(': '⁽', ')': '⁾'};
export function pretty(raw) {
  let s = raw.trim().replace(/\*\*/g, '^').replace(/\bsqrt|sqrt/g, '√').replace(/cbrt/g, '∛').replace(/pi/g, 'π').replaceAll('<=', '≤').replaceAll('>=', '≥').replace(/log_?(\d+)(?=\s*[(x])/g, (_, d) => `log${[...d].map(c => DOWN[c]).join('')}`);
  s = s.replace(/\^\(([-−+x\dn]+)\)|\^([-−]?(?:\d+|x|n))(?![\d(]|[.,]\d)/g, (all, a, b) => [...(a ?? b)].map(c => RAISED[c]).join(''));
  s = s.replace(/\*/g, '·').replace(/-/g, '−').replace(/\s*=\s*/g, ' = ').replace(/([\dxπ)²³])\s*([+−])\s*(?=[\dxπ(√∛|a-z])/g, '$1 $2 ').replace(/\s*([≤≥<>])\s*/g, ' $1 ');
  return /^([a-zа-я](\(x\))?) = /i.test(s) ? s : `y = ${s}`;
}
