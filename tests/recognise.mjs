// Draws thousands of shaky shapes and counts how many the shape pen gets right.
// Run with: node tests/recognise.mjs [drawings per shape] [0.5 careful hand, 1 untidy hand]
import assert from 'node:assert';
import {recognise, snapLine, closeRing, makePolygon, CHOICES} from '../js/recognise.js';
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const between = (a, b) => a + (b - a) * rnd(), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
// care: 1 = quick, untidy hand; 0.5 = careful hand
export function shaky(v, closed, care, round = false) {
  const size = Math.hypot(Math.max(...v.map(p => p[0])) - Math.min(...v.map(p => p[0])), Math.max(...v.map(p => p[1])) - Math.min(...v.map(p => p[1])));
  if (!round) v = v.map(([x, y]) => [x + gauss() * 0.013 * care * size, y + gauss() * 0.013 * care * size]);
  let path = [];
  const n = v.length, first = round ? 0 : Math.floor(rnd() * n), way = rnd() < 0.5 ? 1 : -1, midStart = closed && !round && rnd() < 0.2 ? between(0.3, 0.7) : 0;
  const w = Array.from({length: n}, (_, i) => v[(first + way * i + n * 2) % n]), ring = closed ? [...w, w[0]] : closed === false ? v : w;
  for (let i = 0; i + 1 < ring.length; i++) { const m = round ? 1 : 40, bow = round ? 0 : gauss() * 0.012 * care * size, [a, b] = [ring[i], ring[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let j = 0; j < m; j++) { const t = j / m, h = bow * 4 * t * (1 - t); path.push([a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) / l * h, a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) / l * h]); } }
  path.push(ring.at(-1));
  if (midStart) { const c = Math.floor(midStart * 40); path = [...path.slice(c), ...path.slice(1, c + 1)]; }
  if (closed) { // ends that stop early or run past the beginning
    const over = Math.round(between(-0.05, 0.05) * care * path.length);
    if (over < 0) path = path.slice(0, over); else path = [...path, ...path.slice(1, 1 + over)];
  }
  const soft = Math.round(between(0, 3) * care), a1 = rnd() * 7, a2 = rnd() * 7, f1 = between(2, 5), f2 = between(6, 11), amp = 0.007 * care * size;
  path = path.map((_, i) => { let x = 0, y = 0, k = 0; for (let j = Math.max(0, i - soft); j <= Math.min(path.length - 1, i + soft); j++) { x += path[j][0]; y += path[j][1]; k++; } return [x / k, y / k]; });
  return path.map(([x, y], i) => { const t = i / path.length * 6.28; return [x + amp * (Math.sin(f1 * t + a1) + 0.5 * Math.sin(f2 * t + a2)) + gauss() * 0.4, y + amp * (Math.cos(f1 * t + a2) + 0.5 * Math.sin(f2 * t + a1)) + gauss() * 0.4]; });
}
const place = (v, turnBy = between(0, 6.28)) => { const s = between(80, 420), at = [between(200, 1400), between(200, 700)]; return v.map(p => { const q = rot(p, turnBy); return [q[0] * s + at[0], q[1] * s + at[1]]; }); };
const fromSides = (a, b, c) => { const x = (a * a + c * c - b * b) / (2 * c); return [[0, 0], [c, 0], [x, Math.sqrt(a * a - x * x)]]; };
const poly = (n, stretch = 1) => Array.from({length: n}, (_, i) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n) * stretch]);
export const MAKE = {
  line: () => [place([[0, 0], [1, 0]]), false],
  circle: () => [place(poly(90, between(0.85, 1.12))), true, true],
  ellipse: () => [place(poly(90, between(0.4, 0.62))), true, true],
  equilateral: () => [place(poly(3)), true],
  right: () => { const k = between(1.35, 2.2); return [place([[0, 0], [k, 0], [0, 1]]), true]; },
  isosceles: () => { const h = rnd() < 0.5 ? between(1.35, 1.8) : between(0.55, 0.68); return [place([[-0.5, 0], [0.5, 0], [0, h]]), true]; },
  triangle: () => [place(fromSides(1, between(1.13, 1.2), between(1.32, 1.4))), true],
  parallelogram: () => { const a = between(50, 70) * Math.PI / 180, k = between(1.35, 2.3); return [place([[0, 0], [k, 0], [k + Math.cos(a), Math.sin(a)], [Math.cos(a), Math.sin(a)]]), true]; },
  rectangle: () => { const k = between(1.35, 2.5); return [place([[0, 0], [k, 0], [k, 1], [0, 1]]), true]; },
  square: () => [place(poly(4)), true],
  rhombus: () => { const a = between(50, 70) * Math.PI / 180; return [place([[0, 0], [1, 0], [1 + Math.cos(a), Math.sin(a)], [Math.cos(a), Math.sin(a)]]), true]; },
  trapezium: () => { const top = between(0.4, 0.6), left = between(0.05, 0.2); return [place([[0, 0], [1.5, 0], [left + top, 0.8], [left, 0.8]]), true]; },
  pentagon: () => [place(poly(5)), true],
  hexagon: () => [place(poly(6)), true]
};
const KIND = {pentagon: 5, hexagon: 6, equilateral: 3, right: 3, isosceles: 3, triangle: 3, parallelogram: 4, rectangle: 4, square: 4, rhombus: 4, trapezium: 4};
if (process.argv[1]?.endsWith('recognise.mjs')) {
  const runs = Number(process.argv[2] ?? 400); let slow = 0, bad = 0;
  for (const care of process.argv[3] ? [Number(process.argv[3])] : [0.5, 1]) {
    console.log(care === 1 ? '\nQuick, untidy hand' : '\nCareful hand');
    for (const [name, make] of Object.entries(MAKE)) {
      const got = {}; let kind = 0, exact = 0;
      for (let i = 0; i < runs; i++) {
        const [v, closed, round] = make(), pts = shaky(v, closed, care, round), t = performance.now(), r = recognise(pts); slow = Math.max(slow, performance.now() - t);
        const g = r?.shape.name ?? 'none', corners = r?.shape.kind === 'polygon' ? r.shape.pts.length : 0;
        if (KIND[name] ? corners === KIND[name] : g === name) kind++;
        if (g === name || (name === 'trapezium' && g === 'isoTrapezium') || (KIND[name] > 4 && g === 'regular' && corners === KIND[name])) exact++; else got[KIND[name] > 4 ? g + corners : g] = (got[KIND[name] > 4 ? g + corners : g] ?? 0) + 1;
      }
      if (care < 1 && exact < runs * 0.9) bad++;
      console.log(name.padEnd(14), 'right family', `${(100 * kind / runs).toFixed(1)}%`.padStart(6), ' exact type', `${(100 * exact / runs).toFixed(1)}%`.padStart(6), ' instead:', JSON.stringify(got));
    }
  }
  // Curves that are not shapes stay as they were drawn.
  const curve = f => Array.from({length: 80}, (_, i) => f(i / 79));
  for (const [name, pts] of Object.entries({parabola: curve(t => [600 * t, 900 * (t - 0.5) ** 2 * 2]), wave: curve(t => [600 * t, 60 * Math.sin(12 * t)]), arc: curve(t => [300 * Math.cos(3 * t), 300 * Math.sin(3 * t)]), spiral: curve(t => [300 * t * Math.cos(14 * t), 300 * t * Math.sin(14 * t)])})) assert.equal(recognise(pts), null, name);
  assert.equal(recognise(shaky([[0, 0], [300, 0], [100, 250]], false, 0.5))?.shape.name, 'path', 'an angle keeps its two sides');
  // Every exact type really is exact, whatever quadrilateral it starts from.
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), same = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} ${b}`), at = (a, b, c) => (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]);
  for (let i = 0; i < 200; i++) {
    const q = place([[0, 0], [1 + rnd(), rnd() * 0.3], [1 + rnd(), 1 + rnd() * 0.4], [-rnd() * 0.4, 0.8 + rnd() * 0.3]]), tr = q.slice(0, 3), P = (v, n) => makePolygon(v, n).pts;
    for (const n of ['parallelogram', 'rectangle', 'rhombus', 'square']) { const v = P(q, n); same(d(v[0], v[1]), d(v[2], v[3])); same(d(v[1], v[2]), d(v[3], v[0])); if (/rect|sq/.test(n)) same(at(v[0], v[1], v[2]) / 1e4, 0); if (/rh|sq/.test(n)) same(d(v[0], v[1]), d(v[1], v[2])); }
    for (const n of ['trapezium', 'isoTrapezium']) { const v = P(q, n), c = (a, b) => { const x = [v[(a + 1) % 4][0] - v[a][0], v[(a + 1) % 4][1] - v[a][1]], y = [v[(b + 1) % 4][0] - v[b][0], v[(b + 1) % 4][1] - v[b][1]]; return Math.abs(x[0] * y[1] - x[1] * y[0]) / Math.hypot(...x) / Math.hypot(...y); }; assert(Math.min(c(0, 2), c(1, 3)) < 1e-9); if (n === 'isoTrapezium') assert(Math.min(Math.abs(d(v[0], v[1]) - d(v[2], v[3])), Math.abs(d(v[1], v[2]) - d(v[3], v[0]))) < 1e-6); }
    const e = P(tr, 'equilateral'); same(d(e[0], e[1]), d(e[1], e[2])); same(d(e[1], e[2]), d(e[2], e[0]));
    for (const n of ['right', 'rightIsosceles']) { const v = P(tr, n); assert([0, 1, 2].some(k => Math.abs(at(v[(k + 1) % 3], v[k], v[(k + 2) % 3])) < 1e-4)); }
    for (const n of ['isosceles', 'rightIsosceles']) { const v = P(tr, n); assert([0, 1, 2].some(k => Math.abs(d(v[k], v[(k + 1) % 3]) - d(v[k], v[(k + 2) % 3])) < 1e-6)); }
  }
  // Four sides drawn one at a time close into one shape; three do not.
  const L = (a, b) => ({kind: 'line', name: 'line', pts: [a, b]}), three = [L([0, 0], [300, 4]), L([392, 190], [304, -5]), L([395, 203], [95, 198])];
  assert.equal(closeRing(three[2], three.slice(0, 2), 16), null); assert.equal(closeRing(L([90, 195], [3, 6]), three, 16).corners.length, 4);
  // A line from the top corner straight down becomes an exact height, and a slanted one can hit the midpoint.
  const tri = {kind: 'polygon', pts: [[0, 0], [400, 0], [120, -300]]};
  assert.deepEqual(snapLine(L([124, -292], [128, 5]), [tri], 16).pts, [[120, -300], [120, 0]]); assert.deepEqual(snapLine(L([118, -306], [205, -4]), [tri], 16).pts, [[120, -300], [200, 0]]);
  console.log('exactness, joining and snapping checks passed');
  console.log(`\nslowest ${slow.toFixed(0)} ms`); if (bad) process.exitCode = 1;
}
