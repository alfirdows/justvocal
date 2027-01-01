// JustVocal — MP3 encoder (lamejs, LGPL) in a background worker.
// Messages: {op:'init'}, {op:'push', left, right} and {op:'end'}. Each answer carries the new MP3 bytes.
import { Mp3Encoder } from '../vendor/lame/lamejs.js';

let enc = null, skip = 0;
const block = 1152 * 20;
const L = new Int16Array(block), R = new Int16Array(block);

// Length of the MPEG-1 Layer III frame that starts at o.
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const HZ = [44100, 48000, 32000];
const frameLen = (b, o) => Math.floor((144000 * KBPS[(b[o + 2] >> 4) & 15]) / HZ[(b[o + 2] >> 2) & 3]) + ((b[o + 2] >> 1) & 1);

function push(left, right) {
  const parts = [];
  for (let i = 0; i < left.length; i += block) {
    const n = Math.min(block, left.length - i);
    for (let j = 0; j < n; j++) {
      const a = Math.max(-1, Math.min(1, left[i + j])), b = Math.max(-1, Math.min(1, right[i + j]));
      L[j] = a < 0 ? a * 0x8000 : a * 0x7fff; R[j] = b < 0 ? b * 0x8000 : b * 0x7fff;
    }
    const out = enc.encodeBuffer(L.subarray(0, n), R.subarray(0, n));
    if (out.length) parts.push(out);
  }
  return parts;
}
// Joins the pieces, counts the frames, and leaves out the first ones when a file is being continued.
function pack(parts) {
  const b = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { b.set(new Uint8Array(p.buffer, p.byteOffset, p.length), o); o += p.length; }
  let frames = 0, from = 0;
  for (o = 0; o + 4 <= b.length;) {
    if (b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) throw new Error('MP3 encoder: unexpected data');
    o += frameLen(b, o);
    if (skip > 0) { skip--; from = o; } else frames++;
  }
  return { bytes: b.slice(from), frames };
}

self.onmessage = (e) => {
  try {
    const d = e.data;
    if (d.op === 'init') { enc = new Mp3Encoder(2, d.sampleRate, d.kbps); skip = d.skip || 0; self.postMessage({ type: 'ok' }); return; }
    const r = pack(d.op === 'end' ? [enc.flush()] : push(d.left, d.right));
    self.postMessage({ type: 'ok', ...r }, [r.bytes.buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
