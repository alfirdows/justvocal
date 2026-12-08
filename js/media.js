// JustVocal — opens any audio or video file and reads it in parts (streaming),
// so very long lectures and large videos never have to fit in memory at once.
//
// Order of attempts:
//   1. Mediabunny + the browser's own decoders (MP4, MOV, M4A, MP3, WAV, OGG/Opus, WebM, MKV, FLAC, AAC…)
//   2. The browser's one-shot decoder (smaller files only)
//   3. FFmpeg (WebAssembly, downloaded once) converts anything else (WMA, AMR, AVI, FLV, 3GP, AC3…)

const SR = 44100;
const OAC = self.OfflineAudioContext || self.webkitOfflineAudioContext;
let MB = null;
const mb = async () => (MB ||= await import('../vendor/mediabunny/mediabunny.min.mjs'));

// Resample one block with the browser's high-quality resampler.
async function resampleBlock(chs, rate, outRate = SR) {
  if (rate === outRate) return chs;
  const len = Math.round((chs[0].length * outRate) / rate);
  if (len <= 0) return chs.map(() => new Float32Array(0));
  const ctx = new OAC(chs.length, len, outRate);
  const b = ctx.createBuffer(chs.length, chs[0].length, rate);
  chs.forEach((c, i) => b.copyToChannel(c, i));
  const s = ctx.createBufferSource();
  s.buffer = b; s.connect(ctx.destination); s.start();
  const r = await ctx.startRendering();
  return chs.map((_, i) => r.getChannelData(i));
}

const toStereo = (chs) => (chs.length === 1 ? [chs[0], chs[0]] : [chs[0], chs[1]]);

// ---------- 1. Mediabunny streaming ----------
async function tryMediabunny(blob) {
  try {
    const M = await mb();
    const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(blob) });
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    const duration = await input.computeDuration();
    if (!isFinite(duration) || duration <= 0) return null;
    return {
      duration,
      // Yields native-rate planar blocks [chs, rate].
      async *raw() {
        const sink = new M.AudioSampleSink(track);
        for await (const s of sink.samples()) {
          const n = s.numberOfFrames, c = Math.min(2, s.numberOfChannels);
          const chs = [];
          for (let i = 0; i < c; i++) {
            const d = new Float32Array(n);
            s.copyTo(d, { planeIndex: i, format: 'f32-planar' });
            chs.push(d);
          }
          const rate = s.sampleRate;
          s.close();
          yield [toStereo(chs), rate];
        }
      },
    };
  } catch { return null; }
}

// ---------- 2. One-shot decode (small files) ----------
async function tryDecodeAll(blob) {
  if (blob.size > 150e6) return null;
  try {
    const buf = await blob.arrayBuffer();
    const ctx = new OAC(2, 1, SR);
    const ab = await new Promise((res, rej) => {
      const p = ctx.decodeAudioData(buf, res, rej);
      if (p && p.then) p.then(res, rej);
    });
    const chs = toStereo(Array.from({ length: Math.min(2, ab.numberOfChannels) }, (_, i) => ab.getChannelData(i)));
    return {
      duration: ab.duration,
      async *raw() {
        const step = SR * 30;
        for (let i = 0; i < chs[0].length; i += step) yield [[chs[0].subarray(i, i + step), chs[1].subarray(i, i + step)], ab.sampleRate];
      },
    };
  } catch { return null; }
}

