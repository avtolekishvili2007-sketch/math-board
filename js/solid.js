// The geometry of solids. Pure calculation: nothing here touches the screen.
//
// A solid is a list of corners and a list of faces. Each face lists its corners
// counterclockwise as seen from outside, so its normal always points outwards.
// All solids here are convex, and that makes hidden lines exact and simple.
import {sub, add, mul, dot, cross, length, unit, between, middleOf, RAD} from './vectors.js';
import {isRound, ROUND, roundSolid, roundPlace, roundPicture, measureRound, measureRoundCut, cleanRoundPoint} from './round.js';
export * from './vectors.js';

/* ---------- building solids ---------- */
export const KINDS = ['cube', 'box', 'prism', 'pyramid', 'tetrahedron', ...ROUND];
// Which sizes each solid has. n: sides of the base, a and b: base edges, h: height,
// x and y: how far the top of a pyramid is moved from above the centre.
export const SIZES = {cube: ['a'], box: ['a', 'b', 'h'], prism: ['n', 'a', 'h'], pyramid: ['n', 'a', 'h', 'x', 'y'], tetrahedron: ['a'], cylinder: ['r', 'h'], cone: ['r', 'h'], sphere: ['r']};
export const LIMITS = {n: [3, 8], a: [0.1, 1000], r: [0.1, 1000], b: [0.1, 1000], h: [0.1, 1000], x: [-1000, 1000], y: [-1000, 1000]};
const LETTERS = 'ABCDEFGH';
// A regular polygon with side a in the plane z = 0. Its first side is in front.
function regular(n, a) {
  const r = a / 2 / Math.sin(Math.PI / n);
  return Array.from({length: n}, (_, i) => { const angle = -Math.PI / 2 - Math.PI / n + 2 * Math.PI * i / n; return [r * Math.cos(angle), r * Math.sin(angle), 0]; });
}
function prismOn(base, h) {
  const n = base.length, i = [...base.keys()];
  return {corners: [...base, ...base.map(([x, y]) => [x, y, h])], faces: [i.toReversed(), i.map(k => k + n), ...i.map(k => [k, (k + 1) % n, (k + 1) % n + n, k + n])], names: [...i.map(k => LETTERS[k]), ...i.map(k => `${LETTERS[k]}₁`)]};
}
function pyramidOn(base, top) {
  const n = base.length, i = [...base.keys()];
  return {corners: [...base, top], faces: [i.toReversed(), ...i.map(k => [k, (k + 1) % n, n])], names: [...i.map(k => LETTERS[k]), 'S'], top: n};
}
export function buildSolid({kind, n = 4, a, b, h, r, x = 0, y = 0}) {
  if (isRound(kind)) return roundSolid(kind, r, h);
  const made = kind === 'cube' ? prismOn(regular(4, a), a)
    : kind === 'box' ? prismOn([[-a / 2, -b / 2, 0], [a / 2, -b / 2, 0], [a / 2, b / 2, 0], [-a / 2, b / 2, 0]], h)
    : kind === 'prism' ? prismOn(regular(n, a), h)
    : kind === 'tetrahedron' ? pyramidOn(regular(3, a), [0, 0, a * Math.sqrt(2 / 3)])
    : pyramidOn(regular(n, a), [x, y, h]);
  return finish(made);
}
// Adds what follows from corners and faces: normals, edges and the middle.
export function finish(solid) {
  const {corners, faces} = solid, edges = new Map();
  const planes = faces.map(f => { const n = unit(f.reduce((sum, v, i) => add(sum, cross(corners[v], corners[f[(i + 1) % f.length]])), [0, 0, 0])); return {n, c: dot(n, corners[f[0]])}; });
  faces.forEach((f, k) => f.forEach((v, i) => { const w = f[(i + 1) % f.length], key = `${Math.min(v, w)}-${Math.max(v, w)}`; if (!edges.has(key)) edges.set(key, {a: Math.min(v, w), b: Math.max(v, w), faces: []}); edges.get(key).faces.push(k); }));
  const middle = middleOf(corners), box = f => [0, 1, 2].map(i => f(...corners.map(p => p[i]))), hub = between(box(Math.min), box(Math.max), 0.5);
  // hub stays still on the screen while the solid turns.
  return {...solid, planes, edges: [...edges.values()], middle, hub, radius: Math.max(...corners.map(p => length(sub(p, hub))))};
}
export function measure(solid) {
  if (solid.round) return measureRound(solid);
  const {corners, faces, planes} = solid;
  // Each face with the origin makes a pyramid; their signed volumes add up.
  let area = 0, volume = 0;
  faces.forEach((f, k) => { const s = length(f.reduce((sum, v, i) => add(sum, cross(corners[v], corners[f[(i + 1) % f.length]])), [0, 0, 0])) / 2; area += s; volume += s * planes[k].c / 3; });
  return {area, volume};
}

