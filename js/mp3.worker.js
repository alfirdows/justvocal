// JustVocal — MP3 encoder (lamejs, LGPL) in a background worker.
// Messages: {left,right,sampleRate,kbps} (one shot) or {op:'init'|'push'|'end'} (streaming).
import { Mp3Encoder } from '../vendor/lame/lamejs.js';

let enc = null, parts = [];
const block = 1152 * 20;
const L = new Int16Array(block), R = new Int16Array(block);

function push(left, right, report) {
  for (let i = 0; i < left.length; i += block) {
    const n = Math.min(block, left.length - i);
    for (let j = 0; j < n; j++) {
      const a = Math.max(-1, Math.min(1, left[i + j])), b = Math.max(-1, Math.min(1, right[i + j]));
      L[j] = a < 0 ? a * 0x8000 : a * 0x7fff; R[j] = b < 0 ? b * 0x8000 : b * 0x7fff;
    }
    const out = enc.encodeBuffer(L.subarray(0, n), R.subarray(0, n));
    if (out.length) parts.push(new Uint8Array(out));
    if (report && (i / block) % 40 === 0) self.postMessage({ type: 'progress', p: i / left.length });
  }
}
function finish() {
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  const blob = new Blob(parts, { type: 'audio/mpeg' });
  parts = []; enc = null;
  return blob;
}

self.onmessage = (e) => {
  try {
    const d = e.data;
    if (d.op === 'init') { enc = new Mp3Encoder(2, d.sampleRate, d.kbps); parts = []; self.postMessage({ type: 'ok' }); return; }
    if (d.op === 'push') { push(d.left, d.right, false); self.postMessage({ type: 'ok' }); return; }
    if (d.op === 'end') { self.postMessage({ type: 'done', blob: finish() }); return; }
    enc = new Mp3Encoder(2, d.sampleRate, d.kbps); parts = [];
    push(d.left, d.right, true);
    self.postMessage({ type: 'done', blob: finish() });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
