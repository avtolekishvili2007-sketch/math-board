// The math engine: SymPy running on Pyodide, in a thread of its own, so that the board never waits.
// Gets {id, ask} and answers {id, answer}. Says {ready: true} once it can be used.
import {loadPyodide} from '../vendor/engine/pyodide.mjs';

const engine = new URL('../vendor/engine/', import.meta.url).href;
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
async function start() {
  const library = get(`${engine}library.zip`).then(r => r.arrayBuffer()), rules = ['calculus.py', 'linear.py', 'analysis.py', 'several.py', 'equations.py'].map(name => get(new URL(name, import.meta.url)).then(r => r.text()));
  const python = await loadPyodide({indexURL: engine});
  python.unpackArchive(await library, 'zip', {extractDir: python.runPython('import site; site.getsitepackages()[0]')});
  for (const text of rules) python.runPython(await text);
  return python.globals.get('answer');
}
const ready = start();
ready.then(() => postMessage({ready: true}), e => postMessage({failed: String(e)}));
addEventListener('message', async ({data: {id, ask}}) => { const answer = await ready; postMessage({id, answer: JSON.parse(answer(JSON.stringify(ask)))}); });
