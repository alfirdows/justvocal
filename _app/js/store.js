// JustVocal — on-device library. File list and settings in IndexedDB,
// big audio/video files in the browser's private file system (OPFS),
// with IndexedDB as a fallback where OPFS is missing.

const DB_NAME = 'justvocal';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('items', { keyPath: 'id' });
        d.createObjectStore('blobs');
        d.createObjectStore('kv');
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return dbp;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// ---------- items ----------
export async function listItems() {
  const d = await db();
  const items = await req(d.transaction('items').objectStore('items').getAll());
  return items.sort((a, b) => b.added - a.added);
}
export async function getItem(id) {
  const d = await db();
  return req(d.transaction('items').objectStore('items').get(id));
}
export async function putItem(item) {
  await tx('items', 'readwrite', (s) => s.put(item));
  return item;
}
export async function patchItem(id, patch) {
  const it = await getItem(id);
  if (!it) return null;
  Object.assign(it, patch);
  await putItem(it);
  return it;
}
export async function deleteItem(id) {
  const it = await getItem(id);
  await tx('items', 'readwrite', (s) => s.delete(id));
  await deleteBlob('h-' + id); // half-finished cleaning, if any
  await clearParts(id);
  if (it) for (const k of ['orig', 'clean', 'conv', 'cleanVideo', 'daf', 'dafVideo']) if (it[k]) await deleteBlob(it[k]);
}

// ---------- settings ----------
export async function getSetting(k, dflt) {
  const d = await db();
  const v = await req(d.transaction('kv').objectStore('kv').get(k));
  return v === undefined ? dflt : v;
}
export async function setSetting(k, v) {
  await tx('kv', 'readwrite', (s) => s.put(v, k));
}

// ---------- blobs ----------
let opfsRoot = null;
async function opfs() {
  if (opfsRoot === false) return null;
  if (opfsRoot) return opfsRoot;
  try {
    const root = await navigator.storage.getDirectory();
    opfsRoot = await root.getDirectoryHandle('files', { create: true });
    // Safari before 17 cannot write from the main thread: test once.
    const h = await opfsRoot.getFileHandle('.probe', { create: true });
    if (!h.createWritable) throw new Error('no createWritable');
    const w = await h.createWritable(); await w.write('ok'); await w.close();
    return opfsRoot;
  } catch {
    opfsRoot = false;
    return null;
  }
}

export async function saveBlob(key, blob) {
  const dir = await opfs();
  if (dir) {
    const h = await dir.getFileHandle(key, { create: true });
    const w = await h.createWritable();
    await w.write(blob);
    await w.close();
  } else {
    await tx('blobs', 'readwrite', (s) => s.put(blob, key));
  }
  return key;
}
// Write a download straight to disk as it arrives (a 4-hour video never has to fit in memory).
export async function saveStream(key, stream, onBytes) {
  const dir = await opfs();
  const reader = stream.getReader();
  let w = null, parts = [];
  if (dir) w = await (await dir.getFileHandle(key, { create: true })).createWritable();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (w) await w.write(value); else parts.push(value);
      onBytes && onBytes(value.length);
    }
  } catch (e) { if (w) { try { await w.abort(); } catch {} } throw e; }
  if (w) await w.close(); else await tx('blobs', 'readwrite', (s) => s.put(new Blob(parts), key));
  return key;
}
export async function loadBlob(key, type) {
  const dir = await opfs();
  if (dir) {
    try {
      const f = await (await dir.getFileHandle(key)).getFile();
      return type ? new Blob([f], { type }) : f;
    } catch { /* fall through to IndexedDB (older saves) */ }
  }
  const d = await db();
  return req(d.transaction('blobs').objectStore('blobs').get(key));
}
export async function deleteBlob(key) {
  const dir = await opfs();
  if (dir) { try { await dir.removeEntry(key); } catch { /* already gone */ } }
  try { await tx('blobs', 'readwrite', (s) => s.delete(key)); } catch { /* ignore */ }
}

// ---------- finished parts of a long job ----------
// Each finished part (about 29 seconds) is kept until the whole file is done, so work that was
// cut off continues from there instead of starting again. job: 'k' cleaning, 'w' word check.
const partKey = (id, job, n) => `part/${id}/${job}/${String(n).padStart(6, '0')}`;
const partRange = (id, job = '') => IDBKeyRange.bound(`part/${id}/${job}`, `part/${id}/${job}\uffff`);
export async function savePart(id, job, n, rec) {
  await tx('blobs', 'readwrite', (s) => s.put(rec, partKey(id, job, n)));
}
export async function loadParts(id, job) {
  const d = await db();
  return req(d.transaction('blobs').objectStore('blobs').getAll(partRange(id, job + '/')));
}
export async function countParts(id) {
  const d = await db();
  return req(d.transaction('blobs').objectStore('blobs').count(partRange(id)));
}
export async function clearParts(id, job = '') {
  try { await tx('blobs', 'readwrite', (s) => s.delete(partRange(id, job))); } catch { /* ignore */ }
}

export async function storageInfo() {
  try {
    const e = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return { used: e.usage || 0, quota: e.quota || 0, persisted };
  } catch { return { used: 0, quota: 0, persisted: false }; }
}
export async function askPersist() {
  try { return navigator.storage.persist ? await navigator.storage.persist() : false; } catch { return false; }
}

// ---------- backup ----------
// One .justvocal file: a small header (JSON) followed by each file's bytes.
export async function exportBackup(onProgress) {
  const items = await listItems();
  const parts = [], index = [];
  let offset = 0, i = 0;
  for (const it of items) {
    for (const k of ['orig', 'clean', 'conv', 'cleanVideo', 'daf', 'dafVideo']) {
      if (!it[k]) continue;
      const b = await loadBlob(it[k]);
      if (!b) continue;
      index.push({ key: it[k], offset, size: b.size, type: b.type });
      parts.push(b);
      offset += b.size;
    }
    onProgress && onProgress(++i / items.length);
  }
  const head = new TextEncoder().encode(JSON.stringify({ app: 'JustVocal', v: 1, items, index }));
  const len = new Uint8Array(new Uint32Array([head.length]).buffer);
  return new Blob([new TextEncoder().encode('JVB1'), len, head, ...parts], { type: 'application/octet-stream' });
}
export async function importBackup(file) {
  const magic = new TextDecoder().decode(await file.slice(0, 4).arrayBuffer());
  if (magic !== 'JVB1') throw new Error('This is not a JustVocal backup file.');
  const hl = new Uint32Array(await file.slice(4, 8).arrayBuffer())[0];
  const head = JSON.parse(new TextDecoder().decode(await file.slice(8, 8 + hl).arrayBuffer()));
  const start = 8 + hl;
  for (const e of head.index) await saveBlob(e.key, file.slice(start + e.offset, start + e.offset + e.size, e.type));
  let added = 0;
  for (const it of head.items) { if (!(await getItem(it.id))) { await putItem(it); added++; } }
  return added;
}
