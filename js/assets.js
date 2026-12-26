// JustVocal — downloads the AI files once, keeps them in the browser cache,
// and joins files that were split into parts (free hosts limit file size).

export const MODEL_CACHE = 'vo-models-v1';

// v: { part: n } marks a part that changed, so saved older copies are not mixed with it.
export const ASSETS = {
  ortWasm: { path: 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm', parts: 2, size: 28747738, label: 'AI engine' },
  separator: { path: 'models/voc_ft.onnx', parts: 5, size: 66762795, v: { 4: 2 }, label: 'Music remover' },
  tagger: { path: 'models/ced-tiny.int8.onnx', parts: 1, size: 6133417, label: 'Sound detector' },
};

const base = new URL('../', import.meta.url).href;

async function open(url) {
  let cache = null;
  try { cache = await caches.open(MODEL_CACHE); } catch { /* private mode */ }
  const hit = cache && await cache.match(url);
  if (hit) return hit;
  const get = async () => {
    const net = await fetch(url);
    if (!net.ok) throw new Error(`Could not download ${url} (${net.status})`);
    return net;
  };
  const net = await get();
  if (!cache) return net;
  // Save first, then read the saved copy: reading both at once would hold the file in memory twice.
  try { await cache.put(url, net); } catch { return get(); /* storage full: still works this time */ }
  return (await cache.match(url)) || get();
}

const partUrl = (a, i) => base + a.path + (a.parts > 1 ? `.part${i}` : '') + (a.v && a.v[i] ? `?v=${a.v[i]}` : '');

// Returns Uint8Array of the whole file. onProgress(fraction 0..1).
// The parts are read one after the other straight into place, so memory never holds more than
// one copy of the file (phones close the page when it uses too much).
export async function loadAsset(key, onProgress) {
  const a = ASSETS[key];
  const out = new Uint8Array(a.size);
  let o = 0;
  for (let i = 0; i < a.parts; i++) {
    const reader = (await open(partUrl(a, i))).body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      out.set(value, o);
      o += value.byteLength;
      onProgress && onProgress(Math.min(1, o / a.size));
    }
  }
  if (o !== a.size) throw new Error(`${a.label}: the download is incomplete. Please try again.`);
  return out;
}

export async function isCached(key) {
  const a = ASSETS[key];
  try {
    const cache = await caches.open(MODEL_CACHE);
    return !!(await cache.match(partUrl(a, a.parts - 1)));
  } catch { return false; }
}
