// The geometry of solids. Pure calculation: nothing here touches the screen.
//
// A solid is a list of corners and a list of faces. Each face lists its corners
// counterclockwise as seen from outside, so its normal always points outwards.
// All solids here are convex, and that makes hidden lines exact and simple.
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(...a), unit = a => mul(a, 1 / (length(a) || 1)), between = (a, b, t) => add(a, mul(sub(b, a), t));
export const middleOf = pts => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
const RAD = Math.PI / 180;

/* ---------- building solids ---------- */
export const KINDS = ['cube', 'box', 'prism', 'pyramid', 'tetrahedron'];
// Which sizes each solid has. n: sides of the base, a and b: base edges, h: height,
// x and y: how far the top of a pyramid is moved from above the centre.
export const SIZES = {cube: ['a'], box: ['a', 'b', 'h'], prism: ['n', 'a', 'h'], pyramid: ['n', 'a', 'h', 'x', 'y'], tetrahedron: ['a']};
export const LIMITS = {n: [3, 8], a: [0.1, 1000], b: [0.1, 1000], h: [0.1, 1000], x: [-1000, 1000], y: [-1000, 1000]};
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
export function buildSolid({kind, n = 4, a, b, h, x = 0, y = 0}) {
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
export function measure({corners, faces, planes}) {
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

/* ---------- the solid that the user builds: plain data that can be saved ---------- */
// points: [{id, name, on}] where on is {edge: [a, b], t}, {face: k}, {centre: true} or {foot: true}
// lines: [{id, a, b, color}] where a and b are 'v0', 'v1', … for corners, or a point's id
export const newFigure = kind => ({kind, n: kind === 'prism' ? 3 : 4, a: 4, b: 3, h: 5, x: 0, y: 0, names: {}, points: [], lines: [], view: {yaw: 25, pitch: 18}});
export function placeOf(ref, figure, solid) {
  if (ref[0] === 'v') return solid.corners[Number(ref.slice(1))] ?? null;
  const on = figure.points.find(p => p.id === ref)?.on;
  if (!on) return null;
  if (on.edge) { const [a, b] = on.edge.map(i => solid.corners[i]); return a && b ? between(a, b, on.t) : null; }
  if (on.face !== undefined) return solid.faces[on.face] ? middleOf(solid.faces[on.face].map(i => solid.corners[i])) : null;
  if (on.foot) { if (solid.top === undefined) return null; const [x, y] = solid.corners[solid.top]; return [x, y, 0]; }
  return solid.middle;
}
export const nameOf = (ref, figure, solid) => ref[0] === 'v' ? figure.names[ref.slice(1)] ?? solid.names[Number(ref.slice(1))] : figure.points.find(p => p.id === ref)?.name ?? '';
// Points use K, L, M, N…; centres and feet of heights use O and H.
export function freeName(figure, solid, first = '') {
  const used = new Set([...solid.names.map((_, i) => nameOf(`v${i}`, figure, solid)), ...figure.points.map(p => p.name)]), letters = [...first, ...'KLMNPQRTUVWXYZ'];
  return letters.find(l => !used.has(l)) ?? letters.map(l => `${l}₁`).find(l => !used.has(l)) ?? '?';
}
// Changing sizes keeps every point and line. A solid with other corners starts clean.
const sameCorners = (f, g) => { const [s, t] = [f, g].map(buildSolid); return s.top === t.top && s.corners.length === t.corners.length; };
export function change(figure, sizes) {
  const next = {...figure, ...sizes};
  return sameCorners(figure, next) ? next : {...next, names: {}, points: [], lines: []};
}
// Everything to draw, in the solid's own units with "up" upwards, hidden lines first.
export function picture(figure) {
  const solid = buildSolid(figure), look = lookFrom(figure.view), walls = hiddenRegion(solid, look), flat = p => project(sub(p, solid.hub), look), lines = [];
  const put = (p, q, more) => splitHidden(p, q, walls, solid.radius).forEach(({a, b, hidden}) => lines.push({a: flat(a), b: flat(b), hidden, ...more}));
  solid.edges.forEach(e => put(solid.corners[e.a], solid.corners[e.b], {edge: e}));
  figure.lines.forEach(line => put(placeOf(line.a, figure, solid), placeOf(line.b, figure, solid), {line}));
  const refs = [...solid.corners.map((_, i) => `v${i}`), ...figure.points.map(p => p.id)];
  const points = refs.map(ref => { const p = placeOf(ref, figure, solid); return {ref, at: flat(p), depth: dot(p, look.eye), name: nameOf(ref, figure, solid)}; });
  const faces = solid.faces.map((f, k) => ({k, at: flat(middleOf(f.map(i => solid.corners[i]))), seen: dot(solid.planes[k].n, look.eye) > 1e-9, ring: f.map(i => flat(solid.corners[i]))}));
  return {solid, look, lines: lines.sort((a, b) => b.hidden - a.hidden), points, faces, middle: flat(solid.middle)};
}
