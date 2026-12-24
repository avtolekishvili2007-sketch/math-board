// The lesson list, backups, and the messages about saving.
import * as store from './store.js';
import {packWithFiles, readWithFiles} from './backup.js';
import {tidyFiles} from './files.js';
import {freshMeta} from './session.js';
import {settings, save} from './settings.js';
import {$, t, el, tip, dateText, timeText} from './dom.js';

const KEEP_DELETED = 30 * 24 * 3600 * 1000;
let session, lesson, note = '', asking = null, renaming = null, state = 'saved', canStore = true, listed = [];
// The folder that is open in the list: null is all lessons, '' the lessons without a folder.
// naming: 'new' or 'old' while a folder gets its name.
let folder = null, naming = null;

export const defaultName = () => `${t('lesson')} ${dateText(Date.now())}`;
const needsBackup = m => m.rev !== m.backupRev;

/* ---------- saving messages in the top bar ---------- */
export function saveStateChanged(next) {
  state = next;
  showSaving();
}
export function showSaving() {
  const box = $('saveState'), failed = state === 'failed' || !canStore;
  const text = failed ? t('saveFailed') : state === 'saving' ? t('saving') : session?.meta ? `${t('saved')} ${timeText(session.meta.updated)}` : '';
  if (box.textContent !== text) box.textContent = text;
  box.classList.toggle('failed', failed);
  $('alarm').hidden = !failed; $('alarmText').textContent = canStore ? t('saveFailedHelp') : t('cantStore');
  if (!session?.meta) return;
  const due = needsBackup(session.meta) || lesson.pages !== session.storedPages;
  $('backupBtn').classList.toggle('due', due);
  tip($('backupBtn'), `${t('backupNow')}. ${t(due ? 'backupOld' : session.meta.rev ? 'backupFresh' : 'backupNever')}`);
}
export const storing = () => canStore;
export function noStorage() { canStore = false; session.stopped = true; session.meta ??= freshMeta(defaultName(), lesson.pages); showName(); showSaving(); }
export function showName() { if (session.meta && document.activeElement !== $('lessonName')) $('lessonName').value = session.meta.name; }

