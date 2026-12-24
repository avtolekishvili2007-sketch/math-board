// The small panel that sets up coordinate axes and their points.
import {fits, readNumber, readPoints, withPoints, sayPoint, say, graphsOf, areasOf, arrowsOf, dotsOf, bandsOf, levelsOf, seen} from './axes.js';
import {readGraph, systemOf, pretty} from './formula.js';
import {zoomAxes} from './zoom.js';
import {newId} from './lesson.js';
import {$, t, el, tip} from './dom.js';

// The list of ready functions: a name of each group, then its functions as they are typed.
const tg = ka => ka ? ['tg x', 'ctg x', 'arcsin x', 'arccos x', 'arctg x', 'arcctg x'] : ['tan x', 'cot x', 'arcsin x', 'arccos x', 'arctan x', 'arccot x'];
export const READY = ka => [['fnPowers', ['2x+1', 'x²', 'x²-4x+3', 'x³', '1/x', '1/x²', '√x', '∛x', '|x|']], ['fnExp', ['2^x', '(1/2)^x', 'e^x', 'log₂(x)', 'log_(1/2)(x)', 'ln x', 'lg x']], ['fnTrig', ['sin x', 'cos x', ...tg(ka)]], ['fnMore', ['sinh x', 'cosh x', 'tanh x', 'floor(x)', 'sign(x)']], ['fnEquations', ['2x+3y=6', 'x²+y²=9', '(x-2)²+(y-1)²=4', 'x=y²', '|x|+|y|=3', 'y>x+1', 'x²+y²≤9', 'y≥x²; y<x+2']]];
// More colours for many graphs, for light and for dark paper.
const MORE = {light: ['#9333ea', '#0891b2', '#db2777', '#65a30d', '#92400e', '#4338ca', '#0f766e', '#ea580c'], dark: ['#c4a1ff', '#5fdcf0', '#ff8ad0', '#c5e86c', '#e0a878', '#a5b4fc', '#5eead4', '#ffb37a']};
const apart = (a, b) => Math.hypot(...[1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
const KEYS = ['²', '^', '√(', '|', 'π', '≤', '≥'];

export class AxesBox {
  // hooks: find(id) gives the axes on this page, put(axes, mergeKey) replaces them, colour() is the
  // chosen one, colours() the quick ones, paint(colour) makes a colour real for this page.
  // formula: what is being typed, editing: the id of the graph that it changes.
  constructor(hooks) { Object.assign(this, {hooks, id: null, note: '', typed: '', formula: '', editing: null}); this.box = $('axesBox'); }
  open(id) { Object.assign(this, {id, note: '', typed: '', formula: '', editing: null}); this.show(); }
  // Draws a function at once, or only waits for one to be typed.
  begin(id, text) { if (this.id !== id) this.open(id); if (text) { this.editing = null; this.addGraph(text); } else $('axes-formula').focus(); }
  close() { this.id = null; this.box.hidden = true; }
  set(change, key) { const next = {...this.hooks.find(this.id), ...change}; if (fits(next)) { this.note = ''; this.hooks.put(next, key); } else this.note = t('axesTooBig'); this.show(); }
  // Several turns of the wheel, one soon after another, are one step for undo.
  zoom(k, at, id = this.id) {
    const o = this.hooks.find(id), next = o && !o.locked && zoomAxes(o, k, at), now = performance.now(); if (!next) return;
    if (now - (this.zoomed ?? 0) > 900 || this.zoomKey?.id !== id) this.zoomKey = {id, key: newId()}; this.zoomed = now;
    this.hooks.put(next, this.zoomKey.key); if (this.id) { this.note = ''; this.show(); }
  }
  // Each new graph gets a colour that the others do not have, unless a free one was chosen.
  nextColour(graphs = graphsOf(this.hooks.find(this.id))) {
    const used = graphs.map(g => g.color), chosen = this.hooks.colour(), quick = this.hooks.colours().filter(c => c !== 'ink'), real = used.map(c => this.hooks.paint(c));
    if (chosen !== 'ink' && !used.includes(chosen)) return chosen;
    const free = quick.find(c => !used.includes(c)); if (free) return free;
    // Then a colour that does not look like any of them, and at last the one used least.
    const more = MORE[this.hooks.paint('ink') === '#ffffff' ? 'dark' : 'light'], unlike = more.filter(c => !used.includes(c)).sort((a, b) => Math.min(...real.map(c => apart(b, c))) - Math.min(...real.map(c => apart(a, c))))[0];
    const times = c => used.filter(u => u === c).length; return unlike ?? [...quick, ...more].sort((a, b) => times(a) - times(b))[0] ?? chosen;
  }
  // The colour buttons change the graph that is being edited, or choose the colour of the next one.
  recolour(color) {
    if (!this.id) return false;
    if (this.editing) this.set({graphs: graphsOf(this.hooks.find(this.id)).map(g => g.id === this.editing ? {...g, color} : g)}, `colour ${this.editing}`); else this.show();
    return true;
  }
  addGraph(text = this.formula) {
    const o = this.hooks.find(this.id), graphs = graphsOf(o); text = text.trim();
    const system = !this.editing && systemOf(text);
    if (system) { let next = graphs; for (const part of system) next = [...next, {id: newId(), text: part, color: this.nextColour(next)}]; this.formula = ''; this.set({graphs: next}); $('axes-formula').focus(); return; }
    try { readGraph(text); } catch (e) { this.note = e.piece ? `${t('formulaUnknown')} “${e.piece}”` : t('formulaHelp'); this.show(); $('axes-formula').focus(); return; }
    const next = this.editing ? graphs.map(g => g.id === this.editing ? {...g, text} : g) : [...graphs, {id: newId(), text, color: this.nextColour()}];
    const mine = this.editing ? next.find(g => g.id === this.editing) : next.at(-1);
    this.formula = ''; this.editing = null; this.set({graphs: next}); if (!seen(this.hooks.find(this.id), mine)) { this.note = `${pretty(text)}: ${t('nothingSeen')}`; this.show(); } $('axes-formula').focus();
  }
  // The rows for functions.
  graphRows(o) {
    const graphs = graphsOf(o), dot = color => { const i = el('i', {className: 'dot'}); i.style.background = this.hooks.paint(color); return i; };
    const typed = tip(el('input', {type: 'text', id: 'axes-formula', placeholder: 'y = x²', value: this.formula, autocomplete: 'off', spellcheck: false}), t('formulaHelp'));
    typed.oninput = () => { this.formula = typed.value; };
    typed.onkeydown = e => { if (e.key === 'Enter') this.addGraph(); else if (e.key === 'Escape') { e.stopPropagation(); if (this.editing) { this.editing = null; this.formula = ''; this.show(); } else typed.blur(); } };
    const keys = KEYS.map(k => { const b = el('button', {className: 'icon', textContent: k.replace('(', ''), onclick: () => { typed.focus(); typed.setRangeText(k, typed.selectionStart, typed.selectionEnd, 'end'); this.formula = typed.value; }}); b.addEventListener('pointerdown', e => e.preventDefault()); return b; });
    const list = tip(el('select', {id: 'axes-ready', onchange: e => this.addGraph(e.target.value)}, el('option', {value: '', textContent: t('fnReady'), selected: true}), ...READY(document.documentElement.lang === 'ka').map(([name, all]) => el('optgroup', {label: t(name)}, ...all.map(f => el('option', {value: f, textContent: pretty(f)}))))), t('fnReady'));
    const change = (g, by) => this.set({graphs: graphs.map(h => h === g ? {...g, ...by} : h)});
    return [
      el('div', {className: 'row typed'}, dot(this.editing ? graphs.find(g => g.id === this.editing)?.color ?? 'ink' : this.nextColour()), typed, el('button', {className: 'main', textContent: t(this.editing ? 'changeIt' : 'addPoint'), onclick: () => this.addGraph()})),
      el('div', {className: 'row'}, ...keys), list,
      ...graphs.map(g => {
        const b = tip(el('button', {className: 'what', onclick: () => { this.editing = this.editing === g.id ? null : g.id; this.formula = this.editing ? g.text : ''; this.note = ''; this.show(); if (this.editing) $('axes-formula').focus(); }}, dot(g.color), pretty(g.text)), `${t('editText')}: ${pretty(g.text)}`), dash = tip(el('button', {className: 'icon', textContent: '┄', onclick: () => change(g, {dash: !g.dash})}), t('dashed'));
        b.setAttribute('aria-pressed', this.editing === g.id); dash.setAttribute('aria-pressed', !!g.dash);
        // An inequality decides itself whether its edge is dashed.
        dash.disabled = !!readGraph(g.text).all && !readGraph(g.text).equation;
        return el('div', {className: 'graph'}, b, dash, tip(el('button', {className: 'icon', textContent: '×', onclick: () => { if (this.editing === g.id) { this.editing = null; this.formula = ''; } this.set({graphs: graphs.filter(h => h !== g)}); }}), `${t('remove')}: ${pretty(g.text)}`));
      })];
  }
  show() {
    const o = this.id && this.hooks.find(this.id), {box} = this;
    if (!o) { this.close(); return; }
    // While something is being typed or dragged here, it is left alone.
    if (box.contains(document.activeElement) && document.activeElement.matches('input[type=range]')) return;
    const enter = e => { if (e.key === 'Enter') e.target.blur(); };
    const field = (key, id, name) => {
      const input = tip(el('input', {type: 'text', inputMode: 'decimal', id: `axes-${id}`, value: say(o[key]), autocomplete: 'off', onkeydown: enter}), name);
      input.onchange = () => { const v = readNumber(input.value); if (v === null || (key[0] === 's' && v <= 0)) { this.show(); return; } this.set({[key]: v}); };
      return input;
    };
    const row = a => el('div', {className: 'row'}, el('strong', {textContent: a}), field(`${a}0`, `${a}0`, `${a}: ${t('from')}`), '…', field(`${a}1`, `${a}1`, `${a}: ${t('to')}`), t('oneStep'), field(`s${a}`, `s${a}`, `${a}: ${t('oneStep')}`));
    const toggle = (key, word) => { const on = o[key] ?? true, b = el('button', {textContent: t(word), onclick: () => this.set({[key]: !on})}); b.setAttribute('aria-pressed', on); return b; };
    const word = key => { const input = tip(el('input', {type: 'text', maxLength: 12, id: `axes-${key}`, value: o[key], autocomplete: 'off', onkeydown: enter}), t(key)); input.onchange = () => this.set({[key]: input.value.trim()}); return input; };
    const slide = el('input', {type: 'range', id: 'axes-gap', min: 15, max: 160, step: 5, value: o.gap}), key = newId();
    slide.oninput = () => this.set({gap: Number(slide.value)}, key); slide.onchange = () => { slide.blur(); this.show(); };
    const typed = el('input', {type: 'text', id: 'axes-points', placeholder: 'A(2; 3)', value: this.typed, autocomplete: 'off'}); tip(typed, t('pointsHelp')); typed.oninput = () => { this.typed = typed.value; };
    const add = () => {
      const points = readPoints(this.typed), next = points && withPoints(this.hooks.find(this.id), points, this.hooks.colour(), newId);
      if (next) { this.typed = ''; this.set(next); } else { this.note = t(points ? 'axesTooBig' : 'pointsHelp'); this.show(); }
      $('axes-points')?.focus();
    };
    typed.onkeydown = e => { if (e.key === 'Enter') add(); };
    // Undo may have taken away the graph that was being edited.
    if (this.editing && !graphsOf(o).some(g => g.id === this.editing)) { this.editing = null; this.formula = ''; }
    const byPi = Math.abs(o.sx / Math.PI * 48 - Math.round(o.sx / Math.PI * 48)) < 1e-9, pi = tip(el('button', {textContent: 'π', onclick: () => this.set(byPi ? {sx: 1, x0: -7, x1: 7} : {sx: Math.PI / 2, x0: -2 * Math.PI, x1: 2 * Math.PI})}), t('piSteps')); pi.setAttribute('aria-pressed', byPi);
    const at = document.activeElement?.id, caret = at === 'axes-formula' && document.activeElement.selectionStart, xRow = row('x'); xRow.append(pi);
    const warn = this.note ? [el('p', {className: 'warn', role: 'status', textContent: this.note})] : [];
    box.replaceChildren(
      el('div', {className: 'line'}, el('strong', {textContent: t('axes')}), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.close()}), t('close'))),
      el('strong', {textContent: t('functions')}), ...this.graphRows(o), ...warn,
      ...arrowsOf(o).map(a => { const text = `→ ${a.name} (${say(a.x)}; ${say(a.y)})`; return el('div', {className: 'graph'}, el('span', {className: 'what', textContent: text}), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.set({arrows: arrowsOf(o).filter(b => b !== a)})}), `${t('remove')}: ${text}`)); }),
      ...[['dots', dotsOf(o), 'dotsRow'], ['bands', bandsOf(o), 'bandRow'], ['levels', levelsOf(o), 'levelRow'], ['region', o.region ? [o.region] : [], 'regionRow'], ['flow', o.flow ? [o.flow] : [], 'flowRow']].flatMap(([key, all, word]) => all.map(d => el('div', {className: 'graph'}, el('span', {className: 'what'}, (() => { const i = el('i', {className: 'dot'}); i.style.background = this.hooks.paint(d.color); return i; })(), t(word)), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.set({[key]: ['region', 'flow'].includes(key) ? undefined : all.filter(b => b !== d)})}), `${t('remove')}: ${t(word)}`)))),
      ...(o.net ? [el('div', {className: 'graph'}, el('span', {className: 'what', textContent: t(o.net.lines ? 'netMoved' : 'netSquare')}), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.set({net: undefined})}), `${t('remove')}: ${t(o.net.lines ? 'netMoved' : 'netSquare')}`))] : []),
      ...areasOf(o).map(a => { const text = `${t('areaUnder')} ${say(a.from)} … ${say(a.to)}`; return el('div', {className: 'graph'}, el('span', {className: 'what', textContent: text}), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.set({areas: areasOf(o).filter(b => b !== a)})}), `${t('remove')}: ${text}`)); }),
      el('div', {className: 'row'}, el('label', {}, t('points'), typed), el('button', {className: 'main', textContent: t('addPoint'), onclick: add})),
      el('div', {className: 'row', id: 'axesPoints'}, ...o.points.map(p => tip(el('button', {textContent: `${sayPoint(p)}  ×`, onclick: () => this.set({points: o.points.filter(q => q !== p)})}), `${t('remove')}: ${sayPoint(p)}`))),
      el('div', {className: 'row'}, el('span', {textContent: t('zoomGraph')}), ...[['axes-out', '−', 'zoomOut', 1 / 1.4], ['axes-in', '+', 'zoomIn', 1.4]].map(([id, text, name, k]) => tip(el('button', {id, className: 'icon', textContent: text, onclick: () => this.zoom(k)}), t(name))), el('small', {textContent: t('zoomWheel')})),
      xRow, row('y'), el('label', {className: 'line'}, t('divisionSize'), slide),
      el('div', {className: 'row'}, toggle('numbers', 'axesNumbers'), toggle('grid', 'axesGrid'), toggle('coords', 'axesCoords'), toggle('names', 'axesFormulas')),
      el('div', {className: 'row'}, t('axesNames'), word('xName'), word('yName')));
    box.hidden = false;
    if (caret !== false && at === 'axes-formula') { const f = $('axes-formula'); f.focus(); f.setSelectionRange(caret, caret); }
  }
}
