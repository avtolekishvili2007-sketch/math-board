// Coordinate axes: where everything goes, drawing, typed points, and checking saved axes.
// {id, type: 'axes', x, y, gap, x0, x1, y0, y1, sx, sy, numbers, grid, coords, names, xName, yName, points, graphs, size, color}
// graphs: [{id, text, color, dash}], text as it was typed. names: whether formulas stand beside graphs.
// x and y are where 0 lies on the page, gap is the length of one division, sx and sy its value.
import {readFormula, readGraph, pretty} from './formula.js';
import {relationOf, relationMeetings} from './relations.js';
import {curveOf, meetings} from './graphs.js';
import {cleanFlow, drawFlow} from './flows.js';
import {cleanRegion, goodPair, levelLines, regionEdge, regionOf} from './levels.js';

const MOST = 100, tidy = v => Number(v.toPrecision(12)) || 0;
export const newAxes = {gap: 40, x0: -7, x1: 7, y0: -5, y1: 5, sx: 1, sy: 1, numbers: true, grid: true, coords: false, names: true, xName: 'x', yName: 'y', points: [], graphs: []};
// Axes made before graphs existed have none.
export const graphsOf = o => o.graphs ?? [];
// Shaded areas under graphs: {id, text, from, to, color, sum, n}. sum: 'left', 'right', 'middle' or
// 'trapezoid' draws n strips, as in a Riemann sum, instead of the area itself.
export const areasOf = o => o.areas ?? [];
export const SUMS = ['left', 'right', 'middle', 'trapezoid'];
// The strips of a sum: [x where it starts, x where it ends, height there, height there].
export function strips({text, from, to, sum, n}) {
  const {f} = readFormula(text), h = (to - from) / n, at = i => from + i * h, v = x => { const y = f(x); return Number.isNaN(y) ? 0 : y; };
  return Array.from({length: n}, (_, i) => { const [a, b] = [at(i), at(i + 1)], [p, q] = sum === 'trapezoid' ? [v(a), v(b)] : Array(2).fill(v(sum === 'left' ? a : sum === 'right' ? b : (a + b) / 2)); return [a, b, p, q]; });
}
// Arrows from zero or from a place, {name, x, y, from: [x, y], color, dash}, and a net: the plane after the matrix [a, b, c, d] has
// moved it, {m, lines, color}. The unit square of the net is shaded.
export const arrowsOf = o => o.arrows ?? [];
// Small dots, such as the terms of a sequence: [{color, list: [[x, y], …]}], and shaded strips:
// [{x0, x1, y0, y1, color}], where null reaches to the edge.
export const dotsOf = o => o.dots ?? [];
export const bandsOf = o => o.bands ?? [];
// Level lines of functions of x and y: [{text, at: [values], color, dash, thin}], and a region of the plane
// (see levels.js), {order, from, to, low, high, color, strip}. strip: where its inner range is shown.
export const levelsOf = o => o.levels ?? [];
// Pictures of differential equations stand in flow: see flows.js.
// Points outside the picture are kept, but not drawn: the picture may be made to reach them again.
export const shown = o => o.points.filter(p => p.x >= o.x0 - 1e-9 && p.x <= o.x1 + 1e-9 && p.y >= o.y0 - 1e-9 && p.y <= o.y1 + 1e-9);
export const placeOn = (o, [u, v]) => [o.x + u / o.sx * o.gap, o.y - v / o.sy * o.gap];
export const valueAt = (o, [x, y]) => [(x - o.x) / o.gap * o.sx, (o.y - y) / o.gap * o.sy];
// The axes cross at zero, or at the nearest end when zero is not on them.
const crossing = o => [Math.min(o.x1, Math.max(o.x0, 0)), Math.min(o.y1, Math.max(o.y0, 0))];
const marks = (from, to, step) => { const out = []; for (let k = Math.ceil(from / step - 1e-9); k <= Math.floor(to / step + 1e-9); k++) out.push(tidy(k * step)); return out; };
// Simple parts of π are written with π: π/2, 3π/4, −2π.
export function say(v) {
  const k = Math.round(v / Math.PI * 48), minus = v < 0 ? '−' : '';
  if (k && Math.abs(v - k * Math.PI / 48) < 1e-9 * Math.max(1, Math.abs(v))) { let [a, b] = [Math.abs(k), 48]; for (const d of [2, 2, 2, 2, 3]) if (a % d === 0 && b % d === 0) { a /= d; b /= d; } return `${minus}${a === 1 ? '' : a}π${b === 1 ? '' : `/${b}`}`; }
  return String(Math.round(v * 1e6) / 1e6).replace('-', '−');
}
export const sayPoint = p => `${p.name}(${say(p.x)}; ${say(p.y)})`;