/* ---------- looking at a solid ---------- */
// Every view is a parallel projection: two rows give the screen position (right
// and up), and eye is the direction towards the viewer, which projects to a point.
export function lookFrom({yaw = 0, pitch = 0, textbook = false}) {
  if (textbook) {
    // Textbook drawing: the front is true to size, and depth goes to the right and
    // half as much up. At 45° a cube's long diagonal would run through a corner.
    const k = 0.5, m = 0.25;
    return {right: [1, k, 0], up: [0, m, 1], eye: unit([k, -1, m])};
  }
  const s = Math.sin(yaw * RAD), c = Math.cos(yaw * RAD), u = Math.sin(pitch * RAD), v = Math.cos(pitch * RAD);
  return {right: [c, s, 0], up: [-s * u, c * u, v], eye: [s * v, -c * v, u]};
}
export const project = (p, look) => [dot(p, look.right), dot(p, look.up)];

// What the solid hides is everything straight behind it. That region is convex:
// it lies behind the faces turned to the viewer, and between the planes that
// touch the outline of the solid and run along the viewing direction.
export function hiddenRegion({corners, planes, edges, middle}, {eye}) {
  const seen = planes.map(p => dot(p.n, eye) > 1e-9), walls = planes.filter((_, k) => seen[k]);
  for (const {a, b, faces: [f, g]} of edges) if (seen[f] !== seen[g]) {
    let n = unit(cross(sub(corners[b], corners[a]), eye)), c = dot(n, corners[a]);
    if (dot(n, middle) > c) { n = mul(n, -1); c = -c; }
    walls.push({n, c});
  }
  return walls;
}
// Cuts the segment pq into visible and hidden pieces: [{a, b, hidden}].
export function splitHidden(p, q, walls, size = 1) {
  const slack = 1e-9 * size;
  let from = 0, to = 1;
  for (const {n, c} of walls) {
    const u = dot(n, p) - c + slack, v = dot(n, q) - c + slack; // below 0 means hidden so far
    if (u >= 0 && v >= 0) return [{a: p, b: q, hidden: false}];
    if (u >= 0) from = Math.max(from, u / (u - v)); else if (v >= 0) to = Math.min(to, u / (u - v));
  }
  if (to - from < 1e-5) return [{a: p, b: q, hidden: false}];
  const out = [];
  if (from > 1e-5) out.push({a: p, b: between(p, q, from), hidden: false}); else from = 0;
  if (to > 1 - 1e-5) to = 1;
  out.push({a: between(p, q, from), b: between(p, q, to), hidden: true});
  if (to < 1) out.push({a: between(p, q, to), b: q, hidden: false});
  return out;
}

