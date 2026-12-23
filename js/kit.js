// The instruments on screen: switching them on, holding them with the pen, and their small bar.
import {newKit, holdAt, dragTo, drawKit, angleParts, arcFrom, armTo} from './instruments.js';
import {linesOf} from './edit.js';
import {dist} from './recognise.js';
import {readNumber} from './axes.js';
import {FONT, bgOf, isDark} from './draw.js';
import {$, t, el, tip} from './dom.js';

export class Kit {
  // hooks: middle() of the screen in page units, line(from, to) makes the chosen kind of line,
  // look() gives colour and size, add(objects) puts them on the page as one step, changed().
  constructor({view, lesson, hooks}) { Object.assign(this, {view, lesson, hooks, all: newKit(), hold: null, frame: 0}); this.canvas = $('kit'); }
  get shapes() { return this.lesson.page.objects.flatMap(linesOf); }
  toggle(name) {
    const old = this.all[name], {w, h, paper, back} = this.lesson.page, unit = back || paper.style === 'blank' ? Math.min(w, h) * 40 / 900 : paper.gap;
    if (old.on) this.all[name] = {...old, on: false};
    else {
      const [x, y] = this.hooks.middle(), big = Math.min(w, h) / 900;
      this.all[name] = name === 'ruler' ? {on: true, angle: 0, unit, count: Math.max(5, Math.min(40, Math.round(640 * big / unit))), x: x - 320 * big, y: y + 60 * big}
        : name === 'protractor' ? {on: true, angle: 0, arm: old.arm, r: 250 * big, x, y: y + 90 * big} : {on: true, angle: 0, unit, r: unit * 3, x, y};
    }
    this.show(); this.hooks.changed();
  }
  over(p, tool) { return !!holdAt(this.all, p, this.view.z, tool); }
  // The pen goes down. Gives true when it took hold of an instrument.
  begin(p, tool) {
    const found = holdAt(this.all, p, this.view.z, tool);
    if (found) { const was = this.all[found.name]; this.hold = {...found, start: p, was, shapes: this.shapes}; this.move(p); }
    return !!found;
  }
  // Gives the object being drawn, if there is one.
  move(p) {
    const {hold} = this, {name, part, was} = hold;
    // The pen may go down a little beside a handle; that alone moves nothing.
    if (!hold.moved && dist(p, hold.start) < 3 / this.view.z && part !== 'edge') return null;
    hold.moved = true;
    this.all[name] = dragTo(this.all[name], hold, p, hold.shapes, this.view.z); this.drawSoon();
    if (part === 'edge') return dist(hold.from, hold.to) * this.view.z > 5 ? this.hooks.line(hold.from, hold.to) : null;
    if (part === 'draw') return Math.abs(hold.sweep) > 0.02 ? {...this.hooks.look(), ...arcFrom(was, was.angle, hold.sweep)} : null;
    return null;
  }
  end() { this.hold = null; this.show(); }
  // With the Lines tool, a line from the middle of the protractor keeps to whole degrees.
  ray(from, to) {
    const o = this.all.protractor;
    if (!o.on || dist(from, [o.x, o.y]) > 16 / this.view.z) return null;
    const arm = armTo(o, to, this.shapes), long = dist(to, [o.x, o.y]), a = o.angle - arm * Math.PI / 180;
    this.all.protractor = {...o, arm}; this.drawSoon();
    return [[o.x, o.y], [o.x + long * Math.cos(a), o.y + long * Math.sin(a)]];
  }
  show() {
    const bar = $('kitBar'), {ruler, protractor, compass} = this.all, groups = [], close = name => tip(el('button', {className: 'icon', textContent: '×', onclick: () => this.toggle(name)}), `${t('close')}: ${t(name)}`);
    const group = (name, ...items) => groups.push(el('div', {className: 'row'}, el('strong', {textContent: t(name)}), ...items, close(name)));
    // One unit of the ruler and the compass is one square of the paper, or two.
    const units = o => { const {paper, back} = this.lesson.page; if (back || paper.style === 'blank') return []; const two = Math.abs(o.unit - 2 * paper.gap) < 1e-6; return [el('button', {textContent: t(two ? 'twoSquares' : 'oneSquare'), title: t('unitTip'), onclick: () => this.setUnit(two ? paper.gap : 2 * paper.gap)})]; };
    if (ruler.on) group('ruler', ...units(ruler));
    if (protractor.on) group('protractor', el('button', {textContent: t('drawAngle'), onclick: () => this.drawAngle()}));
    if (compass.on) {
      const box = el('input', {type: 'text', inputMode: 'decimal', id: 'compassR', autocomplete: 'off', value: Math.round(compass.r / compass.unit * 100) / 100});
      box.onchange = () => { const v = readNumber(box.value); if (v > 0 && v <= 100) this.all.compass = {...this.all.compass, r: v * compass.unit}; this.show(); };
      box.onkeydown = e => { if (e.key === 'Enter') box.blur(); };
      group('compass', el('label', {}, t('radius'), box), ...(ruler.on ? [] : units(compass)), el('button', {textContent: t('fullCircle'), onclick: () => this.hooks.add([{...this.hooks.look(), ...arcFrom(this.all.compass, 0, 2 * Math.PI)}])}));
    }
    bar.replaceChildren(...groups); bar.hidden = !groups.length;
    this.drawSoon();
  }
  setUnit(unit) {
    const {ruler, compass} = this.all;
    this.all = {...this.all, ruler: {...ruler, unit, count: Math.max(3, Math.round(ruler.unit * ruler.count / unit))}, compass: {...compass, unit}}; this.show();
  }
  drawAngle() { const {lines, mark} = angleParts(this.all.protractor), look = this.hooks.look(); this.hooks.add([...lines.map(l => ({...look, ...l})), ...(mark ? [{...look, ...mark, type: 'mark', size: Math.max(2, look.size * 0.6)}] : [])]); }
  drawSoon() { this.frame ||= requestAnimationFrame(() => this.draw()); }
  draw() {
    cancelAnimationFrame(this.frame); this.frame = 0;
    const c = this.canvas, k = devicePixelRatio || 1, {view} = this, any = Object.values(this.all).some(o => o.on), ctx = c.getContext('2d');
    c.hidden = !any;
    if (!any) return;
    const w = Math.round(c.parentElement.clientWidth * k), h = Math.round(c.parentElement.clientHeight * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.setTransform(k * view.z, 0, 0, k * view.z, k * view.x, k * view.y);
    const dark = isDark(bgOf(this.lesson.page)); drawKit(ctx, this.all, view.z, dark, dark ? '#4f8df9' : '#1d4ed8', this.hold, FONT);
  }
}
