// Reads typed mathematics such as 2sin(x) + √(x+1) into a tree, and writes a tree as a book would.
// The text is taken apart piece by piece here and never run as code.
//
// A tree is a list whose first item says what it is:
//   ['n', '0.5'] a number   ['v', 'x'] a letter   ['c', 'pi'], ['c', 'e'], ['c', 'oo'] constants
//   ['+', a, b] ['-', a, b] ['*', a, b] ['/', a, b] ['^', a, b] ['neg', a] ['deg', a]
//   ['f', 'sin', a] a function   ['root', a, n] an n-th root   ['log', base, a]
export class FormulaError extends Error { constructor(piece) { super('formula'); this.piece = piece; } }
// Every way to type a function, and its one real name.
const NAMES = {
  sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', cot: 'cot', ctg: 'cot', cotg: 'cot', sec: 'sec', csc: 'csc', cosec: 'csc',
  arcsin: 'asin', asin: 'asin', arccos: 'acos', acos: 'acos', arctan: 'atan', arctg: 'atan', atan: 'atan', arccot: 'acot', arcctg: 'acot', acot: 'acot',
  sinh: 'sinh', sh: 'sinh', cosh: 'cosh', ch: 'cosh', tanh: 'tanh', th: 'tanh', coth: 'coth', cth: 'coth',
  sqrt: 'sqrt', cbrt: 'cbrt', ln: 'ln', lg: 'lg', log: 'lg', exp: 'exp', abs: 'abs', sign: 'sign', sgn: 'sign', floor: 'floor', int: 'floor'
};
// What sin⁻¹ and the like mean.
const INVERSE = {sin: 'asin', cos: 'acos', tan: 'atan', cot: 'acot'};
const WORDS = [...Object.keys(NAMES), 'root', 'pi', 'inf', 'oo', 'e'].sort((a, b) => b.length - a.length);
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', DOWN = '₀₁₂₃₄₅₆₇₈₉', UPS = {'⁻': '-', '⁺': '+', 'ˣ': 'x', 'ⁿ': 'n', '⁽': '(', '⁾': ')'};
const LIKE = {'−': '-', '–': '-', '—': '-', '·': '*', '×': '*', '∙': '*', '⋅': '*', '÷': '/', ':': '/', '[': '(', ']': ')', 'х': 'x', 'Х': 'x', 'у': 'y', 'π': 'pi', '∞': 'oo', '√': 'sqrt', '∛': 'cbrt', '½': '(1/2)', '¼': '(1/4)', '¾': '(3/4)', '⅓': '(1/3)', '⅔': '(2/3)'};
const GREEK = 'αβγδεθλμφω';

