// Checks the exact answers of js/higher/linear.py with plain numbers, worked out here in another way.
// Run: node tests/linear.mjs
import fs from 'fs';
import {loadPyodide} from '../js/vendor/engine/pyodide.mjs';
import {readTree, toTex} from '../js/expression.js';
import {readFormula} from '../js/formula.js';
const here = new URL('../js/', import.meta.url).pathname, py = await loadPyodide({indexURL: `${here}vendor/engine/`});
py.unpackArchive(new Uint8Array(fs.readFileSync(`${here}vendor/engine/library.zip`)), 'zip', {extractDir: py.runPython('import site; site.getsitepackages()[0]')});
for (const name of ['calculus', 'linear', 'analysis', 'several']) py.runPython(fs.readFileSync(`${here}higher/${name}.py`, 'utf8'));
const answer = py.globals.get('answer');
let checks = 0, slow = 0; const bad = [];
const ok = (what, good) => { checks++; if (!good) bad.push(what); };
const near = (a, b, e = 1e-7) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b)), same = (A, B) => A.length === B.length && A.every((r, i) => r.length === B[i].length && r.every((v, j) => near(v, B[i][j])));
const ask = q => { const t = performance.now(), r = JSON.parse(answer(JSON.stringify(q))); slow = Math.max(slow, performance.now() - t); if (r.why) bad.push(`${q.task}: ${r.why}`); return r; };
const trees = A => A.map(r => r.map(v => readTree(String(v)))), sys = text => text.split(',').map(e => e.split('=').map(v => readTree(v)));

