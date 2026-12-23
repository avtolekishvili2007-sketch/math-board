// Checks the solids against school formulas and against a slow, independent method.
import {buildSolid, measure, lookFrom, project, hiddenRegion, splitHidden, picture, newFigure, change, placeOf, sub, add, mul, dot, length, between, middleOf, planeThrough, crossSection, pieceOf, measureCut, sectionOf, nameOf, without, lookAtCut, cleanFigure, onPage} from '../js/solid.js';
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
// Cuts.
const lengths = pts => pts.map((p, i) => length(sub(p, pts[(i + 1) % pts.length]))), all1 = xs => xs.every(x => near(x, xs[0], 1e-7));
const cutAt = (kind, on, more = {}) => ({...newFigure(kind), ...more, points: on.map(([a, b, t], i) => ({id: `p${i}`, name: 'KLM'[i], on: {edge: [a, b], t}})), cut: {points: ['p0', 'p1', 'p2'], color: 'ink', apart: 0, hide: 0}});
const points3 = f => sectionOf(f, buildSolid(f)).map(q => q.p);
const tri = cutAt('cube', [[0, 1, 0.5], [0, 3, 0.5], [0, 4, 0.5]]), six = cutAt('cube', [[0, 1, 0.5], [1, 2, 0.5], [2, 6, 0.5]]);
check('midpoints of three edges at one corner: equilateral triangle', points3(tri).length === 3 && all1(lengths(points3(tri))));
check('midpoints of AB, BC, CC1: regular hexagon', points3(six).length === 6 && all1(lengths(points3(six))) && all1(points3(six).map((p, i, a) => length(sub(p, a[(i + 2) % 6])))));
check('hexagon area is 3√3/4 · a²', near(measureCut(six, buildSolid(six)).area, 3 * Math.sqrt(3) / 4 * 16)); check('hexagon halves the cube', all1(measureCut(six, buildSolid(six)).volumes));
check('new corners get the next letters', sectionOf(six, buildSolid(six)).map(q => nameOf(q.ref, six, buildSolid(six))).sort().join('') === 'KLMNPQ');
check('three points on one line give no plane', planeThrough([0, 0, 0], [1, 1, 1], [3, 3, 3]) === null);
const c4 = buildSolid(cube), diagonal = planeThrough(c4.corners[0], c4.corners[2], c4.corners[6]);
check('cut through A, C, C1 is a rectangle of corners', crossSection(c4, diagonal).length === 4 && crossSection(c4, diagonal).every(f => f.corner !== undefined) && near(measure(pieceOf(c4, diagonal, 1)).volume, 0.5));
const along = planeThrough(c4.corners[0], c4.corners[1], c4.corners[2]); check('a plane along a face cuts nothing off', crossSection(c4, along).length === 4 && [1, -1].filter(k => pieceOf(c4, along, k)).length === 1);
const flatLook = lookFrom(lookAtCut(planeThrough(...points3(six).slice(0, 3)))); check('looking at the cut shows true lengths', points3(six).every((p, i, a) => near(length([...project(sub(p, a[0]), flatLook), 0]), length(sub(p, a[0])), 1e-7)));
check('removing a point of the cut removes the cut and its lines', (() => { const f = without({...six, lines: [{id: 'l', a: 's6-7', b: 'v0'}, {id: 'm', a: 'v0', b: 'v6'}]}, 'p1'); return !f.cut && f.lines.length === 1; })());
for (const [spec] of all) {
  const s = buildSolid(spec), total = measure(s).volume, what = JSON.stringify(spec);
  for (let k = 0; k < 14; k++) {
    const spot = () => { const e = s.edges[Math.floor(random(0, s.edges.length))], t = k % 3 ? random() : [0, 0.5, 1][Math.floor(random(0, 3))]; return between(s.corners[e.a], s.corners[e.b], t); };
    const plane = planeThrough(spot(), spot(), spot()); if (!plane) continue;
    const pieces = [1, -1].map(side => pieceOf(s, plane, side)).filter(Boolean);
    check(`two pieces make the whole ${what}`, near(pieces.reduce((v, p) => v + measure(p).volume, 0), total, 1e-6));
    for (const p of pieces) {
      check(`piece is a proper solid ${what} ${k}`, p.corners.length - p.edges.length + p.faces.length === 2 && p.edges.every(e => e.faces.length === 2));
      check(`piece normals point outwards ${what}`, p.planes.every(f => p.corners.every(q => dot(f.n, q) <= f.c + 1e-6 * s.radius)));
    }
  }
}
// Pieces pulled apart: a line is dashed when either piece is in front of it.
for (const apart of [0, 0.4, 1]) for (const hide of [0, 1, -1]) for (const view of views) for (const base of [tri, six, cutAt('pyramid', [[0, 4, 0.5], [1, 4, 0.3], [2, 3, 0.5]]), cutAt('prism', [[0, 1, 0.3], [2, 5, 0.6], [3, 4, 0.5]])]) {
  const f = {...base, view, lines: [{id: 'l', a: 'v0', b: 'v2', color: 'ink'}, {id: 'k', a: 'v1', b: 'v3', color: 'ink'}], cut: {...base.cut, apart, hide}}, pic = picture(f), s = buildSolid(f);
  check('picture has only real numbers', pic.lines.every(l => [...l.a, ...l.b].every(Number.isFinite)) && pic.points.every(p => p.at.every(Number.isFinite) && p.name));
  if (apart && !hide) check('both pieces show the cut', pic.faces.filter(x => x.cut).length === 2); if (hide) check('one piece stays', pic.split && pic.faces.filter(x => x.cut).length === 1);
  if (!pic.split) check('whole solid keeps its edges', new Set(pic.lines.filter(l => l.edge).map(l => l.edge)).size === s.edges.length);
}
// Saved solids.
const plain = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
const full = {...six, names: {0: 'P', 's6-7': 'T'}, lines: [{id: 'l', a: 's6-7', b: 'v0', color: '#ff0000'}], view: {textbook: true}, cut: {...six.cut, apart: 0.3, hide: -1}};
check('a good solid comes back unchanged', plain(cleanFigure(JSON.parse(JSON.stringify(full)))) === plain(full) && plain(cleanFigure(newFigure('prism'))) === plain(newFigure('prism')));
for (const junk of [null, 5, 'cube', {}, {kind: 'sphere'}, {kind: '__proto__'}]) check('junk is refused', cleanFigure(junk) === null);
for (const junk of [{kind: 'cube', a: 1e99, points: 'x', lines: [null, {a: 'v0', b: 'v99'}, {a: 'toString', b: 'v1'}], cut: {points: ['v0', 'v1', 'v1']}, view: 7, names: {99: 'A', constructor: 'x'}}, {kind: 'pyramid', n: 1e9, h: 'tall', points: [{id: 'p1', on: {edge: [0, 7], t: 2}}, {id: '<b>', on: {foot: true}}], cut: 4}]) {
  const f = cleanFigure(junk); check('damaged parts are left out', !f.cut && !f.points.length && !f.lines.length && !Object.keys(f.names).length && picture(f).lines.length > 0);
}
const drawn = onPage({figure: cube, x: 100, y: 200, scale: 10, angle: 0}); check('drawing on the page is in the right place and the right way up', near(drawn.letters.reduce((v, l) => v + l.at[0], 0) / 8, 100) && near(drawn.letters.reduce((v, l) => v + l.at[1], 0) / 8, 200) && drawn.letters[4].at[1] < drawn.letters[0].at[1]);
console.log(bad ? `${bad} of ${done} checks are wrong` : `all ${done} checks passed`); process.exitCode = bad ? 1 : 0;
