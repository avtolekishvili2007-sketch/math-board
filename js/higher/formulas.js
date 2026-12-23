// Formulas on the page: {id, type: 'formula', x, y, w, h, parts, font, angle, color, tex, ask}
// The outlines are kept with the formula, so a lesson can be shown without the math engine.
const paths = new WeakMap();
export function drawFormula(ctx, o, colour) {
  if (!paths.has(o.parts)) paths.set(o.parts, o.parts.map(p => new Path2D(p[0])));
  const outlines = paths.get(o.parts), k = o.font / 1000;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle); ctx.scale(k, k); ctx.fillStyle = colour;
  o.parts.forEach(([, a, b, c, d, e, f, window], i) => {
    ctx.save();
    if (window) { ctx.beginPath(); ctx.rect(...window); ctx.clip(); }
    ctx.transform(a, b, c, d, e, f); ctx.fill(outlines[i]); ctx.restore();
  });
  ctx.restore();
}
export const formulaSize = o => ({w: o.w * o.font / 1000, h: o.h * o.font / 1000});
const OUTLINE = /^[MLHVCSQTAZmlhvcsqtaz\d\s.,-]{1,20000}$/;
export function cleanFormula(o) {
  if (!Array.isArray(o.parts) || !o.parts.length || o.parts.length > 3000 || !(o.w > 0 && o.w < 1e6 && o.h > 0 && o.h < 1e6)) return null;
  if (!o.parts.every(p => Array.isArray(p) && OUTLINE.test(p[0]) && p.slice(1, 7).length === 6 && p.slice(1, 7).every(Number.isFinite) && (p[7] === undefined || (Array.isArray(p[7]) && p[7].length === 4 && p[7].every(Number.isFinite))))) return null;
  return {w: o.w, h: o.h, parts: o.parts.map(p => p.slice(0, 8)), ...(typeof o.tex === 'string' && {tex: o.tex.slice(0, 5000)})};
}
// The problem that an answer came from, so that it can be opened again.
export function cleanAsk(ask) {
  if (!ask || typeof ask !== 'object') return {};
  return {ask: Object.fromEntries(['task', 'f', 'x', 'at', 'from', 'to', 'order', 'side', 'axis', 'A', 'B', 'op', 'n', 'text', 'unknowns', 'a', 'b', 'g', 'way', 'low', 'high'].filter(k => ['string', 'number'].includes(typeof ask[k])).map(k => [k, String(ask[k]).slice(0, 2000)]))};
}
// The same outlines as a picture for the panel.
export function formulaPicture({w, h, parts}, font, label) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), k = font / 1000;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('class', 'formula'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label);
  svg.style.width = `${w * k}px`; svg.style.height = `${h * k}px`;
  for (const [d, a, b, c, e, x, y, window] of parts) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('transform', `matrix(${a} ${b} ${c} ${e} ${x} ${y})`);
    if (!window) { svg.append(p); continue; }
    const inner = document.createElementNS(NS, 'svg'); ['x', 'y', 'width', 'height'].forEach((n, i) => inner.setAttribute(n, window[i])); inner.setAttribute('viewBox', window.join(' ')); inner.append(p); svg.append(inner);
  }
  return svg;
}
