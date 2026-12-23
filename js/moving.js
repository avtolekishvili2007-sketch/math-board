// Brings everything from an old address of the board to this one. A browser keeps
// lessons apart for each address, so the old page opens the new one and hands them over.
import * as store from './store.js';
import {bringIn, broughtText, packAll} from './lessons.js';
import {fingerprint} from './files.js';
import {$, t} from './dom.js';

const SETTINGS = 'mathboard-settings-1', EXTRAS = ['mathboard-solid-1', 'mathboard-higher-1'], LAST = 'mathboard-last-lesson', RESULT = 'mathboard-moved';
// Fingerprints of the addresses that lessons may come from. Nobody else can put lessons here.
const TRUSTED = ['72658da9ba7303372f8679a31cee351b'];
let hearing = null;

export async function startMoving(session) {
  if (self.oldAddress) { offer(); return; }
  let result = null;
  try { result = JSON.parse(sessionStorage.getItem(RESULT)); sessionStorage.removeItem(RESULT); } catch { /* nothing was moved */ }
  if (result) showBox('moveHere', broughtText(result));
  else if (location.hash === '#move' && self.opener) receive(session);
}
function showBox(title, text, go = null) {
  $('moveTitle').textContent = t(title); $('moveText').textContent = text;
  $('moveLink').hidden = !self.oldAddress; $('moveLink').firstChild.textContent = HOME.replace(/^https:\/\/|\/$/g, ''); $('moveLink').firstChild.href = `${HOME}?board`;
  $('moveGo').hidden = !go; $('moveGo').disabled = false; $('moveGo').textContent = t('moveGo'); $('moveGo').onclick = go;
  $('moveClose').textContent = t(go ? 'moveLater' : 'close'); $('moveClose').onclick = () => $('moveBox').close();
  if (!$('moveBox').open) $('moveBox').showModal();
}

/* ---------- at the old address ---------- */
function offer() { showBox('moveTitle', t('moveHelp'), send); }
function send() {
  // Opened at once, or the browser takes it for an advertisement.
  const there = open(`${HOME}?board#move`, '_blank'), origin = new URL(HOME).origin;
  if (!there) { $('moveText').textContent = t('moveBlocked'); return; }
  $('moveText').textContent = t('moveWaiting');
  if (hearing) removeEventListener('message', hearing);
  hearing = async e => {
    if (e.origin !== origin || e.source !== there) return;
    if (e.data?.kind === 'mathboard-ready') {
      try {
        const keep = {};
        for (const key of [SETTINGS, ...EXTRAS, LAST]) keep[key] = localStorage.getItem(key);
        there.postMessage({kind: 'mathboard-lessons', backup: await packAll(), keep}, origin);
      } catch (err) { console.warn(err); $('moveText').textContent = t('moveFailed'); }
    } else if (e.data?.kind === 'mathboard-arrived') showBox('moveDone', `${broughtText(e.data.result)} ${t('moveAfter')}`);
    else if (e.data?.kind === 'mathboard-failed') $('moveText').textContent = t('moveFailed');
  };
  addEventListener('message', hearing);
}

/* ---------- at the new address ---------- */
function receive(session) {
  let busy = false;
  addEventListener('message', async e => {
    if (e.source !== opener || e.data?.kind !== 'mathboard-lessons' || busy || !TRUSTED.includes(await fingerprint(new Blob([e.origin])))) return;
    busy = true;
    const tell = message => e.source.postMessage(message, e.origin);
    try {
      const {backup, keep} = e.data, empty = session.meta, untouched = empty.rev === 0 && (await store.listLessons()).length === 1;
      const result = await bringIn(backup), have = new Set((await store.listLessons()).filter(m => !m.deleted).map(m => m.id));
      if (result.added + result.copies + result.same !== result.found) throw new Error('Some lessons are missing');
      takeSettings(keep);
      const next = have.has(keep[LAST]) ? keep[LAST] : result.first;
      if (next && await session.open(next) && untouched && empty.id !== next) await store.eraseLesson(empty.id);
      tell({kind: 'mathboard-arrived', result});
      // The page starts again, so that the settings are used everywhere.
      try { sessionStorage.setItem(RESULT, JSON.stringify(result)); } catch { /* only the message is lost */ }
      history.replaceState(null, '', location.pathname); location.reload();
    } catch (err) { console.warn(err); busy = false; tell({kind: 'mathboard-failed'}); showBox('moveTitle', t('moveFailed')); }
  });
  // Any page may hear that this one is ready. It carries nothing.
  opener.postMessage({kind: 'mathboard-ready'}, '*');
}
// Settings made here stay. Themes from the old address join them.
function takeSettings(keep) {
  try {
    const mine = JSON.parse(localStorage.getItem(SETTINGS)), old = JSON.parse(keep[SETTINGS]);
    if (old) {
      const have = new Set(mine?.ownThemes?.map(x => x.id));
      localStorage.setItem(SETTINGS, JSON.stringify(mine ? {...mine, ownThemes: [...(mine.ownThemes ?? []), ...(old.ownThemes ?? []).filter(x => !have.has(x.id))]} : old));
    }
    for (const key of EXTRAS) if (keep[key] && !localStorage.getItem(key)) localStorage.setItem(key, keep[key]);
  } catch (e) { console.warn('Settings stayed behind', e); }
}
