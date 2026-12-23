// Pictures in space: solids of revolution (revolve.js), surfaces z = f(x, y), planes and vectors.
// {id, type: 'space', kind, x, y, scale, yaw, pitch, size, color, box: [x0, x1, y0, y1, z0, z1], …}
// kind 'equation': equation, a formula in x, y and z that is zero on the surface, perhaps text for its
//   upper half; what lies on it is as for a surface. Walls also draw the line where they meet it.
// kind 'surface': text, and what lies on it: levels [value], curves [{text, color}] where text = 0,
//   sheet {at: [x, y, z], slopes: [p, q], color} a tangent plane, walls [{axis, at, color}] upright planes,
//   region {order, from, to, low, high, bars} the body under the surface, or columns that fill it.
// kind 'flat': planes [[a, b, c, d]] for ax + by + cz = d, sheets [[p, q, r, s]] with four corners.
// equal: true when one step is as long on every axis, false when z is stretched. Left out, it depends.
// All: lines [{a, b, color}], arrows [{to, name, color}] from zero, points [{at, name, color}].
import {drawRevolved, revolvedOutline, cleanRevolved, reachOf as revolvedReach} from './revolve.js';
import {readTwo} from '../formula.js';
import {readTree, rootSurface} from '../expression.js';
import {goodThree, netOf, slices} from '../ranges.js';
import {grid, levelLines, regionOf, cleanRegion, goodPair, steps} from '../levels.js';

const RAD = Math.PI / 180, SQUARES = 40, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
const say = v => String(Number(v.toPrecision(6))).replace('-', '−');
const between = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
// The part of a flat piece where side(p) ≥ 0.
function keepSide(poly, side) {
  const out = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = side(p), b = side(q); if (a >= 0) out.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) out.push(between(p, q, a / (a - b))); });
  return out;
}
const lay = ([x0, x1, y0, y1, z0, z1], equal) => {
  const flat = equal === true;
  const half = Math.max(x1 - x0, y1 - y0, flat ? z1 - z0 : 0) / 2, natural = (z1 - z0) / half, high = flat || (equal !== false && natural > 0.7 && natural < 2.4) ? natural : 1.5, kz = high / (z1 - z0), mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  // From x, y, z to [right, up, towards the viewer]: x comes forward, y goes right and z up.
  return {put: ([x, y, z]) => [(y - mid[1]) / half, (z - mid[2]) * kz, (x - mid[0]) / half], reach: Math.hypot((x1 - x0) / 2 / half, (y1 - y0) / 2 / half, high / 2) * 1.02, kz: kz * half};
};
const known = new Map();
const SHAPE = ['kind', 'box', 'equal', 'equation', 'text', 'levels', 'curves', 'sheet', 'walls', 'region', 'planes', 'sheets', 'lines', 'arrows', 'points', 'names'];
const roots = new Map();
// The whole surface behind z = a + c√(…), or null. above(p) ≥ 0 on the half that is meant.
export function rootOf(text) {
  if (!roots.has(text)) { let r = null; try { r = rootSurface(readTree(text, 'xy')); if (r && !goodThree(r.equation)) r = null; if (r) { const a = readTwo(r.a), c = readTwo(r.c); r.above = ([x, y, z]) => (z - a(x, y)) * c(x, y); } } catch { /* drawn as it is */ } if (roots.size > 60) roots.clear(); roots.set(text, r); }
  return roots.get(text);
}
function build(o) {
  const key = JSON.stringify(SHAPE.map(k => o[k])); if (known.has(key)) return known.get(key);
  const made = (o.kind === 'flat' ? flat : surface)(o); if (known.size > 24) known.delete(known.keys().next().value);
  known.set(key, made); return made;
}

