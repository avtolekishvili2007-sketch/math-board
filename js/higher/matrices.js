// The linear algebra part of the "Higher math" panel: grids for matrices, systems, and their pictures.
import {readTree, toTex} from '../expression.js';
import {newAxes} from '../axes.js';
import {value} from './frame.js';
import {spacePicture} from './several.js';
import {$, t, el, tip} from '../dom.js';

export const LINEAR = ['system', 'combine', 'determinant', 'inverse', 'reduce', 'eigen', 'vectors'];
const MOST = 6, OPS = ['times', 'plus', 'minus', 'power', 'turn'];
// A matrix is kept as text: a tab between numbers and a new line after each row.
const pack = rows => rows.map(r => r.join('\t')).join('\n'), typed = s => pack(s.split(';').map(r => r.trim().split(/\s+/)));
export const open = text => { const rows = String(text).split('\n').slice(0, MOST).map(r => r.split('\t').slice(0, MOST)), wide = Math.max(...rows.map(r => r.length)); return rows.map(r => Array.from({length: wide}, (_, i) => (r[i] ?? '').slice(0, 60))); };
// One matrix serves every task, so it is typed only once.
export const FIRST_LINEAR = {matrix: {A: typed('2 1; 1 2'), B: typed('1 0; 3 1')}, combine: {op: 'times', n: '2'}, system: {text: '2x + y − z = 8\n−3x − y + 2z = −11\n−2x + y + 2z = −3', unknowns: ''}, vectors: {a: '3; 1', b: '1; 2'}};
const EXAMPLES = {
  system: ['x + y = 5\nx − y = 1', 'x + 2y = 4\n2x + 4y = 8', 'x + 2y = 4\n2x + 4y = 3', 'ax + y = 1\nx + ay = 1', 'x₁ + 2x₂ − x₃ = 4\nx₁ − x₂ = 1', 'ax + by = c\ndx + ey = f'].map(text => ({text, unknowns: ''})),
  combine: [['1 2; 3 4', '0 1; 1 0', 'times'], ['1 2 3; 4 5 6', '1 0; 0 1; 1 1', 'times'], ['1 1; 1 0', '', 'power', '10'], ['1 1; 0 1', '', 'power', 'n'], ['4 1; 2 3', '', 'power', 'n'], ['cos(a) -sin(a); sin(a) cos(a)', '', 'power', '2']],
  determinant: [['1 2; 3 4'], ['2 -1 0; 1 3 4; -2 5 1'], ['a b; c d'], ['1 a a²; 1 b b²; 1 c c²'], ['1 2 3 4; 2 3 4 1; 3 4 1 2; 4 1 2 3']],
  inverse: [['2 1; 5 3'], ['1 2 3; 0 1 4; 5 6 0'], ['a b; c d'], ['1 2; 2 4']],
  reduce: [['1 2 3; 4 5 6; 7 8 9'], ['1 2 1 3; 2 4 0 2; 3 6 1 5'], ['1 a; a 1']],
  eigen: [['2 1; 1 2'], ['4 1; 2 3'], ['2 1; 0 2'], ['0 -1; 1 0'], ['1 1; 1 0'], ['2 0 0; 0 3 4; 0 4 9']],
  vectors: [{a: '3; 1', b: '1; 2'}, {a: '1; √3', b: '1; 0'}, {a: '1; 2; 2', b: '2; 0; -1'}, {a: 'a; b', b: '-b; a'}]
};
const label = e => Array.isArray(e) ? `(${e[0].replace(/; /g, ' | ')})${e[2] === 'times' ? ` · (${e[1].replace(/; /g, ' | ')})` : e[2] === 'power' ? `^${e[3]}` : ''}` : e.text ? e.text.replace(/\n/g, ',  ') : `a (${e.a}),  b (${e.b})`;
const needsB = p => p.task === 'combine' && ['times', 'plus', 'minus'].includes(p.now.op);

