// The lesson that is open now: saves it by itself and switches between lessons.
import * as store from './store.js';
import {FORMAT, newId, newPage, filesOf} from './lesson.js';

const WAIT = 800, LONGEST_WAIT = 5000, RETRY = 4000;
const LAST = 'mathboard-last-lesson';

export class Session {
  // busy() says whether the pen is down. onState(state) hears 'saving', 'saved' or 'failed'.
  constructor(lesson, {busy, onState}) {
    Object.assign(this, {lesson, busy, onState, meta: null, stored: new Map(), storedPages: null, storedCur: 0, timer: 0, since: 0, chain: Promise.resolve(), stopped: false, failed: false});
  }
  get dirty() { return !!this.meta && (this.lesson.pages !== this.storedPages || this.lesson.cur !== this.storedCur); }

  // Called after every change. Saves soon, but not in the middle of a stroke.
  touch() {
    if (!this.dirty || this.stopped) return;
    if (this.lesson.pages !== this.storedPages) this.onState('saving');
    this.since ||= Date.now();
    if (!this.timer) this.timer = setTimeout(() => this.tick(), WAIT);
  }
  tick() {
    this.timer = 0;
    if (this.busy() && Date.now() - this.since < LONGEST_WAIT) { this.timer = setTimeout(() => this.tick(), 200); return; }
    this.flush().catch(() => {});
  }
  // Saves now. Saves run one after another, never at the same time.
  flush() { return this.chain = this.chain.catch(() => {}).then(() => this.write()); }
  async write() {
    clearTimeout(this.timer); this.timer = 0;
    if (!this.dirty || this.stopped) return;
    const {pages, cur} = this.lesson.now, id = this.meta.id, changedPages = pages !== this.storedPages;
    this.since = 0;
    const changed = pages.filter(p => this.stored.get(p.id) !== p), keep = new Set(pages.map(p => p.id));
    const removed = [...this.stored.keys()].filter(pid => !keep.has(pid));
    const meta = {...this.meta, cur, pages: pages.map(p => p.id), files: filesOf(pages), format: FORMAT, ...(changedPages && {updated: Date.now(), rev: this.meta.rev + 1})};
    try { await store.writeLesson(meta, changed, removed); }
    catch (error) {
      console.warn('Saving failed', error);
      this.failed = true; this.onState('failed');
      if (!this.stopped) this.timer = setTimeout(() => this.tick(), RETRY);
      throw error;
    }
    this.failed = false;
    // The name or the backup mark may have changed while the save was running.
    if (this.meta.id === id) this.meta = {...this.meta, cur, pages: meta.pages, updated: meta.updated, rev: meta.rev};
    this.stored = new Map(pages.map(p => [p.id, p])); this.storedPages = pages; this.storedCur = cur;
    if (this.lesson.pages === pages) this.onState('saved'); else this.touch();
  }
  async change(change) {
    this.meta = {...this.meta, ...change};
    await (this.chain = this.chain.catch(() => {}).then(() => store.changeMeta(this.meta.id, change)));
  }
  adopt(meta, pages) {
    this.meta = meta; this.lesson.load(pages, Math.min(meta.cur ?? 0, pages.length - 1));
    this.stored = new Map(pages.map(p => [p.id, p])); this.storedPages = this.lesson.pages; this.storedCur = this.lesson.cur; this.since = 0;
    try { localStorage.setItem(LAST, meta.id); } catch { /* opens the newest lesson next time */ }
    this.onState('saved');
  }
  async open(id) {
    await this.flush();
    const found = await store.readLesson(id);
    if (!found?.pages.length) return false;
    this.adopt(found.meta, found.pages);
    return true;
  }
  async create(name, paper, more) {
    await this.flush();
    const pages = [newPage(paper)], meta = freshMeta(name, pages, more);
    await store.writeLesson(meta, pages);
    this.adopt(meta, pages);
  }
  async start(name, paper) {
    const all = (await store.listLessons()).filter(l => !l.deleted).sort((a, b) => b.updated - a.updated);
    let last = null;
    try { last = localStorage.getItem(LAST); } catch { /* fine */ }
    for (const l of [...all.filter(l => l.id === last), ...all.filter(l => l.id !== last)]) if (await this.open(l.id)) return;
    await this.create(name, paper);
  }
}
export function freshMeta(name, pages, more = {}) {
  const now = Date.now();
  return {id: newId(), name, created: now, updated: now, rev: 0, backupRev: 0, cur: 0, format: FORMAT, deleted: 0, pages: pages.map(p => p.id), files: filesOf(pages), ...more};
}
