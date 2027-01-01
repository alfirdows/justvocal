// JustVocal — audio helpers: decode, resample, waveform, MP3/WAV, voice gate.

const OAC = self.OfflineAudioContext || self.webkitOfflineAudioContext;

// Decodes any audio/video file the browser supports into stereo 44.1 kHz.
export async function decodeFile(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new OAC(2, 1, 44100);
  const ab = await new Promise((res, rej) => {
    const p = ctx.decodeAudioData(buf, res, rej);
    if (p && p.then) p.then(res, rej);
  });
  const left = ab.getChannelData(0);
  const right = ab.numberOfChannels > 1 ? ab.getChannelData(1) : left;
  return { left: new Float32Array(left), right: right === left ? new Float32Array(left) : new Float32Array(right), sampleRate: ab.sampleRate, duration: ab.duration };
}

// Mono 16 kHz copy for the detectors (the browser's own high-quality resampler).
export async function to16kMono(left, right, sampleRate = 44100) {
  const len = Math.ceil((left.length * 16000) / sampleRate);
  const ctx = new OAC(1, len, 16000);
  const b = ctx.createBuffer(1, left.length, sampleRate);
  const m = b.getChannelData(0);
  for (let i = 0; i < left.length; i++) m[i] = 0.5 * (left[i] + right[i]);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(ctx.destination);
  s.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0);
}

export function peaks(left, right, count = 600) {
  const step = Math.max(1, Math.floor(left.length / count));
  const out = new Float32Array(count);
  let max = 0;
  for (let i = 0; i < count; i++) {
    let m = 0;
    const a = i * step, b = Math.min(left.length, a + step);
    for (let j = a; j < b; j += 4) {
      const v = Math.max(Math.abs(left[j]), Math.abs(right[j]));
      if (v > m) m = v;
    }
    out[i] = m;
    if (m > max) max = m;
  }
  if (max > 0) for (let i = 0; i < count; i++) out[i] = Math.round((out[i] / max) * 1000) / 1000;
  return Array.from(out);
}

