// JustVocal — captions from the word check: shown in time with the voice, saved as .srt,
// or drawn onto a copy of the video. Fonts are free Google Fonts (SIL Open Font License), served from this site.

const AR = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
export const isRtl = (s) => AR.test(s || '');

// Words → caption lines: a new line after punctuation, a pause, 42 characters or 4.5 seconds.
export function buildLines(words) {
  const lines = [];
  let cur = null;
  for (const w of words) {
    const text = w.text.trim();
    if (!text) continue;
    const gap = cur ? w.s - cur.e : 0;
    const len = cur ? cur.w.reduce((n, x) => n + x[2].length + 1, 0) : 0;
    if (!cur || gap > 0.9 || len + text.length > 42 || w.e - cur.s > 4.5 || /[.!?؟۔]$/.test(cur.w[cur.w.length - 1][2])) {
      cur = { s: w.s, e: w.e, w: [] };
      lines.push(cur);
    }
    cur.w.push([round(w.s), round(w.e), text]);
    cur.e = w.e;
  }
  return lines.map((l) => ({ s: round(l.s), e: round(Math.max(l.e, l.s + 0.6)), w: l.w }));
}
const round = (x) => Math.round(x * 100) / 100;
export const lineText = (l) => l.w.map((x) => x[2]).join(' ');

export function lineAt(lines, t) {
  let lo = 0, hi = lines.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (lines[m].e + 0.25 < t) lo = m + 1; else if (lines[m].s > t) hi = m - 1; else return lines[m];
  }
  return null;
}

