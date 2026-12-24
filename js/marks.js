// Works out where an angle, right-angle, equal-side or parallel mark goes.
import {nearestOnSide, dist, sidesOf} from './recognise.js';

const add = (p, dir, k) => [p[0] + dir[0] * k, p[1] + dir[1] * k];
const angleOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), TURN = 2 * Math.PI, positive = a => (a % TURN + TURN) % TURN;
const pointAt = (c, a, r) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
export function meeting([a, b], [c, d]) {
  const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1], k = x1 * y2 - y1 * x2;
  if (Math.abs(k) < 1e-6) return null;
  const s = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / k, u = ((c[0] - a[0]) * y1 - (c[1] - a[1]) * x1) / k;
  return s > -0.001 && s < 1.001 && u > -0.001 && u < 1.001 ? [a[0] + s * x1, a[1] + s * y1] : null;
}
const cornersOn = sides => { const out = sides.flat(); sides.forEach((s, i) => { for (const other of sides.slice(i + 1)) { const p = meeting(s, other); if (p) out.push(p); } }); return out; };

// kind: 'angle' or 'right' (inside a corner), 'tick' or 'along' (on a side).
export function findMark(p, shapes, kind, count, reach) {
  const sides = shapes.flatMap(sidesOf).filter(([a, b]) => dist(a, b) > 1 && dist(nearestOnSide(p, a, b), p) < reach);
  return kind === 'angle' || kind === 'right' ? inCorner(p, sides, kind, count, reach) : onSide(p, sides, kind, count);
}
// The mark in the corner v, between two sides {angle, long}; size is the angle from the first to the second.
export function cornerMark(v, from, to, size, square, count) {
  const least = Math.min(from.long, to.long), at = pointAt(v, from.angle + size / 2, 12);
  if (square) { const s = Math.min(26, least * 0.35), a = pointAt(v, from.angle, s), b = pointAt(v, to.angle, s); return {name: 'right', at, parts: [[a, [a[0] + b[0] - v[0], a[1] + b[1] - v[1]], b]]}; }
  // Narrow angles get a longer arc, so it can be seen between the sides.
  const r = Math.min(Math.max(36, 20 / size), least * 0.5);
  return {name: 'angle', at, parts: Array.from({length: count}, (_, k) => Array.from({length: 25}, (_, j) => pointAt(v, from.angle + size * j / 24, r + k * Math.min(8, r * 0.25))))};
}
function inCorner(p, sides, kind, count, reach) {
  for (const v of cornersOn(sides).filter(c => dist(c, p) < reach && dist(c, p) > 0.5).sort((a, b) => dist(a, p) - dist(b, p))) {
    const arms = [];
    for (const [a, b] of sides) if (dist(nearestOnSide(v, a, b), v) < 1) for (const end of [a, b]) if (dist(end, v) > 2) {
      const angle = positive(angleOf(v, end)), long = dist(end, v), twin = arms.find(r => Math.abs(positive(r.angle - angle + 1) - 1) < 0.02);
      if (twin) twin.long = Math.max(twin.long, long); else arms.push({angle, long});
    }
    if (arms.length < 2) continue;
    arms.sort((a, b) => a.angle - b.angle);
    const mine = positive(angleOf(v, p));
    let i = arms.findLastIndex(r => r.angle <= mine); if (i < 0) i = arms.length - 1;
    let from = arms[i], to = arms[(i + 1) % arms.length], size = positive(to.angle - from.angle);
    if (size > Math.PI + 0.01 && arms.length === 2) { [from, to] = [to, from]; size = TURN - size; }
    if (size > Math.PI - 0.01) continue;
    return cornerMark(v, from, to, size, kind === 'right' || (count === 1 && Math.abs(size - Math.PI / 2) < 0.002), count);
  }
  return null;
}
function onSide(p, sides, kind, count) {
  const near = sides.map(side => ({side, d: dist(nearestOnSide(p, ...side), p)})).sort((a, b) => a.d - b.d)[0];
  if (!near) return null;
  // A side can be cut by a median or a height: its pieces have middles of their own.
  const [a, b] = near.side, long = dist(a, b), dir = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const cuts = [...new Set([0, long, ...cornersOn(sides).filter(c => dist(nearestOnSide(c, a, b), c) < 1).map(c => Math.round(dist(a, c)))])].sort((x, y) => x - y).filter((c, i, all) => !i || c - all[i - 1] > 3);
  const mine = dist(a, nearestOnSide(p, a, b)), middles = [long / 2, ...cuts.slice(1).map((c, i) => (c + cuts[i]) / 2)];
  const at = add(a, dir, middles.sort((x, y) => Math.abs(x - mine) - Math.abs(y - mine))[0]);
  return sideMark(at, near.side, kind, count);
}
// The strokes or arrows across a side, around the point at.
export function sideMark(at, [a, b], kind, count) {
  const long = dist(a, b), dir = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], across = [-dir[1], dir[0]];
  const spread = Array.from({length: count}, (_, i) => add(at, dir, (i - (count - 1) / 2) * 9));
  // Parallel marks always point the same way, whichever way the side was drawn.
  const way = dir[0] < -1e-6 || (Math.abs(dir[0]) <= 1e-6 && dir[1] > 0) ? -1 : 1;
  return {name: kind, at, parts: spread.map(c => kind === 'tick' ? [add(c, across, -11), add(c, across, 11)] : [add(add(c, dir, -5 * way), across, -9), add(c, dir, 5 * way), add(add(c, dir, -5 * way), across, 9)])};
}
