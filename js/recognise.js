// The shape pen's geometry: turns a shaky hand-drawn stroke into an exact shape.
// Plain geometry only. Nothing here touches the screen, so it is easy to test.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = a => Math.hypot(a[0], a[1]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], unit = a => mul(a, 1 / (len(a) || 1)), mean = pts => mul(pts.reduce(add, [0, 0]), 1 / pts.length);
const turn = (a, by) => [a[0] * Math.cos(by) - a[1] * Math.sin(by), a[0] * Math.sin(by) + a[1] * Math.cos(by)];
const DEG = Math.PI / 180;
// Angle between two directions, ignoring which way they point: 0 to 90 degrees.
const lineAngle = (a, b) => { const x = Math.abs(Math.atan2(cross(a, b), dot(a, b))) / DEG; return Math.min(x, 180 - x); };
const pathLength = pts => pts.reduce((sum, p, i) => i ? sum + dist(p, pts[i - 1]) : 0, 0);
const sides = v => v.map((p, i) => sub(v[(i + 1) % v.length], p));
const area = v => v.reduce((sum, p, i) => sum + cross(p, v[(i + 1) % v.length]), 0) / 2;
function sizeOf(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

// Evenly spaced points along the stroke, so slow and fast parts count the same.
function resample(pts, n, closed = false) {
  const path = closed ? [...pts, pts[0]] : pts, total = pathLength(path), step = total / (closed ? n : n - 1), out = [path[0]];
  let need = step, i = 1, from = path[0];
  while (out.length < n && i < path.length) {
    const d = dist(from, path[i]);
    if (d >= need && d > 0) { from = add(from, mul(sub(path[i], from), need / d)); out.push(from); need = step; }
    else { need -= d; from = path[i++]; }
  }
  while (out.length < n) out.push(path.at(-1));
  return out;
}

/* ---------- finding straight sides ---------- */
// Least-squares line through points i..j, from running sums. Indexes may wrap.
function lineFitter(pts) {
  const n = pts.length, s = [[0, 0, 0, 0, 0]], o = mean(pts);
  for (let i = 0; i < 2 * n; i++) { const x = pts[i % n][0] - o[0], y = pts[i % n][1] - o[1], l = s[i]; s.push([l[0] + x, l[1] + y, l[2] + x * x, l[3] + y * y, l[4] + x * y]); }
  return (i, j) => {
    const m = j - i + 1, [x, y, xx, yy, xy] = s[j + 1].map((v, k) => v - s[i][k]);
    const a = xx - x * x / m, b = yy - y * y / m, c = xy - x * y / m, root = Math.hypot(a - b, 2 * c);
    return {error: Math.max(0, (a + b - root) / 2), at: [x / m + o[0], y / m + o[1]], angle: Math.atan2(2 * c, a - b) / 2};
  };
}
// Splits the points into exactly k = 1..most straight runs with the least error.
function bestRuns(fit, start, end, most, gap) {
  const n = end - start, best = [], from = [];
  for (let k = 1; k <= most; k++) {
    best[k] = new Float64Array(n + 1).fill(Infinity); from[k] = new Int32Array(n + 1);
    for (let j = gap; j <= n; j++) {
      if (k === 1) { best[1][j] = fit(start, start + j); continue; }
      for (let i = gap * (k - 1); i <= j - gap; i++) { const e = best[k - 1][i] + fit(start + i, start + j); if (e < best[k][j]) { best[k][j] = e; from[k][j] = i; } }
    }
  }
  return k => { const cuts = [end]; let j = n; for (let q = k; q > 1; q--) { j = from[q][j]; cuts.unshift(start + j); } return {error: best[k][n], cuts: [start, ...cuts]}; };
}
function meet(p, q) {
  const u = [Math.cos(p.angle), Math.sin(p.angle)], v = [Math.cos(q.angle), Math.sin(q.angle)], d = cross(u, v);
  return Math.abs(d) < 0.15 ? null : add(p.at, mul(u, cross(sub(q.at, p.at), v) / d));
}
const table = (fit, n) => { const t = new Map(); return (i, j) => { const key = i * 4 * n + j; let v = t.get(key); if (v === undefined) t.set(key, v = fit(i, j).error); return v; }; };

const N = 60, MOST = 8;
function closedPolygons(pts, size) {
  const p = resample(pts, N, true), fit = lineFitter(p), cost = table(fit, N), found = [];
  for (let start = 0; start < N; start++) {
    const runs = bestRuns(cost, start, start + N, MOST, 3);
    for (let k = 3; k <= MOST; k++) { const r = runs(k); if (!found[k] || r.error < found[k].error) found[k] = r; }
  }
  return found.map((r, k) => {
    const lines = r.cuts.slice(0, k).map((c, i) => {
      // The ends of a side are often rounded, so its direction comes from the middle part.
      const a = c, b = r.cuts[i + 1], trim = Math.floor((b - a) * 0.12);
      return fit(a + trim, b - trim);
    });
    const v = lines.map((l, i) => {
      const before = lines[(i + k - 1) % k], corner = p[r.cuts[i] % N], x = meet(before, l);
      return x && dist(x, corner) < size * 0.2 ? x : corner;
    });
    const s = sides(v), around = s.reduce((sum, a) => sum + len(a), 0), sign = Math.sign(area(v));
    const turns = s.map((a, i) => { const b = s[(i + 1) % k]; return Math.atan2(cross(a, b), dot(a, b)) / DEG * sign; });
    return {k, v, error: Math.sqrt(r.error / N) / size, sharpest: Math.max(...turns), good: turns.every(a => Math.abs(a) > 18) && s.every(a => len(a) > around * 0.05)};
  }).filter(Boolean);
}

/* ---------- circle and ellipse ---------- */
function fitEllipse(pts) {
  const p = resample(pts, 72, true), c0 = mean(p);
  // Least-squares conic a x² + b xy + c y² + d x + e y = 1 around the middle.
  const scale = sizeOf(p) / 2, q = p.map(a => mul(sub(a, c0), 1 / scale)), rows = q.map(([x, y]) => [x * x, x * y, y * y, x, y]);
  const m = Array.from({length: 5}, (_, i) => [...Array.from({length: 5}, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)), rows.reduce((s, r) => s + r[i], 0)]);
  for (let i = 0; i < 5; i++) {
    let top = i; for (let r = i + 1; r < 5; r++) if (Math.abs(m[r][i]) > Math.abs(m[top][i])) top = r;
    [m[i], m[top]] = [m[top], m[i]];
    if (Math.abs(m[i][i]) < 1e-12) return null;
    for (let r = 0; r < 5; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let j = i; j < 6; j++) m[r][j] -= f * m[i][j]; }
  }
  const [a, b, c, d, e] = m.map((r, i) => r[5] / r[i]), det = 4 * a * c - b * b;
  if (det <= 1e-9) return null;
  const x0 = (b * e - 2 * c * d) / det, y0 = (b * d - 2 * a * e) / det, f = 1 + a * x0 * x0 + b * x0 * y0 + c * y0 * y0, root = Math.hypot(a - c, b);
  const r1 = Math.sqrt(2 * f / (a + c - root)), r2 = Math.sqrt(2 * f / (a + c + root));
  if (!(r1 > 0 && r2 > 0) || r1 / r2 > 12) return null;
  const angle = Math.atan2(b, a - c) / 2 + Math.PI / 2, off = q.map(z => { const w = turn(sub(z, [x0, y0]), -angle), k = Math.hypot(w[0] / r1, w[1] / r2); return len(w) * (1 - 1 / (k || 1)); });
  return {c: add(c0, mul([x0, y0], scale)), rx: r1 * scale, ry: r2 * scale, angle, error: Math.sqrt(off.reduce((s, z) => s + z * z, 0) / off.length) / 2};
}

