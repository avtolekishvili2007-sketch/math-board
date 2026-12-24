// The fine eraser: takes away only the part of a line that it touches.
import {outline} from './draw.js';
import {dist, nearestOnSide, arcPoint} from './recognise.js';

const LEAST = 1.5, TURN = 2 * Math.PI, positive = a => (a % TURN + TURN) % TURN;
const between = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
// Which part of the segment p–q lies nearer than r to the eraser's way a–b.
// That area is convex, so there is at most one such part.
function covered(p, q, a, b, r) {
  const f = t => { const s = between(p, q, t); return dist(s, nearestOnSide(s, a, b)) - r; }, start = f(0), end = f(1);
  if (start > dist(p, q)) return null;
  let low = 0;
  if (start >= 0 && end < 0) low = 1;
  else if (start >= 0) {
    let x = 0, y = 1;
    for (let i = 0; i < 40; i++) { const m = x + (y - x) / 3, n = y - (y - x) / 3; if (f(m) < f(n)) y = n; else x = m; }
    low = (x + y) / 2; if (f(low) >= 0) return null;
  }
  const edge = (out, within) => { for (let i = 0; i < 30; i++) { const m = (out + within) / 2; if (f(m) < 0) within = m; else out = m; } return out; };
  return [start < 0 ? 0 : edge(0, low), end < 0 ? 1 : edge(1, low)];
}
// The pieces of a line of points that are left. A closed line may begin anywhere.
export function pieces(points, a, b, r, closed) {
  const out = [];
  let now = dist(points[0], nearestOnSide(points[0], a, b)) < r ? null : [points[0]];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], gone = covered(p, q, a, b, r);
    if (!gone) { now ? now.push(q) : now = [p, q]; continue; }
    if (gone[0] > 0) { (now ??= [p]).push(between(p, q, gone[0])); }
    if (now) out.push(now);
    now = gone[1] < 1 ? [between(p, q, gone[1]), q] : null;
  }
  if (now) out.push(now);
  if (closed && out.length > 1 && dist(out[0][0], points[0]) < 1e-9 && dist(out.at(-1).at(-1), points[0]) < 1e-9) out[0] = [...out.pop(), ...out[0].slice(1)];
  return out.filter(line => line.reduce((sum, p, i) => i ? sum + dist(p, line[i - 1]) : 0, 0) > LEAST);
}
const isCircle = o => o.kind === 'ellipse' && Math.abs(o.rx - o.ry) < 1e-6;
// What is left of a touched object: nothing, or new objects in its place.
export function cut(o, a, b, r, newId) {
  // Shading, marks, text and formulas go as a whole.
  if (o.type !== 'stroke' && (o.type !== 'shape' || (o.fill && o.size < 1))) return [];
  const reach = r + o.size / 2, closed = o.kind === 'polygon' || o.kind === 'ellipse';
  const points = isCircle(o) ? Array.from({length: 361}, (_, i) => arcPoint({c: o.c, r: o.rx, from: 0, sweep: TURN}, i / 360)) : o.kind === 'arc' ? Array.from({length: 361}, (_, i) => arcPoint(o, i / 360)) : outline(o);
  const left = pieces(points, a, b, reach, closed);
  if (left.length === 1 && left[0].length === points.length && !closed && left[0].every((p, i) => p === points[i])) return [o];
  const fine = v => Math.round(v * 20) / 20;
  return left.map(line => {
    const {fill, heads, ...look} = o, piece = {...look, id: newId()};
    if (o.type === 'stroke') return {...piece, points: line.map(([x, y, force]) => [fine(x), fine(y), force])};
    if (isCircle(o) || o.kind === 'arc') {
      const c = o.c, way = o.sweep < 0 ? -1 : 1, [from, to] = [line[0], line.at(-1)].map(p => Math.atan2(p[1] - c[1], p[0] - c[0]));
      const {rx, ry, angle, ...rest} = piece; return {...rest, kind: 'arc', name: 'arc', c, r: o.r ?? o.rx, from, sweep: way * positive((to - from) * way)};
    }
    if (o.kind === 'line') {
      // An arrowhead stays on the piece that still has that end.
      const [first, last] = [line[0] === points[0], line.at(-1) === points[1]], tail = heads > 1 && first, tip = heads && last;
      return {...piece, pts: tail && !tip ? [line[1], line[0]] : line, ...((tail || tip) && {heads: tail && tip ? 2 : 1})};
    }
    return {...piece, kind: line.length === 2 ? 'line' : 'path', name: line.length === 2 ? 'line' : 'path', pts: line};
  });
}