// ---------- 3. FFmpeg conversion ----------
let ff = null;
export async function convertWithFfmpeg(file, onProgress) {
  const { FFmpeg } = await import('../vendor/ffmpeg/index.js');
  if (!ff) {
    ff = new FFmpeg();
    const base = new URL('../vendor/ffmpeg/core/', import.meta.url).href;
    await ff.load({ coreURL: base + 'ffmpeg-core.js', wasmURL: base + 'ffmpeg-core.wasm' });
  }
  const prog = ({ progress }) => onProgress && onProgress(Math.max(0, Math.min(1, progress)));
  ff.on('progress', prog);
  const name = 'in' + ((file.name || '').match(/\.[a-z0-9]{1,5}$/i)?.[0] || '');
  const f = file instanceof File ? file : new File([file], name);
  let mounted = false;
  try {
    // Read the file straight from disk (no full copy into memory) where possible.
    try { await ff.createDir('/in'); } catch { /* exists */ }
    try { await ff.mount('WORKERFS', { files: [f] }, '/in'); mounted = true; } catch { mounted = false; }
    const inPath = mounted ? '/in/' + f.name : name;
    if (!mounted) await ff.writeFile(name, new Uint8Array(await f.arrayBuffer()));
    // Long files become MP3 (small), short ones lossless WAV.
    const long = f.size > 60e6;
    const out = long ? 'out.mp3' : 'out.wav';
    const args = ['-i', inPath, '-vn', '-ac', '2', '-ar', String(SR)];
    await ff.exec(long ? [...args, '-c:a', 'libmp3lame', '-b:a', '256k', out] : [...args, '-c:a', 'pcm_s16le', out]);
    const data = await ff.readFile(out);
    await ff.deleteFile(out).catch(() => {});
    if (!mounted) await ff.deleteFile(name).catch(() => {});
    if (!data || !data.length) throw new Error('empty');
    return new Blob([data], { type: long ? 'audio/mpeg' : 'audio/wav' });
  } finally {
    ff.off('progress', prog);
    if (mounted) await ff.unmount('/in').catch(() => {});
  }
}

// Opens a file. Returns { duration, via, chunks(sec) } or throws.
// chunks(sec) yields { start, left, right } at 44.1 kHz stereo, each about `sec` seconds,
// seamless from one part to the next.
export async function openMedia(blob, { onConvert } = {}) {
  let src = await tryMediabunny(blob), via = 'stream', converted = null;
  if (!src) { src = await tryDecodeAll(blob); via = 'decode'; }
  if (!src) {
    via = 'ffmpeg';
    onConvert && onConvert(0);
    const conv = await convertWithFfmpeg(blob, onConvert);
    converted = conv;
    src = (await tryMediabunny(conv)) || (await tryDecodeAll(conv));
    if (!src) throw new Error('decode');
  }
  return {
    duration: src.duration,
    via,
    converted,
    async *chunks(sec = 30) {
      const P = 2048; // context samples kept on each side when resampling
      let bufL = [], bufR = [], have = 0, rate = SR, pos = 0, prevTail = null;
      const flush = async (final) => {
        if (!have) return null;
        const L = new Float32Array(have), R = new Float32Array(have);
        let o = 0;
        for (let i = 0; i < bufL.length; i++) { L.set(bufL[i], o); R.set(bufR[i], o); o += bufL[i].length; }
        // Keep the last P samples back as context for the next block.
        const keep = final ? 0 : Math.min(P, have);
        const useEnd = have - keep;
        const head = prevTail ? prevTail[0].length : 0;
        const inL = new Float32Array(head + have), inR = new Float32Array(head + have);
        if (prevTail) { inL.set(prevTail[0]); inR.set(prevTail[1]); }
        inL.set(L, head); inR.set(R, head);
        const [oL, oR] = await resampleBlock([inL, inR], rate);
        const ratio = SR / rate;
        const a = Math.round(head * ratio), b = Math.round((head + useEnd) * ratio);
        const left = oL.slice(a, b), right = oR.slice(a, b);
        prevTail = keep ? [L.slice(useEnd - Math.min(P, useEnd), useEnd), R.slice(useEnd - Math.min(P, useEnd), useEnd)] : null;
        // Carry the held-back samples into the next block.
        bufL = keep ? [L.slice(useEnd)] : []; bufR = keep ? [R.slice(useEnd)] : []; have = keep;
        const out = { start: pos / SR, left, right };
        pos += left.length;
        return out;
      };
      for await (const [chs, r] of src.raw()) {
        if (r !== rate && have) { const o = await flush(true); if (o) yield o; prevTail = null; }
        rate = r;
        bufL.push(chs[0]); bufR.push(chs[1]); have += chs[0].length;
        if (have >= sec * rate + P) { const o = await flush(false); if (o && o.left.length) yield o; }
      }
      const o = await flush(true);
      if (o && o.left.length) yield o;
    },
  };
}

// Mono 16 kHz copy of a block (for the detectors).
export async function to16k(left, right) {
  const m = new Float32Array(left.length);
  for (let i = 0; i < m.length; i++) m[i] = 0.5 * (left[i] + right[i]);
  return (await resampleBlock([m], SR, 16000))[0];
}