// letters: which letters may stand for a number. Leave it out to allow all of them.
function tokens(raw, letters) {
  let text = '', up = false;
  // Raised signs become ^( … ), so x² is read like x^(2).
  for (const c of raw) {
    const n = UP.indexOf(c), high = n >= 0 ? String(n) : UPS[c];
    if (high !== undefined && !up) { text += '^('; up = true; } else if (high === undefined && up) { text += ')'; up = false; }
    text += high ?? (DOWN.includes(c) ? `_${DOWN.indexOf(c)}` : LIKE[c] ?? c.toLowerCase());
  }
  if (up) text += ')';
  text = text.replace(/_(\d)_(?=\d)/g, '_$1').replace(/\*\*/g, '^');
  const out = [], free = c => letters ? letters.includes(c) : /[a-z]/.test(c) || GREEK.includes(c);
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i), number = rest.match(/^(\d+([.,]\d+)?|\.\d+)/), word = WORDS.find(w => rest.startsWith(w));
    if (/^\s/.test(rest)) { i++; continue; }
    if (number) { out.push({n: number[0].replace(',', '.')}); i += number[0].length; continue; }
    if (word) { out.push({word}); i += word.length; continue; }
    // x₁ and x_1 are letters of their own.
    const numbered = !letters && rest.match(/^[a-z]_\d+/)?.[0];
    if (numbered) { out.push({letter: numbered.replace(/_0+(?=\d)/, '_')}); i += numbered.length; continue; }
    if (free(rest[0])) { out.push({letter: rest[0]}); i++; continue; }
    if ('+-*/^()|_;,°!'.includes(rest[0])) { out.push({sign: rest[0]}); i++; continue; }
    throw new FormulaError(rest.match(/^\p{L}+/u)?.[0] ?? rest[0]);
  }
  return out;
}
// Something that stands on its own and can follow a number or a letter without a sign.
const plain = k => k && (k.n !== undefined || k.letter || ['pi', 'e', 'oo', 'inf'].includes(k.word));
export function readTree(raw, letters) {
  if (raw.length > 400) throw new FormulaError('');
  const list = tokens(raw, letters); let i = 0, bars = 0, deep = 0;
  const is = s => list[i]?.sign === s, take = s => is(s) && ++i, fail = () => { const k = list[i]; throw new FormulaError(k ? String(k.sign ?? k.word ?? k.letter ?? k.n) : ''); }, need = s => { if (!take(s)) fail(); };
  const opens = () => { const k = list[i]; return k && (plain(k) || k.word || k.sign === '(' || (k.sign === '|' && !bars)); };
  // Inside brackets a bar opens a new |…| again.
  const within = (level, run) => { const old = bars; bars = level; if (++deep > 60) throw new FormulaError(''); const v = run(); deep--; bars = old; return v; };
  function sum() {
    let left = product();
    while (is('+') || is('-')) { const sign = list[i++].sign; left = [sign, left, product()]; }
    return left;
  }
  function product() {
    let left = signed();
    for (;;) {
      if (take('*')) left = ['*', left, signed()];
      else if (take('/')) left = ['/', left, signed()];
      else if (opens()) left = ['*', left, raised()];
      else return left;
    }
  }
  function signed() { if (take('-')) return ['neg', signed()]; if (take('+')) return signed(); return raised(); }
  function raised() { const base = single(); return take('^') ? ['^', base, signed()] : base; }
  function single() {
    let v; const k = list[i];
    if (!k) fail();
    if (k.n !== undefined) { i++; v = ['n', k.n]; }
    else if (k.letter) { i++; v = ['v', k.letter]; }
    else if (take('(')) v = within(0, () => { const u = sum(); need(')'); return u; });
    else if (take('|')) v = ['f', 'abs', within(1, () => { const u = sum(); need('|'); return u; })];
    else if (plain(k)) { i++; v = ['c', k.word === 'inf' ? 'oo' : k.word]; }
    else if (k.word) { i++; v = named(k.word); }
    else fail();
    while (is('°') || is('!')) v = list[i++].sign === '!' ? ['f', 'factorial', v] : ['deg', v];
    return v;
  }
  function named(word) {
    let to = null, name = NAMES[word];
    const up = v => to ? ['^', v, to] : v;
    if (word === 'root') { need('('); return within(0, () => { const n = sum(); if (!take(';')) need(','); const v = sum(); need(')'); return ['root', v, n]; }); }
    // log₂ x, log_2(x) and log(2; x)
    if (word === 'log' && take('_')) return ['log', single(), argument()];
    if (take('^')) { to = signed(); if (INVERSE[name] && to[0] === 'neg' && to[1][0] === 'n' && Number(to[1][1]) === 1) { name = INVERSE[name]; to = null; } }
    if (word === 'log' && take('(')) return up(within(0, () => { const a = sum(); if (take(';') || take(',')) { const b = sum(); need(')'); return ['log', a, b]; } need(')'); return ['f', 'lg', a]; }));
    // A root covers only what stands right after it; sin 2x takes the whole product.
    return up(['f', name, name === 'sqrt' || name === 'cbrt' ? raised() : argument()]);
  }
  function argument() {
    if (is('(')) return single();
    if (take('-')) return ['neg', argument()];
    let v = raised();
    while (plain(list[i]) || (is('|') && !bars)) v = ['*', v, raised()];
    return v;
  }
  const v = sum(); if (i < list.length) fail();
  return v;
}
export const lettersOf = (tree, out = new Set()) => { if (tree[0] === 'v') out.add(tree[1]); else for (const k of tree.slice(1)) if (Array.isArray(k)) lettersOf(k, out); return out; };

