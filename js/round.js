// Cylinder, cone and sphere. Nothing here is a many-sided stand-in: every curve is worked out
// from its formula, and what hides what is found by following the line of sight exactly.
//
// The base lies in the plane z = 0 and the axis goes up from its centre; a sphere has its centre at 0.
// Points on them: {side: [angle, t]} on the side of a cylinder or cone, t from 0 (base) to 1 (top),
// {ball: [around, up]} on a sphere, both in degrees, and {centre: true} for the middle of the axis.
import {sub, add, mul, dot, cross, length, unit, between, RAD} from './vectors.js';

export const ROUND = ['cylinder', 'cone', 'sphere'], isRound = kind => ROUND.includes(kind);
const TURN = 2 * Math.PI, STEPS = 180, clamp = v => Math.max(-1, Math.min(1, v));
export function roundSolid(kind, r, h) {
  const ball = kind === 'sphere', hub = ball ? [0, 0, 0] : [0, 0, h / 2];
  return {round: kind, r, h: ball ? 0 : h, hub, middle: hub, radius: ball ? r : Math.hypot(r, h / 2), faces: [], edges: [], planes: [],
    corners: ball ? [hub] : [[0, 0, 0], [0, 0, h]], names: {cylinder: ['O', 'O₁'], cone: ['O', 'S'], sphere: ['O']}[kind]};
}
const widthAt = ({round, r, h}, z) => round === 'cone' ? r * (1 - z / h) : r;
const circle = (r, z) => k => [r * Math.cos(k * TURN), r * Math.sin(k * TURN), z];
export function roundPlace({side, ball}, solid) {
  if (side && !solid.h || ball && solid.h || !side && !ball) return null;
  const [a, b] = side ?? ball;
  if (ball) return [solid.r * Math.cos(b * RAD) * Math.cos(a * RAD), solid.r * Math.cos(b * RAD) * Math.sin(a * RAD), solid.r * Math.sin(b * RAD)];
  const w = widthAt(solid, b * solid.h); return [w * Math.cos(a * RAD), w * Math.sin(a * RAD), b * solid.h];
}
export function cleanRoundPoint(on, solid) {
  if (on.centre === true) return solid.round === 'cylinder' ? {centre: true} : null;
  const pair = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
  if (solid.h) return pair(on.side) && on.side[1] >= 0 && on.side[1] <= 1 ? {side: [on.side[0] % 360, on.side[1]]} : null;
  return pair(on.ball) && Math.abs(on.ball[1]) <= 90 ? {ball: [on.ball[0] % 360, on.ball[1]]} : null;
}

/* ---------- the line of sight ---------- */
// The stretch [from, to] of the line p + t·e inside the solid, or null. walls: [{n, c}], inside is n·p ≥ c.
export function stretch({round, r, h, radius}, p, e, walls = []) {
  let from = -Infinity, to = Infinity;
  const half = (n, c) => { const k = dot(n, e), d = c - dot(n, p); if (Math.abs(k) < 1e-10) { if (d > 1e-9 * radius) to = -Infinity; } else if (k > 0) from = Math.max(from, d / k); else to = Math.min(to, d / k); };
  if (h) { half([0, 0, 1], 0); half([0, 0, -1], -h); }
  for (const {n, c} of walls) half(n, c);
  if (from > to) return null;
  // Inside is where a·t² + 2b·t + c ≤ 0.
  let a = e[0] ** 2 + e[1] ** 2, b = p[0] * e[0] + p[1] * e[1], c = p[0] ** 2 + p[1] ** 2 - r * r;
  if (round === 'sphere') { a += e[2] ** 2; b += p[2] * e[2]; c += p[2] ** 2; }
  if (round === 'cone') { const k = (r / h) ** 2, up = h - p[2]; a -= k * e[2] ** 2; b += k * up * e[2]; c = p[0] ** 2 + p[1] ** 2 - k * up * up; }
  const root = Math.sqrt(Math.max(0, b * b - a * c)), slack = 1e-9 * radius * radius;
  if (Math.abs(a) < 1e-10) {
    if (Math.abs(b) < 1e-10 * radius) return c <= slack ? [from, to] : null;
    const t = -c / 2 / b; if (b > 0) to = Math.min(to, t); else from = Math.max(from, t);
  } else if (a > 0) {
    if (b * b - a * c < -slack * a) return null;
    from = Math.max(from, (-b - root) / a); to = Math.min(to, (-b + root) / a);
  } else {
    // Steeper than the side of a cone: inside is before the first root or after the second,
    // and the walls leave only one of them.
    const [t1, t2] = [(-b + root) / a, (-b - root) / a], one = [from, Math.min(to, t1)], two = [Math.max(from, t2), to];
    [from, to] = one[1] - one[0] > two[1] - two[0] ? one : two;
  }
  return from <= to ? [from, to] : null;
}

