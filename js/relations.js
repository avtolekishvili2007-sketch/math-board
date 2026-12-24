// The picture of an equation or an inequality with x and y: x² + y² = 9, y > x + 1, or several of them at once.
// Everything is in values, not page units.
import {readGraph} from './formula.js';
import {gridOf, traceLines} from './levels.js';

const tidy = v => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(r - v) < 2e-7 ? r : v; }, EDGE = 1e-9;
const near = (p, q, e) => Math.abs(p[0] - q[0]) < e && Math.abs(p[1] - q[1]) < e;
// Whether a place belongs to every condition except one. Edges belong to it here, also those of < and >.
const holds = (all, but) => (x, y) => all.every(c => c === but || c.F(x, y) <= EDGE * 1e3);
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
// The last place where good is still true, on the way from p, where it is, to q, where it is not.
function last(p, q, good) { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (good(...mix(p, q, m))) a = m; else b = m; } return mix(p, q, a); }

// Where a function of one number is zero: it crosses there or only touches.
export function zeros(g, from, to, N = 1500) {
  const out = [], at = i => from + (to - from) * i / N, v = Array.from({length: N + 1}, (_, i) => g(at(i))), size = Math.max(1e-9, ...v.filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b).slice(0, Math.ceil(N / 2)));
  if (v.filter(u => u === 0).length > 50) return [];
  const add = t => { t = tidy(t); if (!out.some(u => Math.abs(u - t) < 1e-7 * (to - from))) out.push(t); };
  for (let i = 0; i <= N; i++) {
    if (v[i] === 0) { add(at(i)); continue; } if (!i || v[i - 1] === 0) continue;
    if (v[i - 1] * v[i] < 0) {
      let [a, b] = [at(i - 1), at(i)]; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (g(m) * v[i - 1] > 0) a = m; else b = m; }
      // Beside a pole the sign changes too, but the value does not come near zero.
      const z = Math.min(Math.abs(g(a)), Math.abs(g(b)), Math.abs(g(tidy((a + b) / 2)))); if (z < 1e-5 * size) add((a + b) / 2);
    } else if (i < N && Math.abs(v[i]) < Math.abs(v[i - 1]) && Math.abs(v[i]) <= Math.abs(v[i + 1]) && v[i] * v[i + 1] > 0) {
      let [a, b] = [at(i - 1), at(i + 1)]; for (let k = 0; k < 80; k++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; if (Math.abs(g(p)) < Math.abs(g(q))) b = q; else a = p; }
      const t = Math.round((a + b) / 2 * 1e5) / 1e5; if (Math.abs(g(t)) < 1e-11 * Math.max(1, size)) add(t); else if (Math.abs(g((a + b) / 2)) < 1e-12 * size) add((a + b) / 2);
    }
  }
  return out;
}
// Where two curves F = 0 and G = 0 meet. runs is the drawing of the first one.
function meet(F, G, runs, reach) {
  const out = [], add = p => { if (!out.some(q => near(p, q, reach * 0.02))) out.push(p); };
  const slope = (f, x, y, h) => [(f(x + h, y) - f(x - h, y)) / 2 / h, (f(x, y + h) - f(x, y - h)) / 2 / h];
  // Newton's way for two equations at once.
  const refine = ([x, y]) => {
    for (let k = 0; k < 12; k++) { const u = F(x, y), v = G(x, y), [a, b] = slope(F, x, y, reach * 1e-4), [c, d] = slope(G, x, y, reach * 1e-4), k2 = a * d - b * c; if (!Number.isFinite(u + v + k2) || Math.abs(k2) < 1e-14) break; x -= (u * d - b * v) / k2; y -= (a * v - u * c) / k2; }
    return [x, y];
  };
  // The same curve typed in two ways has no meeting points of its own.
  const all = runs.flat(); if (all.filter(p => Math.abs(G(...p)) < 1e-5 * reach).length > Math.max(20, all.length * 0.3)) return [];
  for (const run of runs) {
    const g = run.map(p => G(...p));
    for (let i = 1; i < run.length; i++) {
      const cross = (g[i - 1] > 0) !== (g[i] > 0) && !Number.isNaN(g[i - 1] + g[i]), touch = !cross && i < run.length - 1 && Math.abs(g[i]) <= Math.abs(g[i - 1]) && Math.abs(g[i]) <= Math.abs(g[i + 1]);
      if (cross) { const p = last(run[i - 1], run[i], (x, y) => (G(x, y) > 0) === (g[i - 1] > 0)), q = refine(p), r = near(p, q, reach) ? q.map(tidy) : null; if (r && Math.abs(F(...r)) + Math.abs(G(...r)) < 1e-6 * (1 + Math.abs(g[i]) + Math.abs(g[i - 1]))) add(r); }
      // A line that only touches a circle: such a point is taken when its numbers are simple.
      else if (touch) for (const p of [run[i], mix(run[i - 1], run[i + 1], 0.5)]) { const q = refine(p), r = [q, p].filter(s => near(s, p, reach)).map(s => s.map(v => Math.round(v * 1e3) / 1e3)).find(s => Math.abs(F(...s)) < 1e-9 && Math.abs(G(...s)) < 1e-9); if (r) { add(r); break; } }
    }
  }
  return out;
}
const steps = (from, to, k, least, most) => { const units = Math.max(1, Math.round(to - from)), want = Math.min(most, Math.max(least, (to - from) * k / 5)); return units <= want ? units * Math.round(want / units) : Math.round(want); };
const gridFor = (F, {x0, x1, y0, y1}, ku, kv) => gridOf(F, [x0, x1, y0, y1], steps(x0, x1, ku, 90, 240), steps(y0, y1, kv, 70, 200));
// A line that never leaves one place is a single point and handled below.
const linesOf = g => traceLines(g, 0).filter(r => r.some(p => !near(p, r[0], 1e-7)));
const box = r => ([x, y]) => x >= r.x0 - 1e-9 && x <= r.x1 + 1e-9 && y >= r.y0 - 1e-9 && y <= r.y1 + 1e-9;

