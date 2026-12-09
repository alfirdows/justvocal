// JustVocal — service worker: works offline, adds the security headers that let the
// AI engine use several processor cores, and receives files shared from other apps.
const VERSION = 'jv-shell-v7';
const SHELL = [
  './', 'index.html', 'app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/icons.js', 'js/store.js', 'js/pipeline.js', 'js/engine.js', 'js/engine.worker.js', 'js/assets.js',
  'js/dsp.js', 'js/analyze.js', 'js/media.js', 'vendor/mediabunny/mediabunny.min.mjs', 'js/filters.js', 'js/audio.js', 'js/mp3.worker.js', 'js/notices.js', 'js/i18n.js', 'js/evidence.js', 'js/remux.js', 'js/daf.js', 'js/captions.js', 'js/owner.js',
  'vendor/ort/ort.webgpu.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.asyncify.mjs',
  'vendor/transformers/transformers.web.min.js', 'vendor/lame/lamejs.js',
  'vendor/fonts/inter-latin-wght-normal.woff2', 'vendor/fonts/inter-latin-ext-wght-normal.woff2', 'vendor/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', 'vendor/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('jv-shell-') && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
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
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // AI model files are cached by the app itself; let them pass through.
  if (/\/models\/|\.wasm/.test(url.pathname)) { e.respondWith(fetch(req).then(withHeaders)); return; }
  // Network first, so updates show at once; the saved copy is used when offline.
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return withHeaders(res);
    } catch {
      const hit = (await cache.match(req, { ignoreSearch: req.mode === 'navigate' })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      return withHeaders(hit || new Response('Offline', { status: 503 }));
    }
  })());
});
    const net = fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    // Cached copy first for speed; refresh in the background for next time.
    const res = hit || (await net) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
    return withHeaders(res || new Response('Offline', { status: 503 }));
  })());
});
