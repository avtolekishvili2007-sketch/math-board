// Talks to the math engine, and turns TeX into outlines that can be drawn anywhere.
const PATIENCE = 40000;
let worker = null, state = 'off', count = 0;
const waiting = new Map(), listeners = new Set();
export const onEngine = f => listeners.add(f);
export const engineState = () => state; // off, starting, ready, failed
const say = next => { state = next; listeners.forEach(f => f(next)); };
export function startEngine() {
  if (worker) return;
  say('starting');
  const mine = worker = new Worker(new URL('worker.js', import.meta.url), {type: 'module'});
  const fail = () => { if (worker !== mine) return; stop(); say('failed'); };
  mine.onerror = fail;
  mine.onmessage = ({data}) => {
    if (worker !== mine) return;
    if (data.ready) { say('ready'); waiting.forEach(w => w.go()); } else if (data.failed) { console.warn(data.failed); fail(); }
    else { const w = waiting.get(data.id); waiting.delete(data.id); clearTimeout(w?.timer); w?.done(data.answer); }
  };
}
function stop() { worker?.terminate(); worker = null; const all = [...waiting.values()]; waiting.clear(); all.forEach(w => { clearTimeout(w.timer); w.done({trouble: 'stopped'}); }); }
// Stops a calculation. The engine cannot be interrupted, so a new one starts at once.
export function cancel() { if (!waiting.size) return; stop(); state = 'off'; startEngine(); }
export function ask(question) {
  startEngine();
  return new Promise(done => {
    const id = ++count, w = {done, go: () => { w.timer = setTimeout(() => { waiting.delete(id); done({trouble: 'tooLong'}); stop(); state = 'off'; startEngine(); }, PATIENCE); worker.postMessage({id, ask: question}); }};
    waiting.set(id, w); if (state === 'ready') w.go();
  });
}

/* ---------- formulas ---------- */
let press = null;
function printing() {
  return press ??= new Promise((done, fail) => {
    window.MathJax = {startup: {typeset: false}, svg: {fontCache: 'none'}, options: {enableMenu: false, enableAssistiveMml: false}};
    const s = document.createElement('script'); s.src = new URL('../vendor/mathjax/tex-svg.js', import.meta.url).href;
    s.onload = () => window.MathJax.startup.promise.then(() => done(window.MathJax), fail); s.onerror = () => { press = null; s.remove(); fail(new Error('formulas')); };
    document.head.append(s);
  });
}
const made = new Map(), fine = v => Math.round(v * 1000) / 1000, whole = v => Math.round(v * 10) / 10;
// Gives {w, h, parts}, measured in thousandths of the letter size. A part is
// [outline, a, b, c, d, e, f] and, for long brackets, the window it is seen through.
export async function typeset(tex) {
  if (made.has(tex)) return made.get(tex);
  const {tex2svg} = await printing(), box = tex2svg(tex, {display: true}), svg = box.querySelector('svg');
  if (box.querySelector('[data-mjx-error],[data-mml-node=merror]')) throw new Error(`TeX: ${tex}`);
  const room = document.createElement('div'); room.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;width:4000px;pointer-events:none'; room.append(svg); document.body.append(room);
  const {x, y, width, height} = svg.viewBox.baseVal; svg.setAttribute('width', width / 10); svg.setAttribute('height', height / 10); svg.style.cssText = 'fill:currentColor;stroke:none;width:auto;height:auto;max-width:none';
  const back = svg.getScreenCTM().inverse(), parts = [];
  for (const e of svg.querySelectorAll('path,rect')) {
    let d = e.getAttribute('d');
    if (e.tagName === 'rect') { const [l, t, w, h] = ['x', 'y', 'width', 'height'].map(k => Number(e.getAttribute(k) ?? 0)); d = w && h ? `M${l} ${t}H${l + w}V${t + h}H${l}Z` : ''; }
    if (!d) continue;
    const m = back.multiply(e.getScreenCTM()), part = [d, fine(m.a), fine(m.b), fine(m.c), fine(m.d), whole(m.e - x), whole(m.f - y)], inner = e.ownerSVGElement;
    if (inner !== svg) {
      const v = inner.viewBox.baseVal, k = back.multiply(inner.getScreenCTM()), [p, q] = [[v.x, v.y], [v.x + v.width, v.y + v.height]].map(([a, b]) => [k.a * a + k.e - x, k.d * b + k.f - y]);
      part.push([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])].map(whole));
    }
    parts.push(part);
  }
  room.remove();
  const out = {w: whole(width), h: whole(height), parts};
  if (made.size > 400) made.clear();
  made.set(tex, out); return out;
}
