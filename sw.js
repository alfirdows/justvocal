// JustVocal — service worker. The app itself is sealed (app.bin) and opens only with the owner's code.
// This file holds no secret: it opens the seal with the code typed on the page, keeps the opened app on
// this device, works offline, adds the security headers that let the AI engine use several processor
// cores, and receives files shared from other apps.
const VERSION = 'v11';
const SHELL = 'jv-shell-' + VERSION, APP = 'jv-app-' + VERSION;
const LOCKED = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'app.bin'];
const PARTS = [
  'vendor/mediabunny/mediabunny.min.mjs', 'vendor/ort/ort.webgpu.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.asyncify.mjs',
  'vendor/transformers/transformers.web.min.js', 'vendor/lame/lamejs.js',
  'vendor/fonts/inter-latin-wght-normal.woff2', 'vendor/fonts/inter-latin-ext-wght-normal.woff2', 'vendor/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', 'vendor/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
];
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8' };
const ITER = 600000;
const scope = new URL('./', self.location).href;

// ---------- the owner's key (kept on this device, and it cannot be read back out) ----------
function store(mode, fn) {
  return new Promise((res, rej) => {
    const o = indexedDB.open('jv-lock', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('k');
    o.onerror = () => rej(o.error);
    o.onsuccess = () => {
      const tx = o.result.transaction('k', mode), r = fn(tx.objectStore('k'));
      tx.oncomplete = () => { o.result.close(); res(r.result); };
      tx.onerror = tx.onabort = () => { o.result.close(); rej(tx.error); };
    };
  });
}
const savedKey = () => store('readonly', (s) => s.get('key')).catch(() => null);

async function sealed() {
  const res = await fetch('app.bin', { cache: 'no-cache' }).catch(() => null);
  const ok = res && res.ok ? res : await caches.match(scope + 'app.bin');
  if (!ok) throw new Error('offline');
  return new Uint8Array(await ok.arrayBuffer());
}
async function deriveKey(code, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
// Opens the seal and lays the app's files out in this device's cache. Throws when the key is wrong.
async function unpack(key, box) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(16, 28) }, key, box.slice(28));
  const text = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const cache = await caches.open(APP), files = Object.entries(JSON.parse(text));
  // app.html goes last: it is the sign that everything else is in place.
  files.sort((a, b) => (a[0] === 'app.html') - (b[0] === 'app.html'));
  for (const [path, body] of files) await cache.put(scope + path, new Response(body, { headers: { 'content-type': TYPES[path.split('.').pop()] } }));
}
const opened = async () => (await caches.open(APP)).match(scope + 'app.html');
let opening = null;
function openSaved() {
  opening ||= (async () => {
    if (await opened()) return true;
    const key = await savedKey();
    if (!key) return false;
    try { await unpack(key, await sealed()); return true; } catch { return false; }
  })().finally(() => { opening = null; });
  return opening;
}
const saveParts = () => caches.open(SHELL).then((c) => c.addAll(PARTS)).catch(() => {});

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await (await caches.open(SHELL)).addAll(LOCKED);
    if (await openSaved()) await saveParts();
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (/^jv-(shell|app)-/.test(k) && k !== SHELL && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => {
  const d = e.data || {}, port = e.ports[0];
  if (!port) return;
  e.waitUntil((async () => {
    if (d.op === 'status') { port.postMessage({ open: await openSaved() }); return; }
    if (d.op !== 'open') return;
    let box;
    try { box = await sealed(); } catch { port.postMessage({ error: 'offline' }); return; }
    const key = await deriveKey(String(d.code), box.slice(0, 16));
    try { await unpack(key, box); } catch (err) { port.postMessage({ error: err && err.name === 'OperationError' ? 'wrong' : 'failed' }); return; }
    await store('readwrite', (s) => s.put(key, 'key')).catch(() => {});
    port.postMessage({ open: true });
    await saveParts();
  })());
});

function withHeaders(res) {
  if (!res || res.status === 0 || res.type === 'opaque') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      if (!await openSaved()) return Response.redirect('./', 303);
      const form = await req.formData();
      const c = await caches.open('jv-share');
      let i = 0;
      for (const f of form.getAll('media')) {
        if (!(f instanceof File)) continue;
        await c.put(`share-${Date.now()}-${i++}`, new Response(f, { headers: { 'content-type': f.type, 'x-name': encodeURIComponent(f.name) } }));
      }
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;
  const path = url.pathname.slice(new URL(scope).pathname.length);
  // AI model files are cached by the app itself; let them pass through.
  if (/^models\/|\.wasm$/.test(path)) { e.respondWith(fetch(req).then(withHeaders)); return; }
  // The app's own files exist only here, after the owner has signed in.
  if (/^(app\.css|js\/.*)$/.test(path)) {
    e.respondWith((async () => {
      await openSaved();
      return withHeaders(await (await caches.open(APP)).match(scope + path) || new Response('Not found', { status: 404 }));
    })());
    return;
  }
  e.respondWith((async () => {
    if (req.mode === 'navigate' && (path === '' || path === 'index.html') && await openSaved()) return withHeaders(await opened());
    // Network first, so updates show at once; the saved copy is used when offline.
    const cache = await caches.open(SHELL);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok && res.type === 'basic') e.waitUntil(cache.put(req, res.clone()));
      return withHeaders(res);
    } catch {
      const hit = (await cache.match(req, { ignoreSearch: req.mode === 'navigate' })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      return withHeaders(hit || new Response('Offline', { status: 503 }));
    }
  })());
});
