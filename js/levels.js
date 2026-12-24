// Level lines of functions of x and y, and regions of the plane. Used by flat axes and by surfaces.
import {readFormula, readTwo} from './formula.js';

const kept = new Map(), keep = (key, make) => { if (!kept.has(key)) { if (kept.size > 120) kept.delete(kept.keys().next().value); kept.set(key, make()); } return kept.get(key); };
// The values of a function at the corners of a grid of squares.
export const grid = (text, [x0, x1, y0, y1], n, m) => keep(JSON.stringify([text, x0, x1, y0, y1, n, m]), () => gridOf(readTwo(text), [x0, x1, y0, y1], n, m));
// Lines where the function has the value c: [[[x, y], …], …].
export const levelLines = (text, c, range, n = 96, m = 72) => keep(JSON.stringify(['line', text, c, range, n, m]), () => traceLines(grid(text, range, n, m), c));
export const gridOf = (f, [x0, x1, y0, y1], n, m) => { const xs = Array.from({length: n + 1}, (_, i) => x0 + (x1 - x0) * i / n), ys = Array.from({length: m + 1}, (_, j) => y0 + (y1 - y0) * j / m); return {f, xs, ys, v: xs.map(x => ys.map(y => f(x, y)))}; };
export function traceLines({f, xs, ys, v}, c) {
  const n = xs.length - 1, m = ys.length - 1, spots = new Map(), ends = new Map();
  // Where one side of a square is crossed. A jump, as beside a pole, is no crossing.
  const spot = (i, j, up) => {
    const key = `${i},${j},${up ? 1 : 0}`; if (spots.has(key)) return spots.get(key) && key;
    const at = k => up ? [xs[i], ys[j] + (ys[j + 1] - ys[j]) * k] : [xs[i] + (xs[i + 1] - xs[i]) * k, ys[j]];
    let a = v[i][j] - c, b = (up ? v[i]?.[j + 1] : v[i + 1]?.[j]) - c, made = null, start = 0, stop = 1;
    // Where the function ends between two corners, the last place with a value takes the place of the corner.
    if ((up ? j < m : i < n) && Number.isNaN(a) !== Number.isNaN(b)) { let [good, none] = Number.isNaN(a) ? [1, 0] : [0, 1]; for (let k = 0; k < 24; k++) { const s = (good + none) / 2; if (Number.isNaN(f(...at(s)))) none = s; else good = s; } const z = f(...at(good)) - c; if (Number.isNaN(a)) { start = good; a = z; } else { stop = good; b = z; } }
    if (!Number.isNaN(a) && !Number.isNaN(b) && (a > 0) !== (b > 0)) {
      let [p, q, u, w] = [start, stop, a, b];
      for (let k = 0; k < 14; k++) { const s = (p + q) / 2, z = f(...at(s)) - c; if (Number.isNaN(z)) break; if ((z > 0) === (u > 0)) { p = s; u = z; } else { q = s; w = z; } }
      if (Math.abs(w - u) <= 0.2 * Math.abs(b - a) || Math.abs(b - a) < 1e-9) made = at(u === w ? p : p + (q - p) * u / (u - w));
    }
    spots.set(key, made); return made && key;
  };
  const join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!ends.has(p)) ends.set(p, []); ends.get(p).push(q); } };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const around = [spot(i, j, false), spot(i + 1, j, true), spot(i, j + 1, false), spot(i, j, true)], all = around.filter(Boolean);
    if (all.length === 2) join(...all);
    // Two lines through one square: the value in the middle tells which sides belong together.
    else if (all.length === 4) { const middle = f((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) - c, same = (middle > 0) === (v[i][j] - c > 0); join(around[0], around[same ? 1 : 3]); join(around[2], around[same ? 3 : 1]); }
  }
  const out = [], walk = start => { const line = [start]; let now = start; for (;;) { const next = ends.get(now)?.pop(); if (!next) break; const back = ends.get(next), k = back.indexOf(now); if (k >= 0) back.splice(k, 1); line.push(next); now = next; } if (line.length > 1) out.push(line.map(k => spots.get(k))); };
  for (const [key, next] of ends) if (next.length === 1) walk(key);
  for (const [key, next] of ends) while (next.length) walk(key);
  return out;
}
// A region between two edges. order 'x': from ≤ x ≤ to, low(x) ≤ y ≤ high(x); 'y': the other way round;
// 'polar': from ≤ φ ≤ to, low(φ) ≤ r ≤ high(φ). The edges are written with x for the outer letter.
export function regionOf({order, from, to, low, high}) {
  const a = readFormula(low).f, b = readFormula(high).f, e = (to - from) * 1e-9, inside = t => Math.min(to - e, Math.max(from + e, t)), read = (f, t) => { const v = f(t); return Number.isNaN(v) ? f(inside(t)) || 0 : v; };
  // place(t, s): t is the outer letter and s the inner one.
  const place = (t, s) => order === 'y' ? [s, t] : order === 'polar' ? [s * Math.cos(t), s * Math.sin(t)] : [t, s];
  return {place, ends: t => [read(a, t), read(b, t)], size: (t, s) => order === 'polar' ? s : 1};
}
export function regionEdge(r, n = 96) {
  const {place, ends} = regionOf(r), at = Array.from({length: n + 1}, (_, i) => r.from + (r.to - r.from) * i / n);
  return [...at.map(t => place(t, ends(t)[0])), ...at.reverse().map(t => place(t, ends(t)[1]))];
}
export const goodPair = text => { try { return typeof text === 'string' && text.length <= 400 && !!readTwo(text); } catch { return false; } };
export function cleanRegion(r) {
  if (!r || ![r.from, r.to].every(Number.isFinite) || !(r.from < r.to) || !['x', 'y', 'polar'].includes(r.order) || typeof r.low !== 'string' || typeof r.high !== 'string') return null;
  try { regionEdge(r, 4); } catch { return null; }
  return {order: r.order, from: r.from, to: r.to, low: r.low, high: r.high};
}

export const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
// How high the picture has to be, so that poles do not flatten everything else.
export function heights(f, [x0, x1, y0, y1], also) {
  const all = []; for (let i = 0; i <= 44; i++) for (let j = 0; j <= 44; j++) { const v = f(x0 + (x1 - x0) * (i + 0.013) / 44.03, y0 + (y1 - y0) * (j + 0.017) / 44.03); if (!Number.isNaN(v)) all.push(v); }
  all.sort((a, b) => a - b); if (!all.length) return [-1, 1];
  const at = k => all[Math.floor((all.length - 1) * k)], [p, q] = [at(0.05), at(0.95)]; let [low, high] = [all[0], all.at(-1)]; const room = Math.max(q - p, 1e-9);
  if (high - q > 2.2 * room) high = q + room * 0.6; if (p - low > 2.2 * room) low = p - room * 0.6;
  low = Math.min(low, ...also); high = Math.max(high, ...also);
  // Zero belongs to the picture when it is close.
  if (low > 0 && low < (high - low) * 0.6) low = 0; if (high < 0 && -high < (high - low) * 0.6) high = 0;
  if (high - low < 1e-9 * Math.max(1, Math.abs(high))) { low = Math.min(0, low - 1); high = Math.max(0, high + 1); }
  return [low, high];
}
export const steps = ([low, high], most = 12) => { const s = nice((high - low) / most), out = []; for (let k = Math.ceil(low / s + 1e-6); k * s < high - 1e-9; k++) out.push(Number((k * s).toPrecision(12))); return out; };
