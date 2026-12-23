// Checks cylinder, cone and sphere against exact formulas and slow, independent methods. Run: node tests/round.mjs
import {buildSolid, measure, picture, newFigure, placeOf, planeOf, measureCut, lookFrom, project, cleanFigure, onPage, freeName, sub, add, mul, dot, length, unit, cross, between, finish, pieceOf} from '../js/solid.js';
import {stretch, roundSection, surfaceAt} from '../js/round.js';
let bad = 0, done = 0; const wrong = new Map();
const check = (name, ok) => { done++; if (!ok) { bad++; wrong.set(name, (wrong.get(name) ?? 0) + 1); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
let seed = 11; const random = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const direction = () => { for (;;) { const v = [random(-1, 1), random(-1, 1), random(-1, 1)]; if (length(v) > 0.1 && length(v) < 1) return unit(v); } };
const depth = ({round, r, h}, p) => { const w = Math.hypot(p[0], p[1]); return round === 'sphere' ? r - length(p) : Math.min(p[2], h - p[2], round === 'cone' ? (r * (1 - p[2] / h) - w) / Math.hypot(1, r / h) : r - w); };
// Independent stand-in with many flat faces, for volumes.
function mesh({round, r, h}, N = 400) {
  const ring = z => Array.from({length: N}, (_, i) => [r * Math.cos(2 * Math.PI * i / N), r * Math.sin(2 * Math.PI * i / N), z]), i = [...Array(N).keys()];
  return round === 'cone' ? finish({corners: [...ring(0), [0, 0, h]], faces: [i.toReversed(), ...i.map(k => [k, (k + 1) % N, N])]}) : finish({corners: [...ring(0), ...ring(h)], faces: [i.toReversed(), i.map(k => k + N), ...i.map(k => [k, (k + 1) % N, (k + 1) % N + N, k + N])]});
}
const onSurface = s => { const a = random(0, 360), t = random(); return s.h ? (s.round === 'cylinder' && random() < 0.3 ? [...placeOf('q', {points: [{id: 'q', on: {side: [a, 0]}}]}, s).slice(0, 2).map(v => v * Math.sqrt(t)), random() < 0.5 ? 0 : s.h] : placeOf('q', {points: [{id: 'q', on: {side: [a, t]}}]}, s)) : mul(direction(), s.r); };
const specs = [{kind: 'cylinder', r: 3, h: 5}, {kind: 'cylinder', r: 5, h: 0.7}, {kind: 'cone', r: 3, h: 4}, {kind: 'cone', r: 2, h: 9}, {kind: 'cone', r: 6, h: 1.5}, {kind: 'sphere', r: 3}, {kind: 'sphere', r: 0.8}];
const views = [{yaw: 25, pitch: 18}, {yaw: 0, pitch: 0}, {yaw: 0, pitch: 90}, {yaw: 40, pitch: -90}, {textbook: true}, ...Array.from({length: 9}, () => ({yaw: random(-180, 180), pitch: random(-90, 90)}))];

check('school sizes', near(measure(buildSolid({kind: 'cone', r: 3, h: 4})).volume, 12 * Math.PI) && near(measure(buildSolid({kind: 'cone', r: 3, h: 4})).area, 24 * Math.PI) && near(measure(buildSolid({kind: 'cylinder', r: 3, h: 5})).volume, 45 * Math.PI) && near(measure(buildSolid({kind: 'cylinder', r: 3, h: 5})).area, 48 * Math.PI) && near(measure(buildSolid({kind: 'sphere', r: 3})).volume, 36 * Math.PI) && near(measure(buildSolid({kind: 'sphere', r: 3})).area, 36 * Math.PI));
for (const spec of specs) {
  const s = buildSolid(spec), many = s.h && mesh(s);
  // The line of sight.
  for (let i = 0; i < 400; i++) {
    const p = [0, 1, 2].map(() => random(-1.6, 1.6) * s.radius), e = direction(), found = stretch(s, p, e), T = 5 * s.radius, inside = [];
    for (let k = 0; k <= 400; k++) { const t = -T + 2 * T * k / 400; if (depth(s, add(p, mul(e, t))) > 1e-3 * s.radius) inside.push(t); }
    check('line of sight', inside.every(t => found && t >= found[0] - 1e-9 && t <= found[1] + 1e-9) && (!found || found.every(t => Math.abs(depth(s, add(p, mul(e, t)))) < 1e-6 * s.radius)));
  }
  // Cuts.
  for (let i = 0; i < 60; i++) {
    const n = i % 10 === 0 ? [0, 0, 1] : i % 10 === 1 ? unit([random(-1, 1), random(-1, 1), 0]) : direction(), p = mul(add(onSurface(s), onSurface(s)), 0.5), plane = {n: n[2] < 0 ? mul(n, -1) : n}; plane.c = dot(plane.n, p);
    const cut = roundSection(s, plane), m = {volumes: null};
    if (!cut) { if (depth(s, p) < 1e-4 * s.radius) continue; console.log(spec, plane, p, depth(s, p)); check('a real cut is found', false); continue; }
    const ks = [...Array.from({length: 720}, (_, k) => k / 720), ...cut.corners].sort((a, b) => a - b), ring = ks.map(cut.at);
    check('the cut lies in the plane and on the surface', ring.every(q => near(dot(plane.n, q), plane.c, 1e-8) && Math.abs(depth(s, q)) < 1e-6 * s.radius));
    const area = length(ring.reduce((sum, q, k) => add(sum, cross(q, ring[(k + 1) % ring.length])), [0, 0, 0])) / 2;
    const f = {...newFigure(spec.kind), ...spec, points: ring.filter((_, k) => k % 240 === 0).slice(0, 3).map((q, k) => ({id: `p${k}`, name: 'ABC'[k], on: s.h ? {side: [Math.atan2(q[1], q[0]) * 180 / Math.PI, q[2] / s.h]} : {ball: [Math.atan2(q[1], q[0]) * 180 / Math.PI, Math.asin(Math.max(-1, Math.min(1, q[2] / s.r))) * 180 / Math.PI]}})), cut: {points: ['p0', 'p1', 'p2'], color: 'ink', apart: 0, hide: 0}};
    const exact = await import('../js/round.js').then(r => r.measureRoundCut(s, plane));
    check('area of the cut', near(area, exact.area, 2e-3)); check('both parts make the whole', near(exact.volumes[0] + exact.volumes[1], measure(s).volume) && exact.volumes.every(v => v > 0));
    if (many && i < 14) { const top = pieceOf(many, plane, 1), low = pieceOf(many, plane, -1); check('volume of the upper part', Math.abs((top ? measure(top).volume : 0) - exact.volumes[0]) < 3e-4 * measure(s).volume && Math.abs((low ? measure(low).volume : 0) - exact.volumes[1]) < 3e-4 * measure(s).volume); }
    if (!s.h) { const mid = mul(plane.n, plane.c); check('a sphere is cut in a circle', ring.every(q => near(length(sub(q, mid)), Math.sqrt(s.r ** 2 - plane.c ** 2)))); }
    if (spec.kind === 'cylinder' && !cut.corners.length) {
      // A tilted cut that misses both bases is an ellipse with half-axes r and r / cos.
      const mid = [0, 0, plane.c / plane.n[2]], long = s.r / plane.n[2], w = Math.hypot(plane.n[0], plane.n[1]), e = w > 1e-9 ? cross(plane.n, unit([-plane.n[1], plane.n[0], 0])) : [1, 0, 0], g = cross(plane.n, e);
      check('a tilted cylinder cut is the exact ellipse', near(exact.area, Math.PI * s.r * long, 1e-8) && ring.every(q => { const v = sub(q, mid); return near((dot(v, e) / long) ** 2 + (dot(v, g) / s.r) ** 2, 1, 1e-7); }));
    }
  }
  // Pictures: lines on the solid, dashed exactly when something is in front.
  for (const view of views) for (const how of [null, [0, 0], [0.5, 0], [0, 1], [0, -1]]) {
    const spots = [[20, 0.3], [150, 0.6], [260, 0.45]], f = {...newFigure(spec.kind), ...spec, view, points: spots.map(([a, t], k) => ({id: `p${k}`, name: 'ABC'[k], on: s.h ? {side: [a, t]} : {ball: [a, t * 90 - 30]}})), lines: [{id: 'l', a: 'p0', b: 'v0', color: 'ink'}, {id: 'm', a: 'p0', b: 'p1', color: 'ink'}], cut: how && {points: ['p0', 'p1', 'p2'], color: 'ink', apart: how[0], hide: how[1]}};
    const pic = picture(f), round = view.textbook ? lookFrom({yaw: 0, pitch: 16}) : lookFrom(view), what = `${spec.kind}`;
    check(`numbers are fine ${what}`, pic.lines.every(l => (l.pts ?? [l.a, l.b]).flat().every(Number.isFinite)) && pic.reach > 0 && pic.faces.every(x => x.ring.length > 2));
    check(`a cut is shown ${what}`, !how || (pic.faces.filter(x => x.cut).length === (how[0] ? 2 : 1) && pic.lines.some(l => l.cut)));
    check(`lines have no gaps ${what}`, pic.lines.every(l => !l.pts || l.pts.every((q, k) => !k || Math.hypot(q[0] - l.pts[k - 1][0], q[1] - l.pts[k - 1][1]) < 0.12 * s.radius)));
    if (how) continue;
    // Everything of the solid lies inside its drawn outline.
    const ring = pic.faces[0].ring, sided = q => ring.every((a, k) => { const b = ring[(k + 1) % ring.length]; return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > -2e-3 * s.radius ** 2; });
    for (let i = 0; i < 40; i++) check(`outline goes around everything ${what}`, sided(project(sub(onSurface(s), s.hub), round)));
    // Tapping finds the point that was drawn there.
    for (let i = 0; i < 10; i++) { const p = onSurface(s), seen = !(st => st && st[1] > 1e-3 * s.radius)(stretch(s, p, round.eye)), got = seen && surfaceAt(s, round, project(sub(p, s.hub), round), 1e-3 * s.radius); if (got && depth(s, p) < 1e-9) { const q = placeOf('q', {points: [{id: 'q', on: got}]}, s); check(`tapping finds the place ${what}`, length(sub(p, q)) < 0.12 * s.radius || Math.abs(dot(unit(sub(p, s.hub)), round.eye)) < 0.35); } }
  }
}
// Dashed and whole pieces, against walking towards the viewer in small steps.
for (const spec of specs) for (const view of views.slice(5)) {
  const s = buildSolid(spec), look = lookFrom(view), pic = picture({...newFigure(spec.kind), ...spec, view}), hiddenSlowly = p => { for (let k = 1; k < 900; k++) if (depth(s, add(p, mul(look.eye, k * s.radius / 300))) > 1e-5 * s.radius) return true; return false; };
  const rims = s.h ? (s.round === 'cone' ? [0] : [0, s.h]) : [0], total = l => (l.pts ?? [l.a, l.b]).reduce((sum, q, k, a) => k ? sum + Math.hypot(q[0] - a[k - 1][0], q[1] - a[k - 1][1]) : 0, 0);
  // The slow method is coarse where a curve turns behind the solid, so a little difference is allowed.
  let seen = 0, dashed = 0;
  for (const z of rims) for (let k = 0; k < 2000; k++) { const p = i => [s.r * Math.cos(i * Math.PI / 1000), s.r * Math.sin(i * Math.PI / 1000), z], a = project(p(k), look), b = project(p(k + 1), look), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (hiddenSlowly(p(k + 0.5))) dashed += d; else seen += d; }
  const curved = pic.lines.filter(l => l.pts && !l.outline);
  check('length of the dashed curves', Math.abs(curved.filter(l => l.hidden).reduce((v, l) => v + total(l), 0) - dashed) < 0.08 * s.radius); check('length of the whole curves', Math.abs(curved.filter(l => !l.hidden).reduce((v, l) => v + total(l), 0) - seen) < 0.08 * s.radius);
}
// Special cuts.
const cone = {...newFigure('cone'), r: 3, h: 4, points: [{id: 'p1', name: 'A', on: {side: [0, 0]}}]}, axial = {...cone, cut: {points: ['v0', 'v1', 'p1'], color: 'ink', apart: 0, hide: 0}}, c = buildSolid(cone);
check('axial cut of a cone is its triangle', near(measureCut(axial, c).area, 12, 1e-6) && near(...measureCut(axial, c).volumes, 1e-6) && roundSection(c, planeOf(axial, c)).corners.length === 3);
const tin = {...newFigure('cylinder'), r: 3, h: 5, points: [{id: 'p1', name: 'A', on: {side: [90, 1]}}], cut: {points: ['v0', 'v1', 'p1'], color: 'ink', apart: 0, hide: 0}};
check('axial cut of a cylinder is its rectangle', near(measureCut(tin, buildSolid(tin)).area, 30, 1e-6) && roundSection(buildSolid(tin), planeOf(tin, buildSolid(tin))).corners.length === 4);
const half = {...cone, points: [0, 120, 240].map((a, i) => ({id: `p${i}`, name: 'ABC'[i], on: {side: [a, 0.5]}})), cut: {points: ['p0', 'p1', 'p2'], color: 'ink', apart: 0.4, hide: 0}};
check('a cut halfway up a cone', near(measureCut(half, c).area, 2.25 * Math.PI) && near(measureCut(half, c).volumes[0], 1.5 * Math.PI) && near(measureCut(half, c).volumes[1], 10.5 * Math.PI));
check('letters start with A', freeName({...newFigure('sphere')}, buildSolid(newFigure('sphere'))) === 'A');
const plain = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
for (const f of [half, tin, {...newFigure('sphere'), points: [{id: 'p1', name: 'A', on: {ball: [30, -15]}}], lines: [{id: 'l', a: 'v0', b: 'p1', color: 'ink'}]}]) check('saved and read again', plain(cleanFigure(JSON.parse(JSON.stringify(f)))) === plain(f));
check('damaged points are left out', cleanFigure({kind: 'cone', points: [{id: 'p1', on: {side: [0, 7]}}, {id: 'p2', on: {ball: [1, 2]}}, {id: 'p3', on: {centre: true}}, {id: 'p4', on: {edge: [0, 1], t: 0.5}}]}).points.length === 0);
const drawn = onPage({figure: half, x: 500, y: 300, scale: 20, angle: 0.3}); check('drawing on the page', drawn.lines.some(l => l.pts?.length > 12) && drawn.lines.every(l => (l.pts ?? [l.a, l.b]).flat().every(Number.isFinite)) && drawn.letters.length === 8 - 0 || drawn.letters.length > 3);
console.log(bad ? `${bad} of ${done} checks are wrong` : `all ${done} checks passed`); for (const [name, n] of wrong) console.log('WRONG:', name, n);
process.exitCode = bad ? 1 : 0;