// Keeps the parts of the lines that satisfy good. ended hears where a line was cut.
function trimmed(runs, good, ended) {
  const out = [];
  for (const run of runs) {
    let now = null;
    run.forEach((p, i) => {
      const is = good(...p), was = i > 0 && good(...run[i - 1]);
      if (is && !was) { now = []; if (i) { const q = last(p, run[i - 1], good); now.push(q); ended(q); } out.push(now); }
      if (is) now.push(p); else if (was) { const q = last(run[i - 1], p, good); now.push(q); ended(q); now = null; }
    });
  }
  return out.filter(r => r.length > 1);
}
// The area where everything holds, as shapes that lie side by side: long strips inside, small corners at the edge.
function shadeOf(all, {xs, ys}) {
  const inside = (x, y) => all.every(c => c.F(x, y) <= 0), v = xs.map(x => ys.map(y => inside(x, y))), out = [];
  for (let j = 0; j < ys.length - 1; j++) {
    let from = -1;
    for (let i = 0; i < xs.length; i++) {
      const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], is = i < xs.length - 1 ? at.map(([a, b]) => v[a][b]) : [], full = is.length && is.every(Boolean);
      if (full && from < 0) from = i;
      if (!full && from >= 0) { out.push([[xs[from], ys[j]], [xs[i], ys[j]], [xs[i], ys[j + 1]], [xs[from], ys[j + 1]]]); from = -1; }
      if (full || !is.some(Boolean)) continue;
      const ring = []; at.forEach(([a, b], k) => { const [c, d] = at[(k + 1) % 4], p = [xs[a], ys[b]], q = [xs[c], ys[d]]; if (is[k]) ring.push(p); if (is[k] !== is[(k + 1) % 4]) ring.push(is[k] ? last(p, q, inside) : last(q, p, inside)); });
      if (ring.length > 2) out.push(ring);
    }
  }
  return out;
}
// Gives what curveOf gives, and also strict: which runs do not belong to the area, and shade: its shapes.
export function relationOf(text, range, ku, kv) {
  const {all, equation} = readGraph(text), within = box(range), runs = [], strict = [], spots = [], dots = [], drawn = new Map(), reach = Math.max(range.x1 - range.x0, range.y1 - range.y0) / 60;
  const spot = p => { p = p.map(tidy); if (within(p) && !spots.some(q => near(p, q, 1e-6))) spots.push(p); };
  for (const c of equation ? [equation] : all) {
    const g = gridFor(c.F, range, ku, kv), good = holds(all, c), lines = linesOf(g); drawn.set(c, lines);
    const ended = p => { if (!equation) return; const at = all.find(d => d !== c && Math.abs(d.F(...p)) < 1e-4); dots.push({at: p, open: !!at?.open}); spot(p); };
    for (const run of all.length > 1 ? trimmed(lines, good, ended) : lines) { runs.push(run); strict.push(c.open); }
    if (range.y0 <= 0 && range.y1 >= 0) for (const x of zeros(x => c.F(x, 0), range.x0, range.x1)) if (good(x, 0)) spot([x, 0]);
    if (range.x0 <= 0 && range.x1 >= 0) for (const y of zeros(y => c.F(0, y), range.y0, range.y1)) if (good(0, y)) spot([0, y]);
    // The highest, lowest and outermost places, when their numbers are simple.
    for (const run of lines) for (let i = 1; i < run.length - 1; i++) for (const k of [0, 1]) {
      const [a, b, d] = [run[i - 1][k], run[i][k], run[i + 1][k]]; if ((b - a) * (d - b) > 0 || (a === b && b === d)) continue;
      const p = [0, 1].map(j => Math.round((j === k ? b : (run[i - 1][j] + run[i + 1][j]) / 2) * 20) / 20); if (near(p, run[i], reach) && Math.abs(c.F(...p)) < EDGE && good(...p)) spot(p);
    }
  }
  if (!equation) all.forEach((c, i) => { for (const d of all.slice(i + 1)) for (const p of meet(c.F, d.F, drawn.get(c), reach)) if (all.every(e => e === c || e === d || e.F(...p) <= 1e-6)) spot(p); });
  // An equation such as x² + y² = 0 is a single point.
  if (equation && !drawn.get(equation).length) {
    const {F} = equation, {xs, ys, v} = gridFor(F, range, ku, kv); let best = null;
    v.forEach((row, i) => row.forEach((w, j) => { if (Number.isFinite(w) && (!best || Math.abs(w) < best[2])) best = [xs[i], ys[j], Math.abs(w)]; }));
    for (let h = reach; best && h > 1e-9;) { const [x, y, w] = best, next = [[h, 0], [-h, 0], [0, h], [0, -h]].map(([a, b]) => [x + a, y + b, Math.abs(F(x + a, y + b))]).sort((a, b) => a[2] - b[2])[0]; if (next[2] < w) best = next; else h /= 2; }
    if (best && best[2] < 1e-12) { const p = [tidy(best[0]), tidy(best[1])]; if (within(p) && holds(all, equation)(...p)) { dots.push({at: p, open: false}); spot(p); } }
  }
  return {runs, strict, spots: spots.slice(0, 200), dots, shade: equation ? null : shadeOf(all, gridFor(() => 0, range, ku, kv))};
}
// Where the graphs of two typed texts meet when at least one of them is an equation or an inequality.
export function relationMeetings(one, two, range) {
  const [a, b] = [one, two].map(readGraph), within = box(range), out = [], add = p => { p = p.map(tidy); if (within(p) && !out.some(q => near(p, q, 1e-6))) out.push(p); };
  const edges = g => g.equation ? [g.equation] : g.all, both = [a, b].filter(g => g.all), ok = (p, ...but) => both.every(g => g.all.every(c => but.includes(c) || c.F(...p) <= 1e-6));
  if (!a.all || !b.all) {
    const [r, f] = a.all ? [a, b] : [b, a];
    for (const c of edges(r)) {
      if (f.vertical !== undefined) { for (const y of zeros(y => c.F(f.vertical, y), range.y0, range.y1)) if (ok([f.vertical, y], c)) add([f.vertical, y]); }
      else for (const x of zeros(x => c.F(x, f.f(x)), range.x0, range.x1)) { const p = [x, f.f(x)]; if (ok(p, c)) add(p); }
    }
    return out;
  }
  const reach = Math.max(range.x1 - range.x0, range.y1 - range.y0) / 60;
  for (const c of edges(a)) { const lines = linesOf(gridFor(c.F, range, 40, 40)); for (const d of edges(b)) for (const p of meet(c.F, d.F, lines, reach)) if (ok(p, c, d)) add(p); }
  return out;
}
