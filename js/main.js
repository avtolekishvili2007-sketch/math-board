// Connects the screen, the pen and the keyboard to the lesson.
import {settings, save, applyTheme, isTheme, refresh, saveOwnTheme, deleteOwnTheme, resetSettings, BUILT_IN, KEY_ACTIONS} from './settings.js';
import {Lesson, newId, filesOf, PAGE_W, PAGE_H} from './lesson.js';
import {Session} from './session.js';
import {setupLessons, showLessons, backupOpen, saveStateChanged, showSaving, showName, noStorage, storing, defaultName, tidyUp} from './lessons.js';
import {startMoving} from './moving.js';
import {$, t, el, icon, tip, under, above} from './dom.js';
import {recognise, classify, choicesFor, makePolygon, makeRound, snapLine, closeRing} from './recognise.js';
import {findMark} from './marks.js';
import {cut} from './erase.js';
import {canLabel, labelsOf, makeLabels, freshLetters} from './labels.js';
import {Pointer} from './pointer.js';
import {snapPoint, transform, shift, fillPage, linesOf, takeApart, inside, boxAround} from './edit.js';
import {onReady, prepareBack, restPictures} from './pictures.js';
import {setupAdding} from './adding.js';
import {setupPdf} from './pdfout.js';
import {SolidPanel} from './panel.js';
import {picture} from './solid.js';
import {Selection, copies, onSquares} from './select.js';
import {Typing} from './typing.js';
import {Kit} from './kit.js';
import {setupFunctions} from './functions.js';
import {AxesBox} from './axesbox.js';
import {axesOutline, newAxes, valueAt} from './axes.js';
import {wheelZoom} from './zoom.js';
import {HigherPanel} from './higher/panel.js';
import {drawPage, drawStroke, drawObject, textSize, bgOf, boxOf, touched, isDark, inkFor, realColour} from './draw.js';

const board = $('board'), base = $('base'), live = $('live');
const lesson = new Lesson(settings.paper);
const session = new Session(lesson, {busy: () => !!action, onState: saveStateChanged});
const view = {x: 0, y: 0, z: 1, fitted: 'page'}; // fitted: 'page', 'width' or false
const MARKER_FACTOR = 5, ERASER_PX = [6, 12, 26], SNAP_PX = 16;
const MARK_PX = 60, TEXT_SIZES = [30, 42, 64];
const HOLD_MS = 500, HOLD_PX = 5, HOLD_LEAST_PX = 60, GUESS_MS = 7000;
let tool = 'pen', colour = 0, width = 1, action = null, space = false, liveFrame = 0, baseFrame = 0, thumbTimer = 0, capture = null;
let lineKind = 'straight', markKind = 'angle1', dashed = false, hover = null, clip = null;
const selection = new Selection(lesson, () => settings.follow), pointer = new Pointer();
let toolBefore = 'pen';
const solids = new SolidPanel({colour: () => currentColour(), bg: () => bgOf(lesson.page), changed: () => { $('solidBtn').setAttribute('aria-pressed', solids.open); if (solids.open && higher.open) higher.toggle(false); layout(); },
  onPage: id => lesson.page.objects.some(o => o.id === id && o.type === 'solid' && !o.locked),
  put: figure => {
    const [x, y] = middle(), {reach} = picture(figure), made = {id: newId(), type: 'solid', figure, x, y, scale: Math.min(lesson.page.w, lesson.page.h) * 0.27 / reach, angle: 0, size: settings.widths[0], color: 'ink'};
    typing.finish(); setTool('select'); lesson.addObject(made); selection.pick([made]); selectionChanged(); return made.id;
  },
  update: (id, figure) => { typing.finish(); lesson.editPage({objects: lesson.page.objects.map(o => o.id === id ? {...o, figure} : o)}); }});
const typing = new Typing({view, lesson, done: textDone});
const kit = new Kit({view, lesson, hooks: {
  middle: () => middle(), changed: () => showKitMenu(), add: objects => { typing.finish(); lesson.swapObjects(new Set(), objects.map(o => ({...o, id: newId()}))); },
  look: () => ({type: 'shape', color: currentColour(), size: settings.widths[width], ...(dashed && ['line', 'shape'].includes(tool) && {dash: true})}),
  // Along the ruler every tool draws its own kind of line.
  line: (from, to) => tool === 'marker' ? {type: 'stroke', tool: 'marker', color: currentColour(), size: settings.widths[width] * MARKER_FACTOR, pressure: false, points: [[...from, 0.5], [...to, 0.5]]}
    : {...kit.hooks.look(), kind: 'line', name: 'line', pts: [from, to], ...(tool === 'line' && {arrow: {heads: 1}, doubleArrow: {heads: 2}}[lineKind])}
}});
const axesBox = new AxesBox({
  find: id => lesson.page.objects.find(o => o.id === id && o.type === 'axes'), colour: () => currentColour(), colours: () => settings.colors, paint: c => realColour(c, bgOf(lesson.page)),
  put: (axes, key) => lesson.editPage({objects: lesson.page.objects.map(o => o.id === axes.id ? axes : o)}, key)
});
const higher = new HigherPanel({
  lang: () => settings.lang, bg: () => bgOf(lesson.page), colour: () => currentColour(), colours: () => settings.colors, size: () => settings.widths[0],
  leave: () => typing.finish(),
  changed: () => { $('higherBtn').setAttribute('aria-pressed', higher.open); if (higher.open && solids.open) solids.toggle(false); layout(); },
  page: () => lesson.page, middle: () => middle(), find: id => lesson.page.objects.find(o => o.id === id),
  put: objects => { typing.finish(); setTool('select'); lesson.swapObjects(new Set(), objects); selection.pick(objects); selectionChanged(); }
});
function addAxes() {
  const {page} = lesson, {paper, back} = page, squares = !back && ['squares', 'dots'].includes(paper.style), gap = squares ? paper.gap : Math.min(page.w, page.h) * 40 / 900;
  // A wide grid gets shorter axes, so that they fit on the page.
  let across = Math.max(2, Math.min(7, Math.floor(page.w * 0.4 / gap))); const up = Math.max(2, Math.min(5, Math.floor(page.h * 0.4 / gap)));
  let [x, y] = middle();
  // Second axes do not cover the first ones: they go beside them, a little smaller if they must.
  const taken = page.objects.filter(o => o.type === 'axes').map(boxOf).filter(b => b.y0 < y + up * gap && b.y1 > y - up * gap);
  if (taken.some(b => b.x0 < x + across * gap && b.x1 > x - across * gap)) {
    const [from, to] = [[0, Math.min(...taken.map(b => b.x0))], [Math.max(...taken.map(b => b.x1)), page.w]].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0], room = Math.floor((to - from) / 2 / gap - 0.9);
    if (room >= 3) { across = Math.min(across, room); x = (from + to) / 2; }
  }
  const made = {id: newId(), type: 'axes', ...newAxes, x, y, gap, x0: -across, x1: across, y0: -up, y1: up, size: settings.widths[0], color: 'ink'};
  setTool('select'); lesson.addObject(squares ? onSquares(made, gap) : made); selection.pick([made]); selectionChanged(); axesBox.open(made.id);
}

const ICONS = {
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4',
  shape: 'M8 6h13l-5 12H3z',
  line: 'M5 19 19 5M12 5h7v7',
  mark: 'M20 19H4L14 5M12 19a8 8 0 0 0-3.4-6.5',
  text: 'M5 7V4h14v3M12 4v16M9 20h6',
  select: 'M6 3l12 10-6 .8L9 20z',
  marker: 'M9 14l-3 3v3h5l2-2M9 14l7-10 5 4-8 10zM3 21h18',
  eraser: 'M8 20l-5-5L13 5l7 7-8 8zM8.5 9.5l7 7M8 20h13',
  pointer: 'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100'
};
const OPTION_ICONS = {
  straight: 'M4 12h16', arrow: 'M4 12h16M14 6l6 6-6 6', doubleArrow: 'M4 12h16M15 7l5 5-5 5M9 7l-5 5 5 5', centreCircle: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 12h.01', dashed: 'M3 12h3M10.5 12h3M18 12h3',
  angle1: 'M20 19H4L14 4M12 19a8 8 0 0 0-3.4-6.6', angle2: 'M20 19H4L14 4M11 19a7 7 0 0 0-3-5.7M15 19a11 11 0 0 0-4.7-9', angle3: 'M20 19H4L14 4M9.500 19a5.500 5.500 0 0 0-2.300-4.500M13 19a9 9 0 0 0-3.900-7.400M16.500 19a12.500 12.500 0 0 0-5.400-10.300',
  right1: 'M5 4v15h15M5 12h7v7', tick1: 'M3 12h18M12 7v10', tick2: 'M3 12h18M10 7v10M14 7v10', tick3: 'M3 12h18M8 7v10M12 7v10M16 7v10', along1: 'M3 12h18M10 7l5 5-5 5', along2: 'M3 12h18M8 7l5 5-5 5M13 7l5 5-5 5'
};
const keyName = code => code.replace(/^Key|^Digit/, '').replace(/^Page/, 'Page ').replace(/^Arrow/, '');

