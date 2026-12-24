// The lesson: a list of pages, each with a list of objects, plus undo and redo.
// Pages and objects are never changed in place. Every edit makes new ones, so
// an undo step only has to remember the previous list.
// 1: pen strokes. 2: also exact shapes. 3: also marks, text, dashes and arrows.
// 4: also PDF pages and pictures. 5: also 3D solids and filled shapes.
// 6: also coordinate axes, arcs and round solids.
// 7: also graphs of functions.
// 8: also formulas, shaded areas and solids of revolution.
// 9: also arrows and moved planes on axes.
// 10: also dots and strips on axes.
// 11: also surfaces, level lines and regions.
// 12: also directions and curves of differential equations.
// 13: also surfaces given by an equation in x, y and z.
// 14: also graphs of equations and inequalities with x and y.
// 15: also letters and lengths that belong to a shape.
export const FORMAT = 15;
export const PAGE_W = 1600, PAGE_H = 900;
const LIMIT = 500;

let count = 0;
export const newId = () => `${Date.now().toString(36)}-${(count++).toString(36)}`;
export const newPage = paper => ({id: newId(), w: PAGE_W, h: PAGE_H, paper: {...paper}, objects: []});

// Pictures always lie under the ink.
export const layered = objects => [...objects.filter(o => o.type === 'image'), ...objects.filter(o => o.type !== 'image')];
// The files that some pages need.
export const filesOf = pages => [...new Set(pages.flatMap(p => [p.back?.file, ...p.objects.filter(o => o.type === 'image').map(o => o.file)]).filter(Boolean))];

export class Lesson {
  constructor(paper) {
    this.now = {pages: [newPage(paper)], cur: 0};
    this.past = []; this.future = []; this.onChange = () => {};
  }
  // Opens other pages in place of these. Undo starts again from here.
  load(pages, cur = 0) { this.now = {pages, cur}; this.past = []; this.future = []; this.onChange(); }
  get pages() { return this.now.pages; }
  get cur() { return this.now.cur; }
  get page() { return this.now.pages[this.now.cur]; }
  // Edits that share a mergeKey, such as one eraser drag, become one undo step.
  edit(pages, cur = this.cur, mergeKey = null) {
    const before = this.now, last = this.past.at(-1);
    this.now = {pages, cur};
    if (mergeKey && last?.mergeKey === mergeKey) last.after = this.now;
    else { this.past.push({before, after: this.now, mergeKey}); if (this.past.length > LIMIT) this.past.shift(); }
    this.future = [];
    this.onChange();
  }
  editPage(change, mergeKey) {
    this.edit(this.pages.map((p, i) => i === this.cur ? {...p, ...change} : p), this.cur, mergeKey);
  }
  addObject(object) { this.editPage({objects: [...this.page.objects, object]}); }
  // Takes some objects away and puts new ones on top, as one step.
  swapObjects(ids, objects, mergeKey) { this.editPage({objects: layered([...this.page.objects.filter(o => !ids.has(o.id)), ...objects])}, mergeKey); }
  removeObjects(ids, mergeKey) { this.editPage({objects: this.page.objects.filter(o => !ids.has(o.id))}, mergeKey); }
  setPaper(change, mergeKey) { this.editPage({paper: {...this.page.paper, ...change}}, mergeKey); }
  // A theme changes every page of the lesson, but not PDF pages: they have a paper of their own.
  themePaper(paper) { this.edit(this.pages.map(p => p.back ? p : {...p, paper: {...paper}})); }
  paperOnAll() { const {paper} = this.page; this.edit(this.pages.map(p => ({...p, paper: {...paper}}))); }
  // After a PDF page, a new page looks like the lesson's own paper again.
  addPage() { this.insert(newPage((this.page.back && this.pages.findLast(p => !p.back) || this.page).paper)); }
  // Adds pages after this one. A lesson with one empty page starts with them.
  insertPages(pages) {
    const {page} = this, empty = this.pages.length === 1 && !page.objects.length && !page.back;
    if (empty) this.edit(pages, 0); else this.edit(this.pages.toSpliced(this.cur + 1, 0, ...pages), this.cur + 1);
  }
  copyPage() { this.insert({...this.page, id: newId()}); }
  insert(page) { this.edit(this.pages.toSpliced(this.cur + 1, 0, page), this.cur + 1); }
  deletePage() {
    if (this.pages.length < 2) return;
    this.edit(this.pages.toSpliced(this.cur, 1), Math.min(this.cur, this.pages.length - 2));
  }
  movePage(step) {
    const to = this.cur + step;
    if (to < 0 || to >= this.pages.length) return;
    this.edit(this.pages.toSpliced(this.cur, 1).toSpliced(to, 0, this.page), to);
  }
  go(index) {
    if (index < 0 || index >= this.pages.length || index === this.cur) return;
    this.now = {...this.now, cur: index};
    this.onChange();
  }
  undo() { const step = this.past.pop(); if (!step) return; this.future.push(step); this.now = step.before; this.onChange(); }
  redo() { const step = this.future.pop(); if (!step) return; this.past.push(step); this.now = step.after; this.onChange(); }
}