/* ---------- the cross-section ---------- */
// Gives {at(k), corners} for a plane: at runs once around the edge of the cut as k goes from 0 to 1,
// corners are the values of k where the edge has a corner. Null when the plane cuts nothing off.
export function roundSection(solid, {n, c}) {
  const {r, h, radius} = solid, wide = Math.hypot(n[0], n[1]), u = wide > 1e-9 ? [-n[1] / wide, n[0] / wide, 0] : [1, 0, 0], v = cross(n, u);
  if (!h) { const s = r * r - c * c; return s > 1e-10 * r * r ? {at: k => add(mul(n, c), add(mul(u, Math.sqrt(s) * Math.cos(k * TURN)), mul(v, Math.sqrt(s) * Math.sin(k * TURN)))), corners: []} : null; }
  const found = [], sharp = [];
  // Where the plane meets the edges of the bases,
  for (const z of solid.round === 'cone' ? [0] : [0, h]) {
    const d = (c - n[2] * z) / (wide || 1e-300) / r;
    if (Math.abs(d) < 1 - 1e-12) for (const s of [-1, 1]) sharp.push(circle(r, z)((Math.atan2(n[1], n[0]) + s * Math.acos(d)) / TURN));
  }
  if (solid.round === 'cone' && Math.abs(n[2] * h - c) < 1e-9 * radius) sharp.push([0, 0, h]);
  // and the straight lines of the side.
  for (let i = 0; i < 48; i++) {
    const p = circle(r, 0)(i / 48), q = solid.round === 'cone' ? [0, 0, h] : [p[0], p[1], h], a = dot(n, p) - c, b = dot(n, q) - c;
    if (a * b < 0) found.push(between(p, q, a / (a - b)));
  }
  const all = [...sharp, ...found];
  if (all.length < 3) return null;
  const m = mul(all.reduce(add), 1 / all.length), at = k => { const e = add(mul(u, Math.cos(k * TURN)), mul(v, Math.sin(k * TURN))), s = stretch(solid, m, e); return add(m, mul(e, s ? Math.max(0, s[1]) : 0)); };
  // A plane that only touches the side leaves no area.
  if (![0, 1, 2, 3].every(i => { const s = stretch(solid, m, i % 2 ? v : u); return s && s[1] - s[0] > 1e-6 * radius; })) return null;
  const turnOf = p => { const w = sub(p, m), k = Math.atan2(dot(w, v), dot(w, u)) / TURN; return k < 0 ? k + 1 : k; };
  return {at, corners: sharp.filter(p => length(sub(p, m)) > 1e-6 * radius).map(turnOf).sort((x, y) => x - y)};
}

