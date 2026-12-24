// Backup files: one or more lessons with everything inside, as readable text.
import {FORMAT, filesOf} from './lesson.js';
import {cleanFigure} from './solid.js';
import {cleanAxes} from './axes.js';
import {cleanFormula, cleanAsk} from './higher/formulas.js';
import {cleanSpace} from './higher/space.js';
import {FILE_TYPES, getFile, fingerprint} from './files.js';
const APP = 'math-board';

// Without files a backup is plain JSON. With files it starts with a short line,
// MATHBOARD and the length of the JSON; the files follow the JSON byte by byte.
const HEAD = /^MATHBOARD (\d{1,12})\n/;
export async function packWithFiles(lessons) {
  const files = [];
  for (const id of filesOf(lessons.flatMap(l => l.pages))) { const f = await getFile(id); if (f) files.push(f); }
  if (!files.length) return packBackup(lessons);
  const json = packBackup(lessons, files.map(({id, name, type, blob}) => ({id, name, type, size: blob.size})));
  return new Blob([`MATHBOARD ${json.size}\n`, json, ...files.map(f => f.blob)], {type: 'application/octet-stream'});
}
// Gives {lessons, files}. A file whose contents do not match its fingerprint is left out.
export async function readWithFiles(blob) {
  const head = (await blob.slice(0, 32).text()).match(HEAD);
  if (!head) return {lessons: readBackup(await blob.text()), files: []};
  let at = head[0].length + Number(head[1]);
  const raw = await blob.slice(head[0].length, at).text(), lessons = readBackup(raw), list = JSON.parse(raw).files, files = [];
  for (const f of Array.isArray(list) ? list : []) {
    if (!FILE_TYPES.includes(f?.type) || !Number.isInteger(f.size) || f.size < 1) break;
    const part = blob.slice(at, at += f.size, f.type);
    if (part.size === f.size && await fingerprint(part) === f.id) files.push({id: f.id, name: text(f.name, '?'), type: f.type, size: f.size, added: Date.now(), blob: part});
  }
  return {lessons, files};
}
export function packBackup(lessons, files) {
  const clean = lessons.map(({meta, pages}) => ({id: meta.id, name: meta.name, created: meta.created, updated: meta.updated, rev: meta.rev, cur: meta.cur, ...(meta.folder && {folder: meta.folder}), pages}));
  return new Blob([JSON.stringify({app: APP, format: FORMAT, saved: new Date().toISOString(), ...(files && {files}), lessons: clean})], {type: 'application/json'});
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
  return {id: text(o.id, crypto.randomUUID()), type: 'text', x: o.x, y: o.y, text: o.text.slice(0, 20000), font: num(o.font, 1, 2000, 40), angle: Number.isFinite(o.angle) ? o.angle : 0, color: looks(o).color,
    ...(['letter', 'length'].includes(o.label) && typeof o.of === 'string' && {label: o.label, of: text(o.of, '?'), ...(o.long > 0 && o.unit > 0 && Number.isFinite(o.long + o.unit) && {long: o.long, unit: o.unit})})};
}
function shape(o) {
  if (o?.type !== 'shape') return null;
  const base = {id: text(o.id, crypto.randomUUID()), type: 'shape', kind: o.kind, name: NAMES.test(o.name) ? o.name : 'polygon', ...looks(o), ...(o.dash === true && {dash: true}), ...(o.fill === true && ['polygon', 'ellipse'].includes(o.kind) && {fill: true}), ...(o.kind === 'line' && (o.heads === 1 || o.heads === 2) && {heads: o.heads})};
  if (o.kind === 'ellipse') return point(o.c) && o.rx > 0 && o.ry > 0 && Number.isFinite(o.rx + o.ry + o.angle) ? {...base, c: o.c.slice(0, 2), rx: o.rx, ry: o.ry, angle: o.angle} : null;
  if (o.kind === 'arc') return point(o.c) && o.r > 0 && Number.isFinite(o.r + o.from + o.sweep) && o.sweep && Math.abs(o.sweep) <= 7 ? {...base, c: o.c.slice(0, 2), r: o.r, from: o.from, sweep: o.sweep} : null;
  const least = {line: 2, path: 2, polygon: 3}[o.kind];
  return least && Array.isArray(o.pts) && o.pts.length >= least && o.pts.length <= 1000 && o.pts.every(point) ? {...base, pts: o.pts.map(p => p.slice(0, 2))} : null;
}
function solid(o) {
  const figure = o?.type === 'solid' && point([o.x, o.y]) && o.scale > 0 && Number.isFinite(o.scale) ? cleanFigure(o.figure) : null;
  return figure && {id: text(o.id, crypto.randomUUID()), type: 'solid', figure, x: o.x, y: o.y, scale: num(o.scale, 0.001, 1e5, 40), angle: Number.isFinite(o.angle) ? o.angle : 0, ...looks(o), ...(o.locked === true && {locked: true})};
}
function axes(o) {
  const made = o?.type === 'axes' ? cleanAxes(o, c => looks({color: c}).color) : null;
  return made && {id: text(o.id, crypto.randomUUID()), type: 'axes', ...made, ...looks(o), ...(o.locked === true && {locked: true})};
}
function formula(o) {
  const made = o?.type === 'formula' && point([o.x, o.y]) ? cleanFormula(o) : null;
  return made && {id: text(o.id, crypto.randomUUID()), type: 'formula', x: o.x, y: o.y, font: num(o.font, 1, 2000, 40), angle: Number.isFinite(o.angle) ? o.angle : 0, color: looks(o).color, ...made, ...cleanAsk(o.ask)};
}
function space(o) {
  const made = o?.type === 'space' ? cleanSpace(o, c => looks({color: c}).color) : null;
  return made && {id: text(o.id, crypto.randomUUID()), type: 'space', ...made, ...looks(o), ...cleanAsk(o.ask), ...(o.locked === true && {locked: true})};
}
const FILE_ID = /^[0-9a-f]{32}$/;
function picture(o) {
  if (o?.type !== 'image' || !FILE_ID.test(o.file) || !point([o.x, o.y]) || !(o.w > 0) || !(o.h > 0) || !Number.isFinite(o.w + o.h)) return null;
  return {id: text(o.id, crypto.randomUUID()), type: 'image', file: o.file, x: o.x, y: o.y, w: o.w, h: o.h, angle: Number.isFinite(o.angle) ? o.angle : 0, ...(o.locked === true && {locked: true})};
}
function page(p) {
  if (!p || !Array.isArray(p.objects)) return null;
  const paper = p.paper ?? {};
  return {id: text(p.id, crypto.randomUUID()), w: num(p.w, 100, 10000, 1600), h: num(p.h, 100, 10000, 900),
    paper: {bg: hex(paper.bg, '#ffffff'), style: ['blank', 'squares', 'dots', 'lines'].includes(paper.style) ? paper.style : 'blank', gap: num(paper.gap, 10, 400, 40), color: hex(paper.color, '#c7dbef')},
    ...(FILE_ID.test(p.back?.file) && Number.isInteger(p.back.page) && p.back.page > 0 && {back: {file: p.back.file, page: p.back.page}}),
    objects: p.objects.map(o => picture(o) ?? solid(o) ?? axes(o) ?? formula(o) ?? space(o) ?? stroke(o) ?? shape(o) ?? mark(o) ?? words(o)).filter(Boolean)};
}
export function readBackup(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('broken'); }
  if (data?.app !== APP || !Array.isArray(data.lessons)) throw new Error('broken');
  if (data.format > FORMAT) throw new Error('newer');
  const lessons = data.lessons.filter(l => l && Array.isArray(l.pages)).map(l => {
    const seen = new Set(), pages = l.pages.map(page).filter(p => p && !seen.has(p.id) && seen.add(p.id));
    return {id: text(l.id, crypto.randomUUID()), name: text(l.name, '?'), created: num(l.created, 0, 1e14, Date.now()), updated: num(l.updated, 0, 1e14, Date.now()), rev: num(l.rev, 0, 1e12, 1), cur: Math.round(num(l.cur, 0, Math.max(0, pages.length - 1), 0)), ...(text(l.folder, '') && {folder: text(l.folder, '').slice(0, 60)}), pages};
  }).filter(l => l.pages.length);
  if (!lessons.length) throw new Error('broken');
  return lessons;
}
