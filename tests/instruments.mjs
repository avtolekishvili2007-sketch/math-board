// Checks typed points, exact crossings, and the ruler, protractor and compass. Run: node tests/instruments.mjs
import {readPoints, readNumber, withPoints, newAxes, placeOn, cleanAxes, axesLines} from '../js/axes.js';
import {newKit, holdAt, dragTo, angleParts, arcFrom, toWorld, pencil, armEnd} from '../js/instruments.js';
import {crossings, snapLine, dist} from '../js/recognise.js';
let good = 0, bad = 0;
const check = (name, ok) => { if (ok) good++; else { bad++; console.log('WRONG', name); } }, DEG = Math.PI / 180, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const random = (() => { let s = 7; return (a, b) => { s = (s * 16807) % 2147483647; return a + (b - a) * s / 2147483647; }; })();
const same = (raw, want) => check(`reads ${raw}`, JSON.stringify(readPoints(raw)?.map(p => [p.name, p.x, p.y]) ?? null) === JSON.stringify(want));
same('A(2; 3)', [['A', 2, 3]]); same('A(2;3) B(-1,5; 4)', [['A', 2, 3], ['B', -1.5, 4]]); same('2,3', [['', 2, 3]]); same('2 3', [['', 2, 3]]); same('A 1.5 −2', [['A', 1.5, -2]]);
same('A(1/2; 3), B(0;0)', [['A', 0.5, 3], ['B', 0, 0]]); same('A₁(1; 2)', [['A₁', 1, 2]]); same('წ(1; 2)', [['წ', 1, 2]]); same('(3, 4)', [['', 3, 4]]); same('A(2, 3) B(4, 5)', [['A', 2, 3], ['B', 4, 5]]);
for (const raw of ['', 'A', 'A(2;', '2', 'A(2;3', 'x=3', '1;2;3x', '1/0 2']) same(raw, null);
check('numbers', readNumber('1,5') === 1.5 && readNumber('−3') === -3 && readNumber('abc') === null && readNumber('') === null && readNumber('1e9') === null);
let n = 0; const axes = {...newAxes, x: 100, y: 200}, more = withPoints(axes, readPoints('9.5 -8'), 'ink', () => `i${n++}`);
check('axes grow and the letter is A', more.x1 === 10 && more.y0 === -8 && more.points[0].name === 'A' && withPoints(axes, [{name: 'A', x: 1e5, y: 0}], 'ink', () => 'q') === null);
check('typing a letter again moves its point', withPoints(more, readPoints('A(1;1)'), 'ink', () => 'z').points.length === 1);
check('axes survive a backup', JSON.stringify(cleanAxes(JSON.parse(JSON.stringify({x: 1, y: 2, ...newAxes})), c => c)) === JSON.stringify({x: 1, y: 2, ...newAxes}));
for (const change of [{gap: 0}, {sx: -1}, {x0: 5, x1: 5}, {x1: 1e9}, {y: 'a'}, {gap: NaN}]) check('damaged axes are refused', cleanAxes({...axes, ...change}, c => c) === null);
check('a line keeps to whole numbers', (() => { const l = snapLine({kind: 'line', pts: [[...placeOn(axes, [1, 2])].map(v => v + 7), [...placeOn(axes, [-3, 4])].map(v => v - 6)]}, axesLines(axes), 16); return dist(l.pts[0], placeOn(axes, [1, 2])) < 1e-9 && dist(l.pts[1], placeOn(axes, [-3, 4])) < 1e-9; })());

