// The 3D panel beside the board: choose a solid, turn it, and join its points.
import {KINDS, SIZES, LIMITS, newFigure, change, picture, buildSolid, measure, placeOf, nameOf, freeName, without, planeOf, lookAtCut, measureCut, cleanFigure, sub, length, RAD} from './solid.js';
import {isRound, surfaceAt} from './round.js';
import {inside} from './edit.js';
import {FONT, realColour, inkFor, isDark} from './draw.js';
import {newId} from './lesson.js';
import {wheelZoom, zoomButtons} from './zoom.js';
import {$, t, el} from './dom.js';

const KEY = 'mathboard-solid-1', TAP = 6, NEAR = 15, SNAPS = [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4];
const VIEWS = {viewTurned: {yaw: 25, pitch: 18}, viewFront: {yaw: 0, pitch: 0}, viewTop: {yaw: 0, pitch: 90}, viewTextbook: {textbook: true}};
// Sizes of round solids are shown with π when that is exact.
const withPi = v => { const k = Math.round(v / Math.PI * 1000) / 1000; return Math.abs(k * Math.PI - v) < 1e-9 * Math.max(1, v) ? `= ${k === 1 ? '' : k}π ≈ ${Math.round(v * 100) / 100}` : neat(v); };
const neat = v => { const r = Math.round(v * 100) / 100; return `${Math.abs(r - v) < 1e-9 ? '=' : '≈'} ${r}`; };
const number = text => { const v = Number(String(text).trim().replace(',', '.').replace('−', '-')); return String(text).trim() && Number.isFinite(v) ? v : null; };

export class SolidPanel {
  // hooks: colour() gives the chosen pen colour, bg() the paper colour, changed() after opening or
  // closing, put(figure) places a drawing on the page, onPage(id) finds one there, update(id, figure).
  // from: the id of the drawing on the page that was opened here.
  constructor(hooks) {
    Object.assign(this, {hooks, figure: newFigure('cube'), past: [], picked: null, cutting: null, told: '', from: null, zoom: 1, wide: false, sizes: false, active: false, drag: null, frame: 0});
    this.box = $('solidPanel'); this.canvas = $('solidCanvas');
    try {
      const old = JSON.parse(localStorage.getItem(KEY));
      const figure = cleanFigure(old?.figure);
      if (figure) { picture(figure); Object.assign(this, {figure, wide: !!old.wide, sizes: !!old.sizes}); }
    } catch { this.figure = newFigure('cube'); }
    this.setup();
  }
  get open() { return !this.box.hidden; }
  toggle(open = !this.open) { this.box.hidden = !open; this.active = open; this.show(); this.hooks.changed(); }
  // Opens a drawing from the page, with the same view, points and cut.
  load({id, figure}) { this.cutting = null; if (this.open) this.past.push(this.figure); else this.past = []; Object.assign(this, {figure, from: id, picked: null, zoom: 1}); this.toggle(true); }
  pageChanged() { if (!this.open) return; $('solidUpdate').hidden = !this.hooks.onPage(this.from); this.drawSoon(); }
  keep() { try { localStorage.setItem(KEY, JSON.stringify({figure: this.figure, wide: this.wide, sizes: this.sizes})); } catch { /* it is only forgotten */ } }
  // Every change except turning and pulling apart can be undone.
  edit(figure, picked = null) { this.past.push(this.figure); if (this.past.length > 100) this.past.shift(); this.figure = figure; this.picked = picked; this.show(); }
  undo() { if (!this.past.length) return; this.figure = {...this.past.pop(), view: this.figure.view}; this.picked = null; this.show(); }
  // Pulling apart and hiding are ways of looking, like turning.
  setCut(how) { this.figure = {...this.figure, cut: {...this.figure.cut, ...how}}; this.picked = null; this.show(); }
  stopCutting() { if (!this.cutting) return false; this.cutting = null; this.told = ''; this.show(); return true; }
  look(view) { this.figure = {...this.figure, view}; this.zoom = 1; this.show(); }