/* ---------- backups ---------- */
const two = n => String(n).padStart(2, '0');
export function download(blob, name, ending = 'mathboard') {
  const d = new Date(), stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}`;
  const url = URL.createObjectURL(blob), a = el('a', {href: url, download: `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 100)}${ending === 'pdf' ? '' : ` ${stamp}`}.${ending}`});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function backupOpen() {
  // Works from memory, so it still gives a file when saving is broken.
  const saved = await session.flush().then(() => canStore, () => false);
  const {rev} = session.meta;
  download(await packWithFiles([{meta: session.meta, pages: lesson.pages}]), session.meta.name);
  if (saved) await session.change({backupRev: rev});
  showSaving();
}
async function backupSome(metas, name) {
  await session.flush();
  const all = [];
  for (const m of metas) { const found = await store.readLesson(m.id); if (found) all.push(found); }
  if (!all.length) return;
  download(await packWithFiles(all), name);
  for (const {meta} of all) await markBackedUp(meta);
}
const markBackedUp = meta => meta.id === session.meta.id ? session.change({backupRev: meta.rev}) : store.changeMeta(meta.id, {backupRev: meta.rev});

async function openBackup(file) {
  let result;
  try { result = await bringIn(file); }
  catch (e) { if (!['newer', 'broken'].includes(e.message)) throw e; note = t(e.message === 'newer' ? 'fileNewer' : 'fileBroken'); return; }
  note = broughtText(result);
  if (result.found === 1 && result.first) await session.open(result.first);
}
export const broughtText = ({added, copies, same}) => [added && `${t('imported')}: ${added}.`, copies && `${t('importedCopies')}: ${copies}.`, same && `${t('importedSame')}: ${same}.`].filter(Boolean).join(' ');
// All lessons that are not deleted, as one backup file.
export async function packAll() {
  await session.flush();
  const all = [];
  for (const m of await store.listLessons()) if (!m.deleted) { const found = await store.readLesson(m.id); if (found) all.push(found); }
  return packWithFiles(all);
}
// Adds the lessons of a backup to this browser. Throws 'newer' or 'broken' before anything is changed.
export async function bringIn(file) {
  const {lessons: found, files} = await readWithFiles(file);
  await session.flush();
  const stored = new Set((await store.listFiles()).map(f => f.id));
  for (const f of files) if (!stored.has(f.id)) await store.writeFile(f);
  const have = new Map((await store.listLessons()).map(m => [m.id, m])), added = [], copies = [];
  let same = 0, first = null;
  for (const {pages, ...info} of found) {
    const mine = have.get(info.id);
    if (mine && mine.rev === info.rev && mine.updated === info.updated) {
      if (mine.deleted) { await store.changeMeta(mine.id, {deleted: 0}); added.push(info.name); first ??= mine.id; } else same++;
      continue;
    }
    // An existing lesson is never overwritten: a different version joins as a copy.
    const meta = freshMeta(mine ? `${info.name} (${t('backupMark')})` : info.name, pages, {created: info.created, updated: info.updated, rev: info.rev, backupRev: info.rev, cur: info.cur, ...(info.folder && {folder: info.folder})});
    if (!mine) meta.id = info.id;
    await store.writeLesson(meta, pages);
    (mine ? copies : added).push(meta.name); first ??= meta.id;
  }
  return {found: found.length, added: added.length, copies: copies.length, same, first};
}

/* ---------- the list ---------- */
// Every button in the list runs through here, so a failure is always shown.
const run = work => async () => {
  asking = renaming = naming = null; note = '';
  try { await work(); } catch (e) { console.warn(e); note = t('wentWrong'); }
  await refresh();
};
const button = (text, work, props = {}) => el('button', {textContent: text, onclick: work, ...props});
const close = () => $('lessons').close();

async function openLesson(id) { if (id === session.meta.id || await session.open(id)) close(); else note = t('wentWrong'); }
async function copyLesson(id) {
  await session.flush();
  const {meta, pages} = await store.readLesson(id);
  await store.writeLesson(freshMeta(`${meta.name} (${t('copyMark')})`, pages, {rev: 1, cur: meta.cur, ...(meta.folder && {folder: meta.folder})}), pages);
}
async function deleteLesson(id) {
  await session.flush();
  await store.changeMeta(id, {deleted: Date.now()});
  if (id === session.meta.id) await session.start(defaultName(), settings.paper);
}
async function renameLesson(id, name) {
  name = name.trim();
  if (!name) return;
  await changeLesson(id, {name});
}
const changeLesson = (id, change) => id === session.meta.id ? session.change(change) : store.changeMeta(id, change);

/* ---------- folders, one for each student ---------- */
const inFolder = m => m.folder || '';
// A folder is there when it was made here, or when a lesson from a backup lies in it.
const folders = () => [...new Set([...settings.folders, ...listed.filter(m => !m.deleted).map(inFolder)])].filter(Boolean).sort((a, b) => a.localeCompare(b, settings.lang));
async function nameFolder(name) {
  name = name.trim();
  if (!name) return;
  if (naming === 'old' && name !== folder) for (const m of listed) if (inFolder(m) === folder) await changeLesson(m.id, {folder: name});
  save({folders: [...new Set([...settings.folders.filter(f => naming !== 'old' || f !== folder), name])]}); folder = name;
}
// The lessons stay; they only have no folder any more.
async function removeFolder() {
  for (const m of listed) if (inFolder(m) === folder) await changeLesson(m.id, {folder: ''});
  save({folders: settings.folders.filter(f => f !== folder)}); folder = null;
}
function showFolders() {
  const names = folders(), alive = listed.filter(m => !m.deleted), many = f => alive.filter(m => f === null || inFolder(m) === f).length;
  if (folder && !names.includes(folder) || folder === '' && !names.length) folder = null;
  const chip = (f, text) => { const b = button(`${text} (${many(f)})`, () => { folder = f; naming = null; $('find').value = ''; showList(); }); b.setAttribute('aria-pressed', folder === f && !$('find').value.trim()); return b; };
  const all = names.length ? [chip(null, t('allLessons')), ...names.map(f => chip(f, f)), ...(many('') ? [chip('', t('noFolder'))] : [])] : [];
  if (naming) {
    const kind = naming, box = tip(el('input', {type: 'text', id: 'folderName', maxLength: 60, autocomplete: 'off', value: kind === 'old' ? folder : ''}), t('folderHint')); box.placeholder = t('folderHint');
    const go = async e => { e.preventDefault(); try { await nameFolder(box.value); } catch (err) { console.warn(err); note = t('wentWrong'); } naming = null; await refresh(); };
    $('folders').replaceChildren(...all, el('form', {className: 'row', id: 'folderForm', onsubmit: go}, box, el('button', {className: 'main', textContent: t(kind === 'old' ? 'rename' : 'makeFolder')}), button(t('cancel'), () => { naming = null; showList(); }, {type: 'button'})));
    return;
  }
  const ask = kind => () => { naming = kind; showList(); $('folderName').select(); };
  $('folders').replaceChildren(...all, button(`+ ${t('newFolder')}`, ask('new'), {id: 'newFolder'}), ...(folder ? [button(t('renameFolder'), ask('old'), {id: 'renameFolder'}), button(t('removeFolder'), run(removeFolder), {id: 'removeFolder', title: t('removeFolderHelp')})] : []));
}
function row(m) {
  const current = m.id === session.meta.id, line = el('div', {className: 'lesson'});
  if (renaming === m.id) {
    const box = tip(el('input', {type: 'text', id: 'renameBox', maxLength: 120, value: m.name}), t('lessonName')), done = run(() => renameLesson(m.id, box.value));
    const form = el('form', {className: 'what row', onsubmit: e => { e.preventDefault(); done(); }}, box, el('button', {className: 'main', textContent: t('rename')}), button(t('cancel'), run(() => {}), {type: 'button'}));
    line.append(form); return line;
  }
  const facts = [`${t('changed')}: ${dateText(m.updated)}, ${timeText(m.updated)}`, `${t('pagesCount')}: ${m.pages.length}`, m.rev && t(needsBackup(m) ? (m.backupRev ? 'backupOld' : 'backupNever') : 'backupFresh'), (folder === null || $('find').value.trim()) && inFolder(m)].filter(Boolean).join(' · ');
  line.append(el('div', {className: 'what'}, el('strong', {textContent: m.name}), el('small', {textContent: facts})));
  if (asking === m.id) {
    line.append(el('span', {className: 'ask', textContent: t(m.deleted ? 'sureForever' : 'sureDelete')}),
      button(t(m.deleted ? 'deleteForever' : 'yesDelete'), run(() => m.deleted ? store.eraseLesson(m.id) : deleteLesson(m.id)), {className: 'yes'}), button(t('cancel'), run(() => {}), {className: 'no'}));
    return line;
  }
  const ask = () => { asking = m.id; renaming = null; showList(); document.querySelector('.lesson .no')?.focus(); };
  if (m.deleted) line.append(button(t('restore'), run(() => store.changeMeta(m.id, {deleted: 0}))), button(t('deleteForever'), ask));
  else {
    const names = folders(), into = names.length && tip(el('select', {className: 'into'}, ...['', ...names].map(f => el('option', {value: f, textContent: f || t('noFolder'), selected: inFolder(m) === f}))), t('putInFolder'));
    if (into) into.onchange = run(() => changeLesson(m.id, {folder: into.value}));
    line.append(button(t(current ? 'openNow' : 'open'), run(() => openLesson(m.id)), current ? {className: 'main'} : {}),
    button(t('rename'), () => { renaming = m.id; asking = null; showList(); $('renameBox').select(); }), button(t('copy'), run(() => copyLesson(m.id))),
    button(t('backup'), run(() => backupSome([m], m.name))), ...(into ? [into] : []), button(t('remove'), ask));
  }
  return line;
}
function showList() {
  const find = $('find').value.trim().toLocaleLowerCase(), alive = listed.filter(m => !m.deleted), dead = listed.filter(m => m.deleted);
  const due = alive.filter(needsBackup).length, 
    // The search looks into every folder, and a student's name finds the lessons of that student.
    hits = alive.filter(m => find ? `${m.name} ${inFolder(m)}`.toLocaleLowerCase().includes(find) : folder === null || inFolder(m) === folder);
  showFolders();
  $('lessonNote').textContent = note || (due ? `${t('backupRemind')}: ${due}` : '');
  $('lessonRows').replaceChildren(...(hits.length ? hits.map(row) : [el('p', {textContent: t(find ? 'noLessons' : 'emptyFolder')})]));
  $('deletedBox').hidden = !dead.length; $('deletedRows').replaceChildren(...dead.map(row));
}
async function refresh() {
  try { listed = (await store.listLessons()).sort((a, b) => b.updated - a.updated); } catch (e) { console.warn(e); note = t('wentWrong'); }
  showList(); showName(); showSaving();
}
export async function showLessons() {
  await session.flush().catch(() => {});
  note = ''; asking = renaming = naming = null; $('find').value = '';
  await refresh();
  const safe = await navigator.storage?.persisted?.().catch(() => false);
  $('safety').textContent = t(safe ? 'protectedYes' : 'protectedNo');
  if (!$('lessons').open) $('lessons').showModal();
}

export async function tidyUp() {
  for (const m of await store.listLessons()) if (m.deleted && Date.now() - m.deleted > KEEP_DELETED) await store.eraseLesson(m.id);
  await tidyFiles(await store.listLessons());
  // Asks the browser never to clear our lessons by itself.
  await navigator.storage?.persist?.();
}
export function setupLessons(theSession, theLesson) {
  session = theSession; lesson = theLesson;
  $('newLesson').onclick = run(async () => { await session.create(defaultName(), settings.paper, folder ? {folder} : {}); close(); $('lessonName').select(); });
  $('openBackup').onclick = () => $('backupFile').click();
  $('backupFile').onchange = async e => { const [file] = e.target.files; if (!file) return; asking = renaming = null; note = ''; try { await openBackup(file); } catch (err) { console.warn(err); note = t('wentWrong'); } e.target.value = ''; await refresh(); };
  $('backupAll').onclick = run(() => backupSome(listed.filter(m => !m.deleted), t('lessons')));
  $('find').oninput = showList;
  $('closeLessons').onclick = close;
  const name = $('lessonName');
  name.onkeydown = e => { if (e.key === 'Enter') name.blur(); else if (e.key === 'Escape') { name.value = session.meta.name; name.blur(); } };
  name.onchange = async () => { if (canStore) await renameLesson(session.meta.id, name.value).catch(() => saveStateChanged('failed')); else if (name.value.trim()) session.meta.name = name.value.trim(); name.value = session.meta.name; };
}
