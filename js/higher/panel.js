// The "Higher math" panel: type a problem, get the exact answer, look at it, and put it on the page.
import {ask, cancel, engineState, onEngine, startEngine, typeset} from './engine.js';
import {FormulaError, readTree, lettersOf, toTex, localTex, localText} from '../expression.js';
import {formulaPicture} from './formulas.js';
import {drawSpace, reachOf} from './space.js';
import {frame, isWave, value} from './frame.js';
import {drawAxes, axesOutline, strips, placeOn} from '../axes.js';
import {focusOf, wheelZoom, withRange, zoomButtons} from '../zoom.js';
import {FONT, realColour, inkFor, boxOf, textSize} from '../draw.js';
import {ANALYSIS, EXAMPLES_ANALYSIS, FIRST_ANALYSIS, analysisPicture} from './analysis.js';
import {SEVERAL, FIRST_SEVERAL, severalExamples, severalForm, severalPicture, severalQuestion, severalTex} from './several.js';
import {ODES, ODE_SIGNS, FIRST_ODES, odeExamples, odeForm, odePicture, odeQuestion, odeTex} from './equations.js';
import {LINEAR, FIRST_LINEAR, Unclear, linearExamples, linearForm, linearPicture, linearQuestion, loadLinear, systemTex} from './matrices.js';
import {readFormula} from '../formula.js';
import {newId} from '../lesson.js';
import {$, t, el, icon, tip, under} from '../dom.js';

const KEY = 'mathboard-higher-1', SUBJECTS = {calculus: ['limit', 'derivative', 'integral', 'taylor', 'volume'], analysis: ANALYSIS, linear: LINEAR, several: SEVERAL, equations: ODES}, TASKS = Object.values(SUBJECTS).flat();
const SUBJECT_ICONS = {
  calculus: 'M17 5c-.500-2.500-3.500-2.500-4 .500l-2 13c-.500 3-3.500 3-4 .500', analysis: 'M18 7V4H6l7 8-7 8h12v-3', linear: 'M7 4H4v16h3M17 4h3v16h-3M9 9v.010M15 9v.010M9 15v.010M15 15v.010',
  several: 'M4 6c1 18 15 18 16 0M4 6c0 4 16 4 16 0s-16-4-16 0', equations: 'M3 4v16h18M6 16c6 0 5-9 13-9M6 11c4 0 5-6 9-7'
};
const FIRST = {limit: {f: 'sin x/x', to: '0', side: 'both'}, derivative: {f: 'x² sin x', order: '1', at: ''}, integral: {f: 'x² e^x', from: '', to: ''}, taylor: {f: 'sin x', at: '0', order: '5'}, volume: {f: '√x', from: '0', to: '4', axis: 'x'}, ...FIRST_ANALYSIS};
const EXAMPLES = {
  ...EXAMPLES_ANALYSIS,
  limit: [{f: '(1+1/x)^x', to: '∞'}, {f: '(1-cos x)/x²', to: '0'}, {f: '(√(x+4)-2)/x', to: '0'}, {f: '1/x', to: '0'}, {f: 'sin(1/x)', to: '0'}, {f: 'ln x/x', to: '∞'}],
  derivative: [{f: 'x³-3x', at: '1'}, {f: 'ln(x²+1)/x'}, {f: 'x^x'}, {f: '√(9-x²)', at: '2'}, {f: 'e^(-x²)', order: '2'}, {f: 'x²y+y³'}],
  integral: [{f: 'x²', from: '0', to: '2'}, {f: 'sin x', from: '0', to: 'π'}, {f: 'ln x'}, {f: '1/(x²-1)'}, {f: 'e^x sin x'}, {f: 'e^(-x²)', from: '-∞', to: '∞'}, {f: '1/x', from: '-1', to: '1'}],
  taylor: [{f: 'e^x', at: '0', order: '4'}, {f: 'cos x', at: '0', order: '6'}, {f: 'ln x', at: '1', order: '4'}, {f: '√(1+x)', at: '0', order: '3'}],
  volume: [{f: '√(4-x²)', from: '-2', to: '2', axis: 'x'}, {f: 'x²', from: '0', to: '2', axis: 'y'}, {f: 'sin x+2', from: '0', to: '2π', axis: 'x'}, {f: '4-x²', from: '0', to: '2', axis: 'y'}]
};
// Subjects whose problems are more than one formula bring their own form.
const OWN = {
  linear: {key: 'text', tex: systemTex, question: linearQuestion, form: linearForm, examples: linearExamples, picture: linearPicture, load: loadLinear},
  several: {key: 'f', tex: severalTex, question: severalQuestion, form: severalForm, examples: severalExamples, picture: severalPicture, load: (p, {task, ...rest}) => { p.fields[task] = {...Object.fromEntries(Object.keys(FIRST_SEVERAL[task]).map(k => [k, ''])), ...rest}; }},
  equations: {key: 'f', tex: odeTex, question: odeQuestion, form: odeForm, examples: odeExamples, picture: odePicture, load: (p, {task, ...rest}) => { p.fields[task] = {...Object.fromEntries(Object.keys(FIRST_ODES[task]).map(k => [k, ''])), ...rest}; }}
};
const ALL_FIRST = {...FIRST, ...FIRST_LINEAR, ...FIRST_SEVERAL, ...FIRST_ODES};
const subjectOf = task => Object.keys(SUBJECTS).find(k => SUBJECTS[k].includes(task));
// What stands before = is only the name of the function.
const bareOf = (text, task) => text.replace(ANALYSIS.includes(task) ? /^[^=]*=/ : /^\s*(y|[a-z]\s*\(\s*[a-z]\s*\))\s*=/i, '').replace(task === 'integral' ? /[·*\s]*d[a-z]\s*$/ : /$^/, '');
const COUNTS = ['²', '^', '√(', '/', '!', '(-1)^n', 'π', 'e^('];
const SIGNS = ['²', '^', '√(', '/', '|', 'π', '∞', 'e^('];
const clamp = (v, low, high) => Math.max(low, Math.min(high, v)), near = (v, digits = 4) => String(Number(v.toPrecision(digits))).replace('-', '−');
// A straight line y = kx + b as it would be typed.
const straight = (k, x, y) => { const m = Number(k.toPrecision(6)), b = Number((y - k * x).toPrecision(6)); return `${m === 1 ? '' : m === -1 ? '-' : `${m.toFixed(12).replace(/\.?0+$/, '')}`}x${b ? `${b < 0 ? '-' : '+'}${Math.abs(b).toFixed(12).replace(/\.?0+$/, '')}` : ''}`; };