/* ---------- exact versions of polygons ---------- */
// The nearest regular polygon with the same number of corners.
function regular(v) {
  const n = v.length, c = mean(v), way = Math.sign(area(v)) || 1;
  const a = mean(v.map((p, i) => turn(sub(p, c), -way * 2 * Math.PI * i / n)));
  return v.map((_, i) => add(c, turn(a, way * 2 * Math.PI * i / n)));
}
function diagonalsOf(v) { return {c: mean(v), p: mul(sub(v[0], v[2]), 0.5), q: mul(sub(v[1], v[3]), 0.5)}; }
const fromDiagonals = (c, p, q) => [add(c, p), add(c, q), sub(c, p), sub(c, q)];
const EXACT = {
  parallelogram(v) { const {c, p, q} = diagonalsOf(v); return fromDiagonals(c, p, q); },
  rectangle(v) { const {c, p, q} = diagonalsOf(v), r = (len(p) + len(q)) / 2; return fromDiagonals(c, mul(unit(p), r), mul(unit(q), r)); },
  rhombus(v) {
    const {c, p, q} = diagonalsOf(v), between = Math.atan2(cross(p, q), dot(p, q)), fix = (between - Math.sign(between) * Math.PI / 2) / 2;
    return fromDiagonals(c, turn(p, fix), turn(q, -fix));
  },
  square: regular, equilateral: regular, regular,
  trapezium: v => trapezium(v, false), isoTrapezium: v => trapezium(v, true),
  isosceles(v, i = apexOf(v)) {
    const a = v[(i + 1) % 3], b = v[(i + 2) % 3], m = mid(a, b), n = unit([a[1] - b[1], b[0] - a[0]]), out = [...v];
    out[i] = add(m, mul(n, dot(sub(v[i], m), n))); return out;
  },
  right(v, i = squareCorner(v)) {
    // Thales: the right corner lies on the circle over the opposite side.
    const a = v[(i + 1) % 3], b = v[(i + 2) % 3], m = mid(a, b), out = [...v];
    out[i] = add(m, mul(unit(sub(v[i], m)), dist(a, b) / 2)); return out;
  },
  rightIsosceles(v) { const i = squareCorner(v), out = EXACT.isosceles(v, i), a = v[(i + 1) % 3], b = v[(i + 2) % 3], m = mid(a, b); out[i] = add(m, mul(unit(sub(out[i], m)), dist(a, b) / 2)); return out; },
  triangle: v => v, quadrilateral: v => v, polygon: v => v
};
function cornerAngle(v, i) { const n = v.length, a = sub(v[(i + 1) % n], v[i]), b = sub(v[(i + n - 1) % n], v[i]); return Math.abs(Math.atan2(cross(a, b), dot(a, b))) / DEG; }
const best = (n, score) => { let win = 0; for (let i = 1; i < n; i++) if (score(i) < score(win)) win = i; return win; };
const squareCorner = v => best(3, i => Math.abs(cornerAngle(v, i) - 90));
const legsRatio = (v, i) => { const a = dist(v[i], v[(i + 1) % 3]), b = dist(v[i], v[(i + 2) % 3]); return Math.max(a, b) / Math.min(a, b); };
const apexOf = v => best(3, i => legsRatio(v, i));
function trapezium(v, equalLegs) {
  const s = sides(v), first = lineAngle(s[0], s[2]) <= lineAngle(s[1], s[3]) ? 0 : 1, w = [0, 1, 2, 3].map(i => v[(i + first) % 4]);
  const a = sub(w[1], w[0]), b = sub(w[2], w[3]), dir = unit(add(a, dot(a, b) < 0 ? mul(b, -1) : b)), m1 = mid(w[0], w[1]), m2 = mid(w[2], w[3]);
  let h1 = dot(a, dir) / 2, h2 = dot(b, dir) / 2, c1 = m1, c2 = m2;
  if (equalLegs) { const shift = dot(sub(m2, m1), dir) / 2; c1 = add(m1, mul(dir, shift)); c2 = sub(m2, mul(dir, shift)); }
  const out = [sub(c1, mul(dir, h1)), add(c1, mul(dir, h1)), add(c2, mul(dir, h2)), sub(c2, mul(dir, h2))];
  return first ? [out[3], out[0], out[1], out[2]] : out;
}
// Turns the shape a little, so a nearly level or upright side becomes exact.
function level(v, limit) {
  let off = null, longest = 0;
  for (const s of sides(v)) { const a = Math.atan2(s[1], s[0]) / DEG, d = a - Math.round(a / 90) * 90; if (Math.abs(d) < limit && len(s) > longest) { longest = len(s); off = d; } }
  if (off === null) return v;
  const c = mean(v), out = v.map(p => add(c, turn(sub(p, c), -off * DEG)));
  return out;
}
export const CHOICES = {3: ['triangle', 'isosceles', 'equilateral', 'right', 'rightIsosceles'], 4: ['parallelogram', 'rectangle', 'rhombus', 'square', 'trapezium', 'isoTrapezium', 'quadrilateral']};
export const choicesFor = corners => CHOICES[corners] ?? ['polygon', 'regular'];

