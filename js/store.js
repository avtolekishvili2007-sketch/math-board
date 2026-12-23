// Keeps lessons in the browser's own database (IndexedDB).
// 'lessons' holds one small record per lesson; 'pages' holds each page on its
// own, so saving after a stroke only rewrites the page that changed. 'files'
// holds PDFs and pictures.
import {filesOf} from './lesson.js';
const NAME = 'mathboard', VERSION = 2;
let opening = null;

function openDb() {
  return opening ??= new Promise((done, fail) => {
    const ask = indexedDB.open(NAME, VERSION);
    ask.onupgradeneeded = () => {
      const db = ask.result;
      if (!db.objectStoreNames.contains('lessons')) db.createObjectStore('lessons', {keyPath: 'id'});
      if (!db.objectStoreNames.contains('pages')) db.createObjectStore('pages', {keyPath: ['lesson', 'id']});
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', {keyPath: 'id'});
    };
    ask.onsuccess = () => {
      const db = ask.result;
      const forget = () => { opening = null; };
      db.onclose = forget;
      db.onversionchange = () => { db.close(); forget(); };
      done(db);
    };
    ask.onerror = () => { opening = null; fail(ask.error); };
  });
}
// Runs work in one transaction: either all of it is stored, or none of it.
async function transact(mode, work, names = ['lessons', 'pages']) {
  const db = await openDb();
  return new Promise((done, fail) => {
    const tx = db.transaction(names, mode, {durability: 'strict'});
    let result;
    tx.oncomplete = () => done(result);
    tx.onerror = tx.onabort = () => fail(tx.error ?? new Error('The browser stopped the save'));
    work(...names.map(n => tx.objectStore(n)), value => { result = value; });
  });
}
const ofLesson = id => IDBKeyRange.bound([id], [id, []]);

// Strokes are stored as compact number lists, which is much faster to save.
const packed = new WeakMap();
function packObject(o) {
  if (o.type !== 'stroke') return o;
  let p = packed.get(o);
  if (!p) packed.set(o, p = {...o, points: Float32Array.from(o.points.flat())});
  return p;
}
function unpackObject(o) {
  if (o.type !== 'stroke') return o;
  const points = [], f = o.points;
  for (let i = 0; i < f.length; i += 3) points.push([Math.round(f[i] * 20) / 20, Math.round(f[i + 1] * 20) / 20, Math.round(f[i + 2] * 100) / 100]);
  return {...o, points};
}

export const listLessons = () => transact('readonly', (lessons, pages, give) => { const ask = lessons.getAll(); ask.onsuccess = () => give(ask.result); });

export const readLesson = id => transact('readonly', (lessons, pages, give) => {
  const meta = lessons.get(id), all = pages.getAll(ofLesson(id));
  all.onsuccess = () => {
    if (!meta.result) { give(null); return; }
    const byId = new Map(all.result.map(p => [p.id, p]));
    give({meta: meta.result, pages: meta.result.pages.map(pid => byId.get(pid)).filter(Boolean).map(({lesson, ...p}) => ({...p, objects: p.objects.map(unpackObject)}))});
  };
});
export const writeLesson = (meta, changed, removed = []) => transact('readwrite', (lessons, pages) => {
  for (const p of changed) pages.put({...p, lesson: meta.id, objects: p.objects.map(packObject)});
  for (const id of removed) pages.delete([meta.id, id]);
  lessons.put(meta);
});
// Changes a few fields of one lesson's record, without touching its pages.
export const changeMeta = (id, change) => transact('readwrite', (lessons, pages, give) => {
  const ask = lessons.get(id);
  ask.onsuccess = () => { if (ask.result) { const next = {...ask.result, ...change}; lessons.put(next); give(next); } };
});
export const eraseLesson = id => transact('readwrite', (lessons, pages) => { lessons.delete(id); pages.delete(ofLesson(id)); });

/* ---------- PDFs and pictures ---------- */
export const writeFile = file => transact('readwrite', files => { files.put(file); }, ['files']);
export const readFile = id => transact('readonly', (files, give) => { const ask = files.get(id); ask.onsuccess = () => give(ask.result ?? null); }, ['files']);
export const eraseFile = id => transact('readwrite', files => { files.delete(id); }, ['files']);
export const listFiles = () => transact('readonly', (files, give) => {
  const all = [], ask = files.openCursor();
  ask.onsuccess = () => { const c = ask.result; if (!c) { give(all); return; } const {blob, ...info} = c.value; all.push(info); c.continue(); };
}, ['files']);
// The ids of every file that a stored page uses.
export const filesInPages = () => transact('readonly', (pages, give) => {
  const used = new Set(), ask = pages.openCursor();
  ask.onsuccess = () => { const c = ask.result; if (!c) { give(used); return; } for (const id of filesOf([c.value])) used.add(id); c.continue(); };
}, ['pages']);
