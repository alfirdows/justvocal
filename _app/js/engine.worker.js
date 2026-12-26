// JustVocal — AI engine (runs in a background worker so the page stays smooth).
// Tasks: "tag" (sound detector), "separate" (music remover), "transcribe" (words).
import * as ort from '../vendor/ort/ort.webgpu.min.mjs';
import { loadAsset } from './assets.js';
import { MdxSpec, cedFeatures } from './dsp.js';

const base = new URL('../', import.meta.url).href;
let ready = null;
let gpuOk = null;

function post(id, type, data = {}, transfer = []) {
  self.postMessage({ id, type, ...data }, transfer);
}

async function hasWebGPU() {
  if (gpuOk !== null) return gpuOk;
  try {
    gpuOk = !!(self.navigator.gpu && (await self.navigator.gpu.requestAdapter()));
  } catch { gpuOk = false; }
  return gpuOk;
}

async function initOrt(id) {
  if (!ready) {
    ready = (async () => {
      ort.env.wasm.wasmPaths = base + 'vendor/ort/';
      ort.env.wasm.numThreads = self.crossOriginIsolated
        ? Math.max(1, Math.min(4, (self.navigator.hardwareConcurrency || 2) - 1)) : 1;
      ort.env.wasm.wasmBinary = (await loadAsset('ortWasm', (p) => post(id, 'download', { what: 'AI engine', p }))).buffer;
    })();
  }
  return ready;
}

// ---------------- Sound detector (CED, AudioSet classes) ----------------
let tagger = null;
async function getTagger(id) {
  await initOrt(id);
  if (!tagger) {
    const bytes = await loadAsset('tagger', (p) => post(id, 'download', { what: 'Sound detector', p }));
    tagger = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  }
  return tagger;
}

// audio: Float32Array mono 16 kHz. Returns per-window probability rows for all 527 classes,
// packed into one Float32Array (windows x 527).
async function tag(id, { audio, win = 4, hop = 2 }) {
  const s = await getTagger(id);
  const W = Math.round(win * 16000), H = Math.round(hop * 16000);
  const count = audio.length <= W ? 1 : 1 + Math.ceil((audio.length - W) / H);
  const out = new Float32Array(count * 527);
  for (let i = 0; i < count; i++) {
    const start = i * H;
    let seg = audio.subarray(start, Math.min(audio.length, start + W));
    if (seg.length < 8000) { // pad very short tail to 0.5 s
      const p = new Float32Array(8000); p.set(seg); seg = p;
    }
    const { data, frames } = cedFeatures(seg);
    const r = await s.run({ feats: new ort.Tensor('float32', data, [1, 64, frames]) });
    out.set(r.prob.data, i * 527);
    if (i % 8 === 0) post(id, 'progress', { p: (i + 1) / count });
  }
  return { probs: out, windows: count, hop, win };
}

// ---------------- Music remover (MDX-Net vocal model) ----------------
// The model reads any length of sound at once. A shorter window needs far less memory:
// about 980 MB for 256 frames, about 270 MB for 64, with the same result to the ear.
// lite 0: full size (computers). 1: phones. 2: smallest, used after the phone closed the page.
const SIZES = [{ dimT: 256, margin: 3 }, { dimT: 64, margin: 8 }, { dimT: 32, margin: 3 }];
let sep = null, sepEP = null, sepT = 0;
async function getSeparator(id, lite) {
  await initOrt(id);
  const { dimT } = SIZES[lite];
  if (sep && sepT !== dimT) { await sep.release(); sep = null; }
  if (!sep) {
    const bytes = await loadAsset('separator', (p) => post(id, 'download', { what: 'Music remover', p }));
    const tries = !lite && (await hasWebGPU()) ? [['webgpu'], ['wasm']] : [['wasm']];
    let err;
    for (const eps of tries) {
      try {
        sep = await ort.InferenceSession.create(bytes, {
          executionProviders: eps, graphOptimizationLevel: 'all', freeDimensionOverrides: { t: dimT },
          ...(lite ? { enableCpuMemArena: false, enableMemPattern: false } : {}),
        });
        sepT = dimT;
        sepEP = eps[0];
        break;
      } catch (e) { err = e; }
    }
    if (!sep) throw err;
  }
  return sep;
}