for (let i = 0; i < 3000; i++) {
  // Two circles, or a circle and a line, through a known point.
  const p = [random(-300, 300), random(-300, 300)], round = () => { const a = random(0, 6.28), r = random(20, 400); return {kind: 'ellipse', c: [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)], rx: r, ry: r}; };
  const a = round(), b = round(), w = random(0, 6.28), line = {kind: 'line', pts: [[p[0] - 200 * Math.cos(w), p[1] - 200 * Math.sin(w)], [p[0] + 150 * Math.cos(w), p[1] + 150 * Math.sin(w)]]};
  const found = (...s) => crossings(s, p, 5).some(q => dist(p, q) < 1e-3);
  if (dist(a.c, b.c) > 5) check('two circles cross at the point', found(a, b));
  check('line and circle cross at the point', found(line, a));
  // On an arc that ends before the point there is no crossing.
  const at = Math.atan2(p[1] - a.c[1], p[0] - a.c[0]), arc = {kind: 'arc', c: a.c, r: a.rx, from: at - 0.5, sweep: 1}, back = {...arc, from: at + 0.5, sweep: -1}, away = {...arc, from: at + 0.3, sweep: 1};
  check('arcs in both directions', found(line, arc) && found(line, back) && !found(line, away));
}
const hold = (name, part, was, start) => ({name, part, was, start});
for (let i = 0; i < 1500; i++) {
  const kit = newKit(), turn = random(-3.1, 3.1), at = {x: random(0, 1600), y: random(0, 900), angle: turn};
  // Ruler: any pen path along the edge gives a line exactly on it, in whole tenths.
  const ruler = {...kit.ruler, ...at, on: true}, u = random(0, 600), v = random(0, 600), h = hold('ruler', 'edge', ruler, toWorld(ruler, [u, -5])); h.side = 0;
  check('the edge is held', holdAt({...kit, ruler}, h.start, 1, 'pen')?.part === 'edge' && holdAt({...kit, ruler}, h.start, 1, 'select') === null);
  dragTo(ruler, h, toWorld(ruler, [v, random(-40, 40)]), [], 1);
  const long = dist(h.from, h.to), [dx, dy] = [h.to[0] - h.from[0], h.to[1] - h.from[1]];
  check('line lies along the ruler', near(long, Math.abs(Math.round(v / 4) - Math.round(u / 4)) * 4) && Math.abs(dx * Math.sin(turn) - dy * Math.cos(turn)) < 1e-6);
  // Protractor: the arm keeps to whole degrees, turned any way.
  const deg = [30, 45, 60, 90, Math.round(random(1, 179))][i % 5], pro = {...kit.protractor, ...at, on: true}, moved = dragTo(pro, hold('protractor', 'arm', pro, [0, 0]), armEnd({...pro, arm: deg + random(-0.4, 0.4)}, 260), [], 1);
  const {lines: [a, b], mark} = angleParts(moved), way = l => Math.atan2(l.pts[1][1] - l.pts[0][1], l.pts[1][0] - l.pts[0][0]) / DEG, between = ((way(a) - way(b)) % 360 + 360) % 360;
  check(`exactly ${deg} degrees`, moved.arm === deg && near(between, deg, 1e-9) && (deg !== 90 || mark.name === 'right'));
  // Measures the angle between two drawn lines.
  const real = random(2, 178), c = [at.x, at.y], ray = d => ({kind: 'line', pts: [c, toWorld({...at, angle: turn - d * DEG}, [300, 0])]}), read = dragTo(pro, hold('protractor', 'arm', pro, [0, 0]), armEnd({...pro, arm: real + random(-0.9, 0.9)}, 260), [ray(0), ray(real)], 1);
  check('measures a drawn angle', near(read.arm, real, 1e-6));
  // Compass: the radius jumps to a corner; the arc keeps its radius and direction, also past a whole turn.
  const com = {...kit.compass, ...at, on: true}, corner = [at.x + random(80, 300), at.y + random(-100, 100)], set = dragTo(com, hold('compass', 'size', com, [0, 0]), pencil({...com, r: dist(corner, c), angle: Math.atan2(corner[1] - c[1], corner[0] - c[0])}, 34 + 4), [{kind: 'points', pts: [corner]}], 1);
  check('radius reaches a corner', near(set.r, dist(corner, c)) && dist(pencil(set), corner) < 1e-6);
  const d = hold('compass', 'draw', set, [0, 0]), sweep = random(-6.9, 6.9); let now = set;
  for (let k = 1; k <= 40; k++) now = dragTo(now, d, pencil({...set, angle: set.angle + sweep * k / 40}, random(-20, 20)), [], 1);
  const arc = arcFrom(set, set.angle, d.sweep);
  check('arc follows the pen', near(d.sweep, Math.max(-2 * Math.PI, Math.min(2 * Math.PI, sweep)), 1e-6) && (Math.abs(sweep) < 6.26 ? arc.kind === 'arc' && arc.r === set.r : arc.kind === 'ellipse' || Math.abs(sweep) < 6.29));
}
console.log(bad ? `${bad} of ${good + bad} checks WRONG` : `all ${good} checks passed`);
process.exitCode = bad ? 1 : 0;
