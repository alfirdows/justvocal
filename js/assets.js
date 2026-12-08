// Voice Only — downloads the AI files once, keeps them in the browser cache,
// and joins files that were split into parts (free hosts limit file size).

export const MODEL_CACHE = 'vo-models-v1';

export const ASSETS = {
  ortWasm: { path: 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm', parts: 2, size: 28747738, label: 'AI engine' },
  separator: { path: 'models/voc_ft.onnx', parts: 5, size: 66762795, label: 'Music remover' },
  tagger: { path: 'models/ced-tiny.int8.onnx', parts: 1, size: 6133417, label: 'Sound detector' },
};

const base = new URL('../', import.meta.url).href;

async function fetchOne(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(MODEL_CACHE); } catch { /* private mode */ }
  let res = cache ? await cache.match(url) : null;
  if (!res) {
    const net = await fetch(url);
    if (!net.ok) throw new Error(`Could not download ${url} (${net.status})`);
    if (cache) {
      try { await cache.put(url, net.clone()); } catch { /* storage full: still works this time */ }
    }
    res = net;
  }
  if (!res.body || !onBytes) {
    const b = await res.arrayBuffer();
    onBytes && onBytes(b.byteLength);
    return new Uint8Array(b);
  }
  const reader = res.body.getReader();
  const chunks = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    n += value.byteLength;
    onBytes(value.byteLength);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return out;
}

// Returns Uint8Array of the whole file. onProgress(fraction 0..1).
export async function loadAsset(key, onProgress) {
  const a = ASSETS[key];
  let got = 0;
  const tick = (n) => { got += n; onProgress && onProgress(Math.min(1, got / a.size)); };
  if (a.parts <= 1) return fetchOne(base + a.path, tick);
  const parts = await Promise.all(
    Array.from({ length: a.parts }, (_, i) => fetchOne(`${base}${a.path}.part${i}`, tick)),
  );
  const total = parts.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

export async function isCached(key) {
  const a = ASSETS[key];
  try {
    const cache = await caches.open(MODEL_CACHE);
    const url = a.parts <= 1 ? base + a.path : `${base}${a.path}.part${a.parts - 1}`;
    return !!(await cache.match(url));
  } catch { return false; }
}
