// The selection: what is picked, its handles, and dragging it about.
import {dist} from './recognise.js';
import {followers, carried} from './follow.js';
import {shift, turnAndResize, transform, objectAt, inLoop, boxAround, snapPoint, level, linesOf} from './edit.js';

const REACH = 9, HANDLE = 13, GAP = 16, START = 4; // all in screen pixels
export const onSquares = (o, gap) => ({...o, x: Math.round(o.x / gap) * gap, y: Math.round(o.y / gap) * gap});
export class Selection {
  // follows: whether marks and letters go along with their shape.
  constructor(lesson, follows = () => true) { this.lesson = lesson; this.follows = follows; this.ids = new Set(); this.page = null; }
  belongings() {
    const {objects: all} = this.lesson.page, key = [...this.ids].join();
    if (this.known?.all !== all || this.known.key !== key) this.known = {all, key, plan: followers(this.objects, all)};
    if (this.follows()) return this.known.plan;
    // Automatic letters and lengths always stay with their shape.
    const labels = this.known.plan.labels.filter(l => l.objects[0].label); return labels.length ? {...this.known.plan, marks: [], labels, objects: labels.flatMap(l => l.objects)} : null;
  }
  // Changes the shape or place of what is picked; what belongs to it goes along.
  reshape(objects, mergeKey, by) { const plan = this.belongings(); this.replace(plan ? [...objects, ...carried(plan, objects, by)] : objects, mergeKey); }
  hidden(drag) { return new Set([...this.ids, ...(drag.along ?? []).map(o => o.id)]); }
  get objects() { return this.lesson.page.id === this.page ? this.lesson.page.objects.filter(o => this.ids.has(o.id)) : []; }
  pick(objects) { this.ids = new Set(objects.map(o => o.id)); this.page = this.lesson.page.id; }
  clear() { this.ids.clear(); }
  others() { return this.lesson.page.objects.filter(o => !this.ids.has(o.id)).flatMap(linesOf); }
  replace(objects, mergeKey) { const by = new Map(objects.map(o => [o.id, o])); this.lesson.editPage({objects: this.lesson.page.objects.map(o => by.get(o.id) ?? o)}, mergeKey); }

