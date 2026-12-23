// Chooses coordinate axes that show a function well.
import {newAxes} from '../axes.js';
import {readFormula} from '../formula.js';
import {readTree} from '../expression.js';

const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(k => k * p).find(k => k >= v * 0.999); };
const waves = tree => Array.isArray(tree) && ((tree[0] === 'f' && ['sin', 'cos', 'tan', 'cot', 'sec', 'csc'].includes(tree[1])) || tree.some(waves));
export const isWave = text => { try { return waves(readTree(text, 'x')); } catch { return false; } };
export const value = text => { try { return readFormula(text).f ?? (() => NaN); } catch { return () => NaN; } };
// texts: the functions that must be seen between lo and hi. also: heights that must be seen.
// whole: everything between lo and hi must fit, however high it is.
export function frame(texts, lo, hi, also = [0], whole = false) {
  const wave = isWave(texts[0]) && hi - lo > 4 && hi - lo < 20, sx = wave ? Math.PI / 2 : nice((hi - lo) / 14), x0 = Math.floor(lo / sx + 1e-9) * sx, x1 = Math.ceil(hi / sx - 1e-9) * sx;
  const heights = [], ys = texts.flatMap(text => { const f = value(text), all = Array.from({length: 301}, (_, i) => f(lo + (hi - lo) * (i + 0.5) / 301)).filter(v => !Number.isNaN(v)).sort((a, b) => a - b), cut = whole ? 0 : Math.floor(all.length * 0.06); heights.push(...all); return all.length ? [all[cut], all.at(-1 - cut)] : []; });
  let [low, high] = [Math.min(...ys, ...also), Math.max(...ys, ...also)];
  // A steep function is shown on equal steps around the x axis, if a good part of it can be seen there.
  const half = 5.5 * sx, [a, b] = [Math.min(-half, ...also.map(v => v - 2 * sx)), Math.max(half, ...also.map(v => v + 2 * sx))];
  if (!whole && high - low > 3 * (b - a) / 2 && b - a < 30 * sx && heights.filter(v => v > a && v < b).length > heights.length * 0.3) [low, high] = [Math.max(low, a), Math.min(high, b)];
  if (high - low < 1e-9) { low -= 1; high += 1; }
  const room = (high - low) * 0.08; low = Math.min(0, low - (low < 0 ? room : 0)); high = Math.max(0, high + (high > 0 ? room : 0));
  let sy = nice((high - low) / 10);
  // The same step on both axes keeps slopes and angles true, when the picture stays readable.
  if (!wave && sy < sx && (high - low) / sx >= 4) sy = sx;
  const y0 = Math.min(-sy, Math.floor(low / sy) * sy), y1 = Math.max(sy, Math.ceil(high / sy) * sy);
  return {...newAxes, points: [], graphs: [], x0, x1, y0, y1, sx, sy, gap: 40};
}