  closer(k) { this.zoom = Math.max(0.3, Math.min(8, this.zoom * k)); this.drawSoon(); }

  /* ---------- the controls ---------- */
  setup() {
    $('solidPut').onclick = () => { this.from = this.hooks.put(this.figure); this.active = false; this.show(); };
    $('solidUpdate').onclick = () => { this.hooks.update(this.from, this.figure); this.active = false; this.show(); };
    $('solidClose').onclick = () => this.toggle(false);
    $('solidWide').onclick = () => { this.wide = !this.wide; this.show(); this.hooks.changed(); };
    $('solidKind').onchange = e => { this.cutting = null; this.edit({...newFigure(e.target.value), view: this.figure.view}); };
    $('solidUndo').onclick = () => this.undo();
    $('solidClear').onclick = () => { this.cutting = null; this.edit({...without(this.figure, 'cut'), points: [], lines: []}); };
    $('solidCut').onclick = () => { if (this.cutting) this.stopCutting(); else { this.told = ''; this.cutting = []; if (this.figure.cut) this.edit(without(this.figure, 'cut')); else { this.picked = null; this.show(); } } };
    $('cutApart').oninput = e => this.setCut({apart: Number(e.target.value)});
    $('cutUpper').onclick = () => this.setCut({hide: this.figure.cut.hide === 1 ? 0 : 1}); $('cutLower').onclick = () => this.setCut({hide: this.figure.cut.hide === -1 ? 0 : -1});
    $('cutLook').onclick = () => { this.setCut({hide: 1, apart: 0}); this.look(lookAtCut(planeOf(this.figure, buildSolid(this.figure)))); };
    $('cutRemove').onclick = () => this.edit(without(this.figure, 'cut'));
    $('solidHeight').onclick = () => this.addHeight(); $('solidRadius').onclick = () => this.addRadius(false); $('solidSlant').onclick = () => this.addRadius(true);
    $('solidSizes').onclick = () => { this.sizes = !this.sizes; this.show(); };
    for (const [id, view] of Object.entries(VIEWS)) $(id).onclick = () => this.look(view);
    this.box.addEventListener('pointerdown', () => { this.active = true; });
    const c = this.canvas;
    c.addEventListener('pointerdown', e => { if (e.button || this.drag) return; e.preventDefault(); document.activeElement?.blur?.(); c.setPointerCapture(e.pointerId); this.drag = {id: e.pointerId, x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY], turning: false}; });
    c.addEventListener('pointermove', e => this.turn(e));
    const up = e => { const d = this.drag; if (d?.id !== e.pointerId) return; this.drag = null; if (!d.turning && e.type === 'pointerup') { const r = c.getBoundingClientRect(); this.tap([e.clientX - r.left, e.clientY - r.top]); } else this.keep(); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { e.preventDefault(); this.closer(wheelZoom(e)); }, {passive: false});
    new ResizeObserver(() => this.draw()).observe(c.parentElement);
  }
  turn(e) {
    const d = this.drag;
    if (d?.id !== e.pointerId) return;
    if (!d.turning && Math.hypot(e.clientX - d.from[0], e.clientY - d.from[1]) < TAP) return;
    const {view} = this.figure, from = view.textbook ? {yaw: 20, pitch: 20} : view;
    d.turning = true;
    this.figure = {...this.figure, view: {yaw: (from.yaw - (e.clientX - d.x) * 0.5) % 360, pitch: Math.max(-90, Math.min(90, from.pitch + (e.clientY - d.y) * 0.5))}};
    d.x = e.clientX; d.y = e.clientY; this.drawSoon();
  }
  show() {
    if (!this.open) { this.keep(); return; }
    const {figure} = this;
    this.zooming?.box.remove(); this.zooming = zoomButtons(k => this.closer(k), () => { this.zoom = 1; this.drawSoon(); }); this.canvas.after(this.zooming.box);
    this.box.classList.toggle('wide', this.wide); $('solidWide').setAttribute('aria-pressed', this.wide);
    $('solidKind').replaceChildren(...KINDS.map(k => el('option', {value: k, textContent: t(k), selected: k === figure.kind})));
    $('solidInputs').replaceChildren(...SIZES[figure.kind].map(key => this.input(key)));
    $('solidUndo').disabled = !this.past.length; $('solidClear').disabled = !figure.points.length && !figure.lines.length && !figure.cut;
    $('solidHeight').hidden = !['pyramid', 'tetrahedron', 'cylinder', 'cone'].includes(figure.kind); $('solidRadius').hidden = !isRound(figure.kind); $('solidSlant').hidden = figure.kind !== 'cone'; $('solidSizes').setAttribute('aria-pressed', this.sizes);
    for (const [id, view] of Object.entries(VIEWS)) $(id).setAttribute('aria-pressed', JSON.stringify(view) === JSON.stringify(figure.view));
    if (this.cutting) { const solid = buildSolid(figure); this.cutting = this.cutting.filter(ref => placeOf(ref, figure, solid)); }
    const plane = planeOf(figure, buildSolid(figure));
    $('solidCut').setAttribute('aria-pressed', !!this.cutting); $('cutRow').hidden = !plane;
    if (plane) { $('cutApart').value = figure.cut.apart; $('cutUpper').setAttribute('aria-pressed', figure.cut.hide === 1); $('cutLower').setAttribute('aria-pressed', figure.cut.hide === -1); }
    $('solidUpdate').hidden = !this.hooks.onPage(this.from);
    this.showPicked(); this.draw(); this.keep();
  }
  input(key) {
    const name = {n: t('sidesN'), x: t('topX'), y: t('topY')}[key] ?? key, [low, high] = LIMITS[key];
    const box = el('input', {type: 'text', inputMode: 'decimal', id: `solid-${key}`, value: this.figure[key], autocomplete: 'off'});
    if (key === 'n') {
      const list = el('select', {id: 'solid-n', onchange: e => this.edit(change(this.figure, {n: Number(e.target.value)}))}, ...[3, 4, 5, 6, 7, 8].map(n => el('option', {value: n, textContent: n, selected: n === this.figure.n})));
      return el('label', {}, name, list);
    }
    const set = () => {
      const v = number(box.value);
      if (v === null || v < low || v > high) { box.value = this.figure[key]; return; }
      if (v !== this.figure[key]) this.edit(change(this.figure, {[key]: v}), this.picked);
    };
    box.onchange = set; box.onkeydown = e => { if (e.key === 'Enter') box.blur(); };
    return el('label', {}, name, box);
  }
  // What can be done with the picked point or line.
  showPicked() {
    const {figure, picked} = this, bar = $('solidPicked'), solid = buildSolid(figure), name = ref => nameOf(ref, figure, solid), all = [];
    const far = (a, b) => length(sub(placeOf(a, figure, solid), placeOf(b, figure, solid)));
    if (this.cutting) all.push(el('p', {textContent: this.told || `${t(solid.round ? 'cutRoundHelp' : 'cutHelp')} (${this.cutting.length}/3)`}));
    else if (picked?.ref) {
      const {ref} = picked, point = figure.points.find(p => p.id === ref);
      const box = el('input', {type: 'text', id: 'pointName', maxLength: 4, value: name(ref), autocomplete: 'off'});
      box.onchange = () => {
        const text = box.value.trim();
        if (text && text !== name(ref)) this.edit(point ? {...figure, points: figure.points.map(p => p === point ? {...p, name: text} : p)} : {...figure, names: {...figure.names, [ref[0] === 's' ? ref : ref.slice(1)]: text}}, picked);
      };
      box.onkeydown = e => { if (e.key === 'Enter') box.blur(); };
      all.push(el('label', {}, t('letter'), box));
      if (point?.on.edge) {
        const [a, b] = point.on.edge.map(i => name(`v${i}`)), ratio = el('input', {type: 'text', id: 'pointRatio', value: ratioOf(point.on.t), autocomplete: 'off'});
        ratio.onchange = () => {
          const m = ratio.value.split(':').map(number);
          if (m.length === 2 && m.every(v => v > 0)) this.edit({...figure, points: figure.points.map(p => p === point ? {...p, on: {...p.on, t: m[0] / (m[0] + m[1])}} : p)}, picked); else ratio.value = ratioOf(point.on.t);
        };
        ratio.onkeydown = box.onkeydown;
        all.push(el('label', {}, `${a}${name(ref)} : ${name(ref)}${b}`, ratio));
      }
      if (point?.on.side && point.on.side[1] > 0 && point.on.side[1] < 1) {
        const [angle, up] = point.on.side, ratio = el('input', {type: 'text', id: 'pointRatio', value: ratioOf(up), autocomplete: 'off'});
        ratio.onchange = () => { const m = ratio.value.split(':').map(number); if (m.length === 2 && m.every(v => v > 0)) this.edit({...figure, points: figure.points.map(p => p === point ? {...p, on: {side: [angle, m[0] / (m[0] + m[1])]}} : p)}, picked); else ratio.value = ratioOf(up); };
        ratio.onkeydown = box.onkeydown; all.push(el('label', {}, t('belowAbove'), ratio));
      }
      if (point) all.push(el('button', {textContent: t('remove'), onclick: () => this.remove()}));
      all.push(el('p', {textContent: t('solidSecond')}));
    } else if (picked?.line) {
      const line = figure.lines.find(l => l.id === picked.line);
      all.push(el('strong', {textContent: `${name(line.a)}${name(line.b)}${this.sizes ? ` ${neat(far(line.a, line.b))}` : ''}`}), el('button', {textContent: t('remove'), onclick: () => this.remove()}), el('p', {textContent: t('solidColour')}));
    } else if (picked?.cut) all.push(el('p', {textContent: t('cutColour')}));
    else all.push(el('p', {textContent: this.told || t(figure.cut && (figure.cut.apart || figure.cut.hide) ? 'cutTogether' : solid.round ? 'roundHelp' : 'solidHelp')}));
    bar.replaceChildren(...all);
    const {area, volume} = measure(solid), cut = measureCut(figure, solid), say = solid.round ? withPi : neat;
    $('solidNumbers').hidden = !this.sizes;
    $('solidNumbers').textContent = [`V ${say(volume)}`, `S ${say(area)}`, ...(figure.kind === 'cone' ? [`l ${neat(Math.hypot(figure.r, figure.h))}`] : []), ...(cut ? [`${t('cutArea')} ${say(cut.area)}`, `V₁ ${say(cut.volumes[0])}`, `V₂ ${say(cut.volumes[1])}`] : []), ...figure.lines.filter(l => placeOf(l.a, figure, solid) && placeOf(l.b, figure, solid)).map(l => `${name(l.a)}${name(l.b)} ${neat(far(l.a, l.b))}`)].map(s => s.replaceAll(' ', '\u00a0')).join('   ');
  }
  remove() {
    const {figure, picked} = this;
    if (picked?.line) this.edit({...figure, lines: figure.lines.filter(l => l.id !== picked.line)});
    else if (picked?.cut) this.edit(without(figure, 'cut'));
    else if (picked?.ref && !'vs'.includes(picked.ref[0])) this.edit(without(figure, picked.ref));
    else return false;
    return true;
  }
  // The colour buttons of the board also colour the picked line.
  recolour(color) {
    if (!this.open || !this.active) return false;
    if (this.picked?.cut) { this.edit({...this.figure, cut: {...this.figure.cut, color}}, this.picked); return true; }
    // Nothing is picked: the colour is for the next line, and the page stays as it is.
    if (!this.picked?.line) return true;
    this.edit({...this.figure, lines: this.figure.lines.map(l => l.id === this.picked.line ? {...l, color} : l)}, this.picked);
    return true;
  }
  addHeight() {
    const {figure} = this, solid = buildSolid(figure);
    if (solid.round) { this.joinUp('v1', 'v0', figure); return; }
    const top = `v${solid.top}`, straight = figure.kind === 'tetrahedron' || (!figure.x && !figure.y);
    let points = figure.points, foot = points.find(p => p.on.foot);
    if (!foot) { foot = {id: `p${newId()}`, name: freeName(figure, solid, straight ? 'OH' : 'H'), on: {foot: true}}; points = [...points, foot]; }
    if (figure.lines.some(l => l.a === top && l.b === foot.id)) return;
    const line = {id: newId(), a: top, b: foot.id, color: this.hooks.colour()};
    this.edit({...figure, points, lines: [...figure.lines, line]}, {line: line.id});
  }
  // A radius to the right of the picture, and for a cone also the slant height to the same point.
  addRadius(slant) {
    const {figure} = this, solid = buildSolid(figure), {right} = picture(figure).look, angle = (Math.round(Math.atan2(right[1], right[0]) / RAD) + 360) % 360, onRim = p => p.on.side?.[1] === 0 || p.on.ball?.[1] === 0;
    let {points} = figure, end = points.find(p => onRim(p) && figure.lines.some(l => ['v0', 'v1'].includes(l.a) && l.b === p.id)) ?? points.find(onRim);
    if (!end) { end = {id: `p${newId()}`, name: freeName(figure, solid), on: solid.h ? {side: [angle, 0]} : {ball: [angle, 0]}}; points = [...points, end]; }
    this.joinUp(slant ? 'v1' : 'v0', end.id, {...figure, points});
  }
  joinUp(a, b, figure) {
    const same = figure.lines.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a)), line = {id: newId(), a, b, color: this.hooks.colour()};
    if (same) { this.picked = {line: same.id}; this.show(); } else this.edit({...figure, lines: [...figure.lines, line]}, {line: line.id});
  }

  /* ---------- tapping on the drawing ---------- */
  screen([x, y]) { return [this.cx + x * this.k, this.cy - y * this.k]; }
  tap(p) {
    const {figure} = this, pic = picture(figure), away = q => Math.hypot(p[0] - q[0], p[1] - q[1]), {solid} = pic;
    // While the pieces are apart the solid can only be looked at.
    if (pic.split) { this.picked = null; this.show(); return; }
    // Among points at the same place, the one nearer to the viewer wins.
    const hit = pic.points.map(q => ({ref: q.ref, d: away(this.screen(q.at)), depth: q.depth})).filter(q => q.d < NEAR).sort((a, b) => Math.abs(a.d - b.d) > 3 ? a.d - b.d : b.depth - a.depth)[0];
    if (hit) { this.choose(hit.ref, figure); return; }
    const onLine = (a, b) => { const u = [b[0] - a[0], b[1] - a[1]], l = u[0] ** 2 + u[1] ** 2, k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / l)) : 0; return {t: k, d: away([a[0] + k * u[0], a[1] + k * u[1]]), long: Math.sqrt(l)}; };
    const at = ref => this.screen(pic.points.find(q => q.ref === ref).at), seen = new Map(pic.lines.filter(l => !l.hidden).map(l => [l.edge ?? l.line, true]));
    const near = [...solid.edges.map(e => ({e, ...onLine(at(`v${e.a}`), at(`v${e.b}`)), front: seen.has(e)})), ...figure.lines.filter(l => !this.cutting && pic.lines.some(q => q.line === l)).map(l => ({line: l, ...onLine(at(l.a), at(l.b)), front: true}))]
      .filter(q => q.d < NEAR * 0.7 && q.long > 24).sort((a, b) => Math.abs(a.d - b.d) > 2 ? a.d - b.d : b.front - a.front)[0];
    // Centres of faces are offered while a point waits for its partner.
    const centre = (this.picked?.ref || this.cutting) && this.centres(pic).map(q => ({...q, d: away(this.screen(q.at))})).filter(q => q.d < NEAR).sort((a, b) => a.d - b.d)[0];
    if (centre && (!near || centre.d <= near.d)) { this.addPoint(centre.on, 'O'); return; }
    if (near?.line) { this.picked = {line: near.line.id}; this.show(); return; }
    if (solid.round) { this.tapRound(p, pic); return; }
    if (near) {
      const snap = SNAPS.find((s, i) => Math.abs(s - near.t) * near.long < (i ? 8 : 14)), k = snap ?? Math.round(near.t * 1000) / 1000, edge = [near.e.a, near.e.b];
      const old = figure.points.find(q => q.on.edge?.join() === edge.join() && Math.abs(q.on.t - k) < 1e-6);
      if (old) this.choose(old.id, figure); else this.addPoint({edge, t: k});
      return;
    }
    this.picked = pic.ring.length && !this.cutting && inside(p, pic.ring.map(q => this.screen(q))) ? {cut: true} : null; this.show();
  }
  // On a round solid any place of its surface can hold a point.
  tapRound(p, pic) {
    const {figure} = this, old = figure.points.map(q => (q.on.side ?? q.on.ball)?.[0]).filter(a => a !== undefined), on = surfaceAt(pic.solid, pic.look, [(p[0] - this.cx) / this.k, (this.cy - p[1]) / this.k], NEAR * 0.7 / this.k, old);
    // A tap inside the shaded cut picks the cut, unless a point is awaited.
    const shaded = pic.ring.length && !this.cutting && !this.picked?.ref && inside(p, pic.ring.map(q => this.screen(q)));
    if (!on || shaded) { this.picked = shaded ? {cut: true} : null; this.show(); return; }
    const same = figure.points.find(q => JSON.stringify(q.on) === JSON.stringify(on));
    if (same) this.choose(same.id, figure); else this.addPoint(on);
  }
  // The third point makes the cut.
  addToCut(ref, figure) {
    this.told = '';
    if (this.cutting.includes(ref)) { this.cutting = this.cutting.filter(r => r !== ref); this.show(); return; }
    const next = [...this.cutting, ref], cut = {points: next, color: this.hooks.colour(), apart: 0, hide: 0};
    if (next.length < 3) { this.cutting = next; if (figure === this.figure) this.show(); else this.edit(figure); return; }
    if (!planeOf({...figure, cut}, buildSolid(figure))) { this.told = t('cutOneLine'); this.show(); return; }
    this.cutting = null;
    if (measureCut({...figure, cut}, buildSolid(figure))?.volumes.every(v => v > 1e-9)) this.edit({...figure, cut}, {cut: true});
    else { this.told = t('cutTouches'); this.edit({...figure, cut}); this.told = ''; }
  }
  centres(pic) {
    const taken = this.figure.points.map(p => JSON.stringify(p.on));
    return [...pic.faces.filter(f => !f.cut && !f.round).map(f => ({at: f.at, on: {face: f.k}})), ...(pic.solid.top === undefined && (!pic.solid.round || pic.solid.round === 'cylinder') ? [{at: pic.middle, on: {centre: true}}] : [])].filter(c => !taken.includes(JSON.stringify(c.on)));
  }
  addPoint(on, first) {
    const {figure} = this, point = {id: `p${newId()}`, name: freeName(figure, buildSolid(figure), first), on};
    this.choose(point.id, {...figure, points: [...figure.points, point]});
  }
  // A first point waits; a second one is joined to it.
  choose(ref, figure) {
    if (this.cutting) { this.addToCut(ref, figure); return; }
    const first = this.picked?.ref;
    if (first === ref) { this.picked = null; this.show(); return; }
    if (!first) { if (figure === this.figure) { this.picked = {ref}; this.show(); } else this.edit(figure, {ref}); return; }
    const same = figure.lines.find(l => (l.a === first && l.b === ref) || (l.a === ref && l.b === first));
    if (same) { this.picked = {line: same.id}; this.show(); return; }
    // An edge joined like this can be coloured: it gets a line of its own.
    const line = {id: newId(), a: first, b: ref, color: this.hooks.colour()};
    this.edit({...figure, lines: [...figure.lines, line]}, {line: line.id});
  }

  /* ---------- drawing ---------- */
  drawSoon() { this.frame ||= requestAnimationFrame(() => this.draw()); }
  draw() {
    cancelAnimationFrame(this.frame); this.frame = 0;
    if (!this.open) return;
    const c = this.canvas, ratio = devicePixelRatio || 1, w = c.parentElement.clientWidth, h = c.parentElement.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
    const ctx = c.getContext('2d'), {figure, picked} = this, bg = this.hooks.bg(), ink = inkFor(bg), pic = picture(figure), accent = isDark(bg) ? '#7fb0ff' : '#1d4ed8';
    Object.assign(this, {cx: w / 2, cy: h / 2, k: (Math.min(w, h) / 2 - 28) / pic.reach * this.zoom});
    this.zooming?.show(Math.abs(this.zoom - 1) > 1e-3);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const f of pic.faces) if (f.seen && !f.cut) { ctx.beginPath(); f.ring.forEach((p, i) => i ? ctx.lineTo(...this.screen(p)) : ctx.moveTo(...this.screen(p))); ctx.globalAlpha = 0.07; ctx.fillStyle = accent; ctx.fill(); ctx.globalAlpha = 1; }
    const cutColour = figure.cut && realColour(figure.cut.color, bg);
    for (const f of pic.faces) if (f.cut) { ctx.beginPath(); f.ring.forEach((p, i) => i ? ctx.lineTo(...this.screen(p)) : ctx.moveTo(...this.screen(p))); ctx.globalAlpha = !f.seen ? 0.1 : picked?.cut ? 0.45 : 0.28; ctx.fillStyle = cutColour; ctx.fill(); ctx.globalAlpha = 1; }
    for (const l of pic.lines) {
      const mine = l.line && picked?.line === l.line.id;
      ctx.beginPath(); (l.pts ?? [l.a, l.b]).forEach((p, i) => i ? ctx.lineTo(...this.screen(p)) : ctx.moveTo(...this.screen(p)));
      if (mine) { ctx.globalAlpha = 0.25; ctx.strokeStyle = accent; ctx.lineWidth = 11; ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.setLineDash(l.hidden ? [7, 7] : []); ctx.strokeStyle = l.cut ? cutColour : l.line ? realColour(l.line.color, bg) : ink; ctx.lineWidth = l.line || l.cut ? 2.8 : 2.2; ctx.stroke(); ctx.setLineDash([]);
    }
    const dot = (p, r, fill) => { ctx.beginPath(); ctx.arc(...this.screen(p), r, 0, 7); ctx.fillStyle = fill; ctx.fill(); };
    if ((picked?.ref || this.cutting) && !pic.split) for (const q of this.centres(pic)) { dot(q.at, 4.5, accent); dot(q.at, 2.8, bg); }
    ctx.font = `600 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const chosen = ref => picked?.ref === ref || this.cutting?.includes(ref);
    for (const q of pic.points) {
      const s = this.screen(q.at), m = this.screen(q.from), v = [s[0] - m[0], s[1] - m[1]], long = Math.hypot(...v), out = long < 8 ? [0.7, 0.7] : [v[0] / long, v[1] / long];
      if (chosen(q.ref)) dot(q.at, 8, accent);
      if (q.ref[0] !== 'v' || q.dot || chosen(q.ref)) dot(q.at, 3.6, chosen(q.ref) ? bg : ink);
      const at = [s[0] + out[0] * 19, s[1] + out[1] * 17];
      ctx.strokeStyle = bg; ctx.lineWidth = 4; ctx.strokeText(q.name, ...at); ctx.fillStyle = ink; ctx.fillText(q.name, ...at);
    }
  }
}
// Shows a place on an edge as a ratio: 1:2 when it is a simple one.
function ratioOf(k) {
  for (let n = 2; n <= 12; n++) { const m = Math.round(k * n); if (m > 0 && m < n && Math.abs(m / n - k) < 1e-9) return `${m}:${n - m}`; }
  return `${Math.round(k * 1000)}:${1000 - Math.round(k * 1000)}`;
}
