// The small panel that sets up coordinate axes and their points.
import {fits, readNumber, readPoints, withPoints, sayPoint, say} from './axes.js';
import {newId} from './lesson.js';
import {$, t, el, tip} from './dom.js';

export class AxesBox {
  // hooks: find(id) gives the axes on this page, put(axes, mergeKey) replaces them, colour().
  constructor(hooks) { Object.assign(this, {hooks, id: null, note: '', typed: ''}); this.box = $('axesBox'); }
  open(id) { this.id = id; this.note = this.typed = ''; this.show(); }
  close() { this.id = null; this.box.hidden = true; }
  set(change, key) { const next = {...this.hooks.find(this.id), ...change}; if (fits(next)) { this.note = ''; this.hooks.put(next, key); } else this.note = t('axesTooBig'); this.show(); }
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
    const toggle = (key, word) => { const b = el('button', {textContent: t(word), onclick: () => this.set({[key]: !o[key]})}); b.setAttribute('aria-pressed', o[key]); return b; };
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
    box.replaceChildren(
      el('div', {className: 'line'}, el('strong', {textContent: t('axes')}), tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.close()}), t('close'))),
      row('x'), row('y'), el('label', {className: 'line'}, t('divisionSize'), slide),
      el('div', {className: 'row'}, toggle('numbers', 'axesNumbers'), toggle('grid', 'axesGrid'), toggle('coords', 'axesCoords')),
      el('div', {className: 'row'}, t('axesNames'), word('xName'), word('yName')),
      el('div', {className: 'row'}, el('label', {}, t('points'), typed), el('button', {className: 'main', textContent: t('addPoint'), onclick: add})),
      ...(this.note ? [el('p', {className: 'warn', role: 'status', textContent: this.note})] : []),
      el('div', {className: 'row', id: 'axesPoints'}, ...o.points.map(p => tip(el('button', {textContent: `${sayPoint(p)}  ×`, onclick: () => this.set({points: o.points.filter(q => q !== p)})}), `${t('remove')}: ${sayPoint(p)}`))));
    box.hidden = false;
  }
}
