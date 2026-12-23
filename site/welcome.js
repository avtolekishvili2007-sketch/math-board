// The two things to try on the front page. They use the board's own code.
import {recognise} from '../js/recognise.js';
import {drawObject, drawStroke} from '../js/draw.js';
import {picture} from '../js/solid.js';
import {lang} from './site.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, BG = '#ffffff';
const NAMES = {
  parallelogram: ['Parallelogram', 'პარალელოგრამი'], rectangle: ['Rectangle', 'მართკუთხედი'], rhombus: ['Rhombus', 'რომბი'], square: ['Square', 'კვადრატი'], trapezium: ['Trapezium', 'ტრაპეცია'],
  isoTrapezium: ['Isosceles trapezium', 'ტოლფერდა ტრაპეცია'], quadrilateral: ['Quadrilateral', 'ოთხკუთხედი'], triangle: ['Triangle', 'სამკუთხედი'], isosceles: ['Isosceles triangle', 'ტოლფერდა სამკუთხედი'],
  equilateral: ['Equilateral triangle', 'ტოლგვერდა სამკუთხედი'], right: ['Right triangle', 'მართკუთხა სამკუთხედი'], rightIsosceles: ['Right isosceles triangle', 'მართკუთხა ტოლფერდა სამკუთხედი'],
  polygon: ['Polygon', 'მრავალკუთხედი'], regular: ['Regular polygon', 'წესიერი მრავალკუთხედი'], circle: ['Circle', 'წრეწირი'], ellipse: ['Ellipse', 'ელიფსი'], line: ['Straight line', 'მონაკვეთი'], arc: ['Arc', 'რკალი'], path: ['Broken line', 'ტეხილი'],
  none: ['Not a clear shape. Try again.', 'ფიგურა ვერ ამოვიცანი. სცადეთ კიდევ.']
};
const say = name => NAMES[name]?.[lang() === 'ka' ? 1 : 0] ?? '';

// Keeps a canvas as sharp as the screen and gives its size in CSS pixels.
function sized(canvas) {
  const ratio = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, W = Math.round(w * ratio), H = Math.round(h * ratio);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
  return {ctx, w, h};
}

// Draw a rough shape: the lines straighten themselves.
{
  const canvas = $('drawCanvas'), COLOURS = ['#1d4ed8', '#d62839', '#15803d', '#111827'];
  let done = [], points = null, fade = null, name = '', count = 0, demo = true, frame = 0, pen = null;
  const stroke = () => ({points, size: 5, color: COLOURS[count % COLOURS.length], pressure: false, tool: 'pen'});
  function paint(now = performance.now()) {
    frame = 0;
    const {ctx} = sized(canvas);
    for (const s of done) drawObject(ctx, s, BG);
    if (fade) {
      const k = Math.min(1, (now - fade.start) / 380);
      ctx.save(); ctx.globalAlpha = 1; drawObject(ctx, fade.shape, BG); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.lineWidth = 4; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = fade.shape.color; ctx.globalAlpha = 0.45 * (1 - k);
      fade.rough.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore();
      if (k < 1) soon(); else { done.push(fade.shape); fade = null; }
    }
    if (points?.length) drawStroke(ctx, stroke(), BG, false);
  }
  const soon = () => { frame ||= requestAnimationFrame(paint); };
  const label = () => { $('drawResult').textContent = say(name); };
  function finish() {
    const found = points.length > 3 && recognise(points), rough = points, color = stroke().color;
    points = null;
    if (fade) { done.push(fade.shape); fade = null; }
    if (found) { fade = {rough, start: calm ? -1e9 : performance.now(), shape: {type: 'shape', ...found.shape, size: 5, color}}; name = found.shape.name; count++; }
    else name = 'none';
    done = done.slice(-6); label(); soon();
  }
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pressure || 0.5]; };
  function clear() { done = []; points = fade = null; name = ''; count = 0; label(); soon(); }
  canvas.onpointerdown = e => {
    if (pen !== null || e.button) return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId); pen = e.pointerId;
    if (demo) { demo = false; clear(); }
    $('drawHint').hidden = true; points = [at(e)]; soon();
  };
  canvas.onpointermove = e => { if (e.pointerId !== pen) return; const all = e.getCoalescedEvents?.() ?? []; for (const q of all.length ? all : [e]) points.push(at(q)); soon(); };
  canvas.onpointerup = e => { if (e.pointerId !== pen) return; pen = null; finish(); };
  canvas.onpointercancel = e => { if (e.pointerId !== pen) return; pen = null; points = null; soon(); };
  $('drawClear').onclick = () => { demo = false; clear(); $('drawHint').hidden = false; };
  addEventListener('langchange', label);
  new ResizeObserver(() => paint()).observe(canvas);

  // First the page shows by itself what happens to a shaky parallelogram.
  const {w, h} = sized(canvas), corners = [[0.2, 0.74], [0.68, 0.72], [0.83, 0.3], [0.33, 0.315], [0.205, 0.725]], shaky = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 26; k++) {
    const [a, b] = [corners[i], corners[i + 1]], u = k / 26, n = i * 26 + k;
    shaky.push([(a[0] + (b[0] - a[0]) * u) * w + Math.sin(n / 3.1) * 3.4, (a[1] + (b[1] - a[1]) * u) * h + Math.cos(n / 4.3) * 3.4, 0.5]);
  }
  if (calm) { points = shaky; finish(); } else {
    let start = 0;
    const step = now => {
      if (!demo) return;
      start ||= now + 500;
      const n = Math.round(Math.max(0, now - start) / 1500 * shaky.length);
      points = shaky.slice(0, n); paint(now);
      if (n < shaky.length) requestAnimationFrame(step); else finish();
    };
    requestAnimationFrame(step);
  }
}

