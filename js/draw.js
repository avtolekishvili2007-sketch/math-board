// Turns pages and objects into pixels, and answers "what is under the eraser?"
import {drawBack, drawPicture} from './pictures.js';
import {onPage} from './solid.js';
import {isRound} from './round.js';
import {drawAxes, axesOutline} from './axes.js';
import {arcPoint} from './recognise.js';
import {drawFormula, formulaSize} from './higher/formulas.js';
import {drawSpace, spaceOutline} from './higher/space.js';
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
  else if (s.kind === 'arc') path.arc(...s.c, s.r, s.from, s.from + s.sweep, s.sweep < 0);
  else { s.pts.forEach((p, i) => i ? path.lineTo(...p) : path.moveTo(...p)); if (s.kind === 'polygon') path.closePath(); }
  return path;
}
// Lines with arrows stop a little early, so that the tip stays sharp.
const headSize = s => 9 + s.size * 2.6;
function shortened(s) {
  const [a, b] = s.pts, long = Math.hypot(b[0] - a[0], b[1] - a[1]), cut = Math.min(headSize(s) * 0.7, long / 2.5) / (long || 1), d = [(b[0] - a[0]) * cut, (b[1] - a[1]) * cut];
  return {kind: 'line', pts: [s.heads > 1 ? [a[0] + d[0], a[1] + d[1]] : a, [b[0] - d[0], b[1] - d[1]]]};
}
function headPath(s) {
  const path = new Path2D(), [a, b] = s.pts, size = Math.min(headSize(s), Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
  for (const [tip, from] of s.heads > 1 ? [[b, a], [a, b]] : [[b, a]]) {
    const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    path.moveTo(...tip); for (const side of [-0.42, 0.42]) path.lineTo(tip[0] - size * Math.cos(angle + side), tip[1] - size * Math.sin(angle + side));
    path.closePath();
  }
  return path;
}
const headPaths = new WeakMap();
export function drawShape(ctx, s, bg) {
  ctx.strokeStyle = ctx.fillStyle = realColour(s.color, bg); ctx.lineWidth = s.size; ctx.lineJoin = ctx.lineCap = 'round';
  if (s.fill) { ctx.globalAlpha = 0.25; ctx.fill(cached(paths, s, shapePath)); ctx.globalAlpha = 1; }
  if (s.dash) ctx.setLineDash([8 + s.size, 8 + 2 * s.size]);
  ctx.stroke(cached(paths, s, o => shapePath(o.heads ? shortened(o) : o)));
  ctx.setLineDash([]);
  if (s.heads) ctx.fill(cached(headPaths, s, headPath));
}
function drawMark(ctx, s, bg) {
  ctx.strokeStyle = realColour(s.color, bg); ctx.lineWidth = s.size; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke(cached(paths, s, o => { const path = new Path2D(); for (const part of o.parts) part.forEach((p, i) => i ? path.lineTo(...p) : path.moveTo(...p)); return path; }));
}
/* ---------- typed text ---------- */
export const FONT = '"Segoe UI","Noto Sans","Noto Sans Georgian",system-ui,sans-serif', LINE = 1.35;
const ruler = globalThis.document?.createElement('canvas').getContext('2d'), sizes = new WeakMap();
export const textSize = o => cached(sizes, o, ({text, font}) => {
  // Measured large and scaled down, so a size never depends on the zoom.
  ruler.font = `100px ${FONT}`;
  const lines = text.split('\n'), m = ruler.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
  return {lines, w: Math.max(...lines.map(l => ruler.measureText(l).width)) * font / 100, h: lines.length * LINE * font, base: ((LINE * 100 - up - down) / 2 + up) * font / 100};
});
function drawText(ctx, o, bg) {
  const {lines, base} = textSize(o);
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle);
  ctx.font = `${o.font}px ${FONT}`; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = realColour(o.color, bg);
  lines.forEach((line, i) => ctx.fillText(line, 0, base + i * LINE * o.font));
  ctx.restore();
}
// A solid is worked out once and drawn from that, as lines and letters.
const solids = new WeakMap();
export const solidParts = o => cached(solids, o, onPage);
export const letterSize = o => Math.min(34, Math.max(12, 0.62 * o.scale * (isRound(o.figure.kind) ? o.figure.r * 1.3 : o.figure.a) + 10));
export const letterPlace = (o, l) => { const f = letterSize(o); return [l.at[0] + l.out[0] * f, l.at[1] + l.out[1] * f * 0.9]; };
function drawSolid(ctx, o, bg) {
  const {fills, lines, dots, letters} = solidParts(o), font = letterSize(o), main = realColour(o.color, bg);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = o.size;
  for (const f of fills) { ctx.beginPath(); f.ring.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.globalAlpha = f.alpha; ctx.fillStyle = realColour(f.color, bg); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const l of lines) { ctx.beginPath(); (l.pts ?? [l.a, l.b]).forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.setLineDash(l.dash ? [6 + o.size, 6 + 1.8 * o.size] : []); ctx.strokeStyle = l.color ? realColour(l.color, bg) : main; ctx.stroke(); }
  ctx.fillStyle = main;
  for (const d of dots) { ctx.beginPath(); ctx.arc(...d, o.size * 0.9 + 1.5, 0, 7); ctx.fill(); }
  ctx.font = `600 ${font}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const l of letters) ctx.fillText(l.text, ...letterPlace(o, l));
  ctx.restore();
}
export const drawObject = (ctx, o, bg) => ({axes: (c, a, b) => drawAxes(c, a, realColour(a.color, b), v => realColour(v, b), FONT, b), space: (c, a, b) => drawSpace(c, a, realColour(a.color, b) === '#ffffff' ? '#c9d2de' : a.color === 'ink' ? '#8b98ab' : a.color, inkFor(b), FONT, v => realColour(v, b), b), formula: (c, a, b) => drawFormula(c, a, realColour(a.color, b)), solid: drawSolid, image: drawPicture, shape: drawShape, mark: drawMark, text: drawText}[o.type] ?? drawStroke)(ctx, o, bg);
// The points along an object's line, for the eraser and for finding its place.
const outlines = new WeakMap();
export const outline = o => cached(outlines, o, s => {
  if (s.type === 'stroke') return s.points;
  if (s.type === 'mark') return s.parts.flat();
  if (s.type === 'axes') return axesOutline(s);
  if (s.type === 'space') return spaceOutline(s);
  if (s.kind === 'arc') return Array.from({length: 49}, (_, i) => arcPoint(s, i / 48));
  if (s.type === 'solid') {
    const {lines, letters} = solidParts(s), all = [...lines.flatMap(l => l.pts ?? [l.a, l.b]), ...letters.map(l => letterPlace(s, l))], [x, y] = [0, 1].map(i => all.map(p => p[i])), pad = letterSize(s) * 0.5;
    const [x0, x1, y0, y1] = [Math.min(...x) - pad, Math.max(...x) + pad, Math.min(...y) - pad, Math.max(...y) + pad];
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  }
  if (['text', 'image', 'formula'].includes(s.type)) {
    const {w, h} = s.type === 'image' ? s : s.type === 'formula' ? formulaSize(s) : textSize(s), c = Math.cos(s.angle), n = Math.sin(s.angle);
    return [[0, 0], [w, 0], [w, h], [0, h], [0, 0]].map(([x, y]) => [s.x + x * c - y * n, s.y + x * n + y * c]);
  }
  if (s.kind === 'polygon') return [...s.pts, s.pts[0]];
  if (s.kind !== 'ellipse') return s.pts;
  return Array.from({length: 73}, (_, i) => {
    const a = i / 72 * 2 * Math.PI, x = s.rx * Math.cos(a), y = s.ry * Math.sin(a);
    return [s.c[0] + x * Math.cos(s.angle) - y * Math.sin(s.angle), s.c[1] + x * Math.sin(s.angle) + y * Math.cos(s.angle)];
  });
});
// PDF pages are always light, so that their print can be read.
export const bgOf = ({back, paper}) => back && isDark(paper.bg) ? '#ffffff' : paper.bg;
function drawPaper(ctx, page) {
  const {w, h, paper} = page;
  ctx.fillStyle = bgOf(page);
  ctx.fillRect(0, 0, w, h);
  if (paper.style === 'blank' || page.back) return;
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
// Gives false when a PDF page or a picture is still on its way.
export function drawPage(ctx, page, hidden, look) {
  const bg = bgOf(page);
  let whole = true;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, page.w, page.h); ctx.clip();
  drawPaper(ctx, page);
  if (page.back) {
    if (bg !== '#ffffff') ctx.globalCompositeOperation = 'multiply';
    if (look?.picture) ctx.drawImage(look.picture, 0, 0, page.w, page.h); else whole = drawBack(ctx, page, look);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const o of page.objects) if (!hidden?.has(o.id) && drawObject(ctx, o, bg) === false) whole = false;
  ctx.restore();
  return whole;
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
    if (['image', 'solid', 'axes', 'space'].includes(s.type)) return false; // removed only with Select
    const reach = r + (s.size ?? 0) / 2, box = boxOf(s), points = outline(s);
    if (Math.max(a[0], b[0]) < box.x0 - reach || Math.min(a[0], b[0]) > box.x1 + reach || Math.max(a[1], b[1]) < box.y0 - reach || Math.min(a[1], b[1]) > box.y1 + reach) return false;
    if (s.type === 'text' || s.type === 'formula') return true;
    return points.some((p, i) => {
      const q = points[i + 1] ?? p;
      return pointToSegment(p, a, b) <= reach || pointToSegment(a, p, q) <= reach || pointToSegment(b, p, q) <= reach || (p !== q && a !== b && segmentsCross(a, b, p, q));
    });
  });
}
