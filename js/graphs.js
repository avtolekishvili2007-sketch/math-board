// Works out the curve of a function on a pair of axes: where it runs, where it breaks, and its
// special points. Everything is in values, not page units; ku and kv say how long one unit is.
import {readFormula} from './formula.js';

const MOST = 24000, near = (a, b, e) => Math.abs(a - b) < e;
function bisect(good, bad, test) { for (let i = 0; i < 60; i++) { const m = (good + bad) / 2; if (m === good || m === bad) break; if (test(m)) good = m; else bad = m; } return good; }
const tidy = v => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(r - v) < 2e-8 ? r : v; };

// Gives {runs: [[[x, y], …], …], spots: [[x, y], …], dots: [{at, open}], vertical}
export function curveOf(text, {x0, x1, y0, y1}, ku, kv) {
  const {f, free, vertical, low, high, holes} = readFormula(text);
  if (vertical !== undefined) return {runs: vertical >= x0 && vertical <= x1 ? [[[vertical, y0], [vertical, y1]]] : [], spots: [], dots: []};
  // About one step for half a unit of the page. Whole divisions are always among the steps.
  const count = Math.min(4000, Math.max(200, Math.ceil((x1 - x0) * ku * 2))), runs = [], pad = 40 / kv, top = y1 + pad, bottom = y0 - pad, fine = 1.2 / kv;
  const xs = [...new Set([...Array.from({length: count + 1}, (_, i) => x0 + (x1 - x0) * i / count), ...Array.from({length: Math.min(2000, Math.floor(x1) - Math.ceil(x0) + 1)}, (_, i) => Math.ceil(x0) + i), ...[low, high].filter(l => l && l.at > x0 && l.at < x1).map(l => l.at)])].sort((a, b) => a - b);
  let run = null, total = 0;
  const start = p => { run = [p]; runs.push(run); }, push = p => { if (run) run.push(p); else start(p); total++; }, stop = () => { run = null; };
  const beyond = (a, b) => (a > top && b > top) || (a < bottom && b < bottom);
  // Goes from a, already drawn, to b, and looks closer where the curve is steep.
  function go([a, u], [b, v], deep) {
    if (Number.isNaN(u) && Number.isNaN(v)) return;
    if (Number.isNaN(u)) { const e = bisect(b, a, x => !Number.isNaN(f(x))); start([e, f(e)]); if (e !== b) go([e, f(e)], [b, v], deep); return; }
    if (Number.isNaN(v)) { const e = bisect(a, b, x => !Number.isNaN(f(x))); if (e !== a) go([a, u], [e, f(e)], deep); stop(); return; }
    if (near(u, v, fine) || beyond(u, v) || total > MOST) { push([b, v]); return; }
    const m = (a + b) / 2;
    // However close one looks, the ends stay apart: the curve is broken here.
    if (deep > 44 || m === a || m === b) { stop(); start([b, v]); return; }
    const w = f(m); go([a, u], [m, w], deep + 1); go([m, w], [b, v], deep + 1);
  }
  let last = [xs[0], f(xs[0])]; if (!Number.isNaN(last[1])) start(last);
  const values = [last];
  for (const x of xs.slice(1)) { const next = [x, f(x)]; go(last, next, 0); values.push(next); last = next; }

  // Special points: where it crosses the axes, its turning points, and holes such as (x²−1)/(x−1) at 1.
  const spots = [], dots = [], within = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1, spot = (x, y) => { x = tidy(x); y = tidy(y); if (within(x, y) && !spots.some(s => near(s[0], x, 1e-6) && near(s[1], y, 1e-6))) spots.push([x, y]); };
  const crosses = g => { const out = []; for (let i = 1; i < xs.length; i++) { const a = g(xs[i - 1]), b = g(xs[i]); if (a === 0) out.push(xs[i - 1]); else if (a * b < 0) out.push(bisect(xs[i - 1], xs[i], x => g(x) * a > 0)); } if (g(xs.at(-1)) === 0) out.push(xs.at(-1)); return out; };
  if (values.filter(v => v[1] === 0).length < 50) for (const x of crosses(f)) if (near(f(tidy(x)), 0, 1e-6 * (y1 - y0))) spot(x, 0);
  if (x0 <= 0 && x1 >= 0 && !Number.isNaN(f(0))) spot(0, f(0));
  for (let i = 1; i < values.length - 1; i++) {
    const [[a, u], [, v], [c, w]] = [values[i - 1], values[i], values[i + 1]], way = v > u && v > w ? 1 : v < u && v < w ? -1 : 0;
    if (!way || !near(u, w, 0.5 * (y1 - y0))) continue;
    let l = a, r = c; for (let k = 0; k < 90; k++) { const p = l + (r - l) / 3, q = r - (r - l) / 3; if (way * f(p) < way * f(q)) l = p; else r = q; }
    const x = (l + r) / 2, nice = Math.round(x * 1e4) / 1e4, best = near(nice, x, 1e-5 * (x1 - x0)) && way * f(nice) >= way * f(x) - 1e-12 ? nice : x; spot(best, f(best));
  }
  for (const h of holes) for (const x of crosses(h)) {
    const c = tidy(x), e = 1e-6 * (x1 - x0), [l, r] = [f(c - e), f(c + e)];
    if (near(l, r, 1e-3 * (y1 - y0)) && within(c, (l + r) / 2) && !dots.some(d => near(d.at[0], c, 1e-6))) dots.push({at: [c, tidy(Math.round((l + r) / 2 * 1e6) / 1e6)], open: true});
  }
  // The ends that were typed: a full dot belongs to the graph, an empty one does not.
  for (const [end, s] of [[low, 1], [high, -1]]) if (end) { let v = free(end.at); if (Number.isNaN(v)) { const w = f(end.at + s * 1e-7 * (x1 - x0)); if (near(w, f(end.at + s * 2e-7 * (x1 - x0)), 1e-3 * (y1 - y0))) v = w; } if (!Number.isNaN(v) && within(end.at, v)) { dots.push({at: [end.at, v], open: end.open || Number.isNaN(free(end.at))}); spot(end.at, v); } }
  return {runs: runs.filter(r => r.length > 1), spots: spots.slice(0, 200), dots};
}
// Where two graphs meet.
export function meetings(one, two, {x0, x1, y0, y1}) {
  const [a, b] = [one, two].map(readFormula), out = [], add = x => { const y = (a.f ?? b.f)(tidy(x)); if (y >= y0 && y <= y1) out.push([tidy(x), tidy(y)]); };
  if (a.vertical !== undefined || b.vertical !== undefined) { if (a.f || b.f) add(a.vertical ?? b.vertical); return out; }
  const g = x => a.f(x) - b.f(x), N = 1500, at = i => x0 + (x1 - x0) * i / N;
  let u = g(at(0)), flat = 0;
  for (let i = 1; i <= N; i++) {
    const v = g(at(i));
    if (u === 0) { flat++; add(at(i - 1)); } else if (u * v < 0) { const x = bisect(at(i - 1), at(i), q => g(q) * u > 0); if (Math.abs(g(tidy(x))) < 1e-5 * (y1 - y0)) add(x); }
    u = v;
  }
  if (u === 0) add(at(N));
  return flat > 50 ? [] : out;
}