/* ---------- what everything has ---------- */
function frameLines(o) {
  const [x0, x1, y0, y1, z0, z1] = o.box, zero = [clamp(0, x0, x1), clamp(0, y0, y1), clamp(0, z0, z1)], ends = [[x0, x1], [y0, y1], [z0, z1]].map((r, i) => [...r, o.names?.[i] ?? 'xyz'[i]]);
  return ends.map(([a, b, name], i) => {
    const at = v => zero.map((w, j) => j === i ? v : w), over = (b - a) * 0.14, step = nice((b - a) / 5), ticks = [];
    for (let k = Math.ceil(a / step - 1e-9); k <= b / step + 1e-9; k++) if (Math.abs(k * step - zero[i]) > step * 0.3) ticks.push([at(k * step), say(k * step)]);
    return {from: at(a), to: at(b + over), name, ticks};
  });
}
// The part of a straight line inside the box, or null.
function within([x0, x1, y0, y1, z0, z1], a, b) {
  let s = 0, e = 1; [[x0, x1], [y0, y1], [z0, z1]].forEach(([low, high], i) => { const d = b[i] - a[i]; if (Math.abs(d) < 1e-12) { if (a[i] < low - 1e-9 || a[i] > high + 1e-9) e = -1; return; } const [p, q] = [(low - a[i]) / d, (high - a[i]) / d].sort((u, v) => u - v); s = Math.max(s, p); e = Math.min(e, q); });
  return s < e ? [between(a, b, s), between(a, b, e)] : null;
}

