// The lock. This page's files are stored encrypted (AES-256-GCM) in /jv/. When the owner has entered
// the code on this device, this worker decrypts them as they are read. Without the code there is nothing to show.
const BUILD = '2132099569';
const FILES = '/jv/';
const SAVED = 'jv-locked-files';              // encrypted copies, so the app also opens offline
const GATE = 'jv-gate-' + BUILD;
const ROOT = new URL('./', self.location).pathname;
const OPEN = /^(sw\.js|lock\.json|manifest\.webmanifest|icons\/.*)$/;   // not secret, needed before unlocking

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(GATE).then((c) => c.addAll(['./', 'lock.json'].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Also removes the open copy that the earlier, public version saved on people's devices.
    for (const k of await caches.keys()) if (k.startsWith('jv-shell-') || (k.startsWith('jv-gate-') && k !== GATE)) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'ready?' && e.ports[0]) { forget(); e.ports[0].postMessage(BUILD); } });

// ---------------- the key on this device ----------------
let keyP = null, mapP = null;
function forget() { keyP = mapP = null; }
function readKey() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('jv-lock', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const g = r.result.transaction('k').objectStore('k').get('key');
      g.onsuccess = () => { r.result.close(); ok(g.result || null); };
      g.onerror = () => { r.result.close(); no(g.error); };
    };
  });
}
async function key() {
  const k = await (keyP ||= readKey().catch(() => null));
  if (!k) keyP = null;
  return k;
}
async function decrypt(k, buf) {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
}

// ---------------- the list of files ----------------
async function loadMap(k) {
  const c = await caches.open(SAVED);
  let buf = null;
  try {
    const r = await fetch(FILES + 'map', { cache: 'no-cache' });
    if (r.ok) buf = await r.arrayBuffer();
  } catch { /* offline */ }
  if (buf) {
    const map = JSON.parse(new TextDecoder().decode(await decrypt(k, buf)));
    await c.put(FILES + 'map', new Response(buf)).catch(() => {});
    return map;
  }
  const hit = await c.match(FILES + 'map');
  if (!hit) throw new Error('offline');
  return JSON.parse(new TextDecoder().decode(await decrypt(k, await hit.arrayBuffer())));
}
function map(k, fresh) {
  if (fresh || !mapP) { const p = loadMap(k); mapP = p; p.catch(() => { if (mapP === p) mapP = null; }); }
  return mapP;
}

// A file's name changes whenever its content does, so a saved copy is never out of date.
async function blob(f) {
  const url = FILES + f.id;
  const c = await caches.open(SAVED);
  const hit = await c.match(url);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url);
  if (!r.ok) throw new Error('Could not download (' + r.status + ')');
  // The AI files are large and the app keeps its own copy of them.
  if (!f.big) await c.put(url, r.clone()).catch(() => {});
  return r.arrayBuffer();
}
async function saveAll(m) {
  const c = await caches.open(SAVED);
  const want = new Set(Object.values(m).filter((f) => !f.big).map((f) => FILES + f.id));
  for (const u of want) if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); }
  for (const r of await c.keys()) { const p = new URL(r.url).pathname; if (p !== FILES + 'map' && !want.has(p)) await c.delete(r); }
}

// ---------------- answers ----------------
// The two headers let the AI engine use several processor cores.
const headers = (type) => ({
  'Content-Type': type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin',
});
async function gate() {
  try { const r = await fetch(ROOT, { cache: 'no-cache' }); if (r.ok) return r; } catch { /* offline */ }
  return (await (await caches.open(GATE)).match('./')) || new Response('Offline', { status: 503 });
}
async function serve(e, path) {
  const nav = e.request.mode === 'navigate';
  const k = await key();
  if (!k) return nav ? gate() : new Response('', { status: 404 });
  let m;
  try { m = await map(k, nav); } catch (err) {
    // The code was changed since this device was unlocked: ask again.
    if (err && err.name === 'OperationError') { forget(); return nav ? gate() : new Response('', { status: 404 }); }
    return new Response('Offline', { status: 503 });
  }
  const f = m[path || 'index.html'] || (nav ? m['index.html'] : null);
  if (!f) return new Response('', { status: 404 });
  if (nav) e.waitUntil(saveAll(m).catch(() => {}));
  try { return new Response(await decrypt(k, await blob(f)), { headers: headers(f.type) }); }
  catch { return new Response('Offline', { status: 503 }); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(ROOT)) return;
  const path = decodeURIComponent(url.pathname.slice(ROOT.length));
  if (req.method === 'POST' && path === 'share-target') { e.respondWith(share(req)); return; }
  if (req.method !== 'GET') return;
  if (OPEN.test(path)) {
    if (path === 'lock.json') e.respondWith(fetch(req).catch(async () => (await (await caches.open(GATE)).match('lock.json')) || new Response('', { status: 503 })));
    return;
  }
  e.respondWith(serve(e, path));
});

// Files shared from other apps.
async function share(req) {
  if (await key()) {
    const form = await req.formData();
    const c = await caches.open('jv-share');
    let i = 0;
    for (const f of form.getAll('media')) {
      if (!(f instanceof File)) continue;
      await c.put(`share-${Date.now()}-${i++}`, new Response(f, { headers: { 'content-type': f.type, 'x-name': encodeURIComponent(f.name) } }));
    }
  }
  return Response.redirect('./?shared=1', 303);
}
