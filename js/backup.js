// Backup files: one or more lessons with everything inside, as readable text.
import {FORMAT} from './lesson.js';
const APP = 'math-board';

export function packBackup(lessons) {
  const clean = lessons.map(({meta, pages}) => ({id: meta.id, name: meta.name, created: meta.created, updated: meta.updated, rev: meta.rev, cur: meta.cur, pages}));
  return new Blob([JSON.stringify({app: APP, format: FORMAT, saved: new Date().toISOString(), lessons: clean})], {type: 'application/json'});
}

// A backup file is checked piece by piece, so a damaged or strange file can
// never break the app. Throws 'newer' or 'broken'.
const num = (v, low, high, other) => Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : other;
const hex = (v, other) => /^#[0-9a-f]{6}$/i.test(v) ? v : other;
const text = (v, other) => typeof v === 'string' && v ? v.slice(0, 200) : other;
function stroke(o) {
  if (o?.type !== 'stroke' || !Array.isArray(o.points)) return null;
  const points = o.points.filter(p => Array.isArray(p) && p.length >= 2 && p.slice(0, 3).every(Number.isFinite)).map(([x, y, p = 0.5]) => [x, y, num(p, 0, 1, 0.5)]);
  if (!points.length) return null;
  return {id: text(o.id, crypto.randomUUID()), type: 'stroke', tool: o.tool === 'marker' ? 'marker' : 'pen', color: o.color === 'ink' ? 'ink' : hex(o.color, 'ink'), size: num(o.size, 0.5, 400, 6), pressure: o.pressure === true, points};
}
const NAMES = /^[a-zA-Z]{1,30}$/;
const point = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const looks = o => ({color: o.color === 'ink' ? 'ink' : hex(o.color, 'ink'), size: num(o.size, 0.5, 400, 6)});
function mark(o) {
  if (o?.type !== 'mark' || !point(o.at) || !Array.isArray(o.parts) || !o.parts.length || o.parts.length > 20) return null;
  if (!o.parts.every(part => Array.isArray(part) && part.length > 1 && part.length <= 1000 && part.every(point))) return null;
  return {id: text(o.id, crypto.randomUUID()), type: 'mark', name: NAMES.test(o.name) ? o.name : 'angle', at: o.at.slice(0, 2), parts: o.parts.map(part => part.map(p => p.slice(0, 2))), ...looks(o)};
}
function words(o) {
  if (o?.type !== 'text' || typeof o.text !== 'string' || !o.text.trim() || !point([o.x, o.y])) return null;
  return {id: text(o.id, crypto.randomUUID()), type: 'text', x: o.x, y: o.y, text: o.text.slice(0, 20000), font: num(o.font, 1, 2000, 40), angle: Number.isFinite(o.angle) ? o.angle : 0, color: looks(o).color};
}
function shape(o) {
  if (o?.type !== 'shape') return null;
  const base = {id: text(o.id, crypto.randomUUID()), type: 'shape', kind: o.kind, name: NAMES.test(o.name) ? o.name : 'polygon', ...looks(o), ...(o.dash === true && {dash: true}), ...(o.kind === 'line' && (o.heads === 1 || o.heads === 2) && {heads: o.heads})};
  if (o.kind === 'ellipse') return point(o.c) && o.rx > 0 && o.ry > 0 && Number.isFinite(o.rx + o.ry + o.angle) ? {...base, c: o.c.slice(0, 2), rx: o.rx, ry: o.ry, angle: o.angle} : null;
  const least = {line: 2, path: 2, polygon: 3}[o.kind];
  return least && Array.isArray(o.pts) && o.pts.length >= least && o.pts.length <= 1000 && o.pts.every(point) ? {...base, pts: o.pts.map(p => p.slice(0, 2))} : null;
}
function page(p) {
  if (!p || !Array.isArray(p.objects)) return null;
  const paper = p.paper ?? {};
  return {id: text(p.id, crypto.randomUUID()), w: num(p.w, 100, 10000, 1600), h: num(p.h, 100, 10000, 900),
    paper: {bg: hex(paper.bg, '#ffffff'), style: ['blank', 'squares', 'dots', 'lines'].includes(paper.style) ? paper.style : 'blank', gap: num(paper.gap, 10, 400, 40), color: hex(paper.color, '#c7dbef')},
    objects: p.objects.map(o => stroke(o) ?? shape(o) ?? mark(o) ?? words(o)).filter(Boolean)};
}
export function readBackup(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('broken'); }
  if (data?.app !== APP || !Array.isArray(data.lessons)) throw new Error('broken');
  if (data.format > FORMAT) throw new Error('newer');
  const lessons = data.lessons.filter(l => l && Array.isArray(l.pages)).map(l => {
    const seen = new Set(), pages = l.pages.map(page).filter(p => p && !seen.has(p.id) && seen.add(p.id));
    return {id: text(l.id, crypto.randomUUID()), name: text(l.name, '?'), created: num(l.created, 0, 1e14, Date.now()), updated: num(l.updated, 0, 1e14, Date.now()), rev: num(l.rev, 0, 1e12, 1), cur: Math.round(num(l.cur, 0, Math.max(0, pages.length - 1), 0)), pages};
  }).filter(l => l.pages.length);
  if (!lessons.length) throw new Error('broken');
  return lessons;
}
