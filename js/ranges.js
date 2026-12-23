// How far the axes of a picture in space have to go so that the whole surface is seen,
// and surfaces that are given by an equation F(x, y, z) = 0.
import {readTwo, readThree} from './formula.js';
import {nice} from './levels.js';

const tidy = v => Number(v.toPrecision(12)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), at = (a, b, n, i) => a + (b - a) * (i + 0.0137) / n;
// Ends made round: 6.2 becomes 7, and there is always a little room.
export function roomy(low, high) {
  const s = nice((high - low) / 20 || 0.1), room = (high - low) * 0.02; return [tidy(Math.floor((low - room) / s) * s), tidy(Math.ceil((high + room) / s) * s)];
}

const grown = (a, b) => [a - (b - a) * 0.025, b + (b - a) * 0.025];

/* ---------- a function of x and y ---------- */
// {range: [x0, x1, y0, y1], closed}. A function that has values only near some place, such as √(9 − x² − y²), is
// shown whole, and closed tells so. Any other one is shown around mid, half to each side.
export function domainRange(text, mid, half, also = []) {
  const f = readTwo(text), FAR = 50, ends = [[Infinity, -Infinity], [Infinity, -Infinity]], see = (x, y) => { if (Number.isNaN(f(x, y))) return; [x, y].forEach((v, i) => { ends[i][0] = Math.min(ends[i][0], v); ends[i][1] = Math.max(ends[i][1], v); }); };
  for (let k = 0; k <= 60; k++) { const r = 10 ** (k / 12 - 2); for (let i = 0; i < 48; i++) see(r * Math.cos(i * Math.PI / 24), r * Math.sin(i * Math.PI / 24)); }
  for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) see(at(-FAR, FAR, 100, i), at(-FAR, FAR, 100, j));
  if (!(ends[0][0] <= ends[0][1])) return {range: around(mid, half, also), closed: false};
  const stops = ends.map(([low, high]) => [low > -FAR + 2, high < FAR - 2]), start = i => [mid[i] - half, mid[i] + half];
  let box = ends.map(([low, high], i) => {
    const [a, b] = start(i), [p, q] = stops[i]; if (p && q) return [low, high];
    // It begins somewhere and goes on for ever, as √x does.
    return p && low > a ? [low, Math.max(b, low + 2 * half)] : q && high < b ? [Math.min(a, high - 2 * half), high] : [a, b];
  });
  // The ends are looked for again on smaller squares.
  for (let turn = 0; turn < 7; turn++) {
    const n = 60, step = box.map(([a, b]) => Math.max(b - a, 1e-4) * (turn < 5 ? 0.15 : 0.03)), wide = box.map(([a, b], i) => [a - step[i], b + step[i]]), found = [[Infinity, -Infinity], [Infinity, -Infinity]];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = [at(...wide[0], n, i), at(...wide[1], n, j)]; if (!Number.isNaN(f(...p))) p.forEach((v, k) => { const s = (wide[k][1] - wide[k][0]) / n / 2; found[k][0] = Math.min(found[k][0], v - s); found[k][1] = Math.max(found[k][1], v + s); }); }
    if (!(found[0][0] < found[0][1] && found[1][0] < found[1][1])) break;
    box = box.map(([a, b], i) => [stops[i][0] && a > start(i)[0] - 1e-9 || stops[i][0] && stops[i][1] ? found[i][0] : a, stops[i][1] && (stops[i][0] || b < start(i)[1] + 1e-9) ? found[i][1] : b]);
  }
  const closed = stops.flat().every(Boolean), some = stops.flat().some(Boolean);
  if (some) { const range = box.flatMap(([a, b], i) => stops[i][0] || stops[i][1] ? roomy(Math.min(a, ...also.map(p => p[i])), Math.max(b, ...also.map(p => p[i]))) : [a, b]); return {range, closed}; }
  // A hole in the middle, as in √(x² + y² − 25), must not fill the picture.
  for (let h = half; h < 40; h *= 1.3) {
    let good = 0; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) if (!Number.isNaN(f(at(mid[0] - h, mid[0] + h, 24, i), at(mid[1] - h, mid[1] + h, 24, j)))) good++;
    if (good > 576 * 0.4) return {range: h === half ? around(mid, half, also) : [0, 1].flatMap(i => roomy(mid[i] - h, mid[i] + h)), closed: false};
  }
  return {range: around(mid, half, also), closed: false};
}
const around = (mid, half, also) => [0, 1].flatMap(i => [Math.min(mid[i] - half, ...also.map(p => p[i])), Math.max(mid[i] + half, ...also.map(p => p[i]))]);
// The ends of the curve g(x, y) = 0 when it is closed, or null.
export function curveRange(text) {
  const g = readTwo(text); let box = null;
  for (const h of [1, 3, 9, 30, 90]) for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) {
    const [x, y, s] = [at(-h, h, 60, i), at(-h, h, 60, j), h / 30], a = g(x, y) > 0;
    if (a !== g(x + s, y) > 0 || a !== g(x, y + s) > 0) { if (h === 90 && Math.max(Math.abs(x), Math.abs(y)) > 84) return null; box = box ? [Math.min(box[0], x), Math.max(box[1], x + s), Math.min(box[2], y), Math.max(box[3], y + s)] : [x, x + s, y, y + s]; }
  }
  for (let turn = 0; box && turn < 3; turn++) {
    const n = 60, [x0, x1, y0, y1] = box, s = (x1 - x0) / n, u = (y1 - y0) / n; let next = null;
    for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) { const x = at(x0, x1, n, i), y = at(y0, y1, n, j), a = g(x, y) > 0; if (a !== g(x + s, y) > 0 || a !== g(x, y + u) > 0) next = next ? [Math.min(next[0], x), Math.max(next[1], x + s), Math.min(next[2], y), Math.max(next[3], y + u)] : [x, x + s, y, y + u]; }
    if (!next) break; box = turn < 2 ? next : [next[0] + s / 2, next[1] - s / 2, next[2] + u / 2, next[3] - u / 2];
  }
  return box;
}