export function encodeWav(channels, sampleRate) {
  const n = channels[0].length, c = channels.length;
  const buf = new ArrayBuffer(44 + n * c * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * c * 2, true);
  v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * c * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) {
    const s = Math.max(-1, Math.min(1, channels[k][i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// Streaming MP3 (best quality, 320 kbps): push blocks as they are ready. Every frame of the file
// stands on its own, so a file cut off in the middle can be continued without a seam.
export const MP3_KBPS = 320;
const FRAME = 1152, WARM = 4, TAIL = 12 * FRAME;
export class Mp3Stream {
  // from: { pieces, frames, samples, tail } of a stream that was cut off (see state()).
  constructor(sampleRate, from = null) {
    this.w = new Worker(new URL('./mp3.worker.js', import.meta.url), { type: 'module' });
    this.q = [];
    this.w.onmessage = (e) => { const r = this.q.shift(); if (!r) return; e.data.type === 'error' ? r[1](new Error(e.data.message)) : r[0](e.data); };
    this.w.onerror = (e) => { for (const r of this.q) r[1](new Error(e.message || 'MP3 encoder failed')); this.q = []; };
    this.pieces = from ? [...from.pieces] : [];
    this.frames = from ? from.frames : 0;
    this.samples = from ? from.samples : 0;
    this.tail = from ? from.tail : null;
    this.ready = this._start(sampleRate, from);
  }
  async _start(sampleRate, from) {
    await this._send({ op: 'init', sampleRate, kbps: MP3_KBPS, skip: from ? WARM : 0 });
    if (!from) return;
    // Feed the last moments again so the encoder is warmed up; the frames already saved are skipped.
    const at = (from.frames - WARM) * FRAME - (from.samples - from.tail[0].length);
    if (at < 0) throw new Error('Cannot continue this file.');
    await this._add(from.tail[0].slice(at), from.tail[1].slice(at));
  }
  _send(msg, transfer = []) { return new Promise((res, rej) => { this.q.push([res, rej]); this.w.postMessage(msg, transfer); }); }
  async _add(l, r) {
    const d = await this._send({ op: 'push', left: l, right: r }, [l.buffer, r.buffer]);
    const piece = new Blob([d.bytes], { type: 'audio/mpeg' });
    this.pieces.push(piece);
    this.frames += d.frames;
    return piece;
  }
  // Resolves to the MP3 bytes this block added.
  async push(left, right) {
    await this.ready;
    const l = new Float32Array(left), r = new Float32Array(right);
    this.samples += l.length;
    if (l.length >= TAIL) this.tail = [l.slice(-TAIL), r.slice(-TAIL)];
    else {
      const join = (t, x) => { const o = new Float32Array((t ? t.length : 0) + x.length); if (t) o.set(t); o.set(x, t ? t.length : 0); return o.slice(-TAIL); };
      this.tail = [join(this.tail && this.tail[0], l), join(this.tail && this.tail[1], r)];
    }
    return this._add(l, r);
  }
  state() { return { frames: this.frames, samples: this.samples, tail: this.tail }; }
  async end() {
    await this.ready;
    const d = await this._send({ op: 'end' });
    this.w.terminate();
    return new Blob([...this.pieces, d.bytes], { type: 'audio/mpeg' });
  }
  abort() { this.w.terminate(); }
}

// Mixes the voice back over the original only where no music was found
// (keeps lectures natural and saves time). ranges: [[startSec, endSec], ...]
export function spliceRanges(orig, cleaned, ranges, sampleRate) {
  const fade = Math.round(0.08 * sampleRate);
  const out = new Float32Array(orig);
  for (const [a0, b0] of ranges) {
    const a = Math.max(0, Math.floor(a0 * sampleRate)), b = Math.min(orig.length, Math.ceil(b0 * sampleRate));
    for (let i = a; i < b; i++) {
      let k = 1;
      if (a > 0 && i - a < fade) k = (i - a) / fade;
      if (b < orig.length && b - 1 - i < fade) k = Math.min(k, (b - 1 - i) / fade);
      out[i] = cleaned[i - a] * k + orig[i] * (1 - k);
    }
  }
  return out;
}

// ---------------- Voice gate ----------------
// Mutes stretches that the detector heard as "no voice, but instrument or music" (fade-out tails,
// intros, breaks), with short fades so it never clicks. levels: windowLevels(); win/hop in seconds.
export function gateWindows(channels, sr, levels, { win = 4, hop = 2, offset = 0 } = {}) {
  const n = channels[0].length, dur = n / sr;
  // Loudness of each window: a window with no voice that is also very quiet is only leftover bleed.
  const quiet = levels.map((_, i) => {
    const a = Math.max(0, Math.round((i * hop - offset) * sr)), b = Math.min(n, Math.round((i * hop - offset + win) * sr));
    let e = 0;
    for (let s = a; s < b; s++) { const v = channels[0][s]; e += v * v; }
    return b > a ? 10 * Math.log10(e / (b - a) + 1e-12) < -45 : false;
  });
  const bad = levels.map((l, i) => l.voice < 0.12 && (l.inst >= 0.08 || l.music >= 0.15 || quiet[i]));
  // A moment is muted only when every window that covers it says "no voice".
  const muted = [];
  for (let t = 0; t < dur; t += 0.25) {
    let cover = 0, allBad = true;
    levels.forEach((_, i) => {
      const a = i * hop - offset, b = a + win;
      if (t >= a && t < b) { cover++; if (!bad[i]) allBad = false; }
    });
    muted.push(cover > 0 && allBad);
  }
  const g = new Float32Array(muted.length + 1);
  muted.forEach((m, i) => { g[i] = m ? 0 : 1; });
  g[muted.length] = g[muted.length - 1] ?? 1;
  let mutedSec = 0;
  const step = Math.round(0.25 * sr), fade = Math.round(0.08 * sr);
  for (let i = 0; i < muted.length; i++) {
    if (!muted[i]) continue;
    mutedSec += 0.25;
    const s0 = i * step, s1 = Math.min(n, s0 + step);
    const prevOn = i === 0 || !muted[i - 1], nextOn = i === muted.length - 1 || !muted[i + 1];
    for (let s = s0; s < s1; s++) {
      let k = 0;
      if (prevOn && s - s0 < fade) k = Math.cos(((s - s0) / fade) * Math.PI / 2);
      if (nextOn && s1 - s < fade) k = Math.max(k, Math.cos(((s1 - s) / fade) * Math.PI / 2));
      for (const c of channels) c[s] *= k;
    }
  }
  return mutedSec;
}

// A gentle downward expander: very quiet sound between words (faint music bleed) is faded to silence.
// The threshold follows the voice level, so normal and soft speech are never touched.
export function quietGate(channels, sr, { below = 38, floorDb = -60 } = {}) {
  const n = channels[0].length, F = Math.round(0.02 * sr), frames = Math.ceil(n / F);
  const db = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0; const a = f * F, b = Math.min(n, a + F);
    for (let s = a; s < b; s++) { const v = (channels[0][s] + (channels[1] ? channels[1][s] : channels[0][s])) * 0.5; e += v * v; }
    db[f] = 10 * Math.log10(e / Math.max(1, b - a) + 1e-12);
  }
  const sorted = Array.from(db).sort((x, y) => x - y);
  const loud = sorted[Math.floor(sorted.length * 0.95)] ?? -100;
  if (loud < -50) return; // nearly silent part: leave it
  const thr = Math.max(floorDb, loud - below);
  // Hold open 150 ms after sound, open fast (5 ms), close slowly (80 ms).
  const holdF = Math.round(0.15 / 0.02);
  const open = new Uint8Array(frames);
  let hold = 0;
  for (let f = 0; f < frames; f++) { if (db[f] >= thr) { open[f] = 1; hold = holdF; } else if (hold > 0) { open[f] = 1; hold--; } }
  for (let f = frames - 1, h = 0; f >= 0; f--) { if (db[f] >= thr) h = 3; else if (h > 0) { open[f] = 1; h--; } } // look-ahead 60 ms
  const att = 1 - Math.exp(-1 / (0.005 * sr)), rel = 1 - Math.exp(-1 / (0.08 * sr));
  let gcur = open[0] ? 1 : 0;
  for (let s = 0; s < n; s++) {
    const tgt = open[Math.floor(s / F)];
    gcur += (tgt - gcur) * (tgt > gcur ? att : rel);
    if (gcur < 0.999) for (const c of channels) c[s] *= gcur;
  }
}
