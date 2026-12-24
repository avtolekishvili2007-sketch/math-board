// Finding, moving, turning and resizing objects. Pure geometry, no screen.
import {boxOf, outline, touched, solidParts, letterSize, letterPlace, textSize} from './draw.js';
import {nearestOnSide, dist, sidesOf, spotsOf, crossings} from './recognise.js';
import {axesLines} from './axes.js';

/* ---------- changing an object: every change gives a new one ---------- */
// A movement is x' = a·x − b·y + e, y' = b·x + a·y + f: it turns, resizes and shifts.
export const shift = (dx, dy) => ({a: 1, b: 0, e: dx, f: dy});
export function turnAndResize([cx, cy], angle, scale) {
  const a = scale * Math.cos(angle), b = scale * Math.sin(angle);
  return {a, b, e: cx - a * cx + b * cy, f: cy - b * cx - a * cy};
}
const fine = v => Math.round(v * 20) / 20;
// How a measured length is written, and the same text with another length, around the same middle.
export const lengthText = (long, unit) => String(Math.max(0.1, Math.round(long / unit * 10) / 10));
export function withLong(o, long) {
  const next = {...o, long, text: lengthText(long, o.unit)}, d = next.text === o.text ? 0 : (textSize(o).w - textSize(next).w) / 2;
  return {...next, x: o.x + d * Math.cos(o.angle), y: o.y + d * Math.sin(o.angle)};
}
export function transform(o, {a, b, e, f}) {
  const at = ([x, y]) => [a * x - b * y + e, b * x + a * y + f], scale = Math.hypot(a, b), angle = Math.atan2(b, a);
  if (o.type === 'stroke') return {...o, size: o.size * scale, points: o.points.map(p => [...at(p).map(fine), p[2]])};
  if (o.type === 'text' || o.type === 'formula') { const [x, y] = at([o.x, o.y]), next = {...o, x, y, font: o.font * scale, angle: o.angle + angle}; return o.long && Math.abs(scale - 1) > 1e-9 ? withLong(next, o.long * scale) : next; }
  if (o.type === 'image') { const [x, y] = at([o.x, o.y]); return {...o, x, y, w: o.w * scale, h: o.h * scale, angle: o.angle + angle}; }
  if (o.type === 'solid') { const [x, y] = at([o.x, o.y]); return {...o, x, y, scale: o.scale * scale, angle: o.angle + angle}; }
  if (o.type === 'space') { const [x, y] = at([o.x, o.y]); return {...o, x, y, scale: o.scale * scale}; }
  if (o.type === 'axes') { const [x, y] = at([o.x, o.y]); return {...o, x, y, gap: o.gap * scale}; } // axes never turn
  if (o.type === 'mark') return {...o, at: at(o.at), parts: o.parts.map(part => part.map(at))};
  if (o.kind === 'arc') return {...o, c: at(o.c), r: o.r * scale, from: o.from + angle};
  if (o.kind === 'ellipse') return {...o, c: at(o.c), rx: o.rx * scale, ry: o.ry * scale, angle: o.name === 'circle' ? 0 : o.angle + angle};
  return {...o, pts: o.pts.map(at)};
}

/* ---------- finding objects ---------- */
export function inside([x, y], ring) {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) is = !is;
  }
  return is;
}
// The object at a point: the top line there, or else the smallest shape around it.
export function objectAt(objects, p, reach) {
  // Beside a word, the line that is also near is meant and not the word.
  const near = touched(objects, p, p, reach), hit = near.findLast(o => o.type !== 'text' || inside(p, outline(o))) ?? near.at(-1);
  if (hit) return hit;
  const area = o => { const b = boxOf(o); return (b.x1 - b.x0) * (b.y1 - b.y0); };
  const shape = objects.filter(o => o.type === 'shape' && (o.kind === 'polygon' || o.kind === 'ellipse') && inside(p, outline(o))).sort((a, b) => area(a) - area(b))[0];
  const pictures = objects.filter(o => ['image', 'solid', 'axes', 'space'].includes(o.type) && inside(p, outline(o)));
  return shape ?? pictures.findLast(o => !o.locked) ?? pictures.at(-1);
}
// Objects that lie mostly inside a loop.
export const inLoop = (objects, loop) => objects.filter(o => { if (o.locked) return false; const line = outline(o); return line.filter(p => inside(p, loop)).length >= line.length * 0.6; });
export function boxAround(objects) {
  const all = objects.map(boxOf);
  return all.length ? {x0: Math.min(...all.map(b => b.x0)), y0: Math.min(...all.map(b => b.y0)), x1: Math.max(...all.map(b => b.x1)), y1: Math.max(...all.map(b => b.y1))} : null;
}
// Where a dragged corner or a circle's centre jumps to: a corner, a middle or a side.
export function snapPoint(p, shapes, reach) {
  const closest = list => list.map(q => [dist(p, q), q]).filter(([d]) => d < reach).sort((a, b) => a[0] - b[0])[0]?.[1];
  const sides = shapes.filter(s => !s.soft).flatMap(sidesOf);
  return closest(shapes.flatMap(s => spotsOf(s, p))) ?? closest(crossings(shapes, p, reach)) ?? closest(sides.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) ?? closest(sides.map(([a, b]) => nearestOnSide(p, a, b))) ?? p;
}
// Makes a line exactly level or upright when its free end is close to that.
export function level([x, y], [ax, ay], degrees = 3) {
  const dx = Math.abs(x - ax), dy = Math.abs(y - ay), slope = Math.tan(degrees * Math.PI / 180);
  return dy < dx * slope ? [x, ay] : dx < dy * slope ? [ax, y] : [x, y];
}
// The largest size at which an object fits on the page, in the middle.
export function fillPage(o, {w, h}) {
  const b = boxOf(o), k = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0)), c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  return transform(transform(o, turnAndResize(c, 0, k)), shift(w / 2 - c[0], h / 2 - c[1]));
}
// A solid's lines can hold marks and other lines, like the lines of a flat drawing.
export const linesOf = o => o.type === 'shape' ? [o] : o.type === 'axes' ? axesLines(o) : o.type === 'solid' ? [...solidParts(o).lines.filter(l => !l.pts).map(l => ({kind: 'line', name: 'line', pts: [l.a, l.b]})), {kind: 'points', pts: solidParts(o).dots}] : [];
// Turns a solid into separate lines, shading and letters.
export function takeApart(o, newId) {
  const {fills, lines, letters} = solidParts(o), font = letterSize(o), look = (type, color) => ({id: newId(), type, color: color ?? o.color});
  return [...fills.map(f => ({...look('shape', f.color), size: 0.5, kind: 'polygon', name: 'polygon', pts: f.ring, fill: true})),
    ...lines.map(l => ({...look('shape', l.color), size: o.size, kind: l.pts ? 'path' : 'line', name: l.pts ? 'curve' : 'line', pts: l.pts ?? [l.a, l.b], ...(l.dash && {dash: true})})),
    ...letters.map(l => { const made = {...look('text'), x: 0, y: 0, text: l.text, font, angle: 0}, {w, h} = textSize(made), [x, y] = letterPlace(o, l); return {...made, x: x - w / 2, y: y - h / 2}; })];
}
