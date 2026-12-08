// Voice Only — signal processing helpers (no dependencies).
// FFTs, the MDX spectrogram used by the music remover, and the
// mel features used by the sound detector.

// ---------- Radix-2 complex FFT (in place) ----------
const r2cache = new Map();
function r2plan(n) {
  let p = r2cache.get(n);
  if (p) return p;
  const bits = Math.log2(n) | 0;
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  p = { rev, cos, sin };
  r2cache.set(n, p);
  return p;
}

export function fft2(re, im) {
  const n = re.length;
  const { rev, cos, sin } = r2plan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half;
        const tr = re[b] * cos[k] - im[b] * sin[k];
        const ti = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

// ---------- FFT of size 3 * 2^k (needed for n_fft = 6144) ----------
export class FFT3 {
  constructor(n) {
    this.n = n;
    this.m = n / 3;
    const m = this.m;
    this.sub = [0, 1, 2].map(() => ({ re: new Float64Array(m), im: new Float64Array(m) }));
    this.wc = new Float64Array(n);
    this.ws = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      this.wc[k] = Math.cos((2 * Math.PI * k) / n);
      this.ws[k] = -Math.sin((2 * Math.PI * k) / n);
    }
  }
  // Forward complex FFT. Writes bins 0..count-1 into outRe/outIm.
  forward(inRe, inIm, outRe, outIm, count = this.n) {
    const { m, n, sub, wc, ws } = this;
    for (let r = 0; r < 3; r++) {
      const s = sub[r];
      for (let i = 0; i < m; i++) {
        s.re[i] = inRe[3 * i + r];
        s.im[i] = inIm ? inIm[3 * i + r] : 0;
      }
      fft2(s.re, s.im);
    }
    const a = sub[0], b = sub[1], c = sub[2];
    for (let k = 0; k < count; k++) {
      const q = k % m;
      const k2 = (2 * k) % n;
      const br = b.re[q] * wc[k] - b.im[q] * ws[k];
      const bi = b.re[q] * ws[k] + b.im[q] * wc[k];
      const cr = c.re[q] * wc[k2] - c.im[q] * ws[k2];
      const ci = c.re[q] * ws[k2] + c.im[q] * wc[k2];
      outRe[k] = a.re[q] + br + cr;
      outIm[k] = a.im[q] + bi + ci;
    }
  }
}