/* ---------- writing a tree the way a book does, as TeX ---------- */
const TEX = {sin: '\\sin', cos: '\\cos', tan: '\\tan', cot: '\\cot', sec: '\\sec', csc: '\\csc', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', acot: '\\operatorname{arccot}', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', coth: '\\coth', ln: '\\ln', lg: '\\lg', sign: '\\operatorname{sign}'};
const GREEK_TEX = {α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', θ: '\\theta', λ: '\\lambda', μ: '\\mu', φ: '\\varphi', ω: '\\omega'};
// How tightly each kind holds together: 1 a sum, 2 a product, 3 a power, 4 a single thing.
const holds = ([k, a]) => ({'+': 1, '-': 1, neg: 1, '*': 2, f: ['sqrt', 'cbrt', 'abs', 'floor', 'exp', 'factorial'].includes(a) ? 4 : 2, log: 2, '^': 3, deg: 3})[k] ?? 4;
const digitFirst = s => /^[\d]/.test(s);
// Whether it begins with a minus, as −3x does. After another sign it needs brackets.
const minusFirst = v => v[0] === 'neg' || (v[0] === '*' && minusFirst(v[1]));
export function toTex(tree) {
  const [k, a, b] = tree, put = (v, least) => holds(v) < least || (least > 0 && minusFirst(v)) ? `\\left(${toTex(v)}\\right)` : toTex(v);
  switch (k) {
    case 'n': return a.replace('.', '{,}');
    case 'v': return GREEK_TEX[a] ?? a.replace(/_(\d+)/, '_{$1}');
    case 'c': return {pi: '\\pi', e: 'e', oo: '\\infty'}[a];
    case '+': return `${toTex(a)}+${put(b, 1)}`;
    case '-': return `${toTex(a)}-${put(b, 2)}`;
    case 'neg': return `-${put(a, 2)}`;
    case '*': { const left = minusFirst(a) ? toTex(a) : put(a, 2), right = put(b, 2); return `${left}${digitFirst(right) || (a[0] === 'f' && holds(a) === 2 && b[0] !== 'f') || b[0] === '/' ? '\\cdot ' : ' '}${right}`; }
    case '/': return `\\frac{${toTex(a)}}{${toTex(b)}}`;
    case '^': if (a[0] === 'f' && TEX[a[1]]) return `${TEX[a[1]]}^{${toTex(b)}}${given(a[2])}`; return `${put(a, 4)}^{${toTex(b)}}`;
    case 'deg': return `${put(a, 4)}^{\\circ}`;
    case 'root': return `\\sqrt[${toTex(b)}]{${toTex(a)}}`;
    case 'log': return `\\log_{${toTex(a)}}${given(b)}`;
    case 'f': return {sqrt: `\\sqrt{${toTex(b)}}`, cbrt: `\\sqrt[3]{${toTex(b)}}`, abs: `\\left|${toTex(b)}\\right|`, floor: `\\left\\lfloor ${toTex(b)}\\right\\rfloor`, exp: `e^{${toTex(b)}}`, factorial: `${b[0] === 'n' || b[0] === 'v' ? toTex(b) : `\\left(${toTex(b)}\\right)`}!`}[a] ?? `${TEX[a]}${given(b)}`;
  }
  return '';
}
// The same tree as it could be typed, with every bracket written.
export function toText([k, a, b]) {
  switch (k) {
    case 'n': return a;
    case 'v': return a;
    case 'c': return a;
    case 'neg': return `(-${toText(a)})`;
    case 'deg': return `(${toText(a)}*pi/180)`;
    case 'root': return `root(${toText(b)};${toText(a)})`;
    case 'log': return `log(${toText(a)};${toText(b)})`;
    case 'f': return a === 'factorial' ? `(${toText(b)})!` : a === 'lg' ? `(lg(${toText(b)}))` : `(${a}(${toText(b)}))`;
    case '^': return `((${toText(a)})^(${toText(b)}))`;
    default: return `(${toText(a)}${k}${toText(b)})`;
  }
}
// A tree with a number in place of a letter.
export const withNumber = (tree, letter, value) => tree[0] === 'v' && tree[1] === letter ? (value < 0 ? ['neg', ['n', plainNumber(-value)]] : ['n', plainNumber(value)]) : tree.map((k, i) => i && Array.isArray(k) ? withNumber(k, letter, value) : k);
const plainNumber = v => v.toFixed(12).replace(/\.?0+$/, '');
// [a, c, b] when the function is a ± c√b with one square root on the outside, or else null.
export function outerRoot(tree) {
  const [k, a, b] = tree, zero = ['n', '0'], one = ['n', '1'], half = v => (v[0] === 'n' && Number(v[1]) === 0.5) || (v[0] === '/' && v[1][0] === 'n' && v[2][0] === 'n' && v[1][1] / v[2][1] === 0.5), is0 = v => v[0] === 'n' && Number(v[1]) === 0, is1 = v => v[0] === 'n' && Number(v[1]) === 1;
  const times = (u, v) => is0(u) || is0(v) ? zero : is1(u) ? v : is1(v) ? u : ['*', u, v];
  if (k === 'f' && a === 'sqrt') return [zero, one, b];
  if (k === '^' && half(b)) return [zero, one, a];
  if (k === 'root' && b[0] === 'n' && Number(b[1]) === 2) return [zero, one, a];
  const minus = v => v[0] === 'neg' ? v[1] : is0(v) ? zero : ['neg', v];
  if (k === 'neg') { const r = outerRoot(a); return r && [minus(r[0]), minus(r[1]), r[2]]; }
  if (!['+', '-', '*', '/'].includes(k)) return null;
  const left = outerRoot(a), right = outerRoot(b); if (!left === !right) return null;
  if (k === '/') return left && [is0(left[0]) ? zero : ['/', left[0], b], ['/', left[1], b], left[2]];
  if (k === '*') { const [r, other] = left ? [left, b] : [right, a]; return [times(r[0], other), times(r[1], other), r[2]]; }
  if (left) return [is0(left[0]) ? (k === '-' ? ['neg', b] : b) : [k, left[0], b], left[1], left[2]];
  return [is0(right[0]) ? a : [k, a, right[0]], k === '-' ? minus(right[1]) : right[1], right[2]];
}
// For z = a + c√b: the equation (z − a)² − c²b = 0, which also holds the other half, the texts of a and c,
// and from: the number a, when it is one. null when the function has no such root. It has no torn edge where the root becomes zero.
export function rootSurface(tree) {
  const r = outerRoot(tree); if (!r) return null; const [a, c, b] = r, z = ['v', 'z'], two = ['n', '2'];
  const WAYS = {'+': (p, q) => p + q, '-': (p, q) => p - q, '*': (p, q) => p * q, '/': (p, q) => p / q, '^': (p, q) => p ** q, neg: p => -p}, number = ([k, ...rest]) => { if (k === 'n') return Number(rest[0]); if (k === 'c') return {pi: Math.PI, e: Math.E}[rest[0]] ?? null; if (k === 'f' && rest[0] === 'sqrt') { const v = number(rest[1]); return v >= 0 && v !== null ? Math.sqrt(v) : null; } if (!WAYS[k]) return null; const all = rest.map(number); return all.includes(null) || !Number.isFinite(WAYS[k](...all)) ? null : WAYS[k](...all); };
  const equation = toText(['-', ['^', number(a) === 0 ? z : ['-', z, a], two], number(c) === 1 ? b : ['*', ['^', c, two], b]]), root = ['*', c, ['f', 'sqrt', b]];
  return {equation, from: number(a), a: toText(a), c: toText(c), low: toText(['-', a, root]), high: toText(['+', a, root])};
}
// sin x and sin 2x need no brackets.
const simple = t => ['n', 'v', 'c'].includes(t[0]) || (t[0] === '*' && simple(t[1]) && simple(t[2])) || (t[0] === '^' && ['n', 'v', 'c'].includes(t[1][0]) && t[2][0] === 'n') || (t[0] === 'f' && t[1] === 'sqrt') || t[0] === '/';
const given = v => simple(v) ? ` ${toTex(v)}` : `\\left(${toTex(v)}\\right)`;
// Georgian and Russian books write tg and ctg.
export const localTex = (tex, lang) => lang === 'ka' ? tex.replace(/\\tan(?![a-z])/g, '\\operatorname{tg}').replace(/\\cot(?![a-z])/g, '\\operatorname{ctg}').replace(/\\arctan(?![a-z])/g, '\\operatorname{arctg}').replace(/\\operatorname\{arccot\}/g, '\\operatorname{arcctg}').replace(/\\tanh(?![a-z])/g, '\\operatorname{th}').replace(/\\coth(?![a-z])/g, '\\operatorname{cth}').replace(/\\sinh(?![a-z])/g, '\\operatorname{sh}').replace(/\\cosh(?![a-z])/g, '\\operatorname{ch}') : tex;
export const localText = (text, lang) => lang === 'ka' ? text.replace(/\b(a(?:rc)?)?tan(?![a-z])/g, (_, a) => a ? 'arctg' : 'tg').replace(/\b(a(?:rc)?)?cot(?![a-z])/g, (_, a) => a ? 'arcctg' : 'ctg') : text;
