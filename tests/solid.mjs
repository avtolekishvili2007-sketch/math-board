// Checks the solids against school formulas and against a slow, independent method.
import {buildSolid, measure, lookFrom, project, hiddenRegion, splitHidden, picture, newFigure, change, placeOf, sub, add, mul, dot, length, between, middleOf} from '../js/solid.js';
let bad = 0, done = 0;
const check = (name, ok) => { done++; if (!ok) { bad++; console.log('WRONG:', name); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
let seed = 7; const random = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };

const all = [];
for (const a of [1, 3.7]) for (const h of [0.5, 6]) {
  all.push([{kind: 'cube', a}, a ** 3, 6 * a * a], [{kind: 'box', a, b: 2.2, h}, a * 2.2 * h, 2 * (a * 2.2 + a * h + 2.2 * h)], [{kind: 'tetrahedron', a}, a ** 3 / (6 * Math.SQRT2), Math.sqrt(3) * a * a]);
  for (let n = 3; n <= 8; n++) {
    const base = n * a * a / 4 / Math.tan(Math.PI / n), inner = a / 2 / Math.tan(Math.PI / n);
    all.push([{kind: 'prism', n, a, h}, base * h, 2 * base + n * a * h], [{kind: 'pyramid', n, a, h}, base * h / 3, base + n * a * Math.hypot(h, inner) / 2], [{kind: 'pyramid', n, a, h, x: 2.5, y: -4}, base * h / 3, null]);
  }
}
const views = [{yaw: 25, pitch: 18}, {yaw: 0, pitch: 0}, {yaw: 0, pitch: 90}, {textbook: true}, ...Array.from({length: 12}, () => ({yaw: random(-180, 180), pitch: random(-90, 90)}))];
// Slow method: walk from the point towards the viewer and look for the inside of the solid.
function hiddenSlowly(p, solid, eye) {
  let from = 0, to = Infinity;
  for (const {n, c} of solid.planes) { const k = dot(n, eye), d = c - dot(n, p); if (Math.abs(k) < 1e-12) { if (d < 1e-6) return false; } else if (k > 0) to = Math.min(to, d / k); else from = Math.max(from, d / k); }
  return to - from > 1e-4 * solid.radius;
}
for (const [spec, volume, area] of all) {
  const s = buildSolid(spec), m = measure(s), what = JSON.stringify(spec);
  check(`Euler ${what}`, s.corners.length - s.edges.length + s.faces.length === 2);
  check(`every edge has two faces ${what}`, s.edges.every(e => e.faces.length === 2));
  check(`flat faces, normals outwards ${what}`, s.faces.every((f, k) => f.every(v => near(dot(s.planes[k].n, s.corners[v]), s.planes[k].c)) && s.corners.every((p, v) => f.includes(v) || dot(s.planes[k].n, p) < s.planes[k].c)));
  check(`volume ${what}`, near(m.volume, volume)); if (area !== null) check(`surface ${what}`, near(m.area, area));
  for (const view of views) {
    const look = lookFrom(view), walls = hiddenRegion(s, look), on = `${what} ${JSON.stringify(view)}`;
    check(`eye projects to a point ${on}`, length([...project(look.eye, look), 0]) < 1e-9);
    // The simple rule for edges: dashed when both faces are turned away.
    const turned = s.planes.map(p => dot(p.n, look.eye));
    for (const e of s.edges) if (e.faces.every(k => Math.abs(turned[k]) > 1e-3)) {
      const pieces = splitHidden(s.corners[e.a], s.corners[e.b], walls, s.radius);
      check(`edge rule ${on}`, pieces.length === 1 && pieces[0].hidden === e.faces.every(k => turned[k] < 0));
    }
    // Any segments, inside, on faces or sticking out, against the slow method.
    for (let i = 0; i < 6; i++) {
      const f = s.faces[Math.floor(random(0, s.faces.length))].map(v => s.corners[v]), onFace = () => between(between(f[0], f[1], random()), f[2], random());
      const free = () => add(s.middle, [random(-1.5, 1.5) * s.radius, random(-1.5, 1.5) * s.radius, random(-1.5, 1.5) * s.radius]);
      const [p, q] = i < 2 ? [onFace(), onFace()] : i < 4 ? [onFace(), s.middle] : [free(), free()], pieces = splitHidden(p, q, walls, s.radius);
      check(`pieces join up ${on}`, length(sub(pieces[0].a, p)) < 1e-9 && length(sub(pieces.at(-1).b, q)) < 1e-6 && pieces.every((x, k) => !k || length(sub(x.a, pieces[k - 1].b)) < 1e-9));
      for (const x of pieces) if (length(sub(x.a, x.b)) > 0.02 * s.radius) for (const t of [0.2, 0.5, 0.8]) check(`hidden ${on} ${i}`, hiddenSlowly(between(x.a, x.b, t), s, look.eye) === x.hidden);
    }
  }
}
// School facts.
const cube = {...newFigure('cube'), a: 1}, dashed = picture(cube).lines.filter(l => l.hidden);
check('a cube has three dashed edges that meet at one corner', dashed.length === 3 && [...Array(8).keys()].some(v => dashed.every(l => l.edge.a === v || l.edge.b === v)));
check('the textbook cube hides the corner D', picture({...cube, view: {textbook: true}}).lines.filter(l => l.hidden).every(l => [l.edge.a, l.edge.b].includes(3)));
const c = buildSolid(cube); check('cube diagonal is √3', near(length(sub(c.corners[0], c.corners[6])), Math.sqrt(3)));
const t = buildSolid({kind: 'tetrahedron', a: 2}); check('tetrahedron edges are equal', t.edges.every(e => near(length(sub(t.corners[e.a], t.corners[e.b])), 2)));
check('rotation keeps lengths', (() => { const l = lookFrom({yaw: 33, pitch: 21}); return near(dot(l.right, l.up), 0) && near(length(l.up), 1) && near(dot(l.up, l.eye), 0) && near(length(l.eye), 1); })());
const moved = {...newFigure('pyramid'), points: [{id: 'p1', name: 'H', on: {foot: true}}, {id: 'p2', name: 'K', on: {edge: [2, 3], t: 0.5}}], lines: [{id: 'l', a: 'v4', b: 'p1'}, {id: 'm', a: 'v4', b: 'p2'}]};
check('new sizes keep points and lines', change(moved, {a: 9, h: 2}).lines.length === 2 && change({...moved, ...{kind: 'cube'}}, {kind: 'box'}).points.length === 2);
check('a different base starts clean', change(moved, {n: 5}).lines.length === 0 && change(moved, {kind: 'cube'}).points.length === 0);
check('foot of the height and half of an edge', length(sub(placeOf('p1', moved, buildSolid(moved)), [0, 0, 0])) < 1e-9 && picture(moved).lines.filter(l => l.line?.id === 'l').every(l => l.hidden));
console.log(bad ? `${bad} of ${done} checks are wrong` : `all ${done} checks passed`); process.exitCode = bad ? 1 : 0;
