// Connects the screen, the pen and the keyboard to the lesson.
import {settings, save, applyTheme, saveOwnTheme, deleteOwnTheme, resetSettings, BUILT_IN, KEY_ACTIONS} from './settings.js';
import {Lesson, newId} from './lesson.js';
import {Session} from './session.js';
import {setupLessons, showLessons, backupOpen, saveStateChanged, showSaving, showName, noStorage, defaultName, tidyUp} from './lessons.js';
import {$, t, el, icon, tip} from './dom.js';
import {recognise, classify, choicesFor, makePolygon, makeRound, snapLine, closeRing} from './recognise.js';
import {drawPage, drawStroke, drawShape, boxOf, touched, isDark, inkFor, realColour} from './draw.js';

const board = $('board'), base = $('base'), live = $('live');
const lesson = new Lesson(settings.paper);
const session = new Session(lesson, {busy: () => !!action, onState: saveStateChanged});
const view = {x: 0, y: 0, z: 1, fitted: true};
const MARKER_FACTOR = 5, ERASER_PX = 12, SNAP_PX = 16;
const HOLD_MS = 500, HOLD_PX = 5, HOLD_LEAST_PX = 60, GUESS_MS = 7000;
let tool = 'pen', colour = 0, width = 1, action = null, space = false, liveFrame = 0, baseFrame = 0, thumbTimer = 0, capture = null;

const ICONS = {
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4',
  shape: 'M8 6h13l-5 12H3z',
  marker: 'M9 14l-3 3v3h5l2-2M9 14l7-10 5 4-8 10zM3 21h18',
  eraser: 'M8 20l-5-5L13 5l7 7-8 8zM8.5 9.5l7 7M8 20h13'
};
const keyName = code => code.replace(/^Key|^Digit/, '').replace(/^Page/, 'Page ').replace(/^Arrow/, '');

/* ---------- view: zoom and movement ---------- */
function fit() {
  const {w, h} = lesson.page, pad = document.body.classList.contains('bare') ? 0 : 12;
  view.z = Math.min((board.clientWidth - 2 * pad) / w, (board.clientHeight - 2 * pad) / h);
  view.x = (board.clientWidth - w * view.z) / 2; view.y = (board.clientHeight - h * view.z) / 2;
  view.fitted = true; viewChanged();
}
function zoomAt(factor, px = board.clientWidth / 2, py = board.clientHeight / 2) {
  const z = Math.max(0.1, Math.min(12, view.z * factor)), k = z / view.z;
  view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k; view.z = z;
  view.fitted = false; keepInSight(); viewChanged();
}
function pan(dx, dy) { view.x += dx; view.y += dy; view.fitted = false; keepInSight(); viewChanged(); }
function keepInSight() {
  const {w, h} = lesson.page, m = 80;
  view.x = Math.min(board.clientWidth - m, Math.max(m - w * view.z, view.x));
  view.y = Math.min(board.clientHeight - m, Math.max(m - h * view.z, view.y));
}
function viewChanged() { hideGuess(); $('zoom').textContent = `${Math.round(view.z * 100)}%`; setCursor(); drawBaseSoon(); }
const toPage = (e, box) => [(e.clientX - box.left - view.x) / view.z, (e.clientY - box.top - view.y) / view.z];