/* ---------- where the pages are: under the board or beside it ---------- */
// Whichever leaves a larger page. A low window has more room at the side.
const RAIL = 92, UNDER = 72, BESIDE = 120;
function layout() {
  const wide = innerWidth - RAIL - $('solidPanel').offsetWidth - $('higherPanel').offsetWidth, tall = innerHeight - $('top').offsetHeight, size = (w, h) => Math.min(w / PAGE_W, h / PAGE_H);
  document.body.classList.toggle('beside', size(wide - BESIDE, tall) > size(wide, tall - UNDER) * 1.02);
}

/* ---------- view: zoom and movement ---------- */
function fit(how = view.fitted || 'page') {
  const {w, h} = lesson.page, pad = document.body.classList.contains('bare') ? 0 : 4, wide = (board.clientWidth - 2 * pad) / w, whole = Math.min(wide, (board.clientHeight - 2 * pad) / h);
  view.z = how === 'width' ? wide : whole;
  view.x = (board.clientWidth - w * view.z) / 2; view.y = Math.max(how === 'width' ? pad : 0, (board.clientHeight - h * view.z) / 2);
  view.fitted = how; viewChanged();
}
// Tall pages, such as PDF pages, open at full width so that they can be read.
let tallFit = 'width';
const fitAgain = () => fit(lesson.page.h > lesson.page.w ? tallFit : 'page');
// The zoom button goes between the whole page and the page's full width.
function toggleFit() {
  const before = view.z; fit(view.fitted === 'page' ? 'width' : 'page');
  if (Math.abs(before - view.z) < 0.001 && view.fitted === 'width') fit('page');
  if (lesson.page.h > lesson.page.w) tallFit = view.fitted;
}
function zoomAt(factor, px = board.clientWidth / 2, py = board.clientHeight / 2) {
  const z = Math.max(0.1, Math.min(12, view.z * factor)), k = z / view.z;
  view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k; view.z = z;
  view.fitted = false; keepInSight(); viewChanged();
}
function pan(dx, dy) { view.x += dx; view.y += dy; if (dx || view.fitted !== 'width') view.fitted = false; keepInSight(); viewChanged(); }
function keepInSight() {
  const {w, h} = lesson.page, m = 80;
  view.x = Math.min(board.clientWidth - m, Math.max(m - w * view.z, view.x));
  view.y = Math.min(board.clientHeight - m, Math.max(m - h * view.z, view.y));
}
function viewChanged() { hideGuess(); kit.drawSoon(); typing.show(); placePickBar(); drawLiveSoon(); $('zoom').textContent = `${Math.round(view.z * 100)}%`; setCursor(); drawBaseSoon(); }
const toPage = (e, box) => [(e.clientX - box.left - view.x) / view.z, (e.clientY - box.top - view.y) / view.z];

