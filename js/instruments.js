// The ruler, the protractor and the compass: where they are, what the pen does to them,
// and how they look. They lie above the page and are never part of it.
import {dist, spotsOf, sidesOf, nearestOnSide, crossings} from './recognise.js';

const DEG = Math.PI / 180, PAD = 14, STRIP = 40, GRIP = 15;
export const RULER_H = 66;
export const newKit = () => ({
  ruler: {on: false, x: 0, y: 0, angle: 0, unit: 40, count: 16},
  protractor: {on: false, x: 0, y: 0, angle: 0, arm: 45, r: 250},
  compass: {on: false, x: 0, y: 0, angle: 0, r: 120, unit: 40}
});
const turned = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export const toLocal = (o, p) => turned([p[0] - o.x, p[1] - o.y], -o.angle);
export const toWorld = (o, p) => { const q = turned(p, o.angle); return [q[0] + o.x, q[1] + o.y]; };
export const armEnd = (o, r = o.r) => toWorld(o, [r * Math.cos(o.arm * DEG), -r * Math.sin(o.arm * DEG)]);
export const pencil = (o, extra = 0) => [o.x + (o.r + extra) * Math.cos(o.angle), o.y + (o.r + extra) * Math.sin(o.angle)];
const long = o => o.unit * o.count, near = v => (v % 360 + 540) % 360 - 180, turnGrip = o => o.count ? toWorld(o, [long(o) + PAD + GRIP, RULER_H / 2]) : toWorld(o, [o.r - 26, STRIP / 2 + 2]);
// The top of the compass, where its two legs meet.
export function hinge(o) { const leg = Math.max(130, o.r * 0.62), h = Math.sqrt(leg ** 2 - (o.r / 2) ** 2), m = [o.r / 2, -h]; return toWorld(o, m); }
const DRAWS = ['pen', 'shape', 'line', 'marker'];