/* ---------- painting ---------- */
function prepare(canvas, wipe = true) {
  const ctx = canvas.getContext('2d'), k = devicePixelRatio || 1;
  if (wipe) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(k * view.z, 0, 0, k * view.z, k * view.x, k * view.y);
  return ctx;
}
function clipped(ctx, draw) { const {w, h} = lesson.page; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); draw(); ctx.restore(); }
function drawBase() { baseFrame = 0; drawPage(prepare(base), lesson.page); }
function drawBaseSoon() { baseFrame ||= requestAnimationFrame(drawBase); }
function drawLive() {
  liveFrame = 0;
  const ctx = prepare(live);
  if (action?.plan) clipped(ctx, () => drawShape(ctx, action.plan.shape, lesson.page.paper.bg));
  else if (action?.kind === 'draw') clipped(ctx, () => drawStroke(ctx, action.stroke, lesson.page.paper.bg, false));
}
function drawLiveSoon() { liveFrame ||= requestAnimationFrame(drawLive); }
function resize() {
  const k = devicePixelRatio || 1;
  for (const c of [base, live]) { c.width = Math.round(board.clientWidth * k); c.height = Math.round(board.clientHeight * k); }
  if (view.fitted) fit(); else { keepInSight(); viewChanged(); }
  // Paint in the same frame, so resizing never flashes an empty board.
  cancelAnimationFrame(baseFrame); drawBase(); drawLive();
}
function setCursor() {
  if (space || action?.kind === 'pan') { board.style.cursor = action ? 'grabbing' : 'grab'; return; }
  const size = tool === 'eraser' ? ERASER_PX * 2 : settings.widths[width] * (tool === 'marker' ? MARKER_FACTOR : 1) * view.z;
  const d = Math.round(Math.max(5, Math.min(100, size))), c = d / 2 + 2, dark = isDark(lesson.page.paper.bg);
  const fill = tool === 'eraser' ? 'none' : realColour(currentColour(), lesson.page.paper.bg), ring = dark ? '#fff' : '#111';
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
    const shapes = lesson.page.objects.filter(o => o.type === 'shape'), reach = SNAP_PX / view.z;
    const ring = closeRing(shape, shapes.filter(o => o.kind === 'line' && o.color === stroke.color), reach);
    if (ring) { corners = ring.corners; shape = makePolygon(corners, classify(corners, ease), ease); used = ring.used.filter(o => o.id); }
    else shape = snapLine(shape, shapes, reach, ease);
  }
  return {corners, ellipse: found.ellipse, used, shape: {id: newId(), type: 'shape', color: stroke.color, size: stroke.size, ...shape}};
}
// The hand-drawn stroke is already on the page, so one undo brings it back.
function putShape(stroke, plan) {
  const key = newId(), {corners, ellipse, used} = plan;
  let {shape} = plan;
  lesson.swapObjects(new Set([stroke.id, ...used.map(o => o.id)]), [shape], key);
  if (!corners && !ellipse) return;
  const show = () => showGuess(shape, corners ? choicesFor(corners.length) : ['circle', 'ellipse'], name => {
    const old = shape, next = corners ? makePolygon(corners, name, settings.ease) : makeRound(ellipse, name);
    shape = {id: newId(), type: 'shape', color: old.color, size: old.size, ...next};
    lesson.swapObjects(new Set([old.id]), [shape], key); show();
  });
  show();
}
let guessTimer = 0;
function hideGuess() { clearTimeout(guessTimer); $('guess').hidden = true; }
function showGuess(shape, names, choose) {
  const box = $('guess'), {x0, y0, y1} = boxOf(shape);
  box.replaceChildren(...names.map(name => { const b = el('button', {textContent: t(name), onclick: () => choose(name)}); b.setAttribute('aria-pressed', name === shape.name); return b; }));
  box.setAttribute('aria-label', t('guessTitle')); box.hidden = false;
  const above = y0 * view.z + view.y - box.offsetHeight - 14, below = y1 * view.z + view.y + 14, limit = board.clientHeight - box.offsetHeight - 8;
  box.style.left = `${Math.max(8, Math.min(board.clientWidth - box.offsetWidth - 8, x0 * view.z + view.x))}px`;
  box.style.top = `${above >= 8 ? above : Math.max(8, Math.min(limit, below))}px`;
  clearTimeout(guessTimer); guessTimer = setTimeout(hideGuess, GUESS_MS);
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
  const hit = touched(lesson.page.objects, action.last, point, ERASER_PX / view.z);
  action.last = point;
  if (hit.length) lesson.removeObjects(new Set(hit.map(o => o.id)), action.key);
}
board.addEventListener('pointerdown', e => {
  if (action || !session.meta || e.target.closest('button,#guess')) return;
  hideGuess();
  const eraserTip = e.button === 5, moving = e.button === 1 || (space && e.button === 0);
  if (!moving && !eraserTip && e.button !== 0) return;
  e.preventDefault();
  document.activeElement?.blur?.();
  try { board.setPointerCapture(e.pointerId); } catch { /* drawing still works inside the board */ }
  const box = board.getBoundingClientRect();
  if (moving) action = {kind: 'pan', id: e.pointerId, x: e.clientX, y: e.clientY};
  else if (tool === 'eraser' || eraserTip) {
    action = {kind: 'erase', id: e.pointerId, last: toPage(e, box), key: newId()};
    eraseTo(action.last);
  } else {
    const marker = tool === 'marker';
    action = {kind: 'draw', id: e.pointerId, asShape: tool === 'shape', stroke: {id: newId(), type: 'stroke', tool: marker ? 'marker' : 'pen', color: currentColour(),
      size: settings.widths[width] * (marker ? MARKER_FACTOR : 1), pressure: !marker && settings.pressure && e.pointerType === 'pen', points: []}};
    addPoints(e); drawLiveSoon();
    if (tool === 'pen' && settings.hold) watchHold(e);
  }
  setCursor();
});
board.addEventListener('pointermove', e => {
  if (action?.id !== e.pointerId) return;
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
      if (plan) putShape(s, plan);
    }
    if (baseFrame) { cancelAnimationFrame(baseFrame); drawBase(); }
    drawLive();
  }
  setCursor();
}
board.addEventListener('pointerup', finish);
board.addEventListener('pointercancel', finish);
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('wheel', e => {
  e.preventDefault();
  if (action) return;
  const box = board.getBoundingClientRect(), step = e.deltaMode === 1 ? 32 : 1;
  if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * step * 0.002), e.clientX - box.left, e.clientY - box.top);
  else if (e.shiftKey && !e.deltaX) pan(-e.deltaY * step, 0);
  else pan(-e.deltaX * step, -e.deltaY * step);
}, {passive: false});

