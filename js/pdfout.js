// Saves pages of the lesson as a PDF. Every page becomes one sharp picture, so
// Georgian letters, symbols and ink look exactly as they do on the board.
import {drawPage, isDark, bgOf} from './draw.js';
import {backPicture, havePictures} from './pictures.js';
import {readRange, writeRange} from './adding.js';
import {filesOf} from './lesson.js';
import {download} from './lessons.js';
import {$, t, el} from './dom.js';

const A4 = [595.28, 841.89], QUALITY = {small: {scale: 1.1, jpeg: 0.75, prefer: 1}, best: {scale: 2, jpeg: 0.93, prefer: 1.5}};

/* ---------- the PDF file itself ---------- */
// pages: [{w, h, width, height, filter, data}]: size in points, size in pixels, and the picture.
export function writePdf(pages, title) {
  const parts = [], at = [];
  let length = 0;
  const put = data => { const blob = data instanceof Blob ? data : new Blob([data]); parts.push(blob); length += blob.size; };
  const object = (n, ...data) => { at[n] = length; put(`${n} 0 obj\n`); data.forEach(put); put('\nendobj\n'); };
  const stream = (n, info, data) => object(n, `<<${info}/Length ${data.size}>>\nstream\n`, data, '\nendstream');
  const words = [...title].flatMap(c => [...Array(c.length).keys()].map(i => c.charCodeAt(i).toString(16).padStart(4, '0'))).join('');
  put('%PDF-1.5\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + 3 * i} 0 R`).join(' ')}]>>`);
  object(3, `<</Title<feff${words}>/Producer(Math board)>>`);
  pages.forEach(({w, h, width, height, filter, data}, i) => {
    const n = 4 + 3 * i, size = `${w.toFixed(2)} ${h.toFixed(2)}`;
    object(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${size}]/Contents ${n + 1} 0 R/Resources<</XObject<</P ${n + 2} 0 R>>>>>>`);
    stream(n + 1, '', new Blob([`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm /P Do Q`]));
    stream(n + 2, `/Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/${filter}${filter === 'FlateDecode' ? `/DecodeParms<</Predictor 15/Colors 3/Columns ${width}>>` : ''}`, data);
  });
  const start = length, count = 4 + 3 * pages.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map(a => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, {type: 'application/pdf'});
}
// Packs pixels without any loss. Ink on plain paper becomes very small this way.
async function lossless(canvas) {
  const {width, height} = canvas, from = canvas.getContext('2d').getImageData(0, 0, width, height).data, row = width * 3 + 1, to = new Uint8Array(row * height);
  for (let y = 0, i = 0, o = 0; y < height; y++) {
    to[o++] = y ? 2 : 0; // each row is stored as its difference from the row above
    for (let x = 0; x < width; x++, i += 4) for (let c = 0; c < 3; c++) to[o++] = from[i + c] - (y ? from[i + c - width * 4] : 0);
  }
  return new Response(new Blob([to]).stream().pipeThrough(new CompressionStream('deflate'))).blob();
}

/* ---------- one page ---------- */
// The page as it should be printed: dark paper turns white, and pale colours
// turn darker, so that they can still be read.
export function onWhite(page) {
  if (!isDark(bgOf(page))) return page;
  return {...page, paper: {...page.paper, bg: '#ffffff', color: '#d5dbe5'}, objects: page.objects.map(o => o.type === 'solid' ? {...darker(o), figure: {...o.figure, lines: o.figure.lines.map(darker), cut: o.figure.cut && darker(o.figure.cut)}} : o.type === 'axes' ? {...darker(o), points: o.points.map(darker), graphs: (o.graphs ?? []).map(darker), ...(o.dots && {dots: o.dots.map(darker)}), ...(o.bands && {bands: o.bands.map(darker)}), ...(o.arrows && {arrows: o.arrows.map(darker)}), ...(o.net && {net: darker(o.net)}), ...(o.areas && {areas: o.areas.map(darker)}), ...(o.levels && {levels: o.levels.map(darker)}), ...(o.region && {region: darker(o.region)}), ...(o.flow && {flow: {...darker(o.flow), starts: o.flow.starts.map(darker)}})} : o.type === 'space' ? inside(darker(o)) : darker(o))};
}
// Everything with a colour of its own inside a picture in space.
const inside = o => ({...o, ...Object.fromEntries(['curves', 'walls', 'lines', 'planes', 'sheets', 'arrows', 'points'].filter(k => o[k]).map(k => [k, o[k].map(darker)])), ...(o.sheet && {sheet: darker(o.sheet)}), ...(o.region && {region: darker(o.region)})});
const darker = o => o.color && o.color !== 'ink' ? {...o, color: readable(o.color)} : o;
function readable(hex) {
  let c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const light = () => c.map(v => (v / 255) ** 2.2).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  while (light() > 0.25) c = c.map(v => v * 0.93);
  return `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
export async function paintPage(page, scale) {
  const canvas = el('canvas', {width: Math.round(page.w * scale), height: Math.round(page.h * scale)}), ctx = canvas.getContext('2d', {alpha: false, willReadFrequently: true});
  const back = page.back && await backPicture(page, scale);
  await havePictures(filesOf([{...page, back: null}]));
  ctx.setTransform(canvas.width / page.w, 0, 0, canvas.height / page.h, 0, 0);
  drawPage(ctx, page, null, {picture: back});
  return canvas;
}
async function pdfPage(page, {scale, jpeg, prefer}) {
  const canvas = await paintPage(page, scale), {width, height} = canvas;
  const [exact, photo] = await Promise.all([lossless(canvas), new Promise(done => canvas.toBlob(done, 'image/jpeg', jpeg))]);
  if (!photo && !exact) throw new Error('The page could not be painted');
  const k = Math.min(A4[0] / Math.min(page.w, page.h), A4[1] / Math.max(page.w, page.h));
  canvas.width = 0; // gives the memory back at once
  return {w: page.w * k, h: page.h * k, width, height, ...(!photo || exact.size <= photo.size * prefer ? {filter: 'FlateDecode', data: exact} : {filter: 'DCTDecode', data: photo})};
}
// tell(done, all) hears about progress; stop() says whether to give up. Gives null when stopped.
export async function lessonPdf(pages, title, {quality = 'best', white = true} = {}, tell = () => {}, stop = () => false) {
  const made = [];
  for (const page of pages) {
    tell(made.length, pages.length);
    await new Promise(done => setTimeout(done)); // lets the screen show the progress
    if (stop()) return null;
    made.push(await pdfPage(white ? onWhite(page) : page, QUALITY[quality]));
  }
  if (stop()) return null;
  tell(pages.length, pages.length);
  return writePdf(made, title);
}

/* ---------- the dialog ---------- */
let quality = 'best', running = null;
export function setupPdf(lesson, {name, before}) {
  const box = $('pdfSave'), range = $('saveRange');
  const chosen = () => readRange(range.value, lesson.pages.length);
  const show = () => {
    const pages = chosen(), busy = !!running;
    range.setAttribute('aria-invalid', !pages);
    $('saveBest').setAttribute('aria-pressed', quality === 'best'); $('saveSmall').setAttribute('aria-pressed', quality === 'small');
    $('saveWhiteLine').hidden = !lesson.pages.some(p => isDark(bgOf(p)));
    for (const id of ['saveRange', 'saveAll', 'saveThis', 'saveBest', 'saveSmall', 'saveWhite']) $(id).disabled = busy;
    $('saveGo').disabled = busy || !pages?.size; $('saveGo').textContent = `${t('savePages')}: ${pages?.size ?? 0}`;
    $('saveBar').hidden = !busy; $('saveCancel').textContent = t(busy ? 'cancel' : 'close');
  };
  $('pdfBtn').addEventListener('click', () => {
    if (!before()) return;
    range.value = writeRange(new Set(lesson.pages.map((_, i) => i + 1))); $('saveNote').textContent = '';
    show(); box.showModal(); $('saveGo').focus();
  });
  range.addEventListener('input', show);
  $('saveAll').onclick = () => { range.value = writeRange(new Set(lesson.pages.map((_, i) => i + 1))); show(); };
  $('saveThis').onclick = () => { range.value = lesson.cur + 1; show(); };
  $('saveBest').onclick = () => { quality = 'best'; show(); }; $('saveSmall').onclick = () => { quality = 'small'; show(); };
  $('saveCancel').onclick = () => { if (running) running.stop(); else box.close(); };
  box.addEventListener('cancel', e => { if (running) { e.preventDefault(); running.stop(); } });
  box.addEventListener('close', () => { if (running) running.stop(); });
  $('saveGo').onclick = async () => {
    const mine = running = {stopped: false}, pages = [...chosen()].sort((a, b) => a - b).map(n => lesson.pages[n - 1]);
    // The browser may take seconds to finish the page it is on. Cancel doesn't wait for that.
    const stopped = new Promise(done => { mine.stop = () => { mine.stopped = true; done(null); }; });
    $('saveNote').textContent = ''; show();
    try {
      const pdf = await Promise.race([stopped, lessonPdf(pages, name(), {quality, white: $('saveWhite').checked}, (done, all) => { if (mine.stopped) return; $('saveBar').value = done / all; $('saveNote').textContent = `${done} / ${all}`; }, () => mine.stopped)]);
      if (pdf) download(pdf, name(), 'pdf');
      $('saveNote').textContent = pdf ? `${t('pdfReady')} ${(pdf.size / 1e6).toFixed(1)} MB` : '';
    } catch (e) { console.warn(e); $('saveNote').textContent = t('pdfFailed'); }
    running = null; show(); $('saveCancel').focus();
  };
}
