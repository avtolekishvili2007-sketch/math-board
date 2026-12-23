// Paints PDF pages and pictures. They take time to prepare, so painting uses
// the best version that is ready and asks for a better one, which is painted
// as soon as it arrives.
import {getFile} from './files.js';

const LIB = new URL('./vendor/pdfjs/', import.meta.url).href;
const MOST = 12e6, KEEP = 45e6, KEEP_PICTURES = 120e6, SMALL = 256, SETTLE = 160;
let ready = () => {}, busy = () => false;
export function onReady(paint, isBusy) { ready = paint; busy = isBusy; }

/* ---------- PDF files ---------- */
let library = null;
export async function openPdf(blob) {
  library ??= import('./vendor/pdfjs/pdf.min.js').then(lib => { lib.GlobalWorkerOptions.workerSrc = `${LIB}pdf.worker.min.js`; return lib; }).catch(e => { library = null; throw e; });
  const lib = await library;
  return lib.getDocument({data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: `${LIB}cmaps/`, cMapPacked: true, standardFontDataUrl: `${LIB}standard_fonts/`, wasmUrl: `${LIB}wasm/`, iccUrl: `${LIB}iccs/`, isEvalSupported: false}).promise;
}
const open = new Map(); // the last few PDFs used
function pdfOf(id) {
  let doc = open.get(id);
  open.delete(id);
  doc ??= getFile(id).then(f => { if (!f) throw new Error('missing file'); return openPdf(f.blob); });
  open.set(id, doc);
  if (open.size > 4) { const [oldId, old] = open.entries().next().value; open.delete(oldId); old.then(d => d.loadingTask.destroy()).catch(() => {}); }
  return doc;
}
// Paints a PDF page, or the part of it inside rect, on a new canvas.
// scale is canvas pixels per unit, where the whole page is w units wide.
export async function renderPage(doc, n, w, h, scale, rect = {x: 0, y: 0, w, h}) {
  const page = await doc.getPage(n), k = scale * w / page.getViewport({scale: 1}).width;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.w * scale)); canvas.height = Math.max(1, Math.round(rect.h * scale));
  await page.render({canvas, viewport: page.getViewport({scale: k, offsetX: -rect.x * scale, offsetY: -rect.y * scale}), background: '#ffffff'}).promise;
  page.cleanup();
  return canvas;
}

