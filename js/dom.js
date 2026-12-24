// Small helpers shared by the screen modules.
import {WORDS} from './words.js';
import {settings} from './settings.js';

export const $ = id => document.getElementById(id);
export const t = key => WORDS[settings.lang][key] ?? WORDS.en[key] ?? key;
export function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
export function icon(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s;
}
export function tip(e, text) { e.title = text; e.setAttribute('aria-label', text); return e; }
const two = n => String(n).padStart(2, '0');
// Months come from the words file, because browsers often lack Georgian ones.
export function dateText(ms) { const d = new Date(ms); return `${d.getDate()} ${t('months')[d.getMonth()]} ${d.getFullYear()}`; }
export function timeText(ms) { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; }
// The same for a button at the bottom of the window.
export function above(menu, button) {
  const r = button.getBoundingClientRect(), wide = parseFloat(getComputedStyle(menu).width) || 270;
  menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - wide - 10))}px`; menu.style.bottom = `${innerHeight - r.top + 6}px`;
}
// Puts an opening list right under the button it belongs to. Its width is written in the styles.
export function under(menu, button) {
  const r = button.getBoundingClientRect(), wide = parseFloat(getComputedStyle(menu).width) || 270;
  menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - wide - 10))}px`; menu.style.top = `${r.bottom + 6}px`; menu.style.maxHeight = `${innerHeight - r.bottom - 16}px`;
}
