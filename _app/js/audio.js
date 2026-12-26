// JustVocal — audio helpers: decode, resample, waveform, MP3/WAV, Studio Voice.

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

// MP3 in a background worker. kbps 128 or 192.
export function encodeMp3(left, right, sampleRate, kbps = 192, onProgress) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./mp3.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      if (e.data.type === 'progress') onProgress && onProgress(e.data.p);
      else if (e.data.type === 'done') { w.terminate(); resolve(e.data.blob); }
      else if (e.data.type === 'error') { w.terminate(); reject(new Error(e.data.message)); }
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'MP3 encoder failed')); };
    const l = new Float32Array(left), r = new Float32Array(right);
    w.postMessage({ left: l, right: r, sampleRate, kbps }, [l.buffer, r.buffer]);
  });
}

// Streaming MP3: push blocks as they are ready; nothing waits in memory but the MP3 bytes.
export class Mp3Stream {
  constructor(sampleRate, kbps = 192) {
    this.w = new Worker(new URL('./mp3.worker.js', import.meta.url), { type: 'module' });
    this.q = [];
    this.w.onmessage = (e) => { const r = this.q.shift(); if (!r) return; e.data.type === 'error' ? r[1](new Error(e.data.message)) : r[0](e.data); };
    this.w.onerror = (e) => { for (const r of this.q) r[1](new Error(e.message || 'MP3 encoder failed')); this.q = []; };
    this.ready = this._send({ op: 'init', sampleRate, kbps });
  }
  _send(msg, transfer = []) { return new Promise((res, rej) => { this.q.push([res, rej]); this.w.postMessage(msg, transfer); }); }
  async push(left, right) {
    await this.ready;
    const l = new Float32Array(left), r = new Float32Array(right);
    return this._send({ op: 'push', left: l, right: r }, [l.buffer, r.buffer]);
  }
  async end() { await this.ready; const d = await this._send({ op: 'end' }); this.w.terminate(); return d.blob; }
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

// ---------- Studio Voice: warm EQ, gentle compression, soft room, wider stereo ----------
function roomImpulse(ctx, seconds = 1.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 12345;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    const pre = Math.floor(0.018 * ctx.sampleRate);
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / ctx.sampleRate;
      lp = lp * 0.6 + rnd() * 0.4; // darker tail
      d[i] = lp * Math.exp(-t * 3.2);
    }
  }
  return ir;
}

export function studioChain(ctx) {
  const input = ctx.createGain();
  const hp = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' }); hp.frequency.value = 75;
  const warm = Object.assign(ctx.createBiquadFilter(), { type: 'lowshelf' }); warm.frequency.value = 220; warm.gain.value = 2;
  const pres = Object.assign(ctx.createBiquadFilter(), { type: 'peaking' }); pres.frequency.value = 3200; pres.Q.value = 0.8; pres.gain.value = 2.5;
  const air = Object.assign(ctx.createBiquadFilter(), { type: 'highshelf' }); air.frequency.value = 10000; air.gain.value = 1.5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22; comp.ratio.value = 3; comp.knee.value = 8; comp.attack.value = 0.01; comp.release.value = 0.2;
  const dry = ctx.createGain(); dry.gain.value = 0.9;
  const verb = ctx.createConvolver(); verb.buffer = roomImpulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.16;
  // Wider stereo: a slightly delayed copy on each side (Haas effect), kept quiet.
  const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
  const dL = ctx.createDelay(0.05), dR = ctx.createDelay(0.05);
  dL.delayTime.value = 0.011; dR.delayTime.value = 0.017;
  const gL = ctx.createGain(), gR = ctx.createGain(); gL.gain.value = 0.14; gR.gain.value = 0.14;
  const out = ctx.createGain(); out.gain.value = 1.05;
  input.connect(hp); hp.connect(warm); warm.connect(pres); pres.connect(air); air.connect(comp);
  comp.connect(dry); dry.connect(out);
  comp.connect(verb); verb.connect(wet); wet.connect(out);
  comp.connect(split);
  split.connect(dL, 0); split.connect(dR, 1);
  dL.connect(gR); dR.connect(gL); // cross-feed delayed copies
  gL.connect(merge, 0, 0); gR.connect(merge, 0, 1); merge.connect(out);
  return { input, output: out };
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
