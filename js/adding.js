// Bringing PDFs and pictures into the lesson: by button, dragging in, or pasting.
import {newId, layered} from './lesson.js';
import {addFile} from './files.js';
import {openPdf, renderPage} from './pictures.js';
import {$, t, el} from './dom.js';

const SHORT_SIDE = 1200, LONGEST = 10000, BIGGEST_PICTURE = 2560;
let lesson, hooks, noticeTimer = 0, choosing = null;

export function notice(text, stay = false) {
  clearTimeout(noticeTimer);
  $('notice').textContent = text; $('notice').hidden = !text;
  if (text && !stay) noticeTimer = setTimeout(() => notice(''), 9000);
}
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? ''), isPicture = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name ?? '');
class Told extends Error {}
const failed = e => { console.warn(e); notice(e instanceof Told ? e.message : t(e?.name === 'QuotaExceededError' ? 'noSpace' : 'wentWrong')); };

// at is the place on the page where a picture should go.
export async function addFiles(files, at) {
  files = [...files];
  const pictures = files.filter(f => !isPdf(f) && isPicture(f)), pdfs = files.filter(isPdf);
  if (!pictures.length && !pdfs.length) { if (files.length) notice(t('onlyFiles')); return; }
  hooks.before();
  try {
    if (pictures.length) await addPictures(pictures, at);
    for (const pdf of pdfs) await addPdf(pdf);
  } catch (e) { failed(e); }
}

/* ---------- pictures ---------- */
async function addPictures(files, at) {
  const added = [], page = lesson.page;
  notice(t('opening'), true);
  for (const file of files) {
    const {blob, w, h} = await readPicture(file), id = await addFile(blob, file.name ?? 'picture', hooks.canStore());
    const k = Math.min(1, page.w * 0.7 / w, page.h * 0.7 / h), step = added.length * 40;
    added.push({id: newId(), type: 'image', file: id, x: at[0] - w * k / 2 + step, y: at[1] - h * k / 2 + step, w: w * k, h: h * k, angle: 0});
  }
  notice('');
  // The page may have been turned while the picture was being read.
  if (lesson.page.id !== page.id) lesson.go(lesson.pages.findIndex(p => p.id === page.id));
  lesson.editPage({objects: layered([...lesson.page.objects, ...added])});
  hooks.added(added);
}
// Turns phone photos the right way up and makes very large ones smaller.
async function readPicture(file) {
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Told(t(/hei[cf]/i.test(`${file.type} ${file.name}`) ? 'heic' : 'pictureBroken')); }
  const {width, height} = image, k = Math.min(1, BIGGEST_PICTURE / Math.max(width, height));
  if (k === 1 && ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) { image.close(); return {blob: file, w: width, h: height}; }
  const canvas = el('canvas', {width: Math.round(width * k), height: Math.round(height * k)}), ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', blob = await new Promise(done => canvas.toBlob(done, type, 0.9));
  if (!blob) throw new Told(t('pictureBroken'));
  return {blob, w: canvas.width, h: canvas.height};
}