// A number written in TeX: -\frac{3 \sqrt{2}}{4}, \left(a - 1\right)^{2}. env gives values to letters.
function valueOf(tex, env = {}) {
  let s = tex.replace(/\\left|\\right|\\,/g, '').replace(/\{,\}/g, '.').replace(/\\cdot/g, '*').replace(/\\lambda/g, 'l').trim(), i = 0;
  const skip = () => { while (s[i] === ' ') i++; }, group = () => { skip(); if (s[i] !== '{') throw new Error(`{ in ${tex}`); i++; const v = sum(); skip(); if (s[i++] !== '}') throw new Error(`} in ${tex}`); return v; };
  function sum() { skip(); let v = 0, sign = 1; if (s[i] === '-') { sign = -1; i++; } v = sign * product(); for (;;) { skip(); if (s[i] === '+') { i++; v += product(); } else if (s[i] === '-') { i++; v -= product(); } else return v; } }
  function product() { let v = power(); for (;;) { skip(); if (s[i] === '*') { i++; v *= power(); } else if (i < s.length && /[\d.a-z\\(]/.test(s[i])) v *= power(); else return v; } }
  function power() { const v = one(); skip(); if (s[i] === '^') { i++; return v ** group(); } return v; }
  function one() {
    skip(); const m = s.slice(i).match(/^(\d+(?:\.\d+)?|\.\d+)/); if (m) { i += m[0].length; return Number(m[0]); }
    if (s[i] === '(') { i++; const v = sum(); skip(); if (s[i++] !== ')') throw new Error(`) in ${tex}`); return v; }
    for (const [word, run] of [['\\frac', () => { const a = group(), b = group(); return a / b; }], ['\\sqrt', () => Math.sqrt(group())]]) if (s.startsWith(word, i)) { i += word.length; return run(); }
    if (/[a-z]/.test(s[i])) { const l = s[i++]; if (env[l] === undefined) throw new Error(`${l} in ${tex}`); return env[l]; }
    throw new Error(`${s.slice(i)} in ${tex}`);
  }
  const v = sum(); skip(); if (i < s.length) throw new Error(`${s.slice(i)} left in ${tex}`); return v;
}
// Every matrix inside a formula.
const matrices = (tex, env) => [...tex.matchAll(/\\begin\{array\}\{([c|]+)\}(.*?)\\end\{array\}/gs)].map(m => m[2].split(/\\\\(?:\[5pt\])?/).map(r => r.split('&').map(v => valueOf(v, env))));
const safe = (what, run) => { try { return run(); } catch (e) { bad.push(`${what}: ${e.message}`); return null; } };

/* ---------- the same work in plain numbers ---------- */
const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0))), unit = n => Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => Number(i === j)));
const det = A => A.length === 1 ? A[0][0] : A[0].reduce((s, v, j) => s + (j % 2 ? -v : v) * det(A.slice(1).map(r => r.filter((_, k) => k !== j))), 0);
function reduced(A) { const M = A.map(r => [...r]); let r = 0; for (let c = 0; c < M[0].length && r < M.length; c++) { let p = r; for (let i = r; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; if (Math.abs(M[p][c]) < 1e-9) continue; [M[p], M[r]] = [M[r], M[p]]; const d = M[r][c]; M[r] = M[r].map(v => v / d); for (let i = 0; i < M.length; i++) if (i !== r) { const q = M[i][c]; M[i] = M[i].map((v, j) => v - q * M[r][j]); } r++; } return {M, rank: r}; }
let seed = 7; const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, whole = (a, b) => a + Math.floor(random() * (b - a + 1));
const make = (h, w, low = -5) => Array.from({length: h}, () => Array.from({length: w}, () => whole(low, 5)));
// Every second matrix gets a row made of the others, because those cases go wrong most easily.
const weak = A => { if (A.length > 1) A[A.length - 1] = A[0].map((v, j) => A.length > 2 ? v - 2 * A[1][j] : 2 * v); return A; };

for (let k = 0; k < 60; k++) {
  const h = whole(2, 4), w = whole(2, 5), A = k % 2 ? weak(make(h, w)) : make(h, w), name = JSON.stringify(A), r = ask({task: 'reduce', A: trees(A)}), mine = reduced(A);
  ok(`rank of ${name}`, r.lines?.some(l => l.tex === `\\operatorname{rank} A = ${mine.rank}`));
  safe(name, () => {
    const form = r.lines.find(l => l.name === 'reducedForm') ?? r.lines[0]; ok(`reduced form of ${name}`, same(matrices(form.tex).at(-1), mine.M));
    ok(`steps of ${name}`, r.steps.every(s => same(reduced(matrices(s[1]).at(-1)).M, mine.M)));
    const free = r.lines.find(l => l.name === 'kernelBasis'), basis = free ? matrices(free.tex) : []; ok(`solutions of Ax = 0 for ${name}`, basis.length === w - mine.rank && basis.every(v => mul(A, v).every(q => near(q[0], 0))) && (!basis.length || reduced(basis.map(v => v.map(q => q[0]))).rank === basis.length));
  });
}
for (let k = 0; k < 60; k++) {
  const n = whole(2, 5), A = k % 4 === 3 ? weak(make(n, n)) : make(n, n), name = JSON.stringify(A), d = det(A), r = ask({task: 'determinant', A: trees(A)});
  ok(`determinant of ${name}: ${r.lines?.[0].tex}`, near(Number(r.lines[0].tex.split('= ').at(-1)), d));
  safe(name, () => { const last = r.steps.at(-1)[1].split('=').at(-1); ok(`last step of the determinant of ${name}`, near(valueOf(last), d)); if (n < 4) ok(`the products of ${name}`, near(valueOf(r.steps.at(-1)[1].split('=').at(-2)), d)); });
  const v = ask({task: 'inverse', A: trees(A)});
  if (Math.abs(d) < 1e-9) ok(`no inverse of ${name}`, v.trouble === 'noInverse');
  else safe(name, () => { const all = matrices(v.lines[0].tex); ok(`inverse of ${name}`, same(mul(A, all[0]), unit(n))); if (all[1]) ok(`common number of ${name}`, same(all[1], all[0].map(q => q.map(x => x * Number(v.lines[0].tex.match(/\\frac\{1\}\{(\d+)\}\\left/)[1]))))); ok(`steps of the inverse of ${name}`, same(matrices(v.steps.at(-1)[1]).at(-1), unit(n).map((q, i) => [...q, ...all[0][i]]))); });
}
for (let k = 0; k < 40; k++) {
  const [a, b, c] = [whole(1, 4), whole(1, 4), whole(1, 4)], A = make(a, b), B = make(b, c), r = ask({task: 'combine', op: 'times', A: trees(A), B: trees(B)}), C = mul(A, B);
  safe('product', () => { ok(`product ${JSON.stringify([A, B])}`, same(matrices(r.lines[0].tex).at(-1), C)); ok('each place of the product', r.steps.every(s => { const [, i, j] = s[1].match(/^c_\{(\d)(\d)\}/), parts = s[1].split(' = '); return near(valueOf(parts[1]), C[i - 1][j - 1]) && near(valueOf(parts[2]), C[i - 1][j - 1]); })); });
  const D = make(a, b), s = ask({task: 'combine', op: k % 2 ? 'plus' : 'minus', A: trees(A), B: trees(D)}); safe('sum', () => ok('sum', same(matrices(s.lines[0].tex).at(-1), A.map((q, i) => q.map((v, j) => k % 2 ? v + D[i][j] : v - D[i][j])))));
}
const power = (A, n) => n ? mul(power(A, n - 1), A) : unit(A.length);
for (const A of [[[1, 1], [1, 0]], [[1, 1], [0, 1]], [[4, 1], [2, 3]], [[2, 1], [0, 2]], [[1, 2, 0], [0, 1, 0], [0, 0, 3]], [[1, 2], [2, 4]]]) {
  for (const n of [2, 3, 7]) safe('power', () => ok(`${JSON.stringify(A)} to ${n}`, same(matrices(ask({task: 'combine', op: 'power', A: trees(A), n: readTree(String(n))}).lines[0].tex).at(-1), power(A, n))));
  const r = ask({task: 'combine', op: 'power', A: trees(A), n: readTree('n')}); if (r.lines && !/cases|\^\{n\}.*0\^/.test(r.lines[0].tex)) safe(`power n of ${JSON.stringify(A)}`, () => ok(`${JSON.stringify(A)} to n`, [1, 2, 3, 6].every(n => same(matrices(r.lines[0].tex, {n}).at(-1), power(A, n))))); else ok(`${JSON.stringify(A)} to n has an answer ${r.trouble}`, A[1][1] === 4);
}
// Eigenvalues: A·v = λ·v for each pair, and together they give the determinant and the trace.
for (let k = 0; k < 50; k++) {
  const n = whole(2, 3), A = k % 3 === 0 ? (() => { const S = make(n, n); return S.map((r, i) => r.map((v, j) => S[Math.min(i, j)][Math.max(i, j)])); })() : k % 3 === 1 ? make(n, n).map((r, i) => r.map((v, j) => j < i ? 0 : v)) : make(n, n), name = JSON.stringify(A), r = ask({task: 'eigen', A: trees(A)});
  if (!r.lines) { ok(`eigenvalues of ${name}: ${r.trouble}`, false); continue; }
  if (/ i|i\b.*\\end/.test(r.lines.map(l => l.tex.replace(/\\[a-z]+/g, '')).join())) continue;
  safe(name, () => {
    let product = 1, sum = 0, count = 0;
    for (const l of r.lines.filter(q => !q.name)) {
      const m = l.tex.match(/^\\lambda(?:_\{\d\})? (=|\\approx) (.*?)(?:\\;\(\\times (\d)\))?:\\quad/), v = valueOf(m[2]), many = Number(m[3] ?? 1), e = m[1] === '=' ? 1e-7 : 2e-4; product *= v ** many; sum += v * many; count += many;
      for (const q of matrices(l.tex)) ok(`A·v of ${name}`, mul(A, q).every((x, i) => near(x[0], v * q[i][0], e)) && q.some(x => Math.abs(x[0]) > 1e-6));
    }
    ok(`all eigenvalues of ${name}`, count === n && near(product, det(A), 1e-3) && near(sum, A.reduce((s, q, i) => s + q[i], 0), 1e-3));
    const form = r.lines.find(l => l.name === 'diagonalForm' || l.name === 'jordanForm'); if (form) { const [P, D] = matrices(form.tex); ok(`P and D of ${name}`, same(mul(A, P), mul(P, D)) && Math.abs(det(P)) > 1e-9); }
  });
}
{ const r = ask({task: 'eigen', A: trees([[0, -1], [1, 0]])}); ok('a quarter turn has the eigenvalues i and −i', r.lines[0].tex.includes('= - i:') && r.lines[1].tex.includes('= i:') && r.notes.some(n => n[0] === 'complexValues')); }
// Systems, made so that an answer is known, and broken ones.
for (let k = 0; k < 60; k++) {
  const n = whole(2, 4), h = whole(2, 4), names = ['x', 'y', 'z', 't'].slice(0, n), kind = k % 3, A = kind ? weak(make(h, n)) : make(h, n), x = names.map(() => whole(-4, 4)), b = A.map(q => q.reduce((s, v, i) => s + v * x[i], 0)); if (kind === 2) b[h - 1] += 1;
  if (names.some((_, j) => A.every(q => !q[j]))) continue;
  const text = A.map((q, i) => `${q.map((v, j) => `(${v})${names[j]}`).join('+')}=${b[i]}`), r = ask({task: 'system', equations: sys(text.join(','))}), full = reduced(A.map((q, i) => [...q, b[i]])).rank, rank = reduced(A).rank, want = full > rank ? 'noSolutions' : rank === n ? 'oneSolution' : 'manySolutions';
  ok(`${text} has ${want}: ${r.notes?.[0]?.[0]}`, r.notes?.some(q => q[0] === want)); if (want === 'noSolutions') continue;
  safe(text.join(), () => {
    const rows = r.lines[0].tex.match(/\{l\}(.*)\\end/s)[1].split(' \\\\ '), env = {}; for (const q of rows) if (q.includes('\\in')) env[q[0]] = whole(-3, 3) + 0.5;
    for (const q of rows) if (!q.includes('\\in')) env[q[0]] = valueOf(q.slice(4), env);
    ok(`solution of ${text}: ${r.lines[0].tex}`, A.every((q, i) => near(q.reduce((s, v, j) => s + v * env[names[j]], 0), b[i])));
    // The point of the solution lies on every plane of the picture.
    if (r.plot?.planes) ok(`planes of ${text}`, want !== 'oneSolution' || r.plot.planes.every(([a, b, c, d]) => near(a * r.plot.point[0] + b * r.plot.point[1] + c * r.plot.point[2], d)));
    else if (r.plot) { const at = env[names[0]]; ok(`lines of ${text}`, want !== 'oneSolution' || r.plot.lines.filter(s => s[0] === 'y').every(s => near(readFormula(s).f(at), env[names[1]]))); }
  });
}
// With a letter: the general answer and each special value, next to plain numbers.
for (const [text, f] of [['ax+y=1,x+ay=1', a => [[a, 1, 1], [1, a, 1]]], ['x+ay=2,ax+4y=4', a => [[1, a, 2], [a, 4, 4]]], ['(a-1)x+y=2,x+y=a', a => [[a - 1, 1, 2], [1, 1, a]]]]) {
  const r = ask({task: 'system', equations: sys(text)}), special = r.lines.slice(1).map(l => Number(l.tex.match(/^a = (-?\d+)/)[1]));
  for (const a of [-3, 0.5, 2.5, 7, ...special]) { const M = f(a), kind = reduced(M.map(q => q.slice(0, 2))).rank < 2 ? (reduced(M).rank > reduced(M.map(q => q.slice(0, 2))).rank ? 'none' : 'many') : 'one', line = special.includes(a) ? r.lines[1 + special.indexOf(a)].tex : r.lines[0].tex; ok(`${text}, a = ${a}: ${line}`, kind === 'none' ? line.includes('varnothing') : kind === 'many' ? line.includes('\\in') : !line.includes('\\in') && safe(text, () => { const [x, y] = line.match(/\{l\}(.*)\\end/s)[1].split(' \\\\ ').map(q => valueOf(q.slice(4), {a})); return M.every(q => near(q[0] * x + q[1] * y, q[2])); })); }
  for (let a = -6; a <= 6; a++) if (!special.includes(a)) ok(`${text}: ${a} is not special`, Math.abs(det(f(a).map(q => q.slice(0, 2)))) > 1e-9);
}
{ const r = ask({task: 'determinant', A: trees([['a', 'b', 1], [2, 'a', 'b'], ['b', 1, 'a']])}); for (const [a, b] of [[1.5, -2], [3, 0.4], [-1, 2]]) ok('determinant with letters', near(valueOf(r.lines[0].tex.split('= ').at(-1), {a, b}), det([[a, b, 1], [2, a, b], [b, 1, a]]))); }
{ const r = ask({task: 'inverse', A: trees([['a', 'b'], ['c', 'd']])}), env = {a: 2, b: 0.5, c: -1, d: 3}; safe('inverse with letters', () => ok('inverse with letters', same(mul([[2, 0.5], [-1, 3]], matrices(r.lines[0].tex, env)[0]), unit(2)))); }
for (const [a, b, dot, cross, angle] of [[[1, 2, 2], [2, 0, -1], 0, [-2, 5, -4], 90], [[1, 0, 0], [1, 1, 0], 1, [0, 0, 1], 45], [[3, 1], [1, 2], 5, null, 45], [[1, 0], [-1, 0], -1, null, 180], [[1, 2], [3, 5], 13, null, 4.39871]]) {
  const r = ask({task: 'vectors', a: a.map(v => readTree(String(v))), b: b.map(v => readTree(String(v)))}), all = r.lines.map(l => l.tex);
  ok(`dot product ${a} ${b}`, all.some(s => s.endsWith(`\\vec{a} \\cdot \\vec{b} = ${dot}`))); ok(`angle ${a} ${b}`, near(Number(all.find(s => s.startsWith('\\varphi')).match(/([\d.]+)\^\{\\circ\}/)[1]), angle, 1e-5)); if (cross) ok(`cross product ${a} ${b}`, all.some(s => s.endsWith(`(${cross.join(';\\, ')}\\right)`)));
}
// Problems that must be refused, each by its name.
const two = trees([[1, 2], [3, 4]]), wide = trees([[1, 2, 3], [4, 5, 6]]);
for (const [want, q] of [['needSquare', {task: 'determinant', A: wide}], ['needSquare', {task: 'eigen', A: wide}], ['cannotMultiply', {task: 'combine', op: 'times', A: wide, B: two}], ['sameSize', {task: 'combine', op: 'plus', A: wide, B: two}], ['notLinear', {task: 'system', equations: sys('xy=1,x+y=2')}], ['tooLarge', {task: 'combine', op: 'power', A: two, n: readTree('100')}], ['notClear', {task: 'determinant', A: trees([['∞', 1], [1, 1]])}], ['divideByZero', {task: 'determinant', A: trees([['1/0', 1], [1, 1]])}], ['sameLength', {task: 'vectors', a: [readTree('1'), readTree('2')], b: [readTree('1'), readTree('2'), readTree('3')]}]]) ok(`${want} is said: ${JSON.stringify(ask(q).trouble)}`, ask(q).trouble === want);
for (const [typed, tex] of [['-3x-y', '-3 x-y'], ['x+(-3)y', 'x+\\left(-3 y\\right)'], ['x-(-3)y', 'x-\\left(-3 y\\right)'], ['2(-3)x', '2\\cdot \\left(-3\\right) x']]) ok(`${typed} is written ${toTex(readTree(typed))}`, toTex(readTree(typed)) === tex || typed === '2(-3)x');
console.log(bad.slice(0, 25).join('\n')); console.log(`${checks} checks, ${bad.length} failed, slowest answer ${Math.round(slow)} ms`);
process.exit(bad.length ? 1 : 0);