/* ---------- cutting with a plane ---------- */
export function planeThrough(p, q, r) {
  const n = cross(sub(q, p), sub(r, p)), long = length(n);
  // Three points on one line do not decide a plane.
  if (long <= 1e-7 * Math.max(length(sub(q, p)), length(sub(r, p)), length(sub(r, q))) ** 2) return null;
  const up = mul(n, (n[2] < -1e-12 * long || (Math.abs(n[2]) <= 1e-12 * long && n[1] > 0) ? -1 : 1) / long);
  return {n: up, c: dot(up, p)};
}
// Where the plane meets the solid: the corners of the cross-section in order.
// Each is {p, corner} or {p, edge: [a, b], t}.
export function crossSection({corners, edges, radius}, {n, c}) {
  const slack = 1e-8 * radius, d = corners.map(p => dot(n, p) - c), found = [];
  corners.forEach((p, i) => { if (Math.abs(d[i]) <= slack) found.push({p, corner: i}); });
  for (const {a, b} of edges) if (Math.min(d[a], d[b]) < -slack && Math.max(d[a], d[b]) > slack) { const t = d[a] / (d[a] - d[b]); found.push({p: between(corners[a], corners[b], t), edge: [a, b], t}); }
  if (found.length < 3) return [];
  const m = middleOf(found.map(f => f.p)), u = unit(sub(found[0].p, m)), v = cross(n, u);
  return found.map(f => ({f, angle: Math.atan2(dot(sub(f.p, m), v), dot(sub(f.p, m), u))})).sort((a, b) => a.angle - b.angle).map(x => x.f);
}
// The part of a convex solid where side * (n·p − c) ≥ 0, or null when nothing is left.
// Its last face is the cut.
export function pieceOf(solid, {n, c}, side) {
  const slack = 1e-8 * solid.radius, height = p => side * (dot(n, p) - c), corners = [], from = [], faces = [];
  const put = (p, corner) => { let i = corners.findIndex(q => length(sub(p, q)) < 1e-7 * solid.radius); if (i < 0) { i = corners.push(p) - 1; from.push(corner); } return i; };
  if (solid.corners.every(p => height(p) <= slack)) return null;
  for (const f of solid.faces) {
    const kept = [];
    f.forEach((v, i) => {
      const w = f[(i + 1) % f.length], p = solid.corners[v], q = solid.corners[w], a = height(p), b = height(q);
      if (a >= -slack) kept.push(put(p, v));
      if ((a > slack && b < -slack) || (a < -slack && b > slack)) kept.push(put(v < w ? between(p, q, a / (a - b)) : between(q, p, b / (b - a)), null));
    });
    const ring = kept.filter((v, i) => v !== kept[(i + 1) % kept.length]);
    if (ring.length > 2) faces.push(ring);
  }
  const cut = crossSection(solid, {n, c}).map(f => put(f.p, f.corner ?? null));
  const whole = solid.corners.every(p => height(p) >= -slack);
  // The cut faces away from the piece.
  if (cut.length > 2 && !whole) faces.push(side > 0 ? cut.toReversed() : cut);
  return {...finish({corners, faces}), from, cutFace: whole ? null : faces.length - 1};
}

