// Runs before the page is drawn, so the wrong language never flashes: the board's
// own setting first, then the last choice on these pages, then the browser's language.
(() => {
  if (self.oldAddress) { location.replace(HOME + (location.pathname.includes('/guide/') ? 'guide/' : 'welcome/') + location.hash); return; }
  let lang;
  try { lang = JSON.parse(localStorage.getItem('mathboard-settings-1'))?.lang ?? localStorage.getItem('board-site-lang'); } catch { /* private windows may forbid this */ }
  if (!['en', 'ka'].includes(lang)) lang = (navigator.languages ?? [navigator.language]).some(l => /^ka\b/i.test(l)) ? 'ka' : 'en';
  document.documentElement.dataset.lang = document.documentElement.lang = lang;
})();