// What the pen takes hold of at a point: {name, part} or null.
export function holdAt(kit, p, z, tool) {
  const {ruler, protractor, compass} = kit, r = Math.max(GRIP, 14 / z), hit = q => dist(p, q) < r;
  if (compass.on) {
    if (hit(pencil(compass, 34 / z))) return {name: 'compass', part: 'size'};
    if (hit(pencil(compass))) return {name: 'compass', part: 'draw'};
    const c = [compass.x, compass.y], h = hinge(compass);
    if (hit(c) || dist(p, h) < r * 1.4) return {name: 'compass', part: 'move'};
    if ([c, pencil(compass)].some(q => dist(nearestOnSide(p, q, h), p) < 9 / z)) return {name: 'compass', part: 'move'};
  }
  if (protractor.on) {
    if (hit(armEnd(protractor, protractor.r + 22))) return {name: 'protractor', part: 'arm'};
    if (hit(turnGrip(protractor))) return {name: 'protractor', part: 'turn'};
    const [u, v] = toLocal(protractor, p), d = Math.hypot(u, v), {r: big} = protractor;
    // The middle is a window: the pen writes through it.
    if (d > 20 && ((v <= 0 && d < big && d > big * 0.66) || (v > 0 && v < STRIP && Math.abs(u) < big))) return {name: 'protractor', part: 'move'};
  }
  if (ruler.on) {
    if (hit(turnGrip(ruler))) return {name: 'ruler', part: 'turn'};
    const [u, v] = toLocal(ruler, p), within = u > -PAD && u < long(ruler) + PAD, side = Math.abs(v) < Math.abs(v - RULER_H) ? 0 : RULER_H, out = side ? v - side : -v;
    if (DRAWS.includes(tool) && within && out < 14 / z && out > -8 / z) return {name: 'ruler', part: 'edge', side};
    if (within && v > 0 && v < RULER_H || (u >= long(ruler) && u < long(ruler) + PAD + 2 * GRIP && v > 0 && v < RULER_H)) return {name: 'ruler', part: 'move'};
  }
  return null;
}
const closest = (spots, p, reach) => spots.map(q => [dist(p, q), q]).filter(([d]) => d < reach).sort((a, b) => a[0] - b[0])[0]?.[1];
const spotNear = (shapes, p, reach) => closest(shapes.flatMap(s => spotsOf(s, p)), p, reach) ?? closest(crossings(shapes, p, reach), p, reach);
// Directions, in degrees, of the lines that pass through a point.
const waysFrom = (c, shapes) => shapes.flatMap(sidesOf).filter(([a, b]) => dist(nearestOnSide(c, a, b), c) < 1).flatMap(side => side.filter(q => dist(q, c) > 5).map(q => Math.atan2(q[1] - c[1], q[0] - c[0]) / DEG));
const settle = (angle, ways, close) => ways.map(w => near(w - angle)).filter(d => Math.abs(d) < close).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
export function snapTurn(angle, ways, close = 2.5) {
  const deg = angle / DEG, off = settle(deg, ways, close), whole = Math.round(deg / 15) * 15;
  return (off !== undefined ? deg + off : Math.abs(deg - whole) < 1.5 ? whole : deg) * DEG;
}
// Moves an instrument. hold is what holdAt gave, plus start (where the pen went down) and was (the
// instrument then). Gives the instrument as it is now; hold.from, hold.to and hold.sweep tell what to draw.
export function dragTo(o, hold, p, shapes, z) {
  const {part, was, start} = hold, reach = 14 / z, c = [o.x, o.y];
  if (part === 'move') {
    const free = [was.x + p[0] - start[0], was.y + p[1] - start[1]], [x, y] = spotNear(shapes, free, reach) ?? free;
    return {...o, x, y};
  }
  if (part === 'turn') {
    const by = Math.atan2(p[1] - o.y, p[0] - o.x) - Math.atan2(start[1] - o.y, start[0] - o.x);
    // A ruler also turns towards corners that its edge can reach.
    const far = hold.name === 'ruler' ? shapes.filter(s => s.kind !== 'nodes').flatMap(s => spotsOf(s, p)).filter(q => dist(q, c) > 30 && dist(q, c) < long(o)).map(q => Math.atan2(q[1] - o.y, q[0] - o.x) / DEG) : [];
    return {...o, angle: snapTurn(was.angle + by, [...waysFrom(c, shapes), ...far], hold.name === 'ruler' ? 1.3 : 2.5)};
  }
  if (part === 'arm') return {...o, arm: armTo(o, p, shapes)};
  if (part === 'edge') {
    const place = q => { const spot = shapes.flatMap(s => spotsOf(s, q)).filter(s => Math.abs(toLocal(o, s)[1] - hold.side) < 0.6 && dist(s, q) < reach * 1.5).sort((a, b) => dist(a, q) - dist(b, q))[0]; if (spot) return toLocal(o, spot)[0]; const step = o.unit / 10; return Math.max(-PAD, Math.min(long(o) + PAD, Math.round(toLocal(o, q)[0] / step) * step)); };
    hold.from = toWorld(o, [place(start), hold.side]); hold.to = toWorld(o, [place(p), hold.side]);
    return o;
  }
  if (part === 'size') {
    const free = Math.max(6, dist(p, c) - 34 / z), angle = Math.atan2(p[1] - o.y, p[0] - o.x), tip = pencil({...o, r: free, angle}), spot = spotNear(shapes, tip, reach), step = o.unit / 10;
    if (spot && dist(spot, c) > 6) return {...o, r: dist(spot, c), angle: Math.atan2(spot[1] - o.y, spot[0] - o.x)};
    return {...o, r: Math.max(step, Math.round(free / step) * step), angle};
  }
  // The pencil draws an arc; more than a whole turn is a circle.
  const angle = Math.atan2(p[1] - o.y, p[0] - o.x);
  hold.sweep = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, (hold.sweep ?? 0) + near((angle - o.angle) / DEG) * DEG));
  return {...o, angle};
}
export function armTo(o, p, shapes) {
  const [u, v] = toLocal(o, p), free = Math.atan2(-v, u) / DEG, inside = v > 0 ? (u > 0 ? 0 : 180) : free;
  const off = settle(inside, waysFrom([o.x, o.y], shapes).map(w => o.angle / DEG - w), 1.2);
  const exact = off === undefined ? Math.round(inside) : inside + off, whole = Math.round(exact);
  return Math.max(0, Math.min(180, Math.abs(exact - whole) < 1e-6 ? whole : exact));
}
export const arcFrom = (o, start, sweep) => Math.abs(sweep) > 2 * Math.PI - 0.02 ? {kind: 'ellipse', name: 'circle', c: [o.x, o.y], rx: o.r, ry: o.r, angle: 0} : {kind: 'arc', name: 'arc', c: [o.x, o.y], r: o.r, from: start, sweep};
// Two exact lines along the protractor, and the arc between them.
export function angleParts(o) {
  const c = [o.x, o.y], r = Math.min(70, o.r * 0.3), arm = a => armEnd({...o, arm: a}, o.r * 1.08), at = a => armEnd({...o, arm: a}, r);
  const lines = [0, o.arm].map(a => ({kind: 'line', name: 'line', pts: [c, arm(a)]}));
  if (o.arm < 1 || o.arm > 179) return {lines, mark: null};
  return {lines, mark: o.arm === 90 ? {name: 'right', at: armEnd({...o, arm: 45}, 12), parts: [[armEnd({...o, arm: 0}, 26), armEnd({...o, arm: 45}, 26 * Math.SQRT2), armEnd({...o, arm: 90}, 26)]]}
    : {name: 'angle', at: armEnd({...o, arm: o.arm / 2}, 12), parts: [Array.from({length: 25}, (_, i) => at(o.arm * i / 24))]}};
}