/* ---------- surfaces ---------- */
function surface(o) {
  const {put, reach} = lay(o.box, o.equal), [x0, x1, y0, y1, z0, z1] = o.box, f = o.text && readTwo(o.text), faces = [], strokes = [], n = SQUARES;
  // Only what may stick out is cut: the ground of a surface z = f(x, y) always fits.
  const upright = poly => keepSide(keepSide(poly, p => p[2] - z0), p => z1 - p[2]), all = poly => { let p = upright(poly); for (const side of [q => q[0] - x0, q => x1 - q[0], q => q[1] - y0, q => y1 - q[1]]) p = keepSide(p, side); return p; }, fits = o.region || o.equation ? all : upright, face = (poly, look) => { const p = fits(poly); if (p.length > 2) faces.push({p: p.map(put), ...look}); };
  const line = (pts, look) => { for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], piece = within(o.box, p, q); if (piece) strokes.push({p: piece.map(put), ...look}); } };
  // z = 2 + √(…) is the upper half of a smooth surface, so it is drawn from that one: its edge is not torn.
  const half = !o.equation && !o.region && rootOf(o.text), whole = o.equation ?? half?.equation;
  if (whole) {
    const net = half ? netOf(whole, o.box).map(p => keepSide(p, half.above)).filter(p => p.length > 2) : netOf(whole, o.box); for (const p of net) face(p, {body: true});
    for (const [axis, a, b] of [['x', x0, x1], ['y', y0, y1]]) for (const c of steps([a, b], 9)) for (const s of slices(net, axis, c)) line(s, {thin: true, lift: 1});
    for (const c of o.levels ?? []) for (const s of slices(net, 'z', c)) line(s, {level: true, lift: 1.4});
    for (const w of o.walls ?? []) for (const s of slices(net, w.axis, w.axis === 'z' && half && w.at === half.from ? w.at + (z1 - z0) * (net[0]?.some(q => q[2] < w.at - 1e-9) ? -1e-4 : 1e-4) : w.at)) line(s, {color: w.color, lift: 2});
  } else if (o.region) body(o, f, face, line);
  else {
    const {xs, ys, v} = grid(o.text, o.box.slice(0, 4), n, n);
    // At the edge of the domain the last place with a value is looked for.
    const last = (p, q) => { let [a, b] = [p, q], z = f(...p); for (let k = 0; k < 16; k++) { const m = between(a, b, 0.5), w = f(...m); if (Number.isNaN(w)) b = m; else { a = m; z = w; } } return [...a, z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [xs[a], ys[b], v[a][b]]), good = c.map(p => !Number.isNaN(p[2])), count = good.filter(Boolean).length;
      if (count === 4) {
        // A square that leaps from one end to the other stands over a pole.
        const h = c.map(p => p[2]); if (Math.min(...h) < z0 && Math.max(...h) > z1) continue;
        face(c, {body: true});
      } else if (count) { const poly = c.flatMap((p, k) => { const next = (k + 1) % 4; return [...(good[k] ? [p] : []), ...(good[k] !== good[next] ? [good[k] ? last(p.slice(0, 2), c[next].slice(0, 2)) : last(c[next].slice(0, 2), p.slice(0, 2))] : [])]; }); if (poly.length > 2) face(poly, {body: true}); }
      for (const [on, p, q] of [[i % 4 === 0 && good[0] && good[3], c[0], c[3]], [j % 4 === 0 && good[0] && good[1], c[0], c[1]]]) if (on && Math.abs(p[2] - q[2]) < z1 - z0) line([p, q], {thin: true, lift: 1});
      // At the edge of the domain the thin lines go on to the edge.
      for (const [on, a, b] of [[i % 4 === 0, 0, 3], [j % 4 === 0, 0, 1]]) if (on && good[a] !== good[b]) { const [p, q] = good[a] ? [c[a], c[b]] : [c[b], c[a]]; line([p, last(p.slice(0, 2), q.slice(0, 2))], {thin: true, lift: 1}); }
    }
  }
  const lifted = (text, value) => levelLines(text, value, o.box.slice(0, 4), 64, 64).map(run => run.map(([x, y]) => [x, y, f(x, y)]).filter(p => !Number.isNaN(p[2])));
  if (!whole) for (const c of o.levels ?? []) for (const run of lifted(o.text, c)) line(run.map(([x, y]) => [x, y, c]), {level: true, lift: 1.4});
  for (const c of f ? o.curves ?? [] : []) for (const run of lifted(c.text, 0)) line(run, {color: c.color, lift: 2});
  const plate = (at, m, color, alpha) => { for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) face([at(i / m, j / m), at((i + 1) / m, j / m), at((i + 1) / m, (j + 1) / m), at(i / m, (j + 1) / m)], {color, alpha}); };
  if (o.sheet) { const {at: [a, b, c], slopes: [p, q], color} = o.sheet, w = Math.min(x1 - x0, y1 - y0) * 0.26; plate((i, j) => { const x = clamp(a + (2 * i - 1) * w, x0, x1), y = clamp(b + (2 * j - 1) * w, y0, y1); return [x, y, c + p * (x - a) + q * (y - b)]; }, 12, color, 0.62); }
  for (const w of o.walls ?? []) plate((i, j) => w.axis === 'x' ? [w.at, y0 + (y1 - y0) * i, z0 + (z1 - z0) * j] : w.axis === 'z' ? [x0 + (x1 - x0) * i, y0 + (y1 - y0) * j, w.at] : [x0 + (x1 - x0) * i, w.at, z0 + (z1 - z0) * j], 14, w.color, 0.3);
  for (const l of o.lines ?? []) { const m = 30; line(Array.from({length: m + 1}, (_, i) => between(l.a, l.b, i / m)), {color: l.color, lift: 2.4}); }
  return {put, reach, faces, strokes, axes: frameLines(o)};
}
// The body between the region on the floor and the surface: either whole, or as n · n columns.
function body(o, f, face, line) {
  const {region: r} = o, {place, ends} = regionOf(r), height = p => { const z = f(...p); return Number.isNaN(z) ? 0 : z; };
  const wall = (p, q, look) => face([[...p, 0], [...q, 0], [...q, height(q)], [...p, height(p)]], look);
  if (r.bars) {
    for (const [corners, z] of columns(r, o.text)) {
      const top = corners.map(p => [...p, z]), low = corners.map(p => [...p, 0]); face(top, {body: true, edge: true});
      corners.forEach((_, k) => { const m = (k + 1) % corners.length; if (Math.hypot(corners[k][0] - corners[m][0], corners[k][1] - corners[m][1]) > 1e-12) face([low[k], low[m], top[m], top[k]], {body: true, edge: true}); });
    }
    return;
  }
  const n = r.order === 'polar' ? 48 : 32, m = 16, at = (i, j) => { const t = r.from + (r.to - r.from) * i / n, [a, b] = ends(t); return place(t, a + (b - a) * j / m); };
  const net = Array.from({length: n + 1}, (_, i) => Array.from({length: m + 1}, (_, j) => at(i, j))), up = p => [...p, height(p)], floor = p => [...p, 0];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = [net[i][j], net[i + 1][j], net[i + 1][j + 1], net[i][j + 1]]; face(c.map(up), {body: true}); face(c.map(floor), {color: r.color, floor: true}); }
  for (let i = 0; i < n; i++) for (const j of [0, m]) { wall(net[i][j], net[i + 1][j], {body: true, side: true}); line([up(net[i][j]), up(net[i + 1][j])], {thin: true, lift: 1.5}); }
  // A whole turn has no walls at its two ends.
  if (r.order !== 'polar' || r.to - r.from < 2 * Math.PI - 1e-6) for (const i of [0, n]) for (let j = 0; j < m; j++) { wall(net[i][j], net[i][j + 1], {body: true, side: true}); line([up(net[i][j]), up(net[i][j + 1])], {thin: true, lift: 1.5}); }
}
// Columns for a sum over a region: [[corners, height, area], …].
export function columns(r, text) {
  const {place, ends, size} = regionOf(r), f = readTwo(text), n = r.bars, dt = (r.to - r.from) / n, out = [];
  for (let i = 0; i < n; i++) {
    const t = r.from + (i + 0.5) * dt, [a, b] = ends(t), ds = (b - a) / n;
    for (let j = 0; j < n; j++) { const s = a + (j + 0.5) * ds, z = f(...place(t, s)), box = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => place(t + u * dt, s + v * ds)); out.push([box, Number.isNaN(z) ? 0 : z, Math.abs(ds) * dt * Math.abs(size(t, s))]); }
  }
  return out;
}