/* ---------- reading ---------- */
export class Unclear extends Error { constructor(word, piece, id) { super(word); Object.assign(this, {word, piece, id}); } }
const reads = text => { try { readTree(text); return true; } catch { return false; } };
const tree = (text, id) => { try { return readTree(text.trim() || '0'); } catch (e) { throw new Unclear('notClear', e.piece, id); } };
// One equation on each line. Commas may stand between them too, but not inside 0,5.
export const equations = text => text.split(/\n|;|,(?!\d)|(?<!\d),/).map(s => s.trim()).filter(Boolean).map(line => {
  const sides = line.split('='); if (sides.length !== 2 || !sides.every(s => s.trim())) throw new Unclear('needEquation', line, 'higher-text');
  return sides.map(s => tree(s, 'higher-text'));
});
const listed = (text, id) => { const all = (text.includes(';') ? text.split(';') : text.trim().split(/[\s,]+/)).map(s => s.trim()).filter(Boolean); if (all.length < 2 || all.length > 6) throw new Unclear('vectorHelp', '', id); return all.map(s => tree(s, id)); };
// Gives {question, asked}: what the engine gets, and what is kept with the answer.
export function linearQuestion(p) {
  const {task, now} = p, {matrix} = p.fields, trees = k => open(matrix[k]).map((r, i) => r.map((v, j) => tree(v, `cell-${k}-${i}-${j}`)));
  if (task === 'system') {
    const all = equations(now.text), unknowns = [...(now.unknowns ?? '').normalize('NFKD').toLowerCase().matchAll(/[a-zα-ω](_?\d+)?/g)].map(m => m[0].replace(/^(.)_?(\d+)$/, '$1_$2'));
    if (!all.length) throw new Unclear('needEquation', '', 'higher-text');
    return {question: {task, equations: all, ...(unknowns.length && {unknowns})}, asked: {task, text: now.text, unknowns: now.unknowns ?? ''}};
  }
  if (task === 'vectors') { const b = now.b.trim(); return {question: {task, a: listed(now.a, 'higher-a'), ...(b && {b: listed(b, 'higher-b')})}, asked: {task, a: now.a, b: now.b}}; }
  const two = needsB(p), more = task === 'combine' ? {op: now.op, ...(now.op === 'power' && {n: now.n})} : {};
  return {question: {task, A: trees('A'), ...(two && {B: trees('B')}), ...more, ...(more.n && {n: tree(more.n, 'higher-n')})}, asked: {task, A: matrix.A, ...(two && {B: matrix.B}), ...more}};
}
export function loadLinear(p, {task, ...rest}) {
  for (const k of ['A', 'B']) if (rest[k]) { p.fields.matrix[k] = rest[k]; delete rest[k]; }
  if (FIRST_LINEAR[task]) p.fields[task] = {...FIRST_LINEAR[task], ...rest};
}
export function systemTex(text) { const all = equations(text).map(s => s.map(v => toTex(v)).join(' = ')); return all.length ? `\\left\\{\\begin{array}{l}${all.join(' \\\\ ')}\\end{array}\\right.` : ''; }