// left/right: Float32Array at 44.1 kHz. Returns vocals [left, right] of the same length.
async function separate(id, { left, right, extra = false, lite = 0 }) {
  const s = await getSeparator(id, lite);
  const { dimT, margin } = SIZES[lite];
  const spec = new MdxSpec({ dimT });
  const n = left.length, chunk = spec.chunk, trim = margin * spec.hop, gen = chunk - 2 * trim;
  const pad = gen - (n % gen);
  const total = n + pad;
  const runs = total / gen;
  const outL = new Float32Array(n), outR = new Float32Array(n);
  const inL = new Float32Array(chunk), inR = new Float32Array(chunk);
  const t0 = performance.now();
  for (let r = 0; r < runs; r++) {
    // mix_p = [trim zeros][mix][pad zeros][trim zeros]; window starts at r*gen in mix_p.
    const start = r * gen - trim;
    for (let i = 0; i < chunk; i++) {
      const j = start + i;
      const ok = j >= 0 && j < n;
      inL[i] = ok ? left[j] : 0;
      inR[i] = ok ? right[j] : 0;
    }
    const x = spec.forward(inL, inR);
    let y = (await s.run({ input: new ort.Tensor('float32', x, [1, 4, spec.dimF, spec.dimT]) })).output;
    let yd = y.data;
    if (extra) {
      // "Extra clean": also run on the flipped signal and average (removes model noise).
      const xn = new Float32Array(x.length);
      for (let i = 0; i < x.length; i++) xn[i] = -x[i];
      const y2 = (await s.run({ input: new ort.Tensor('float32', xn, [1, 4, spec.dimF, spec.dimT]) })).output.data;
      const avg = new Float32Array(yd.length);
      for (let i = 0; i < yd.length; i++) avg[i] = 0.5 * (yd[i] - y2[i]);
      yd = avg;
    }
    const [vl, vr] = spec.inverse(yd);
    const o = r * gen;
    const len = Math.min(gen, n - o);
    for (let i = 0; i < len; i++) { outL[o + i] = vl[trim + i]; outR[o + i] = vr[trim + i]; }
    const done = (r + 1) / runs;
    const elapsed = (performance.now() - t0) / 1000;
    post(id, 'progress', { p: done, eta: (elapsed / done) * (1 - done), ep: sepEP });
  }
  return { left: outL, right: outR, ep: sepEP, seconds: (performance.now() - t0) / 1000 };
}

// ---------------- Words with timestamps (Whisper) ----------------
let asr = null;
async function getAsr(id, model, local, lite) {
  await initOrt(id);
  if (!asr) {
    const T = await import('../vendor/transformers/transformers.web.min.js');
    // Normally the word reader comes from the Hugging Face model hub (free, cached after
    // the first time). "local" serves it from this site instead (used for testing).
    T.env.allowLocalModels = !!local;
    T.env.localModelPath = new URL('../models/', import.meta.url).pathname; // must be a path, not a full URL
    T.env.allowRemoteModels = !local;
    const gpu = !lite && await hasWebGPU(); // the small version on phones
    const progress_callback = (e) => {
      if (e.status === 'progress' && e.total) post(id, 'download', { what: 'Word checker', p: e.loaded / e.total, file: e.file });
    };
    asr = await T.pipeline('automatic-speech-recognition', model, gpu
      ? { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback }
      : { device: 'wasm', dtype: 'q8', progress_callback });
  }
  return asr;
}

// Finds the spoken language of one part (up to 30 s) from Whisper's own language guess.
let T = null;
async function detectLang(p, audio) {
  try {
    const gc = p.model.generation_config;
    if (!gc.is_multilingual || !gc.lang_to_id) return null;
    const { input_features } = await p.processor(audio);
    const out = await p.model({ input_features, decoder_input_ids: new T.Tensor('int64', BigInt64Array.from([BigInt(gc.decoder_start_token_id)]), [1, 1]) });
    const lg = out.logits.data, V = out.logits.dims.at(-1), off = lg.length - V;
    let best = null, bv = -Infinity;
    for (const [k, id] of Object.entries(gc.lang_to_id)) if (lg[off + id] > bv) { bv = lg[off + id]; best = k; }
    return best ? best.replace(/[<|>]/g, '') : null;
  } catch { return null; }
}

// One part (up to 30 s, 16 kHz mono). lang: a code, or 'auto' to detect it.
async function transcribe(id, { audio, model, local, lang = 'auto', offset = 0, lite = 0 }) {
  const p = await getAsr(id, model, local, lite);
  if (!T) T = await import('../vendor/transformers/transformers.web.min.js');
  let used = lang === 'auto' ? await detectLang(p, audio) : lang;
  let words = true, r;
  const opts = () => ({ return_timestamps: words ? 'word' : true, ...(used ? { language: used, task: 'transcribe' } : {}) });
  try {
    r = await p(audio, opts());
  } catch (e) {
    if (used && /Cannot specify/.test(e.message)) { used = null; r = await p(audio, opts()); }
    else { words = false; r = await p(audio, opts()); } // phrase timing fallback
  }
  const chunks = (r.chunks || []).map((c) => {
    const [a, b] = c.timestamp || [0, 0];
    return { text: c.text, start: offset + (a ?? 0), end: offset + (b ?? (a ?? 0) + 0.5) };
  });
  return { text: (r.text || '').trim(), chunks, wordLevel: words, lang: used };
}

self.onmessage = async (e) => {
  const { id, task, args } = e.data;
  try {
    let res;
    if (task === 'tag') res = await tag(id, args);
    else if (task === 'separate') res = await separate(id, args);
    else if (task === 'transcribe') res = await transcribe(id, args);
    else if (task === 'warm') { await getTagger(id); res = { ok: true }; }
    else throw new Error('Unknown task ' + task);
    const transfer = [];
    for (const v of Object.values(res)) if (v && v.buffer instanceof ArrayBuffer) transfer.push(v.buffer);
    post(id, 'done', { res }, transfer);
  } catch (err) {
    post(id, 'error', { message: String(err && err.message || err) });
  }
};
