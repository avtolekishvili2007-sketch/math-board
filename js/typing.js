// Typing text straight onto the page, with a panel of math symbols.
import {$, t, el} from './dom.js';
import {FONT, LINE, textSize, realColour, bgOf} from './draw.js';

const SYMBOLS = ['°', '²', '³', 'ⁿ', '√', 'π', '½', '±', '×', '÷', '·', '≠', '≈', '≤', '≥', '∞', '∠', '△', '⊥', '∥', '≅', '∼', '₁', '₂', 'α', 'β', 'γ', 'φ', '∈', '∪', '∩', '∅', '⇒', '⇔', '−', '′'];
export class Typing {
  constructor({view, lesson, done}) { Object.assign(this, {view, lesson, done, now: null}); this.box = $('typing'); this.setup(); }
  setup() {
    const {box} = this;
    box.addEventListener('input', () => { this.now = {...this.now, text: box.value}; this.show(); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.finish(); } });
    // Choosing a colour, a size or a symbol goes on with the same text.
    box.addEventListener('focusout', e => { if (e.relatedTarget && !e.relatedTarget.closest('#symbols,#colours,#widths')) this.finish(); });
    $('symbols').addEventListener('pointerdown', e => e.preventDefault());
    $('symbols').append(...SYMBOLS.map(s => el('button', {textContent: s, onclick: () => {
      box.focus(); box.setRangeText(s, box.selectionStart, box.selectionEnd, 'end'); box.dispatchEvent(new Event('input'));
    }})));
  }
  // object is a text object that may or may not be on the page yet.
  start(object, isNew) {
    this.now = object; this.old = isNew ? null : object;
    this.box.value = object.text; this.box.hidden = $('symbols').hidden = false;
    $('symbols').setAttribute('aria-label', t('symbols')); this.box.setAttribute('aria-label', t('text'));
    this.show(); this.box.focus();
  }
  change(change) { if (this.now) { this.now = {...this.now, ...change}; this.show(); this.box.focus(); } }
  show() {
    if (!this.now) return;
    const {box, view, now} = this, s = box.style, {w, h} = textSize(now), z = view.z, board = $('board');
    s.left = `${now.x * z + view.x}px`; s.top = `${now.y * z + view.y}px`;
    s.font = `${now.font * z}px/${LINE} ${FONT}`; s.width = `${(w + now.font) * z}px`; s.height = `${h * z + 1}px`;
    s.color = realColour(now.color, bgOf(this.lesson.page));
    const panel = $('symbols'), below = (now.y + h) * z + view.y + 14, above = now.y * z + view.y - panel.offsetHeight - 14;
    panel.style.left = `${Math.max(8, Math.min(board.clientWidth - panel.offsetWidth - 8, now.x * z + view.x))}px`;
    panel.style.top = `${Math.max(8, below + panel.offsetHeight < board.clientHeight - 8 ? below : above)}px`;
  }
  finish() {
    if (!this.now) return;
    const {now, old} = this;
    this.now = this.old = null; this.box.hidden = $('symbols').hidden = true;
    this.done({...now, text: now.text.trimEnd()}, old);
  }
}