export function parts(o) {
  const [cx, cy] = crossing(o), {gap} = o, [left, right] = [placeOn(o, [o.x0, cy]), placeOn(o, [o.x1, cy])], [low, high] = [placeOn(o, [cx, o.y0]), placeOn(o, [cx, o.y1])];
  return {xs: marks(o.x0, o.x1, o.sx), ys: marks(o.y0, o.y1, o.sy), cross: [cx, cy],
    xAxis: [[left[0] - (o.x0 < cx ? gap * 0.3 : 0), left[1]], [right[0] + gap * 0.75, right[1]]], yAxis: [[low[0], low[1] + (o.y0 < cy ? gap * 0.3 : 0)], [high[0], high[1] - gap * 0.75]],
    box: [placeOn(o, [o.x0, o.y1]), placeOn(o, [o.x1, o.y0])]};
}
// Lines, corners and whole-number places of the axes, for snapping and marks.
export function axesLines(o) {
  const {xAxis, yAxis} = parts(o), near = p => {
    const [u, v] = valueAt(o, p), a = tidy(Math.round(u / o.sx) * o.sx), b = tidy(Math.round(v / o.sy) * o.sy), q = placeOn(o, [a, b]);
    return a >= o.x0 && a <= o.x1 && b >= o.y0 && b <= o.y1 && Math.hypot(p[0] - q[0], p[1] - q[1]) < o.gap * 0.32 ? [q] : [];
  };
  return [{kind: 'line', name: 'line', soft: true, pts: xAxis}, {kind: 'line', name: 'line', soft: true, pts: yAxis}, {kind: 'points', pts: shown(o).map(p => placeOn(o, [p.x, p.y]))}, ...(arrowsOf(o).length ? [{kind: 'points', pts: arrowsOf(o).map(a => placeOn(o, [a.x, a.y]))}] : []), {kind: 'nodes', near}, ...(graphsOf(o).length ? [{kind: 'graph', near: p => onGraph(o, p)}] : [])];
}
// Curves are kept, because moving the axes about does not change them.
const kept = new Map(), keep = (key, make) => { if (!kept.has(key)) { if (kept.size > 80) kept.delete(kept.keys().next().value); kept.set(key, make()); } return kept.get(key); };
const range = o => ({x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1});
export const curve = (o, g) => keep(JSON.stringify([g.text, range(o), o.gap / o.sx, o.gap / o.sy]), () => (readGraph(g.text).all ? relationOf : curveOf)(g.text, range(o), o.gap / o.sx, o.gap / o.sy));
const crossingsOf = o => graphsOf(o).flatMap((g, i) => graphsOf(o).slice(i + 1).flatMap(h => keep(JSON.stringify([g.text, h.text, range(o)]), () => (readGraph(g.text).all || readGraph(h.text).all ? relationMeetings : meetings)(g.text, h.text, range(o)))));
// Where the pen jumps to near a graph: a special point, or else the nearest place of the curve.
export function onGraph(o, p) {
  const far = q => Math.hypot(q[0] - p[0], q[1] - p[1]), best = (list, reach) => list.map(q => placeOn(o, q)).filter(q => far(q) < reach).sort((a, b) => far(a) - far(b))[0];
  const special = best([...crossingsOf(o), ...graphsOf(o).flatMap(g => curve(o, g).spots)], o.gap * 0.35);
  if (special) return [special];
  let near = null;
  for (const g of graphsOf(o)) for (const run of curve(o, g).runs) for (let i = 1; i < run.length; i++) {
    if (run[i][1] < o.y0 || run[i][1] > o.y1) continue;
    const a = placeOn(o, run[i - 1]), b = placeOn(o, run[i]), d = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1))), q = [a[0] + k * d[0], a[1] + k * d[1]];
    if (far(q) < o.gap * 0.22 && (!near || far(q) < far(near))) near = q;
  }
  return near ? [near] : [];
}
// A free place for each formula, close to its curve and away from everything else.
const labels = new WeakMap();
function labelsOf(o, ctx, font) {
  if (labels.has(o)) return labels.get(o);
  const taken = [], out = [], inside = q => q[1] >= o.y0 && q[1] <= o.y1, lines = graphsOf(o).map(g => curve(o, g).runs.flatMap(r => r.length > 2 ? r.filter((q, i) => i % 6 === 0) : Array.from({length: 60}, (_, i) => r[0].map((v, k) => v + (r[1][k] - v) * i / 59))).filter(inside).map(q => placeOn(o, q)));
  const [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), {cross} = parts(o), [ax, ay] = placeOn(o, cross);
  for (const p of shown(o)) { const [x, y] = placeOn(o, [p.x, p.y]); taken.push([x - font * 2, y - font * 1.6, x + font * 2, y + font * 0.5]); }
  graphsOf(o).forEach((g, i) => {
    const text = pretty(g.text), w = ctx.measureText(text).width, h = font * 1.25, mine = lines[i], every = Math.max(1, Math.floor(mine.length / 40)); let best = null;
    mine.forEach((q, k) => {
      if (k % every) return;
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const away of [0.6, 1.3]) {
        const x = sx > 0 ? q[0] + font * away : q[0] - font * away - w, y = q[1] + (sy > 0 ? font * 0.2 : -font * 0.2 - h), b = [x, y, x + w, y + h];
        if (b[0] < bx0 || b[2] > bx1 || b[1] < by0 || b[3] > by1) continue;
        const hits = lines.flat().filter(r => r[0] > b[0] - 5 && r[0] < b[2] + 5 && r[1] > b[1] - 3 && r[1] < b[3] + 3).length, over = taken.some(r => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]);
        const axis = (b[0] - font * 1.4 < ax && b[2] > ax) || (b[1] < ay + font * 1.4 && b[3] > ay), score = hits * 30 + over * 900 + axis * 150 + away * 10 - Math.abs(q[0] - ax) * 0.04 - Math.abs(q[1] - ay) * 0.06;
        if (!best || score < best.score) best = {score, b, text, x, y: y + h * 0.78};
      }
    });
    if (best) { taken.push(best.b); out.push({text, x: best.x, y: best.y, color: g.color}); }
  });
  labels.set(o, out); return out;
}
function drawGraphs(ctx, o, colourOf, font, FONT, paper) {
  const {size} = o, [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), wide = size * 1.2 + 0.6;
  ctx.save(); ctx.beginPath(); ctx.rect(bx0 - wide, by0, bx1 - bx0 + 2 * wide, by1 - by0); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = wide;
  for (const g of graphsOf(o)) {
    ctx.strokeStyle = colourOf(g.color); const {runs, strict} = curve(o, g);
    // The edge of y > x + 1 is dashed, because it does not belong to the area.
    for (const broken of [false, true]) { ctx.setLineDash(broken ? [8 + size, 8 + 2 * size] : []); ctx.beginPath();
    for (const run of runs.filter((_, i) => !!(g.dash || strict?.[i]) === broken)) run.forEach((q, i) => { const [x, y] = placeOn(o, [q[0], Math.max(o.y0 - 1e3 * o.sy, Math.min(o.y1 + 1e3 * o.sy, q[1]))]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke(); }
  }
  ctx.restore(); ctx.setLineDash([]);
  for (const g of graphsOf(o)) for (const {at, open} of curve(o, g).dots) { ctx.beginPath(); ctx.arc(...placeOn(o, at), size * 0.8 + 3, 0, 7); ctx.fillStyle = open ? paper : colourOf(g.color); ctx.strokeStyle = colourOf(g.color); ctx.lineWidth = size * 0.7; ctx.fill(); ctx.stroke(); }
  if (o.names === false) return;
  ctx.font = `600 ${font}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const l of labelsOf(o, ctx, font)) { ctx.lineJoin = 'round'; ctx.strokeStyle = paper; ctx.lineWidth = 5; ctx.strokeText(l.text, l.x, l.y); ctx.fillStyle = colourOf(l.color); ctx.fillText(l.text, l.x, l.y); }
}
// The areas of inequalities. One path for each, so that its small shapes leave no seams.
function drawShades(ctx, o, colourOf) {
  ctx.save(); ctx.globalAlpha = 0.2;
  for (const g of graphsOf(o)) { const {shade} = curve(o, g); if (!shade?.length) continue; ctx.fillStyle = colourOf(g.color); ctx.beginPath(); for (const ring of shade) { ring.forEach((q, i) => i ? ctx.lineTo(...placeOn(o, q)) : ctx.moveTo(...placeOn(o, q))); ctx.closePath(); } ctx.fill(); }
  ctx.restore();
}
function drawAreas(ctx, o, colourOf) {
  const [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), low = o.y0 - 2 * o.sy, high = o.y1 + 2 * o.sy, at = (u, v) => placeOn(o, [u, Math.max(low, Math.min(high, v))]);
  ctx.save(); ctx.beginPath(); ctx.rect(bx0, by0, bx1 - bx0, by1 - by0); ctx.clip(); ctx.lineJoin = 'round';
  for (const a of areasOf(o)) {
    ctx.fillStyle = ctx.strokeStyle = colourOf(a.color); ctx.lineWidth = Math.min(1.6, o.size * 0.5); ctx.beginPath();
    if (a.sum) { for (const [p, q, u, v] of strips(a)) { ctx.moveTo(...at(p, 0)); ctx.lineTo(...at(p, u)); ctx.lineTo(...at(q, v)); ctx.lineTo(...at(q, 0)); ctx.closePath(); } }
    else for (const run of curve(o, a).runs) {
      const y = x => { const i = run.findIndex(q => q[0] >= x), [p, q] = [run[Math.max(0, i - 1)], run[i]]; return q[0] === p[0] ? q[1] : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); };
      const [l, r] = [Math.max(a.from, run[0][0]), Math.min(a.to, run.at(-1)[0])]; if (l >= r) continue;
      ctx.moveTo(...at(l, 0)); for (const q of [[l, y(l)], ...run.filter(q => q[0] > l && q[0] < r), [r, y(r)]]) ctx.lineTo(...at(...q)); ctx.lineTo(...at(r, 0)); ctx.closePath();
    }
    ctx.globalAlpha = 0.24; ctx.fill(); ctx.globalAlpha = 1; if (a.sum && (a.to - a.from) / a.n / o.sx * o.gap > 2.5) ctx.stroke();
  }
  ctx.restore();
}
function drawNet(ctx, o, colourOf) {
  const {m: [a, b, c, d], lines, color} = o.net, [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), at = (u, v) => placeOn(o, [a * u + b * v, c * u + d * v]), most = 24;
  ctx.save(); ctx.beginPath(); ctx.rect(bx0, by0, bx1 - bx0, by1 - by0); ctx.clip(); ctx.fillStyle = ctx.strokeStyle = colourOf(color); ctx.lineJoin = 'round';
  ctx.beginPath(); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((q, i) => i ? ctx.lineTo(...at(...q)) : ctx.moveTo(...at(...q))); ctx.closePath(); ctx.globalAlpha = 0.24; ctx.fill(); ctx.globalAlpha = 0.9; ctx.lineWidth = Math.min(2, o.size * 0.6); ctx.stroke();
  if (lines) { ctx.beginPath(); ctx.globalAlpha = 0.5; ctx.lineWidth = Math.min(1.6, o.size * 0.5); for (let k = -most; k <= most; k++) { const s = k * o.sx, e = most * o.sx; ctx.moveTo(...at(s, -e)); ctx.lineTo(...at(s, e)); ctx.moveTo(...at(-e, s)); ctx.lineTo(...at(e, s)); } ctx.stroke(); }
  ctx.restore();
}
function drawBands(ctx, o, colourOf) {
  for (const b of bandsOf(o)) {
    const [x0, x1, y0, y1] = [Math.max(o.x0, b.x0 ?? o.x0), Math.min(o.x1, b.x1 ?? o.x1), Math.max(o.y0, b.y0 ?? o.y0), Math.min(o.y1, b.y1 ?? o.y1)]; if (x0 >= x1 || y0 >= y1) continue;
    const [l, t] = placeOn(o, [x0, y1]), [r, d] = placeOn(o, [x1, y0]); ctx.save(); ctx.fillStyle = ctx.strokeStyle = colourOf(b.color); ctx.globalAlpha = 0.18; ctx.fillRect(l, t, r - l, d - t); ctx.globalAlpha = 0.8; ctx.lineWidth = Math.min(1.6, o.size * 0.5); ctx.beginPath();
    if (b.x0 !== null && b.x0 >= o.x0) { ctx.moveTo(l, t); ctx.lineTo(l, d); } if (b.x1 !== null && b.x1 <= o.x1) { ctx.moveTo(r, t); ctx.lineTo(r, d); }
    if (b.y1 !== null && b.y1 <= o.y1) { ctx.moveTo(l, t); ctx.lineTo(r, t); } if (b.y0 !== null && b.y0 >= o.y0) { ctx.moveTo(l, d); ctx.lineTo(r, d); }
    ctx.stroke(); ctx.restore();
  }
}
function drawRegion(ctx, o, colourOf) {
  const r = o.region, [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), trace = pts => pts.forEach((q, i) => i ? ctx.lineTo(...placeOn(o, q)) : ctx.moveTo(...placeOn(o, q)));
  ctx.save(); ctx.beginPath(); ctx.rect(bx0, by0, bx1 - bx0, by1 - by0); ctx.clip(); ctx.lineJoin = 'round'; ctx.fillStyle = ctx.strokeStyle = colourOf(r.color);
  ctx.beginPath(); trace(keep(JSON.stringify(r), () => regionEdge(r))); ctx.closePath(); ctx.globalAlpha = 0.24; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = o.size * 0.9; ctx.stroke();
  if (Number.isFinite(r.strip)) { const {place, ends} = regionOf(r), [a, b] = ends(r.strip); ctx.beginPath(); trace(Array.from({length: 25}, (_, i) => place(r.strip, a + (b - a) * i / 24))); ctx.lineWidth = o.size * 2.2; ctx.stroke(); }
  ctx.restore();
}
function drawLevels(ctx, o, colourOf, font, FONT, paper) {
  const range = [o.x0, o.x1, o.y0, o.y1], [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), names = [];
  ctx.save(); ctx.beginPath(); ctx.rect(bx0, by0, bx1 - bx0, by1 - by0); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const l of levelsOf(o)) {
    ctx.strokeStyle = colourOf(l.color); ctx.lineWidth = l.thin ? o.size * 0.7 : o.size * 1.2 + 0.6; ctx.setLineDash(l.dash ? [8 + o.size, 8 + 2 * o.size] : []);
    for (const c of l.at) {
      const runs = levelLines(l.text, c, range); ctx.beginPath(); for (const run of runs) run.forEach((q, i) => i ? ctx.lineTo(...placeOn(o, q)) : ctx.moveTo(...placeOn(o, q))); ctx.stroke();
      // The value stands on the longest line of its kind.
      const longest = l.thin && [...runs].sort((a, b) => b.length - a.length)[0]; if (longest?.length > 16) names.push([say(l.label ?? c), longest, l.color]);
    }
  }
  ctx.setLineDash([]); ctx.font = `600 ${font * 0.72}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const taken = [];
  for (const [text, run, color] of names) {
    const w = ctx.measureText(text).width / 2 + 3, h = font * 0.5, q = [0.15, 0.4, 0.65, 0.85, 0.28, 0.52].map(k => placeOn(o, run[Math.floor((run.length - 1) * k)])).find(([x, y]) => x - w > bx0 && x + w < bx1 && y - h > by0 && y + h < by1 && !taken.some(t => Math.abs(t[0] - x) < t[2] + w && Math.abs(t[1] - y) < 2 * h));
    if (!q) continue; taken.push([...q, w]); ctx.strokeStyle = paper; ctx.lineWidth = 5; ctx.strokeText(text, ...q); ctx.fillStyle = colourOf(color); ctx.fillText(text, ...q);
  }
  ctx.restore();
}
function drawDots(ctx, o, colourOf) {
  for (const d of dotsOf(o)) {
    const all = d.list.filter(([x, y]) => x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1), step = all.length > 1 ? Math.abs(all[1][0] - all[0][0]) / o.sx * o.gap : 20, r = Math.max(1.2, Math.min(o.size * 0.6 + 2.4, step * 0.42));
    ctx.fillStyle = colourOf(d.color); ctx.beginPath(); for (const q of all) { const [x, y] = placeOn(o, q); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); } ctx.fill();
  }
}
function drawArrows(ctx, o, colourOf, font, FONT, paper) {
  const {size} = o, [bx0, by0] = placeOn(o, [o.x0, o.y1]), [bx1, by1] = placeOn(o, [o.x1, o.y0]), head = 9 + size * 2.4;
  const ends = arrowsOf(o).map(a => ({...a, at: placeOn(o, [a.x, a.y]), start: placeOn(o, a.from ?? [0, 0])}));
  ctx.save(); ctx.beginPath(); ctx.rect(bx0 - head, by0 - head, bx1 - bx0 + 2 * head, by1 - by0 + 2 * head); ctx.clip(); ctx.lineWidth = size * 1.2 + 0.6; ctx.lineCap = 'butt';
  for (const a of ends) {
    const {start} = a, [x, y] = a.at, long = Math.hypot(x - start[0], y - start[1]); ctx.strokeStyle = ctx.fillStyle = colourOf(a.color);
    if (long < 1) { ctx.beginPath(); ctx.arc(x, y, size + 2, 0, 7); ctx.fill(); continue; }
    const [u, v] = [(x - start[0]) / long, (y - start[1]) / long], h = Math.min(head, long * 0.6), w = h * 0.42;
    ctx.setLineDash(a.dash ? [8 + size, 6 + size] : []); ctx.beginPath(); ctx.moveTo(...start); ctx.lineTo(x - u * h * 0.8, y - v * h * 0.8); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - u * h - v * w, y - v * h + u * w); ctx.lineTo(x - u * h + v * w, y - v * h - u * w); ctx.fill();
  }
  ctx.restore(); ctx.font = `600 ${font * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = paper;
  // Each name stands beyond the end of its arrow, turned aside when another name is there already.
  const taken = [];
  for (const a of ends) {
    const {start} = a, [x, y] = a.at; if (!a.name || x < bx0 - 1 || x > bx1 + 1 || y < by0 - 1 || y > by1 + 1) continue;
    const turn = Math.atan2(y - start[1], x - start[0]) || 0, wide = ctx.measureText(a.name).width / 2, spots = [0, 0.9, -0.9, 1.8, -1.8].map(s => [x + Math.cos(turn + s) * (font * 0.7 + wide), y + Math.sin(turn + s) * font * 1.05]), q = spots.find(p => !taken.some(b => Math.abs(b[0] - p[0]) < wide + b[2] + 4 && Math.abs(b[1] - p[1]) < font * 1.2)) ?? spots[0];
    taken.push([...q, wide]); ctx.strokeText(a.name, ...q); ctx.fillStyle = colourOf(a.color); ctx.fillText(a.name, ...q);
  }
}
const fontOf = o => Math.min(26, Math.max(11, o.gap * 0.5));
export function drawAxes(ctx, o, main, colourOf, FONT, paper) {
  const {xs, ys, cross: [cx, cy], xAxis, yAxis, box: [[bx0, by0], [bx1, by1]]} = parts(o), font = fontOf(o), {gap, size} = o, tick = Math.min(8, gap * 0.16) + size / 2, at = (u, v) => placeOn(o, [u, v]);
  ctx.save(); ctx.strokeStyle = ctx.fillStyle = main; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  if (o.grid) {
    ctx.beginPath(); ctx.globalAlpha = 0.22; ctx.lineWidth = 1.4;
    for (const u of xs) { const [x] = at(u, 0); ctx.moveTo(x, by0); ctx.lineTo(x, by1); }
    for (const v of ys) { const [, y] = at(0, v); ctx.moveTo(bx0, y); ctx.lineTo(bx1, y); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (bandsOf(o).length) drawBands(ctx, o, colourOf);
  if (graphsOf(o).length) drawShades(ctx, o, colourOf);
  if (areasOf(o).length) drawAreas(ctx, o, colourOf);
  if (o.net) drawNet(ctx, o, colourOf);
  if (o.region) drawRegion(ctx, o, colourOf);
  ctx.lineWidth = size; ctx.beginPath();
  const head = 8 + size * 2;
  for (const [[ax, ay], [tx, ty]] of [xAxis, yAxis]) {
    const flat = ay === ty, d = head * 0.6; ctx.moveTo(ax, ay); ctx.lineTo(flat ? tx - d : tx, flat ? ty : ty + d);
  }
  for (const u of xs) if (u !== cx) { const [x, y] = at(u, cy); ctx.moveTo(x, y - tick); ctx.lineTo(x, y + tick); }
  for (const v of ys) if (v !== cy) { const [x, y] = at(cx, v); ctx.moveTo(x - tick, y); ctx.lineTo(x + tick, y); }
  ctx.stroke();
  for (const [[, ay], [tx, ty]] of [xAxis, yAxis]) {
    const flat = ay === ty; ctx.beginPath(); ctx.moveTo(tx, ty);
    for (const s of [-1, 1]) if (flat) ctx.lineTo(tx - head, ty + s * head * 0.42); else ctx.lineTo(tx + s * head * 0.42, ty + head);
    ctx.fill();
  }
  if (o.numbers) {
    ctx.font = `${font}px ${FONT}`;
    // When numbers would touch, only every second, fifth or tenth is written.
    const every = room => [1, 2, 5, 10, 20, 50, 100].find(k => k * gap > room) ?? 100, kx = every(Math.max(...xs.map(u => ctx.measureText(say(u)).width), 0) + font * 0.35), ky = every(font * 1.1);
    const both = xs.includes(0) && ys.includes(0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const u of xs) if (Math.round(u / o.sx) % kx === 0 && !(both && u === 0) && !(u === cx && cx > o.x0 && cx < o.x1)) { const [x, y] = at(u, cy); ctx.fillText(say(u), x, y + tick + 2); }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of ys) if (Math.round(v / o.sy) % ky === 0 && !(both && v === 0) && !(v === cy && cy > o.y0 && cy < o.y1)) { const [x, y] = at(cx, v); ctx.fillText(say(v), x - tick - 4, y); }
    if (both) { ctx.textBaseline = 'top'; const [x, y] = at(0, 0); ctx.fillText('0', x - tick, y + tick + 2); }
  }
  ctx.font = `italic 600 ${font * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (o.xName) ctx.fillText(o.xName, xAxis[1][0] - head * 0.3, xAxis[1][1] - font * 1.05);
  if (o.yName) { ctx.textAlign = 'left'; ctx.fillText(o.yName, yAxis[1][0] + font * 0.7, yAxis[1][1] + head * 0.4); }
  if (graphsOf(o).length) drawGraphs(ctx, o, colourOf, font, FONT, paper);
  if (o.flow) drawFlow(ctx, o, q => placeOn(o, q), [[bx0, by0], [bx1, by1]], colourOf);
  if (levelsOf(o).length) drawLevels(ctx, o, colourOf, font, FONT, paper);
  if (dotsOf(o).length) drawDots(ctx, o, colourOf);
  if (arrowsOf(o).length) drawArrows(ctx, o, colourOf, font, FONT, paper);
  ctx.font = `600 ${font * 1.15}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const p of shown(o)) {
    const [x, y] = at(p.x, p.y); ctx.fillStyle = colourOf(p.color);
    ctx.beginPath(); ctx.arc(x, y, size * 0.8 + 3, 0, 7); ctx.fill();
    // Left of the y axis a letter goes to the left, away from the numbers.
    const side = p.x < 0 ? -1 : 1; ctx.textAlign = side < 0 ? 'right' : 'left';
    ctx.fillText(o.coords ? sayPoint(p) : p.name, x + side * (font * 0.4 + size * 0.5), y - font * 0.4 - size * 0.5);
  }
  ctx.restore();
}
export function axesOutline(o) {
  const {xAxis, yAxis, box: [[x0, y0], [x1, y1]]} = parts(o), pad = fontOf(o) * 1.6;
  // Beside the left edge the numbers of the y axis stand outside.
  const wide = o.numbers ? Math.max(0, ...marks(o.y0, o.y1, o.sy).map(v => say(v).length)) * fontOf(o) * 0.56 + 14 + o.size : 0;
  const l = Math.min(x0, xAxis[0][0], yAxis[0][0] - Math.max(pad, wide)), r = Math.max(x1, xAxis[1][0], yAxis[1][0] + pad), t = Math.min(y0, yAxis[1][1], xAxis[0][1] - pad), b = Math.max(y1, yAxis[0][1], xAxis[0][1] + pad);
  return [[l, t], [r, t], [r, b], [l, b], [l, t]];
}

/* ---------- typing ---------- */
// A number is 3, 1,5, 1/2, or a part of π such as 3π/2.
const NUM = '[-−–+]?(?:(?:\\d+(?:[.,]\\d+)?)?(?:π|pi)|\\d+(?:[.,]\\d+)?)(?:/\\d+)?', EXACT = new RegExp(`^${NUM}$`);
export function readNumber(raw) {
  const text = String(raw).trim().replace(/\s+/g, '');
  if (!EXACT.test(text)) return null;
  const pi = /π|pi/.test(text), one = s => { const n = s.replace(/π|pi/, ''); return (/\d/.test(n) ? Number(n) : Number(`${n}1`)) * (pi ? Math.PI : 1); };
  const [first, under] = text.replace(/[−–]/, '-').replace(',', '.').split('/'), top = one(first), v = under === undefined ? top : top / Number(under);
  return Number.isFinite(v) && Math.abs(v) <= 1e6 ? pi ? v : tidy(v) : null;
}
// Reads "A(2; 3)", "B(1,5; -2)", "3 4" or several of them. Gives null when any part is unclear.
export function readPoints(raw) {
  const decimal = raw.includes(';') ? NUM : NUM.replaceAll('[.,]', '\\.');
  const one = new RegExp(`^[\\s,;]*([^\\d\\s()+\\-−–.,;/]{1,3}[\\d₀-₉′']{0,2})?\\s*(?:(\\()\\s*)?(${decimal})\\s*(?:${raw.includes(';') ? ';' : '[,\\s]'})\\s*(${decimal})\\s*(\\))?(?=$|[\\s,;)]|[^\\d.])`), out = [];
  let rest = raw.trim();
  while (rest) {
    const m = rest.match(one);
    if (!m || !!m[2] !== !!m[5]) return null;
    const x = readNumber(m[3]), y = readNumber(m[4]);
    if (x === null || y === null) return null;
    out.push({name: m[1] ?? '', x, y}); rest = rest.slice(m[0].length).trim();
  }
  return out.length ? out : null;
}
// Adds points, names the nameless ones, and makes the axes longer when a point lies outside.
export function withPoints(o, added, color, newId) {
  const points = [...o.points];
  for (const p of added) {
    const free = [...'ABCDEFGHIJKLMNPQRSTUVWXYZ'].find(n => !points.some(q => q.name === n) && !added.some(q => q.name === n)) ?? '?', name = p.name || free, old = points.findIndex(q => q.name === name);
    const made = {id: newId(), name, x: p.x, y: p.y, color};
    // The same letter again moves the point.
    if (old >= 0) points[old] = {...made, id: points[old].id}; else points.push(made);
  }
  const next = {...o, points}, reach = (v, step) => (v < 0 ? Math.floor : Math.ceil)(v / step - Math.sign(v) * 1e-9) * step;
  for (const p of added) { next.x0 = Math.min(next.x0, reach(p.x, o.sx)); next.x1 = Math.max(next.x1, reach(p.x, o.sx)); next.y0 = Math.min(next.y0, reach(p.y, o.sy)); next.y1 = Math.max(next.y1, reach(p.y, o.sy)); }
  return fits(next) ? next : null;
}
export const readable = text => { try { readFormula(text); return true; } catch { return false; } }, drawable = text => { try { readGraph(text); return true; } catch { return false; } };
// Whether anything of a graph can be seen on these axes.
export const seen = (o, g) => { const c = curve(o, g); return !!(c.runs.some(r => r.some(q => q[1] >= o.y0 && q[1] <= o.y1)) || c.dots.length || c.shade?.length); };
export const fits = o => o.sx > 0 && o.sy > 0 && [[o.x0, o.x1, o.sx], [o.y0, o.y1, o.sy]].every(([a, b, s]) => (b - a) / s >= 0.999 && (b - a) / s <= MOST && Math.abs(a) / s < 1e5 && Math.abs(b) / s < 1e5);
// Rebuilds axes from a file, keeping only what makes sense.
export function cleanAxes(o, colour) {
  if (![o.x, o.y, o.gap, o.x0, o.x1, o.y0, o.y1, o.sx, o.sy].every(Number.isFinite) || !(o.gap > 0.5 && o.gap < 5000) || !fits(o)) return null;
  const word = (v, other) => typeof v === 'string' ? v.slice(0, 12) : other, on = (v, other) => typeof v === 'boolean' ? v : other;
  const points = (Array.isArray(o.points) ? o.points : []).slice(0, 200).filter(p => p && [p.x, p.y].every(v => Number.isFinite(v) && Math.abs(v) <= 1e6)).map((p, i) => ({id: word(p.id, '') ? String(p.id).slice(0, 60) : `q${i}`, name: word(p.name, '?').slice(0, 5), x: p.x, y: p.y, color: colour(p.color)}));
  const graphs = (Array.isArray(o.graphs) ? o.graphs : []).slice(0, 40).filter(g => typeof g?.text === 'string' && drawable(g.text)).map((g, i) => ({id: word(g.id, '') ? String(g.id).slice(0, 60) : `g${i}`, text: g.text, color: colour(g.color), ...(g.dash === true && {dash: true})}));
  const areas = (Array.isArray(o.areas) ? o.areas : []).slice(0, 20).filter(a => typeof a?.text === 'string' && readable(a.text) && Number.isFinite(a.from) && Number.isFinite(a.to) && a.from < a.to && !readFormula(a.text).vertical).map((a, i) => ({id: word(a.id, '') ? String(a.id).slice(0, 60) : `a${i}`, text: a.text, from: a.from, to: a.to, color: colour(a.color), ...(SUMS.includes(a.sum) && {sum: a.sum, n: Math.max(1, Math.min(500, Math.round(a.n) || 1))})}));
  const arrows = (Array.isArray(o.arrows) ? o.arrows : []).slice(0, 40).filter(a => [a?.x, a?.y].every(v => Number.isFinite(v) && Math.abs(v) < 1e9)).map((a, i) => ({id: word(a.id, '') ? String(a.id).slice(0, 60) : `v${i}`, name: word(a.name, ''), x: a.x, y: a.y, color: colour(a.color), ...(a.dash === true && {dash: true}), ...(Array.isArray(a.from) && a.from.length === 2 && a.from.every(v => Number.isFinite(v) && Math.abs(v) < 1e9) && {from: [...a.from]})}));
  const net = Array.isArray(o.net?.m) && o.net.m.length === 4 && o.net.m.every(v => Number.isFinite(v) && Math.abs(v) < 1e6) && {m: [...o.net.m], lines: o.net.lines === true, color: colour(o.net.color)};
  const real = v => Number.isFinite(v) && Math.abs(v) < 1e15, edge = v => v === null || real(v);
  const dots = (Array.isArray(o.dots) ? o.dots : []).slice(0, 6).filter(d => Array.isArray(d?.list) && d.list.length && d.list.length <= 1000 && d.list.every(q => Array.isArray(q) && q.length === 2 && q.every(real))).map(d => ({color: colour(d.color), list: d.list.map(q => [...q])}));
  const bands = (Array.isArray(o.bands) ? o.bands : []).slice(0, 10).filter(b => b && [b.x0, b.x1, b.y0, b.y1].every(edge)).map(b => ({x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, color: colour(b.color)}));
  const levels = (Array.isArray(o.levels) ? o.levels : []).slice(0, 10).filter(l => goodPair(l?.text) && Array.isArray(l.at) && l.at.every(real)).map(l => ({text: l.text, at: l.at.slice(0, 40), color: colour(l.color), ...(l.dash === true && {dash: true}), ...(real(l.label) && {label: l.label}), ...(l.thin === true && {thin: true})})), region = cleanRegion(o.region), flow = cleanFlow(o.flow, colour);
  return {...(flow && {flow}), ...(levels.length && {levels}), ...(region && {region: {...region, color: colour(o.region.color), ...(real(o.region.strip) && {strip: o.region.strip})}}), ...(dots.length && {dots}), ...(bands.length && {bands}), ...(areas.length && {areas}), ...(arrows.length && {arrows}), ...(net && {net}), x: o.x, y: o.y, gap: o.gap, x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, sx: o.sx, sy: o.sy, numbers: on(o.numbers, true), grid: on(o.grid, true), coords: on(o.coords, false), names: on(o.names, true), xName: word(o.xName, 'x'), yName: word(o.yName, 'y'), points, graphs};
}