// ease: how readily the pen assumes an exact shape. 1 is normal.
export function classify(v, ease = 1) {
  if (v.length === 3) {
    const longest = sides(v).map(len), ratio = Math.max(...longest) / Math.min(...longest), i = squareCorner(v), offRight = Math.abs(cornerAngle(v, i) - 90);
    if (ratio < 1 + 0.14 * ease) return 'equilateral';
    if (offRight < 5.5 * ease) return legsRatio(v, i) < 1 + 0.07 * ease ? 'rightIsosceles' : 'right';
    return legsRatio(v, apexOf(v)) < 1 + 0.06 * ease ? 'isosceles' : 'triangle';
  }
  if (v.length === 4) {
    const s = sides(v), a = lineAngle(s[0], s[2]), b = lineAngle(s[1], s[3]), convex = s.every((x, i) => cross(x, s[(i + 1) % 4]) * area(v) > 0);
    if (!convex) return 'quadrilateral';
    if (Math.max(a, b) < 13 * ease) {
      const p = EXACT.parallelogram(v), t = sides(p), l = [len(t[0]), len(t[1])], ratio = Math.max(...l) / Math.min(...l), offRight = Math.abs(cornerAngle(p, 0) - 90);
      if (offRight < 8 * ease) return ratio < 1 + 0.12 * ease ? 'square' : 'rectangle';
      return ratio < 1 + 0.1 * ease ? 'rhombus' : 'parallelogram';
    }
    if (Math.min(a, b) < 9 * ease) {
      const w = trapezium(v, false), i = a <= b ? 1 : 0, l1 = dist(w[i], w[i + 1]), l2 = dist(w[(i + 2) % 4], w[(i + 3) % 4]);
      return Math.max(l1, l2) / Math.min(l1, l2) < 1 + 0.09 * ease ? 'isoTrapezium' : 'trapezium';
    }
    return 'quadrilateral';
  }
  const r = regular(v), radius = dist(r[0], mean(v));
  return Math.sqrt(v.reduce((s, p, i) => s + dist(p, r[i]) ** 2, 0) / v.length) < 0.13 * ease * radius ? 'regular' : 'polygon';
}
export const makePolygon = (v, name, ease = 1) => ({kind: 'polygon', name, pts: level(EXACT[name](v), 5 * ease)});

