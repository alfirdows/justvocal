// JustVocal — optional daf version.
// It follows the song's own beat: every drum hit found in the removed backing track becomes one plain daf
// hit at the same moment and strength. Low hits (kick, bass) become the deep "dum"; sharp high hits
// (snare, clap, hi-hat) become the light "tak". No melody and no notes of its own are added.
// The daf sound is synthesised here (a frame drum without jingles), so there is no sample licence to worry about.

const SR = 44100;

// ---------- finding the hits ----------
// One-pole filters, cheap and good enough to split low and high energy.
function bands(x) {
  const n = x.length, lo = new Float32Array(n), hi = new Float32Array(n);
  const aL = Math.exp(-2 * Math.PI * 160 / SR), aH = Math.exp(-2 * Math.PI * 2500 / SR);
  let l1 = 0, l2 = 0, h1 = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const v = x[i];
    l1 = (1 - aL) * v + aL * l1; l2 = (1 - aL) * l1 + aL * l2; lo[i] = l2;           // 2-pole low-pass ~160 Hz
    h1 = aH * (h1 + v - prev); prev = v; hi[i] = h1;                                  // 1-pole high-pass ~2.5 kHz
  }
  return [lo, hi];
}

const FR = 441; // 10 ms frames
function onsetCurve(sig) {
  const frames = Math.floor(sig.length / FR), db = new Float32Array(frames), od = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * FR, j = i + FR; i < j; i++) e += sig[i] * sig[i];
    db[f] = 10 * Math.log10(e / FR + 1e-10);
  }
  // Rise over the last 30 ms, compared with a slower average: percussive attacks rise fast.
  for (let f = 3; f < frames; f++) od[f] = Math.max(0, db[f] - Math.max(db[f - 3], db[f - 2] - 1));
  return { db, od };
}

function pick(curve, minGapF, offset, kind) {
  const { db, od } = curve, out = [];
  const W = 50; // 0.5 s adaptive threshold
  let last = -1e9;
  for (let f = 1; f < od.length - 1; f++) {
    if (od[f] < od[f - 1] || od[f] < od[f + 1]) continue;
    let s = 0, c = 0;
    for (let k = Math.max(0, f - W); k < Math.min(od.length, f + W); k++) { s += od[k]; c++; }
    const thr = Math.max(6, (s / c) * 2.2);
    if (od[f] < thr || db[f] < -55 || f - last < minGapF) continue;
    last = f;
    out.push({ t: offset + (f - 1) * FR / SR, k: kind, v: Math.min(1, od[f] / 24), db: db[f] });
  }
  return out;
}

// left/right: the backing track (original minus voice) for one part. Returns hits with absolute times.
export function findHits(left, right, offset = 0) {
  const n = left.length, m = new Float32Array(n);
  for (let i = 0; i < n; i++) m[i] = 0.5 * (left[i] + (right ? right[i] : left[i]));
  const [lo, hi] = bands(m);
  const L = pick(onsetCurve(lo), 9, offset, 'dum');
  const H = pick(onsetCurve(hi), 7, offset, 'tak');
  // When both fire together, keep one hit: normally the deep one.
  // Only when the high side is clearly louder (snare, clap) is it the light one.
  const hits = L.map((l) => {
    const h = H.find((x) => Math.abs(l.t - x.t) < 0.035);
    return h && h.db > l.db + 6 ? { ...h, t: l.t } : l;
  });
  for (const h of H) if (!L.some((l) => Math.abs(l.t - h.t) < 0.035)) hits.push(h);
  hits.sort((a, b) => a.t - b.t);
  // Make loudness relative: the strongest hits in the part play full, quiet ones softer.
  const top = Math.max(-40, ...hits.map((x) => x.db));
  for (const x of hits) x.v = Math.max(0.25, Math.min(1, x.v * Math.pow(10, (x.db - top) / 40)));
  return hits.map(({ t, k, v }) => ({ t: Math.round(t * 1000) / 1000, k, v: Math.round(v * 100) / 100 }));
}

// ---------- the daf sound ----------
let SOUNDS = null;
function rand(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }
function synth(kind, variant) {
  const r = rand(97 + variant * 13 + (kind === 'dum' ? 0 : 500));
  const len = Math.round(SR * (kind === 'dum' ? 0.55 : 0.22)), out = new Float32Array(len);
  // Membrane modes of a wide frame drum (ratios from a circular membrane), with a small pitch drop.
  const f0 = kind === 'dum' ? 88 + variant * 2 : 330 + variant * 9;
  const modes = kind === 'dum'
    ? [[1, 1, 7], [1.59, 0.45, 11], [2.14, 0.25, 15], [2.65, 0.14, 20], [3.16, 0.08, 26]]
    : [[1, 0.6, 26], [1.59, 0.5, 34], [2.14, 0.45, 40], [2.92, 0.35, 52], [3.5, 0.25, 60]];
  for (const [ratio, amp, decay] of modes) {
    let ph = Math.random() * 0.2;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f = f0 * ratio * (1 + 0.12 * Math.exp(-t * 30));
      ph += 2 * Math.PI * f / SR;
      out[i] += amp * Math.sin(ph) * Math.exp(-t * decay);
    }
  }
  // The skin slap: a short burst of band-limited noise.
  let lp = 0;
  const nLen = Math.round(SR * (kind === 'dum' ? 0.03 : 0.045));
  const cut = kind === 'dum' ? 0.15 : 0.45, nAmp = kind === 'dum' ? 0.35 : 0.9;
  for (let i = 0; i < nLen; i++) {
    lp += cut * (r() - lp);
    out[i] += nAmp * lp * Math.exp(-i / (nLen / 4));
  }
  // Soft attack (2 ms) and normalise.
  let peak = 0;
  for (let i = 0; i < len; i++) { if (i < 88) out[i] *= i / 88; peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < len; i++) out[i] /= peak || 1;
  return out;
}
function sounds() {
  if (!SOUNDS) SOUNDS = { dum: [0, 1, 2, 3].map((v) => synth('dum', v)), tak: [0, 1, 2, 3].map((v) => synth('tak', v)) };
  return SOUNDS;
}

// Mixes the daf hits into one part of the clean voice (in place). level: hit loudness vs the voice.
export function mixHits(left, right, start, hits, level) {
  const S = sounds(), n = left.length, end = start + n / SR;
  let i = 0;
  for (const h of hits) {
    if (h.t < start - 0.6 || h.t >= end) continue;
    const set = S[h.k], snd = set[(i++) % set.length];
    const g = level * h.v * (h.k === 'tak' ? 0.55 : 1);
    const at = Math.round((h.t - start) * SR);
    // Daf is placed slightly off-centre, like a player next to the singer.
    const gl = g * 0.92, gr = g * 1.0;
    for (let s = Math.max(0, -at); s < snd.length && at + s < n; s++) { left[at + s] += gl * snd[s]; right[at + s] += gr * snd[s]; }
  }
}