/* ---------- the solid that the user builds: plain data that can be saved ---------- */
// points: [{id, name, on}] where on is {edge: [a, b], t}, {face: k}, {centre: true} or {foot: true}
// lines: [{id, a, b, color}]. A line, and a cut, name their points like this: 'v0', 'v1', …
// for corners, a point's id, or 's0-1' for the place where the cut crosses edge 0-1.
// cut: {points: [three names], color, apart: 0 to 1, hide: 0, 1 (upper piece) or -1 (lower piece)}
// On round solids: {side: [angle, t]} or {ball: [around, up]}, see round.js.
export const newFigure = kind => ({kind, n: kind === 'prism' ? 3 : 4, a: 4, b: 3, h: 5, r: 3, x: 0, y: 0, names: {}, points: [], lines: [], cut: null, view: {yaw: 25, pitch: 18}});
export function planeOf(figure, solid) {
  const three = figure.cut?.points.map(ref => placeOf(ref, figure, solid));
  return three?.length === 3 && three.every(Boolean) ? planeThrough(...three) : null;
}
export function placeOf(ref, figure, solid) {
  if (ref[0] === 'v') return solid.corners[Number(ref.slice(1))] ?? null;
  if (ref[0] === 's') {
    const plane = planeOf(figure, solid), [a, b] = ref.slice(1).split('-').map(i => solid.corners[Number(i)]);
    if (!plane || !a || !b) return null;
    const u = dot(plane.n, a) - plane.c, v = dot(plane.n, b) - plane.c;
    return u * v < 0 ? between(a, b, u / (u - v)) : null;
  }
  const on = figure.points.find(p => p.id === ref)?.on;
  if (!on) return null;
  if (solid.round && !on.centre) return roundPlace(on, solid);
  if (on.edge) { const [a, b] = on.edge.map(i => solid.corners[i]); return a && b ? between(a, b, on.t) : null; }
  if (on.face !== undefined) return solid.faces[on.face] ? middleOf(solid.faces[on.face].map(i => solid.corners[i])) : null;
  if (on.foot) { if (solid.top === undefined) return null; const [x, y] = solid.corners[solid.top]; return [x, y, 0]; }
  return solid.middle;
}
// The cross-section with a name for every corner: [{ref, p}]. A place that already
// has a letter keeps it.
export function sectionOf(figure, solid) {
  const plane = planeOf(figure, solid);
  if (!plane || solid.round) return [];
  const known = figure.points.map(p => ({ref: p.id, p: placeOf(p.id, figure, solid)})).filter(k => k.p);
  return crossSection(solid, plane).map(({p, corner, edge}) => ({p, ref: corner !== undefined ? `v${corner}` : known.find(k => length(sub(k.p, p)) < 1e-6 * solid.radius)?.ref ?? `s${edge.join('-')}`}));
}
const SPARE = 'KLMNPQRTUVWXYZ';
export function nameOf(ref, figure, solid) {
  if (ref[0] === 'v') return figure.names[ref.slice(1)] ?? solid.names[Number(ref.slice(1))];
  if (ref[0] !== 's') return figure.points.find(p => p.id === ref)?.name ?? '';
  if (figure.names[ref]) return figure.names[ref];
  // The new corners of a cut take the next free letters, in order.
  const fresh = sectionOf(figure, solid).map(q => q.ref).filter(r => r[0] === 's' && !figure.names[r]), free = spareNames(figure, solid, SPARE);
  return free[fresh.indexOf(ref)] ?? '?';
}
function spareNames(figure, solid, letters) {
  const used = new Set([...solid.names.map((_, i) => nameOf(`v${i}`, figure, solid)), ...figure.points.map(p => p.name), ...Object.values(figure.names)]);
  return [...letters, ...[...letters].map(l => `${l}₁`)].filter(l => !used.has(l));
}
// Points use K, L, M, N…; centres and feet of heights use O and H.
export function freeName(figure, solid, first = '') { return spareNames(figure, solid, first + (solid.round ? 'ABCDEFGH' : '') + SPARE)[0] ?? '?'; }
// Changing sizes keeps every point and line. A solid with other corners starts clean.
const sameCorners = (f, g) => { const [s, t] = [f, g].map(buildSolid); return s.top === t.top && s.corners.length === t.corners.length; };
export function change(figure, sizes) {
  const next = {...figure, ...sizes};
  return sameCorners(figure, next) ? next : {...next, names: {}, points: [], lines: [], cut: null};
}
// Takes away a point or the cut, and every line that needed it.
export function without(figure, gone) {
  const next = {...figure, points: figure.points.filter(p => p.id !== gone)};
  if (gone === 'cut' || figure.cut?.points.includes(gone)) { next.cut = null; next.names = Object.fromEntries(Object.entries(figure.names).filter(([k]) => k[0] !== 's')); }
  const lost = ref => ref === gone || (ref[0] === 's' && !next.cut);
  return {...next, lines: figure.lines.filter(l => !lost(l.a) && !lost(l.b))};
}