/* ---------- painted PDF pages, and the queue of pages to paint ---------- */
const painted = new Map(), jobs = new Map(), broken = new Set();
let working = false, settle = 0;
const keyOf = back => `${back.file}:${back.page}`;
function entry(key) {
  const e = painted.get(key) ?? {};
  painted.delete(key); painted.set(key, e); // most recently used goes last
  return e;
}
const area = c => c ? c.width * c.height : 0;
function forget() {
  let total = 0;
  for (const [, e] of [...painted].reverse()) {
    total += area(e.full?.canvas) + area(e.part?.canvas);
    if (total > KEEP) { e.full = e.part = null; }
  }
}
function ask(kind, key, page, rank, make) { jobs.set(`${kind} ${key}`, {kind, key, page, rank, make}); if (!working) work(); }
async function work() {
  working = true;
  while (jobs.size) {
    // The pen always goes first.
    if (busy()) { await new Promise(done => setTimeout(done, 60)); continue; }
    const [name, job] = [...jobs].sort((a, b) => a[1].rank - b[1].rank)[0], {back, w, h} = job.page;
    jobs.delete(name);
    try {
      const {scale, rect} = job.make, canvas = await renderPage(await pdfOf(back.file), back.page, w, h, scale, rect);
      (painted.get(job.key) ?? entry(job.key))[job.kind] = {canvas, scale, rect};
      forget();
    } catch (e) { console.warn('PDF page', e); broken.add(job.key); }
    ready();
  }
  working = false;
}
// look: {scale, rect} is what the screen shows now; without it, a small picture is enough.
// Gives false when something better is still coming.
export function drawBack(ctx, page, look) {
  const {back, w, h} = page, key = keyOf(back);
  if (broken.has(key)) { drawMissing(ctx, 0, 0, w, h); return true; }
  const e = look ? entry(key) : painted.get(key) ?? entry(key), base = e.full ?? e.small;
  ctx.imageSmoothingQuality = 'high';
  if (base) ctx.drawImage(base.canvas, 0, 0, w, h);
  if (!look) {
    if (!base) ask('small', key, page, 5, {scale: SMALL / Math.max(w, h)});
    return !!base;
  }
  const most = Math.sqrt(MOST / (w * h)), scale = Math.min(most, look.scale);
  if (e.part && look.scale > most && e.part.scale > (e.full?.scale ?? 0)) { const r = e.part.rect; ctx.drawImage(e.part.canvas, r.x, r.y, r.w, r.h); }
  for (const [name, job] of jobs) if (job.kind !== 'small' && job.key !== key) jobs.delete(name);
  if (!e.full) { ask('full', key, page, 0, {scale}); return false; }
  // While zooming, the sharp version waits until the zoom stops.
  const blurred = e.full.scale < scale * 0.97, r = look.rect, p = e.part, close = look.scale > most * 1.05;
  const covered = p && p.scale > look.scale * 0.97 && p.scale < look.scale * 1.5 && p.rect.x <= r.x + 0.5 && p.rect.y <= r.y + 0.5 && p.rect.x + p.rect.w >= r.x + r.w - 0.5 && p.rect.y + p.rect.h >= r.y + r.h - 0.5;
  clearTimeout(settle);
  if (blurred || (close && !covered)) settle = setTimeout(() => {
    if (blurred) ask('full', key, page, 0, {scale});
    if (close && !covered && r.w > 0 && r.h > 0) ask('part', key, page, 1, {scale: look.scale, rect: r});
  }, SETTLE);
  return !blurred;
}
// Gets a page ready before it is needed.
export function prepareBack(page, scale) {
  const key = keyOf(page.back), e = painted.get(key), most = Math.sqrt(MOST / (page.w * page.h));
  if (!e?.full && !broken.has(key)) ask('full', key, page, 3, {scale: Math.min(most, scale)});
}
// The whole PDF page at an exact size, for saving.
export async function backPicture(page, scale) {
  try { return await renderPage(await pdfOf(page.back.file), page.back.page, page.w, page.h, scale); }
  catch (e) { console.warn('PDF page', e); const canvas = document.createElement('canvas'); canvas.width = page.w; canvas.height = page.h; drawMissing(canvas.getContext('2d'), 0, 0, page.w, page.h); return canvas; }
}
function drawMissing(ctx, x, y, w, h) {
  ctx.save(); ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke(); ctx.restore();
}

/* ---------- pictures ---------- */
const bitmaps = new Map();
function bitmapOf(id) {
  let b = bitmaps.get(id);
  if (!b) {
    b = {image: null};
    b.coming = getFile(id).then(f => { if (!f) throw new Error('missing file'); return createImageBitmap(f.blob); }).then(image => { b.image = image; }, e => { console.warn('Picture', e); b.failed = true; });
    b.coming.then(ready);
  }
  bitmaps.delete(id); bitmaps.set(id, b);
  return b;
}
export const havePictures = ids => Promise.all(ids.map(id => bitmapOf(id).coming));
export function drawPicture(ctx, o) {
  const b = bitmapOf(o.file);
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle); ctx.imageSmoothingQuality = 'high';
  if (b.image) ctx.drawImage(b.image, 0, 0, o.w, o.h); else if (b.failed) drawMissing(ctx, 0, 0, o.w, o.h);
  ctx.restore();
  return !!(b.image || b.failed);
}
// Pictures that were not painted lately give their memory back.
export function restPictures(inUse) {
  let total = 0;
  for (const [id, b] of [...bitmaps].reverse()) {
    total += b.image ? b.image.width * b.image.height : 0;
    if (total > KEEP_PICTURES && b.image && !inUse.has(id)) { b.image.close(); bitmaps.delete(id); }
  }
}