export class HigherPanel {
  // hooks: lang(), bg(), colour(), colours(), size(), changed(), page(), middle(), find(id), put(objects)
  constructor(hooks) {
    Object.assign(this, {hooks, task: 'derivative', fields: structuredClone(ALL_FIRST), recent: {}, answer: null, asked: null, busy: false, note: '', look: {}, view: {yaw: -28, pitch: 16}, zooms: {}, last: null, frameId: 0, run: 0});
    this.box = $('higherPanel');
    try { const old = JSON.parse(localStorage.getItem(KEY)); if (TASKS.includes(old?.task)) this.task = old.task; for (const [k, first] of Object.entries(ALL_FIRST)) for (const f of Object.keys({...first, x: ''})) if (typeof old?.fields?.[k]?.[f] === 'string') this.fields[k][f] = old.fields[k][f].slice(0, 2000); } catch { /* it starts with examples */ }
    // The list of subjects. The panel appears only after one is chosen.
    const menu = $('higherMenu'); this.anchor = $('higherBtn');
    document.addEventListener('click', e => { const b = e.target.closest?.('[popovertarget=higherMenu]'); if (b) this.anchor = b; }, true);
    menu.addEventListener('beforetoggle', e => { if (e.newState === 'open') { this.showMenu(); under(menu, this.anchor.isConnected ? this.anchor : $('higherBtn')); } else this.anchor = $('higherBtn'); });
    menu.addEventListener('keydown', e => {
      const all = [...menu.querySelectorAll('button')], i = all.indexOf(document.activeElement), to = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1}[e.key];
      if (to !== undefined) { e.preventDefault(); e.stopPropagation(); all.at(to % all.length).focus(); } else if (['Enter', ' ', 'Tab', 'Escape'].includes(e.key)) e.stopPropagation();
    });
    onEngine(() => { if (this.open) this.showState(); });
    // A tap beside the fields gives the keys back to the board.
    this.box.addEventListener('pointerdown', e => { if (!e.target.closest('input,textarea,select,button,summary,label')) document.activeElement?.blur?.(); });
    // Keys pressed here belong to the panel and not to the board.
    this.box.addEventListener('keydown', e => { if (e.target.matches('input,textarea,select')) e.stopPropagation(); });
    new ResizeObserver(() => { if (this.open) this.drawSoon(); }).observe(this.box);
  }
  get open() { return !this.box.hidden; }
  get now() { return this.fields[this.task] ??= {}; }
  get own() { return OWN[subjectOf(this.task)]; }
  toggle(open = !this.open) { this.box.hidden = !open; if (open) startEngine(); this.show(); this.hooks.changed(); }
  showMenu() {
    const now = subjectOf(this.task), row = (id, picture, name, more, run) => { const b = el('button', {id, onclick: () => { $('higherMenu').hidePopover(); run(); }}, icon(picture), el('span', {}, el('b', {textContent: name}), ...(more ? [el('small', {textContent: more})] : []))); return b; };
    $('higherMenu').replaceChildren(...Object.keys(SUBJECTS).map(k => { const b = row(`subject-${k}`, SUBJECT_ICONS[k], t(k), SUBJECTS[k].map(v => t(v)).join(' · '), () => this.pick(k)); b.setAttribute('aria-pressed', this.open && k === now); b.autofocus = k === now; return b; }),
      ...(this.open ? [row('higherAway', 'M6 6l12 12M18 6 6 18', t('closePanel'), '', () => this.toggle(false))] : []));
  }
  // A subject opens with the task that was used last in it.
  pick(subject) { this.hooks.leave?.(); if (subject !== subjectOf(this.task)) this.choose(this.recent[subject] ?? (subject === 'calculus' ? 'derivative' : subject === 'linear' ? 'system' : SUBJECTS[subject][0])); if (!this.open) this.toggle(true); }
  choose(task) { this.task = task; this.recent[subjectOf(task)] = task; this.answer = null; this.note = ''; this.run++; if (this.busy) cancel(); this.busy = false; this.keep(); this.show(); }
  keep() { try { localStorage.setItem(KEY, JSON.stringify({task: this.task, fields: this.fields})); } catch { /* it is only forgotten */ } }
  // Opens a problem that was put on the page before.
  load({task, ...fields}) { if (!TASKS.includes(task)) return; this.task = task; if (this.own) this.own.load(this, {task, ...fields}); else this.fields[task] = {...FIRST[task], at: '', from: '', to: '', order: FIRST[task].order ?? '1', ...fields}; this.answer = null; this.toggle(true); this.calculate(); }
  pageChanged() { if (this.open) this.drawSoon(); }

  /* ---------- the problem ---------- */
  // The letter that the function depends on: the chosen one, or else x, t or the first letter.
  variable() {
    let letters; try { letters = [...lettersOf(readTree(this.now.f))]; } catch { return {x: 'x', letters: []}; }
    const x = letters.includes(this.now.x) ? this.now.x : ['x', 't', 'y', 'z', 'n'].find(l => letters.includes(l)) ?? letters[0] ?? 'x';
    if (['sequence', 'series'].includes(this.task)) return {x: ['n', 'k', 'm'].find(l => letters.includes(l)) ?? letters[0] ?? 'n', letters: []};
    if (ANALYSIS.includes(this.task)) return {x: this.task === 'power' ? letters.find(l => l === 'x') ?? letters.find(l => !['n', 'k', 'm'].includes(l)) ?? 'x' : x, letters: []};
    return {x, letters};
  }
  async calculate() {
    if (this.own) { this.calculateOwn(); return; }
    const {task, now} = this, {x} = this.variable(), question = {task, x}, run = ++this.run;
    const refuse = (word, piece) => { Object.assign(this, {answer: null, busy: false, note: piece ? `${t('formulaUnknown')} “${piece}”` : t(word)}); this.show(); };
    for (const k of Object.keys(FIRST[task])) {
      const text = String(now[k] ?? '').trim(); if (!text) continue;
      if (!['f', 'at', 'from', 'to'].includes(k)) { question[k] = text; continue; }
      // “dx” at the end of an integral is not part of the function, and “f(x) =” at the start is not either.
      const bare = k === 'f' ? bareOf(text, task) : text;
      try { question[k] = readTree(bare); } catch (e) { if (!(e instanceof FormulaError)) throw e; refuse('mathInput', e.piece); return; }
    }
    if (!question.f) { refuse('mathInput'); return; }
    question.shown = toTex(question.f);
    if ((task === 'limit' && !question.to) || (task === 'epsilon' && !question.at)) { refuse('notClear'); return; }
    if (task === 'volume' && !(question.from && question.to)) { refuse('plainEnds'); return; }
    await this.solve(question, {task, x, ...Object.fromEntries(Object.keys(FIRST[task]).filter(k => now[k]).map(k => [k, now[k]]))}, run);
  }
  async calculateOwn() {
    const run = ++this.run; let made;
    try { made = this.own.question(this); } catch (e) {
      if (!(e instanceof Unclear)) throw e;
      Object.assign(this, {answer: null, busy: false, note: e.piece ? `${t(['notClear', 'mathInput'].includes(e.word) ? 'formulaUnknown' : e.word)} “${e.piece}”` : t(e.word)}); this.show(); $(e.id)?.focus(); return;
    }
    await this.solve(made.question, made.asked, run);
  }
  async solve(question, asked, run) {
    const refuse = word => { Object.assign(this, {answer: null, busy: false, note: t(word)}); this.show(); };
    Object.assign(this, {busy: true, note: '', answer: null}); this.keep(); this.show();
    const answer = await ask(question);
    if (run !== this.run) return;
    this.busy = false;
    if (answer.trouble) { refuse(answer.trouble); return; }
    // Every formula is made ready before anything is shown.
    const lang = this.hooks.lang();
    try { for (const l of [...answer.lines, ...answer.steps.map(s => ({tex: s[1], step: s})), ...answer.notes.filter(n => n[1]).map(n => ({tex: n[1], step: n}))]) { const made = await typeset(localTex(l.tex, lang)); if (l.step) l.step[2] = made; else l.made = made; } }
    catch (e) { console.warn(e); refuse('formulasFailed'); return; }
    if (run !== this.run) return;
    this.answer = answer; this.asked = asked; this.zooms = {};
    if (this.own) this.own.picture(this); else if (ANALYSIS.includes(asked.task)) analysisPicture(this); else this.startPicture(); this.show(); $('higherAnswer').scrollIntoView({block: 'nearest'});
  }

  /* ---------- the controls ---------- */
  show() {
    if (!this.open) return;
    const {task, now, box} = this, focus = box.contains(document.activeElement) && document.activeElement.id, caret = focus && document.activeElement.selectionStart;
    const press = (id, text, on, run) => { const b = el('button', {id, textContent: text, onclick: run}); b.setAttribute('aria-pressed', on); return b; };
    const field = (key, label, hint, wide) => {
      const input = tip(el('input', {type: 'text', id: `higher-${key}`, value: now[key] ?? '', autocomplete: 'off', spellcheck: false, className: wide ? 'long' : ''}), hint);
      input.oninput = () => { now[key] = input.value; if (key === 'f' || this.own) this.preview(); };
      input.onfocus = () => { this.typing = input.id; };
      input.onkeydown = e => { if (e.key === 'Enter') this.calculate(); else if (e.key === 'Escape') input.blur(); };
      return el('label', {}, el('i', {textContent: label}), input);
    };
    const list = (key, label, all) => el('label', {}, label, el('select', {id: `higher-${key}`, onchange: e => { now[key] = e.target.value; this.calculate(); }}, ...all.map(v => el('option', {value: v, textContent: v, selected: String(now[key]) === String(v)}))));
    const signs = (ODES.includes(task) ? ODE_SIGNS : ['sequence', 'series', 'power'].includes(task) ? COUNTS : SIGNS).map(s => { const b = el('button', {className: 'icon', textContent: s === '(-1)^n' ? '(−1)ⁿ' : s.replace('(', '').replace('e^', 'eˣ'), onclick: () => { const f = $(this.typing ?? 'higher-f') ?? $('higher-f'); f.focus(); f.setRangeText(s, f.selectionStart, f.selectionEnd, 'end'); f.dispatchEvent(new Event('input')); }}); b.addEventListener('pointerdown', e => e.preventDefault()); return b; });
    const subject = subjectOf(task);
    const {x, letters} = this.own ? {x: '', letters: []} : this.variable(), again = (key, v) => () => { now[key] = v; this.calculate(); };
    const extra = this.own ? [] : {
      limit: () => [field('to', `${x} →`, t('goesTo')), ...[['both', 'bothSides'], ['left', 'fromLeft'], ['right', 'fromRight']].map(([v, w]) => press(`side-${v}`, t(w), (now.side || 'both') === v, again('side', v)))],
      derivative: () => [list('order', t('order'), [1, 2, 3, 4, 5]), field('at', `${x}₀ =`, t('atPoint'))],
      integral: () => [field('from', 'a =', t('lower')), field('to', 'b =', t('upper')), el('p', {textContent: t('emptyEnds')})],
      sequence: () => [], study: () => [],
      series: () => [field('from', `${x} =`, t('startsAt')), el('p', {textContent: t('emptyStart')})],
      power: () => [field('from', `${['n', 'k', 'm'].find(l => l !== x)} =`, t('startsAt')), el('p', {textContent: t('emptyStart')})],
      epsilon: () => [field('at', `${x} →`, t('goesTo'))],
      taylor: () => [field('at', `${x}₀ =`, t('around')), list('order', t('degree'), Array.from({length: 12}, (_, i) => i + 1))],
      volume: () => [field('from', 'a =', t('lower')), field('to', 'b =', t('upper')), ...['x', 'y'].map(a => press(`axis-${a}`, t(a === 'x' ? 'aboutX' : 'aboutY'), (now.axis || 'x') === a, again('axis', a)))]
    }[task]();
    const ready = this.own ? this.own.examples(task) : EXAMPLES[task].map(pick => ({label: `${pick.f}${task === 'epsilon' ? `,  x → ${pick.at}` : ''}${pick.to && task === 'limit' ? `,  x → ${pick.to}` : pick.from ? `,  ${pick.from} … ${pick.to}` : ''}`, use: () => { this.fields[task] = {...Object.fromEntries(Object.keys(FIRST[task]).map(k => [k, ''])), ...(FIRST[task].order && {order: FIRST[task].order}), ...pick}; }}));
    if (letters.length > 1) extra.unshift(el('label', {}, t('variable'), el('select', {id: 'higher-x', onchange: e => { now.x = e.target.value; this.calculate(); }}, ...letters.map(l => el('option', {value: l, textContent: l, selected: l === x})))));
    const examples = tip(el('select', {id: 'higher-examples', onchange: e => { const pick = ready[e.target.value]; if (!pick) return; pick.use(this); this.calculate(); }}, el('option', {value: '', textContent: t('examples'), selected: true}), ...ready.map((p, i) => el('option', {value: i, textContent: p.label}))), t('examples'));
    const heading = tip(el('button', {id: 'higherSubject'}, icon(SUBJECT_ICONS[subject]), el('span', {textContent: t(subject)}), icon('M7 10l5 5 5-5')), t('otherSubject')); heading.setAttribute('popovertarget', 'higherMenu'); heading.setAttribute('aria-label', `${t(subject)}. ${t('otherSubject')}`);
    this.stage = el('canvas', {id: 'higherCanvas'});
    box.replaceChildren(
      el('div', {className: 'line'}, heading, tip(el('button', {id: 'higherClose', className: 'icon', textContent: '×', onclick: () => this.toggle(false)}), t('close'))),
      el('div', {className: 'row', id: 'higherTasks'}, ...SUBJECTS[subject].map(k => press(`task-${k}`, t(k), k === task, () => this.choose(k)))),
      ...(this.own ? this.own.form(this, {field, press, signs}) : [
        el('div', {className: 'row typed'}, field('f', {sequence: `a_${x} =`, series: `Σ  a_${x} =`, power: `Σ  u_n(${x}) =`}[task]?.replace('_n', 'ₙ').replace(/_(.)/, '$1') ?? `f(${x}) =`, t(['sequence', 'series', 'power'].includes(task) ? 'termInput' : 'mathInput'), true)),
        el('div', {className: 'row'}, ...signs), el('div', {id: 'higherPreview'}),
        el('div', {className: 'row'}, ...extra)]),
      el('div', {className: 'row'}, el('button', {id: 'higherGo', className: 'main', textContent: t('calculate'), onclick: () => this.calculate()}), examples),
      el('p', {id: 'higherState', role: 'status'}), ...this.results());
    if (focus && $(focus)) { $(focus).focus(); if (typeof caret === 'number') try { $(focus).setSelectionRange(caret, caret); } catch { /* a list has no caret */ } }
    this.setupStage(); this.preview(); this.showState(); this.drawSoon();
  }
  // What the app understood, as a book would print it.
  async preview() {
    const place = $('higherPreview'), key = this.own?.key ?? 'f', text = this.now[key], seen = JSON.stringify(this.now); let tex = ''; if (!place) return;
    try { tex = this.own ? this.own.tex(text, this) : `${['series', 'power'].includes(this.task) ? '\\sum ' : ''}${toTex(readTree(bareOf(text, this.task)))}`; } catch { place.classList.add('old'); return; }
    try { const made = await typeset(localTex(tex, this.hooks.lang())); if (JSON.stringify(this.now) === seen && place.isConnected) { place.replaceChildren(this.picture(made, tex, 20)); place.classList.remove('old'); } } catch (e) { console.warn(e); }
  }
  picture(made, tex, font) { const wide = this.box.clientWidth - 54, k = Math.max(0.62, Math.min(1, wide / (made.w * font / 1000))); return formulaPicture(made, font * k, tex); }
  showState() {
    const p = $('higherState'), s = engineState(); if (!p) return;
    p.replaceChildren(...(s === 'failed' ? [t('engineFailed'), ' ', el('button', {textContent: t('tryAgain'), onclick: () => { startEngine(); if (this.busy) this.calculate(); }})]
      : this.busy ? [t(s === 'ready' ? 'calculating' : 'engineStarting'), ...(s === 'ready' ? [' ', el('button', {id: 'higherStop', textContent: t('stop'), onclick: cancel})] : [])] : this.note ? [this.note] : s === 'starting' ? [t('engineStarting')] : []));
    p.classList.toggle('warn', s === 'failed' || (!this.busy && !!this.note)); p.hidden = !p.childNodes.length;
  }
  results() {
    const {answer} = this; if (!answer) return [];
    const about = l => typeof l.about === 'number' ? [el('span', {className: 'about', textContent: `${l.equal ? '=' : '≈'} ${near(l.about, 7)}`})] : [], open = this.stepsOpen;
    const steps = answer.steps.length ? [el('details', {id: 'higherSteps', open: !!open, ontoggle: e => { this.stepsOpen = e.target.open; }}, el('summary', {textContent: `${t('showSteps')} (${answer.steps.length})`}),
      ...answer.steps.map(([word, tex, made]) => el('div', {className: 'step'}, el('span', {textContent: t(word)}), this.picture(made, tex, 17))), el('button', {id: 'putSteps', textContent: t('putSteps'), onclick: () => this.putFormulas(answer.steps.map(s => s[2]), 26, 12)}))] : [];
    return [el('div', {id: 'higherAnswer'}, ...answer.lines.flatMap(l => [...(l.name ? [el('small', {textContent: t(l.name)})] : []), el('div', {className: 'answer'}, this.picture(l.made, l.tex, 22), ...about(l))])),
      ...answer.notes.map(([word, tex, made]) => el('p', {className: 'note'}, t(word), ...(made && word !== 'specialFunction' ? [' ', this.picture(made, tex, 15)] : []))),
      ...(answer.checked ? [el('p', {className: 'note', textContent: `✓ ${t('checkedAnswer')}`})] : []),
      el('div', {className: 'row'}, el('button', {id: 'putAnswer', className: 'main', textContent: t('putAnswer'), onclick: () => this.putFormulas(answer.lines.map(l => l.made), 40, 18, ([...SEVERAL, ...ODES].includes(this.asked.task) || answer.lines.length > 2 && ANALYSIS.includes(this.asked.task)) ? answer.lines.map(l => l.name && t(l.name)) : [])})),
      ...(this.look.draw ? [el('div', {id: 'higherStage'}, this.stage), el('div', {id: 'higherLook'}, ...this.look.controls()), el('div', {className: 'row'}, el('button', {id: 'putPicture', textContent: t('putPicture'), onclick: () => this.putPicture()}))] : []), ...steps];
  }

  /* ---------- pictures ---------- */
  colours() { const all = this.hooks.colours().filter(c => c !== 'ink'); return i => all[i % all.length] ?? 'ink'; }
  slider(id, label, min, max, step, v, set) {
    const input = el('input', {type: 'range', id, min, max, step}); input.value = v; input.setAttribute('aria-label', label);
    input.oninput = () => { set(Number(input.value)); this.drawSoon(); }; return el('label', {className: 'slide'}, el('span', {textContent: label}), input);
  }
  // What the colours of the points mean.
  legend(all) { return el('p', {className: 'legend'}, ...all.map(([color, word]) => { const i = el('i', {className: 'dot'}); i.style.background = realColour(color, this.hooks.bg()); return el('span', {}, i, t(word)); })); }
  choice(id, text, on, run) { const b = el('button', {id, textContent: text, onclick: () => { run(); this.show(); }}); b.setAttribute('aria-pressed', on); return b; }
  // Prepares the picture for the new answer. look: {draw: true, axes() or solid(), controls(), says()}
  startPicture() {
    const {plot} = this.answer, {asked} = this, c = this.colours(); this.look = {};
    if (!plot?.f || asked.x !== 'x') return;
    // The typed formula names the graph, when the board can read it.
    const lang = this.hooks.lang(), readable = s => { try { return !!readFormula(s).f; } catch { return false; } }, mine = asked.f.replace(/[·*\s]*dx\s*$/, ''), f = asked.task !== 'integral' && readable(asked.f) ? asked.f : readable(mine) ? mine : localText(plot.f, lang), g = value(f), graph = (text, color, dash) => ({id: newId(), text: localText(text, lang).replace(/(^|[^\^\d./])(\d+(?:\.\d+)?)\*(?=[a-zπ√(])/g, '$1$2'), color, ...(dash && {dash: true})});
    if (!readable(f)) return;
    const says = el('p', {id: 'higherSays'}), {task} = asked, say = text => { says.textContent = text; };
    const look = this.look = {draw: true, controls: () => [says]};
    if (task === 'derivative' && Number(asked.order || 1) === 1 && plot.d) {
      const d = value(plot.d), start = plot.at ?? [1, 2, 0.5, 0, 3].find(v => !Number.isNaN(g(v)) && !Number.isNaN(d(v))) ?? 1, wide = isWave(f) && plot.at === undefined ? 2 * Math.PI : 5, base = frame([f], start - wide, start + wide, [0, ...(Number.isNaN(g(start)) ? [] : [g(start)])]), s = {x: start, h: 0, both: false};
      const step = (base.x1 - base.x0) / 280;
      look.axes = () => {
        const y = g(s.x), k = d(s.x), graphs = [graph(f, c(0))], points = [];
        if (s.both) graphs.push(graph(plot.d, c(2), true));
        if (Number.isNaN(y) || Number.isNaN(k)) { say(`x₀ = ${near(s.x)}`); return {...base, graphs}; }
        const y2 = g(s.x + s.h), slope = s.h && !Number.isNaN(y2) ? (y2 - y) / s.h : k; points.push({id: 'p', name: 'A', x: s.x, y, color: c(1)}); if (s.h && !Number.isNaN(y2)) points.push({id: 'q', name: 'B', x: s.x + s.h, y: y2, color: c(1)});
        graphs.push(graph(s.x === plot.at && !s.h && plot.tangent ? plot.tangent : straight(slope, s.x, y), c(1)));
        say(`x₀ = ${near(s.x)}    ${t('slope')}: ${near(slope)}${s.h ? `    f′(x₀) = ${near(k)}` : ''}`);
        return {...base, graphs, points: points.filter(p => p.x >= base.x0 && p.x <= base.x1 && p.y >= base.y0 && p.y <= base.y1)};
      };
      look.controls = () => [says, this.slider('see-x', t('seeTangent'), base.x0, base.x1, 'any', s.x, v => { const r = Math.round(v / base.sx * 4) / 4 * base.sx; s.x = Math.abs(v - r) < step ? Number(r.toPrecision(12)) : Number(v.toPrecision(4)); }), this.slider('see-h', t('seeSecant'), -3, 3, 'any', s.h, v => { s.h = Math.abs(v) < 0.06 ? 0 : Number(v.toFixed(2)); }), el('div', {className: 'row'}, this.choice('see-d', t('seeDerivative'), s.both, () => { s.both = !s.both; }))];
    } else if (task === 'derivative' && plot.d) {
      const base = frame([f, plot.d], -5, 5); look.axes = () => ({...base, graphs: [graph(f, c(0)), graph(plot.d, c(1))]});
    } else if (task === 'integral' && plot.F) {
      const s = {c: 0}, from = [-5, -1, 0].find(v => !Number.isNaN(g(v + 0.3))) ?? 0, base = frame([f, plot.F], from, from + 10); look.axes = () => { say(`C = ${near(s.c)}`); return {...base, graphs: [graph(f, c(0)), graph(s.c ? `${plot.F}${s.c < 0 ? '-' : '+'}${Math.abs(s.c)}` : plot.F, c(1))]}; };
      look.controls = () => [says, this.slider('see-c', t('constantC'), -4, 4, 0.5, s.c, v => { s.c = v; })];
    } else if (task === 'integral') {
      const low = Math.min(plot.from ?? Infinity, plot.to ?? Infinity), high = Math.max(plot.from ?? -Infinity, plot.to ?? -Infinity), ends = plot.from !== null && plot.to !== null, a = ends ? low : plot.from ?? (plot.to ?? 4) - 8, b = ends ? high : plot.to ?? (plot.from ?? -4) + 8;
      const pad = Math.max((b - a) * 0.25, 0.5), base = frame([f], a - pad, b + pad, [0], ends), s = {n: 6, sum: null}, [from, to] = [Math.max(a, base.x0), Math.min(b, base.x1)], sign = plot.from !== null && plot.from > plot.to ? -1 : 1;
      if (!(from < to)) { this.look = {}; return; }
      look.axes = () => {
        const area = {id: 'a', text: f, from, to, color: c(1), ...(s.sum && {sum: s.sum, n: s.n})};
        const total = s.sum && sign * strips(area).reduce((all, [p, q, u, v]) => all + (q - p) * (u + v) / 2, 0);
        say(s.sum ? `n = ${s.n}    ${t('sumIs')}: ${near(total, 6)}${typeof plot.value === 'number' ? `    ${t('exactIs')}: ${near(plot.value, 6)}` : ''}` : '');
        return {...base, graphs: [graph(f, c(0))], areas: [area]};
      };
      look.controls = () => [says, ...(ends && typeof plot.value === 'number' ? [el('div', {className: 'row'}, ...[[null, 'exactArea'], ['left', 'sumLeft'], ['right', 'sumRight'], ['middle', 'sumMiddle'], ['trapezoid', 'sumTrapezoid']].map(([k, w]) => this.choice(`sum-${k ?? 'none'}`, t(w), s.sum === k, () => { s.sum = k; }))), ...(s.sum ? [this.slider('see-n', t('stripCount'), 0, 100, 'any', Math.log(s.n) / Math.log(200) * 100, v => { s.n = Math.round(200 ** (v / 100)); })] : [])] : [])];
    } else if (task === 'limit') {
      const [lo, hi] = plot.far ? plot.far > 0 ? [0, 20] : [-20, 0] : isWave(f) ? [plot.to - 2 * Math.PI, plot.to + 2 * Math.PI] : [plot.to - 4, plot.to + 4], base = frame([f], lo, hi, [0, ...(plot.value === null ? [] : [plot.value])]), L = plot.value;
      look.axes = () => ({...base, graphs: [graph(f, c(0)), ...(L !== null ? [graph(String(Number(L.toPrecision(8)).toFixed(10).replace(/\.?0+$/, '')), c(1), true)] : []), ...(!plot.far && L === null ? [graph(`x=${Number(plot.to.toPrecision(8))}`, c(1), true)] : [])], points: !plot.far && L !== null ? [{id: 'p', name: '', x: plot.to, y: L, color: c(1)}] : []});
    } else if (task === 'taylor' && plot.sums) {
      const s = {n: plot.sums.length - 1}, base = frame([f], plot.at - (isWave(f) ? 2 * Math.PI : 5), plot.at + (isWave(f) ? 2 * Math.PI : 5));
      look.axes = () => { say(`n = ${s.n}`); return {...base, graphs: [graph(f, c(0)), graph(plot.sums[s.n], c(1))], points: [{id: 'p', name: '', x: plot.at, y: g(plot.at), color: c(1)}].filter(p => p.y >= base.y0 && p.y <= base.y1)}; };
      look.controls = () => [says, this.slider('see-n', t('degree'), 0, plot.sums.length - 1, 1, s.n, v => { s.n = v; })];
    } else if (task === 'volume') {
      this.viewOf = 'round'; look.solid = () => ({type: 'space', text: f, from: plot.from, to: plot.to, axis: plot.axis, ...this.view, size: 3, color: c(0)});
      look.controls = () => [el('p', {textContent: t('turnIt')})];
    } else this.look = {};
  }
  setupStage() {
    const s = this.stage; let from = null, still = null, hold = null, done = null;
    // Where the pen is on the axes of a flat picture. null beside them.
    const spot = e => { const b = s.getBoundingClientRect(), f = this.flatBox, o = !this.look.solid && f && this.seen(this.look.axes(), this.zoomNow), u = o && (e.clientX - b.left - f.x) / f.w, v = o && 1 - (e.clientY - b.top - f.y) / f.h; return o && u > -0.02 && u < 1.02 && v > -0.02 && v < 1.02 ? [[o.x0 + u * (o.x1 - o.x0), o.y0 + v * (o.y1 - o.y0)], o, f.w / ((o.x1 - o.x0) / o.sx * o.gap)] : null; };
    this.zooming = zoomButtons(k => this.zoom(k), () => { this.zooms = {}; this.drawSoon(); }); s.after(this.zooming.box);
    s.addEventListener('wheel', e => { e.preventDefault(); const b = s.getBoundingClientRect(); this.zoom(wheelZoom(e), [e.clientX - b.left, e.clientY - b.top]); }, {passive: false});
    s.addEventListener('pointerdown', e => { if (!this.look.draw || e.button) return; e.preventDefault(); s.setPointerCapture(e.pointerId); from = still = [e.clientX, e.clientY]; const at = this.look.grab && spot(e); hold = at && this.look.grab(at[0], at[1], 14 / at[2]); done = null; });
    s.addEventListener('pointermove', e => { if (!from) return; const {view} = this;
      // A hand that only shakes a little still makes a tap.
      if (still && (hold || this.look.tap) && Math.hypot(e.clientX - still[0], e.clientY - still[1]) < 5) return; still = null;
      if (hold) { const at = spot(e); if (at) done = hold(at[0]); return; }
      if (!this.look.solid) { this.slide(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; return; } this.view = {yaw: (view.yaw + (e.clientX - from[0]) * 0.5) % 360, pitch: clamp(view.pitch + (e.clientY - from[1]) * 0.5, -90, 90)}; from = [e.clientX, e.clientY]; this.drawSoon(); });
    for (const end of ['pointerup', 'pointercancel']) s.addEventListener(end, e => { const at = end === 'pointerup' && still && !hold && this.look.tap && spot(e), ready = done; from = still = hold = done = null; if (at) this.look.tap(at[0], at[1]); else ready?.(); });
    s.style.cursor = 'grab'; s.style.touchAction = 'none';
  }
  // How close the picture is looked at: k times, with [u, v] in the middle. For a flat picture u and v are
  // parts of its width and height, for a solid one they tell how far it was moved, in parts of the stage.
  get zoomNow() { return this.zooms[this.look.solid ? 'solid' : 'flat'] ?? {k: 1, u: 0, v: 0}; }
  set zoomNow(z) { this.zooms[this.look.solid ? 'solid' : 'flat'] = z; this.drawSoon(); }
  // at: the place on the stage that stays where it is.
  zoom(by, at) {
    if (!this.look.draw) return;
    const {k, u, v} = this.zoomNow, s = this.stage, w = s.clientWidth, h = s.clientHeight;
    if (this.look.solid) { const next = clamp(k * by, 0.4, 12), [x, y] = at ? [at[0] / w - 0.5, at[1] / h - 0.5] : [0, 0]; this.zoomNow = {k: next, u: x - (x - u) * next / k, v: y - (y - v) * next / k}; return; }
    const b = this.flatBox; if (!b) return;
    const next = k * by, now = !at && this.seen(this.look.axes(), {k, u, v}), focus = now && focusOf(now); if (next < 1e-3) return;
    const [x, y] = focus ? [(focus[0] - now.x0) / (now.x1 - now.x0) - 0.5, (focus[1] - now.y0) / (now.y1 - now.y0) - 0.5] : at ? [clamp((at[0] - b.x) / b.w, 0, 1) - 0.5, 0.5 - clamp((at[1] - b.y) / b.h, 0, 1)] : [0, 0], z = {k: next, u: u + x / k - x / next, v: v + y / k - y / next};
    if (this.seen(this.look.axes(), z)) this.zoomNow = z;
  }
  slide(dx, dy) { const {k, u, v} = this.zoomNow, b = this.flatBox, z = b && {k, u: u - dx / b.w / k, v: v + dy / b.h / k}; if (z && this.seen(this.look.axes(), z)) this.zoomNow = z; }
  // The part of flat axes that is looked at. null when that is too far away or too close.
  seen(o, {k, u, v}, snap) {
    if (k === 1 && !u && !v) return o;
    const [w, h] = [o.x1 - o.x0, o.y1 - o.y0], [cx, cy] = [(o.x0 + o.x1) / 2 + u * w, (o.y0 + o.y1) / 2 + v * h]; return withRange(o, [cx - w / k / 2, cx + w / k / 2, cy - h / k / 2, cy + h / k / 2], snap);
  }
  drawSoon() { this.frameId ||= requestAnimationFrame(() => { this.frameId = 0; this.draw(); }); }
  draw() {
    const s = this.stage, w = s?.parentElement?.clientWidth, h = s?.parentElement?.clientHeight; if (!this.open || !this.look.draw || !w || !h) return;
    const ratio = devicePixelRatio || 1, bg = this.hooks.bg(), ctx = s.getContext('2d'); s.width = Math.round(w * ratio); s.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const z = this.zoomNow; this.zooming?.show(z.k !== 1 || !!z.u || !!z.v);
    if (this.look.solid) { const o = this.look.solid(); drawSpace(ctx, {...o, x: w * (0.5 + z.u), y: h * (0.5 + z.v), scale: z.k * Math.min(w, h * (o.kind ? 1.05 : 1.25)) / 2 / reachOf(o) * (o.equal && o.box[5] - o.box[4] < 1.2 * Math.max(o.box[1] - o.box[0], o.box[3] - o.box[2]) ? 1.12 : 0.94)}, realColour(o.color, bg), inkFor(bg), FONT, v => realColour(v, bg), bg); return; }
    const first = {...this.look.axes(), x: 0, y: 0}, o = {...(this.seen(first, z) ?? first), size: 2.4, color: 'ink'}, ring = axesOutline(o), k = Math.min(w / (ring[1][0] - ring[0][0]), h / (ring[2][1] - ring[1][1])) * 0.98;
    ctx.translate(w / 2 - k * (ring[0][0] + ring[1][0]) / 2, h / 2 - k * (ring[0][1] + ring[2][1]) / 2); ctx.scale(k, k);
    drawAxes(ctx, o, inkFor(bg), v => realColour(v, bg), FONT, bg);
    const [[x0, y0], [x1, y1]] = [placeOn(o, [o.x0, o.y1]), placeOn(o, [o.x1, o.y0])]; this.flatBox = {x: w / 2 + k * (x0 - (ring[0][0] + ring[1][0]) / 2), y: h / 2 + k * (y0 - (ring[0][1] + ring[2][1]) / 2), w: k * (x1 - x0), h: k * (y1 - y0)};
  }

  /* ---------- onto the page ---------- */
  // Under the last thing that was put here, or else in the middle of what is seen.
  place(w, h) {
    const page = this.hooks.page(), old = this.last && this.last.page === page.id && this.last.ids.some(id => this.hooks.find(id)), [mx, my] = this.hooks.middle(), [right, low] = [Math.max(10, page.w - w - 10), Math.max(10, page.h - h - 10)];
    const taken = page.objects.filter(o => o.type !== 'image').map(boxOf), free = (x, y) => !taken.some(b => b.x0 < x + w + 14 && b.x1 > x - 14 && b.y0 < y + h + 14 && b.y1 > y - 14);
    if (old && this.last.y <= low && free(clamp(this.last.x, 10, right), this.last.y + 6)) return [clamp(this.last.x, 10, right), this.last.y + 6];
    // The free place nearest to the middle of what is seen.
    const start = [clamp(mx - w / 2, 10, right), clamp(my - h / 2, 10, low)], places = [start];
    for (let x = 10; x <= right; x += 30) for (let y = 10; y <= low; y += 30) places.push([x, y]);
    return places.filter(p => free(...p)).sort((a, b) => Math.hypot(a[0] - start[0], a[1] - start[1]) - Math.hypot(b[0] - start[0], b[1] - start[1]))[0] ?? Object.assign(start, {full: true});
  }
  // Long lists are written in columns, and smaller only when they do not fit any other way.
  // names: what is written in front of each formula. They stand in a column of their own.
  putFormulas(made, font, gap, names = []) {
    const page = this.hooks.page(), most = page.w - 40;
    const label = (m, f) => { const text = names[made.indexOf(m)]; return text ? {text, font: f * 0.6} : null; }, wideOf = (col, f) => { const w = Math.max(0, ...col.map(([m]) => { const l = label(m, f); return l ? textSize(l).w : 0; })); return w && w + f * 0.5; };
    const columns = (f, high = page.h - 40) => {
      const out = [[]]; let y = 0;
      for (const m of made) { const h = m.h * f / 1000; if (y && y + h > high) { out.push([]); y = 0; } out.at(-1).push([m, y]); y += h + gap; }
      let x = 0; const at = out.flatMap(col => { const start = x, mine = col.map(([m, top]) => ({m, x: start + wideOf(col, f), y: top, start, label: label(m, f)})); x += wideOf(col, f) + Math.max(...col.map(([m]) => m.w)) * f / 1000 + 50; return mine; });
      return {at, w: x - 50, h: Math.max(...at.map(({m, y: top}) => top + m.h * f / 1000))};
    };
    let set = columns(font); while (font > 6 && (set.w > most || set.h > page.h - 40)) set = columns(font *= 0.94);
    // When there is no free place, it may be written in shorter columns or a little smaller.
    let spot = this.place(set.w, set.h); 
    const full = font; for (const [k, part] of [[1, 0.7], [1, 0.45], [0.8, 1], [0.8, 0.7], [0.8, 0.45], [0.64, 1], [0.64, 0.7]]) { if (!spot.full) break; const less = columns(full * k, (page.h - 40) * part), p = less.w <= most && this.place(less.w, less.h); if (p && !p.full) { set = less; font = full * k; spot = p; } }
    const [x, y] = spot, color = this.hooks.colour(), objects = set.at.flatMap(({m, x: dx, y: dy, start, label: l}) => [...(l ? [{id: newId(), type: 'text', x: x + start, y: y + dy + (m.h * font / 1000 - textSize(l).h) / 2, ...l, angle: 0, color}] : []), {id: newId(), type: 'formula', x: x + dx, y: y + dy, w: m.w, h: m.h, parts: m.parts, font, angle: 0, color, ask: this.asked}]);
    this.last = {page: page.id, ids: objects.map(o => o.id), x, y: y + set.h + 10}; this.hooks.put(objects);
  }
  putPicture() {
    const page = this.hooks.page(), size = this.hooks.size(), id = newId(); let made;
    if (this.look.solid) { const o = this.look.solid(); let half = Math.min(page.w, page.h) * 0.24, spot = this.place(2.08 * half, 2.08 * half);
      if (spot.full) for (const part of [0.85, 0.7, 0.55]) { const less = this.place(2.08 * half * part, 2.08 * half * part); if (!less.full) { half *= part; spot = less; break; } }
      const scale = half / reachOf(o), [x, y] = spot; made = {id, ...o, x: x + 1.04 * half, y: y + 1.04 * half, scale, size, ask: this.asked}; }
    else {
      const first = {...this.look.axes(), x: 0, y: 0}, o = {...(this.seen(first, this.zoomNow, true) ?? first), x: 0, y: 0, size}, ring = axesOutline(o), k = Math.min(1, (page.w - 40) / (ring[1][0] - ring[0][0]), (page.h - 40) / (ring[2][1] - ring[1][1]));
      // It becomes smaller when that is what it takes not to cover anything.
      const sized = part => { const o2 = {...o, gap: o.gap * k * part}, r = axesOutline(o2); return {o2, r, spot: this.place(r[1][0] - r[0][0], r[2][1] - r[1][1])}; };
      let best = sized(1); if (best.spot.full) for (const part of [0.85, 0.7, 0.55]) { const less = sized(part); if (!less.spot.full) { best = less; break; } }
      const {o2, r, spot: [x, y]} = best;
      made = {id, type: 'axes', ...o2, x: x - r[0][0], y: y - r[0][1], size, color: 'ink', graphs: o2.graphs.map(g => ({...g, id: newId()})), points: o2.points.map(p => ({...p, id: newId()})), ...(o2.arrows && {arrows: o2.arrows.map(a => ({...a, id: newId()}))}), ...(o2.areas && {areas: o2.areas.map(a => ({...a, id: newId()}))})};
    }
    this.hooks.put([made]);
  }
}