function pictureOfRound(figure) {
  const solid = buildSolid(figure), plane = planeOf(figure, solid), at = ref => placeOf(ref, figure, solid);
  // A slanted textbook drawing would bend circles, so round solids are seen from a little above.
  const look = lookFrom(figure.view.textbook ? {yaw: 0, pitch: 16} : figure.view);
  return roundPicture(solid, {plane, cut: figure.cut, look, flat: p => project(sub(p, solid.hub), look),
    lines: figure.lines.map(line => ({line, a: at(line.a), b: at(line.b)})).filter(l => l.a && l.b),
    points: [...solid.corners.map((_, i) => `v${i}`), ...figure.points.map(p => p.id)].map(ref => ({ref, p: at(ref), name: nameOf(ref, figure, solid)})).filter(q => q.p)});
}
// Everything to draw, in the solid's own units with "up" upwards, hidden lines first.
export function picture(figure) {
  if (isRound(figure.kind)) return pictureOfRound(figure);
  const solid = buildSolid(figure), look = lookFrom(figure.view), plane = planeOf(figure, solid), section = plane ? sectionOf(figure, solid) : [];
  const flat = p => project(sub(p, solid.hub), look), move = (s, by) => ({...s, corners: s.corners.map(p => add(p, by)), planes: s.planes.map(({n, c}) => ({n, c: c + dot(n, by)})), middle: add(s.middle, by)});
  const sides = plane ? [1, -1].map(side => ({side, piece: pieceOf(solid, plane, side)})).filter(b => b.piece) : [];
  // The solid is drawn whole until its pieces move apart or one of them is hidden.
  const split = sides.length === 2 && (figure.cut.apart > 0 || figure.cut.hide !== 0), gap = split && !figure.cut.hide ? figure.cut.apart * solid.radius * 0.6 : 0;
  const bodies = split ? sides.filter(b => b.side !== figure.cut.hide).map(({side, piece}) => ({side, by: mul(plane.n, side * gap), solid: move(piece, mul(plane.n, side * gap))})) : [{side: 0, by: [0, 0, 0], solid}];
  const regions = bodies.map(b => hiddenRegion(b.solid, look)), lines = [], points = [], faces = [];
  const put = (p, q, more) => {
    let parts = [{a: p, b: q, hidden: false}];
    for (const walls of regions) parts = parts.flatMap(x => x.hidden ? [x] : splitHidden(x.a, x.b, walls, solid.radius));
    // Pieces that are both hidden, or both not, become one again.
    const joined = parts.reduce((all, x) => { const last = all.at(-1); if (last?.hidden === x.hidden) last.b = x.b; else all.push({...x}); return all; }, []);
    joined.forEach(({a, b, hidden}) => lines.push({a: flat(a), b: flat(b), hidden, ...more}));
  };
  const height = p => plane ? dot(plane.n, p) - plane.c : 0, slack = 1e-7 * solid.radius;
  for (const {side, by, solid: s} of bodies) {
    s.edges.forEach(e => put(s.corners[e.a], s.corners[e.b], split && e.faces.includes(s.cutFace) ? {cut: true} : {edge: e}));
    s.faces.forEach((f, k) => faces.push({k, cut: split && k === s.cutFace, at: flat(middleOf(f.map(i => s.corners[i]))), seen: dot(s.planes[k].n, look.eye) > 1e-9, ring: f.map(i => flat(s.corners[i]))}));
    for (const line of figure.lines) {
      let p = placeOf(line.a, figure, solid), q = placeOf(line.b, figure, solid);
      if (!p || !q) continue;
      if (split) {
        // Each piece keeps its own part of a line.
        const u = side * height(p), v = side * height(q);
        if (u < -slack && v < -slack || (u <= slack && v <= slack && (u < -slack || v < -slack))) continue;
        if (u < -slack) p = between(p, q, u / (u - v)); else if (v < -slack) q = between(p, q, u / (u - v));
      }
      put(add(p, by), add(q, by), {line});
    }
    const refs = new Set([...solid.corners.map((_, i) => `v${i}`), ...figure.points.map(p => p.id), ...section.map(q => q.ref)]);
    for (const ref of refs) {
      const p = placeOf(ref, figure, solid);
      if (p && !(split && side * height(p) < -slack)) points.push({ref, at: flat(add(p, by)), from: flat(s.middle), depth: dot(p, look.eye), name: nameOf(ref, figure, solid)});
    }
  }
  if (section.length && !split) {
    const drawn = new Set(solid.edges.map(e => `v${e.a} v${e.b}`));
    section.forEach((q, i) => { const r = section[(i + 1) % section.length]; if (!drawn.has(`${q.ref} ${r.ref}`) && !drawn.has(`${r.ref} ${q.ref}`)) put(q.p, r.p, {cut: true}); });
    faces.push({cut: true, at: flat(middleOf(section.map(q => q.p))), seen: true, ring: section.map(q => flat(q.p))});
  }
  return {solid, look, split, plane, ring: section.map(q => flat(q.p)), lines: lines.sort((a, b) => b.hidden - a.hidden), points, faces, middle: flat(solid.middle), reach: Math.max(...bodies.flatMap(b => b.solid.corners.map(p => length(sub(p, solid.hub)))))};
}
// The view straight at the cut, which shows its true shape.
export const lookAtCut = ({n}) => ({yaw: Math.hypot(n[0], n[1]) < 1e-9 ? 0 : Math.atan2(n[0], -n[1]) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, n[2]))) / RAD});
export function measureCut(figure, solid) {
  if (solid.round) { const plane = planeOf(figure, solid); return plane && measureRoundCut(solid, plane); }
  const plane = planeOf(figure, solid), section = plane ? sectionOf(figure, solid).map(q => q.p) : [];
  if (section.length < 3) return null;
  const area = length(section.reduce((sum, p, i) => add(sum, cross(p, section[(i + 1) % section.length])), [0, 0, 0])) / 2;
  return {area, volumes: [1, -1].map(side => { const piece = pieceOf(solid, plane, side); return piece ? measure(piece).volume : 0; })};
}