/* ---------- the whole stroke ---------- */
// Cuts off loose ends where the stroke crosses or passes its own beginning.
function trimEnds(pts, size) {
  const p = resample(pts, 160), reach = 32;
  let win = [0, p.length - 1], low = dist(p[0], p.at(-1));
  const step = pathLength(p) / (p.length - 1);
  for (let i = 0; i < reach; i++) for (let j = p.length - 1; j > p.length - 1 - reach; j--) {
    const score = dist(p[i], p[j]) + 0.12 * step * (i + p.length - 1 - j);
    if (score < low) { low = score; win = [i, j]; }
  }
  const cut = p.slice(win[0], win[1] + 1);
  return {pts: cut, gap: dist(cut[0], cut.at(-1)) / size, lost: 1 - cut.length / p.length};
}
function openShape(pts, size, ease) {
  const p = resample(pts, N), a = p[0], b = p.at(-1), chord = dist(a, b), fit = lineFitter(p), all = fit(0, N - 1);
  if (Math.sqrt(all.error / N) < 0.035 * chord && pathLength(p) < 1.25 * chord) {
    const u = [Math.cos(all.angle), Math.sin(all.angle)], on = q => add(all.at, mul(u, dot(sub(q, all.at), u)));
    return {kind: 'line', name: 'line', pts: [on(a), on(b)]};
  }
  // Two or more straight parts, such as an angle. A smooth curve is left alone.
  const runs = bestRuns(table(fit, N), 0, N - 1, 5, 4);
  for (let k = 2; k <= 5; k++) {
    const r = runs(k);
    if (Math.sqrt(r.error / N) / size > 0.011 * ease) continue;
    const lines = r.cuts.slice(0, k).map((c, i) => fit(c, r.cuts[i + 1])), v = [a, ...lines.slice(1).map((l, i) => meet(lines[i], l) ?? p[r.cuts[i + 1]]), b];
    const s = v.slice(1).map((q, i) => sub(q, v[i]));
    // At a real corner nearly all of the turn happens at once. Along a curve it is spread out.
    const angle = (x, y) => Math.abs(Math.atan2(cross(x, y), dot(x, y)));
    const sharp = r.cuts.slice(1, k).every((c, i) => c >= 4 && c + 4 < N && angle(sub(p[c], p[c - 4]), sub(p[c + 4], p[c])) > 0.55 * angle(s[i], s[i + 1]));
    if (sharp && s.every(x => len(x) > size * 0.12) && s.slice(1).every((x, i) => angle(s[i], x) > 30 * DEG) && v.every((q, i) => i === 0 || i === k || dist(q, p[r.cuts[i]]) < size * 0.15)) return {kind: 'path', name: 'path', pts: v};
  }
  return null;
}
// Returns {shape, corners} for a stroke, or null when it is not clearly a shape.
export function recognise(points, ease = 1) {
  const pts = points.filter((p, i) => !i || dist(p, points[i - 1]) > 0.3).map(([x, y]) => [x, y]);
  if (pts.length < 2) return null;
  const size = sizeOf(pts);
  if (size < 8) return null;
  const ends = trimEnds(pts, size), round = Math.abs(area(ends.pts)) / size ** 2;
  if (ends.gap <= 0.27 && ends.lost > 0.25) return null;
  if (ends.gap > 0.27 || round < 0.03 || pathLength(pts) > 6 * size) {
    const shape = ends.gap <= 0.27 && pathLength(pts) > 6 * size ? null : openShape(pts, size, ease);
    return shape && {shape};
  }
  const polygons = closedPolygons(ends.pts, size), ellipse = fitEllipse(ends.pts), at = k => polygons.find(p => p.k === k);
  // Fewest corners that explain the stroke: one more corner must help a lot.
  const good = polygons.filter(p => p.good);
  let pick = good[0];
  for (const p of good.slice(1)) if (pick.error > 0.011 && p.error < pick.error * 0.62) pick = p;
  const few = Math.min(at(3).error, at(4).error), isRound = ellipse && ellipse.error < 0.05 && ellipse.error < few * 0.85 && (!pick || pick.k > 4 && ellipse.error < pick.error * 1.7 || pick.k <= 4 && ellipse.error < pick.error * 0.8);
  if (isRound) {
    const same = ellipse.rx / ellipse.ry < 1 + 0.3 * ease;
    return {ellipse, shape: makeRound(ellipse, same ? 'circle' : 'ellipse')};
  }
  if (!pick || pick.error > 0.045) return null;
  return {corners: pick.v, shape: makePolygon(pick.v, classify(pick.v, ease), ease)};
}
export function makeRound(e, name) {
  if (name === 'circle') { const r = Math.sqrt(e.rx * e.ry); return {kind: 'ellipse', name, c: e.c, rx: r, ry: r, angle: 0}; }
  const a = e.angle / DEG, d = a - Math.round(a / 90) * 90;
  return {kind: 'ellipse', name, c: e.c, rx: e.rx, ry: e.ry, angle: Math.abs(d) < 10 ? (a - d) * DEG : e.angle};
}

