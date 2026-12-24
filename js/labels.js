// Letters at the corners and lengths beside the sides of a shape. Each is an ordinary
// text object that also knows its shape: label is 'letter' or 'length', of is the shape's id.
// A length that was measured also keeps long and unit, both in page units.
import {boxOf, textSize, solidParts} from './draw.js';
import {dist, sidesOf} from './recognise.js';
import {inside, lengthText} from './edit.js';
import {axesOutline} from './axes.js';

// I, J and O are left out: they are easily read as 1 and 0, and O is kept for centres.
const NAMES = [...'ABCDEFGHKLMNPQRST'], LOW = '₀₁₂₃₄₅₆₇₈₉', LETTER = /^[A-Z][₀-₉′']*$/;
export const canLabel = o => o.type === 'shape' && !!o.pts && o.pts.length <= 12 && !(o.fill && o.size < 1);
export const labelsOf = (objects, ids, kind) => objects.filter(o => ids.has(o.of) && (!kind || o.label === kind));

const areaOf = pts => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
// As in textbooks: A is at the lower left, and the others follow clockwise. A line starts at its left end.
function inOrder({kind, pts}) {
  const all = pts.map((_, i) => i);
  if (kind !== 'polygon') return pts[0][0] > pts.at(-1)[0] + 1 ? all.reverse() : all;
  const first = all.reduce((best, i) => pts[i][0] - pts[i][1] < pts[best][0] - pts[best][1] - 1 ? i : best, 0), way = areaOf(pts) > 0 ? 1 : pts.length - 1;
  return all.map(i => (first + i * way) % pts.length);
}
const middleOf = o => { const b = boxOf(o); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
const lettersOn = objects => objects.filter(o => o.type === 'text' && LETTER.test(o.text.trim()));
// The letters that nothing on the page has yet.
export function* freeLetters(objects) {
  const used = new Set([...lettersOn(objects).map(o => o.text.trim()), ...objects.filter(o => o.type === 'solid').flatMap(o => solidParts(o).letters.map(l => l.text))]);
  for (let n = 0; ; n++) for (const l of NAMES) { const name = l + (n ? [...String(n)].map(d => LOW[d]).join('') : ''); if (!used.has(name)) yield name; }
}
// The way out of a corner, away from both of its sides.
function outward({kind, pts}, i) {
  const n = pts.length, next = kind === 'polygon' ? [(i + n - 1) % n, (i + 1) % n] : [i - 1, i + 1].filter(k => k >= 0 && k < n), p = pts[i];
  const ways = next.map(k => { const d = dist(p, pts[k]) || 1; return [(pts[k][0] - p[0]) / d, (pts[k][1] - p[1]) / d]; }), sum = ways.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]), long = Math.hypot(...sum);
  if (long < 1e-3) return [ways[0][1], -ways[0][0]];
  const out = [-sum[0] / long, -sum[1] / long];
  // The inner corner of a star points the other way.
  return kind === 'polygon' && inside([p[0] + out[0] * 0.5, p[1] + out[1] * 0.5], pts) ? [-out[0], -out[1]] : out;
}
// The unit of the drawing: one step of the axes around it, or one square of the paper. The ruler has the same.
export function unitFor({pts}, {w, h, paper, back, objects}) {
  const axes = objects.findLast(o => o.type === 'axes' && Math.abs(o.sx - o.sy) < 1e-9 && pts.every(p => inside(p, axesOutline(o))));
  return axes ? axes.gap / axes.sx : back || paper.style === 'blank' ? Math.min(w, h) * 40 / 900 : paper.gap;
}
// The new letters or lengths of a shape on a page. A corner that has a letter keeps it.
export function makeLabels(shape, page, kind, newId) {
  const {objects} = page, sides = sidesOf(shape), least = Math.min(...sides.map(s => dist(...s)));
  const font = Math.round(Math.max(18, Math.min(kind === 'letter' ? 36 : 30, least * 0.28))), base = {type: 'text', label: kind, of: shape.id, font, angle: 0, color: shape.color};
  const put = (text, at, [dx, dy], gap, more) => {
    const o = {...base, id: newId(), text, x: 0, y: 0, ...more}, {w, h} = textSize(o), far = (Math.abs(dx) * w + Math.abs(dy) * font * 0.78) / 2 + gap + shape.size / 2, keep = (v, most) => Math.max(2, Math.min(most - 2, v));
    return {...o, x: keep(at[0] + dx * far - w / 2, page.w - w), y: keep(at[1] + dy * far - h / 2, page.h - h)};
  };
  if (kind === 'letter') {
    const names = freeLetters(objects), have = lettersOn(objects);
    return inOrder(shape).filter(i => !have.some(o => dist(middleOf(o), shape.pts[i]) < o.font * 1.4)).map(i => put(names.next().value, shape.pts[i], outward(shape, i), 7));
  }
  const unit = unitFor(shape, page), marks = objects.filter(o => o.type === 'mark' && ['tick', 'along'].includes(o.name));
  return sides.filter(s => dist(...s) > 4).map(([a, b]) => {
    const long = dist(a, b), at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let out = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
    if (shape.kind === 'polygon' ? inside([at[0] + out[0] * 0.5, at[1] + out[1] * 0.5], shape.pts) : out[1] > 0.02 || (Math.abs(out[1]) <= 0.02 && out[0] < 0)) out = [-out[0], -out[1]];
    return put(lengthText(long, unit), at, out, marks.some(m => dist(m.at, at) < 6) ? 20 : 7, {long, unit});
  });
}
// Copies that lie on a page with the same letters get the next free ones.
export function freshLetters(added, objects) {
  const taken = new Set(lettersOn(objects).map(o => o.text.trim())), again = added.filter(o => o.label === 'letter' && taken.has(o.text.trim())).sort((a, b) => a.text < b.text ? -1 : 1);
  const names = freeLetters([...objects, ...added.filter(o => !again.includes(o))]), next = new Map(again.map(o => [o, names.next().value]));
  return added.map(o => next.has(o) ? {...o, text: next.get(o)} : o);
}