export function hannPeriodic(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

// ---------- MDX-Net spectrogram (matches torch.stft center=True, reflect pad) ----------
export class MdxSpec {
  constructor({ nFft = 6144, hop = 1024, dimF = 3072, dimT = 256 } = {}) {
    Object.assign(this, { nFft, hop, dimF, dimT });
    this.chunk = hop * (dimT - 1);
    this.win = hannPeriodic(nFft);
    this.fft = new FFT3(nFft);
    this.fr = new Float64Array(nFft);
    this.fi = new Float64Array(nFft);
    this.or = new Float64Array(nFft);
    this.oi = new Float64Array(nFft);
    this.bins = nFft / 2 + 1;
    // Window-square sum used to normalise the inverse.
    const pad = nFft / 2, total = this.chunk + 2 * pad;
    const wss = new Float32Array(total);
    for (let t = 0; t < dimT; t++) {
      const o = t * hop;
      for (let i = 0; i < nFft; i++) wss[o + i] += this.win[i] * this.win[i];
    }
    this.wss = wss;
  }

  // left/right: Float32Array of length this.chunk. Returns Float32Array [4, dimF, dimT].
  forward(left, right, out) {
    const { nFft, hop, dimF, dimT, chunk, win, fft, fr, fi, or, oi } = this;
    const pad = nFft / 2;
    out = out || new Float32Array(4 * dimF * dimT);
    const chans = [left, right];
    for (let c = 0; c < 2; c++) {
      const x = chans[c];
      const reBase = (2 * c) * dimF * dimT, imBase = (2 * c + 1) * dimF * dimT;
      for (let t = 0; t < dimT; t++) {
        const start = t * hop - pad;
        for (let i = 0; i < nFft; i++) {
          let j = start + i;
          if (j < 0) j = -j; // reflect
          else if (j >= chunk) j = 2 * (chunk - 1) - j;
          fr[i] = x[j] * win[i];
        }
        fft.forward(fr, null, or, oi, dimF);
        for (let f = 0; f < dimF; f++) {
          out[reBase + f * dimT + t] = or[f];
          out[imBase + f * dimT + t] = oi[f];
        }
      }
    }
    return out;
  }

  // spec: Float32Array [4, dimF, dimT]. Returns [left, right] of length chunk.
  inverse(spec) {
    const { nFft, hop, dimF, dimT, chunk, win, fft, fr, fi, or, oi, wss } = this;
    const pad = nFft / 2, total = chunk + 2 * pad;
    const res = [];
    for (let c = 0; c < 2; c++) {
      const acc = new Float32Array(total);
      const reBase = (2 * c) * dimF * dimT, imBase = (2 * c + 1) * dimF * dimT;
      for (let t = 0; t < dimT; t++) {
        // Build the full Hermitian spectrum, conjugated (inverse via forward FFT).
        fr.fill(0); fi.fill(0);
        for (let f = 0; f < dimF; f++) {
          const re = spec[reBase + f * dimT + t];
          const im = spec[imBase + f * dimT + t];
          fr[f] = re; fi[f] = -im;
          if (f > 0) { fr[nFft - f] = re; fi[nFft - f] = im; }
        }
        // bin nFft/2 (Nyquist) is zero: the model drops it.
        fft.forward(fr, fi, or, oi, nFft);
        const o = t * hop;
        for (let i = 0; i < nFft; i++) acc[o + i] += (or[i] / nFft) * win[i];
      }
      const y = new Float32Array(chunk);
      for (let i = 0; i < chunk; i++) {
        const w = wss[i + pad];
        y[i] = w > 1e-11 ? acc[i + pad] / w : 0;
      }
      res.push(y);
    }
    return res;
  }
}

// ---------- Mel features for the CED sound detector ----------
// torchaudio MelSpectrogram(sr 16000, n_fft 512, hop 160, n_mels 64, f_max 8000,
// center False, power 2, htk mel, no norm) + AmplitudeToDB(top_db 120).
const hz2mel = (f) => 2595 * Math.log10(1 + f / 700);
const mel2hz = (m) => 700 * (10 ** (m / 2595) - 1);
let melCache = null;
function melBank() {
  if (melCache) return melCache;
  const nf = 257, nm = 64;
  const freqs = Array.from({ length: nf }, (_, i) => (8000 * i) / (nf - 1));
  const m0 = hz2mel(0), m1 = hz2mel(8000);
  const fp = Array.from({ length: nm + 2 }, (_, i) => mel2hz(m0 + ((m1 - m0) * i) / (nm + 1)));
  const bank = [];
  for (let m = 0; m < nm; m++) {
    const lo = fp[m], c = fp[m + 1], hi = fp[m + 2];
    const w = new Float32Array(nf);
    let first = -1, last = -1;
    for (let k = 0; k < nf; k++) {
      const down = (freqs[k] - lo) / (c - lo);
      const up = (hi - freqs[k]) / (hi - c);
      const v = Math.max(0, Math.min(down, up));
      w[k] = v;
      if (v > 0) { if (first < 0) first = k; last = k; }
    }
    bank.push({ w, first, last });
  }
  melCache = bank;
  return bank;
}

// x: Float32Array at 16 kHz. Returns { data: Float32Array[64*T], frames: T } (layout [64][T]).
export function cedFeatures(x) {
  const n = 512, hop = 160;
  const frames = x.length >= n ? 1 + Math.floor((x.length - n) / hop) : 0;
  const bank = melBank();
  const win = hannPeriodic(n);
  const re = new Float64Array(n), im = new Float64Array(n);
  const data = new Float32Array(64 * frames);
  let max = -Infinity;
  for (let t = 0; t < frames; t++) {
    const o = t * hop;
    for (let i = 0; i < n; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; }
    fft2(re, im);
    for (let m = 0; m < 64; m++) {
      const { w, first, last } = bank[m];
      let s = 0;
      for (let k = first; k <= last; k++) s += w[k] * (re[k] * re[k] + im[k] * im[k]);
      const db = 10 * Math.log10(Math.max(s, 1e-10));
      data[m * frames + t] = db;
      if (db > max) max = db;
    }
  }
  const floor = max - 120;
  for (let i = 0; i < data.length; i++) if (data[i] < floor) data[i] = floor;
  return { data, frames };
}
