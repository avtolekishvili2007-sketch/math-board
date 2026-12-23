// The language of the front page and the guide, shared with the board.
const SETTINGS = 'mathboard-settings-1', LANG = 'board-site-lang', root = document.documentElement;

function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
function write(key, value) { try { localStorage.setItem(key, value); } catch { /* the page still works, it just forgets */ } }
function boardSettings() { try { return JSON.parse(read(SETTINGS)); } catch { return null; } }
const known = lang => ['en', 'ka'].includes(lang) ? lang : null;

export function lang() { return known(root.dataset.lang) ?? 'en'; }
function show(next) {
  root.dataset.lang = root.lang = next;
  document.title = document.querySelector(`meta[name="title-${next}"]`).content;
  document.getElementById('langBtn').textContent = next === 'en' ? 'ქართული' : 'English';
  // The board starts in this language on a first visit.
  write(LANG, next);
  dispatchEvent(new Event('langchange'));
}
document.getElementById('langBtn').onclick = () => {
  const next = lang() === 'en' ? 'ka' : 'en', settings = boardSettings();
  if (settings) write(SETTINGS, JSON.stringify({...settings, lang: next}));
  show(next);
};
show(lang());