  handles(z, objects = this.objects) {
    const b = boxAround(objects);
    if (!b || objects.some(o => o.locked)) return [];
    const only = objects.length === 1 && objects[0], corners = only?.type === 'shape' && only.pts?.length <= 12 ? only.pts.map((at, i) => ({kind: 'corner', i, at})) : [];
    return [...corners, {kind: 'size', at: [b.x1 + GAP / z, b.y1 + GAP / z]}, ...(objects.every(o => ['axes', 'space'].includes(o.type)) ? [] : [{kind: 'turn', at: [(b.x0 + b.x1) / 2, b.y0 - 2 * GAP / z]}])];
  }
  // The pen goes down. Gives the drag that starts here.
  begin(p, z, adding) {
    const {objects} = this, box = boxAround(objects), all = this.lesson.page.objects;
    const handle = this.handles(z).filter(h => dist(h.at, p) < HANDLE / z).sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
    if (handle && !adding) return {...handle, start: p, box, from: objects};
    const pad = GAP / 2 / z, within = box && !objects.some(o => o.locked) && p[0] > box.x0 - pad && p[0] < box.x1 + pad && p[1] > box.y0 - pad && p[1] < box.y1 + pad;
    if (within && !adding) return {kind: 'move', start: p, from: objects, again: true};
    const hit = objectAt(all, p, REACH / z);
    // A locked picture stays where it is: a tap picks it, a drag draws a loop on it.
    if (!hit || hit.locked) { if (!adding) this.clear(); return {kind: 'loop', start: p, loop: [p], adding, locked: hit}; }
    if (adding) this.pick(this.ids.has(hit.id) ? objects.filter(o => o !== hit) : [...objects, hit]); else this.pick([hit]);
    return {kind: 'move', start: p, from: this.objects};
  }
  move(drag, p, z) {
    if (drag.kind === 'loop') { drag.loop.push(p); return; }
    if (!drag.shown && dist(p, drag.start) < START / z) return;
    const by = drag.kind === 'corner' ? null : this.movement(drag, p);
    drag.shown = by ? drag.from.map(o => transform(o, by)) : [this.withCorner(drag, p, z)];
    // Axes keep to the squares of the paper.
    const {paper, back} = this.lesson.page, [only] = drag.shown;
    if (drag.kind === 'move' && drag.shown.length === 1 && only.type === 'axes' && !back && ['squares', 'dots'].includes(paper.style)) drag.shown = [onSquares(only, paper.gap)];
    const plan = this.belongings(); drag.along = plan ? carried(plan, drag.shown, only.type === 'axes' && drag.shown.length === 1 ? shift(drag.shown[0].x - drag.from[0].x, drag.shown[0].y - drag.from[0].y) : by) : [];
  }
  movement({kind, start, box}, p) {
    if (kind === 'move') return shift(p[0] - start[0], p[1] - start[1]);
    if (kind === 'turn') {
      const c = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2], angle = Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(start[1] - c[1], start[0] - c[0]);
      const step = Math.PI / 12, whole = Math.round(angle / step) * step;
      return turnAndResize(c, Math.abs(angle - whole) < 0.05 ? whole : angle, 1);
    }
    const v = [start[0] - box.x0, start[1] - box.y0];
    return turnAndResize([box.x0, box.y0], 0, Math.max(0.1, Math.min(20, ((p[0] - box.x0) * v[0] + (p[1] - box.y0) * v[1]) / (v[0] ** 2 + v[1] ** 2))));
  }
  withCorner({from: [o], i, start}, p, z) {
    const free = [o.pts[i][0] + p[0] - start[0], o.pts[i][1] + p[1] - start[1]];
    let to = snapPoint(free, this.others(), 12 / z);
    if (to === free && o.kind === 'line') to = level(free, o.pts[1 - i]);
    const name = o.kind === 'polygon' ? {3: 'triangle', 4: 'quadrilateral'}[o.pts.length] ?? 'polygon' : o.name;
    return {...o, name, pts: o.pts.with(i, to)};
  }
  finish(drag, z) {
    if (drag.shown) { this.replace([...drag.shown, ...drag.along]); return; }
    if (drag.kind === 'loop') {
      const small = drag.loop.every(p => dist(p, drag.start) < START / z), found = small ? (drag.locked && !drag.adding ? [drag.locked] : []) : inLoop(this.lesson.page.objects, drag.loop);
      this.pick(drag.adding ? [...this.objects, ...found] : found);
    } else if (drag.again) {
      // A tap inside the selection picks the one thing under the pen.
      const hit = objectAt(this.lesson.page.objects, drag.start, REACH / z);
      this.pick(hit ? [hit] : []);
    }
  }
  draw(ctx, z, drag, accent) {
    const px = 1 / z;
    ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = 1.5 * px; ctx.lineJoin = 'round';
    if (drag?.kind === 'loop') {
      ctx.setLineDash([6 * px, 5 * px]); ctx.beginPath(); drag.loop.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.stroke();
    }
    const objects = drag?.shown ?? this.objects, b = boxAround(objects), pad = GAP / 2 * px;
    // A thin line under every letter that will go along.
    if (!drag && b && !objects.some(o => o.locked)) for (const {x0, y1, x1} of (this.belongings()?.labels ?? []).map(l => l.box)) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(x0 - 2 * px, y1 + 4 * px); ctx.lineTo(x1 + 2 * px, y1 + 4 * px); ctx.stroke(); ctx.globalAlpha = 1; }
    if (b) {
      ctx.setLineDash([5 * px, 4 * px]); ctx.strokeRect(b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad); ctx.setLineDash([]);
      if (!drag || drag.kind === 'loop') for (const {kind, at: [x, y]} of this.handles(z)) {
        const r = 6 * px; ctx.beginPath();
        if (kind === 'size') ctx.rect(x - r, y - r, 2 * r, 2 * r); else ctx.arc(x, y, r, 0, 7);
        ctx.fillStyle = kind === 'corner' ? '#fff' : accent; ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }
}
export function copies(objects, by, newId) { const ids = new Map(objects.map(o => [o.id, newId()])); return objects.map(o => ({...transform(o, shift(by, by)), id: ids.get(o.id), ...(o.of && {of: ids.get(o.of) ?? o.of})})); }