/* ---------- how they look ---------- */
const neat = v => String(Math.round(v * 10) / 10).replace('-', '−');
function pill(ctx, text, [x, y], z, dark) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1 / z, 1 / z); ctx.font = '700 17px system-ui,sans-serif';
  const w = ctx.measureText(text).width + 18; ctx.fillStyle = dark ? '#ffffff' : '#111827'; ctx.beginPath(); ctx.roundRect(-w / 2, -15, w, 30, 15); ctx.fill();
  ctx.fillStyle = dark ? '#111827' : '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 1); ctx.restore();
}
export function drawKit(ctx, kit, z, dark, accent, hold, FONT) {
  const ink = dark ? '#ffffff' : '#111827', body = dark ? 'rgba(255,255,255,.14)' : 'rgba(255,221,120,.38)', px = 1 / z;
  const grip = ([x, y], square) => { const r = 10 * px; ctx.beginPath(); if (square) ctx.rect(x - r, y - r, 2 * r, 2 * r); else ctx.arc(x, y, r, 0, 7); ctx.fillStyle = accent; ctx.fill(); ctx.lineWidth = 2 * px; ctx.strokeStyle = '#fff'; ctx.stroke(); };
  const placed = o => { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle); ctx.fillStyle = body; ctx.strokeStyle = ink; ctx.lineWidth = 1.3 * px; };
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  const {ruler, protractor, compass} = kit;
  if (ruler.on) {
    const {unit, count} = ruler, l = long(ruler), fine = unit * z >= 34 ? 10 : unit * z >= 16 ? 2 : 1;
    placed(ruler); ctx.beginPath(); ctx.rect(-PAD, 0, l + 2 * PAD + 2 * GRIP, RULER_H); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (let i = 0; i <= count * fine; i++) { const x = i * unit / fine, h = i % fine === 0 ? 20 : i * 2 % fine === 0 ? 14 : 8; ctx.moveTo(x, 0); ctx.lineTo(x, h); } ctx.stroke();
    ctx.fillStyle = ink; ctx.font = `15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const each = unit < 30 ? 2 : 1; for (let i = 0; i <= count; i += each) ctx.fillText(i, i * unit, 23);
    ctx.restore(); grip(turnGrip(ruler));
    if (hold?.name === 'ruler' && hold.part === 'edge' && hold.to) pill(ctx, neat(dist(hold.from, hold.to) / unit), toWorld(ruler, [toLocal(ruler, hold.to)[0], RULER_H / 2]), z, dark);
    if (hold?.name === 'ruler' && hold.part === 'turn') pill(ctx, `${neat(Math.abs(near(-ruler.angle / DEG)))}°`, toWorld(ruler, [l / 2, RULER_H / 2]), z, dark);
  }
  if (protractor.on) {
    const {r, arm} = protractor;
    placed(protractor); ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 0); ctx.lineTo(r, STRIP); ctx.lineTo(-r, STRIP); ctx.closePath(); ctx.moveTo(r * 0.66, 0); ctx.arc(0, 0, r * 0.66, 0, Math.PI, true); ctx.closePath(); ctx.fill('evenodd'); ctx.stroke();
    ctx.beginPath(); for (let d = 0; d <= 180; d++) { const s = Math.sin(d * DEG), c = Math.cos(d * DEG), h = d % 10 === 0 ? 18 : d % 5 === 0 ? 13 : 7; if (r * z * DEG < 2.6 && d % 5) continue; ctx.moveTo(r * c, -r * s); ctx.lineTo((r - h) * c, -(r - h) * s); }
    ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = 0; d <= 180; d += 10) for (const [n, at, f] of [[d, r - 28, 14], [180 - d, r - 50, 11.5]]) { ctx.save(); ctx.rotate(-d * DEG); ctx.translate(at, 0); ctx.rotate(Math.PI / 2); ctx.font = `${f}px ${FONT}`; ctx.globalAlpha = f > 12 ? 1 : 0.7; ctx.textAlign = d === 0 ? 'right' : d === 180 ? 'left' : 'center'; ctx.fillText(n, d === 0 ? 6 : d === 180 ? -6 : 0, 0); ctx.restore(); }
    ctx.strokeStyle = accent; ctx.lineWidth = 2 * px; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(0, 0); ctx.lineTo((r + 22) * Math.cos(arm * DEG), -(r + 22) * Math.sin(arm * DEG)); ctx.stroke();
    ctx.restore(); grip(armEnd(protractor, r + 22)); grip(turnGrip(protractor));
    pill(ctx, `${neat(arm)}°`, toWorld(protractor, [0, STRIP / 2 + 4]), z, dark);
  }
  if (compass.on) {
    const c = [compass.x, compass.y], tip = pencil(compass), h = hinge(compass), size = pencil(compass, 34 * px);
    ctx.setLineDash([5 * px, 5 * px]); ctx.strokeStyle = accent; ctx.lineWidth = 1.4 * px; ctx.beginPath(); ctx.moveTo(...c); ctx.lineTo(...size); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 0.75; ctx.strokeStyle = dark ? '#cbd5e1' : '#64748b'; ctx.lineWidth = 7 * px; ctx.beginPath(); ctx.moveTo(...c); ctx.lineTo(...h); ctx.lineTo(...tip); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(...h, 11 * px, 0, 7); ctx.fillStyle = dark ? '#cbd5e1' : '#64748b'; ctx.fill();
    ctx.beginPath(); ctx.arc(...c, 4 * px, 0, 7); ctx.fillStyle = ink; ctx.fill(); ctx.beginPath(); ctx.arc(...c, 10 * px, 0, 7); ctx.lineWidth = 1.5 * px; ctx.strokeStyle = ink; ctx.stroke();
    grip(tip); grip(size, true);
    pill(ctx, `r ${neat(compass.r / compass.unit)}`, [(c[0] + tip[0]) / 2, (c[1] + tip[1]) / 2], z, dark);
  }
  ctx.restore();
}