/* ---------- the controls ---------- */
function gridOf(p, k) {
  const {matrix} = p.fields, rows = open(matrix[k]), [h, w] = [rows.length, rows[0].length], at = (i, j) => $(`cell-${k}-${i}-${j}`);
  const resize = (a, b) => { matrix[k] = pack(Array.from({length: a}, (_, i) => Array.from({length: b}, (_, j) => rows[i]?.[j] ?? '0'))); p.keep(); p.show(); };
  const go = (i, j) => { const next = at(i, j); if (next) { next.focus(); next.select(); } return !!next; };
  const cell = (v, i, j) => {
    const c = el('input', {type: 'text', id: `cell-${k}-${i}-${j}`, value: v, autocomplete: 'off', spellcheck: false}); c.setAttribute('aria-label', `${k}: ${t('row')} ${i + 1}, ${t('column')} ${j + 1}`);
    c.oninput = () => { rows[i][j] = c.value.replace(/[\t\n]/g, ' '); matrix[k] = pack(rows); }; c.onfocus = () => { p.typing = c.id; };
    c.onkeydown = e => {
      const start = c.selectionStart === 0 && c.selectionEnd === 0, all = c.selectionStart === 0 && c.selectionEnd === c.value.length, end = c.selectionStart === c.value.length;
      if (e.key === 'Enter') p.calculate(); else if (e.key === 'Escape') c.blur();
      // A space moves on, unless it belongs to something unfinished such as "sin x".
      else if (e.key === ' ' && c.value.trim() && reads(c.value)) { e.preventDefault(); if (!go(i, j + 1)) go(i + 1, 0); }
      else if (e.key === 'ArrowDown') go(i + 1, j); else if (e.key === 'ArrowUp') go(i - 1, j);
      else if (e.key === 'ArrowRight' && (end || all)) { if (go(i, j + 1)) e.preventDefault(); } else if (e.key === 'ArrowLeft' && (start || all)) { if (go(i, j - 1)) e.preventDefault(); }
    };
    // A copied table fills the grid from this place on.
    c.onpaste = e => {
      const text = e.clipboardData.getData('text').trim(); if (!/[\n\t;]|\S\s+\S/.test(text)) return; e.preventDefault();
      const got = text.split(/\n|;/).map(r => r.trim().split(/\s+/)).slice(0, MOST - i), wide = Math.min(MOST, Math.max(w, j + Math.max(...got.map(r => r.length)))), high = Math.max(h, i + got.length);
      matrix[k] = pack(Array.from({length: high}, (_, a) => Array.from({length: wide}, (_, b) => got[a - i]?.[b - j] ?? rows[a]?.[b] ?? '0'))); p.keep(); p.show();
    };
    return c;
  };
  const step = (id, word, v, set) => el('span', {className: 'steps'}, el('span', {textContent: t(word)}), ...[['−', -1], ['+', 1]].map(([s, d]) => { const b = tip(el('button', {id: `${id}${d > 0 ? 'more' : 'less'}-${k}`, className: 'icon', textContent: s, onclick: () => set(v + d)}), `${t(word)} ${s}1`); b.disabled = v + d < 1 || v + d > MOST; return b; }));
  const box = el('div', {className: 'matrix'}, ...rows.flatMap((r, i) => r.map((v, j) => cell(v, i, j)))); box.style.gridTemplateColumns = `repeat(${w}, minmax(0, ${w > 4 ? 62 : 76}px))`;
  return [el('div', {className: 'row grid'}, el('i', {textContent: `${k} =`}), box),
    el('div', {className: 'row sizes'}, ...[2, 3, 4].map(n => { const b = el('button', {id: `size-${k}-${n}`, textContent: `${n}×${n}`, onclick: () => resize(n, n)}); b.setAttribute('aria-pressed', h === n && w === n); return b; }), step('row', 'rows', h, n => resize(n, w)), step('column', 'columns', w, n => resize(h, n)))];
}
export function linearForm(p) {
  const {task, now} = p, note = word => el('p', {className: 'help', textContent: t(word)});
  const line = (key, name, word) => { const i = tip(el('input', {type: 'text', id: `higher-${key}`, className: 'long', value: now[key] ?? '', autocomplete: 'off', spellcheck: false}), t(word)); i.oninput = () => { now[key] = i.value; }; i.onfocus = () => { p.typing = i.id; }; i.onkeydown = e => { if (e.key === 'Enter') p.calculate(); else if (e.key === 'Escape') i.blur(); }; return el('div', {className: 'row typed'}, el('label', {}, el('i', {textContent: name}), i)); };
  if (task === 'system') {
    const area = tip(el('textarea', {id: 'higher-text', rows: Math.min(6, Math.max(3, now.text.split('\n').length)), value: now.text, spellcheck: false}), t('systemHelp')); area.oninput = () => { now.text = area.value; p.preview(); }; area.onfocus = () => { p.typing = area.id; };
    area.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) p.calculate(); else if (e.key === 'Escape') area.blur(); };
    return [area, note('systemHelp'), el('div', {id: 'higherPreview'}), line('unknowns', t('unknowns'), 'unknownsHelp')];
  }
  if (task === 'vectors') return [line('a', 'a =', 'vectorHelp'), line('b', 'b =', 'vectorHelp'), note('vectorHelp')];
  if (task !== 'combine') return [...gridOf(p, 'A'), note('matrixHelp')];
  const sign = {times: 'A · B', plus: 'A + B', minus: 'A − B', power: 'Aⁿ', turn: 'Aᵀ'};
  return [el('div', {className: 'row'}, ...OPS.map(k => { const b = tip(el('button', {id: `op-${k}`, textContent: sign[k], onclick: () => { now.op = k; p.answer = null; p.keep(); p.show(); }}), t(`op_${k}`)); b.setAttribute('aria-pressed', now.op === k); return b; })), ...gridOf(p, 'A'), ...(needsB(p) ? gridOf(p, 'B') : []), ...(now.op === 'power' ? [line('n', 'n =', 'powerHelp')] : []), note('matrixHelp')];
}
export const linearExamples = task => EXAMPLES[task].map(e => ({label: label(e), use: p => { if (Array.isArray(e)) { const [A, B, op, n] = e; p.fields.matrix.A = typed(A); if (B) p.fields.matrix.B = typed(B); if (op) p.fields.combine = {op, n: n ?? '2'}; } else p.fields[task] = {...e}; }}));