/* ---------- planes and vectors ---------- */
const minus = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d], unit = v => { const l = Math.hypot(...v) || 1; return v.map(w => w / l); };
// The part of a plane inside the box, its corners in order.
export function planeInBox([a, b, c, d], [x0, x1, y0, y1, z0, z1]) {
  const n = [a, b, c], long = Math.hypot(...n); if (!(long > 0)) return [];
  const start = n.map(v => v * d / long ** 2), u = unit(cross(n, Math.abs(n[0]) < 0.7 * long ? [1, 0, 0] : [0, 1, 0])), w = unit(cross(n, u)), far = Math.hypot(x1 - x0, y1 - y0, z1 - z0) + Math.hypot(...start) * 2 + Math.max(...[x0, x1, y0, y1, z0, z1].map(Math.abs));
  let poly = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => start.map((v, k) => v + far * (i * u[k] + j * w[k])));
  for (const [i, low, high] of [[0, x0, x1], [1, y0, y1], [2, z0, z1]]) { if (poly.length) poly = keepSide(poly, p => p[i] - low); if (poly.length) poly = keepSide(poly, p => high - p[i]); }
  return poly.length > 2 ? poly : [];
}
function flat(o) {
  const {put, reach} = lay(o.box, true), faces = [], strokes = [], cuts = [];
  const add = (poly, look) => { if (poly.length < 3) return; const p = poly.map(put), n = unit(cross(minus(p[1], p[0]), minus(p[2], p[0]))); faces.push({p, ...look}); if (!cuts.some(c => Math.abs(Math.abs(dot(c.n, n)) - 1) < 1e-9 && Math.abs(dot(c.n, p[0]) - c.d) < 1e-9)) cuts.push({n, d: dot(n, p[0])}); };
  const shown = (o.planes ?? []).map(p => planeInBox(p.n, o.box)); shown.forEach((poly, i) => add(poly, {color: o.planes[i].color, alpha: 0.6}));
  for (const s of o.sheets ?? []) add(s.p, {color: s.color, alpha: 0.4});
  // Where two planes meet.
  (o.planes ?? []).forEach((p, i) => o.planes.slice(i + 1).forEach(q => {
    const way = cross(p.n, q.n), long = dot(way, way); if (long < 1e-12 * dot(p.n, p.n) * dot(q.n, q.n)) return;
    const at = cross(minus(q.n.slice(0, 3).map(v => v * p.n[3]), p.n.slice(0, 3).map(v => v * q.n[3])), way).map(v => v / long), far = 1e3 * Math.max(...o.box.map(Math.abs)) / Math.sqrt(long), piece = within(o.box, at.map((v, k) => v - far * way[k]), at.map((v, k) => v + far * way[k]));
    if (piece) strokes.push({p: piece.map(put), ink: true});
  }));
  for (const l of o.lines ?? []) { const piece = within(o.box, l.a, l.b); if (piece) strokes.push({p: piece.map(put), color: l.color, dash: l.dash}); }
  for (const a of o.arrows ?? []) strokes.push({p: [put([0, 0, 0]), put(a.to)], color: a.color, bold: true});
  return {put, reach, faces, strokes, cuts, axes: frameLines(o)};
}
// Far things first. Each cut parts everything into what is behind it, on it and before it.
function inOrder(pieces, cuts, eye) {
  if (!cuts.length || pieces.length < 2) return pieces;
  const [{n, d}, ...rest] = cuts, side = p => { const v = dot(n, p) - d; return Math.abs(v) < 1e-9 ? 0 : v; }, front = [], back = [], on = [];
  for (const s of pieces) {
    const at = s.p.map(side); if (at.every(v => v === 0)) { on.push(s); continue; }
    if (at.every(v => v >= 0)) { front.push(s); continue; } if (at.every(v => v <= 0)) { back.push(s); continue; }
    if (s.p.length === 2) { const m = between(s.p[0], s.p[1], at[0] / (at[0] - at[1])); (at[0] > 0 ? front : back).push({...s, p: [s.p[0], m]}); (at[1] > 0 ? front : back).push({...s, p: [m, s.p[1]]}); }
    else { front.push({...s, p: keepSide(s.p, side)}); back.push({...s, p: keepSide(s.p, p => -side(p))}); }
  }
  const [far, near] = dot(n, eye) > 0 ? [back, front] : [front, back];
  return [...inOrder(far, rest, eye), ...on.sort((a, b) => b.p.length - a.p.length), ...inOrder(near, rest, eye)];
}

