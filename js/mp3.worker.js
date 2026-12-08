// JustVocal — MP3 encoder (lamejs, LGPL) in a background worker.
import { Mp3Encoder } from '../vendor/lame/lamejs.js';

self.onmessage = (e) => {
  try {
    const { left, right, sampleRate, kbps } = e.data;
    const enc = new Mp3Encoder(2, sampleRate, kbps);
    const block = 1152 * 20;
    const L = new Int16Array(block), R = new Int16Array(block);
    const parts = [];
    for (let i = 0; i < left.length; i += block) {
      const n = Math.min(block, left.length - i);
      for (let j = 0; j < n; j++) {
        const a = Math.max(-1, Math.min(1, left[i + j])), b = Math.max(-1, Math.min(1, right[i + j]));
        L[j] = a < 0 ? a * 0x8000 : a * 0x7fff; R[j] = b < 0 ? b * 0x8000 : b * 0x7fff;
      }
      const out = enc.encodeBuffer(L.subarray(0, n), R.subarray(0, n));
      if (out.length) parts.push(new Uint8Array(out));
      if ((i / block) % 40 === 0) self.postMessage({ type: 'progress', p: i / left.length });
    }
    const end = enc.flush();
    if (end.length) parts.push(new Uint8Array(end));
    self.postMessage({ type: 'done', parts });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