/* ---------- everything a key or button can do ---------- */
const DO = {
  pen: () => setTool('pen'), shape: () => setTool('shape'), marker: () => setTool('marker'), eraser: () => setTool('eraser'),
  hide: () => setBare(!document.body.classList.contains('bare')), fit,
  addPage: () => lesson.addPage(), prevPage: () => lesson.go(lesson.cur - 1), nextPage: () => lesson.go(lesson.cur + 1)
};
function setTool(next) { hideGuess(); tool = next; showRail(); setCursor(); }
function setColour(next) { colour = next; if (tool === 'eraser') tool = 'pen'; showRail(); setCursor(); }
function setBare(bare) { document.body.classList.toggle('bare', bare); $('show').hidden = !bare; $('paperBox').hidePopover(); resize(); }

const FIXED = /^(Digit[1-5]|Space|Escape|Tab|Enter|Equal|Minus|NumpadAdd|NumpadSubtract|(Control|Shift|Alt|Meta)(Left|Right)|F\d+)$/;
addEventListener('keydown', e => {
  if (capture) { captureKey(e); return; }
  if (!session.meta || document.querySelector('dialog[open]') || e.target.matches?.('input[type=text]')) return;
  if (e.ctrlKey || e.metaKey) {
    const redo = e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey);
    if (!redo && e.code !== 'KeyZ') return;
    e.preventDefault();
    if (!action) redo ? lesson.redo() : lesson.undo();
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
  if (e.code === 'Escape' && document.body.classList.contains('bare')) { setBare(false); return; }
  const name = KEY_ACTIONS.find(a => settings.keys[a] === e.code);
  if (name) { e.preventDefault(); DO[name](); }
});
addEventListener('keyup', e => { if (e.code === 'Space' && space) { e.preventDefault(); space = false; setCursor(); } });
addEventListener('blur', () => { space = false; setCursor(); });
// After a click with the pen, keys go back to the board and not to the button.
addEventListener('click', e => { if (e.detail && !e.target.closest('dialog')) e.target.closest('button')?.blur(); });

const press = {
  zoomIn: () => zoomAt(1.2), zoomOut: () => zoomAt(1 / 1.2), fit, hide: DO.hide, show: DO.hide,
  undo: () => lesson.undo(), redo: () => lesson.redo(), addPage: DO.addPage, copyPage: () => lesson.copyPage(), deletePage: () => lesson.deletePage(),
  moveLeft: () => lesson.movePage(-1), moveRight: () => lesson.movePage(1), allPages: () => lesson.paperOnAll(),
  lang: () => { save({lang: settings.lang === 'en' ? 'ka' : 'en'}); showAll(); },
  lessonsBtn: showLessons, backupBtn: backupOpen, alarmBackup: backupOpen,
  settingsBtn: () => { showSettings(); $('settings').showModal(); }, closeSettings: () => $('settings').close(),
  sideLeft: () => { save({side: 'left'}); showAll(); }, sideRight: () => { save({side: 'right'}); showAll(); },
  reset: () => { resetSettings(); showAll(); }
};
for (const [id, run] of Object.entries(press)) $(id).addEventListener('click', () => { if (!action) run(); });

