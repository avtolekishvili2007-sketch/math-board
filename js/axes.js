// Coordinate axes: where everything goes, drawing, typed points, and checking saved axes.
// {id, type: 'axes', x, y, gap, x0, x1, y0, y1, sx, sy, numbers, grid, coords, xName, yName, points, size, color}
// x and y are where 0 lies on the page, gap is the length of one division, sx and sy its value.
const MOST = 100, tidy = v => Math.round(v * 1e6) / 1e6;
export const newAxes = {gap: 40, x0: -7, x1: 7, y0: -5, y1: 5, sx: 1, sy: 1, numbers: true, grid: true, coords: false, xName: 'x', yName: 'y', points: []};
export const placeOn = (o, [u, v]) => [o.x + u / o.sx * o.gap, o.y - v / o.sy * o.gap];
export const valueAt = (o, [x, y]) => [(x - o.x) / o.gap * o.sx, (o.y - y) / o.gap * o.sy];
// The axes cross at zero, or at the nearest end when zero is not on them.
const crossing = o => [Math.min(o.x1, Math.max(o.x0, 0)), Math.min(o.y1, Math.max(o.y0, 0))];
const marks = (from, to, step) => { const out = []; for (let k = Math.ceil(from / step - 1e-9); k <= Math.floor(to / step + 1e-9); k++) out.push(tidy(k * step)); return out; };
export const say = v => String(tidy(v)).replace('-', '−');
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
  return [{kind: 'line', name: 'line', soft: true, pts: xAxis}, {kind: 'line', name: 'line', soft: true, pts: yAxis}, {kind: 'points', pts: o.points.map(p => placeOn(o, [p.x, p.y]))}, {kind: 'nodes', near}];
}
const fontOf = o => Math.min(26, Math.max(11, o.gap * 0.5));
export function drawAxes(ctx, o, main, colourOf, FONT) {
  const {xs, ys, cross: [cx, cy], xAxis, yAxis, box: [[bx0, by0], [bx1, by1]]} = parts(o), font = fontOf(o), {gap, size} = o, tick = Math.min(8, gap * 0.16) + size / 2, at = (u, v) => placeOn(o, [u, v]);
  ctx.save(); ctx.strokeStyle = ctx.fillStyle = main; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  if (o.grid) {
    ctx.beginPath(); ctx.globalAlpha = 0.22; ctx.lineWidth = 1.4;
    for (const u of xs) { const [x] = at(u, 0); ctx.moveTo(x, by0); ctx.lineTo(x, by1); }
    for (const v of ys) { const [, y] = at(0, v); ctx.moveTo(bx0, y); ctx.lineTo(bx1, y); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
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
  ctx.font = `600 ${font * 1.15}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const p of o.points) {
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
  const l = Math.min(x0, xAxis[0][0], yAxis[0][0] - pad), r = Math.max(x1, xAxis[1][0], yAxis[1][0] + pad), t = Math.min(y0, yAxis[1][1], xAxis[0][1] - pad), b = Math.max(y1, yAxis[0][1], xAxis[0][1] + pad);
  return [[l, t], [r, t], [r, b], [l, b], [l, t]];
}

/* ---------- typing ---------- */
const NUM = '[-−–+]?\\d+(?:[.,]\\d+)?(?:/\\d+)?', EXACT = new RegExp(`^${NUM}$`);
export function readNumber(raw) {
  const text = String(raw).trim().replace(/\s+/g, '');
  if (!EXACT.test(text)) return null;
  const [top, under] = text.replace(/[−–]/, '-').replace(',', '.').split('/').map(Number), v = under === undefined ? top : top / under;
  return Number.isFinite(v) && Math.abs(v) <= 1e6 ? tidy(v) : null;
}
// Reads "A(2; 3)", "B(1,5; -2)", "3 4" or several of them. Gives null when any part is unclear.
export function readPoints(raw) {
  const decimal = raw.includes(';') ? NUM : NUM.replace('[.,]', '\\.');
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
export const fits = o => o.sx > 0 && o.sy > 0 && [[o.x0, o.x1, o.sx], [o.y0, o.y1, o.sy]].every(([a, b, s]) => (b - a) / s >= 0.999 && (b - a) / s <= MOST && Math.abs(a) / s < 1e5 && Math.abs(b) / s < 1e5);
// Rebuilds axes from a file, keeping only what makes sense.
export function cleanAxes(o, colour) {
  if (![o.x, o.y, o.gap, o.x0, o.x1, o.y0, o.y1, o.sx, o.sy].every(Number.isFinite) || !(o.gap > 0.5 && o.gap < 5000) || !fits(o)) return null;
  const word = (v, other) => typeof v === 'string' ? v.slice(0, 12) : other, on = (v, other) => typeof v === 'boolean' ? v : other;
  const points = (Array.isArray(o.points) ? o.points : []).slice(0, 200).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= o.x0 && p.x <= o.x1 && p.y >= o.y0 && p.y <= o.y1).map((p, i) => ({id: word(p.id, '') ? String(p.id).slice(0, 60) : `q${i}`, name: word(p.name, '?').slice(0, 5), x: p.x, y: p.y, color: colour(p.color)}));
  return {x: o.x, y: o.y, gap: o.gap, x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, sx: o.sx, sy: o.sy, numbers: on(o.numbers, true), grid: on(o.grid, true), coords: on(o.coords, false), xName: word(o.xName, 'x'), yName: word(o.yName, 'y'), points};
}