// A solid with a cut, to turn by hand.
{
  const canvas = $('turnCanvas'), mid = (id, name, a, b) => ({id, name, on: {edge: [a, b], t: 0.5}});
  const base = {n: 4, a: 4, b: 3, h: 5, r: 3, x: 0, y: 0, names: {}, lines: [], view: {yaw: 25, pitch: 18}}, cut = points => ({points, color: '#1d4ed8', apart: 0, hide: 0});
  const FIGURES = {
    cube: {...base, kind: 'cube', points: [mid('k', 'K', 0, 1), mid('l', 'L', 1, 2), mid('m', 'M', 2, 6)], cut: cut(['k', 'l', 'm'])},
    pyramid: {...base, kind: 'pyramid', points: [mid('k', 'K', 1, 4), mid('l', 'L', 3, 4)], cut: cut(['v0', 'k', 'l'])},
    prism: {...base, kind: 'prism', n: 3, points: [mid('k', 'K', 0, 1), mid('l', 'L', 1, 2)], cut: cut(['k', 'l', 'v3'])}
  };
  let kind = 'cube', yaw = 25, pitch = 18, apart = 0, held = null, frame = 0;
  function paint() {
    frame = 0;
    const {ctx, w, h} = sized(canvas), f = FIGURES[kind], figure = {...f, view: {yaw, pitch}, cut: {...f.cut, apart}};
    // The size is taken from the whole solid, so it doesn't jump when the parts move away.
    const whole = picture({...f, cut: null}).reach, scale = (Math.min(w, h) / 2 - 34) / whole / (1 + 0.3 * apart);
    drawObject(ctx, {type: 'solid', figure, x: w / 2, y: h / 2, scale, angle: 0, size: 2.4, color: 'ink'}, BG);
  }
  const soon = () => { frame ||= requestAnimationFrame(paint); }, turnBy = (x, y) => { yaw = (yaw + x) % 360; pitch = Math.max(-89, Math.min(89, pitch + y)); soon(); };
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY]; };
  canvas.onpointermove = e => { if (!held) return; turnBy((held[0] - e.clientX) * 0.5, (e.clientY - held[1]) * 0.5); held = [e.clientX, e.clientY]; };
  canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
  canvas.onkeydown = e => { const by = {ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6]}[e.key]; if (by) { e.preventDefault(); turnBy(...by); } };
  for (const b of document.querySelectorAll('[data-solid]')) b.onclick = () => {
    kind = b.dataset.solid; soon();
    for (const o of document.querySelectorAll('[data-solid]')) o.setAttribute('aria-pressed', o === b);
  };
  $('apart').oninput = e => { apart = Number(e.target.value); soon(); };
  new ResizeObserver(() => paint()).observe(canvas);
}
