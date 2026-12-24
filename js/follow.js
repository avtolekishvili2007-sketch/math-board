// Marks and letters that belong to a shape go where the shape goes.
// What belongs to it is seen from where things lie, so older lessons work too.
import {boxOf, outline, textSize} from './draw.js';
import {dist, nearestOnSide, sidesOf} from './recognise.js';
import {linesOf, inside, transform, shift, boxAround, withLong} from './edit.js';
import {cornerMark, sideMark, meeting} from './marks.js';

const ON = 1.5, HAND = {gap: 30, w: 170, h: 100, near: 26}; // in page units
const angleOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), turnOf = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const spin = ([x, y], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
const between = ([a, b], t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const straight = o => linesOf(o).filter(l => !l.near && l.pts).flatMap(sidesOf);

/* ---------- marks ---------- */
// The corner a mark sits in and the directions of its two sides.
function cornerOf({name, parts: [p]}) {
  if (name === 'right') { const v = [p[0][0] + p[2][0] - p[1][0], p[0][1] + p[2][1] - p[1][1]]; return {v, ways: [angleOf(v, p[0]), angleOf(v, p[2])]}; }
  const [a, b, c] = [p[0], p[p.length >> 1], p.at(-1)], k = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(k) < 1e-9) return null;
  const [A, B, C] = [a, b, c].map(q => q[0] ** 2 + q[1] ** 2);
  const v = [(A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / k, (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / k];
  return {v, ways: [angleOf(v, a), angleOf(v, c)]};
}
// The side that runs from v in a direction. The moving shapes come first.
function armAt(v, way, sides) {
  for (const s of sides) if (dist(nearestOnSide(v, ...s.side), v) < ON) for (const end of [0, 1]) if (dist(v, s.side[end]) > 2 && Math.abs(turnOf(way, angleOf(v, s.side[end]))) < 0.04) return {...s, end, t: dist(v, s.side[1 - end]) < ON ? 1 - end : dist(s.side[0], v) / dist(...s.side)};
  return null;
}
function ownerOfMark(mark, sides) {
  if (['angle', 'right'].includes(mark.name)) {
    const corner = cornerOf(mark), arms = corner?.ways.map(way => armAt(corner.v, way, sides));
    return arms?.every(Boolean) && arms.some(a => a.owner >= 0) ? {mark, arms, square: mark.name === 'right' && Math.abs(Math.abs(turnOf(...corner.ways)) - Math.PI / 2) < 0.009} : null;
  }
  const [p] = mark.parts, way = mark.name === 'tick' ? angleOf(p[0], p[1]) + Math.PI / 2 : angleOf([(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2], p[1]);
  const on = sides.find(({owner, side}) => owner >= 0 && dist(nearestOnSide(mark.at, ...side), mark.at) < ON && Math.abs(Math.sin(angleOf(...side) - way)) < 0.05);
  return on ? {mark, on: {...on, t: dist(on.side[0], mark.at) / dist(...on.side)}} : null;
}
function markAfter({mark, arms, on, square}, to, by) {
  const all = arms ?? [on], now = all.map(a => a.owner < 0 ? a.side : to[a.owner][a.i]);
  if (now.some(s => !s || dist(...s) < 1)) return mark;
  if (now.every((s, i) => s.every((p, k) => dist(p, all[i].side[k]) < 1e-6))) return mark;
  if (by && Math.abs(Math.hypot(by.a, by.b) - 1) < 1e-9 && all.every(a => a.owner >= 0)) return transform(mark, by);
  if (on) return {...mark, ...sideMark(between(now[0], on.t), now[0], mark.name, mark.parts.length)};
  const ends = now.map((s, i) => between(s, arms[i].t)), v = dist(...ends) < ON ? ends[0] : arms.some(a => a.t > 0 && a.t < 1) ? meeting(...now) : null;
  if (!v) return mark; // the sides came apart, so the corner is gone
  const [a, b] = now.map((s, i) => ({angle: angleOf(v, s[arms[i].end]), long: dist(v, s[arms[i].end])}));
  if (Math.min(a.long, b.long) < 4) return mark;
  // A square mark is only right for a right angle.
  const size = Math.abs(turnOf(a.angle, b.angle)), right = Math.abs(size - Math.PI / 2) < (mark.name === 'right' ? 0.009 : 0.002);
  return {...mark, ...cornerMark(v, ...(turnOf(a.angle, b.angle) > 0 ? [a, b] : [b, a]), size, mark.name === 'right' ? !square || right : right && mark.parts.length === 1, mark.parts.length)};
}

/* ---------- letters, typed or written by hand ---------- */
const middleOf = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
const gapOf = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
// Something short: a letter, a length, an angle. A line of working is not.
const isShort = o => { const b = boxOf(o); return o.type === 'text' ? textSize(o).lines.length === 1 && textSize(o).w <= 7 * o.font : b.x1 - b.x0 <= 7 * o.font && b.y1 - b.y0 <= 3 * o.font; };
function labelsNear(area, others) {
  const out = others.filter(o => (o.type === 'text' || o.type === 'formula') && !o.locked && isShort(o)).map(o => ({objects: [o], near: o.font * 0.6}));
  const ink = others.filter(o => o.type === 'stroke' && o.tool !== 'marker'), seen = new Set();
  for (const first of ink) {
    if (seen.has(first) || gapOf(boxOf(first), area) > HAND.near) continue;
    // Strokes close together are one word. A long word or a line of working stays.
    const word = [first], big = () => { const b = boxAround(word); return b.x1 - b.x0 > HAND.w || b.y1 - b.y0 > HAND.h; };
    let whole = !big();
    for (let i = 0; whole && i < word.length; i++) for (const o of ink) if (!word.includes(o) && gapOf(boxOf(o), boxOf(word[i])) < HAND.gap) { word.push(o); if (big()) { whole = false; break; } }
    word.forEach(o => seen.add(o)); if (whole) out.push({objects: word, near: HAND.near, hand: true});
  }
  return out.map(l => ({...l, box: boxAround(l.objects)}));
}
const canOwn = o => o.type === 'shape' && !(o.fill && o.size < 1) || o.type === 'solid';
const edges = o => { const s = straight(o); if (s.length) return s; const line = outline(o); return line.slice(1).map((p, i) => [line[i], p]); };
const hits = ([a, b], {x0, y0, x1, y1}) => inside(a, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) || [[[x0, y0], [x1, y1]], [[x1, y0], [x0, y1]]].some(d => meeting([a, b], d));
function closeness({box, near, hand}, o) {
  if (gapOf(box, boxOf(o)) > near) return Infinity;
  const {x0, y0, x1, y1} = box, c = middleOf(box), spots = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [c[0], y0], [c[0], y1], [x0, c[1]], [x1, c[1]]], lines = edges(o);
  const d = Math.min(...lines.map(s => hits(s, box) ? 0 : Math.min(...spots.map(p => dist(p, nearestOnSide(p, ...s))), ...s.map(p => Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(y0 - p[1], 0, p[1] - y1))))));
  if (d <= near) return d;
  const b = boxOf(o); return !hand && (o.type === 'solid' || ['polygon', 'ellipse'].includes(o.kind)) && inside(c, outline(o)) ? 1000 + (b.x1 - b.x0) * (b.y1 - b.y0) : Infinity;
}
// How a letter holds on to its shape: at a corner, at a side, or in the middle.
function holdOf(label, o) {
  const [{label: kind, long}] = label.objects;
  const c = middleOf(label.box), {box} = label, reach = Math.max(48, 0.75 * Math.hypot(box.x1 - box.x0, box.y1 - box.y0) + 20), close = closeness(label, o) < 1000;
  const corner = o.pts && o.pts.length <= 12 && (close || kind) && o.pts.map((p, i) => ({i, d: dist(p, c)})).sort((a, b) => a.d - b.d)[0];
  if (corner && kind !== 'length' && (corner.d < reach || kind === 'letter')) return {c, corner: corner.i, spot: o.pts[corner.i]};
  if (!close && !kind) return {c};
  const side = edges(o).map((s, i) => { const spot = nearestOnSide(c, ...s); return {i, spot, d: dist(spot, c), t: dist(s[0], spot) / (dist(...s) || 1), right: !long || Math.abs(dist(...s) - long) < 0.5}; }).sort((a, b) => b.right - a.right || a.d - b.d)[0];
  return {c, side: side.i, spot: side.spot, t: side.t, measures: !!long && side.right};
}
const areaOf = pts => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
const meanOf = pts => [0, 1].map(k => pts.reduce((sum, p) => sum + p[k], 0) / pts.length);
// The direction that halves a corner, or that leads away from the end of a line.
function halfWay(o, i) {
  const n = o.pts.length, next = o.kind === 'polygon' ? [(i + n - 1) % n, (i + 1) % n] : [i - 1, i + 1].filter(k => k >= 0 && k < n);
  const ways = next.map(k => { const d = dist(o.pts[i], o.pts[k]) || 1; return [(o.pts[k][0] - o.pts[i][0]) / d, (o.pts[k][1] - o.pts[i][1]) / d]; }), sum = ways.reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
  return Math.hypot(...sum) > 1e-3 ? Math.atan2(sum[1], sum[0]) : Math.atan2(ways[0][0], -ways[0][1]);
}
// A wide word needs more room beside a line than above it. The free space between them stays the same.
function roomFor([x, y], [u, v], {x0, y0, x1, y1}) {
  const before = Math.hypot(x, y), after = Math.hypot(u, v), half = (a, b, d) => (Math.abs(a) * (x1 - x0) + Math.abs(b) * (y1 - y0)) / 2 / d;
  if (before < 1 || before < half(x, y, before) * 0.6) return [u, v];
  const k = Math.max(before * 0.5, before - half(x, y, before) + half(u, v, after)) / after; return [u * k, v * k];
}
function placeAfter({c, corner, side, spot, t}, was, is, by, box) {
  const from = spot && [c[0] - spot[0], c[1] - spot[1]];
  if (by) {
    const go = ([x, y]) => [by.a * x - by.b * y + by.e, by.b * x + by.a * y + by.f];
    if (!spot) return go(c);
    const [x, y] = go(spot), off = roomFor(from, spin(from, Math.atan2(by.b, by.a)), box); return [x + off[0], y + off[1]];
  }
  if (!was.pts || was.pts.length !== is.pts?.length) return c;
  if (!spot) { const a = meanOf(was.pts), b = meanOf(is.pts); return [c[0] + b[0] - a[0], c[1] + b[1] - a[1]]; }
  const now = corner === undefined && edges(is)[side], [before, after] = now ? [angleOf(...edges(was)[side]), angleOf(...now)] : [halfWay(was, corner), halfWay(is, corner)], [x, y] = now ? between(now, t) : is.pts[corner];
  const off = spin(from, -before);
  // A triangle can be turned inside out. Its letters stay outside then.
  if (was.kind === 'polygon' && areaOf(was.pts) * areaOf(is.pts) < 0) off[1] = -off[1];
  const [dx, dy] = roomFor(from, spin(off, after), box); return [x + dx, y + dy];
}

/* ---------- together ---------- */
// Everything that belongs to the picked objects without being picked itself.
export function followers(picked, all) {
  const ids = new Set(picked.map(o => o.id)), others = all.filter(o => !ids.has(o.id)), owners = picked.filter(canOwn), area = boxAround(picked);
  const none = {from: picked, marks: [], labels: [], objects: []};
  if (!area || !picked.some(o => ['shape', 'solid', 'axes'].includes(o.type))) return none;
  const placed = others.filter(o => o.type === 'mark' && gapOf(boxOf(o), area) < 200);
  const sides = placed.length ? [...picked.flatMap((o, owner) => straight(o).map((side, i) => ({owner, i, side}))), ...others.flatMap(o => straight(o).map(side => ({owner: -1, side})))] : [];
  const marks = placed.map(m => ownerOfMark(m, sides)).filter(Boolean);
  const labels = !owners.length ? [] : labelsNear(area, others).flatMap(label => {
    // An automatic letter or length knows its shape.
    const {of, label: kind} = label.objects[0], home = kind && all.find(o => o.id === of);
    if (home) return owners.includes(home) ? [{...label, owner: picked.indexOf(home), hold: holdOf(label, home)}] : [];
    const best = list => list.map(o => ({o, d: closeness(label, o)})).sort((a, b) => a.d - b.d)[0], mine = best(owners);
    if (mine.d === Infinity || (best(others.filter(canOwn))?.d ?? Infinity) < mine.d) return [];
    return [{...label, owner: picked.indexOf(mine.o), hold: holdOf(label, mine.o)}];
  });
  return {from: picked, marks, labels, objects: [...marks.map(m => m.mark), ...labels.flatMap(l => l.objects)]};
}
// Where they go when the picked objects become others. "by" is the movement, if it is one.
export function carried({from, marks, labels}, to, by) {
  const sides = marks.length ? to.map(straight) : [];
  return [...marks.map(m => markAfter(m, sides, by)), ...labels.flatMap(({objects, owner, hold, box}) => {
    const [x, y] = placeAfter(hold, from[owner], to[owner], by, box), side = hold.measures && to[owner].pts?.length === from[owner].pts.length && edges(to[owner])[hold.side];
    return objects.map(o => { const moved = transform(o, shift(x - hold.c[0], y - hold.c[1])); return side ? withLong(moved, dist(...side)) : moved; });
  })];
}