/* ---------- a surface F(x, y, z) = 0 ---------- */
// Where the sign changes inside a box: the ends along each axis and the place nearest to zero.
function crossings(F, box, n) {
  const m = n + 1, v = new Float64Array(m ** 3), spots = [0, 2, 4].map(k => Array.from({length: m}, (_, i) => at(box[k], box[k + 1], n, i))), ends = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; let near = Infinity;
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++) for (let l = 0; l < m; l++) v[k++] = F(spots[0][i], spots[1][j], spots[2][l]);
  const see = (...p) => { p.forEach((w, i) => { ends[2 * i] = Math.min(ends[2 * i], w); ends[2 * i + 1] = Math.max(ends[2 * i + 1], w); }); near = Math.min(near, Math.hypot(...p)); };
  const jump = [m * m, m, 1];
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++) for (let l = 0; l < m; l++, k++) { const a = v[k]; if (Number.isNaN(a)) continue; [i, j, l].forEach((q, d) => { if (q === n) return; const b = v[k + jump[d]]; if (Number.isNaN(b) || (a > 0) === (b > 0)) return; const p = [spots[0][i], spots[1][j], spots[2][l]]; p[d] += (spots[d][q + 1] - p[d]) * a / (a - b); see(...p); }); }
  return near < Infinity ? {ends, near} : null;
}
// The box in which the whole surface is seen, or a good part of it when it goes on for ever. null: nothing was found.
const spans = new Map();
export function spanOf(text) {
  if (spans.has(text)) return spans.get(text);
  const F = readThree(text), WINDOWS = [1.5, 4, 10, 28, 70], seen = WINDOWS.map(h => crossings(F, [-h, h, -h, h, -h, h], 20)), found = seen.map((s, i) => s && {...s, h: WINDOWS[i]}).filter(Boolean); let out = null;
  if (found.length) {
    const near = Math.min(...found.map(s => s.near)), wave = /sin|cos|tan|cot/.test(text);
    // Whether it goes on for ever, on each side of each axis. A parabola also grows, but slowly.
    const far = (k, h) => { const s = found.find(q => q.h === h); return s ? (k % 2 ? s.ends[k] : -s.ends[k]) : 0; };
    const open = [0, 1, 2, 3, 4, 5].map(k => far(k, 70) > 60 || (far(k, 10) > 0 && far(k, 28) > 1.25 * far(k, 10) && far(k, 70) > 1.25 * far(k, 28)));
    const refine = (box, half) => {
      for (let turn = 0; turn < 5; turn++) {
        const wider = box.map((v, k) => { const i = k >> 1, room = (box[2 * i + 1] - box[2 * i]) * 0.12 + 1e-6; return open[k] ? (open[k ^ 1] ? (k % 2 ? half : -half) : box[k ^ 1] + (k % 2 ? 2 : -2) * half) : v + (k % 2 ? room : -room); }), s = crossings(F, wider, 26); if (!s) break;
        box = wider.map((v, k) => open[k] ? v : s.ends[k]);
      }
      return box;
    };
    // Along an axis where it never ends, only a part is shown.
    const sides = [0, 1, 2].map(i => open[2 * i] || open[2 * i + 1]), start = [0, 1, 2, 3, 4, 5].map(k => (k % 2 ? Math.max : Math.min)(...found.map(s => s.ends[k]))); let box = refine(start, 4);
    const wide = Math.max(0, ...[0, 1, 2].filter(i => !sides[i]).map(i => (box[2 * i + 1] - box[2 * i]) / 2));
    const h = tidy(Math.max(wave ? 5 : sides.every(Boolean) ? 3 : 0, Number((wide * 1.4).toPrecision(1)), near > 1.6 && sides.every(Boolean) ? Math.ceil(near * 2) : 0) || 1);
    if (sides.some(Boolean)) box = refine(box, h);
    // Cut at one height, a hyperboloid or a bowl has a whole circle as its rim when the ground is wide enough.
    if (sides[2] && (sides[0] || sides[1])) { const [p, q] = [box[4], box[5]], w = Math.max(...box.map(Math.abs)) * 2, s = crossings(F, [-w, w, -w, w, p, q], 36); if (s && Math.max(...s.ends.slice(0, 4).map(Math.abs)) < w * 0.8) box = [...s.ends.slice(0, 4), p, q].map((v, k) => k > 3 || sides[k >> 1] ? v : box[k]); }
    const all = [0, 1, 2].flatMap(i => open[2 * i] && open[2 * i + 1] && Math.abs(box[2 * i]) === h && box[2 * i + 1] === h ? [box[2 * i], box[2 * i + 1]] : roomy(...grown(box[2 * i], box[2 * i + 1]))), long = [0, 1, 2].map(i => all[2 * i + 1] - all[2 * i]);
    out = {box: all, closed: !sides.some(Boolean), equal: Math.max(...long) < 12 * Math.min(...long)};
  }
  if (spans.size > 60) spans.clear(); spans.set(text, out); return out;
}
// Small flat pieces that make up the surface inside the box, each with three or four corners.
// Every little cube that the surface goes through gets one corner, which is then moved onto the surface.
const nets = new Map();
export function netOf(text, box, most = 32) {
  const key = JSON.stringify([text, box, most]); if (nets.has(key)) return nets.get(key);
  const F = readThree(text), n = most, m = n + 3, step = [0, 1, 2].map(i => (box[2 * i + 1] - box[2 * i]) / n), spots = step.map((s, i) => Array.from({length: m}, (_, k) => box[2 * i] + (k - 0.9371) * s)), jump = [m * m, m, 1], v = new Float64Array(m ** 3);
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++) for (let l = 0; l < m; l++) v[k++] = F(spots[0][i], spots[1][j], spots[2][l]);
  const cells = new Map(), edges = [];
  const place = k => [spots[0][Math.floor(k / (m * m))], spots[1][Math.floor(k / m) % m], spots[2][k % m]];
  // Where the surface crosses the edge from a corner. A leap over a pole is no crossing.
  const cross = (k, d) => {
    const a = v[k], b = v[k + jump[d]]; if (Number.isNaN(a) || Number.isNaN(b) || (a > 0) === (b > 0)) return null;
    const p = place(k); let [s, e, u, w] = [0, 1, a, b]; const F1 = t => { const q = [...p]; q[d] += step[d] * t; return F(...q); };
    for (let i = 0; i < 9; i++) { const t = (s + e) / 2, z = F1(t); if (Number.isNaN(z)) return null; if ((z > 0) === (u > 0)) { s = t; u = z; } else { e = t; w = z; } }
    if (Math.abs(w - u) > 0.35 * Math.abs(b - a)) return null;
    p[d] += step[d] * (s + (e - s) * (u === w ? 0.5 : u / (u - w))); return p;
  };
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++) for (let l = 0; l < m; l++, k++) {
    const q = [i, j, l];
    for (let d = 0; d < 3; d++) {
      if (q[d] === m - 1) continue; const p = cross(k, d); if (!p) continue;
      const [e, f] = [0, 1, 2].filter(x => x !== d), around = q[e] && q[f] ? [k, k - jump[e], k - jump[e] - jump[f], k - jump[f]] : null;
      for (const c of around ?? [k, ...(q[e] ? [k - jump[e]] : []), ...(q[f] ? [k - jump[f]] : [])]) { let s = cells.get(c); if (!s) cells.set(c, s = [0, 0, 0, 0]); s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
      if (around && q[e] < m - 1 && q[f] < m - 1) edges.push(around);
    }
  }
  const corner = new Map();
  for (const [k, [a, b, c, many]] of cells) {
    let p = [a / many, b / many, c / many], z = F(...p); const first = p;
    for (let turn = 0; turn < 3 && Math.abs(z) > 1e-12; turn++) {
      const g = p.map((w, i) => { const h = step[i] * 1e-3, q = [...p], r = [...p]; q[i] += h; r[i] -= h; return (F(...q) - F(...r)) / (2 * h); }), size = g[0] ** 2 + g[1] ** 2 + g[2] ** 2; if (!(size > 0)) break;
      const next = p.map((w, i) => clamp(w - z * g[i] / size, first[i] - step[i] * 0.7, first[i] + step[i] * 0.7)), y = F(...next); if (!(Math.abs(y) < Math.abs(z))) break; p = next; z = y;
    }
    corner.set(k, p);
  }
  const made = edges.filter(e => e.every(c => corner.has(c))).map(e => e.map(c => corner.get(c)));
  if (nets.size > 12) nets.delete(nets.keys().next().value); nets.set(key, made); return made;
}
// Where the pieces meet the plane x, y or z = c: short lines.
export function slices(net, axis, c) {
  const i = 'xyz'.indexOf(axis), out = [];
  for (const p of net) {
    let low = Infinity, high = -Infinity; for (const q of p) { if (q[i] < low) low = q[i]; if (q[i] > high) high = q[i]; } if (low >= c || high < c) continue;
    const ends = []; p.forEach((a, k) => { const b = p[(k + 1) % p.length]; if (a[i] >= c === b[i] >= c) return; const t = (c - a[i]) / (b[i] - a[i]); ends.push(a.map((w, j) => j === i ? c : w + (b[j] - w) * t)); });
    for (let k = 0; k + 1 < ends.length; k += 2) out.push([ends[k], ends[k + 1]]);
  }
  return out;
}
export const goodThree = text => { try { return typeof text === 'string' && text.length <= 400 && !!readThree(text); } catch { return false; } };