/* ---------- painting ---------- */
function prepare(canvas, wipe = true) {
  const ctx = canvas.getContext('2d'), k = devicePixelRatio || 1;
  if (wipe) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(k * view.z, 0, 0, k * view.z, k * view.x, k * view.y);
  return ctx;
}
function clipped(ctx, draw) { const {w, h} = lesson.page; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); draw(); ctx.restore(); }
function drawBase() {
  baseFrame = 0;
  const {page} = lesson, scale = view.z * (devicePixelRatio || 1), x = Math.max(0, -view.x / view.z), y = Math.max(0, -view.y / view.z);
  const rect = {x, y, w: Math.min(page.w, (board.clientWidth - view.x) / view.z) - x, h: Math.min(page.h, (board.clientHeight - view.y) / view.z) - y};
  const whole = drawPage(prepare(base), page, hiddenNow(), {scale, rect}), next = lesson.pages[lesson.cur + 1];
  if (whole && next?.back) prepareBack(next, scale);
}
// A PDF page or a picture has arrived.
onReady(() => { drawBaseSoon(); clearTimeout(thumbTimer); thumbTimer = setTimeout(drawThumbs, 60); }, () => action?.kind === 'draw' || !!action?.drag?.shown);
// Things being dragged or typed are drawn on the upper canvas instead.
function hiddenNow() { return action?.drag?.shown ? selection.hidden(action.drag) : typing.old ? new Set([typing.old.id]) : null; }
function drawBaseSoon() { baseFrame ||= requestAnimationFrame(drawBase); }
function drawLive() {
  liveFrame = 0;
  const ctx = prepare(live), bg = bgOf(lesson.page), drag = action?.drag;
  if (drag?.shown) clipped(ctx, () => [...drag.shown, ...drag.along].forEach(o => drawObject(ctx, o, bg)));
  if (tool === 'select') selection.draw(ctx, view.z, drag, isDark(bg) ? '#7fb0ff' : '#1d4ed8');
  const ghost = action?.plan?.shape ?? action?.line ?? (action ? null : hover);
  if (ghost) clipped(ctx, () => drawObject(ctx, ghost, bg));
  else if (action?.kind === 'draw') clipped(ctx, () => drawStroke(ctx, action.stroke, bg, false));
  if (pointer.draw(ctx, view.z, {colour: settings.pointerColour, seconds: settings.pointerSeconds}, action?.kind === 'point')) drawLiveSoon();
}
function drawLiveSoon() { liveFrame ||= requestAnimationFrame(drawLive); }
function resize() {
  const k = devicePixelRatio || 1;
  for (const c of [base, live]) { c.width = Math.round(board.clientWidth * k); c.height = Math.round(board.clientHeight * k); }
  if (view.fitted === 'page') fit(); else if (view.fitted) { const {y} = view; fit(); view.y = Math.min(view.y, y); keepInSight(); viewChanged(); } else { keepInSight(); viewChanged(); }
  // Paint in the same frame, so resizing never flashes an empty board.
  cancelAnimationFrame(baseFrame); drawBase(); drawLive();
}
function setCursor() {
  overKit = false;
  if (space || action?.kind === 'pan' || action?.kind === 'kit') { board.style.cursor = action ? 'grabbing' : 'grab'; return; }
  if (tool === 'pointer') { board.style.cursor = 'none'; return; } // it draws its own dot
  if (['select', 'text', 'mark', 'line'].includes(tool)) { board.style.cursor = {select: 'default', text: 'text', mark: 'crosshair', line: 'crosshair'}[tool]; return; }
  const size = tool === 'eraser' ? ERASER_PX[settings.eraserSize] * 2 : settings.widths[width] * (tool === 'marker' ? MARKER_FACTOR : 1) * view.z;
  const d = Math.round(Math.max(5, Math.min(100, size))), c = d / 2 + 2, dark = isDark(bgOf(lesson.page));
  const fill = tool === 'eraser' ? 'none' : realColour(currentColour(), bgOf(lesson.page)), ring = dark ? '#fff' : '#111';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${d + 4}' height='${d + 4}'><circle cx='${c}' cy='${c}' r='${d / 2}' fill='${fill}' fill-opacity='${tool === 'marker' ? 0.35 : 1}' stroke='${ring}' stroke-width='1.2'/></svg>`;
  board.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${Math.round(c)} ${Math.round(c)}, crosshair`;
}

/* ---------- pen, eraser and moving the page ---------- */
const currentColour = () => colour === 'custom' ? settings.custom : settings.colors[colour];
const round = (n, k) => Math.round(n * k) / k;
function addPoints(e) {
  const box = board.getBoundingClientRect(), all = e.getCoalescedEvents?.() ?? [];
  for (const p of all.length ? all : [e]) {
    const [x, y] = toPage(p, box);
    action.stroke.points.push([round(x, 20), round(y, 20), round(p.pressure || 0.5, 100)]);
  }
}
/* ---------- shapes that straighten themselves ---------- */
// Works out what a stroke becomes, without changing the page yet.
function planShape(stroke) {
  const {ease} = settings, found = recognise(stroke.points, ease);
  if (!found) return null;
  let {shape, corners} = found, used = [];
  if (shape.kind === 'line') {
    const shapes = lesson.page.objects.flatMap(linesOf), reach = SNAP_PX / view.z;
    const ring = closeRing(shape, shapes.filter(o => o.id).filter(o => o.kind === 'line' && !o.heads && !!o.dash === dashed && o.color === stroke.color), reach);
    if (ring) { corners = ring.corners; shape = makePolygon(corners, classify(corners, ease), ease); used = ring.used.filter(o => o.id); }
    else shape = snapLine(shape, shapes, reach, ease);
  }
  return {corners, ellipse: found.ellipse, used, shape: {id: newId(), type: 'shape', color: stroke.color, size: stroke.size, ...(dashed && {dash: true}), ...shape}};
}
// The hand-drawn stroke is already on the page, so one undo brings it back.
function putShape(stroke, plan, asShape) {
  const key = newId(), {corners, ellipse, used} = plan;
  let {shape} = plan;
  // The lines that became this shape give up their letters and lengths too.
  const swap = (old, next) => {
    const gone = new Set(old); for (const o of labelsOf(lesson.page.objects, gone)) gone.add(o.id);
    lesson.swapObjects(gone, [next], key); if (labels && canLabel(next)) for (const kind of labels) { const added = makeLabels(next, lesson.page, kind, newId); if (added.length) lesson.swapObjects(new Set(), added, key); }
  }, labels = asShape && [settings.autoLetters && 'letter', settings.autoLengths && 'length'].filter(Boolean);
  swap([stroke.id, ...used.map(o => o.id)], shape);
  if (!corners && !ellipse) return;
  const show = () => showGuess(shape, corners ? choicesFor(corners.length) : ['circle', 'ellipse'], name => {
    const old = shape, next = corners ? makePolygon(corners, name, settings.ease) : makeRound(ellipse, name);
    shape = {...bare(old), id: newId(), ...next};
    swap([old.id], shape); show();
  });
  show();
}
// An object's look without its geometry.
const bare = ({type, color, size, dash, fill}) => ({type, color, size, ...(dash && {dash}), ...(fill && {fill})});
let guessTimer = 0;
function hideGuess() { clearTimeout(guessTimer); $('guess').hidden = true; }
function showGuess(shape, names, choose) {
  const box = $('guess');
  box.replaceChildren(...names.map(name => { const b = el('button', {textContent: t(name), onclick: () => choose(name)}); b.setAttribute('aria-pressed', name === shape.name); return b; }));
  box.setAttribute('aria-label', t('guessTitle')); box.hidden = false;
  placeNear(box, boxAround([shape, ...labelsOf(lesson.page.objects, new Set([shape.id]))]), 14, 14);
  clearTimeout(guessTimer); guessTimer = setTimeout(hideGuess, GUESS_MS);
}
// Puts a small bar where it does not cover an area of the page: above it, below it or beside it.
// over and under leave room for the handles, in screen pixels.
const EDGE = 8, SIDE = 18, NARROW = 130;
function placeNear(bar, {x0, y0, x1, y1}, over, under) {
  const {style} = bar, [left, right] = [x0, x1].map(x => x * view.z + view.x), [top, bottom] = [y0, y1].map(y => y * view.z + view.y);
  const first = $('opts').hidden ? EDGE : $('opts').offsetHeight + 2 * EDGE, last = board.clientHeight - EDGE, end = board.clientWidth - ($('axesBox').hidden ? 0 : $('axesBox').offsetWidth + EDGE) - EDGE;
  const put = (x, y) => { style.left = `${Math.max(EDGE, Math.min(end - bar.offsetWidth, x))}px`; style.top = `${Math.max(first, Math.min(last - bar.offsetHeight, y))}px`; };
  style.maxWidth = '';
  const h = bar.offsetHeight, above = top - over - h, below = bottom + under;
  if (above >= first) { put(left, above); return; }
  if (below + h <= last) { put(left, below); return; }
  // Beside it the bar may be narrow and tall.
  const rooms = [[end - right - SIDE, w => right + SIDE], [left - SIDE - EDGE, w => left - SIDE - w]].filter(([room]) => room >= NARROW).sort((a, b) => b[0] - a[0]);
  for (const [room, at] of rooms) {
    style.maxWidth = `${Math.min(540, room)}px`;
    if (bar.offsetHeight <= last - first) { put(at(bar.offsetWidth), top); return; }
  }
  // It fills the board, so the bar goes to the edge where it covers the least.
  style.maxWidth = '';
  put(left, first + h - top + over <= bottom + under - (last - h) ? first : last - h);
}

/* ---------- exact lines and circles ---------- */
function planLine(from, to) {
  const shapes = lesson.page.objects.flatMap(linesOf), reach = SNAP_PX / view.z, base = {id: action.key, type: 'shape', color: currentColour(), size: settings.widths[width], ...(dashed && {dash: true})};
  if (Math.hypot(to[0] - from[0], to[1] - from[1]) * view.z < 6) return null;
  const ray = lineKind !== 'centreCircle' && kit.ray(from, to);
  if (ray) return {...base, kind: 'line', name: 'line', pts: ray, ...({arrow: {heads: 1}, doubleArrow: {heads: 2}}[lineKind])};
  if (lineKind === 'centreCircle') {
    const c = snapPoint(from, shapes, reach), end = snapPoint(to, shapes, reach), r = Math.hypot(end[0] - c[0], end[1] - c[1]);
    return r ? {...base, kind: 'ellipse', name: 'circle', c, rx: r, ry: r, angle: 0} : null;
  }
  const heads = {arrow: 1, doubleArrow: 2}[lineKind];
  return {...base, ...(heads && {heads}), ...snapLine({kind: 'line', name: 'line', pts: [from, to]}, shapes, reach)};
}
/* ---------- marks ---------- */
function markAt(point) {
  const found = findMark(point, lesson.page.objects.flatMap(linesOf), markKind.slice(0, -1), Number(markKind.at(-1)), MARK_PX / view.z);
  return found && {id: newId(), type: 'mark', color: currentColour(), size: Math.max(2, settings.widths[width] * 0.6), ...found};
}
function putMark(mark) {
  // A new mark takes the place of the old one in the same corner or on the same side.
  const group = m => ['angle', 'right'].includes(m.name), old = lesson.page.objects.filter(o => o.type === 'mark' && group(o) === group(mark) && Math.hypot(o.at[0] - mark.at[0], o.at[1] - mark.at[1]) < 3);
  lesson.swapObjects(new Set(old.map(o => o.id)), [mark]);
}
/* ---------- typed text ---------- */
function typeAt([x, y]) {
  const old = lesson.page.objects.findLast(o => o.type === 'text' && touched([o], [x, y], [x, y], 4 / view.z).length);
  if (old) { editText(old); return; }
  const font = TEXT_SIZES[width], now = {id: newId(), type: 'text', x, y, text: '', font, angle: 0, color: currentColour()};
  typing.start({...now, y: y - textSize(now).h / 2}, true);
}
function editText(object) { selection.clear(); showPickBar(); typing.start(object, false); drawBaseSoon(); drawLiveSoon(); }
function textDone(object, old) {
  // A length typed by hand is not measured any more.
  if (old?.long && object.text !== old.text) { const {long, unit, ...typed} = object; object = typed; }
  if (old && !object.text.trim()) lesson.removeObjects(new Set([old.id]));
  else if (old && ['text', 'color', 'font'].some(k => object[k] !== old[k])) selection.replace([object]);
  else if (!old && object.text.trim()) lesson.addObject(object);
  drawBaseSoon();
}
/* ---------- the selection ---------- */
const placePickBar = () => { const bar = $('pickBar'), picked = selection.objects; if (bar.hidden || !picked.length) return; const own = boxAround(picked), all = boxAround([...picked, ...selection.belongings()?.objects ?? []]), z = view.z;
  // The bar keeps clear of the handles and of the letters around the shape.
  placeNear(bar, {x0: Math.min(all.x0, own.x0), x1: all.x1, y0: Math.min(all.y0 + 32 / z, own.y0), y1: Math.max(all.y1 - 20 / z, own.y1)}, 46, 34); };
function showPickBar() {
  const bar = $('pickBar'), picked = selection.objects, only = picked.length === 1 && picked[0];
  bar.hidden = tool !== 'select' || !picked.length || !!action;
  if (bar.hidden) return;
  const button = (name, run, on) => { const b = el('button', {textContent: t(name), onclick: run}); if (on !== undefined) b.setAttribute('aria-pressed', on); return b; }, all = [];
  if (only?.kind === 'polygon') all.push(...choicesFor(only.pts.length).map(n => button(n, () => selection.reshape([{...only, ...makePolygon(only.pts, n, settings.ease)}]), only.name === n)));
  if (only?.type === 'text') all.push(button('editText', () => editText(only)));
  if (picked.every(o => ['image', 'solid', 'axes', 'space'].includes(o.type))) {
    const locked = picked.some(o => o.locked);
    if (!locked && picked.every(o => o.type === 'image')) all.push(button('fillPage', () => selection.replace(picked.map(o => fillPage(o, lesson.page)))));
    all.push(button(locked ? 'unlock' : 'lock', () => selection.replace(picked.map(({locked: was, ...o}) => locked ? o : {...o, locked: true}))));
    if (locked) { bar.replaceChildren(...all); placePickBar(); return; }
  }
  if (only?.type === 'axes') all.push(button('axesSet', () => axesBox.id === only.id ? axesBox.close() : axesBox.open(only.id)));
  if (only?.ask && !only.locked) all.push(button('openAgain', () => higher.load(only.ask)));
  if (only?.type === 'solid' && !only.locked) all.push(button('solidOpen', () => solids.load(only)), button('solidApart', () => {
    const parts = takeApart(only, newId); lesson.swapObjects(new Set([only.id]), parts); selection.pick(parts); selectionChanged();
  }));
  if (picked.every(o => o.kind === 'polygon' || o.kind === 'ellipse')) { const on = picked.every(o => o.fill); all.push(button('fillShape', () => selection.replace(picked.map(({fill, ...o}) => on ? o : {...o, fill: true})), on)); }
  if (picked.every(o => o.type === 'shape')) { const on = picked.every(o => o.dash); all.push(button('dashed', () => selection.replace(picked.map(({dash, ...o}) => on ? o : {...o, dash: true})), on)); }
  if (picked.every(canLabel)) for (const [kind, word] of [['letter', 'cornerLetters'], ['length', 'sideLengths']]) {
    const have = labelsOf(lesson.page.objects, selection.ids, kind), b = button(word, () => label(picked, kind, have), have.length > 0);
    // Nothing to do when others have already named every corner.
    b.disabled = !have.length && !picked.some(o => makeLabels(o, lesson.page, kind, newId).length); all.push(b);
  }
  bar.replaceChildren(...all, button('duplicate', duplicate), button('remove', removePicked));
  placePickBar();
}
// Puts letters or lengths around the picked shapes, or takes them away. One step for undo.
function label(shapes, kind, have) {
  if (have.length) { lesson.removeObjects(new Set(have.map(o => o.id))); return; }
  const {page} = lesson; let {objects} = page;
  for (const o of shapes) objects = [...objects, ...makeLabels(o, {...page, objects}, kind, newId)];
  lesson.editPage({objects});
}
// Things together with their letters and lengths.
const withLabels = objects => { const ids = new Set(objects.map(o => o.id)); return [...objects, ...labelsOf(lesson.page.objects, ids).filter(o => !ids.has(o.id))]; };
function selectionChanged() { if (axesBox.id && !selection.ids.has(axesBox.id)) axesBox.close(); showPickBar(); drawLiveSoon(); }
function removePicked() { if (selection.objects.length && !selection.objects.some(o => o.locked)) lesson.removeObjects(new Set(withLabels(selection.objects).map(o => o.id))); }
function addCopies(objects, by) {
  const added = freshLetters(copies(objects, by, newId), lesson.page.objects), ids = new Set(added.map(o => o.id));
  setTool('select'); lesson.swapObjects(new Set(), added); selection.pick(added.filter(o => !ids.has(o.of))); selectionChanged();
}
function duplicate() { if (selection.objects.length) addCopies(withLabels(selection.objects), 30); }
// Colour and width buttons also change what is picked or being typed.
function restyle(change) {
  if (change.color && (solids.recolour(change.color) || axesBox.recolour(change.color))) return;
  if (typing.now) { typing.change({...(change.color && {color: change.color}), ...(change.font && {font: change.font})}); return; }
  if (tool !== 'select' || !selection.objects.length) return;
  selection.replace(selection.objects.map(o => o.type === 'image' ? o : change.color ? {...o, color: change.color} : ['text', 'formula'].includes(o.type) ? {...o, font: change.font}
    : {...o, size: o.type === 'mark' ? Math.max(2, change.size * 0.6) : change.size * (o.tool === 'marker' ? MARKER_FACTOR : 1)}), change.key);
}
const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
let overKit = false, nudge = {time: 0, key: ''};
// Keys that work on the selection. True when the key was used.
function selectionKey(e) {
  const picked = selection.objects;
  if (e.ctrlKey || e.metaKey) {
    if (tool !== 'select') return false;
    if (e.code === 'KeyA') { selection.pick(lesson.page.objects.filter(o => !o.locked)); selectionChanged(); return true; }
    if (!picked.length || picked.some(o => o.locked)) return false;
    if (e.code === 'KeyD') { duplicate(); return true; }
    if (e.code === 'KeyC' || e.code === 'KeyX') { clip = withLabels(picked); navigator.clipboard?.writeText('Math board').catch(() => {}); if (e.code === 'KeyX') removePicked(); return true; }
    return false;
  }
  if (tool !== 'select' || !picked.length) return false;
  if (e.code === 'Delete' || e.code === 'Backspace') { removePicked(); return true; }
  if (e.code === 'Escape') { selection.clear(); selectionChanged(); return true; }
  if (!ARROWS[e.code]) return false;
  // Quick presses in a row are one undo step.
  const step = e.shiftKey ? 20 : 2, [x, y] = ARROWS[e.code];
  if (Date.now() - nudge.time > 1000) nudge.key = newId();
  nudge.time = Date.now(); const by = shift(x * step, y * step); if (!picked.some(o => o.locked)) selection.reshape(picked.map(o => transform(o, by)), nudge.key, by);
  return true;
}
/* ---------- the options of the chosen tool ---------- */
function choice(content, on, change) { const b = el('button', {onclick: () => { save(change); showOptions(); setCursor(); }}, content); b.setAttribute('aria-pressed', on); return b; }
function showOptions() {
  const bar = $('opts'), kinds = {line: ['straight', 'arrow', 'doubleArrow', 'centreCircle'], mark: ['angle1', 'angle2', 'angle3', 'right1', 'tick1', 'tick2', 'tick3', 'along1', 'along2']}[tool] ?? [];
  const named = kind => tool === 'mark' ? `${t(`${kind.slice(0, -1)}Mark`)}${kind === 'right1' ? '' : ` ${kind.at(-1)}`}` : t(kind);
  const all = kinds.map(kind => {
    const b = tip(el('button', {className: 'icon', onclick: () => { if (tool === 'line') lineKind = kind; else markKind = kind; showOptions(); }}, icon(OPTION_ICONS[kind])), named(kind));
    b.setAttribute('aria-pressed', kind === (tool === 'line' ? lineKind : markKind)); return b;
  });
  if (tool === 'line' || tool === 'shape') { const b = tip(el('button', {className: 'icon', onclick: () => { dashed = !dashed; showOptions(); }}, icon(OPTION_ICONS.dashed)), t('dashed')); b.setAttribute('aria-pressed', dashed); all.push(b); }
  if (tool === 'shape') all.push(choice(t('cornerLetters'), settings.autoLetters, {autoLetters: !settings.autoLetters}), choice(t('sideLengths'), settings.autoLengths, {autoLengths: !settings.autoLengths}));
  if (tool === 'eraser') {
    all.push(...[['part', 'erasePart'], ['whole', 'eraseWhole']].map(([kind, word]) => choice(t(word), settings.eraserKind === kind, {eraserKind: kind})));
    all.push(...ERASER_PX.map((r, i) => { const dot = el('i', {className: 'dot'}); dot.style.width = dot.style.height = `${[8, 14, 22][i]}px`; return tip(choice(dot, settings.eraserSize === i, {eraserSize: i}), `${t('eraserSize')} ${i + 1}`); }));
  }
  if (tool === 'pointer') {
    const pick = tip(el('input', {type: 'color', value: settings.pointerColour, oninput: e => { save({pointerColour: e.target.value}); }}), t('pointerColour'));
    all.push(pick, el('p', {textContent: t('traceStays')}), ...[1, 2, 4].map(s => choice(`${s} ${t('seconds')}`, settings.pointerSeconds === s, {pointerSeconds: s})));
  }
  const help = {mark: 'markHelp', text: 'textHelp', select: 'selectHelp'}[tool];
  if (help) all.push(el('p', {textContent: t(help)}));
  bar.replaceChildren(...all); bar.hidden = !all.length;
}
// Normal pen: holding still at the end of a line straightens it.
function watchHold(e) {
  const {still} = action;
  if (still && Math.hypot(e.clientX - still.x, e.clientY - still.y) <= HOLD_PX) return;
  clearTimeout(still?.timer);
  const mine = action, count = action.stroke.points.length;
  action.still = {x: e.clientX, y: e.clientY, timer: setTimeout(() => {
    if (action !== mine) return;
    const s = {...mine.stroke, points: mine.stroke.points.slice(0, count)}, {x0, y0, x1, y1} = boxOf(s);
    if (Math.hypot(x1 - x0, y1 - y0) * view.z < HOLD_LEAST_PX) return;
    mine.plan = planShape(s); if (mine.plan) drawLiveSoon();
  }, HOLD_MS)};
}
function eraseTo(point) {
  const {last} = action, r = ERASER_PX[settings.eraserSize] / view.z, {objects} = lesson.page, hit = new Set(touched(objects, last, point, r));
  action.last = point;
  if (!hit.size) return;
  if (settings.eraserKind === 'whole') for (const o of labelsOf(objects, new Set([...hit].map(o => o.id)))) hit.add(o);
  const left = objects.flatMap(o => !hit.has(o) ? [o] : settings.eraserKind === 'part' ? cut(o, last, point, r, newId) : []);
  if (left.length !== objects.length || left.some((o, i) => o !== objects[i])) lesson.editPage({objects: left}, action.key);
}
board.addEventListener('pointerdown', e => {
  if (action || !session.meta || e.target.closest('button,.float,#typing')) return;
  // A tap that only closes an open list leaves no dot on the page.
  const list = document.querySelector('.menu:popover-open'); if (list) { e.preventDefault(); list.hidePopover(); return; }
  hideGuess(); hover = null; solids.active = false;
  const eraserTip = e.button === 5, moving = e.button === 1 || (space && e.button === 0);
  if (!moving && !eraserTip && e.button !== 0) return;
  e.preventDefault();
  // With the text tool, a tap beside the text only finishes it.
  const wasTyping = !!typing.now;
  if (!moving) typing.finish();
  document.activeElement?.blur?.();
  try { board.setPointerCapture(e.pointerId); } catch { /* drawing still works inside the board */ }
  const box = board.getBoundingClientRect();
  if (moving) action = {kind: 'pan', id: e.pointerId, x: e.clientX, y: e.clientY};
  else if (tool === 'pointer' && !eraserTip) { action = {kind: 'point', id: e.pointerId}; pointer.move(toPage(e, box), true, true); drawLiveSoon(); }
  else if (!eraserTip && kit.begin(toPage(e, box), tool)) action = {kind: 'kit', id: e.pointerId, key: newId()};
  else if (tool === 'eraser' || eraserTip) {
    action = {kind: 'erase', id: e.pointerId, last: toPage(e, box), key: newId()};
    eraseTo(action.last);
  } else if (tool === 'select') {
    action = {kind: 'pick', id: e.pointerId, drag: selection.begin(toPage(e, box), view.z, e.shiftKey)};
    selectionChanged();
  } else if (tool === 'line') action = {kind: 'line', id: e.pointerId, key: newId(), from: toPage(e, box)};
  else if (tool === 'mark') { const mark = markAt(toPage(e, box)); if (mark) putMark(mark); return; }
  else if (tool === 'text') { if (!wasTyping) typeAt(toPage(e, box)); return; }
  else {
    const marker = tool === 'marker';
    action = {kind: 'draw', id: e.pointerId, asShape: tool === 'shape', stroke: {id: newId(), type: 'stroke', tool: marker ? 'marker' : 'pen', color: currentColour(),
      size: settings.widths[width] * (marker ? MARKER_FACTOR : 1), pressure: !marker && settings.pressure && e.pointerType === 'pen', points: []}};
    addPoints(e); drawLiveSoon();
    if (tool === 'pen' && settings.hold) watchHold(e);
  }
  setCursor();
});
board.addEventListener('pointermove', e => {
  if (!action && tool === 'mark' && session.meta) {
    // The mark shows before it is placed.
    const next = e.target.closest('.float') ? null : markAt(toPage(e, board.getBoundingClientRect()));
    if (next || hover) { hover = next; drawLiveSoon(); }
  }
  if (!action && tool === 'pointer') { if (e.target.closest('.float') || space) pointer.hide(); else pointer.move(toPage(e, board.getBoundingClientRect())); drawLiveSoon(); }
  if (!action && !space && tool !== 'pointer') { const over = !e.target.closest('.float') && kit.over(toPage(e, board.getBoundingClientRect()), tool); if (over !== overKit) { overKit = over; if (over) board.style.cursor = 'grab'; else setCursor(); } }
  if (action?.id !== e.pointerId) return;
  if (action.kind === 'point') { const box = board.getBoundingClientRect(), all = e.getCoalescedEvents?.() ?? []; for (const p of all.length ? all : [e]) pointer.move(toPage(p, box), true); drawLiveSoon(); return; }
  if (action.kind === 'kit') { const made = kit.move(toPage(e, board.getBoundingClientRect())); action.line = made && {id: action.key, ...made}; drawLiveSoon(); return; }
  if (action.drag) {
    const first = !action.drag.shown;
    selection.move(action.drag, toPage(e, board.getBoundingClientRect()), view.z);
    if (first && action.drag.shown) drawBaseSoon();
    drawLiveSoon(); return;
  }
  if (action.kind === 'line') { action.line = planLine(action.from, toPage(e, board.getBoundingClientRect())); drawLiveSoon(); return; }
  if (action.kind === 'draw') {
    if (action.plan) return;
    addPoints(e); drawLiveSoon();
    if (action.still) watchHold(e);
  }
  else if (action.kind === 'pan') { pan(e.clientX - action.x, e.clientY - action.y); action.x = e.clientX; action.y = e.clientY; }
  else { const box = board.getBoundingClientRect(), all = e.getCoalescedEvents?.() ?? []; for (const p of all.length ? all : [e]) eraseTo(toPage(p, box)); }
});
function finish(e) { if (action?.id === e.pointerId) finishAction(); }
function finishAction() {
  if (!action) return;
  const done = action; action = null;
  clearTimeout(done.still?.timer);
  if (done.kind === 'draw') {
    const {w, h} = lesson.page, s = done.stroke, m = s.size / 2;
    // A stroke that never touched the page is dropped.
    if (s.points.some(([x, y]) => x > -m && y > -m && x < w + m && y < h + m)) {
      lesson.addObject(s);
      const plan = done.plan ?? (done.asShape ? planShape(s) : null);
      if (plan) putShape(s, plan, done.asShape);
    }
    if (baseFrame) { cancelAnimationFrame(baseFrame); drawBase(); }
    drawLive();
  }
  if (done.kind === 'kit') kit.end();
  if (done.line) lesson.addObject(done.line);
  if (done.drag) { selection.finish(done.drag, view.z); selectionChanged(); }
  if (done.line || done.drag || done.kind === 'kit') { cancelAnimationFrame(baseFrame); drawBase(); drawLive(); }
  setCursor();
}
board.addEventListener('pointerleave', () => { pointer.hide(); drawLiveSoon(); if (hover) { hover = null; drawLiveSoon(); } });
board.addEventListener('dblclick', e => {
  const only = selection.objects.length === 1 && selection.objects[0];
  if (tool !== 'select' || e.target.closest('.float')) return;
  if (only?.type === 'text') editText(only); else if (only?.type === 'solid' && !only.locked) solids.load(only); else if (only?.ask && !only.locked) higher.load(only.ask);
});
board.addEventListener('pointerup', finish);
board.addEventListener('pointercancel', finish);
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('wheel', e => {
  e.preventDefault();
  if (action) return;
  const box = board.getBoundingClientRect(), step = e.deltaMode === 1 ? 32 : 1;
  // Over chosen coordinate axes the wheel looks closer at their graphs.
  const axes = tool === 'select' && selection.objects.length === 1 && selection.objects[0].type === 'axes' && !selection.objects[0].locked && selection.objects[0], over = axes && [(e.clientX - box.left - view.x) / view.z, (e.clientY - box.top - view.y) / view.z];
  if (axes && !e.ctrlKey && !e.metaKey && !e.shiftKey && inside(over, axesOutline(axes))) { axesBox.zoom(wheelZoom(e), valueAt(axes, over), axes.id); return; }
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * step * 0.002), e.clientX - box.left, e.clientY - box.top);
  else if (e.shiftKey && !e.deltaX) pan(-e.deltaY * step, 0);
  else pan(-e.deltaX * step, -e.deltaY * step);
}, {passive: false});

/* ---------- everything a key or button can do ---------- */
const DO = {
  pen: () => setTool('pen'), shape: () => setTool('shape'), line: () => setTool('line'), mark: () => setTool('mark'), text: () => setTool('text'), marker: () => setTool('marker'), select: () => setTool('select'), eraser: () => setTool('eraser'),
  // The same key goes back to the tool used before.
  pointer: () => setTool(tool === 'pointer' ? toolBefore : 'pointer'),
  solid: () => solids.toggle(), higher: () => { if (higher.open) higher.toggle(false); else if (settings.higher) $('higherMenu').togglePopover(); }, axes: addAxes, ruler: () => kit.toggle('ruler'), protractor: () => kit.toggle('protractor'), compass: () => kit.toggle('compass'),
  hide: () => setBare(!document.body.classList.contains('bare')), fit: toggleFit,
  addPage: () => lesson.addPage(), prevPage: () => lesson.go(lesson.cur - 1), nextPage: () => lesson.go(lesson.cur + 1)
};
function setTool(next) {
  hideGuess(); typing.finish(); hover = null; if (next !== 'pointer') { toolBefore = next; pointer.hide(); } tool = next;
  if (next !== 'select') selection.clear();
  showRail(); showOptions(); selectionChanged(); setCursor();
}
function setColour(next) { colour = next; if (['eraser', 'pointer'].includes(tool)) setTool('pen'); showRail(); setCursor(); restyle({color: currentColour()}); }
function setWidth(next) { width = next; showRail(); setCursor(); restyle({size: settings.widths[next], font: TEXT_SIZES[next]}); }
const KIT_ICONS = {ruler: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', protractor: 'M3 18a9 9 0 0 1 18 0zM12 18l5-6M12 9v2', compass: 'M12 3v3M12 6 6 20M12 6l6 14M8.500 14a8 8 0 0 0 7 0'};
function showKitMenu() {
  $('kitMenu').replaceChildren(...Object.keys(KIT_ICONS).map(name => {
    const b = el('button', {id: `kit-${name}`, onclick: () => { $('kitMenu').hidePopover(); typing.finish(); if (!action && session.meta) DO[name](); }}, icon(KIT_ICONS[name]), t(name), el('kbd', {textContent: keyName(settings.keys[name])}));
    b.setAttribute('aria-pressed', kit.all[name].on); return b;
  }));
}
$('kitMenu').addEventListener('beforetoggle', e => { if (e.newState === 'open') { showKitMenu(); under($('kitMenu'), $('kitBtn')); } });
// A graph goes onto the chosen axes, or the last ones on the page, or new ones.
function addGraph(text) {
  if (action || !session.meta) return;
  typing.finish();
  const plain = lesson.page.objects.filter(o => o.type === 'axes' && !o.locked && !o.flow && !o.region && !o.levels?.length), axes = plain.find(o => selection.ids.has(o.id)) ?? plain.at(-1);
  if (axes) { if (!selection.ids.has(axes.id) || selection.ids.size > 1) { setTool('select'); selection.pick([axes]); selectionChanged(); } } else addAxes();
  axesBox.begin(axes?.id ?? axesBox.id, text);
}
setupFunctions({axes: () => { if (action || !session.meta) return; typing.finish(); addAxes(); }, graph: addGraph, key: () => keyName(settings.keys.axes)});
function setBare(bare) { document.body.classList.toggle('bare', bare); $('show').hidden = !bare; $('paperBox').hidePopover(); resize(); }

const FIXED = /^(Digit[1-5]|Space|Escape|Delete|Backspace|Arrow(Left|Right|Up|Down)|Tab|Enter|Equal|Minus|NumpadAdd|NumpadSubtract|(Control|Shift|Alt|Meta)(Left|Right)|F\d+)$/;
addEventListener('keydown', e => {
  if (capture) { captureKey(e); return; }
  if (!session.meta || document.querySelector('dialog[open]') || e.target.matches?.('input[type=text],textarea,select')) return;
  if (solids.active && (e.code === 'Delete' || e.code === 'Backspace') && solids.remove()) { e.preventDefault(); return; }
  if (!action && !e.altKey && selectionKey(e)) { e.preventDefault(); return; }
  if (e.ctrlKey || e.metaKey) {
    const redo = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey);
    if (!redo && e.code !== 'KeyZ') return;
    e.preventDefault();
    if (solids.active && !redo) solids.undo(); else if (!action) redo ? lesson.redo() : lesson.undo();
    return;
  }
  if (e.altKey) return;
  if (e.code === 'Space') {
    if (e.target.closest?.('button,input') || e.repeat) { if (e.repeat && space) e.preventDefault(); return; }
    e.preventDefault(); space = true; setCursor(); return;
  }
  if (action) return;
  if (/^Digit[1-5]$/.test(e.code)) { setColour(Number(e.code.at(-1)) - 1); return; }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') { zoomAt(1.2); return; }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') { zoomAt(1 / 1.2); return; }
  if (e.code === 'Escape' && solids.stopCutting()) return;
  if (e.code === 'Escape' && axesBox.id) { axesBox.close(); return; }
  if (e.code === 'Escape' && document.body.classList.contains('bare')) { setBare(false); return; }
  const name = KEY_ACTIONS.find(a => settings.keys[a] === e.code);
  if (name) { e.preventDefault(); DO[name](); }
});
addEventListener('keyup', e => { if (e.code === 'Space' && space) { e.preventDefault(); space = false; setCursor(); } });
addEventListener('blur', () => { space = false; setCursor(); });
// After a click with the pen, keys go back to the board and not to the button.
addEventListener('click', e => { if (e.detail && !e.target.closest('dialog')) e.target.closest('button')?.blur(); });

const press = {
  zoomIn: () => zoomAt(1.2), zoomOut: () => zoomAt(1 / 1.2), fit: toggleFit, hide: DO.hide, show: DO.hide,
  undo: () => lesson.undo(), redo: () => lesson.redo(), addPage: DO.addPage, copyPage: () => lesson.copyPage(), deletePage: () => lesson.deletePage(),
  moveLeft: () => lesson.movePage(-1), moveRight: () => lesson.movePage(1), allPages: () => { lesson.paperOnAll(); keepPaper(); },
  langKa: () => { save({lang: 'ka'}); showAll(); }, langEn: () => { save({lang: 'en'}); showAll(); },
  solidBtn: DO.solid, lessonsBtn: showLessons, backupBtn: backupOpen, alarmBackup: backupOpen,
  settingsBtn: () => { showSettings(); $('settings').showModal(); }, closeSettings: () => $('settings').close(),
  sideLeft: () => { save({side: 'left'}); showAll(); }, sideRight: () => { save({side: 'right'}); showAll(); },
  reset: () => { resetSettings(); showAll(); }
};
for (const [id, run] of Object.entries(press)) $(id).addEventListener('click', () => { if (!action) { if (id !== 'zoomIn' && id !== 'zoomOut' && id !== 'fit') typing.finish(); if ($('pageMenu').matches(':popover-open')) $('pageMenu').hidePopover(); run(); } });
$('pageMenu').addEventListener('beforetoggle', e => { if (e.newState === 'open') above($('pageMenu'), $('pageMore')); });

/* ---------- tools at the side ---------- */
function showRail() {
  $('tools').replaceChildren(...settings.order.map(name => {
    const b = el('button', {id: `tool-${name}`, onclick: () => setTool(name)}, icon(ICONS[name]), t(name));
    b.title = `${t(name)} (${keyName(settings.keys[name])})`; b.setAttribute('aria-pressed', tool === name); return b;
  }));
  const swatches = settings.colors.map((c, i) => {
    const b = tip(el('button', {className: `swatch${c === 'ink' ? ' auto' : ''}`, onclick: () => setColour(i)}), `${c === 'ink' ? t('autoInk') : t('colour')} (${i + 1})`);
    b.style.setProperty('--c', c === 'ink' ? 'transparent' : c); b.setAttribute('aria-pressed', colour === i && !['eraser', 'pointer'].includes(tool)); return b;
  });
  let any = $('anyColour');
  if (!any) {
    any = el('input', {type: 'color', id: 'anyColour'});
    any.addEventListener('click', () => setColour('custom'));
    any.addEventListener('input', () => { save({custom: any.value}); setCursor(); restyle({color: any.value, key: 'custom colour'}); });
  }
  any.value = settings.custom; tip(any, t('customColour')); any.classList.toggle('on', colour === 'custom' && !['eraser', 'pointer'].includes(tool));
  // The colour input stays in place while its picker is open.
  const box = $('colours'); box.querySelectorAll('button').forEach(b => b.remove()); box.prepend(...swatches); if (!any.isConnected) box.append(any);
  $('widths').replaceChildren(...settings.widths.map((w, i) => {
    const dot = el('i'), d = Math.max(4, Math.min(24, w * 1.4)); dot.style.width = dot.style.height = `${d}px`;
    const b = tip(el('button', {onclick: () => setWidth(i)}, dot), `${t('width')} ${i + 1}`); b.setAttribute('aria-pressed', width === i); return b;
  }));
}

/* ---------- pages along the bottom ---------- */
const thumbs = new Map();
function showPages() {
  const {pages, cur} = lesson;
  for (const id of thumbs.keys()) if (!pages.some(p => p.id === id)) thumbs.delete(id);
  const list = pages.map((p, i) => {
    let item = thumbs.get(p.id);
    if (!item) {
      const canvas = el('canvas', {width: 192, height: 108}), num = el('span');
      item = {canvas, num, button: el('button', {onclick: () => lesson.go(lesson.pages.findIndex(q => q.id === p.id))}, canvas, num)};
      thumbs.set(p.id, item);
    }
    item.num.textContent = i + 1; tip(item.button, `${t('page')} ${i + 1}`); item.button.setAttribute('aria-current', i === cur);
    return item.button;
  });
  const box = $('thumbs');
  if (list.length !== box.children.length || list.some((b, i) => b !== box.children[i])) box.replaceChildren(...list);
  list[cur].scrollIntoView({block: 'nearest', inline: 'nearest'});
  $('deletePage').disabled = pages.length < 2; $('moveLeft').disabled = cur === 0; $('moveRight').disabled = cur === pages.length - 1;
  clearTimeout(thumbTimer); thumbTimer = setTimeout(drawThumbs, 250);
}
function drawThumbs() {
  if (action) { thumbTimer = setTimeout(drawThumbs, 250); return; }
  for (const p of lesson.pages) {
    const item = thumbs.get(p.id);
    if (!item || item.drawn === p) continue;
    // Tall pages get a narrow thumbnail of the same height.
    const width = Math.round(Math.min(192, Math.max(40, 108 * p.w / p.h)));
    if (item.canvas.width !== width) { item.canvas.width = width; item.canvas.style.width = `${width / 2}px`; }
    const ctx = item.canvas.getContext('2d'), k = Math.min(width / p.w, 108 / p.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, width, 108); ctx.setTransform(k, 0, 0, k, 0, 0); if (drawPage(ctx, p)) item.drawn = p;
  }
}

/* ---------- paper ---------- */
const BACKGROUNDS = ['#ffffff', '#fff8dc', '#e6f3ff', '#ffeef3', '#1f4d3a', '#12151d'];
let dragKey = newId();
// Saved at once and not a little later, so that closing the page right after a choice loses nothing.
const saveNow = () => { if (session.meta && !session.stopped) session.flush().catch(() => {}); };
// The paper chosen last is also the paper of the next new lesson.
const keepPaper = () => { if (!lesson.page.back) save({paper: {...lesson.page.paper}}); saveNow(); };
const choosePaper = change => { lesson.setPaper(change); keepPaper(); };
function showPaper() {
  const {paper} = lesson.page;
  $('bgs').replaceChildren(...BACKGROUNDS.map(c => {
    const b = tip(el('button', {className: 'swatch', onclick: () => choosePaper({bg: c})}), `${t('background')} ${c}`);
    b.style.setProperty('--c', c); b.setAttribute('aria-pressed', paper.bg === c); return b;
  }));
  $('styles').replaceChildren(...['blank', 'squares', 'dots', 'lines'].map(s => { const b = el('button', {textContent: t(s), onclick: () => choosePaper({style: s})}); b.setAttribute('aria-pressed', paper.style === s); return b; }));
  $('bg').value = paper.bg; $('gridColour').value = paper.color; $('gap').value = paper.gap; $('gapOut').textContent = paper.gap;
}
for (const [id, key, read] of [['bg', 'bg', String], ['gridColour', 'color', String], ['gap', 'gap', Number]]) {
  $(id).addEventListener('input', e => lesson.setPaper({[key]: read(e.target.value)}, dragKey + id));
  $(id).addEventListener('change', () => { dragKey = newId(); keepPaper(); });
}

/* ---------- settings ---------- */
const move = (list, from, to) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };
function showSettings() {
  const themes = [...BUILT_IN, ...settings.ownThemes];
  $('themes').replaceChildren(...themes.map(theme => {
    const chip = el('span', {className: 'chip'}), name = theme.name ?? t(theme.id);
    chip.style.background = theme.paper.bg; chip.style.borderColor = theme.frame;
    chip.append(...theme.colors.slice(0, 3).map(c => { const i = el('i'); i.style.background = realColour(c, theme.paper.bg); return i; }));
    const row = el('div', {className: 'theme'}, el('button', {className: 'use', onclick: () => { applyTheme(theme); lesson.themePaper(theme.paper); showAll(); saveNow(); }}, chip, name)); row.firstChild.setAttribute('aria-pressed', isTheme(theme));
    if (theme.name) row.append(tip(el('button', {className: 'icon', textContent: '×', onclick: () => { deleteOwnTheme(theme.id); showSettings(); }}), `${t('deleteTheme')}: ${name}`));
    return row;
  }));
  $('frame').value = settings.frame; $('accent').value = settings.accent; $('pressure').checked = settings.pressure;
  $('sideLeft').setAttribute('aria-pressed', settings.side === 'left'); $('sideRight').setAttribute('aria-pressed', settings.side === 'right');
  for (const lang of ['Ka', 'En']) $(`lang${lang}`).setAttribute('aria-pressed', settings.lang === lang.toLowerCase());
  $('showHigher').checked = settings.higher; $('hold').checked = settings.hold; $('follow').checked = settings.follow;
  $('eases').replaceChildren(...[['easeStrict', 0.55], ['easeNormal', 1], ['easeEasy', 1.35]].map(([word, ease]) => {
    const b = el('button', {textContent: t(word), onclick: () => { save({ease}); showSettings(); }}); b.setAttribute('aria-pressed', settings.ease === ease); return b;
  }));
  $('colourRows').replaceChildren(...settings.colors.map((c, i) => {
    const set = v => { save({colors: settings.colors.map((old, n) => n === i ? v : old)}); showRail(); setCursor(); };
    const pick = tip(el('input', {type: 'color', value: c === 'ink' ? '#111827' : c, disabled: c === 'ink', oninput: e => set(e.target.value)}), `${t('colour')} ${i + 1}`);
    const auto = el('input', {type: 'checkbox', id: `auto${i}`, checked: c === 'ink', onchange: e => { set(e.target.checked ? 'ink' : pick.value); pick.disabled = e.target.checked; }});
    const label = el('label', {className: 'row'}, auto, t('autoInk'));
    return el('div', {className: 'line'}, el('span', {textContent: i + 1}), label, pick);
  }));
  $('widthRows').replaceChildren(...settings.widths.map((w, i) => {
    const out = el('output', {textContent: w});
    const slide = tip(el('input', {type: 'range', min: 1, max: 30, step: 0.5, oninput: e => { out.textContent = e.target.value; save({widths: settings.widths.map((old, n) => n === i ? Number(e.target.value) : old)}); showRail(); setCursor(); }}), `${t('width')} ${i + 1}`);
    slide.value = w;
    return el('div', {className: 'line'}, el('span', {textContent: i + 1}), slide, out);
  }));
  $('orderRows').replaceChildren(...settings.order.map((name, i, all) => {
    const go = step => () => { save({order: move(all, i, i + step)}); showRail(); showSettings(); };
    return el('div', {className: 'line'}, t(name), el('span', {className: 'group'},
      tip(el('button', {className: 'icon', textContent: '↑', disabled: i === 0, onclick: go(-1)}), `${t('moveUp')}: ${t(name)}`),
      tip(el('button', {className: 'icon', textContent: '↓', disabled: i === all.length - 1, onclick: go(1)}), `${t('moveDown')}: ${t(name)}`)));
  }));
  $('keyRows').replaceChildren(...KEY_ACTIONS.map(name => {
    const b = el('button', {id: `key-${name}`, textContent: capture === name ? t('pressKey') : keyName(settings.keys[name]), onclick: () => { capture = name; $('keyNote').textContent = ''; showSettings(); $(`key-${name}`).focus(); }});
    b.setAttribute('aria-pressed', capture === name);
    return el('div', {className: 'line'}, t(name), b);
  }));
}
function captureKey(e) {
  e.preventDefault(); e.stopPropagation();
  const name = capture;
  if (/^(Control|Shift|Alt|Meta)/.test(e.code)) return;
  capture = null;
  if (e.code !== 'Escape') {
    if (FIXED.test(e.code) || !e.code) $('keyNote').textContent = t('keyTaken');
    else {
      // If another action has this key, the two swap.
      const other = KEY_ACTIONS.find(a => settings.keys[a] === e.code), keys = {...settings.keys, [name]: e.code};
      if (other && other !== name) keys[other] = settings.keys[name];
      save({keys}); showRail();
    }
  }
  showSettings(); $(`key-${name}`).focus();
}
$('settings').addEventListener('close', () => { capture = null; $('keyNote').textContent = ''; });
for (const key of ['frame', 'accent']) $(key).addEventListener('input', e => { save({[key]: e.target.value}); showFrame(); });
$('pressure').addEventListener('change', e => save({pressure: e.target.checked}));
$('showHigher').addEventListener('change', e => { save({higher: e.target.checked}); $('higherBtn').hidden = !settings.higher; if (!settings.higher && higher.open) higher.toggle(false); });
$('hold').addEventListener('change', e => save({hold: e.target.checked}));
$('follow').addEventListener('change', e => { save({follow: e.target.checked}); drawLiveSoon(); });
$('themeForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('themeName').value.trim();
  if (!name) return;
  saveOwnTheme(name, lesson.page.paper); $('themeName').value = ''; showSettings();
});

/* ---------- putting it on screen ---------- */
function showFrame() {
  const s = document.documentElement.style;
  s.setProperty('--frame', settings.frame); s.setProperty('--ink', inkFor(settings.frame));
  s.setProperty('--accent', settings.accent); s.setProperty('--on', inkFor(settings.accent));
  s.colorScheme = isDark(settings.frame) ? 'dark' : 'light';
}
function showAll() {
  document.documentElement.lang = settings.lang;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-hint]').forEach(e => { e.placeholder = t(e.dataset.hint); e.setAttribute('aria-label', t(e.dataset.hint)); });
  document.querySelectorAll('[data-tip]').forEach(e => tip(e, t(e.dataset.tip)));
  $('higherBtn').hidden = !settings.higher;
  document.body.classList.toggle('right', settings.side === 'right');
  layout(); showFrame(); showRail(); showOptions(); showKitMenu(); kit.show(); if (axesBox.id) axesBox.show(); solids.show(); higher.show(); showPickBar(); showPages(); showPaper(); showSettings(); showSaving(); setCursor();
}
let shownPage = null;
function lessonChanged() {
  hideGuess(); hover = null;
  if (shownPage !== lesson.page.id) { shownPage = lesson.page.id; pointer.stop(); selection.clear(); restPictures(new Set(filesOf([lesson.page]))); if (view.fitted) fitAgain(); else keepInSight(); }
  selectionChanged();
  $('undo').disabled = !lesson.past.length; $('redo').disabled = !lesson.future.length;
  showPages(); showPaper(); showName(); setCursor(); drawBaseSoon(); solids.pageChanged(); higher.pageChanged(); kit.drawSoon(); if (axesBox.id) axesBox.show();
  session.touch();
}
const middle = () => [Math.max(0, Math.min(lesson.page.w, (board.clientWidth / 2 - view.x) / view.z)), Math.max(0, Math.min(lesson.page.h, (board.clientHeight / 2 - view.y) / view.z))];
setupAdding(lesson, {
  free: () => !action && !!session.meta && !document.querySelector('dialog[open]'),
  before: () => typing.finish(), canStore: storing, middle,
  place: e => { const box = board.getBoundingClientRect(); return board.contains(e.target) ? toPage(e, box) : middle(); },
  added: pictures => { setTool('select'); selection.pick(pictures); selectionChanged(); },
  addedPages: () => { if (tool === 'select') setTool('pen'); fitAgain(); },
  pasteOwn: () => { if (clip) { addCopies(clip, 30); clip = withLabels(selection.objects); } }
});
setupPdf(lesson, {name: () => session.meta.name, before: () => { if (action || !session.meta) return false; typing.finish(); return true; }});
lesson.onChange = lessonChanged;
setupLessons(session, lesson);
showAll(); lessonChanged();
new ResizeObserver(resize).observe(board);
addEventListener('resize', layout);

/* ---------- starting, leaving, and only one tab at a time ---------- */
// Leaving the tab in any way first finishes the current stroke, then saves.
function saveBeforeLeaving() { finishAction(); typing.finish(); return session.flush().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBeforeLeaving(); });
addEventListener('pagehide', saveBeforeLeaving);
addEventListener('beforeunload', e => { finishAction(); typing.finish(); if (session.dirty) { session.flush().catch(() => {}); if (session.stopped || session.failed) e.preventDefault(); } });

const tabs = 'BroadcastChannel' in self ? new BroadcastChannel('mathboard-tabs') : null;
let owner = false;
function lose() { owner = false; session.stopped = true; clearTimeout(session.timer); if (!$('otherTab').open) $('otherTab').showModal(); }
tabs?.addEventListener('message', async e => { if (e.data === 'please save' && owner) { await saveBeforeLeaving(); tabs.postMessage('saved'); } });
$('otherTab').addEventListener('close', () => { if (!owner) $('otherTab').showModal(); });
$('useHere').onclick = async () => {
  await new Promise(done => { tabs?.addEventListener('message', e => e.data === 'saved' && done(), {once: true}); tabs?.postMessage('please save'); setTimeout(done, 1500); });
  claim(true);
};
function claim(steal) {
  if (!navigator.locks) { begin(); return; }
  navigator.locks.request('mathboard-tab', steal ? {steal} : {ifAvailable: true}, lock => {
    if (!lock) { lose(); return; }
    begin();
    return new Promise(() => {}); // held until this tab closes
  }).catch(e => { if (owner) lose(); else { console.warn(e); begin(); } });
}
async function begin() {
  refresh(); showAll();
  owner = true; session.stopped = false; session.meta = null; $('otherTab').close();
  try { await session.start(defaultName(), settings.paper); fitAgain(); await tidyUp(); await startMoving(session); }
  catch (e) { console.warn(e); if (!session.meta) noStorage(); }
}
// A first visit is on its way to the front page (see index.html).
if (!self.leaving) claim(false);