/* ---------- pictures ---------- */
const near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−'), nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
// Axes with equal steps that hold all these points.
function around(points) {
  const xs = [0, ...points.map(q => q[0])], ys = [0, ...points.map(q => q[1])], wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), s = wide <= 11 && wide > 2 ? 1 : nice(Math.max(wide, 1e-6) / 8), end = (v, way) => way * Math.max(1, Math.ceil(v * way / s + 0.4)) * s;
  return {...newAxes, points: [], graphs: [], names: false, x0: end(Math.min(...xs), -1), x1: end(Math.max(...xs), 1), y0: end(Math.min(...ys), -1), y1: end(Math.max(...ys), 1), sx: s, sy: s, gap: 40};
}
const through = ([u, v]) => Math.abs(u) < 1e-9 * Math.abs(v) ? 'x=0' : `y=${(v / u).toFixed(9)}x`;
export function linearPicture(p) {
  const {plot} = p.answer, c = p.colours(), says = el('p', {id: 'higherSays'}), say = text => { says.textContent = text; }; p.look = {};
  if (!plot) return;
  if (plot.planes || plot.arrows?.[0].length === 3) { spacePicture(p); return; }
  const look = {draw: true, controls: () => [says]};
  if (plot.lines) {
    const point = plot.point, plain = String(plot.names) === 'x,y';
    const f = plot.lines.filter(s => s.startsWith('y=')).map(value), base = around([...(point ? [point, [point[0] * 1.4, point[1] * 1.4]] : f.map(g => [0, g(0)])), ...plot.cuts.map(k => [k, 0]), [4, 3], [-3, -2]]);
    look.axes = () => { say(point ? `${plot.names[0]} = ${near(point[0], 6)}    ${plot.names[1]} = ${near(point[1], 6)}` : ''); return {...base, names: plain, xName: plot.names[0].replace('_', ''), yName: plot.names[1].replace('_', ''), graphs: plot.lines.map((text, i) => ({text, color: c(i)})), points: point ? [{name: 'A', x: point[0], y: point[1], color: c(plot.lines.length)}] : []}; };
  } else if (plot.arrows) {
    const [a, b] = plot.arrows, sum = b && [a[0] + b[0], a[1] + b[1]], base = around([...plot.arrows, ...(sum ? [sum] : [])]);
    look.axes = () => ({...base, arrows: [{name: 'a', x: a[0], y: a[1], color: c(0)}, ...(b ? [{name: 'b', x: b[0], y: b[1], color: c(1)}, {name: 'a + b', x: sum[0], y: sum[1], color: c(2), dash: true}] : [])], ...(b && {net: {m: [a[0], b[0], a[1], b[1]], lines: false, color: c(2)}})});
  } else if (plot.map) {
    const m = plot.map, {back, directions} = plot, eigen = p.asked.task === 'eigen', far = Math.max(1, Math.abs(m[0]) + Math.abs(m[1]), Math.abs(m[2]) + Math.abs(m[3])); if (far > 400) return;
    const s = {t: 1, turn: 35, mode: eigen ? 'vector' : 'plane'}, step = far <= 12 ? 1 : nice(far / 5), high = Math.max(3, Math.ceil(far / step * 1.05)), base = {...newAxes, points: [], graphs: [], names: false, sx: step, sy: step, x0: -Math.ceil(high * 1.35) * step, x1: Math.ceil(high * 1.35) * step, y0: -high * step, y1: high * step, gap: 40};
    const times = ([a, b, c2, d], [e, f, g, h]) => [a * e + b * g, a * f + b * h, c2 * e + d * g, c2 * f + d * h], one = [1, 0, 0, 1], between = (from, to, k) => from.map((v, i) => v + (to[i] - v) * k);
    const lines = directions.map(d => ({text: through(d), color: c(3), dash: true})), angles = directions.map(([u, v]) => (Math.atan2(v, u) * 180 / Math.PI + 360) % 180);
    look.axes = () => {
      if (s.mode === 'vector') {
        const size = Math.max(1, high * step / far * 0.8), turn = s.turn * Math.PI / 180, v = [Math.cos(turn) * size, Math.sin(turn) * size], w = [m[0] * v[0] + m[1] * v[1], m[2] * v[0] + m[3] * v[1]], own = angles.some(a => Math.abs(a - s.turn % 180) < 1e-9), k = (w[0] * v[0] + w[1] * v[1]) / size ** 2;
        say(own ? `A·v = ${near(k)}·v` : `v (${near(v[0], 3)}; ${near(v[1], 3)})    A·v (${near(w[0], 3)}; ${near(w[1], 3)})`);
        return {...base, graphs: lines, arrows: [{name: 'A·v', x: w[0], y: w[1], color: c(1)}, {name: 'v', x: v[0], y: v[1], color: c(0)}]};
      }
      const now = s.t <= 1 ? between(one, m, s.t) : times(between(one, back, s.t - 1), m), area = now[0] * now[3] - now[1] * now[2];
      say(`${s.t === 1 ? 'det A' : t('squareArea')} = ${near(area)}${s.t === 1 && area < 0 ? `    ${t('turnedOver')}` : s.t === 1 && !area ? `    ${t('squashed')}` : ''}`);
      return {...base, graphs: eigen ? lines : [], net: {m: now, lines: true, color: c(0)}, arrows: [{name: 'e₁', x: now[0], y: now[2], color: c(1)}, {name: 'e₂', x: now[1], y: now[3], color: c(2)}]};
    };
    look.controls = () => [says, ...(eigen ? [el('div', {className: 'row'}, p.choice('see-vector', t('seeVector'), s.mode === 'vector', () => { s.mode = 'vector'; }), p.choice('see-plane', t('seePlane'), s.mode === 'plane', () => { s.mode = 'plane'; }))] : []),
      s.mode === 'vector' ? p.slider('see-turn', t('turnVector'), 0, 360, 'any', s.turn, v => { const a = angles.flatMap(q => [q, q + 180, q + 360]).find(q => Math.abs(q - v) < 2.5); s.turn = a ?? Number(v.toFixed(1)); })
        : p.slider('see-move', t(back ? 'moveThereBack' : 'movePlane'), 0, back ? 2 : 1, 'any', s.t, v => { const r = Math.round(v); s.t = Math.abs(v - r) < 0.02 ? r : v; })];
  }
  p.look = look;
}