/* ---------- drawing ---------- */
const mix = (hex, light) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), to = light > 0 ? 255 : 0, k = Math.abs(light); return `rgb(${c.map(v => Math.round(v + (to - v) * k)).join()})`; };
export const reachOf = o => { if (!o.kind) return revolvedReach(o); try { return build(o).reach; } catch { return 1; } };
export function drawSpace(ctx, o, body, ink, FONT, colourOf, paper) {
  if (!o.kind) { drawRevolved(ctx, o, body, ink, FONT); return; }
  let made; try { made = build(o); } catch { return; }
  const {put, reach, faces, strokes, axes} = made, k = o.scale, [c, s, kp, n] = [Math.cos(o.yaw * RAD), Math.sin(o.yaw * RAD), Math.cos(o.pitch * RAD), Math.sin(o.pitch * RAD)];
  const turn = ([x, y, z]) => { const u = c * x + s * z, w = -s * x + c * z; return [u, kp * y - n * w, n * y + kp * w]; }, at = p => [o.x + p[0] * k, o.y - p[1] * k], eye = [-s * kp, n, c * kp];
  const shaded = p => { const a = minus(p[1], p[0]), v = minus(p[2], p[0]); let m = cross(a, v); if (p.length > 3 && Math.hypot(...m) < 1e-12) m = cross(v, minus(p[3], p[0])); m = unit(m); if (m[2] < 0) m = m.map(w => -w); return 0.3 + (m[0] * -0.35 + m[1] * 0.5 + m[2] * 0.79 - 0.45) * 0.75; };
  const slight = reach * 0.016, wide = o.size, axisLines = axes.flatMap(a => { const m = made.cuts ? 1 : 60, p = put(a.from), q = put(a.to); return Array.from({length: m}, (_, i) => ({p: [between(p, q, i / m), between(p, q, (i + 1) / m)], axis: true})); });
  let all = [...faces, ...strokes, ...axisLines];
  if (made.cuts) all = inOrder(all, made.cuts, eye).map(q => ({...q, t: q.p.map(turn)}));
  else all = all.map(q => { const t = q.p.map(turn); return {...q, t, depth: t.reduce((v, p) => v + p[2], 0) / t.length + (q.lift ?? 0) * slight}; }).sort((a, b) => a.depth - b.depth);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const q of all) {
    ctx.beginPath(); q.t.forEach((p, i) => i ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p)));
    if (q.p.length === 2) {
      ctx.strokeStyle = q.color ? colourOf(q.color) : ink; ctx.globalAlpha = q.thin ? 0.35 : q.level ? 0.75 : 1; ctx.lineWidth = q.thin ? Math.max(0.6, wide * 0.25) : q.level ? wide * 0.6 : q.axis ? wide * 0.7 : q.bold ? wide * 1.5 : wide * 1.2;
      if (q.dash) ctx.setLineDash([6 + wide, 5 + wide]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; continue;
    }
    ctx.closePath(); const light = shaded(q.t), base = q.body ? body : colourOf(q.color); ctx.globalAlpha = q.alpha ?? 1;
    ctx.fillStyle = q.alpha ? base : mix(base, q.floor ? 0.25 : light - (q.side ? 0.12 : 0)); ctx.fill();
    if (q.edge) { ctx.strokeStyle = ink; ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(0.6, wide * 0.25); ctx.stroke(); } else if (!q.alpha) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke(); }
    else if (made.cuts) { ctx.strokeStyle = base; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.6; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  // Axes shine through as thin dashed lines, with their names and numbers.
  const font = clamp(reach * k * 0.1, 10, 28), head = 6 + wide * 2, tip = (a, b, colour) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 1) return null; const d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]; ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(...b); for (const w of [-1, 1]) ctx.lineTo(b[0] - d[0] * head - w * d[1] * head * 0.42, b[1] - d[1] * head + w * d[0] * head * 0.42); ctx.fill(); return d; };
  const write = (text, x, y, colour) => { ctx.strokeStyle = paper ?? '#ffffff'; ctx.lineWidth = 3.5; ctx.globalAlpha = 0.75; ctx.strokeText(text, x, y); ctx.globalAlpha = 1; ctx.fillStyle = colour; ctx.fillText(text, x, y); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const a of axes) {
    const p = at(turn(put(a.from))), q = at(turn(put(a.to))), long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    ctx.strokeStyle = ink; ctx.globalAlpha = 0.35; ctx.setLineDash([5, 6]); ctx.lineWidth = wide * 0.5; ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (long < font * 1.5) continue;
    const d = tip(p, q, ink), away = [-d[1], d[0]], down = away[1] > 0 || (away[1] === 0 && away[0] < 0) ? 1 : -1;
    ctx.font = `italic 600 ${font}px ${FONT}`; write(a.name, q[0] + d[0] * font * 0.65, q[1] + d[1] * font * 0.65, ink);
    if (long < font * 5) continue;
    ctx.font = `${font * 0.72}px ${FONT}`;
    for (const [v, text] of a.ticks) { const u = at(turn(put(v))); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(...u, wide * 0.55 + 0.6, 0, 7); ctx.fill(); write(text, u[0] + away[0] * down * font * 0.75, u[1] + away[1] * down * font * 0.75, ink); }
  }
  ctx.font = `600 ${font}px ${FONT}`;
  for (const a of o.arrows ?? []) { const p = at(turn(put([0, 0, 0]))), q = at(turn(put(a.to))), d = tip(p, q, colourOf(a.color)) ?? [0, -1]; if (a.name) write(a.name, q[0] + d[0] * font * 0.9, q[1] + d[1] * font * 0.9, colourOf(a.color)); }
  for (const p of o.points ?? []) { const q = at(turn(put(p.at))); ctx.fillStyle = colourOf(p.color); ctx.beginPath(); ctx.arc(...q, wide * 0.8 + 2.6, 0, 7); ctx.fill(); if (p.name) write(p.name, q[0] + font * 0.8, q[1] - font * 0.75, colourOf(p.color)); }
  ctx.restore();
}
export function spaceOutline(o) { if (!o.kind) return revolvedOutline(o); const r = reachOf(o) * o.scale * 1.12; return [[o.x - r, o.y - r], [o.x + r, o.y - r], [o.x + r, o.y + r], [o.x - r, o.y + r], [o.x - r, o.y - r]]; }