/* ---------- fitting in with what is already on the page ---------- */
export const nearestOnSide = (p, a, b) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1))); return add(a, mul(d, t)); };
export const arcPoint = (s, k) => [s.c[0] + s.r * Math.cos(s.from + s.sweep * k), s.c[1] + s.r * Math.sin(s.from + s.sweep * k)];
// Points of a shape that a pen jumps to. Nodes are the crossings of a coordinate grid.
export const spotsOf = (s, p) => s.soft ? [] : s.kind === 'ellipse' ? [s.c] : s.kind === 'arc' ? [s.c, arcPoint(s, 0), arcPoint(s, 1)] : s.kind === 'nodes' ? s.near(p) : s.pts;
export const sidesOf = s => ['ellipse', 'arc', 'points', 'nodes'].includes(s.kind) ? [] : s.pts.slice(0, s.kind === 'polygon' ? undefined : -1).map((p, i) => [p, s.pts[(i + 1) % s.pts.length]]);
// Where lines, circles and arcs cross each other near a point.
export function crossings(shapes, p, reach) {
  const lines = shapes.flatMap(sidesOf).filter(([a, b]) => dist(nearestOnSide(p, a, b), p) < reach);
  const rounds = shapes.filter(s => (s.kind === 'arc' || (s.kind === 'ellipse' && Math.abs(s.rx - s.ry) < 1e-6)) && Math.abs(dist(p, s.c) - (s.r ?? s.rx)) < reach).map(s => ({c: s.c, r: s.r ?? s.rx, s}));
  const on = (q, [a, b]) => dist(nearestOnSide(q, a, b), q) < 0.01, onArc = (q, {c, s}) => { if (s.kind !== 'arc') return true; const a = Math.atan2(q[1] - c[1], q[0] - c[0]), k = (s.sweep > 0 ? a - s.from : s.from - a) % (2 * Math.PI); return (k + 2 * Math.PI) % (2 * Math.PI) <= Math.abs(s.sweep) + 1e-6; }, out = [];
  lines.forEach((l, i) => {
    const d = sub(l[1], l[0]), long = dot(d, d);
    if (long < 1e-9) return;
    for (const m of lines.slice(i + 1)) { const e = sub(m[1], m[0]), k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) > 1e-6 * Math.sqrt(long * dot(e, e))) { const w = sub(m[0], l[0]), q = add(l[0], mul(d, (w[0] * e[1] - w[1] * e[0]) / k)); if (on(q, l) && on(q, m)) out.push(q); } }
    for (const o of rounds) {
      const foot = add(l[0], mul(d, dot(sub(o.c, l[0]), d) / long)), h = o.r ** 2 - dist(foot, o.c) ** 2;
      if (h >= -1e-6) for (const side of [-1, 1]) { const q = add(foot, mul(d, side * Math.sqrt(Math.max(0, h) / long))); if (on(q, l) && onArc(q, o)) out.push(q); }
    }
  });
  rounds.forEach((a, i) => { for (const b of rounds.slice(i + 1)) {
    const v = sub(b.c, a.c), d = Math.hypot(...v); if (d < 1e-6) continue;
    const x = (d * d + a.r ** 2 - b.r ** 2) / (2 * d), h = a.r ** 2 - x * x; if (h < -1e-6) continue;
    for (const side of [-1, 1]) { const y = side * Math.sqrt(Math.max(0, h)), q = [a.c[0] + (v[0] * x - v[1] * y) / d, a.c[1] + (v[1] * x + v[0] * y) / d]; if (onArc(q, a) && onArc(q, b)) out.push(q); }
  } });
  return out;
}
// Ends of a line jump to nearby corners, crossings, midpoints, sides and circle centres.
export function snapLine(line, shapes, reach, ease = 1) {
  const pts = [...line.pts], held = [false, false], dir = unit(sub(pts[1], pts[0]));
  const edges = shapes.filter(s => !s.soft).flatMap(sidesOf);
  for (const i of [0, 1]) {
    const from = pts[i], close = list => list.filter(p => dist(p, from) < reach).sort((a, b) => dist(a, from) - dist(b, from))[0], hit = close(shapes.flatMap(s => spotsOf(s, from))) ?? close(crossings(shapes, from, reach));
    if (hit) { pts[i] = hit; held[i] = true; }
  }
  if (held[0] && held[1] && dist(pts[0], pts[1]) < 1) return line;
  for (const i of [0, 1]) if (!held[i]) {
    const near = edges.map(([a, b]) => ({a, b, on: nearestOnSide(pts[i], a, b)})).filter(e => dist(e.on, pts[i]) < reach).sort((x, y) => dist(x.on, pts[i]) - dist(y.on, pts[i]))[0];
    if (!near) continue;
    const {a, b} = near, other = pts[1 - i], foot = nearestOnSide(other, a, b), m = mid(a, b);
    // From a corner to the opposite side: a height, or a line to the middle.
    if (Math.abs(lineAngle(dir, sub(b, a)) - 90) < 7 * ease && dist(foot, pts[i]) < reach * 1.6 && dist(foot, a) > 1 && dist(foot, b) > 1) pts[i] = foot;
    else if (dist(m, near.on) < reach * 0.8) pts[i] = m;
    else pts[i] = near.on;
    held[i] = true;
  }
  if (!(held[0] && held[1])) {
    const d = sub(pts[1], pts[0]), a = Math.atan2(d[1], d[0]) / DEG, off = a - Math.round(a / 90) * 90;
    if (Math.abs(off) < 5 * ease) {
      const about = held[0] ? pts[0] : held[1] ? pts[1] : mid(...pts);
      return {...line, pts: pts.map(p => add(about, turn(sub(p, about), -off * DEG)))};
    }
  }
  return {...line, pts};
}
// When the new line closes a ring of single lines, gives the ring's corners.
export function closeRing(line, others, reach) {
  const near = (p, q, l) => dist(p, q) < Math.max(reach, 0.12 * l);
  const search = (end, used, chain) => {
    const l0 = dist(...line.pts);
    if (chain.length >= 3 && near(end, line.pts[0], l0)) return chain;
    if (chain.length === MOST) return null;
    for (const o of others) if (!used.has(o)) for (const i of [0, 1]) if (near(end, o.pts[i], Math.min(l0, dist(...o.pts)))) {
      const done = search(o.pts[1 - i], new Set([...used, o]), [...chain, {o, a: o.pts[i], b: o.pts[1 - i]}]);
      if (done) return done;
    }
    return null;
  };
  const ring = search(line.pts[1], new Set(), [{o: line, a: line.pts[0], b: line.pts[1]}]);
  if (!ring) return null;
  const as = r => ({at: r.a, angle: Math.atan2(r.b[1] - r.a[1], r.b[0] - r.a[0])});
  const corners = ring.map((r, i) => { const before = ring[(i + ring.length - 1) % ring.length], x = meet(as(before), as(r)), m = mid(before.b, r.a); return x && dist(x, m) < 0.35 * dist(r.a, r.b) ? x : m; });
  return {corners, used: ring.map(r => r.o)};
}