/* ---------- sizes ---------- */
export function measureRound({round, r, h}) {
  if (round === 'sphere') return {area: 4 * Math.PI * r * r, volume: 4 / 3 * Math.PI * r ** 3};
  if (round === 'cylinder') return {area: TURN * r * (r + h), volume: Math.PI * r * r * h};
  return {area: Math.PI * r * (r + Math.hypot(r, h)), volume: Math.PI * r * r * h / 3};
}
export function measureRoundCut(solid, {n, c}) {
  const {round, r, h} = solid, {volume} = measureRound(solid);
  if (!h) { const d = Math.max(-r, Math.min(r, c)), top = Math.PI * (r - d) ** 2 * (2 * r + d) / 3; return {area: Math.PI * (r * r - d * d), volumes: [top, volume - top]}; }
  const wide = Math.hypot(n[0], n[1]);
  if (wide < 1e-9) {
    const z = Math.max(0, Math.min(h, c / n[2])), w = widthAt(solid, z), top = round === 'cone' ? Math.PI * w * w * (h - z) / 3 : Math.PI * r * r * (h - z);
    return {area: Math.PI * w * w, volumes: [top, volume - top]};
  }
  // Slice by slice up the axis. The middle of the slice at height z is d(z) away from the plane.
  // The slices change their nature where the plane leaves the solid, so the sum is split there.
  const d = z => (c - n[2] * z) / wide, slope = -n[2] / wide, thin = round === 'cone' ? -r / h : 0, stops = [0, h];
  for (const s of [-1, 1]) { const k = slope - s * thin, z = (s * r - c / wide) / k; if (Math.abs(k) > 1e-12 && z > 0 && z < h) stops.push(z); }
  stops.sort((a, b) => a - b);
  let area = 0, top = 0;
  for (let i = 1; i < stops.length; i++) {
    const m = (stops[i] + stops[i - 1]) / 2, half = (stops[i] - stops[i - 1]) / 2, N = 800;
    for (let k = 0; k <= N; k++) {
      const a = -Math.PI / 2 + Math.PI * k / N, z = m + half * Math.sin(a), w = widthAt(solid, z), q = w > 0 ? clamp(d(z) / w) : Math.sign(d(z)), weight = (k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * Math.PI / N / 3 * half * Math.cos(a), chord = Math.sqrt(1 - q * q);
      area += weight * 2 * w * chord / wide; top += weight * w * w * (Math.acos(q) - q * chord);
    }
  }
  return {area, volumes: [top, volume - top]};
}

/* ---------- everything to draw ---------- */
// Runs along a curve p(k), k from 0 to 1, and gives the pieces that are kept, each drawn whole or dashed.
function pieces(at, stops, keep, hidden) {
  const state = k => { const p = at(k); return keep(p) ? hidden(p) ? 2 : 1 : 0; }, ks = [...new Set([...Array.from({length: STEPS + 1}, (_, i) => i / STEPS), ...stops])].sort((a, b) => a - b), out = [];
  let now = null, before = null;
  const finish = () => { if (now?.pts.length > 1) out.push(now); now = null; };
  // The middle of each short step decides, because its ends may lie on a border.
  ks.slice(1).forEach((k, i) => {
    const from = ks[i], s = state((from + k) / 2);
    if (s !== before) {
      let edge = from;
      if (before !== null) { let a = (ks[i - 1] + from) / 2, b = (from + k) / 2; for (let j = 0; j < 40; j++) { const m = (a + b) / 2; if (state(m) === before) a = m; else b = m; } edge = (a + b) / 2; if (stops.some(q => Math.abs(q - from) < 1e-9 && Math.abs(q - edge) < 2 / STEPS)) edge = from; }
      if (now && edge > from) now.pts.push(at(edge)); else if (now && edge < from) now.pts.splice(-1, 1, at(edge));
      finish(); before = s; if (s) { now = {hidden: s === 2, pts: [at(edge)]}; if (edge < from) now.pts.push(at(from)); }
    }
    now?.pts.push(at(k));
  });
  finish();
  // A closed curve that starts in the middle of a piece is joined up.
  if (out.length > 1 && out[0].hidden === out.at(-1).hidden && length(sub(out[0].pts[0], out.at(-1).pts.at(-1))) < 1e-9) out[0].pts = [...out.pop().pts, ...out[0].pts.slice(1)];
  return out;
}
export function hull(points) {
  const p = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const out = []; for (const q of list) { while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
  return [...half(p), ...half(p.toReversed())];
}
// The lines where the side of the solid turns away from the viewer.
function outlineOf({round, r, h}, eye) {
  if (!h) { const u = unit(Math.abs(eye[2]) < 0.9 ? cross(eye, [0, 0, 1]) : cross(eye, [1, 0, 0])), v = cross(eye, u); return [k => add(mul(u, r * Math.cos(k * TURN)), mul(v, r * Math.sin(k * TURN)))]; }
  const flat = Math.hypot(eye[0], eye[1]), s = flat < 1e-9 ? 2 : round === 'cone' ? -r * eye[2] / h / flat : 0;
  if (Math.abs(s) >= 1) return [];
  return [-1, 1].map(w => { const p = circle(r, 0)((Math.atan2(eye[1], eye[0]) + w * Math.acos(s)) / TURN), q = round === 'cone' ? [0, 0, h] : [p[0], p[1], h]; return k => between(p, q, k); });
}
export function roundPicture(solid, {plane, cut, look, flat, lines: joins, points: named}) {
  const {r, h, radius} = solid, {eye} = look, section = plane && roundSection(solid, plane), slack = 1e-9 * radius;
  const split = !!section && (cut.apart > 0 || cut.hide !== 0), gap = split && !cut.hide ? cut.apart * radius * 0.6 : 0;
  const bodies = (split ? [1, -1].filter(s => s !== cut.hide) : [0]).map(side => ({side, by: side ? mul(plane.n, side * gap) : [0, 0, 0], walls: side ? [{n: mul(plane.n, side), c: side * plane.c}] : []}));
  const hidden = p => bodies.some(b => { const s = stretch(solid, sub(p, b.by), eye, b.walls); return s && s[1] > 1e-6 * radius && s[1] - Math.max(0, s[0]) > 1e-6 * radius; });
  const lines = [], points = [], faces = [], around = Array.from({length: STEPS + 1}, (_, i) => i / STEPS), ringOf = (by = [0, 0, 0]) => [...new Set([...around, ...section.corners])].sort((a, b) => a - b).map(k => flat(add(section.at(k), by)));
  let far = 0;
  const curves = [...(h ? [circle(r, 0), ...(solid.round === 'cone' ? [] : [circle(r, h)])] : [circle(r, 0)]).map(at => ({at})), ...outlineOf(solid, eye).map(at => ({at, outline: true}))];
  for (const {side, by, walls} of bodies) {
    const inside = p => walls.every(w => dot(w.n, p) - w.c >= -slack), shell = [];
    const put = (at, more, stops = [], keep = inside) => { for (const {hidden: dashed, pts} of pieces(at, stops, keep, p => hidden(add(p, by)))) { const moved = pts.map(p => add(p, by)); if (!more.line) shell.push(...moved); lines.push({pts: moved.map(flat), hidden: dashed, ...more}); } };
    for (const {at, outline} of curves) put(at, outline ? {outline} : {});
    if (side) put(section.at, {cut: true}, section.corners, () => true);
    for (const {line, a, b} of joins) put(k => between(a, b, k), {line});
    for (const {ref, p, name} of named) if (inside(p)) points.push({ref, name, at: flat(add(p, by)), from: flat(add(solid.hub, by)), depth: dot(p, eye), dot: ref[0] === 'v' && !(solid.round === 'cone' && ref === 'v1')});
    faces.push({round: true, seen: true, ring: hull(shell.map(flat))});
    far = Math.max(far, ...shell.map(p => length(sub(p, solid.hub))), h ? 0 : radius + gap);
    if (side) faces.push({cut: true, seen: -side * dot(plane.n, eye) > 1e-9, ring: ringOf(by)});
  }
  if (section && !split) {
    for (const {hidden: dashed, pts} of pieces(section.at, section.corners, () => true, hidden)) lines.push({pts: pts.map(flat), hidden: dashed, cut: true});
    faces.push({cut: true, seen: true, ring: ringOf()});
  }
  // A straight piece needs only its two ends.
  const simple = lines.map(l => { const [a, b] = [l.pts[0], l.pts.at(-1)], d = [b[0] - a[0], b[1] - a[1]], long = Math.hypot(...d), straight = l.line || (long > 0 && l.pts.every(p => Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) < 1e-9 * radius * long)); const {pts, ...rest} = l; return straight ? {...rest, a, b} : {...rest, a, b, pts}; });
  return {solid, look, split, plane, ring: section && !split ? ringOf() : [], lines: simple.sort((a, b) => b.hidden - a.hidden), points, faces, middle: flat(solid.middle), reach: far || radius};
}

/* ---------- tapping ---------- */
// The point of the surface at a place on the picture. near: how close counts as touching a curve.
// Gives {side} or {ball}, tidied: on a rim, opposite an old point, or at a simple height.
export function surfaceAt(solid, look, [x, y], near, old = []) {
  const {r, h, hub} = solid, {right, up, eye} = look, start = add(hub, add(mul(right, x), mul(up, y))), flat = p => { const q = sub(p, hub); return [dot(q, right), dot(q, up)]; };
  let best = null;
  // Rims, or the equator of a sphere, also at the back.
  for (const [z, t] of h ? (solid.round === 'cone' ? [[0, 0]] : [[0, 0], [h, 1]]) : [[0, 0]]) for (let i = 0; i < 720; i++) {
    const p = circle(r, z)(i / 720), [a, b] = flat(p), d = Math.hypot(a - x, b - y), back = dot([p[0], p[1], 0], eye) < 0;
    if (d < near && (!best || d + back * near * 0.3 < best.d)) best = {d: d + back * near * 0.3, angle: i / 2, t};
  }
  const hit = stretch(solid, start, eye), p = hit && add(start, mul(eye, hit[1]));
  if (!best && !p) return null;
  const tidyAngle = a => { const close = (b, w) => Math.abs(((a - b) % 360 + 540) % 360 - 180) < w; const twin = old.flatMap(o => [o, o + 180, o + 90, o - 90]).find(o => close(o, 5)); if (twin !== undefined) return ((twin % 360) + 360) % 360; const whole = Math.round(a / 15) * 15; return close(whole, 2.5) ? whole % 360 : Math.round(a * 10) / 10; };
  if (best) return h ? {side: [tidyAngle(best.angle), best.t]} : {ball: [tidyAngle(best.angle), 0]};
  const angle = tidyAngle((Math.atan2(p[1], p[0]) / RAD + 360) % 360);
  if (!h) { const lat = Math.asin(clamp(p[2] / r)) / RAD, whole = Math.round(lat / 15) * 15; return {ball: [angle, Math.abs(lat - whole) < 2.5 ? whole : Math.round(lat * 10) / 10]}; }
  // On a base, away from its rim, there is nothing to hold on to.
  const t = p[2] / h;
  if (t < 1e-6 || (t > 1 - 1e-6 && solid.round === 'cylinder')) return null;
  return {side: [angle, [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4].find(s => Math.abs(s - t) < 0.025) ?? Math.round(t * 1000) / 1000]};
}
