// JustVocal — opens any audio or video file and reads it in parts (streaming),
// so very long lectures and large videos never have to fit in memory at once.
//
// Order of attempts:
//   1. Mediabunny + the browser's own decoders (MP4, MOV, M4A, MP3, WAV, OGG/Opus, WebM, MKV, FLAC, AAC…)
//   2. The browser's one-shot decoder (smaller files only)
// Anything neither of them can read is reported to the listener as unreadable.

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
        let first = true;
        for await (const s of sink.samples()) {
          const n = s.numberOfFrames, c = Math.min(2, s.numberOfChannels);
          const chs = [];
          for (let i = 0; i < c; i++) {
            const d = new Float32Array(n);
            s.copyTo(d, { planeIndex: i, format: 'f32-planar' });
            chs.push(d);
          }
          const rate = s.sampleRate, end = Math.round((s.timestamp + n / rate) * rate);
          s.close();
          if (first) {
            // Keep the sound in step with the picture: drop the encoder's lead-in (before time 0),
            // or add silence when the sound track starts later.
            if (end <= 0) continue;
            first = false;
            if (end < n) { yield [toStereo(chs.map((d) => d.subarray(n - end))), rate]; continue; }
            if (end > n) { const gap = new Float32Array(end - n); yield [[gap, gap], rate]; }
          }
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

// Opens a file. Returns { duration, chunks(sec) } or throws.
// chunks(sec) yields { start, left, right } at 44.1 kHz stereo, each about `sec` seconds,
// seamless from one part to the next.
// skip: samples to drop at the start (MP3_DELAY for files made by our own MP3 encoder).
export const MP3_DELAY = 1105;
export async function openMedia(blob, { skip = 0 } = {}) {
  const src = (await tryMediabunny(blob)) || (await tryDecodeAll(blob));
  if (!src) throw new Error('decode');
  async function* raw() {
    let left = skip;
    for await (const [chs, r] of src.raw()) {
      const n = Math.min(left, chs[0].length);
      left -= n;
      if (n < chs[0].length) yield [n ? chs.map((c) => c.subarray(n)) : chs, r];
    }
  }
  return {
    duration: Math.max(0.01, src.duration - skip / SR),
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
      for await (const [chs, r] of raw()) {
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
