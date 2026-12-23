// Pictures of differential equations: the direction at each place of the plane, and the curves that follow it.
// flow: {dx, dy, arrows, field, family, color, starts: [{x, y, color, dash, plain}]}
// dx and dy are functions of x and y, typed as text. The curves go in the direction (dx; dy). For one equation
// y′ = f(x; y) only the slope matters. For a system the direction is the one of time, and arrows show it.
// field: whether the directions are drawn. family: how many curves are chosen by themselves.
// starts: places with a curve through each of them. plain: without a dot.
import {readTwo} from './formula.js';
import {goodPair} from './levels.js';

const kept = new Map(), keep = (key, make) => { if (!kept.has(key)) { if (kept.size > 400) kept.delete(kept.keys().next().value); kept.set(key, make()); } return kept.get(key); };
// The curve through [x, y], followed both ways until it leaves the picture for good, comes back to where it
// began, or comes to rest. Gives {pts, start: the index of [x, y], closed}. The steps are even in the picture.
export const pathOf = (flow, [x, y], [x0, x1, y0, y1]) => keep(JSON.stringify([flow.dx, flow.dy, !!flow.arrows, x, y, x0, x1, y0, y1]), () => {
  const w = x1 - x0, h = y1 - y0, fx = readTwo(flow.dx), fy = readTwo(flow.dy), out = q => Math.abs(q[0] - 0.5) > 1.6 || Math.abs(q[1] - 0.5) > 1.6;
  // The direction at a place, both counted in parts of the picture. null where there is none.
  const way = ([u, v]) => { const px = x0 + u * w, py = y0 + v * h, a = fx(px, py) / w, b = fy(px, py) / h, s = Math.hypot(a, b); return s > 0 && Number.isFinite(s) ? [a / s, b / s] : null; };
  const move = (q, d, s) => [q[0] + d[0] * s, q[1] + d[1] * s];
  const step = (q, s) => {
    const a = way(q), b = a && way(move(q, a, s / 2)), c = b && way(move(q, b, s / 2)), d = c && way(move(q, c, s)); if (!d) return null;
    // When the four directions do not agree, something special lies between them.
    if (Math.min(a[0] * b[0] + a[1] * b[1], b[0] * c[0] + b[1] * c[1], c[0] * d[0] + c[1] * d[1]) < 0.5) return null;
    return [0, 1].map(i => q[i] + s / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
  };
  const from = [(x - x0) / w, (y - y0) / h], S = 1 / 260, MOST = 5000; let closed = false;
  const follow = side => {
    const pts = []; let q = from, away = false;
    for (let i = 0; i < MOST; i++) {
      let s = S, next = step(q, side * s); while (!next && s > S / 300) { s /= 2; next = step(q, side * s); }
      if (!next) break;
      pts.push(q = next); if (out(q)) break;
      const far = Math.hypot(q[0] - from[0], q[1] - from[1]); if (far > 4 * S) away = true; else if (away && far < S * 0.8) { closed = true; break; }
    }
    return pts;
  };
  const on = way(from) ? follow(1) : [], back = way(from) && !closed ? follow(-1) : [], pts = [...back.reverse(), from, ...on, ...(closed ? [from] : [])].map(([u, v]) => [x0 + u * w, y0 + v * h]);
  return {pts, start: back.length, closed};
});
// Curves spread evenly over the picture, none of them close to another or to the curves of also.
export const familyOf = (flow, range, also = []) => keep(JSON.stringify(['family', flow.dx, flow.dy, !!flow.arrows, flow.family, range, also]), () => {
  const [x0, x1, y0, y1] = range, near = 0.075, seen = [], out = [], add = pts => pts.forEach(([x, y], i) => { const u = (x - x0) / (x1 - x0), v = (y - y0) / (y1 - y0); if (i % 4 === 0 && u > -0.05 && u < 1.05 && v > -0.05 && v < 1.05) seen.push([u, v]); });
  for (const s of also) add(pathOf(flow, s, range).pts);
  // The places are tried from the middle to the edges.
  const tries = []; for (let i = 1; i < 14; i++) for (let j = 1; j < 10; j++) tries.push([i / 14, j / 10]); tries.sort((a, b) => Math.hypot(a[0] - 0.5, a[1] - 0.5) - Math.hypot(b[0] - 0.5, b[1] - 0.5));
  for (const [u, v] of tries) {
    if (out.length >= flow.family) break; if (seen.some(q => Math.hypot(q[0] - u, q[1] - v) < near)) continue;
    const at = [x0 + u * (x1 - x0), y0 + v * (y1 - y0)], p = pathOf(flow, at, range); if (p.pts.length < 24) continue; out.push(p); add(p.pts);
  }
  return out;
});
// {o: the axes, place: [x, y] → a place on the page, box: [[x, y], [x, y]] on the page}
export function drawFlow(ctx, o, place, [[bx0, by0], [bx1, by1]], colourOf) {
  const {flow, size} = o, range = [o.x0, o.x1, o.y0, o.y1], fx = readTwo(flow.dx), fy = readTwo(flow.dy);
  ctx.save(); ctx.beginPath(); ctx.rect(bx0, by0, bx1 - bx0, by1 - by0); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round';
  const head = (x, y, u, v, l) => { ctx.moveTo(x, y); ctx.lineTo(x - u * l - v * l * 0.45, y - v * l + u * l * 0.45); ctx.lineTo(x - u * l + v * l * 0.45, y - v * l - u * l * 0.45); ctx.closePath(); };
  if (flow.field) {
    const w = bx1 - bx0, h = by1 - by0, n = Math.max(8, Math.min(34, Math.round(w / 27))), m = Math.max(6, Math.min(34, Math.round(h * n / w))), long = Math.min(w / n, h / m) * 0.62, heads = [];
    ctx.strokeStyle = ctx.fillStyle = colourOf(flow.color); ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(1, Math.min(1.8, size * 0.55)); ctx.beginPath();
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const px = bx0 + (i + 0.5) * w / n, py = by0 + (j + 0.5) * h / m, x = o.x0 + (i + 0.5) * (o.x1 - o.x0) / n, y = o.y1 - (j + 0.5) * (o.y1 - o.y0) / m, a = fx(x, y) / o.sx, b = -fy(x, y) / o.sy, s = Math.hypot(a, b);
      if (!(s > 0) || !Number.isFinite(s)) continue;
      const u = a / s, v = b / s, e = [px + u * long / 2, py + v * long / 2]; ctx.moveTo(px - u * long / 2, py - v * long / 2); ctx.lineTo(...e); if (flow.arrows) heads.push([...e, u, v]);
    }
    ctx.stroke(); if (heads.length) { ctx.beginPath(); for (const [x, y, u, v] of heads) head(x + u, y + v, u, v, long * 0.36); ctx.fill(); } ctx.globalAlpha = 1;
  }
  const trace = (p, color, wide, dash) => {
    const pts = p.pts.map(place); ctx.strokeStyle = ctx.fillStyle = colourOf(color); ctx.lineWidth = wide; ctx.setLineDash(dash ? [8 + size, 8 + 2 * size] : []); ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke(); ctx.setLineDash([]);
    if (!flow.arrows) return;
    // Arrows on the curve show where it goes as time passes. They stand on the parts that are seen.
    const inside = pts.map((q, i) => i).filter(i => i > 0 && i < pts.length - 1 && pts[i][0] > bx0 + 6 && pts[i][0] < bx1 - 6 && pts[i][1] > by0 + 6 && pts[i][1] < by1 - 6), l = 7 + wide * 2.6; ctx.beginPath();
    for (const k of inside.length > 300 ? [0.2, 0.5, 0.8] : inside.length > 30 ? [0.5] : []) { const i = inside[Math.floor(inside.length * k)], [a, b] = [pts[i - 1], pts[i + 1]], s = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / s, v = (b[1] - a[1]) / s; head(pts[i][0] + u * l / 2, pts[i][1] + v * l / 2, u, v, l); }
    ctx.fill();
  };
  const starts = flow.starts ?? [];
  if (flow.family) for (const p of familyOf(flow, range, starts.filter(s => !s.plain).map(s => [s.x, s.y]))) trace(p, flow.color, size * 0.8 + 0.3);
  for (const s of starts) trace(pathOf(flow, [s.x, s.y], range), s.color, size * 1.2 + 0.6, s.dash);
  for (const s of starts) if (!s.plain) { ctx.fillStyle = colourOf(s.color); ctx.beginPath(); ctx.arc(...place([s.x, s.y]), size * 0.8 + 3, 0, 7); ctx.fill(); }
  ctx.restore();
}
// Rebuilds a picture from a file, keeping only what makes sense.
export function cleanFlow(flow, colour) {
  if (!flow || !goodPair(flow.dx) || !goodPair(flow.dy)) return null;
  const real = v => Number.isFinite(v) && Math.abs(v) < 1e9, on = (k, v) => v === true && {[k]: true};
  const starts = (Array.isArray(flow.starts) ? flow.starts : []).slice(0, 40).filter(s => real(s?.x) && real(s?.y)).map(s => ({x: s.x, y: s.y, color: colour(s.color), ...on('dash', s.dash), ...on('plain', s.plain)}));
  return {dx: flow.dx, dy: flow.dy, color: colour(flow.color), ...on('arrows', flow.arrows), ...on('field', flow.field), ...(Number.isInteger(flow.family) && flow.family > 0 && {family: Math.min(20, flow.family)}), starts};
}
