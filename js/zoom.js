// Looking closer at graphs, or from farther away, and the buttons for it.
import {curve, fits, graphsOf, levelsOf, placeOn, shown} from './axes.js';
import {readTwo} from './formula.js';
import {heights, steps} from './levels.js';
import {t, el, tip} from './dom.js';

// How odd a step looks as a number: 1, 2 and 5 are best, and so are simple parts of π.
const odd = s => {
  const part = s / Math.PI * 48; if (Math.abs(part - Math.round(part)) < 1e-9 * Math.max(1, part) && Math.round(part) > 0) return 0;
  const m = Number((s / 10 ** Math.floor(Math.log10(s) + 1e-12)).toPrecision(6)); return [1, 2, 5, 10].includes(m) ? 0 : [1.5, 2.5, 3, 4].includes(m) ? 1 : 2;
};
const CLOSER = [0.5, 0.4, 0.25, 0.2, 0.1], AWAY = [2, 2.5, 4, 5, 10], FEW = 7, MANY = 22;
// The same axes with another part of the plane in them, x0 … x1 and y0 … y1. The picture keeps its
// place and its size, and its steps are chosen so that the numbers stay readable. Both parts must be
// changed equally, because both axes have divisions of one length. null when that is too far.
export function withRange(o, [x0, x1, y0, y1], snap = false) {
  const wide = (o.x1 - o.x0) / o.sx, tall = (o.y1 - o.y0) / o.sy, k = (o.x1 - o.x0) / (x1 - x0), most = Math.max(wide, tall);
  let m = 1; const count = () => most / k / m;
  for (let i = 0; i < 40; i++) {
    const n = count(), list = n > Math.max(MANY, most) ? AWAY : n < Math.min(FEW, most) ? CLOSER : null; if (!list) break;
    m *= list.map(f => [odd(o.sx * m * f) + odd(o.sy * m * f), Math.abs(Math.log(f)), f]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2];
  }
  const sx = Number((o.sx * m).toPrecision(14)), sy = Number((o.sy * m).toPrecision(14)), gap = o.gap * k * m, end = (v, s) => snap ? Number((Math.round(v / s * 100) * s / 100).toPrecision(12)) : v;
  const next = {...o, sx, sy, gap, x0: end(x0, sx), x1: end(x1, sx), y0: end(y0, sy), y1: end(y1, sy)};
  if (!fits(next) || sx < 1e-5 || sy < 1e-5 || Math.max(...[x0, x1, y0, y1].map(Math.abs)) > 1e6) return null;
  const [left, low] = placeOn(o, [o.x0, o.y0]); next.x = left - next.x0 / sx * gap; next.y = low + next.y0 / sy * gap;
  // Level lines are chosen again for what is seen now.
  if (levelsOf(o).some(l => l.thin)) next.levels = levelsOf(o).map(l => l.thin ? {...l, at: steps(heights(readTwo(l.text), [next.x0, next.x1, next.y0, next.y1], []))} : l);
  return next;
}
// Where the buttons zoom to: a point, or else the place of a graph that is nearest to the middle.
export function focusOf(o) {
  const middle = [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2], [p] = shown(o); if (p) return [p.x, p.y];
  const far = ([u, v]) => Math.hypot((u - middle[0]) / (o.x1 - o.x0), (v - middle[1]) / (o.y1 - o.y0)), all = graphsOf(o).slice(0, 1).flatMap(g => curve(o, g).runs.flat()).filter(([, v]) => v >= o.y0 && v <= o.y1);
  return all.reduce((best, q) => !best || far(q) < far(best) ? q : best, null) ?? middle;
}
// k times closer. The place [u, v] of the plane stays where it is in the picture.
export const zoomAxes = (o, k, [u, v] = focusOf(o), snap = true) => withRange(o, [u - (u - o.x0) / k, u + (o.x1 - u) / k, v - (v - o.y0) / k, v + (o.y1 - v) / k], snap);
// How much one turn of the wheel changes.
export const wheelZoom = e => Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 32 : 1))) * (e.ctrlKey ? 0.006 : 0.002));
// The buttons in the corner of a picture. zoom(k) is called with 1.4 or 1/1.4, and again() shows it as at first.
export function zoomButtons(zoom, again) {
  const b = (name, text, word, run) => tip(el('button', {className: `icon ${name}`, textContent: text, onclick: run}), t(word));
  const box = el('div', {className: 'zooming'}, b('zoom-out', '−', 'zoomOut', () => zoom(1 / 1.4)), b('zoom-fit', '1 : 1', 'zoomBack', again), b('zoom-in', '+', 'zoomIn', () => zoom(1.4)));
  return {box, show: changed => { box.children[1].hidden = !changed; }};
}