/* ---------- tools at the side ---------- */
function showRail() {
  $('tools').replaceChildren(...settings.order.map(name => {
    const b = el('button', {id: `tool-${name}`, onclick: () => setTool(name)}, icon(ICONS[name]), t(name));
    b.title = `${t(name)} (${keyName(settings.keys[name])})`; b.setAttribute('aria-pressed', tool === name); return b;
  }));
  const swatches = settings.colors.map((c, i) => {
    const b = tip(el('button', {className: `swatch${c === 'ink' ? ' auto' : ''}`, onclick: () => setColour(i)}), `${c === 'ink' ? t('autoInk') : t('colour')} (${i + 1})`);
    b.style.setProperty('--c', c === 'ink' ? 'transparent' : c); b.setAttribute('aria-pressed', colour === i && tool !== 'eraser'); return b;
  });
  let any = $('anyColour');
  if (!any) {
    any = el('input', {type: 'color', id: 'anyColour'});
    any.addEventListener('click', () => setColour('custom'));
    any.addEventListener('input', () => { save({custom: any.value}); setCursor(); });
  }
  any.value = settings.custom; tip(any, t('customColour')); any.classList.toggle('on', colour === 'custom' && tool !== 'eraser');
  // The colour input stays in place while its picker is open.
  const box = $('colours'); box.querySelectorAll('button').forEach(b => b.remove()); box.prepend(...swatches); if (!any.isConnected) box.append(any);
  $('widths').replaceChildren(...settings.widths.map((w, i) => {
    const dot = el('i'), d = Math.max(4, Math.min(24, w * 1.4)); dot.style.width = dot.style.height = `${d}px`;
    const b = tip(el('button', {onclick: () => { width = i; showRail(); setCursor(); }}, dot), `${t('width')} ${i + 1}`); b.setAttribute('aria-pressed', width === i); return b;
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
    const ctx = item.canvas.getContext('2d'), k = item.canvas.width / p.w;
    ctx.setTransform(k, 0, 0, k, 0, 0); drawPage(ctx, p); item.drawn = p;
  }
}

/* ---------- paper ---------- */
const BACKGROUNDS = ['#ffffff', '#fff8dc', '#e6f3ff', '#ffeef3', '#1f4d3a', '#12151d'];
let dragKey = newId();
function showPaper() {
  const {paper} = lesson.page;
  $('bgs').replaceChildren(...BACKGROUNDS.map(c => {
    const b = tip(el('button', {className: 'swatch', onclick: () => lesson.setPaper({bg: c})}), `${t('background')} ${c}`);
    b.style.setProperty('--c', c); b.setAttribute('aria-pressed', paper.bg === c); return b;
  }));
  $('styles').replaceChildren(...['blank', 'squares', 'dots', 'lines'].map(s => { const b = el('button', {textContent: t(s), onclick: () => lesson.setPaper({style: s})}); b.setAttribute('aria-pressed', paper.style === s); return b; }));
  $('bg').value = paper.bg; $('gridColour').value = paper.color; $('gap').value = paper.gap; $('gapOut').textContent = paper.gap;
}
for (const [id, key, read] of [['bg', 'bg', String], ['gridColour', 'color', String], ['gap', 'gap', Number]]) {
  $(id).addEventListener('input', e => lesson.setPaper({[key]: read(e.target.value)}, dragKey + id));
  $(id).addEventListener('change', () => { dragKey = newId(); });
}

/* ---------- settings ---------- */
const move = (list, from, to) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };
function showSettings() {
  const themes = [...BUILT_IN, ...settings.ownThemes];
  $('themes').replaceChildren(...themes.map(theme => {
    const chip = el('span', {className: 'chip'}), name = theme.name ?? t(theme.id);
    chip.style.background = theme.paper.bg; chip.style.borderColor = theme.frame;
    chip.append(...theme.colors.slice(0, 3).map(c => { const i = el('i'); i.style.background = realColour(c, theme.paper.bg); return i; }));
    const row = el('div', {className: 'theme'}, el('button', {className: 'use', onclick: () => { applyTheme(theme); lesson.setPaper(theme.paper); showAll(); }}, chip, name));
    if (theme.name) row.append(tip(el('button', {className: 'icon', textContent: '×', onclick: () => { deleteOwnTheme(theme.id); showSettings(); }}), `${t('deleteTheme')}: ${name}`));
    return row;
  }));
  $('frame').value = settings.frame; $('accent').value = settings.accent; $('pressure').checked = settings.pressure;
  $('sideLeft').setAttribute('aria-pressed', settings.side === 'left'); $('sideRight').setAttribute('aria-pressed', settings.side === 'right');
  $('hold').checked = settings.hold;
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
$('hold').addEventListener('change', e => save({hold: e.target.checked}));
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
  $('lang').textContent = settings.lang === 'en' ? 'ქართული' : 'English';
  document.body.classList.toggle('right', settings.side === 'right');
  showFrame(); showRail(); showPages(); showPaper(); showSettings(); showSaving(); setCursor();
}
function lessonChanged() {
  hideGuess();
  $('undo').disabled = !lesson.past.length; $('redo').disabled = !lesson.future.length;
  showPages(); showPaper(); showName(); setCursor(); drawBaseSoon();
  session.touch();
}
lesson.onChange = lessonChanged;
setupLessons(session, lesson);
showAll(); lessonChanged();
new ResizeObserver(resize).observe(board);

/* ---------- starting, leaving, and only one tab at a time ---------- */
// Leaving the tab in any way first finishes the current stroke, then saves.
function saveBeforeLeaving() { finishAction(); return session.flush().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBeforeLeaving(); });
addEventListener('pagehide', saveBeforeLeaving);
addEventListener('beforeunload', e => { finishAction(); if (session.dirty) { session.flush().catch(() => {}); if (session.stopped || session.failed) e.preventDefault(); } });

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
  owner = true; session.stopped = false; session.meta = null; $('otherTab').close();
  try { await session.start(defaultName(), settings.paper); fit(); await tidyUp(); }
  catch (e) { console.warn(e); if (!session.meta) noStorage(); }
}
claim(false);
