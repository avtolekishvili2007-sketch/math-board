// The list under the Functions button: empty axes, a formula of one's own, and ready
// functions that are drawn with one tap.
import {$, t, el, icon, under} from './dom.js';
import {pretty} from './formula.js';
import {READY} from './axesbox.js';
import {settings} from './settings.js';

const ICONS = {axes: 'M4 20h17M4 20V3M1.500 6 4 3l2.500 3M18 17.500l3 2.500-3 2.500', typeFormula: 'M4 20h7M14 20h6M5 15c3 0 3-11 6-11 1.200 0 2 .700 2.300 1.800M5.500 9.500h6M14 9l6 7M20 9l-6 7'};
// hooks: axes() puts empty axes on the page, graph(text) draws a function, or only opens the
// panel for typing when there is no text; key() names the key for the axes.
export function setupFunctions(hooks) {
  const menu = $('graphMenu'), run = work => () => { menu.hidePopover(); work(); };
  menu.addEventListener('beforetoggle', e => {
    if (e.newState !== 'open') return;
    menu.replaceChildren(
      el('button', {id: 'graph-axes', onclick: run(hooks.axes)}, icon(ICONS.axes), t('emptyAxes'), el('kbd', {textContent: hooks.key()})),
      el('button', {id: 'graph-type', onclick: run(() => hooks.graph(''))}, icon(ICONS.typeFormula), el('span', {}, t('typeFormula'), el('small', {textContent: 'y = 2x² − 1,  x² + y² = 9,  y > x + 1'}))),
      el('p', {className: 'help', textContent: t('graphsWhere')}),
      ...READY(settings.lang === 'ka').flatMap(([name, all]) => [el('h3', {textContent: t(name)}), el('div', {className: 'ready'}, ...all.map(f => { const b = el('button', {textContent: pretty(f), onclick: run(() => hooks.graph(f))}); b.dataset.f = f; return b; }))]));
    under(menu, $('graphBtn')); menu.scrollTop = 0;
  });
}
