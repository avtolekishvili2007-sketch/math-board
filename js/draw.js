// Turns pages and objects into pixels, and answers "what is under the eraser?"
import {getStroke} from './vendor/perfect-freehand.js';

export function isDark(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.3;
}
export const inkFor = bg => isDark(bg) ? '#ffffff' : '#111827';
export const realColour = (colour, bg) => colour === 'ink' ? inkFor(bg) : colour;

export function strokePath(s, finished = true) {
  const pts = getStroke(s.points, {size: s.size, thinning: s.pressure ? 0.65 : 0, smoothing: 0.5, streamline: 0.3, simulatePressure: false, last: finished});
  const path = new Path2D();
  if (!pts.length) return path;
  path.moveTo((pts[0][0] + pts.at(-1)[0]) / 2, (pts[0][1] + pts.at(-1)[1]) / 2);
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); });
  path.closePath();
  return path;
}
const paths = new WeakMap(), boxes = new WeakMap();
const cached = (map, key, make) => { let v = map.get(key); if (!v) map.set(key, v = make(key)); return v; };

export function drawStroke(ctx, s, bg, finished = true) {
  ctx.fillStyle = realColour(s.color, bg);
  ctx.globalAlpha = s.tool === 'marker' ? 0.35 : 1;
  ctx.fill(finished ? cached(paths, s, o => strokePath(o)) : strokePath(s, false));
  ctx.globalAlpha = 1;
}
function shapePath(s) {
  const path = new Path2D();
  if (s.kind === 'ellipse') path.ellipse(...s.c, s.rx, s.ry, s.angle, 0, 2 * Math.PI);
  else { s.pts.forEach((p, i) => i ? path.lineTo(...p) : path.moveTo(...p)); if (s.kind === 'polygon') path.closePath(); }
  return path;
}
export function drawShape(ctx, s, bg) {
  ctx.strokeStyle = realColour(s.color, bg); ctx.lineWidth = s.size; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke(cached(paths, s, shapePath));
}
// The points along an object's line, for the eraser and for finding its place.
const outlines = new WeakMap();
export const outline = o => cached(outlines, o, s => {
  if (s.type === 'stroke') return s.points;
  if (s.kind === 'polygon') return [...s.pts, s.pts[0]];
  if (s.kind !== 'ellipse') return s.pts;
  return Array.from({length: 73}, (_, i) => {
    const a = i / 72 * 2 * Math.PI, x = s.rx * Math.cos(a), y = s.ry * Math.sin(a);
    return [s.c[0] + x * Math.cos(s.angle) - y * Math.sin(s.angle), s.c[1] + x * Math.sin(s.angle) + y * Math.cos(s.angle)];
  });
});
function drawPaper(ctx, {w, h, paper}) {
  ctx.fillStyle = paper.bg;
  ctx.fillRect(0, 0, w, h);
  if (paper.style === 'blank') return;
  const {gap} = paper;
  ctx.beginPath();
  if (paper.style === 'dots') {
    for (let y = gap; y < h; y += gap) for (let x = gap; x < w; x += gap) { ctx.moveTo(x + 2.2, y); ctx.arc(x, y, 2.2, 0, 7); }
    ctx.fillStyle = paper.color; ctx.fill();
    return;
  }
  for (let y = gap; y < h; y += gap) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  if (paper.style === 'squares') for (let x = gap; x < w; x += gap) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  ctx.strokeStyle = paper.color; ctx.lineWidth = 1.2; ctx.stroke();
}
// ctx must already be scaled so that one unit is one page unit.
export function drawPage(ctx, page) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, page.w, page.h); ctx.clip();
  drawPaper(ctx, page);
  for (const o of page.objects) (o.type === 'shape' ? drawShape : drawStroke)(ctx, o, page.paper.bg);
  ctx.restore();
}
export const boxOf = o => cached(boxes, o, measure);
function measure(s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of outline(s)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return {x0, y0, x1, y1};
}
function pointToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}
// Objects touched by an eraser of radius r moving from a to b.
export function touched(objects, a, b, r) {
  return objects.filter(s => {
    const reach = r + s.size / 2, box = boxOf(s), points = outline(s);
    if (Math.max(a[0], b[0]) < box.x0 - reach || Math.min(a[0], b[0]) > box.x1 + reach || Math.max(a[1], b[1]) < box.y0 - reach || Math.min(a[1], b[1]) > box.y1 + reach) return false;
    return points.some((p, i) => {
      const q = points[i + 1] ?? p;
      return pointToSegment(p, a, b) <= reach || pointToSegment(a, p, q) <= reach || pointToSegment(b, p, q) <= reach || (p !== q && a !== b && segmentsCross(a, b, p, q));
    });
  });
}