const tc = (t, sep) => {
  const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`;
};
export function toSrt(lines) {
  return lines.map((l, i) => `${i + 1}\n${tc(l.s, ',')} --> ${tc(l.e, ',')}\n${lineText(l)}\n`).join('\n');
}

// ---------- styles ----------
export const FONTS = [
  ['modern', 'Modern', "'Inter', 'IBM Plex Sans Arabic'"],
  ['naskh', 'Naskh', "'JV Naskh', 'JV Lora'"],
  ['amiri', 'Amiri', "'JV Amiri'"],
  ['cairo', 'Cairo', "'JV Cairo'"],
  ['kufi', 'Kufi', "'JV Kufi'"],
];
export const COLORS = [['#ffffff', 'White'], ['#f5efe2', 'Ivory'], ['#e9c46a', 'Gold'], ['#7dd3c8', 'Teal'], ['#111418', 'Ink']];
export const LOOKS = [['soft', 'Soft shadow'], ['band', 'Band'], ['card', 'Light card'], ['glow', 'Word by word'], ['outline', 'Outline']];
export const SIZES = [[0.8, 'S'], [1, 'M'], [1.25, 'L'], [1.55, 'XL']];
export const DEFAULT_STYLE = { font: 'naskh', color: '#ffffff', look: 'glow', size: 1 };

export const fontStack = (k) => (FONTS.find((f) => f[0] === k) || FONTS[0])[2] + ', system-ui, sans-serif';

// Draws the current line onto a canvas (used for the video copy). W/H: frame size.
export function drawLine(g, W, H, line, t, st) {
  if (!line) return;
  const base = Math.round(Math.min(W, H) * 0.055 * (st.size || 1));
  g.save();
  g.font = `700 ${base}px ${fontStack(st.font)}`;
  const text = lineText(line), rtl = isRtl(text);
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Wrap to 86% of the width.
  const maxW = W * 0.86, rows = [[]];
  let rowW = 0;
  const words = rtl ? line.w : line.w;
  for (const w of words) {
    const ww = g.measureText(w[2] + ' ').width;
    if (rowW + ww > maxW && rows[rows.length - 1].length) { rows.push([]); rowW = 0; }
    rows[rows.length - 1].push(w); rowW += ww;
  }
  const lh = base * 1.45, y0 = H * 0.86 - (rows.length - 1) * lh;
  const light = st.look === 'card';
  const ink = light ? '#111418' : st.color;
  rows.forEach((row, ri) => {
    const s = row.map((w) => w[2]).join(' ');
    const y = y0 + ri * lh, tw = g.measureText(s).width;
    if (st.look === 'band' || st.look === 'card') {
      const px = base * 0.6, py = base * 0.32;
      g.fillStyle = light ? 'rgba(255,255,255,0.92)' : 'rgba(10,12,16,0.62)';
      roundRect(g, W / 2 - tw / 2 - px, y - base / 2 - py, tw + 2 * px, base + 2 * py, base * 0.35);
      g.fill();
    }
    if (st.look === 'soft' || st.look === 'glow') { g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = base * 0.35; g.shadowOffsetY = base * 0.06; }
    if (st.look === 'outline') { g.lineWidth = base * 0.14; g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineJoin = 'round'; g.strokeText(s, W / 2, y); }
    if (st.look === 'glow') {
      // Word by word: words already said are bright, the rest softer.
      let x = rtl ? W / 2 + tw / 2 : W / 2 - tw / 2;
      g.textAlign = rtl ? 'right' : 'left';
      for (const w of row) {
        const ww = g.measureText(w[2] + ' ').width;
        g.fillStyle = t >= w[0] ? ink : withAlpha(ink, 0.45);
        g.fillText(w[2] + ' ', x, y);
        x += rtl ? -ww : ww;
      }
      g.textAlign = 'center';
    } else { g.fillStyle = ink; g.fillText(s, W / 2, y); }
    g.shadowColor = 'transparent';
  });
  g.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// HTML for the player overlay (same look as the video copy).
export function lineHtml(line, t, st, esc) {
  if (!line) return '';
  const rtl = isRtl(lineText(line));
  const words = line.w.map((w) => `<span class="${st.look === 'glow' && t < w[0] ? 'dim' : ''}">${esc(w[2])}</span>`).join(' ');
  return `<span class="cap-line look-${st.look}" dir="${rtl ? 'rtl' : 'ltr'}" style="font-family:${fontStack(st.font)};--cap:${st.look === 'card' ? '#111418' : st.color};font-size:${(st.size || 1) * 100}%">${words}</span>`;
}

// A copy of the video with the captions drawn on. The picture is re-encoded at very high quality
// (drawing on it cannot be done without re-encoding); the sound is copied as it is.
export async function burnIn(videoBlob, lines, st, onProgress = () => {}) {
  const M = await import('../vendor/mediabunny/mediabunny.min.mjs');
  await Promise.all(FONTS.map((f) => document.fonts.load(`700 40px ${f[2]}`, 'Abc عربي')).concat(document.fonts.ready));
  const input = new M.Input({ source: new M.BlobSource(videoBlob), formats: M.ALL_FORMATS });
  const parts = [], patches = [];
  let size = 0;
  const writable = new WritableStream({
    write(c) {
      const d = c.data.slice();
      if (c.position === size) { parts.push(new Blob([d])); size += d.byteLength; } else patches.push([c.position, d]);
    },
  });
  const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'fragmented' }), target: new M.StreamTarget(writable, { chunked: true }) });
  let canvas = null, g = null;
  const conv = await M.Conversion.init({
    input, output,
    video: {
      forceTranscode: true, quality: M.QUALITY_VERY_HIGH,
      process: (sample) => {
        const W = sample.displayWidth, H = sample.displayHeight;
        if (!canvas || canvas.width !== W || canvas.height !== H) { canvas = new OffscreenCanvas(W, H); g = canvas.getContext('2d'); }
        sample.draw(g, 0, 0, W, H);
        drawLine(g, W, H, lineAt(lines, sample.timestamp), sample.timestamp, st);
        return canvas;
      },
    },
  });
  if (!conv.isValid) throw new Error('This browser cannot make this video.');
  conv.onProgress = (p) => onProgress(p);
  await conv.execute();
  let blob = new Blob(parts);
  for (const [pos, d] of patches) blob = new Blob([blob.slice(0, pos), d, blob.slice(pos + d.byteLength)]);
  return new Blob([blob], { type: 'video/mp4' });
}