/* ---------- a solid on a page, and checking saved ones ---------- */
// Object on the page: {id, type: 'solid', figure, x, y, scale, angle, size, color}. x and y are
// its middle, scale is page units per unit of the solid. Gives everything in page units.
export function onPage({figure, x, y, scale, angle}) {
  const pic = picture(figure), c = Math.cos(angle), s = Math.sin(angle), at = ([u, v]) => [x + scale * (u * c + v * s), y + scale * (u * s - v * c)];
  return {
    fills: pic.faces.filter(f => f.cut).map(f => ({ring: f.ring.map(at), alpha: f.seen ? 0.28 : 0.1, color: figure.cut.color})),
    lines: pic.lines.map(l => ({a: at(l.a), b: at(l.b), ...(l.pts && {pts: l.pts.map(at)}), dash: l.hidden, color: l.cut ? figure.cut.color : l.line?.color ?? null})),
    dots: pic.points.filter(q => q.ref[0] !== 'v' || q.dot).map(q => at(q.at)),
    letters: pic.points.map(q => { const p = at(q.at), m = at(q.from), v = [p[0] - m[0], p[1] - m[1]], long = Math.hypot(...v); return {text: q.name, at: p, out: long < 0.05 * scale * pic.solid.radius ? [Math.SQRT1_2, Math.SQRT1_2] : [v[0] / long, v[1] / long]}; })
  };
}
// Rebuilds a figure from a file or from storage, keeping only what makes sense. Null when it is no solid.
export function cleanFigure(f) {
  if (!f || !KINDS.includes(f.kind)) return null;
  const figure = newFigure(f.kind), text = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 4) : null, colour = v => /^#[0-9a-f]{6}$/i.test(v) ? v : 'ink';
  for (const [key, [low, high]] of Object.entries(LIMITS)) if (Number.isFinite(f[key])) figure[key] = Math.min(high, Math.max(low, key === 'n' ? Math.round(f[key]) : f[key]));
  const {yaw, pitch, textbook} = f.view ?? {};
  if (textbook === true) figure.view = {textbook: true}; else if (Number.isFinite(yaw) && Number.isFinite(pitch)) figure.view = {yaw: yaw % 360, pitch: Math.max(-90, Math.min(90, pitch))};
  const solid = buildSolid(figure), edges = new Set(solid.edges.map(e => `${e.a}-${e.b}`)), list = v => Array.isArray(v) ? v.slice(0, 200) : [];
  for (const [key, name] of Object.entries(f.names ?? {}).slice(0, 60)) if (text(name) && (/^\d+$/.test(key) ? key < solid.corners.length : key[0] === 's' && edges.has(key.slice(1)))) figure.names[key] = text(name);
  for (const p of list(f.points)) {
    const on = p?.on ?? {}, good = solid.round ? cleanRoundPoint(on, solid) : Array.isArray(on.edge) && edges.has(on.edge.join('-')) && on.t >= 0 && on.t <= 1 ? {edge: [...on.edge], t: on.t} : Number.isInteger(on.face) && solid.faces[on.face] ? {face: on.face} : on.foot === true && solid.top !== undefined ? {foot: true} : on.centre === true ? {centre: true} : null;
    if (good && /^p[\w-]{1,60}$/.test(p.id) && !figure.points.some(q => q.id === p.id)) figure.points.push({id: p.id, name: text(p.name) ?? '?', on: good});
  }
  const real = ref => typeof ref === 'string' && (/^v\d+$/.test(ref) ? !!solid.corners[ref.slice(1)] : figure.points.some(p => p.id === ref)), {cut} = f;
  if (cut && Array.isArray(cut.points) && cut.points.length === 3 && cut.points.every(real)) {
    const made = {...figure, cut: {points: [...cut.points], color: colour(cut.color), apart: cut.apart >= 0 && cut.apart <= 1 ? cut.apart : 0, hide: [1, -1].includes(cut.hide) ? cut.hide : 0}};
    if (planeOf(made, solid)) figure.cut = made.cut;
  }
  const known = ref => real(ref) || (figure.cut && typeof ref === 'string' && ref[0] === 's' && edges.has(ref.slice(1)));
  for (const l of list(f.lines)) if (known(l?.a) && known(l.b) && l.a !== l.b) figure.lines.push({id: String(l.id).slice(0, 60), a: l.a, b: l.b, color: colour(l.color)});
  return figure;
}