/* ---------- from a file ---------- */
const real = v => Number.isFinite(v) && Math.abs(v) < 1e9, spot = p => Array.isArray(p) && p.length === 3 && p.every(real), many = (v, most, good) => (Array.isArray(v) ? v : []).slice(0, most).filter(good), some = (key, list) => list.length ? {[key]: list} : {};
export function cleanSpace(o, colour) {
  if (!o.kind) return cleanRevolved(o);
  const {box} = o; if (!['surface', 'equation', 'flat'].includes(o.kind) || ![o.x, o.y, o.scale, o.yaw, o.pitch].every(Number.isFinite) || !(o.scale > 0) || !Array.isArray(box) || box.length !== 6 || !box.every(real) || [0, 2, 4].some(i => !(box[i] < box[i + 1]))) return null;
  const name = v => typeof v === 'string' ? v.slice(0, 12) : '', made = {kind: o.kind, x: o.x, y: o.y, scale: o.scale, yaw: o.yaw % 360, pitch: clamp(o.pitch, -90, 90), box: [...box], ...(typeof o.equal === 'boolean' && {equal: o.equal}), ...(Array.isArray(o.names) && o.names.length === 3 && {names: o.names.map(name)}),
    ...some('lines', many(o.lines, 40, l => spot(l?.a) && spot(l.b)).map(l => ({a: [...l.a], b: [...l.b], color: colour(l.color), ...(l.dash === true && {dash: true})}))),
    ...some('points', many(o.points, 60, p => spot(p?.at)).map(p => ({at: [...p.at], name: name(p.name), color: colour(p.color)})))};
  if (o.kind !== 'flat') {
    if (o.kind === 'surface' ? !goodPair(o.text) : !goodThree(o.equation) || (o.text !== undefined && !goodPair(o.text))) return null;
    const {sheet, region} = o, r = cleanRegion(region);
    Object.assign(made, {...(o.text !== undefined && {text: o.text}), ...(o.kind === 'equation' && {equation: o.equation}), ...some('levels', many(o.levels, 60, real)), ...some('curves', many(o.curves, 10, c => goodPair(c?.text)).map(c => ({text: c.text, color: colour(c.color)}))), ...some('walls', many(o.walls, 4, w => ['x', 'y', 'z'].includes(w?.axis) && real(w.at)).map(w => ({axis: w.axis, at: w.at, color: colour(w.color)}))),
      ...(sheet && spot(sheet.at) && Array.isArray(sheet.slopes) && sheet.slopes.length === 2 && sheet.slopes.every(real) && {sheet: {at: [...sheet.at], slopes: [...sheet.slopes], color: colour(sheet.color)}}), ...(r && o.kind === 'surface' && {region: {...r, color: colour(region.color), ...(region.bars > 0 && {bars: clamp(Math.round(region.bars), 1, 30)})}})});
  } else Object.assign(made, some('planes', many(o.planes, 6, p => Array.isArray(p?.n) && p.n.length === 4 && p.n.every(real)).map(p => ({n: [...p.n], color: colour(p.color)}))), some('sheets', many(o.sheets, 12, s => Array.isArray(s?.p) && s.p.length > 2 && s.p.length < 9 && s.p.every(spot)).map(s => ({p: s.p.map(q => [...q]), color: colour(s.color)}))), some('arrows', many(o.arrows, 12, a => spot(a?.to)).map(a => ({to: [...a.to], name: name(a.name), color: colour(a.color)}))));
  try { build(made); return made; } catch { return null; }
}
