// Solids of revolution: the region under y = f(x) from a to b turned about the x or the y axis.
// {id, type: 'space', x, y, scale, yaw, pitch, text, from, to, axis, size, color, ask}
// x and y are the middle of the picture on the page, scale is the length of one unit.
import {readFormula} from '../formula.js';

const ROUND = 48, ALONG = 40, RAD = Math.PI / 180;
const known = new Map();
// The surface as small flat pieces, together with rings, the curve itself and the coordinate axes.
function build({text, from, to, axis}) {
  const key = JSON.stringify([text, from, to, axis]);
  if (known.has(key)) return known.get(key);
  let {f} = readFormula(text); if (!f) throw new Error('line');
  const at = Array.from({length: ALONG + 1}, (_, i) => from + (to - from) * i / ALONG), e = (to - from) * 1e-6;
  // An end where f has no value, such as 1/√x at 0, is read a little inside.
  const value = x => { const v = f(x); return Number.isNaN(v) ? f(Math.min(to - e, Math.max(from + e, x))) || 0 : v; }, high = Math.max(...at.slice(1, -1).map(x => Math.abs(value(x))), 1e-9), ys = at.map(x => Math.max(-3 * high, Math.min(3 * high, value(x))));
  // Each strip goes from one circle to the next: [place along the axis, radius].
  const strips = [], curve = at.map((x, i) => axis === 'x' ? [x, ys[i]] : [x, ys[i]]);
  if (axis === 'x') { strips.push([[from, 0], [from, Math.abs(ys[0])]]); for (let i = 0; i < ALONG; i++) strips.push([[at[i], Math.abs(ys[i])], [at[i + 1], Math.abs(ys[i + 1])]]); strips.push([[to, Math.abs(ys.at(-1))], [to, 0]]); }
  else {
    for (let i = 0; i < ALONG; i++) { strips.push([[ys[i], at[i]], [ys[i + 1], at[i + 1]]]); strips.push([[0, at[i + 1]], [0, at[i]]]); }
    for (const [r, y] of [[from, ys[0]], [to, ys.at(-1)]]) if (r > 0) for (let i = 0; i < 12; i++) strips.push(r === from ? [[y * i / 12, r], [y * (i + 1) / 12, r]] : [[y * (i + 1) / 12, r], [y * i / 12, r]]);
  }
  const place = ([u, r], a) => axis === 'x' ? [u, r * Math.cos(a), r * Math.sin(a)] : [r * Math.cos(a), u, r * Math.sin(a)], quads = [];
  for (const [p, q] of strips) if (p[1] || q[1]) for (let j = 0; j < ROUND; j++) { const a = 2 * Math.PI * j / ROUND, b = 2 * Math.PI * (j + 1) / ROUND; quads.push([place(p, a), place(q, a), place(q, b), place(p, b)]); }
  const wide = Math.max(...quads.flat().map(p => Math.abs(axis === 'x' ? p[1] : p[0])), 0), tall = Math.max(...ys.map(Math.abs)), over = axis === 'x' ? (to - from) * 0.18 + wide * 0.1 : wide * 0.35;
  const xEnds = axis === 'x' ? [Math.min(0, from) - over * 0.6, Math.max(0, to) + over] : [-wide - over * 0.6, wide + over], yEnds = axis === 'x' ? [-wide * 1.15, wide * 1.35] : [-tall * 0.15, tall * 1.3];
  const middle = [(xEnds[0] + xEnds[1]) / 2, axis === 'x' ? 0 : tall / 2, 0], reach = Math.hypot((xEnds[1] - xEnds[0]) / 2, Math.max(wide, tall / 2));
  const rings = (axis === 'x' ? [[from, Math.abs(ys[0])], [to, Math.abs(ys.at(-1))]] : [[ys.at(-1), to], [0, to], [ys[0], from]]).filter(r => r[1] > 0).map(r => Array.from({length: 73}, (_, i) => place(r, i / 36 * Math.PI)));
  const made = {quads, rings, curve: curve.map(([x, y]) => [x, y, 0]), axes: [[[xEnds[0], 0, 0], [xEnds[1], 0, 0], 'x'], [[0, yEnds[0], 0], [0, yEnds[1], 0], 'y']], middle, reach};
  if (known.size > 20) known.clear();
  known.set(key, made); return made;
}
const turner = ({yaw, pitch}, [mx, my, mz]) => {
  const [c, s, k, n] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.cos(pitch * RAD), Math.sin(pitch * RAD)];
  // Gives [right, up, towards the viewer].
  return ([x, y, z]) => { x -= mx; y -= my; z -= mz; const u = c * x + s * z, w = -s * x + c * z; return [u, k * y - n * w, n * y + k * w]; };
};
const mix = (hex, light) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), to = light > 0 ? 255 : 0, k = Math.abs(light); return `rgb(${c.map(v => Math.round(v + (to - v) * k)).join()})`; };
export const reachOf = o => { try { return build(o).reach; } catch { return 1; } };
export function drawRevolved(ctx, o, body, ink, FONT) {
  let made; try { made = build(o); } catch { return; }
  const turn = turner(o, made.middle), k = o.scale, at = p => [o.x + p[0] * k, o.y - p[1] * k], pieces = [];
  for (const q of made.quads) {
    const p = q.map(turn), [a, b, c, d] = p, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...n) || 1, side = Math.sign(n[2]) || 1;
    pieces.push({p, depth: (a[2] + b[2] + c[2] + d[2]) / 4, light: side * (n[0] * -0.35 + n[1] * 0.5 + n[2] * 0.79) / long});
  }
  const line = (pts, width, lift = 0) => { const p = pts.map(turn); for (let i = 1; i < p.length; i++) pieces.push({p: [p[i - 1], p[i]], depth: (p[i - 1][2] + p[i][2]) / 2 + lift, width}); };
  const slight = made.reach * 0.02;
  for (const [from, to] of made.axes) line(Array.from({length: 61}, (_, i) => from.map((v, j) => v + (to[j] - v) * i / 60)), o.size * 0.8);
  for (const r of made.rings) line(r, o.size * 0.55, slight);
  line(made.curve, o.size * 1.3, slight * 1.5);
  pieces.sort((a, b) => a.depth - b.depth);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const {p, light, width} of pieces) {
    ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(...at(q)) : ctx.moveTo(...at(q)));
    if (width) { ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.stroke(); continue; }
    ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = mix(body, 0.3 + (light - 0.45) * 0.75); ctx.lineWidth = 0.8; ctx.fill(); ctx.stroke();
  }
  // The axes shine through the body as thin dashed lines.
  ctx.strokeStyle = ctx.fillStyle = ink;
  const font = Math.max(12, Math.min(30, made.reach * k * 0.11));
  for (const [from, to, name] of made.axes) {
    const a = at(turn(from)), b = at(turn(to)), long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    ctx.globalAlpha = 0.4; ctx.setLineDash([5, 6]); ctx.lineWidth = o.size * 0.6; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (long < font) continue;
    const d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], head = 6 + o.size * 2; ctx.beginPath(); ctx.moveTo(...b); for (const s of [-1, 1]) ctx.lineTo(b[0] - d[0] * head - s * d[1] * head * 0.42, b[1] - d[1] * head + s * d[0] * head * 0.42); ctx.fill();
    ctx.font = `italic 600 ${font}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, b[0] + d[0] * font * 0.1 - d[1] * font * 0.8, b[1] + d[1] * font * 0.1 - Math.abs(d[0]) * font * 0.8);
  }
  ctx.restore();
}
export function revolvedOutline(o) { const r = reachOf(o) * o.scale * 1.04; return [[o.x - r, o.y - r], [o.x + r, o.y - r], [o.x + r, o.y + r], [o.x - r, o.y + r], [o.x - r, o.y - r]]; }
export function cleanRevolved(o) {
  if (![o.x, o.y, o.scale, o.yaw, o.pitch, o.from, o.to].every(Number.isFinite) || !(o.scale > 0) || !(o.from < o.to) || typeof o.text !== 'string' || (o.axis === 'y' && o.from < 0)) return null;
  const made = {x: o.x, y: o.y, scale: o.scale, yaw: o.yaw % 360, pitch: Math.max(-90, Math.min(90, o.pitch)), text: o.text.slice(0, 400), from: o.from, to: o.to, axis: o.axis === 'y' ? 'y' : 'x'};
  try { build(made); return made; } catch { return null; }
}