/* ---------- PDFs ---------- */
async function addPdf(file) {
  notice(t('opening'), true);
  let doc;
  try { doc = await openPdf(file); } catch (e) { console.warn(e); throw new Told(t(e?.name === 'PasswordException' ? 'pdfLocked' : 'pdfBroken')); }
  notice('');
  try {
    const pages = doc.numPages === 1 ? [1] : await choosePages(doc, file.name);
    if (!pages?.length) return;
    notice(t('opening'), true);
    const {blob, numbers} = await onlyPages(doc, file, pages), id = await addFile(blob, file.name, hooks.canStore()), made = [];
    for (const [i, n] of pages.entries()) {
      const {width, height} = (await doc.getPage(n)).getViewport({scale: 1}), k = Math.min(SHORT_SIDE / Math.min(width, height), LONGEST / Math.max(width, height));
      made.push({id: newId(), w: Math.round(width * k), h: Math.round(height * k), paper: {...lesson.page.paper, bg: '#ffffff'}, back: {file: id, page: numbers[i]}, objects: []});
    }
    lesson.insertPages(made); hooks.addedPages(); notice('');
  } finally { doc.loadingTask.destroy(); }
}
// A few pages of a thick book are saved without the rest of the book.
async function onlyPages(doc, file, pages) {
  const whole = {blob: file.type === 'application/pdf' ? file : new Blob([file], {type: 'application/pdf'}), numbers: pages};
  if (pages.length === doc.numPages) return whole;
  try {
    const bytes = await doc.extractPages([{document: null, includePages: pages.map(n => n - 1)}]), blob = new Blob([bytes], {type: 'application/pdf'});
    if (!bytes?.length || blob.size >= file.size) return whole;
    const check = await openPdf(blob), same = check.numPages === pages.length;
    check.loadingTask.destroy();
    return same ? {blob, numbers: pages.map((_, i) => i + 1)} : whole;
  } catch (e) { console.warn('Kept the whole PDF', e); return whole; }
}
// '1-3, 7' and back again.
export function readRange(text, last) {
  const out = new Set();
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:[-–—](\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (a < 1 || b < a || a > last) return null;
    for (let n = a; n <= Math.min(b, last); n++) out.add(n);
  }
  return out;
}
export function writeRange(set) {
  const all = [...set].sort((a, b) => a - b), out = [];
  for (let i = 0; i < all.length; i++) { const from = all[i]; while (all[i + 1] === all[i] + 1) i++; out.push(from === all[i] ? `${from}` : `${from}-${all[i]}`); }
  return out.join(', ');
}
function choosePages(doc, name) {
  return new Promise(done => {
    const box = $('pdfPages'), range = $('pdfRange'), chosen = new Set(Array.from({length: doc.numPages}, (_, i) => i + 1)), cells = [];
    let queue = [], working = false, open = true;
    const show = () => {
      cells.forEach((c, i) => c.setAttribute('aria-pressed', chosen.has(i + 1)));
      if (document.activeElement !== range) range.value = writeRange(chosen);
      $('pdfAdd').textContent = `${t('addPages')}: ${chosen.size}`; $('pdfAdd').disabled = !chosen.size;
    };
    const paint = async () => {
      if (working) return;
      working = true;
      while (queue.length && open) {
        const cell = queue.shift(), n = cells.indexOf(cell) + 1;
        try {
          const {width, height} = (await doc.getPage(n)).getViewport({scale: 1});
          const canvas = await renderPage(doc, n, width, height, 220 / Math.max(width, height));
          cell.querySelector('i').replaceWith(canvas);
        } catch (e) { if (open) console.warn(e); }
      }
      working = false;
    };
    const seen = new IntersectionObserver(all => { for (const {target, isIntersecting} of all) if (isIntersecting) { seen.unobserve(target); queue.push(target); } paint(); }, {root: $('pdfGrid'), rootMargin: '200px'});
    for (let n = 1; n <= doc.numPages; n++) cells.push(el('button', {type: 'button', onclick: () => { chosen.has(n) ? chosen.delete(n) : chosen.add(n); show(); }}, el('i'), el('span', {textContent: n})));
    $('pdfGrid').replaceChildren(...cells); cells.forEach(c => { c.setAttribute('aria-label', `${t('page')} ${cells.indexOf(c) + 1}`); seen.observe(c); });
    $('pdfName').textContent = name ?? 'PDF';
    const all = on => () => { chosen.clear(); if (on) cells.forEach((_, i) => chosen.add(i + 1)); show(); };
    $('pdfAll').onclick = all(true); $('pdfNone').onclick = all(false);
    range.oninput = () => { const found = readRange(range.value, doc.numPages); range.setAttribute('aria-invalid', !found); if (found) { chosen.clear(); found.forEach(n => chosen.add(n)); show(); } };
    range.onblur = () => { range.setAttribute('aria-invalid', false); show(); };
    range.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('pdfAdd').focus(); } };
    choosing = null;
    $('pdfAdd').onclick = () => { choosing = [...chosen].sort((a, b) => a - b); box.close(); };
    $('pdfCancel').onclick = () => box.close();
    box.onclose = () => { open = false; queue = []; seen.disconnect(); $('pdfGrid').replaceChildren(); done(choosing); };
    show(); box.showModal(); $('pdfAdd').focus();
  });
}

// hooks: before(), canStore(), added(pictures), addedPages(), middle(), place(event), pasteOwn()
export function setupAdding(theLesson, theHooks) {
  lesson = theLesson; hooks = theHooks;
  $('addFile').addEventListener('click', () => { if (hooks.free()) $('anyFile').click(); });
  $('anyFile').addEventListener('change', async e => { const files = [...e.target.files]; e.target.value = ''; await addFiles(files, hooks.middle()); });
  const hasFiles = e => [...e.dataTransfer?.types ?? []].includes('Files');
  // Without this, dropping a file beside the board would leave the app.
  addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = hooks.free() ? 'copy' : 'none'; } });
  addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); if (hooks.free()) addFiles(e.dataTransfer.files, hooks.place(e)); });
  addEventListener('paste', e => {
    if (e.target.matches?.('input,textarea') || !hooks.free()) return;
    const files = [...e.clipboardData?.files ?? []];
    e.preventDefault();
    if (files.length) addFiles(files, hooks.middle()); else hooks.pasteOwn();
  });
}
