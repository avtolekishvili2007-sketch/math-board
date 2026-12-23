// The PDFs and pictures used in lessons. A file is stored once, however many
// pages use it: its name inside the app is a fingerprint of its contents.
import * as store from './store.js';

export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const memory = new Map();
export async function fingerprint(blob) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return [...hash.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Stores a file and gives its id. When canStore is false it lives only in memory.
export async function addFile(blob, name, canStore = true) {
  const id = await fingerprint(blob), file = {id, name: String(name).slice(0, 200), type: blob.type, size: blob.size, added: Date.now(), blob};
  if (canStore) await store.writeFile(file);
  memory.set(id, file);
  return id;
}
export async function getFile(id) {
  if (!memory.has(id)) { const file = await store.readFile(id); if (file) memory.set(id, file); }
  return memory.get(id) ?? null;
}
// Removes files that no lesson uses any more. Every page is checked first.
export async function tidyFiles(lessons) {
  const used = new Set(lessons.flatMap(m => m.files ?? [])), old = Date.now() - 3600 * 1000;
  const spare = (await store.listFiles()).filter(f => !used.has(f.id) && f.added < old);
  if (!spare.length) return;
  const reallyUsed = await store.filesInPages();
  for (const f of spare) if (!reallyUsed.has(f.id)) await store.eraseFile(f.id);
}
